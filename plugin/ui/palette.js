'use strict';
const { icon } = require('./icons.js');
function containsNode(parent, child) {
  for (let node = child; node; node = node.parentNode) if (node === parent) return true;
  return false;
}
function createPalette(doc, root, tools, handlers) {
  const overlay = doc.createElement('div');
  overlay.setAttribute('id', 'commandPalette');
  overlay.setAttribute('class', 'pt-palette');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', 'Quick launch tool');
  overlay.hidden = true;

  const input = doc.createElement('input');
  input.setAttribute('id', 'paletteInput');
  input.setAttribute('type', 'text');
  input.setAttribute('class', 'pt-palette-input');
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', 'paletteList');
  input.setAttribute('aria-label', 'Search tools or run last');
  input.setAttribute('placeholder', 'Search tools or run last…');

  const list = doc.createElement('div');
  list.setAttribute('id', 'paletteList');
  list.setAttribute('class', 'pt-palette-list');
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Matching tools');

  const empty = doc.createElement('div');
  empty.setAttribute('id', 'paletteEmpty');
  empty.setAttribute('class', 'pt-palette-empty');
  empty.textContent = 'No matching tools';
  empty.hidden = true;

  overlay.appendChild(input);
  overlay.appendChild(list);
  overlay.appendChild(empty);
  root.appendChild(overlay);

  let lastToolId = null, activeIndex = 0, returnFocusTo = null, triggerEl = null, disposed = false;
  let visibleTools = [];
  const optionRows = new Map(), removers = [];
  function listen(node, event, fn) {
    node.addEventListener(event, fn);
    removers.push(() => node.removeEventListener(event, fn));
  }
  function setAttr(node, name, value) { if (node.getAttribute(name) !== value) node.setAttribute(name, value); }
  function removeAttr(node, name) { if (node.getAttribute(name) !== null) node.removeAttribute(name); }
  function buildRow(tool) {
    const row = doc.createElement('div');
    row.setAttribute('id', 'palette-opt-' + tool.id);
    row.setAttribute('class', 'pt-palette-item');
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', 'false');
    const glyph = icon(doc, tool.icon);
    const label = doc.createElement('span');
    label.setAttribute('class', 'pt-palette-label');
    label.textContent = tool.label;
    const meta = doc.createElement('span');
    meta.setAttribute('class', 'pt-palette-meta');
    row.appendChild(glyph);
    row.appendChild(label);
    row.appendChild(meta);
    listen(row, 'mouseenter', () => {
      const idx = visibleTools.findIndex(item => item.id === tool.id);
      if (idx >= 0 && idx !== activeIndex) { activeIndex = idx; paintSelection(); }
    });
    listen(row, 'click', () => executeTool(tool.id));
    return { row, meta };
  }
  for (const tool of tools) optionRows.set(tool.id, buildRow(tool));
  function paintSelection() {
    if (!visibleTools.length) {
      activeIndex = -1;
      removeAttr(input, 'aria-activedescendant');
      for (const entry of optionRows.values()) { setAttr(entry.row, 'aria-selected', 'false'); removeAttr(entry.row, 'data-active'); }
      return;
    }
    if (activeIndex < 0) activeIndex = 0;
    if (activeIndex >= visibleTools.length) activeIndex = visibleTools.length - 1;
    const activeTool = visibleTools[activeIndex];
    for (const [id, entry] of optionRows.entries()) {
      const selected = activeTool && id === activeTool.id;
      setAttr(entry.row, 'aria-selected', String(selected));
      if (selected) setAttr(entry.row, 'data-active', 'true'); else removeAttr(entry.row, 'data-active');
    }
    setAttr(input, 'aria-activedescendant', 'palette-opt-' + activeTool.id);
    const activeNode = optionRows.get(activeTool.id).row;
    if (typeof activeNode.scrollIntoView === 'function') activeNode.scrollIntoView({ block: 'nearest' });
  }
  function rankTools(query) {
    const tokens = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    const source = handlers.orderedTools ? handlers.orderedTools() : tools;
    if (!tokens.length) {
      if (!lastToolId) return source.slice();
      const head = source.find(t => t.id === lastToolId);
      return head ? [head, ...source.filter(t => t.id !== lastToolId)] : source.slice();
    }
    const matched = [];
    for (const tool of source) {
      const hay = (tool.label + ' ' + tool.title + ' ' + (tool.group || '') + ' ' + (tool.description || '') + ' ' + tool.id).toLowerCase();
      if (!tokens.every(tok => hay.includes(tok))) continue;
      const lbl = tool.label.toLowerCase(), title = tool.title.toLowerCase();
      const score = lbl.startsWith(tokens[0]) ? 0 : title.startsWith(tokens[0]) ? 1 : lbl.includes(tokens[0]) ? 2 : 3;
      matched.push({ tool, score });
    }
    matched.sort((a, b) => a.score - b.score);
    return matched.map(entry => entry.tool);
  }
  function render(resetIndex = false) {
    const query = String(input.value || '').trim();
    visibleTools = rankTools(query);
    if (resetIndex) activeIndex = 0;
    while (list.children.length) list.removeChild(list.children[0]);
    for (const tool of visibleTools) {
      const entry = optionRows.get(tool.id);
      const parts = [];
      if (!query && lastToolId === tool.id) parts.push('Last');
      const hint = handlers.hintFor ? handlers.hintFor(tool) : '';
      if (hint) parts.push(hint);
      if (handlers.isVisible && !handlers.isVisible(tool)) parts.push('Hidden');
      entry.meta.textContent = parts.join(' · ');
      list.appendChild(entry.row);
    }
    const hasResults = visibleTools.length > 0;
    list.hidden = !hasResults;
    empty.hidden = hasResults;
    paintSelection();
  }
  function executeTool(id) {
    if (disposed || (handlers.isDisabled && handlers.isDisabled())) return;
    close(false);
    lastToolId = id;
    handlers.run(id);
  }
  function open(trigger = null) {
    if (disposed || (handlers.isDisabled && handlers.isDisabled())) return false;
    triggerEl = trigger || triggerEl;
    returnFocusTo = trigger || returnFocusTo;
    if (handlers.onOpen) handlers.onOpen();
    input.value = '';
    overlay.hidden = false;
    setAttr(input, 'aria-expanded', 'true');
    if (triggerEl) setAttr(triggerEl, 'aria-expanded', 'true');
    render(true);
    if (input.focus) input.focus();
    return true;
  }
  function close(restoreFocus = false) {
    if (overlay.hidden) return false;
    overlay.hidden = true;
    setAttr(input, 'aria-expanded', 'false');
    removeAttr(input, 'aria-activedescendant');
    if (triggerEl) setAttr(triggerEl, 'aria-expanded', 'false');
    if (handlers.onClose) handlers.onClose();
    if (restoreFocus && returnFocusTo && returnFocusTo.focus) returnFocusTo.focus();
    return true;
  }
  listen(input, 'input', () => render(true));
  listen(input, 'keydown', event => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (visibleTools.length) { activeIndex = (activeIndex + 1) % visibleTools.length; paintSelection(); }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (visibleTools.length) { activeIndex = (activeIndex - 1 + visibleTools.length) % visibleTools.length; paintSelection(); }
    } else if (event.key === 'Home' && !input.value && visibleTools.length) {
      event.preventDefault(); activeIndex = 0; paintSelection();
    } else if (event.key === 'End' && !input.value && visibleTools.length) {
      event.preventDefault(); activeIndex = visibleTools.length - 1; paintSelection();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (visibleTools.length && activeIndex >= 0 && visibleTools[activeIndex]) executeTool(visibleTools[activeIndex].id);
    } else if (event.key === 'Escape') {
      event.preventDefault(); if (event.stopPropagation) event.stopPropagation();
      close(true);
    }
  });
  listen(root, 'mousedown', event => {
    if (overlay.hidden) return;
    if (containsNode(overlay, event.target) || (triggerEl && containsNode(triggerEl, event.target))) return;
    close(false);
  });
  return {
    element: overlay, input, list, empty,
    isOpen: () => !overlay.hidden,
    lastTool: () => lastToolId,
    setLastTool(id) { if (optionRows.has(id)) lastToolId = id; },
    open, close,
    refresh() { if (!overlay.hidden) render(false); },
    destroy() {
      if (disposed) return;
      close(false);
      disposed = true;
      removers.splice(0).forEach(remove => remove());
    }
  };
}
module.exports = { createPalette };
