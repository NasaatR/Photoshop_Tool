'use strict';
const { indexTool, matches, alternate } = require('./shortcuts.js');
const { entryKey, optionHint } = require('../core/quick-launch.js');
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

  const { launch, control, motion } = handlers;
  const header = doc.createElement('div');
  header.setAttribute('class', 'pt-palette-head');
  const pin = control('palettePin', 'Pin', togglePin, 'pt-choice', 'Pin command · Alt+P');
  pin.setAttribute('aria-keyshortcuts', 'Alt+P');
  const favorites = control('paletteFavorites', 'Pinned', toggleFavorites, 'pt-choice', 'Pinned favorites · Alt+F');
  favorites.setAttribute('aria-keyshortcuts', 'Alt+F');
  const bar = doc.createElement('div');
  bar.setAttribute('class', 'pt-palette-bar');
  bar.appendChild(favorites);
  bar.appendChild(pin);
  header.appendChild(input);
  header.appendChild(bar);
  overlay.appendChild(header);
  overlay.appendChild(list);
  overlay.appendChild(empty);
  overlay.appendChild(errorHint);
  root.appendChild(overlay);

  let lastToolId = null, activeIndex = 0, activeRowId = null, returnFocusTo = null, triggerEl = null, disposed = false;
  let pinnedOnly = false;
  let visibleTools = [], renderedOrderKey = null, activeParam = null;
  const optionRows = new Map(), searchIndex = new Map(), removers = [];
  function listen(node, event, fn) {
    node.addEventListener(event, fn);
    removers.push(() => node.removeEventListener(event, fn));
  }
  function setAttr(node, name, value) { if (node.getAttribute(name) !== value) node.setAttribute(name, value); }
  function removeAttr(node, name) { if (node.getAttribute(name) !== null) node.removeAttribute(name); }
  function buildRow(tool, key) {
    const row = doc.createElement('div');
    row.setAttribute('id', 'palette-opt-' + key);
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
    // Passive hover must never change the command that Enter or Pin will
    // invoke. Otherwise crossing rows on the way to Pin captures another tool.
    listen(row, 'click', event => {
      if (!event.altKey) return executeTool(key, false);
      const idx = visibleTools.findIndex(item => item.rowKey === key);
      if (idx >= 0) { activeIndex = idx; paintSelection(); togglePin(); }
    });
    return { row, meta, lastMeta: '' };
  }
  const byID = new Map();
  for (const tool of tools) {
    byID.set(tool.id, tool);
    searchIndex.set(tool.id, indexTool(tool));
    optionRows.set(tool.id, buildRow(tool, tool.id));
  }
  function selectionEntry() {
    const item = visibleTools[activeIndex];
    if (!item) return null;
    if (item.saved) return item.saved;
    const check = paramCheck(item, activeParam);
    if (!check.ok) throw new Error(check.message);
    return handlers.launchEntry(item, check.param);
  }
  function syncPin() {
    let entry;
    try { entry = selectionEntry(); } catch (_) {}
    const pinned = !!entry && launch.pinned(entry);
    const label = pinned ? 'Unpin' : 'Pin';
    if (pin.children[0].textContent !== label) pin.children[0].textContent = label;
    setAttr(pin, 'aria-pressed', String(pinned));
    setAttr(pin, 'aria-disabled', String(!entry));
    const current = visibleTools[activeIndex];
    setAttr(pin, 'aria-label', label + ' ' + (current ? current.label : 'command') + ' · Alt+P');
  }
  function togglePin() {
    if (disposed || overlay.hidden || handlers.isDisabled()) return;
    try {
      const entry = selectionEntry();
      if (!entry) return;
      launch.toggle(entry);
      render(false, entryKey(entry));
      motion.fade(pin, 0.4);
    } catch (error) {
      errorHint.textContent = 'Favorite unchanged · ' + (error.message || 'Check storage.');
      errorHint.hidden = false;
    }
    input.focus();
  }
  function toggleFavorites() {
    if (disposed || overlay.hidden || handlers.isDisabled()) return;
    pinnedOnly = !pinnedOnly;
    input.value = '';
    render(true);
    motion.fade(list, 0.22);
    input.focus();
  }
  function savedRows(source) {
    const seen = new Set(), ids = new Set(), rows = [];
    function add(saved, badge) {
      const key = entryKey(saved);
      if (seen.has(key)) return;
      seen.add(key); ids.add(saved.id);
      rows.push({ ...byID.get(saved.id), saved, badge });
    }
    if (!pinnedOnly) launch.recent().forEach((saved, i) => add(saved, i === 0 ? 'Last' : 'Recent ' + (i + 1)));
    for (const saved of launch.pins()) add(saved, 'Pinned');
    if (!pinnedOnly) {
      const rest = source.filter(t => !ids.has(t.id));
      if (!launch.recent().length && lastToolId) {
        const pos = rest.findIndex(tool => tool.id === lastToolId);
        if (pos >= 0) rows.unshift({ ...rest.splice(pos, 1)[0], badge: 'Last' });
      }
      rows.push(...rest);
    }
    return rows;
  }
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
      syncPin(); return;
    }
    if (activeIndex < 0) activeIndex = 0;
    if (activeIndex >= visibleTools.length) activeIndex = visibleTools.length - 1;
    const activeTool = visibleTools[activeIndex];
    syncPin();
    if (activeRowId !== activeTool.rowKey) {
      clearRowSelection(activeRowId);
      activeRowId = activeTool.rowKey;
      const nextEntry = optionRows.get(activeRowId);
      setAttr(nextEntry.row, 'aria-selected', 'true');
      setAttr(nextEntry.row, 'data-active', 'true');
    }
    setAttr(input, 'aria-activedescendant', 'palette-opt-' + activeTool.rowKey);
    const activeNode = optionRows.get(activeTool.rowKey).row;
    if (typeof activeNode.scrollIntoView === 'function') activeNode.scrollIntoView({ block: 'nearest' });
  }
  function rankTools(query) {
    const { baseTokens, fullTokens, param } = splitQueryArg(query);
    const source = handlers.orderedTools ? handlers.orderedTools() : tools;
    activeParam = null;
    if (!fullTokens.length) return savedRows(source);
    if (pinnedOnly) return savedRows(source).filter(tool => {
      const text = searchIndex.get(tool.id).hay + ' ' + optionHint(tool.saved).toLowerCase();
      return fullTokens.every(token => matches(text, token));
    });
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
  function render(resetIndex = false, keep = null) {
    const query = String(input.value || '').trim();
    clearParamError();
    const counts = new Map();
    visibleTools = rankTools(query).map(tool => {
      // Reuse a bounded number of nodes even for several pins of one tool.
      const n = counts.get(tool.id) || 0;
      counts.set(tool.id, n + 1);
      const rowKey = tool.id + (n ? '--' + n : '');
      if (!optionRows.has(rowKey)) optionRows.set(rowKey, buildRow(tool, rowKey));
      return { ...tool, rowKey };
    });
    if (resetIndex) { activeIndex = 0; list.scrollTop = 0; }
    if (keep) {
      const index = visibleTools.findIndex(t => t.saved && entryKey(t.saved) === keep);
      if (index >= 0) activeIndex = index;
    }
    setAttr(favorites, 'aria-pressed', String(pinnedOnly));
    const label = 'Pinned ' + launch.pins().length;
    if (favorites.children[0].textContent !== label) favorites.children[0].textContent = label;
    setAttr(input, 'placeholder', pinnedOnly ? 'Search favorites…' : 'Search or repeat…');
    const nextOrderKey = visibleTools.map(tool => tool.rowKey).join('\0');
    const orderChanged = nextOrderKey !== renderedOrderKey;
    if (orderChanged) {
      while (list.children.length) list.removeChild(list.children[0]);
      renderedOrderKey = nextOrderKey;
    }
    for (const tool of visibleTools) {
      const entry = optionRows.get(tool.rowKey);
      const parts = [];
      if (tool.badge) parts.push(tool.badge);
      if (tool.saved && tool.badge !== 'Pinned' && launch.pinned(tool.saved)) parts.push('Pinned');
      if (tool.badge) setAttr(entry.row, 'data-saved', 'true');
      else removeAttr(entry.row, 'data-saved');
      const check = paramCheck(tool, activeParam);
      if (check.param) {
        if (check.ok) parts.push(handlers.paramHint ? handlers.paramHint(tool, check.param) : 'Set ' + check.param.raw + ' · Run');
        else parts.push(check.message || 'Out of range');
        setAttr(entry.row, 'data-invalid-param', check.ok ? 'false' : 'true');
      } else {
        removeAttr(entry.row, 'data-invalid-param');
        const hint = tool.saved ? optionHint(tool.saved) : handlers.hintFor ? handlers.hintFor(tool) : '';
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
    if (!hasResults) empty.textContent = pinnedOnly ? (query ? 'No matching favorites' : 'Toggle Pinned off to find a command to pin.') : 'No matching tools';
    paintSelection();
  }
  function executeTool(key, restoreFocus = false) {
    if (disposed || overlay.hidden || (handlers.isDisabled && handlers.isDisabled())) return;
    const tool = visibleTools.find(item => item.rowKey === key);
    if (!tool) return;
    const check = paramCheck(tool, activeParam);
    if (!check.ok) {
      setAttr(input, 'aria-invalid', 'true');
      errorHint.textContent = check.message || 'Invalid parameter.';
      errorHint.hidden = false;
      if (input.focus) input.focus();
      return;
    }
    close(restoreFocus);
    const res = handlers.run(tool.id, check.param, tool.saved);
    if (!handlers.managedLastTool && res !== false) lastToolId = tool.id;
    return res;
  }
  function open(trigger = null) {
    if (disposed || (handlers.isDisabled && handlers.isDisabled())) return false;
    pinnedOnly = false;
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
  const stops = [input, favorites, pin];
  for (const node of stops) listen(node, 'keydown', event => {
    if (overlay.hidden || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
    const key = String(event.key || '').toLowerCase();
    const code = event.code || (event.altKey && ({ p: 'KeyP', 'з': 'KeyP', f: 'KeyF', 'а': 'KeyF' })[key]) || event.key;
    if (code === 'Tab') {
      event.preventDefault();
      const direction = event.shiftKey ? -1 : 1;
      stops[(stops.indexOf(node) + direction + stops.length) % stops.length].focus();
    } else if (code === 'Escape') {
      event.preventDefault(); if (event.stopPropagation) event.stopPropagation();
      close(true);
    } else if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && ['KeyP', 'KeyF'].includes(code)) {
      event.preventDefault();
      if (!event.repeat) (code === 'KeyP' ? togglePin : toggleFavorites)();
    } else if (node !== input) return;
    else if (code === 'ArrowDown') {
      event.preventDefault(); clearParamError();
      if (visibleTools.length) { activeIndex = (activeIndex + 1) % visibleTools.length; paintSelection(); }
    } else if (code === 'ArrowUp') {
      event.preventDefault(); clearParamError();
      if (visibleTools.length) { activeIndex = (activeIndex - 1 + visibleTools.length) % visibleTools.length; paintSelection(); }
    } else if (code === 'Home' && !input.value && visibleTools.length) {
      event.preventDefault(); clearParamError(); activeIndex = 0; paintSelection();
    } else if (code === 'End' && !input.value && visibleTools.length) {
      event.preventDefault(); clearParamError(); activeIndex = visibleTools.length - 1; paintSelection();
    } else if ((code === 'Enter' || code === 'NumpadEnter') && !event.altKey && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
      event.preventDefault();
      if (!event.repeat && visibleTools[activeIndex]) return executeTool(visibleTools[activeIndex].rowKey, true);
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
    setLastTool(id) { if (byID.has(id)) lastToolId = id; },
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
