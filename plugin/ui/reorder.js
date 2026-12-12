'use strict';
const { navigationKey } = require('./shortcuts.js');
const { normalizeOrder, orderTools, moveTool } = require('../core/tool-order.js');
function createReorder(doc, tools, nodes, initialOrder, callbacks) {
  let order = normalizeOrder(initialOrder), active = false, picked = null, drag = null, drop = null, draggedClick = false, dragListening = false;
  let lastPainted = null;
  const removers = [];
  const groupById = new Map(tools.map(tool => [tool.id, tool.group || 'Tools']));
  const group = id => groupById.get(id) || 'Tools';
  function listen(node, type, fn) { node.addEventListener(type, fn); removers.push(() => node.removeEventListener(type, fn)); }
  function setAttr(node, name, value) { if (node.getAttribute(name) !== value) node.setAttribute(name, value); }
  function paint() {
    for (const tool of tools) {
      const node = nodes[tool.id], isPicked = String(tool.id === picked), isDrop = String(tool.id === drop);
      setAttr(node, 'data-picked', isPicked);
      setAttr(node, 'data-drop', isDrop);
      if (active) setAttr(node, 'aria-pressed', isPicked);
      else if (node.getAttribute('aria-pressed') !== null) node.removeAttribute('aria-pressed');
    }
    const key = active + ':' + (picked || '');
    if (lastPainted !== key) { lastPainted = key; callbacks.state(active, picked); }
  }
  function stopDragListeners() {
    if (!dragListening) return;
    doc.removeEventListener('mousemove', onMouseMove);
    doc.removeEventListener('mouseup', onMouseUp);
    dragListening = false;
  }
  function startDragListeners() {
    if (dragListening) return;
    doc.addEventListener('mousemove', onMouseMove);
    doc.addEventListener('mouseup', onMouseUp);
    dragListening = true;
  }
  function cancel() { picked = null; drag = null; drop = null; draggedClick = false; stopDragListeners(); paint(); }
  function setActive(value) { active = value; cancel(); }
  function move(source, target) {
    if (source === target) return;
    const next = moveTool(tools, order, source, target);
    if (!next) return;
    order = next; picked = source; drop = null;
    callbacks.apply(orderTools(tools, order)); callbacks.save(order.slice()); paint();
    if (nodes[source].focus) nodes[source].focus();
  }
  function snapshotTargets(source) {
    const sourceGroup = group(source), list = [];
    for (const tool of tools) {
      if (nodes[tool.id].hidden || group(tool.id) !== sourceGroup) continue;
      list.push({ id: tool.id, rect: nodes[tool.id].getBoundingClientRect() });
    }
    return list;
  }
  function hit(event, source, cached) {
    if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return null;
    const targets = cached || snapshotTargets(source);
    for (const { id, rect: r } of targets) {
      if (event.clientX >= r.left && event.clientX <= r.left + r.width && event.clientY >= r.top && event.clientY <= r.top + r.height) return id;
    }
    return null;
  }
  function onMouseMove(event) {
    if (!active || !drag || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
    if (event.buttons === 0) { cancel(); return; }
    if (!drag.moved && Math.abs(event.clientX - drag.x) + Math.abs(event.clientY - drag.y) < 5) return;
    if (!drag.moved) { drag.moved = true; drag.targets = snapshotTargets(drag.id); }
    picked = drag.id;
    const next = hit(event, drag.id, drag.targets);
    if (drop !== next) { drop = next; paint(); }
    if (event.preventDefault) event.preventDefault();
  }
  function onMouseUp(event) {
    if (!drag) return;
    const previous = drag; drag = null; stopDragListeners();
    if (previous.moved) { draggedClick = true; const target = hit(event, previous.id, previous.targets); if (target) move(previous.id, target); }
    drop = null; paint();
  }
  for (const tool of tools) {
    const node = nodes[tool.id];
    listen(node, 'mousedown', event => {
      if (!active || event.button && event.button !== 0) return;
      draggedClick = false;
      if (Number.isFinite(event.clientX) && Number.isFinite(event.clientY)) {
        drag = { id: tool.id, x: event.clientX, y: event.clientY, moved: false, targets: null };
        startDragListeners();
      } else { drag = null; stopDragListeners(); }
    });
    listen(node, 'keydown', event => {
      if (!active) return;
      draggedClick = false;
      const key = navigationKey(event);
      const direction = ['ArrowLeft', 'ArrowUp'].includes(key) ? -1 : ['ArrowRight', 'ArrowDown'].includes(key) ? 1 : 0;
      if (!direction) return;
      event.preventDefault();
      const visible = orderTools(tools, order).filter(item => group(item.id) === group(tool.id) && !nodes[item.id].hidden);
      const target = visible[visible.findIndex(item => item.id === tool.id) + direction];
      if (target) move(tool.id, target.id);
    });
  }
  callbacks.apply(orderTools(tools, order)); paint();
  return { get active() { return active; }, order: () => order.slice(), setActive, cancel,
    activate(id, event) {
      if (!active) return false;
      if (event && navigationKey(event)) draggedClick = false;
      if (draggedClick) return true;
      if (picked && picked !== id && group(picked) === group(id)) move(picked, id);
      else { picked = picked === id ? null : id; paint(); }
      return true;
    },
    reset() { order = []; cancel(); callbacks.apply(orderTools(tools, order)); callbacks.save([]); },
    setOrder(next, persist = true) { order = normalizeOrder(next); cancel(); callbacks.apply(orderTools(tools, order)); if (persist) return callbacks.save(order.slice()); },
    escape() { if (!active) return false; if (drag) cancel(); else setActive(false); return true; },
    destroy() { active = false; drag = null; stopDragListeners(); removers.splice(0).forEach(remove => remove()); }
  };
}
module.exports = { createReorder };
