function measure({select, rect, visible}) {
  const width = document.documentElement.clientWidth;
  const scrollWidth = document.scrollingElement.scrollWidth;
  const root = getComputedStyle(document.documentElement).overflowX;
  const body = document.body ? getComputedStyle(document.body).overflowX : 'visible';
  const clippedRoot = ['hidden','clip'].includes(root) ||
    (root==='visible' && ['hidden','clip'].includes(body));
  const candidates = [];
  if (scrollWidth <= width + 2 || clippedRoot) return {width, scrollWidth, candidates, clippedRoot};
  for (const el of document.body?.querySelectorAll('*') ?? []) {
    if (el instanceof SVGElement && el.localName !== 'svg') continue;
    const bounds = rect(el);
    const right = bounds.x + bounds.width;
    if (right <= width + 2 || !visible(el,bounds) || getComputedStyle(el).position === 'fixed') continue;
    if (Math.abs(scrollWidth - right) > 3) continue;
    let clipped = false;
    for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      if (getComputedStyle(p).overflowX !== 'visible' && right > p.getBoundingClientRect().right + 2) {
        clipped = true;
        break;
      }
    }
    if (clipped || candidates.some(candidate => candidate.element.contains(el) &&
      Math.abs(candidate.element.getBoundingClientRect().right - right) < 1)) continue;
    candidates.push({ element:el, location:select(el), rectangle:bounds, right });
    if (candidates.length === 8) break;
  }
  return { width, scrollWidth, candidates:candidates.map(({element,...candidate}) => candidate) };
}

export default {
  id:'overflow',
  async run({ viewport, inspect, add, note, capture, attach, page }) {
    if (viewport.id !== 'mobile') {
      note('skipped','overflowDesktop');
      return;
    }
    const first = await inspect(measure);
    await new Promise(resolve => setTimeout(resolve,250));
    const second = await inspect(measure);
    const evidence = { viewportWidth:second.width, documentWidth:second.scrollWidth,
      overflowPx:second.scrollWidth - second.width };
    if (second.clippedRoot) {
      note('skipped','overflowClipped',evidence);
      return;
    }
    note('checked','overflowLimit',evidence);
    if (second.scrollWidth <= second.width + 2) return;
    const same = second.candidates.filter(candidate => first.candidates.some(initial =>
      initial.location === candidate.location && Math.abs(initial.right-candidate.right) < 2));
    // Exact attribution is ambiguous when several independent elements reach the same edge.
    if (same.length !== 1 || second.candidates.length !== 1) {
      add({ code:'overflowUnknown', severity:'review', evidence:{...evidence, candidates:second.candidates},
        fix:'overflowFix', screenshot:await attach(await capture()) });
      return;
    }
    const candidate = same[0];
    if (candidate.rectangle.y >= viewport.height || candidate.rectangle.y + candidate.rectangle.height <= 0) {
      const locator = page.locator('css=' + candidate.location);
      await locator.scrollIntoViewIfNeeded({timeout:1500}).catch(() => {});
    }
    const position = await inspect(({rect},selector) => {
      const el = document.querySelector(selector);
      return el && { rectangle:rect(el), scrollX, scrollY };
    }, candidate.location);
    add({ ...candidate, rectangle:position?.rectangle ?? candidate.rectangle, code:'overflowHit',
      severity:'confirmed', evidence:{...evidence, rightEdge:candidate.right, scrollX:position?.scrollX, scrollY:position?.scrollY},
      fix:'overflowFix', screenshot:await attach(await capture()) });
    if (position?.scrollX || position?.scrollY) {
      await inspect(() => scrollTo({left:0,top:0,behavior:'instant'}));
    }
  },
};
