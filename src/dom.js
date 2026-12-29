// Installed in Chromium's isolated world by CDP. No Node bindings are exposed to the page.
export const domHelpers = () => {
  const rect = value => {
    const {x, y, width, height} = value instanceof Element ? value.getBoundingClientRect() : value;
    return {x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10,
      width: Math.round(width * 10) / 10, height: Math.round(height * 10) / 10};
  };
  function select(element) {
    if (!element) return null;
    const parts = [];
    let node = element;
    while (node?.parentElement) {
      if (node.id && node.id.length <= 80) {
        const candidate = '#' + CSS.escape(node.id);
        if (document.querySelectorAll(candidate).length === 1) {
          parts.unshift(candidate);
          break;
        }
      }
      const parent = node.parentElement;
      parts.unshift(CSS.escape(node.localName) + ':nth-child(' + (Array.prototype.indexOf.call(parent.children, node) + 1) + ')');
      node = parent;
    }
    return parts.join(' > ') || 'html';
  }
  function visible(element, bounds = rect(element)) {
    return bounds.width > 0 && bounds.height > 0 &&
      element.checkVisibility({opacityProperty:true, visibilityProperty:true, contentVisibilityAuto:true});
  }
  function onscreen(bounds) {
    return bounds.x + bounds.width > 0 && bounds.y + bounds.height > 0 &&
      bounds.x < document.documentElement.clientWidth && bounds.y < innerHeight;
  }
  const controlQuery = 'a[href],button,input[type=button],input[type=submit],input[type=reset],summary,[role=button],[role=link]';
  function modal() {
    return [...document.querySelectorAll('dialog[open],[aria-modal=true],[role=dialog],[role=alertdialog]')]
      .find(el => visible(el) && onscreen(rect(el)));
  }
  function eligible(element, activeModal = modal()) {
    return !element.matches(':disabled,[aria-disabled=true]') &&
      !element.closest('[inert],[aria-hidden=true]') &&
      (!activeModal || activeModal.contains(element)) && visible(element);
  }
  function name(element) {
    return (element.getAttribute('aria-label') || element.textContent?.trim() || element.getAttribute('value') ||
      element.localName).replace(/\s+/g,' ').slice(0,140);
  }
  const consequential = /(?:pay|checkout|buy|purchase|delet|remov|submit|sign.?out|log.?out|unsubscribe|支付|付款|购买|删除|提交|退出|注销)/i;
  const customButtonQuery = '[role=button],:not(a,button,input,select,textarea,summary,[contenteditable])[tabindex]';
  function customButton(el) {
    return el instanceof HTMLElement && el.matches(customButtonQuery) && !el.matches('button,input,summary');
  }
  function safeCustomState(el, trusted) {
    if (!customButton(el) || !trusted.includes(select(el)) || !eligible(el) ||
        el.closest('form,a,[contenteditable],label') ||
        el.querySelector('form,a,button,input,select,textarea,[contenteditable]') ||
        consequential.test([name(el),el.id,el.getAttribute('title'),el.getAttribute('aria-controls')].join(' '))) return null;
    for (const attr of ['aria-pressed','aria-expanded']) {
      const state = el.getAttribute(attr);
      if (state === 'true' || state === 'false') return { attr, value:state };
    }
    return null;
  }
  function disclosure(element) {
    return element instanceof HTMLElement && element.localName === 'summary' &&
      element.parentElement?.localName === 'details' &&
      element.parentElement.querySelector(':scope > summary') === element &&
      !element.querySelector('input,a,button,select,textarea,[tabindex],[contenteditable]') &&
      !consequential.test(name(element));
  }
  function fragment(element) {
    if (element.localName !== 'a' || element.matches('[target],[download],[ping]') ||
        !element.getAttribute('href')?.startsWith('#') || consequential.test(name(element))) return null;
    let url;
    try { url = new URL(element.href); } catch { return null; }
    if (url.origin !== location.origin || url.pathname !== location.pathname || url.search !== location.search ||
        !/^#[a-z][\w:-]*$/i.test(url.hash) || consequential.test(url.hash) || location.hash === url.hash ||
        !document.getElementById(url.hash.slice(1))) return null;
    return url.hash;
  }
  return { rect, select, visible, onscreen, controlQuery, modal, eligible, name, disclosure, fragment,
    customButtonQuery, customButton, safeCustomState };
};

export async function isolated(context, page) {
  const cdp = await context.newCDPSession(page);
  let currentWorld;
  let mainFrame;
  cdp.on('Page.frameNavigated', event => {
    if (!event.frame.parentId) {
      currentWorld = null;
      mainFrame = event.frame.id;
    }
  });
  await cdp.send('Page.enable');
  if (!mainFrame) mainFrame = (await cdp.send('Page.getFrameTree')).frameTree.frame.id;
  const inspect = async (fn, arg) => {
    currentWorld ??= (await cdp.send('Page.createIsolatedWorld', { frameId: mainFrame, worldName: 'page-checkup' })).executionContextId;
    const { result, exceptionDetails } = await cdp.send('Runtime.evaluate', {
      contextId: currentWorld,
      expression: '(' + fn.toString() + ')((' + domHelpers.toString() + ')(),' + (JSON.stringify(arg) ?? 'null') + ')',
      awaitPromise: true,
      returnByValue: true,
      timeout: 2500,
    });
    if (exceptionDetails) throw new Error('DOM inspection failed');
    return result.value;
  };
  const setCaptureStyle = style => inspect((_,css) => {
    const previous = globalThis.pageCheckupCaptureStyle;
    if (previous) document.adoptedStyleSheets = document.adoptedStyleSheets.filter(sheet => sheet !== previous);
    globalThis.pageCheckupCaptureStyle = null;
    if (!css) return;
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets,sheet];
    globalThis.pageCheckupCaptureStyle = sheet;
  },style);
  async function capture({style} = {}) {
    if (style) await setCaptureStyle(style);
    let timer;
    try {
      const response = await Promise.race([
        cdp.send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false}),
        new Promise((_,reject) => {
          timer = setTimeout(() => reject(new Error('Chromium did not capture the current frame within 6 seconds')),6000);
        }),
      ]);
      return Buffer.from(response.data,'base64');
    } finally {
      clearTimeout(timer);
      if (style) await setCaptureStyle(null).catch(() => {});
    }
  }
  return { inspect, capture };
}
