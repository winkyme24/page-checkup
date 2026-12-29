import { chromium } from 'playwright';
import { applyIgnores } from './config.js';
import { message } from './messages.js';
import { siteFor } from './local.js';
import { attachPolicy, watchStartup } from './browser.js';
import { isolated } from './dom.js';
import contrast from './checks/contrast.js';
import overflow from './checks/overflow.js';
import pointer from './checks/pointer.js';
import keyboard from './checks/keyboard.js';
import startupCheck from './checks/startup.js';

const checks = [contrast,startupCheck,overflow,pointer,keyboard];
const deviceProfiles = [
  {id:'mobile',width:390,height:844,isMobile:true,hasTouch:true},
  {id:'desktop',width:1280,height:800,isMobile:false,hasTouch:false},
];
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));
const diagnostic = error => String(error?.message ?? error).split('\n')[0].slice(0,230);

async function checkViewport(browser, profile, site, config, attach) {
  const {id,width,height,isMobile,hasTouch} = profile;
  const start = performance.now();
  const viewport = { id,width,height, findings:[], coverage:[] };
  let context;
  let timer;
  let stop;
  let timedOut = false;
  const aborted = new Promise(resolve => { stop = resolve; });
  timer = setTimeout(() => {
    timedOut = true;
    viewport.incomplete = true;
    stop();
    if (context) void context.close().catch(() => {});
  }, 46000);
  const run = (async () => {
    try {
      context = await browser.newContext({
        viewport:{width,height}, deviceScaleFactor:1, isMobile, hasTouch, acceptDownloads:false,
        serviceWorkers:'block',
      });
      if (timedOut) return;
      const policy = await attachPolicy(context,site.url);
      const page = await context.newPage();
      page.setDefaultTimeout(2800);
      page.on('popup', popup => { void popup.close().catch(() => {}); });
      const watch = watchStartup(page,site.url,policy);
      let response;
      try {
        response = await page.goto(site.url,{waitUntil:'domcontentloaded',timeout:13000});
        watch.main(response?.status());
      } catch (error) {
        viewport.incomplete = true;
        watch.main(undefined,String(error.message).split('\n')[0].slice(0,350));
      }
      const originalUrl = page.url().split('#')[0];
      if (/^https?:\/\//.test(originalUrl) && new URL(originalUrl).origin !== new URL(site.url).origin) {
        viewport.incomplete = true;
        return;
      }
      const targetChanged = () => page.url().split('#')[0] !== originalUrl;
      const { inspect, capture } = await isolated(context,page);
      await Promise.race([page.waitForLoadState('load',{timeout:1900}).catch(() => {}), sleep(1900)]);
      await sleep(350);
      const visual = await inspect(() => ({
        scale:visualViewport?.scale ?? 1, layoutWidth:document.documentElement.clientWidth,
      }));
      const unscaled = Math.abs(visual.scale-1) <= 0.02;
      for (const {id:check,run:runCheck} of checks) {
        if (timedOut || targetChanged()) { viewport.incomplete = true; break; }
        const note = (status,key,evidence) => {
          if (!timedOut) viewport.coverage.push({check,status,message:message(config.lang,key),evidence});
        };
        const add = result => {
          if (timedOut) return;
          const {fix,...rest} = result;
          viewport.findings.push(applyIgnores({ ...rest, check, viewport:id, title:message(config.lang,result.code),
            fix:message(config.lang,fix) },config.ignore));
        };
        if (!unscaled && check !== 'startup') {
          note('skipped','scaledViewport',visual);
          continue;
        }
        try {
          await runCheck({ viewport,config,page,inspect,capture,attach,add,note,watch,unscaled,
            restrictInteraction:policy.restrict,targetChanged });
        } catch (error) {
          viewport.incomplete = true;
          note('skipped','failed',{ diagnostic:diagnostic(error) });
        }
      }
    } catch (error) {
      viewport.incomplete = true;
      if (!timedOut) viewport.diagnostic = diagnostic(error);
    } finally {
      clearTimeout(timer);
      if (context) await context.close().catch(() => {});
    }
  })();
  await Promise.race([run,aborted]);
  for (const check of checks) {
    if (!viewport.coverage.some(row => row.check === check.id)) viewport.coverage.push({
      check:check.id,status:'skipped',message:message(config.lang,'failed'),
      evidence:viewport.diagnostic ? { diagnostic:viewport.diagnostic } : undefined,
    });
  }
  delete viewport.diagnostic;
  viewport.durationMs = Math.round(performance.now()-start);
  return viewport;
}

export async function audit(target,config) {
  const start = performance.now();
  const site = await siteFor(target);
  let browser;
  const images = new Map();
  const attach = buffer => {
    const name = 'evidence-' + String(images.size+1).padStart(3,'0') + '.png';
    images.set(name,buffer);
    return name;
  };
  try {
    const args = ['--disable-background-networking'];
    if (process.platform==='win32') args.push('--enable-gpu');
    browser = await chromium.launch({ channel:'chromium',chromiumSandbox:true,timeout:12000,
      ignoreDefaultArgs:config.allowSoftwareWebGL ? [] : ['--enable-unsafe-swiftshader'],
      args });
    const viewports = [];
    for (const profile of deviceProfiles) viewports.push(await checkViewport(browser,profile,site,config,attach));
    const findings = viewports.flatMap(viewport => viewport.findings);
    findings.forEach((finding,index) => { finding.id = 'finding-' + (index+1); });
    const durationMs = Math.round(performance.now()-start);
    return { report:{ schemaVersion:1, lang:config.lang, target:site.label, durationMs, viewports }, images };
  } finally {
    try { if (browser) await browser.close(); } finally { await site.close(); }
  }
}

export function exitCode(report) {
  if (report.viewports.some(viewport => viewport.incomplete)) return 2;
  if (report.viewports.some(viewport => viewport.findings.some(finding => !finding.ignored && finding.severity === 'confirmed'))) return 1;
  return 0;
}
