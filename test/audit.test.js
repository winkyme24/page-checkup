import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { audit, exitCode } from '../src/audit.js';
import { configFor } from '../src/config.js';
import { interruptionLines, writeReport } from '../src/report.js';
import { score, printScores } from '../fixtures/score.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const fixture = name => join(root,'fixtures',name);
const config = await configFor();
const all = report => report.viewports.flatMap(viewport => viewport.findings);
test.after(printScores);
test('self-made bad page demonstrates the five checks', {timeout:115000}, async t => {
  const result = await audit(fixture('bad'),config);
  const { report } = result;
  assert.deepEqual(report.viewports.map(({width,height})=>[width,height]),[[390,844],[1366,768]]);
  score('bad',report);
  const issues = all(report);
  for (const [code,location,severity] of [
    ['contrastLow','#reading','confirmed'], ['overflowHit','#oversize','confirmed'],
    ['covered','#covered','confirmed'], ['clickFailed','#gate','review'],
    ['tabMissing','#excluded','review'], ['focusMissing','#trail','review'], ['keyFailed','#gate','review'],
    ['missing','/missing-map.png','confirmed'], ['unresponsive',null,'confirmed'],
  ]) {
    assert(issues.some(item => item.code === code && (!location || item.location === location) &&
      item.severity === severity), 'Expected '+code+' '+(location ?? '')+' '+severity+'\n'+JSON.stringify(report,null,2));
  }
  assert.equal(exitCode(report),1);
  assert(report.durationMs < 120000);
  const contrast = issues.find(issue => issue.code === 'contrastLow' && issue.location === '#reading');
  assert(contrast.evidence.ratio < 1.3);
  assert(contrast.evidence.sampleMs > 0);
  assert(result.images.has(contrast.screenshot));
  const out = await mkdtemp(join(tmpdir(),'checkup-test-'));
  t.after(() => rm(out,{recursive:true,force:true}));
  issues[0].evidence.untrusted = '<img src=x onerror=alert(1)>';
  await writeReport(out,result);
  const document = await readFile(join(out,'report.html'),'utf8');
  assert(document.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert(!document.includes('<img src=x onerror=alert(1)>'));
  assert(document.includes('data:image/png;base64,'));
  await assert.rejects(() => writeReport(out,result), {code:'EEXIST'});
});

test('good fixture stays clean with keyboard and pointer probes', {timeout:115000}, async () => {
  const {report} = await audit(fixture('good'),config);
  score('good',report);
  assert.deepEqual(all(report),[]);
  assert.equal(exitCode(report),0);
  for (const viewport of report.viewports) {
    assert(viewport.coverage.some(row => row.check === 'contrast' && row.evidence?.measurableElements > 0));
    assert(viewport.coverage.some(row => row.check === 'keyboard' && row.evidence?.activationKeystrokes === 2));
  }
});

test('a live modal excludes background controls', {timeout:115000}, async () => {
  const {report} = await audit(fixture('modal'),config);
  score('modal',report);
  assert(!all(report).some(issue => issue.location === '#under'));
  assert(report.viewports.every(viewport => viewport.coverage.some(row =>
    row.check === 'pointer' && row.evidence?.modalSelector === '#dialog')));
  assert.equal(exitCode(report),0);
});

test('a uniform viewport and its canvas are recorded for review', {timeout:115000}, async () => {
  const {report} = await audit(fixture('blank'),config);
  score('blank',report);
  for (const viewport of report.viewports) {
    assert.deepEqual(viewport.findings.map(({code,severity}) => [code,severity]),[
      ['blank','review'], ['emptyCanvas','review'],
    ]);
  }
  assert.equal(exitCode(report),0);
});

test('a focused button behind an opaque notice has direct evidence', {timeout:115000}, async () => {
  const {report} = await audit(fixture('focus-covered'),config);
  score('focus-covered',report);
  for (const viewport of report.viewports) {
    const finding = viewport.findings.find(row => row.code === 'focusCovered' && row.location === '#map-key');
    assert(finding, JSON.stringify(viewport,null,2));
    assert.equal(finding.severity,'confirmed');
    assert.equal(finding.evidence.blocker,'#notice');
  }
});

for (const name of ['static-text','custom-controls','fragment-stall']) {
  test('regression fixture '+name, {timeout:115000}, async () => {
    const trustedKeyboardControls = name === 'custom-controls' ? ['#labels','#grid','#remove'] : [];
    const {report} = await audit(fixture(name),{...config,trustedKeyboardControls});
    score(name,report);
    if (name === 'custom-controls') {
      for (const view of report.viewports) {
        assert.deepEqual(view.unverifiedKeys.map(({location,keys})=>[location,...keys]),[
          ['#remove','Enter','Space'],['#untrusted','Enter','Space'],
        ]);
      }
    }
  });
}

function assertInterrupted(report, code) {
  assert.equal(exitCode(report),2);
  assert.deepEqual(report.interruptions.filter(item=>item.code===code).map(item=>item.viewport),['mobile','desktop']);
  assert(report.interruptions.every(item=>item.checks.length));
  assert.equal(interruptionLines(report).length,report.interruptions.length);
  assert(!all(report).some(item=>item.severity==='confirmed'));
}

test('repeated dialogs interrupt both widths and appear before findings', {timeout:115000}, async t => {
  const result = await audit(fixture('repeated-dialogs'),config);
  assertInterrupted(result.report,'repeatedDialogs');
  const out = await mkdtemp(join(tmpdir(),'checkup-dialog-'));
  t.after(() => rm(out,{recursive:true,force:true}));
  await writeReport(out,result);
  for (const ext of ['html','md']) {
    const body = await readFile(join(out,'report.'+ext),'utf8');
    assert(body.indexOf('Repeated browser dialogs') > 0);
    assert(body.indexOf('Repeated browser dialogs') < body.indexOf('No findings'));
  }
});

test('an unresolved loading request is surfaced as incomplete, not a confirmed fault', {timeout:115000}, async t => {
  const server = createServer((request,response) => {
    if (request.url === '/waiting.png') {
      response.writeHead(200,{'content-type':'image/png'});
      response.flushHeaders();
      return;
    }
    response.writeHead(200,{'content-type':'text/html'});
    response.end('<meta name="viewport" content="width=device-width"><p>Garden map</p><img src="/waiting.png">');
  }).listen(0,'127.0.0.1');
  t.after(() => { server.closeAllConnections(); server.close(); });
  await new Promise(resolve=>server.once('listening',resolve));
  const {report} = await audit('http://127.0.0.1:'+server.address().port,config);
  assertInterrupted(report,'loadIncomplete');
});
