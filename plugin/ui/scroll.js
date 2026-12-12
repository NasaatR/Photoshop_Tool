'use strict';
const { navigationKey, editing } = require('./shortcuts.js');
function setScroll(scroll, value) {
  const maximum = Math.max(0, scroll.scrollHeight - scroll.clientHeight);
  scroll.scrollTop = Math.max(0, Math.min(maximum, value));
}
function scrollKey(scroll, event) {
  if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
  if (editing(event.target)) return;
  const key = navigationKey(event);
  const page = Math.max(32, scroll.clientHeight * 0.85);
  if (key === 'PageDown' || key === 'PageUp') {
    setScroll(scroll, scroll.scrollTop + (key === 'PageDown' ? page : -page)); event.preventDefault();
  } else if (event.target === scroll && ['Home', 'End'].includes(key)) {
    setScroll(scroll, key === 'Home' ? 0 : scroll.scrollHeight); event.preventDefault();
  }
}
function revealTop(scroll, node) {
  const viewport = scroll.getBoundingClientRect(), target = node.getBoundingClientRect();
  if (viewport.height > 0 && Number.isFinite(scroll.scrollTop)) setScroll(scroll, scroll.scrollTop + target.top - viewport.top);
}
module.exports = { scrollKey, revealTop };
