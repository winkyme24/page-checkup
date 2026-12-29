import { mkdir, open, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { message } from './messages.js';

const html = val => String(val ?? '').replace(/[&<>"']/g, ch =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const markdown = val => html(val).replace(/([\\`*_{}\[\]()#+\-.!|>~])/g,'\\$1')
  .replace(/[\r\n\u2028\u2029]+/g,' ');
const json = value => JSON.stringify(value,null,2);
const evidenceCode = value => json(value).split('\n').map(line => '    ' + line).join('\n');
const count = (findings, key) => findings.filter(f => key === 'ignored' ? f.ignored : !f.ignored && f.severity === key).length;
const validName = name => /^evidence-\d{3,}\.png$/.test(name);

export function interruptionLines(report) {
  const m = key => message(report.lang,key);
  return (report.interruptions ?? []).map(item =>
    m(item.viewport) + ' · ' + item.message + ' · ' + item.checks.map(m).join(', '));
}

function localizedEvidence(lang,value) {
  if (Array.isArray(value)) return value.map(item => localizedEvidence(lang,item));
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key,item]) => [
    message(lang,key), key === 'backgroundMethod' ? message(lang,item) : localizedEvidence(lang,item),
  ]));
}

function reportMarkdown(report) {
  const m = key => message(report.lang,key);
  const details = value => localizedEvidence(report.lang,value);
  return [
    '# '+m('title'),'',
    markdown(report.target ?? m('local'))+' · '+(report.durationMs/1000).toFixed(1)+' s','',m('scope'),'',
    ...(report.interruptions?.length ? ['## '+m('affectedChecks'),'',...interruptionLines(report).map(line => '- '+markdown(line)),''] : []),
    ...report.viewports.flatMap(viewport => [
      '## '+m(viewport.id)+' · '+viewport.width+' × '+viewport.height,'',
      ...['confirmed','review','ignored'].map(key => '- '+m(key)+' · '+count(viewport.findings,key)),'',
      ...viewport.findings.flatMap(finding => [
        '### '+m(finding.check)+' · '+markdown(finding.title),'',
        '**'+m(finding.ignored ? 'ignored' : finding.severity)+'**'+(finding.location ? ' · '+markdown(finding.location) : ''),'',
        ...(finding.ignored ? [m('reason')+' · '+markdown(finding.ignoreReason),''] : []),
        m('fix')+' · '+markdown(finding.fix),'',
        evidenceCode(details({...finding.evidence, rectangle:finding.rectangle})),'',
        ...(validName(finding.screenshot) ? ['['+m('screenshot')+']('+finding.screenshot+')',''] : []),
        ...(validName(finding.evidence?.beforeScreenshot) ? ['['+m('before')+']('+finding.evidence.beforeScreenshot+')',''] : []),
      ]),
      ...(!viewport.findings.length ? [m('empty'),''] : []),
      ...(validName(viewport.overviewScreenshot) ? ['['+m('overview')+']('+viewport.overviewScreenshot+')',''] : []),
      ...(viewport.unverifiedKeys?.length ? ['### '+m('unverifiedKeys'),'',
        ...viewport.unverifiedKeys.map(row => '- '+markdown(formatKeys(m,row))), ''] : []),
      '### '+m('coverage'),'',
      ...viewport.coverage.map(row => '- '+m(row.check)+' · '+m(row.status)+' · '+markdown(row.message) +
        (row.evidence ? ' · '+markdown(JSON.stringify(details(row.evidence))) : '')),
      '',
    ]),
  ].join('\n');
}

function formatKeys(m,row) {
  return row.name + ' (' + row.location + ') · ' + row.keys.map(m).join(', ') + ' · ' + m(row.reason);
}

function reportHtml(report, images) {
  const m = key => html(message(report.lang,key));
  const details = value => html(json(localizedEvidence(report.lang,value)));
  const rendered = new Set();
  function picture(name,label) {
    if (!validName(name) || !images.has(name)) return '';
    if (rendered.has(name)) return '<a href="#'+name+'">'+label+'</a>';
    rendered.add(name);
    return '<figure id="'+name+'"><img loading="lazy" alt="'+label+'" src="data:image/png;base64,'+
      images.get(name).toString('base64')+'"><figcaption>'+label+'</figcaption></figure>';
  }
  const findings = viewport => viewport.findings.map(f => {
    const status = f.ignored ? 'ignored' : f.severity;
    return '<article id="'+html(f.id)+'"><div class="heading"><span class="pill '+status+'">'+m(status)+'</span><span>'+
      m(f.check)+'</span></div><h3>'+html(f.title)+'</h3>'+
      (f.location ? '<p><strong>'+m('location')+'</strong> <code>'+html(f.location)+'</code></p>' : '')+
      (f.ignored ? '<p><strong>'+m('reason')+'</strong> '+html(f.ignoreReason)+'</p>' : '')+
      '<p><strong>'+m('fix')+'</strong> '+html(f.fix)+'</p>'+
      '<details open><summary>'+m('evidence')+'</summary><pre>'+details({...f.evidence,rectangle:f.rectangle})+'</pre></details>'+
      '<div class="shots">'+picture(f.screenshot,m('screenshot'))+picture(f.evidence?.beforeScreenshot,m('before'))+'</div></article>';
  }).join('');
  return '<!doctype html><html lang="'+html(report.lang === 'zh' ? 'zh-CN' : 'en')+'"><head><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'+
    '<title>'+m('title')+'</title><style>'+
    ':root{font-family:system-ui,sans-serif;color:#162635;background:#edf2f1;line-height:1.5}*{box-sizing:border-box}'+
    'body{margin:0}header{background:#132d31;color:#f3fbf8;padding:2.4rem max(1rem,calc((100% - 66rem)/2))}'+
    'h1{margin:0;font-size:clamp(2.2rem,5vw,3.6rem);letter-spacing:-.055em;line-height:1.1}header p{margin:.65rem 0 0;overflow-wrap:anywhere}'+
    'main{max-width:68rem;padding:0 1rem 3rem;margin:auto}nav{display:flex;gap:.75rem;padding:1.25rem 0 .15rem}a{color:#075c52}'+
    'nav a{background:white;border:1px solid #cadbd5;border-radius:.5rem;padding:.4rem .75rem;text-decoration:none;font-weight:650}'+
    'section{padding:1rem 0}h2{margin:0;font-size:1.55rem}h3{font-size:1.2rem;margin:.65rem 0 .5rem}'+
    '.summary,.heading{display:flex;gap:.5rem;flex-wrap:wrap;margin:.4rem 0 .8rem;align-items:center}'+
    '.pill{font-weight:700;font-size:.86rem;border-radius:.4rem;background:#e6ebee;padding:.22rem .52rem}'+
    '.confirmed{background:#fde4e0;color:#831f20}.review{background:#f9edcf;color:#664206}.ignored{color:#344152}'+
    'article,.coverage{background:white;border:1px solid #d0dfdb;border-radius:.65rem;margin:.9rem 0;padding:1rem 1.2rem}'+
    'article p{margin:.55rem 0;overflow-wrap:anywhere}summary{cursor:pointer;font-weight:650}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#edf4f2;padding:.65rem;border-radius:.35rem}'+
    '.shots{display:flex;gap:1rem;align-items:flex-start;flex-wrap:wrap}figure{margin:.5rem 0;max-width:min(100%,39rem)}'+
    'img{display:block;max-width:100%;height:auto;border:1px solid #c6d6d1;border-radius:.4rem}figcaption{font-size:.85rem;margin-top:.25rem}'+
    '.coverage li{margin:.45rem 0;overflow-wrap:anywhere}</style></head><body><header><h1>'+m('title')+
    '</h1><p>'+html(report.target ?? message(report.lang,'local'))+' · '+(report.durationMs/1000).toFixed(1)+' s</p><p>'+m('scope')+'</p></header><main>'+
    (report.interruptions?.length ? '<aside class="coverage"><strong>'+m('affectedChecks')+'</strong><ul>'+
      interruptionLines(report).map(line => '<li>'+html(line)+'</li>').join('')+'</ul></aside>' : '')+
    '<nav>'+report.viewports.map(v => '<a href="#'+html(v.id)+'">'+m(v.id)+'</a>').join('')+'</nav>'+
    report.viewports.map(v => '<section id="'+html(v.id)+'"><h2>'+m(v.id)+' · '+v.width+' × '+v.height+'</h2><p class="summary">'+
      ['confirmed','review','ignored'].map(key=>'<span class="pill '+key+'">'+m(key)+' · '+count(v.findings,key)+'</span>').join('')+
      '</p>'+(!v.findings.length?'<p>'+m('empty')+'</p>':findings(v))+
      (validName(v.overviewScreenshot)?'<details class="coverage"><summary>'+m('overview')+'</summary>'+
        picture(v.overviewScreenshot,m('overview'))+'</details>':'')+
      (v.unverifiedKeys?.length ? '<details class="coverage" open><summary>'+m('unverifiedKeys')+'</summary><ul>'+
        v.unverifiedKeys.map(row => '<li>'+html(formatKeys(key=>message(report.lang,key),row))+'</li>').join('')+'</ul></details>' : '')+
      '<details class="coverage" open><summary>'+m('coverage')+'</summary><ul>'+
      v.coverage.map(row=>'<li><strong>'+m(row.check)+'</strong> · '+m(row.status)+' · '+html(row.message)+
        (row.evidence?'<pre>'+details(row.evidence)+'</pre>':'')+'</li>').join('')+'</ul></details></section>').join('')+
    '</main></body></html>';
}

export async function writeReport(out,{report,images}) {
  await mkdir(out,{recursive:true});
  const referenced = new Set(report.viewports.flatMap(v => v.findings.flatMap(f => [f.screenshot,f.evidence?.beforeScreenshot])));
  for (const viewport of report.viewports) referenced.add(viewport.overviewScreenshot);
  const files = new Map([
    ['report.json',json(report)+'\n'],
    ['report.md',reportMarkdown(report)+'\n'],
    ['report.html',reportHtml(report,images)],
  ]);
  for (const [name,bytes] of images) if (validName(name) && referenced.has(name)) files.set(name,bytes);
  const created = [];
  try {
    for (const [name,data] of files) {
      const path = join(out,name);
      const handle = await open(path,'wx');
      created.push(path);
      try { await handle.writeFile(data); }
      finally { await handle.close(); }
    }
  } catch (error) {
    await Promise.allSettled(created.map(path => unlink(path)));
    throw error;
  }
}
