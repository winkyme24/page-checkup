import { publicUrl } from './local.js';

const analyticsHosts = /(^|\.)(google-analytics\.com|googletagmanager\.com|doubleclick\.net|googlesyndication\.com|googleadservices\.com|adservice\.google\.com|plausible\.io|hotjar\.com|segment\.com|segment\.io|clarity\.ms|mixpanel\.com|amplitude\.com|umami\.is|pixel\.facebook\.com|connect\.facebook\.net)$/i;
const analyticsPath = /\/(?:analytics|telemetry|collect|beacon|pixel)(?:\/|\.|$)|\/cdn-cgi\/rum(?:\/|$)/i;
const statefulPath = /(?:^|\/)(?:logout|log-out|signout|sign-out|checkout|purchase|delete|remove|unsubscribe|submit)(?:\/|\.|$)/i;
const readableTypes = new Set(['stylesheet','script','image','font','media','document']);

export async function attachPolicy(context, base) {
  const root = new URL(base);
  let restrictive = false;
  let blocked = 0;
  await context.routeWebSocket('**/*', route => { blocked++; route.close(); });
  await context.route('**/*', async route => {
    const req = route.request();
    let url;
    try { url = new URL(req.url()); } catch { blocked++; return route.abort('blockedbyclient'); }
    const protocol = ['http:','https:'].includes(url.protocol);
    const localTarget = root.hostname === '127.0.0.1';
    const matching = url.origin === root.origin;
    const tracked = analyticsHosts.test(url.hostname) || analyticsPath.test(url.pathname);
    const navigation = req.isNavigationRequest();
    const movieOrFont = ['stylesheet','script','image','font','media'].includes(req.resourceType());
    const loopback = /^(?:localhost|127\.|0\.|10\.|169\.254\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|\[)/i.test(url.hostname);
    if (!protocol || tracked || statefulPath.test(url.pathname) ||
        !['GET','HEAD','OPTIONS'].includes(req.method()) ||
        (!matching && localTarget) || (!matching && loopback) || (!matching && !movieOrFont) ||
        (navigation && (!matching || restrictive)) || (restrictive && !movieOrFont)) {
      blocked++;
      return route.abort('blockedbyclient');
    }
    return route.continue();
  });
  return { restrict:() => { restrictive = true; }, count:() => blocked };
}

function stackLocation(error, base) {
  for (const line of (error.stack ?? '').split('\n').slice(1)) {
    const match = line.match(/(https?:\/\/[^\s)]+):(\d+):(\d+)/);
    if (match) {
      const url = new URL(match[1]);
      return { location:publicUrl(match[1],base) + ':' + match[2] + ':' + match[3], firstParty:url.origin === new URL(base).origin };
    }
  }
  return { location:null, firstParty:false };
}
export function watchStartup(page, base, policy, onRepeatedDialogs) {
  const events = [];
  const seen = new Set();
  let capturing = true;
  let loaded = false;
  let dialogs = 0;
  page.on('load', () => { loaded = true; });
  page.on('dialog', dialog => {
    dialogs++;
    if (dialogs === 3) onRepeatedDialogs(dialogs);
    else if (dialogs < 3) void dialog.dismiss().catch(() => {});
  });
  const push = (key, item) => {
    if (!capturing || seen.has(key) || events.length >= 30) return;
    seen.add(key);
    events.push(item);
  };
  page.on('pageerror', error => {
    let stack;
    try { stack = stackLocation(error,base); } catch { stack = {location:null,firstParty:false}; }
    const message = String(error.message).slice(0,350);
    push('script:' + stack.location + message, {
      code:'unresponsive', severity:'review',
      location:stack.location, fix:'scriptFix',
      evidence:{ browserError:message, firstParty:stack.firstParty },
    });
  });
  page.on('response', response => {
    if (response.status() !== 404 || !capturing) return;
    const req = response.request();
    if (!readableTypes.has(req.resourceType())) return;
    let child;
    try { child = req.frame() !== page.mainFrame(); } catch { child = true; }
    if (child || req.resourceType() === 'document') return;
    const url = publicUrl(response.url(),base);
    const firstParty = new URL(response.url()).origin === new URL(base).origin;
    push('404:' + url, { code:'missing', severity:firstParty ? 'confirmed' : 'review', location:url,
      fix:'missingFix', evidence:{ status:404, resourceType:req.resourceType(), firstParty } });
  });
  return {
    loaded:() => loaded,
    main(status, navigationError) {
      if (navigationError || status >= 400) push('main', { code:'navProblem',
        severity:status >= 400 ? 'confirmed' : 'review',
        location:publicUrl(base,base), fix:'scriptFix', evidence:{ status, browserError:navigationError } });
    },
    finish() {
      capturing = false;
      const blocked = policy.count();
      for (const event of events) {
        if (event.code === 'unresponsive' && event.evidence.firstParty && !blocked) event.severity = 'confirmed';
      }
      return { events, blocked };
    },
  };
}
