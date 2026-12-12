'use strict';
// UXP lacks CSS transitions. A single short timer chain drives all concurrent
// fades. No background loop, layout reads, host calls or CSS transforms.
function createMotion(timers = { set: (fn, delay) => setTimeout(fn, delay), clear: id => clearTimeout(id) }) {
  let timer = null, enabled = true, destroyed = false;
  const active = new Map();
  function stop(node) {
    const item = active.get(node);
    if (!item) return;
    active.delete(node);
    node.style.opacity = item.original;
    if (!active.size && timer !== null) { timers.clear(timer); timer = null; }
  }
  function schedule() {
    if (!active.size || timer !== null || destroyed) return;
    timer = timers.set(() => {
      timer = null;
      for (const [node, state] of active) {
        if (++state.frame >= 5) { stop(node); continue; }
        node.style.opacity = String(1 - state.depth * Math.pow(1 - state.frame / 5, 2));
      }
      schedule();
    }, 22);
  }
  function clear() { for (const node of active.keys()) stop(node); }
  return {
    fade(node, depth = 0.26) {
      if (!enabled || destroyed || !node || !node.style) return;
      const previous = active.get(node);
      const original = previous ? previous.original : node.style.opacity || '';
      active.set(node, { frame: 0, depth, original });
      node.style.opacity = String(1 - depth);
      schedule();
    },
    stop, clear,
    enable(value) { enabled = !!value; if (!enabled) clear(); },
    destroy() { destroyed = true; clear(); }
  };
}
module.exports = { createMotion };
