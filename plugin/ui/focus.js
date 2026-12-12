'use strict';
const { navigationKey } = require('./shortcuts.js');
const NAV_KEYS = new Set(['Tab', 'Enter', ' ', 'Spacebar', 'Escape', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']);
function createFocus(doc) {
  let keyboard = false, disposed = false;
  const active = new Set(), removers = [];
  function listen(node, event, callback, capture = false) {
    node.addEventListener(event, callback, capture);
    removers.push(() => node.removeEventListener(event, callback, capture));
  }
  function mark(node) { if (!active.has(node)) { active.add(node); node.setAttribute('data-keyboard-focus', 'true'); } }
  function unmark(node) { if (active.delete(node)) node.removeAttribute('data-keyboard-focus'); }
  function clear() { if (!active.size) return; for (const node of active) node.removeAttribute('data-keyboard-focus'); active.clear(); }
  function pointer() { keyboard = false; clear(); }
  function key(event) { if (NAV_KEYS.has(navigationKey(event))) keyboard = true; }
  listen(doc, 'keydown', key, true); listen(doc, 'mousedown', pointer, true);
  return { clear, key, keyboard: () => keyboard,
    bind(node) {
      listen(node, 'mousedown', pointer);
      listen(node, 'keydown', event => { key(event); if (keyboard) mark(node); });
      listen(node, 'focus', () => { if (!disposed && keyboard) mark(node); else unmark(node); });
      listen(node, 'blur', () => unmark(node));
    },
    destroy() { disposed = true; clear(); removers.splice(0).forEach(remove => remove()); }
  };
}
module.exports = { createFocus };
