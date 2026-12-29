import { decode, distance, pixelIndex, ratio, region } from '../pixels.js';

function textRuns({select, rect, visible, onscreen}) {
  const results = [];
  let unsupported = 0;
  const walker = document.createTreeWalker(document.body ?? document.documentElement, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent.trim().replace(/\s+/g, ' ');
    const el = node.parentElement;
    if (!text || !el || el.closest('script,style,template,noscript,canvas,svg,textarea,select,:disabled,[aria-disabled=true],[inert]')) continue;
    const bounds = rect(el);
    if (!visible(el,bounds) || !onscreen(bounds)) continue;
    const style = getComputedStyle(el);
    const color = style.webkitTextFillColor.match(/^rgb\((\d+), (\d+), (\d+)\)$/)?.slice(1).map(Number);
    if (!color || style.textShadow !== 'none' || style.backgroundClip.includes('text') || style.webkitTextStrokeWidth !== '0px' ||
        [...el.children].some(child => child.textContent.trim())) {
      unsupported++;
      continue;
    }
    let supported = true;
    for (let ancestor = el; ancestor; ancestor = ancestor.parentElement) {
      const css = getComputedStyle(ancestor);
      if (css.opacity !== '1' || css.mixBlendMode !== 'normal' || css.filter !== 'none') {
        supported = false;
        break;
      }
    }
    if (!supported) { unsupported++; continue; }
    const range = document.createRange();
    range.selectNodeContents(node);
    const lines = [...range.getClientRects()].map(rect).filter(r => onscreen(r) && r.width >= 4 && r.height >= 6);
    if (lines.length) results.push({ location:select(el), text:text.slice(0,130), color, lines:lines.slice(0,8),
      required:parseFloat(style.fontSize) >= 24 || (parseFloat(style.fontSize) >= 18.66 && parseInt(style.fontWeight,10) >= 700)
        ? 3 : 4.5 });
    if (results.length === 95) return { runs:results, unsupported, capped:true };
  }
  return { runs:results, unsupported, capped:false };
}

const marker = [255, 0, 241];
const directions = [[-1,0],[1,0],[0,-1],[0,1]];

function percentileSummary(scores) {
  scores.sort((a,b) => a-b);
  return { low:scores[Math.floor(scores.length * 0.2)], typical:scores[Math.floor(scores.length * 0.75)],
    count:scores.length };
}

function nearbyRatio(image, mask, area, foreground) {
  const scores = [];
  for (let y = area.top; y < area.bottom; y += 2) {
    for (let x = area.left; x < area.right; x += 2) {
      const i = pixelIndex(image,x,y);
      if (distance(mask.data,i,marker,0) > 14 || distance(image.data,i,foreground,0) > 10) continue;
      const adjacent = [];
      for (const [dx,dy] of directions) {
        for (let offset = 3; offset <= 7; offset++) {
          const nx=x+dx*offset, ny=y+dy*offset;
          if (nx < area.left || ny < area.top || nx >= area.right || ny >= area.bottom) break;
          const j = pixelIndex(image,nx,ny);
          if (distance(mask.data,j,marker,0) > 90 && distance(image.data,j,foreground,0) >= 18) {
            adjacent.push(j);
            break;
          }
        }
      }
      if (adjacent.length < 3 || adjacent.some(j => distance(image.data,j,image.data,adjacent[0]) > 14)) continue;
      scores.push(Math.max(...adjacent.map(j => ratio(image.data,i,image.data,j))));
    }
  }
  if (scores.length < 8) return null;
  return { ...percentileSummary(scores), method:'nearby', actualPixels:scores.length };
}

function lineRatio(a,b,mask,c, run, line) {
  const area = region(a,line);
  const scores = [];
  let moved = 0;
  let backgroundPixels = 0;
  let maskPixels = 0;
  const fg = run.color;
  let actualPixels = 0;
  for (let y = area.top; y < area.bottom; y++) {
    for (let x = area.left; x < area.right; x++) {
      const i = pixelIndex(a,x,y);
      if (distance(mask.data,i,marker,0) > 14) {
        if (distance(a.data,i,c.data) > 8 || distance(a.data,i,b.data) > 8) moved++;
        backgroundPixels++;
        continue;
      }
      if (distance(mask.data,i,b.data) < 22) continue;
      maskPixels++;
      if (distance(a.data,i,c.data) > 8 || distance(a.data,i,fg,0) > 11) continue;
      if (distance(a.data,i,b.data) > 4) actualPixels++;
      scores.push(ratio(a.data,i,b.data));
    }
  }
  if (moved > Math.max(5, backgroundPixels * 0.09)) return nearbyRatio(a,mask,area,fg);
  if (scores.length < 4 || scores.length < maskPixels * 0.65) return null;
  return { ...percentileSummary(scores), method:'paired', actualPixels };
}

export default {
  id:'contrast',
  async run({ inspect, capture, attach, config, note, add }) {
    const worst = new Map();
    const measured = new Set();
    const seen = new Set();
    let unsupported = 0;
    let capped = false;
    const start = performance.now();
    for (const time of config.sampleTimesMs) {
      await new Promise(resolve => setTimeout(resolve, Math.max(0, time - (performance.now() - start))));
      const snapshot = await inspect(textRuns);
      unsupported = Math.max(unsupported,snapshot.unsupported);
      capped ||= snapshot.capped;
      const runs = snapshot.runs;
      if (!runs.length) continue;
      const selectors = [...new Set(runs.map(run => run.location))];
      const elapsed = Math.round(performance.now() - start);
      const original = await capture();
      const selector = selectors.join(',\n');
      const hidden = await capture({style:selector + '{-webkit-text-fill-color:transparent!important}'});
      const marked = await capture({style:selector + '{-webkit-text-fill-color:rgb(255,0,241)!important}'});
      const repeat = await capture();
      const [a,b,mask,c] = [original,hidden,marked,repeat].map(decode);
      if ([b,mask,c].some(img => img.width !== a.width || img.height !== a.height)) continue;
      let frameName;
      for (const run of runs) {
        seen.add(run.location);
        for (const line of run.lines) {
          const sample = lineRatio(a,b,mask,c,run,line);
          if (!sample) continue;
          measured.add(run.location);
          if (sample.low >= run.required - 0.10) continue;
          if (sample.method === 'nearby' && sample.typical >= run.required * 0.82) continue;
          const severity = sample.method === 'paired' && sample.typical < run.required - 0.20 ? 'confirmed' : 'review';
          const previous = worst.get(run.location);
          if (previous && (previous.severity === severity ? previous.low <= sample.low : previous.severity === 'confirmed')) continue;
          frameName ??= await attach(original);
          worst.set(run.location, { severity, location:run.location, rectangle:line, screenshot:frameName,
            code:'contrastLow', fix:'contrastFix', low:sample.low, evidence:{
              text:run.text, ratio:Number(sample.low.toFixed(2)), upperSampleRatio:Number(sample.typical.toFixed(2)),
              requiredRatio:run.required, sampleMs:elapsed, glyphPixels:sample.count,
              visuallyDifferentPixels:sample.actualPixels, backgroundMethod:sample.method,
            } });
        }
      }
    }
    for (const finding of worst.values()) {
      const {low,...result} = finding;
      add(result);
    }
    note(measured.size ? 'partial' : 'skipped', 'contrastNote', {
      measurableElements:measured.size, seenElements:seen.size, unsupportedTextRuns:unsupported,
      candidatesCapped:capped, requestedSampleTimesMs:config.sampleTimesMs,
    });
  },
};
