export function hitControls({select, rect, onscreen, controlQuery, modal, eligible, name, disclosure, fragment}) {
  const activeModal = modal();
  const controls = [];
  const vw = document.documentElement.clientWidth;
  function moving(element) {
    for (let node=element; node; node=node.parentElement) {
      if (node.getAnimations().some(animation => animation.playState === 'running')) return true;
    }
    return false;
  }
  for (const el of document.querySelectorAll(controlQuery)) {
    const r = rect(el);
    if (!eligible(el,activeModal) || !onscreen(r) || r.width < 12 || r.height < 10 ||
        el.matches('summary') && !disclosure(el)) continue;
    const left = Math.max(0,r.x);
    const top = Math.max(0,r.y);
    const right = Math.min(vw,r.x+r.width);
    const bottom = Math.min(innerHeight,r.y+r.height);
    if (right-left < 10 || bottom-top < 8) continue;
    const points = [[0.5,0.5],[0.25,0.3],[0.75,0.3],[0.25,0.7],[0.75,0.7]].map(([dx,dy]) => {
      const x = left+(right-left)*dx;
      const y = top+(bottom-top)*dy;
      const stack = document.elementsFromPoint(x,y);
      const target = stack[0];
      return {x:Math.round(x),y:Math.round(y), reaches:el.contains(target),
        behind:stack.some(node => el.contains(node)), blocker:select(target), motion:moving(target)};
    });
    const unstable = moving(el);
    controls.push({ location:select(el), rectangle:r, name:name(el), points,
      safe:disclosure(el), fragment:fragment(el), unstable, pointerNone:getComputedStyle(el).pointerEvents==='none' });
    if (controls.length === 90) break;
  }
  return { modal:select(activeModal), controls };
}

export default {
  id:'pointer',
  async run({ inspect, capture, attach, page, viewport, add, note, restrictInteraction, targetChanged }) {
    const first = await inspect(hitControls);
    await new Promise(resolve => setTimeout(resolve,450));
    const second = await inspect(hitControls);
    const modalChanged = first.modal !== second.modal;
    note(second.controls.length ? 'partial' : 'skipped', 'pointerNote', {
      sampledControls:second.controls.length, modalSelector:second.modal || undefined,
    });
    if (modalChanged || second.modal) note('partial','modal');
    if (modalChanged) return;

    let picture;
    for (const item of second.controls) {
      const prior = first.controls.find(control => control.location === item.location);
      if (!prior || item.unstable || prior.unstable || item.points.some(point => point.reaches) ||
        prior.points.some(point => point.reaches) ||
        item.points.some(point => point.motion) || prior.points.some(point => point.motion) ||
        Math.abs(item.rectangle.x-prior.rectangle.x) > 3 || Math.abs(item.rectangle.y-prior.rectangle.y) > 3) continue;
      const blockers = [...new Set(item.points.map(point => point.blocker))];
      const persistent = blockers.length === 1 && prior.points.every(point => point.blocker === blockers[0]);
      const reachedThroughLayer = item.points.every(point => point.behind) && prior.points.every(point => point.behind);
      if (!reachedThroughLayer && !item.pointerNone) continue;
      picture ??= await attach(await capture());
      add({ code:persistent && reachedThroughLayer ? 'covered' : 'occlusionRisk',
        severity:persistent && reachedThroughLayer ? 'confirmed' : 'review', location:item.location,
        rectangle:item.rectangle, screenshot:picture, fix:'pointerFix', evidence:{
          control:item.name, blockers, sampledPoints:item.points.map(({x,y}) => ({x,y})), pointerEventsNone:item.pointerNone,
        } });
    }

    const available = second.controls.filter(item => item.points[0].reaches && !item.unstable);
    const safe = available.find(item => item.safe) ?? available.find(item => item.fragment);
    if (!safe) return;
    const constraint = safe.fragment ? 'a[href="'+safe.fragment+'"]:not([target],[download],[ping])' : 'details > summary';
    const locator = page.locator('css='+safe.location).and(page.locator('css='+constraint));
    async function activate() {
      const options = {timeout:1300};
      try {
        if (viewport.id === 'mobile') await locator.tap(options);
        else await locator.click(options);
        return true;
      } catch {
        note('partial','pointerProbeSkipped');
        return false;
      }
    }
    if (safe.fragment) {
      const fragmentState = () => inspect(({select},hash) => {
        const target = document.getElementById(hash.slice(1));
        const r = target?.getBoundingClientRect();
        return {hash:location.hash,x:scrollX,y:scrollY,href:location.href,focus:select(document.activeElement),
          offscreen:r && (r.top >= innerHeight || r.bottom <= 0), targetFocused:target?.contains(document.activeElement)};
      },safe.fragment);
      const moved = (initial, next) => initial.hash !== next.hash || initial.x !== next.x || initial.y !== next.y;
      const before = await fragmentState();
      restrictInteraction();
      if (!await activate()) return;
      await new Promise(resolve => setTimeout(resolve,220));
      if (targetChanged()) { note('partial','failed'); return; }
      const after = await fragmentState();
      let final = after;
      if (before.offscreen && after.offscreen && !moved(before,after) && !after.targetFocused && await activate()) {
        await new Promise(resolve => setTimeout(resolve,360));
        if (targetChanged()) { note('partial','failed'); return; }
        final = await fragmentState();
        if (final.offscreen && !final.targetFocused && !moved(after,final) && final.focus === after.focus) {
          add({ code:'fragmentUnchanged', severity:'review', location:safe.location, rectangle:safe.rectangle,
            fix:'fragmentFix', screenshot:await attach(await capture()),
            evidence:{ control:safe.name, fragment:safe.fragment, attempts:2, fragmentReached:false } });
        }
      }
      note('partial','fragmentProbe',{fragment:safe.fragment, fragmentReached:final.hash===safe.fragment ||
        moved(before,final) || final.targetFocused || !final.offscreen});
      if (moved(before,final)) {
        await inspect((_,state) => {
          if (location.hash!==state.hash) history.replaceState(history.state,'',state.href);
          scrollTo({left:state.x,top:state.y,behavior:'instant'});
        },before);
      }
      return;
    }
    const open = await inspect((_,selector) => document.querySelector(selector)?.parentElement.open, safe.location);
    if (typeof open !== 'boolean') return;
    restrictInteraction();
    if (!await activate()) return;
    await new Promise(resolve => setTimeout(resolve,180));
    if (targetChanged()) { note('partial','failed'); return; }
    const after = await inspect((_,selector) => document.querySelector(selector)?.parentElement.open, safe.location);
    if (after === open) {
      add({ code:'clickFailed', severity:'review', location:safe.location, rectangle:safe.rectangle,
        fix:'clickFix', screenshot:await attach(await capture()), evidence:{ control:safe.name, openBefore:open, openAfter:after } });
    } else if (typeof after === 'boolean') {
      const current = (await inspect(hitControls)).controls.find(item => item.location === safe.location);
      if (current?.points[0].reaches && current.safe) await activate();
    }
  },
};
