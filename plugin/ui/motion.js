'use strict';
// UXP lacks CSS transitions. A single short timer chain drives all concurrent
// fades. No background loop, layout reads, host calls or CSS transforms.
function createMotion(timers = { set: (fn, delay) => setTimeout(fn, delay), clear: id => clearTimeout(id) }) {
  let timer = null, enabled = true, destroyed = false;
  const active = new Map();
  // Five small, shared ease-out steps. Restore the exact inline opacity after
  // a fade and never overshoot a control that started partially transparent.
  const ease = [1, 0.512, 0.216, 0.064, 0.008];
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
        if (++state.frame >= ease.length) { stop(node); continue; }
        node.style.opacity = String(state.base * (1 - state.depth * ease[state.frame]));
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
      const base = original !== '' && Number.isFinite(Number(original)) ? Number(original) : 1;
      active.set(node, { frame: 0, depth, base, original });
      node.style.opacity = String(base * (1 - depth));
      schedule();
    },
    stop, clear,
    enable(value) { enabled = !!value; if (!enabled) clear(); },
    destroy() { destroyed = true; clear(); }
  };
}
module.exports = { createMotion };
