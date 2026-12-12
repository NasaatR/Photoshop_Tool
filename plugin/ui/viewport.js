'use strict';
function viewportHeight(hostHeight, footerHeight = 19, headerHeight = 0) {
  if (!Number.isFinite(hostHeight) || hostHeight <= 0) return null;
  const foot = Math.ceil(Math.max(19, footerHeight));
  const head = Math.ceil(Math.max(0, headerHeight));
  return Math.max(32, Math.floor(hostHeight - 16 - foot - head));
}
function outerHeight(node, view) {
  if (!node) return 0;
  const rect = node.getBoundingClientRect ? node.getBoundingClientRect() : null;
  const height = rect && Number.isFinite(rect.height) ? rect.height : 0;
  if (!view || typeof view.getComputedStyle !== 'function') return height;
  try {
    const cs = view.getComputedStyle(node);
    const mt = cs ? parseFloat(cs.marginTop) || 0 : 0;
    const mb = cs ? parseFloat(cs.marginBottom) || 0 : 0;
    return height + Math.max(0, mt) + Math.max(0, mb);
  } catch (_) { return height; }
}
function createViewport(doc, scroll, footer, environment = {}) {
  const view = doc.defaultView || (typeof window !== 'undefined' ? window : null);
  const Observer = environment.Observer || (view && view.ResizeObserver) || (typeof ResizeObserver === 'function' ? ResizeObserver : null);
  const timers = environment.timers || { set: fn => setTimeout(fn, 16), clear: id => clearTimeout(id) };
  let host = null, observer = null, pending = null, disposed = false, listening = false;
  const state = { mode: 'normal-flow', hostHeight: null, height: null, observing: false, warning: null };
  function sync(hint) {
    if (disposed || !host) return;
    try {
      const client = host.clientHeight;
      let height = Number.isFinite(client) && client > 0 ? client : Number.isFinite(hint) && hint > 0 ? hint : host.getBoundingClientRect().height;
      // When mounted inside a native UXP <dialog>, never exceed the dialog's own box height.
      const parent = host.parentNode;
      if (parent && String(parent.tagName || '').toLowerCase() === 'dialog') {
        const dialogH = Number.isFinite(parent.clientHeight) && parent.clientHeight > 0 ? parent.clientHeight : null;
        if (dialogH !== null && dialogH < height) height = dialogH;
      }
      const footerHeight = outerHeight(footer, view);
      const headerHeight = outerHeight(environment.header, view);
      const next = viewportHeight(height, Number.isFinite(footerHeight) ? footerHeight : 19, Number.isFinite(headerHeight) ? headerHeight : 0);
      // A hidden/not-yet-mounted host must never collapse the content to zero.
      if (next === null) return;
      state.hostHeight = height;
      if (environment.layout) {
        const clientWidth = host.clientWidth;
        const width = clientWidth > 0 ? clientWidth : host.getBoundingClientRect && host.getBoundingClientRect().width;
        if (width > 0) {
          state.hostWidth = width;
          environment.layout(width, height, scroll.clientWidth);
        }
      }
      if (next === state.height) return;
      scroll.style.height = next + 'px';
      if (state.mode !== 'measured-normal-flow') scroll.style.flex = '0 0 auto';
      state.height = next; state.mode = 'measured-normal-flow';
    } catch (error) { state.warning = 'Panel measurement: ' + String(error && error.message || error); }
  }
  const onResize = () => sync();
  function stop() {
    if (pending !== null) { timers.clear(pending); pending = null; }
    if (observer) { observer.disconnect(); observer = null; state.observing = false; }
    if (listening) { view.removeEventListener('resize', onResize); listening = false; }
  }
  return {
    mount(element) {
      if (disposed) return;
      if (host !== element) {
        stop(); host = element;
        if (view && typeof view.addEventListener === 'function') { view.addEventListener('resize', onResize); listening = true; }
        if (Observer) {
          try {
            const targets = [host, footer, environment.header].filter(Boolean);
            observer = new Observer(entries => {
              const list = Array.from(entries), entry = list.find(item => item.target === host);
              if (list.some(item => targets.includes(item.target))) sync(entry && entry.contentRect && entry.contentRect.height);
            });
            targets.forEach(target => observer.observe(target)); state.observing = true;
          } catch (error) { state.warning = 'Panel resize observer: ' + String(error && error.message || error); if (observer) try { observer.disconnect(); } catch (_) {} observer = null; }
        }
      }
      sync();
      if (pending !== null) timers.clear(pending);
      pending = timers.set(() => { pending = null; sync(); });
    },
    reset() {
      stop(); host = null; state.hostHeight = null; state.hostWidth = null; state.height = null; state.mode = 'normal-flow';
      if (scroll.style) { scroll.style.height = ''; scroll.style.flex = ''; }
    },
    report: () => ({ ...state }),
    destroy() { disposed = true; stop(); host = null; }
  };
}
module.exports = { viewportHeight, createViewport };
