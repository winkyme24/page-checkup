import { decode, distance, flat, pixelIndex, region } from '../pixels.js';

function staysFlat(images, bounds) {
  if (images.length < 2) return false;
  const samples = [];
  for (const image of images) {
    const area = bounds ? region(image,bounds) : { left:0,top:0,right:image.width,bottom:image.height };
    if (!flat(image,area)) return false;
    const index = pixelIndex(image,Math.floor((area.left+area.right)/2),Math.floor((area.top+area.bottom)/2));
    samples.push({data:image.data,index});
  }
  const first = samples[0];
  return samples.every(sample => distance(sample.data,sample.index,first.data,first.index) <= 5);
}

function surfaces({select, rect, visible, onscreen}) {
  const canvases = [...document.querySelectorAll('canvas')].map(el => {
    const bounds = rect(el);
    const x = Math.max(0,bounds.x);
    const y = Math.max(0,bounds.y);
    const width = Math.min(innerWidth,bounds.x+bounds.width)-x;
    const height = Math.min(innerHeight,bounds.y+bounds.height)-y;
    if (!visible(el,bounds) || width < 160 || height < 120) return null;
    if (!document.elementsFromPoint(x+width/2,y+height/2).includes(el)) return null;
    return { location:select(el), rectangle:{ x:x+width*0.12,y:y+height*0.12,width:width*0.76,height:height*0.76 } };
  }).filter(Boolean).slice(0,6);
  return { canvases, embeddedFrames:document.querySelectorAll('iframe,frame,object,embed').length,
    openShadowHosts:[...document.querySelectorAll('*')].filter(el => el.shadowRoot).length };
}

export default {
  id:'startup',
  async run({ viewport, watch, inspect, capture, attach, add, note, unscaled }) {
    const initial = await capture();
    await new Promise(resolve => setTimeout(resolve,340));
    const record = await inspect(surfaces);
    const latest = await capture();
    const startup = watch.finish();
    const observations = startup.events;
    const shot = await attach(latest);
    viewport.overviewScreenshot = shot;
    const pictures = [initial,latest];
    const images = pictures.map(decode);
    for (const problem of observations) {
      add({ ...problem, screenshot:shot });
    }
    if (staysFlat(images)) {
      add({ code:'blank', severity:'review', fix:'blankFix', screenshot:shot,
        evidence:{ flatFrames:images.length } });
    }
    for (const canvas of unscaled ? record.canvases : []) {
      if (!staysFlat(images,canvas.rectangle)) continue;
      add({ ...canvas, code:'emptyCanvas', severity:'review', fix:'blankFix', screenshot:shot,
        evidence:{ flatFrames:images.length, inspected:'central rendered pixels' } });
    }
    note('partial','startupNote',{ sampledFrames:images.length, canvasRegions:unscaled ? record.canvases.length : 0,
      requestsBlocked:startup.blocked });
    if (record.embeddedFrames) note('partial','frames',{ count:record.embeddedFrames });
    if (record.openShadowHosts) note('partial','shadow',{ count:record.openShadowHosts });
    if (startup.blocked) note('partial','restrictions',{count:startup.blocked});
  },
};
