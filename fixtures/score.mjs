import assert from 'node:assert/strict';

const plans = {
  bad: {
    contrast: [['both','contrastLow','#reading','confirmed']],
    overflow: [['mobile','overflowHit','#oversize','confirmed']],
    pointer: [['both','covered','#covered','confirmed'],['both','clickFailed','#gate','review']],
    keyboard: [['both','tabMissing','#excluded','review'],['both','focusMissing','#trail','review'],
      ['both','keyFailed','#gate','review','Enter'],['both','keyFailed','#gate','review','Space']],
    startup: [['both','missing','/missing-map.png','confirmed'],['both','unresponsive',null,'confirmed']],
  },
  good: {},
  modal: {},
  blank: {startup:[['both','blank',null,'review'],['both','emptyCanvas','body:nth-child(2) > canvas:nth-child(1)','review']]},
  'focus-covered': {
    pointer:[['both','covered','#map-key','confirmed']],
    keyboard:[['both','focusCovered','#map-key','confirmed']],
  },
  'static-text': {contrast:[['both','contrastLow','#caption','confirmed']]},
  'custom-controls': {keyboard:[
    ['both','customKeyFailed','#labels','review','Space'],['both','customKeyFailed','#grid','review','Enter'],
  ]},
  'fragment-stall': {pointer:[['both','fragmentUnchanged','#jump','review']]},
};

const checks = ['contrast','overflow','pointer','keyboard','startup'];
const scored = new Map();

export function score(name, report) {
  const rows = Object.fromEntries(checks.map(key=>[key,[0,0,0,0,0,0]]));
  const expected = plans[name];
  assert(expected, 'Missing fixture plan for '+name);
  for (const viewport of report.viewports) {
    const observed = viewport.findings.filter(item => !item.ignored);
    for (const [check, conditions] of Object.entries(expected)) {
      const row = rows[check];
      for (const [profile,code,location,severity,key] of conditions) {
        if (profile !== 'both' && profile !== viewport.id) continue;
        row[0]++;
        const match = observed.findIndex(f => f.check===check && f.code===code &&
          (location===null && code==='unresponsive' || (f.location ?? null)===location) && f.evidence?.key===key);
        if (match === -1) {
          row[3]++;
          continue;
        }
        const actual = observed.splice(match,1)[0];
        row[actual.severity==='confirmed'?1:2]++;
        if (severity==='review' && actual.severity==='confirmed') row[4]++;
      }
    }
    for (const extra of observed) rows[extra.check][extra.severity==='confirmed'?4:5]++;
  }
  scored.set(name, rows);
  assert(!Object.values(rows).some(row=>row.slice(3).some(Boolean)),
    [name+' unexpected findings or misses '+JSON.stringify(rows),JSON.stringify(report)].join('\n'));
}

export function printScores() {
  assert.equal(scored.size,Object.keys(plans).length);
  const total = [0,0,0,0,0,0];
  console.log('Fixture findings by viewport and key');
  console.log('Check | Expected | Confirmed hits | Review-only hits | Misses | False confirmed | Extra review');
  for (const check of checks) {
    const row = [0,0,0,0,0,0];
    for (const runs of scored.values()) runs[check].forEach((n,i)=>row[i]+=n);
    row.forEach((n,i)=>total[i]+=n);
    console.log([check,...row].join(' | '));
  }
  console.log(['Total',...total].join(' | '));
}
