import { decode, distance, pixelIndex, region } from '../pixels.js';

function controls({select, rect, onscreen, controlQuery, modal, eligible, name, disclosure,
  customButtonQuery, customButton, safeCustomState}, {onlyActive,trusted}) {
  const activeModal = modal();
  const active = document.activeElement;
  if (onlyActive) {
    const el = active;
    if (!el || el === document.body) return { location:null, scrollX, scrollY };
    const r = rect(el);
    let blocker = null;
    if (r.x >= 0 && r.y >= 0 && r.x+r.width <= innerWidth && r.y+r.height <= innerHeight &&
        r.width >= 12 && r.height >= 10) {
      const hits = [[.25,.25],[.75,.25],[.5,.5],[.25,.75],[.75,.75]].map(([x,y]) =>
        document.elementsFromPoint(r.x+r.width*x,r.y+r.height*y));
      if (hits.every(stack => !el.contains(stack[0]) && stack.some(node => el.contains(node)))) {
        for (let cover = hits[0][0]; cover && !cover.contains(el); cover = cover.parentElement) {
          const css = getComputedStyle(cover);
          const bounds = cover.getBoundingClientRect();
          if (!/^rgb\(/.test(css.backgroundColor) || css.opacity !== '1' ||
              cover.getAnimations().some(animation => animation.playState === 'running')) continue;
          if (bounds.left > r.x || bounds.top > r.y || bounds.right < r.x+r.width || bounds.bottom < r.y+r.height ||
              !hits.every(stack => cover.contains(stack[0]))) continue;
          blocker = select(cover);
          break;
        }
      }
    }
    const safe = disclosure(el) && eligible(el,activeModal);
    return { location:select(el), rectangle:r, scrollX, scrollY,
      name:name(el), blocker, safe, state:safe ? {attr:'open',value:el.parentElement.open} : safeCustomState(el,trusted),
      checkFocus:(el.matches(controlQuery) || Boolean(safeCustomState(el,trusted))) && eligible(el,activeModal) && onscreen(r) };
  }
  const managed = '[role=tablist],[role=menu],[role=menubar],[role=listbox],[role=toolbar],[role=grid],[role=tree],[role=radiogroup],[aria-activedescendant]';
  const excluded = [...document.querySelectorAll(controlQuery)].filter(el =>
    el.matches('button[tabindex],a[href][tabindex],summary[tabindex],input[type=button][tabindex],[role=button],[role=link]') &&
    el.tabIndex < 0 && eligible(el,activeModal) && !el.closest(managed) &&
    !(el.localName === 'summary' && !disclosure(el)) &&
    onscreen(rect(el)) && el.contains(document.elementFromPoint(
      el.getBoundingClientRect().x + el.getBoundingClientRect().width/2,
      el.getBoundingClientRect().y + el.getBoundingClientRect().height/2))
  ).slice(0,12).map(el => ({ location:select(el), rectangle:rect(el), name:name(el), tabIndex:el.getAttribute('tabindex') }));
  const custom = [...document.querySelectorAll(customButtonQuery)]
    .filter(el => customButton(el) && eligible(el,null))
    .map(el => ({location:select(el), name:name(el), optedIn:Boolean(safeCustomState(el,trusted))}));
  return {excluded,custom};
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
  async run({ inspect, page, capture, attach, note, add, viewport, config, localFixture, restrictInteraction, targetChanged }) {
    const trusted = localFixture ? config.trustedKeyboardControls : [];
    const active = () => inspect(controls,{onlyActive:true,trusted});
    const {excluded,custom} = await inspect(controls,{onlyActive:false,trusted});
    const keys = ['Enter','Space'];
    const pending = new Map(custom.map(({optedIn,...item}) => [item.location,{
      ...item,keys:[...keys],reason:optedIn?'activationNotReached':'activationUnsafe',
    }]));
    viewport.unverifiedKeys = [...pending.values()];
    const excludedEvidence = excluded.length ? await capture() : null;
    const visited = new Set();
    let checkedFocus = 0;
    let activations = 0;
    let nativeProbed = false;
    let previousFrame;
    restrictInteraction();
    for (let index = 0; index < 18; index++) {
      const beforeState = await active();
      const before = previousFrame ?? await capture();
      previousFrame = undefined;
      await page.keyboard.press('Tab');
      if (targetChanged()) break;
      await new Promise(resolve => setTimeout(resolve,100));
      const focused = await active();
      if (!focused.location) continue;
      if (visited.has(focused.location)) break;
      visited.add(focused.location);
      if (focused.checkFocus && beforeState.scrollX === focused.scrollX && beforeState.scrollY === focused.scrollY) {
        checkedFocus++;
        const after = await capture();
        previousFrame = after;
        if (unchanged(before,after,focused.rectangle)) {
          const later = focused.blocker ? await active() : null;
          const covered = later?.location === focused.location && later.blocker === focused.blocker &&
            later.scrollX === focused.scrollX && later.scrollY === focused.scrollY;
          add({ code:covered ? 'focusCovered' : 'focusMissing', severity:covered ? 'confirmed' : 'review',
            location:focused.location, rectangle:focused.rectangle, fix:covered ? 'focusCoveredFix' : 'focusFix',
            screenshot:await attach(after), evidence:{ control:focused.name, tabStep:index+1,
              beforeScreenshot:await attach(before), comparedPaddingPx:10, blocker:covered ? focused.blocker : undefined } });
        }
      }
      const customProbe = pending.get(focused.location);
      if (focused.state && (focused.safe ? !nativeProbed : customProbe)) {
        if (focused.safe) nativeProbed = true;
        previousFrame = undefined;
        if (customProbe) customProbe.reason = 'activationInterrupted';
        for (const key of keys) {
          if (targetChanged()) break;
          const state = await active();
          if (state.location !== focused.location || !state.state || state.safe !== focused.safe ||
              state.state.attr !== focused.state.attr) break;
          const constraint = state.safe ? 'details > summary' :
            ':not(a,button,input,select,textarea,summary,[contenteditable]):is([role=button],[tabindex])';
          await page.locator('css='+state.location).and(page.locator('css='+constraint)).press(key,{timeout:1300});
          activations++;
          await new Promise(resolve => setTimeout(resolve,180));
          if (targetChanged()) break;
          const next = await active();
          if (next.location !== state.location || next.state?.attr !== state.state.attr) break;
          if (customProbe) customProbe.keys = customProbe.keys.filter(pendingKey => pendingKey !== key);
          if (next.state.value !== state.state.value) continue;
          add({ code:state.safe?'keyFailed':'customKeyFailed', severity:'review', location:state.location,
            rectangle:state.rectangle, fix:'keyFix', screenshot:await attach(await capture()),
            evidence:{control:state.name,key,attribute:state.state.attr,stateBefore:state.state.value,stateAfter:next.state.value} });
        }
      }
    }
    viewport.unverifiedKeys = [...pending.values()].filter(item=>item.keys.length);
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
