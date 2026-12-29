import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { audit, exitCode } from '../src/audit.js';
import { configFor } from '../src/config.js';
import { writeReport } from '../src/report.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const fixture = name => join(root,'fixtures',name);
const config = await configFor();
const all = report => report.viewports.flatMap(viewport => viewport.findings);
test('self-made bad page demonstrates the five checks', {timeout:115000}, async t => {
  const result = await audit(fixture('bad'),config);
  const { report } = result;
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
  assert.deepEqual(all(report),[]);
  assert.equal(exitCode(report),0);
  for (const viewport of report.viewports) {
    assert(viewport.coverage.some(row => row.check === 'contrast' && row.evidence?.measurableElements > 0));
    assert(viewport.coverage.some(row => row.check === 'keyboard' && row.evidence?.activationKeystrokes === 2));
  }
});

test('a live modal excludes background controls', {timeout:115000}, async () => {
  const {report} = await audit(fixture('modal'),config);
  assert(!all(report).some(issue => issue.location === '#under'));
  assert(report.viewports.every(viewport => viewport.coverage.some(row =>
    row.check === 'pointer' && row.evidence?.modal === '#dialog')));
  assert.equal(exitCode(report),0);
});

test('a uniform viewport and its canvas are recorded for review', {timeout:115000}, async () => {
  const {report} = await audit(fixture('blank'),config);
  for (const viewport of report.viewports) {
    assert.deepEqual(viewport.findings.map(({code,severity}) => [code,severity]),[
      ['blank','review'], ['emptyCanvas','review'],
    ]);
  }
  assert.equal(exitCode(report),0);
});

test('a focused button behind an opaque notice has direct evidence', {timeout:115000}, async () => {
  const {report} = await audit(fixture('focus-covered'),config);
  for (const viewport of report.viewports) {
    const finding = viewport.findings.find(row => row.code === 'focusCovered' && row.location === '#map-key');
    assert(finding, JSON.stringify(viewport,null,2));
    assert.equal(finding.severity,'confirmed');
    assert.equal(finding.evidence.blocker,'#notice');
  }
});
