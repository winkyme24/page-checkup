import { decode, distance, pixelIndex, region } from '../pixels.js';

function controls({select, rect, onscreen, controlQuery, modal, eligible, name, disclosure}, onlyActive) {
  const activeModal = modal();
  const active = document.activeElement;
  if (onlyActive) {
    const el = active;
    if (!el || el === document.body) return { location:null, scrollX, scrollY };
    const r = rect(el);
    return { location:select(el), rectangle:r, scrollX, scrollY,
      name:name(el), safe:disclosure(el), open:disclosure(el) ? el.parentElement.open : undefined,
      checkFocus:el.matches(controlQuery) && eligible(el,activeModal) && onscreen(r) };
  }
  const managed = '[role=tablist],[role=menu],[role=menubar],[role=listbox],[role=toolbar],[role=grid],[role=tree],[role=radiogroup],[aria-activedescendant]';
  return [...document.querySelectorAll(controlQuery)].filter(el =>
    el.matches('button[tabindex],a[href][tabindex],summary[tabindex],input[type=button][tabindex],[role=button],[role=link]') &&
    el.tabIndex < 0 && eligible(el,activeModal) && !el.closest(managed) &&
    !(el.localName === 'summary' && !disclosure(el)) &&
    onscreen(rect(el)) && el.contains(document.elementFromPoint(
      el.getBoundingClientRect().x + el.getBoundingClientRect().width/2,
      el.getBoundingClientRect().y + el.getBoundingClientRect().height/2))
  ).slice(0,12).map(el => ({ location:select(el), rectangle:rect(el), name:name(el), tabIndex:el.getAttribute('tabindex') }));
}

function unchanged(before, after, bounds) {
  const a = decode(before);
  const b = decode(after);
  if (a.width !== b.width || a.height !== b.height) return false;
  const area = region(a,bounds,10);
  if (area.right-area.left < 10 || area.bottom-area.top < 10) return false;
  let changed = 0;
  for (let y = area.top; y < area.bottom; y++) {
    for (let x = area.left; x < area.right; x++) {
      const i = pixelIndex(a,x,y);
      if (distance(a.data,i,b.data) >= 16 && ++changed >= 8) return false;
    }
  }
  return true;
}

export default {
  id:'keyboard',
  async run({ inspect, page, capture, attach, note, add, restrictInteraction, targetChanged }) {
    const excluded = await inspect(controls,false);
    const excludedEvidence = excluded.length ? await capture() : null;
    const visited = new Set();
    let checkedFocus = 0;
    let activations = 0;
    let pendingSafe = null;
    restrictInteraction();
    for (let index = 0; index < 18; index++) {
      const beforeState = await inspect(controls,true);
      const before = await capture();
      await page.keyboard.press('Tab');
      if (targetChanged()) break;
      await new Promise(resolve => setTimeout(resolve,100));
      const focused = await inspect(controls,true);
      if (!focused.location) continue;
      if (visited.has(focused.location)) break;
      visited.add(focused.location);
      if (focused.safe && !pendingSafe) pendingSafe = focused.location;
      if (!focused.checkFocus || beforeState.scrollX !== focused.scrollX || beforeState.scrollY !== focused.scrollY) continue;
      checkedFocus++;
      const after = await capture();
      if (unchanged(before,after,focused.rectangle)) {
        add({ code:'focusMissing', severity:'review', location:focused.location, rectangle:focused.rectangle,
          fix:'focusFix', screenshot:await attach(after), evidence:{ control:focused.name, tabStep:index+1,
            beforeScreenshot:await attach(before), comparedPaddingPx:10 } });
      }
      if (pendingSafe === focused.location && !activations) {
        for (const key of ['Enter','Space']) {
          if (targetChanged()) break;
          const state = await inspect(controls,true);
          if (state.location !== pendingSafe || !state.safe) break;
          const summary = page.locator('css='+state.location).and(page.locator('css=details > summary'));
          await summary.press(key,{timeout:1300});
          activations++;
          await new Promise(resolve => setTimeout(resolve,180));
          if (targetChanged()) break;
          const next = await inspect(controls,true);
          if (next.location !== state.location || next.open === state.open) {
            add({ code:'keyFailed', severity:'review', location:state.location, rectangle:state.rectangle,
              fix:'keyFix', screenshot:await attach(await capture()), evidence:{ control:state.name, key,
                openBefore:state.open, openAfter:next.open, focusAfter:next.location } });
          }
        }
      }
    }
    if (!targetChanged() && excluded.length) {
      const findings = excluded.filter(item => !visited.has(item.location));
      let picture;
      for (const item of findings) {
        picture ??= await attach(excludedEvidence);
        add({ code:'tabMissing', severity:'review', location:item.location, rectangle:item.rectangle,
          fix:'tabFix', screenshot:picture, evidence:{ control:item.name, explicitTabIndex:item.tabIndex,
            visitedInSample:visited.size } });
      }
    }
    note(visited.size || excluded.length ? 'partial' : 'skipped','keyboardNote',{
      visitedFocusTargets:visited.size, comparedFocusTargets:checkedFocus, activationKeystrokes:activations,
    });
  },
};
