'use strict';
const { indexTool, matches, alternate } = require('./shortcuts.js');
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
  overlay.setAttribute('aria-modal', 'true');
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
  empty.setAttribute('role', 'status');
  empty.setAttribute('aria-live', 'polite');
  empty.textContent = 'No matching tools';
  empty.hidden = true;

  const errorHint = doc.createElement('div');
  errorHint.setAttribute('id', 'paletteError');
  errorHint.setAttribute('class', 'pt-palette-error');
  errorHint.setAttribute('role', 'status');
  errorHint.setAttribute('aria-live', 'polite');
  errorHint.hidden = true;

  overlay.appendChild(input);
  overlay.appendChild(list);
  overlay.appendChild(empty);
  overlay.appendChild(errorHint);
  root.appendChild(overlay);

  let lastToolId = null, activeIndex = 0, activeRowId = null, returnFocusTo = null, triggerEl = null, disposed = false;
  let visibleTools = [], renderedOrderKey = null, activeParam = null;
  const optionRows = new Map(), searchIndex = new Map(), removers = [];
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
    listen(row, 'click', () => executeTool(tool.id, false));
    searchIndex.set(tool.id, indexTool(tool));
    return { row, meta, lastMeta: '' };
  }
  for (const tool of tools) optionRows.set(tool.id, buildRow(tool));
  function clearParamError() {
    removeAttr(input, 'aria-invalid');
    if (!errorHint.hidden) errorHint.hidden = true;
    if (errorHint.textContent) errorHint.textContent = '';
  }
  function splitQueryArg(query) {
    const tokens = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (tokens.length >= 2 && /^[-+]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(tokens[tokens.length - 1])) {
      const raw = tokens[tokens.length - 1];
      return { baseTokens: tokens.slice(0, -1), fullTokens: tokens, param: { raw, value: Number(raw.replace(',', '.')) } };
    }
    return { baseTokens: tokens, fullTokens: tokens, param: null };
  }
  function clearRowSelection(id) {
    if (!id) return;
    const entry = optionRows.get(id);
    if (!entry) return;
    setAttr(entry.row, 'aria-selected', 'false');
    removeAttr(entry.row, 'data-active');
  }
  function paintSelection() {
    if (!visibleTools.length) {
      activeIndex = -1;
      clearRowSelection(activeRowId);
      activeRowId = null;
      removeAttr(input, 'aria-activedescendant');
      return;
    }
    if (activeIndex < 0) activeIndex = 0;
    if (activeIndex >= visibleTools.length) activeIndex = visibleTools.length - 1;
    const activeTool = visibleTools[activeIndex];
    if (activeRowId !== activeTool.id) {
      clearRowSelection(activeRowId);
      activeRowId = activeTool.id;
      const nextEntry = optionRows.get(activeRowId);
      setAttr(nextEntry.row, 'aria-selected', 'true');
      setAttr(nextEntry.row, 'data-active', 'true');
    }
    setAttr(input, 'aria-activedescendant', 'palette-opt-' + activeTool.id);
    const activeNode = optionRows.get(activeTool.id).row;
    if (typeof activeNode.scrollIntoView === 'function') activeNode.scrollIntoView({ block: 'nearest' });
  }
  function rankTools(query) {
    const { baseTokens, fullTokens, param } = splitQueryArg(query);
    const source = handlers.orderedTools ? handlers.orderedTools() : tools;
    activeParam = null;
    if (!fullTokens.length) {
      if (!lastToolId) return source.slice();
      const head = source.find(t => t.id === lastToolId);
      return head ? [head, ...source.filter(t => t.id !== lastToolId)] : source.slice();
    }
    const matched = [];
    for (const tool of source) {
      const idx = searchIndex.get(tool.id);
      const accepts = Boolean(param && handlers.supportsParam && handlers.supportsParam(tool));
      if (param && !accepts) continue;
      const tokens = accepts ? baseTokens : fullTokens;
      if (!tokens.length || !tokens.every(tok => matches(idx.hay, tok))) continue;
      if (accepts) activeParam = param;
      const first = tokens[0], latin = alternate(first);
      const score = idx.label.startsWith(latin) || idx.alias.startsWith(first) ? 0 :
        idx.title.startsWith(latin) ? 1 : matches(idx.label, first) || idx.alias.includes(first) ? 2 : 3;
      matched.push({ tool, score });
    }
    matched.sort((a, b) => a.score - b.score);
    return matched.map(entry => entry.tool);
  }
  function paramCheck(tool, param) {
    if (!param || !handlers.supportsParam || !handlers.supportsParam(tool)) return { ok: true, param: null };
    if (!handlers.validateParam) return { ok: true, param };
    return handlers.validateParam(tool, param);
  }
  function render(resetIndex = false) {
    const query = String(input.value || '').trim();
    clearParamError();
    visibleTools = rankTools(query);
    if (resetIndex) activeIndex = 0;
    const nextOrderKey = visibleTools.map(tool => tool.id).join('\0');
    const orderChanged = nextOrderKey !== renderedOrderKey;
    if (orderChanged) {
      while (list.children.length) list.removeChild(list.children[0]);
      renderedOrderKey = nextOrderKey;
    }
    for (const tool of visibleTools) {
      const entry = optionRows.get(tool.id);
      const parts = [];
      if (!query && lastToolId === tool.id) parts.push('Last');
      const check = paramCheck(tool, activeParam);
      if (check.param) {
        if (check.ok) parts.push(handlers.paramHint ? handlers.paramHint(tool, check.param) : 'Set ' + check.param.raw + ' · Run');
        else parts.push(check.message || 'Out of range');
        setAttr(entry.row, 'data-invalid-param', check.ok ? 'false' : 'true');
      } else {
        removeAttr(entry.row, 'data-invalid-param');
        const hint = handlers.hintFor ? handlers.hintFor(tool) : '';
        if (hint) parts.push(hint);
      }
      if (handlers.isVisible && !handlers.isVisible(tool)) parts.push('Hidden');
      const metaText = parts.join(' · ');
      if (entry.lastMeta !== metaText) {
        entry.lastMeta = metaText;
        entry.meta.textContent = metaText;
      }
      if (orderChanged) list.appendChild(entry.row);
    }
    const hasResults = visibleTools.length > 0;
    list.hidden = !hasResults;
    empty.hidden = hasResults;
    paintSelection();
  }
  function executeTool(id, restoreFocus = false) {
    if (disposed || overlay.hidden || !visibleTools.some(tool => tool.id === id) || (handlers.isDisabled && handlers.isDisabled())) return;
    const tool = tools.find(item => item.id === id);
    const check = tool ? paramCheck(tool, activeParam) : { ok: true, param: null };
    if (!check.ok) {
      setAttr(input, 'aria-invalid', 'true');
      errorHint.textContent = check.message || 'Invalid parameter.';
      errorHint.hidden = false;
      if (input.focus) input.focus();
      return;
    }
    close(restoreFocus);
    const res = handlers.run(id, check.param);
    if (!handlers.managedLastTool && res !== false) lastToolId = id;
  }
  function open(trigger = null) {
    if (disposed || (handlers.isDisabled && handlers.isDisabled())) return false;
    triggerEl = trigger || triggerEl;
    returnFocusTo = trigger || returnFocusTo;
    if (handlers.onOpen) handlers.onOpen();
    input.value = '';
    clearParamError();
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
    clearParamError();
    clearRowSelection(activeRowId);
    activeRowId = null;
    setAttr(input, 'aria-expanded', 'false');
    removeAttr(input, 'aria-activedescendant');
    if (triggerEl) setAttr(triggerEl, 'aria-expanded', 'false');
    if (handlers.onClose) handlers.onClose();
    if (restoreFocus && returnFocusTo && returnFocusTo.focus) returnFocusTo.focus();
    return true;
  }
  listen(input, 'input', () => render(true));
  listen(input, 'keydown', event => {
    if (overlay.hidden || event.isComposing || event.keyCode === 229) return;
    if (event.key === 'Tab') {
      event.preventDefault();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault(); clearParamError();
      if (visibleTools.length) { activeIndex = (activeIndex + 1) % visibleTools.length; paintSelection(); }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault(); clearParamError();
      if (visibleTools.length) { activeIndex = (activeIndex - 1 + visibleTools.length) % visibleTools.length; paintSelection(); }
    } else if (event.key === 'Home' && !input.value && visibleTools.length) {
      event.preventDefault(); clearParamError(); activeIndex = 0; paintSelection();
    } else if (event.key === 'End' && !input.value && visibleTools.length) {
      event.preventDefault(); clearParamError(); activeIndex = visibleTools.length - 1; paintSelection();
    } else if (event.key === 'Enter' || event.code === 'Enter' || event.code === 'NumpadEnter') {
      event.preventDefault();
      if (!event.repeat && visibleTools.length && activeIndex >= 0 && visibleTools[activeIndex]) executeTool(visibleTools[activeIndex].id, true);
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
    element: overlay, input, list, empty, error: errorHint,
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
