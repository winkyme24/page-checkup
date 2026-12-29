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
  {id:'desktop',width:1366,height:768,isMobile:false,hasTouch:false},
];
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));
const diagnostic = error => String(error?.message ?? error).split('\n')[0].slice(0,230);

async function checkViewport(browser, profile, site, config, attach) {
  const {id,width,height,isMobile,hasTouch} = profile;
  const start = performance.now();
  const viewport = { id,width,height, findings:[], coverage:[] };
  const completed = new Set();
  const interruptions = [];
  const relevant = checks.map(check => check.id).filter(check => id === 'mobile' || check !== 'overflow');
  function interrupt(code, affected, evidence) {
    if (affected.length) interruptions.push({ code, checks:affected, evidence, message:message(config.lang,code) });
  }
  let context;
  let timer;
  let stop;
  let timedOut = false;
  const aborted = new Promise(resolve => { stop = resolve; });
  timer = setTimeout(() => {
    timedOut = true;
    viewport.incomplete = true;
    interrupt('auditTimeout', relevant.filter(check => !completed.has(check)));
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
      const watch = watchStartup(page,site.url,policy, count => {
        if (timedOut) return;
        // Close the isolated context with the last dialog still open to stop a synchronous dialog loop.
        timedOut = true;
        viewport.incomplete = true;
        interrupt('repeatedDialogs', relevant.filter(check => !completed.has(check)), {count});
        stop();
        void context.close().catch(() => {});
      });
      let response;
      try {
        response = await page.goto(site.url,{waitUntil:'domcontentloaded',timeout:13000});
        watch.main(response?.status());
      } catch (error) {
        if (timedOut) return;
        viewport.incomplete = true;
        interrupt('navigationIncomplete',relevant);
        watch.main(undefined,String(error.message).split('\n')[0].slice(0,350));
      }
      const originalUrl = page.url().split('#')[0];
      if (/^https?:\/\//.test(originalUrl) && new URL(originalUrl).origin !== new URL(site.url).origin) {
        viewport.incomplete = true;
        interrupt('navigationIncomplete',relevant);
        return;
      }
      const targetChanged = () => page.url().split('#')[0] !== originalUrl;
      const { inspect, capture } = await isolated(context,page);
      await page.waitForLoadState('load',{timeout:1900}).catch(error => {
        if (!timedOut && error.name !== 'TimeoutError') throw error;
      });
      await sleep(350);
      const sampledWhileLoading = [];
      const visual = await inspect(() => ({
        scale:visualViewport?.scale ?? 1, layoutWidth:document.documentElement.clientWidth,
      }));
      const unscaled = Math.abs(visual.scale-1) <= 0.02;
      for (const {id:check,run:runCheck} of checks) {
        if (timedOut || targetChanged()) {
          if (!timedOut) {
            viewport.incomplete = true;
            interrupt('navigationIncomplete', relevant.filter(check => !completed.has(check)));
          }
          break;
        }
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
          if (!watch.loaded() && relevant.includes(check)) sampledWhileLoading.push(check);
          await runCheck({ viewport,config,page,inspect,capture,attach,add,note,watch,unscaled,
            localFixture:site.label===null,
            restrictInteraction:policy.restrict,targetChanged });
          if (!timedOut) completed.add(check);
        } catch (error) {
          viewport.incomplete = true;
          if (!timedOut) interrupt('checkIncomplete', [check]);
          note('skipped','failed',{ diagnostic:diagnostic(error) });
        }
      }
      if (!timedOut && sampledWhileLoading.length) {
        const loaded = watch.loaded();
        interrupt(loaded ? 'loadedDuringAudit' : 'loadIncomplete',sampledWhileLoading);
        if (!loaded) viewport.incomplete = true;
      }
    } catch (error) {
      viewport.incomplete = true;
      if (!timedOut) {
        viewport.diagnostic = diagnostic(error);
        interrupt('checkIncomplete', relevant.filter(check => !completed.has(check)));
      }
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
  if (interruptions.length) viewport.interruptions = interruptions;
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
    if (process.platform==='win32') {
      // LCD subpixel coverage differs across RGB channels and can make a recolored glyph look like background motion.
      args.push('--enable-gpu', '--disable-lcd-text');
    }
    browser = await chromium.launch({ channel:'chromium',chromiumSandbox:true,timeout:12000,
      ignoreDefaultArgs:config.allowSoftwareWebGL ? [] : ['--enable-unsafe-swiftshader'],
      args });
    const viewports = [];
    for (const profile of deviceProfiles) viewports.push(await checkViewport(browser,profile,site,config,attach));
    const findings = viewports.flatMap(viewport => viewport.findings);
    findings.forEach((finding,index) => { finding.id = 'finding-' + (index+1); });
    const durationMs = Math.round(performance.now()-start);
    const interruptions = viewports.flatMap(view => (view.interruptions ?? []).map(item => ({ viewport:view.id,...item })));
    return { report:{ schemaVersion:1, lang:config.lang, target:site.label, durationMs, interruptions, viewports }, images };
  } finally {
    try { if (browser) await browser.close(); } finally { await site.close(); }
  }
}

export function exitCode(report) {
  if (report.viewports.some(viewport => viewport.incomplete)) return 2;
  if (report.viewports.some(viewport => viewport.findings.some(finding => !finding.ignored && finding.severity === 'confirmed'))) return 1;
  return 0;
}
