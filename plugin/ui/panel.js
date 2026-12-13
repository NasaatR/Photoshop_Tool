'use strict';
const CSS = require('./styles.js') + require('./indicators.js');
const { icon, toolIcon } = require('./icons.js');
const { createTooltips } = require('./tooltips.js');
const { createReorder } = require('./reorder.js');
const { scrollKey } = require('./scroll.js');
const { createViewport } = require('./viewport.js');
const { bindSlider } = require('./sliders.js');
const { createFocus } = require('./focus.js');
const { createSettingsWindow } = require('./settings-window.js');
const { createMotion } = require('./motion.js');
const { navigationKey, shortcut, indexTool, matches } = require('./shortcuts.js');
const { createLaunchHistory, entryFor, optionHint } = require('../core/quick-launch.js');
const { REVIEW_PRESETS, MASK_FIELDS, readMaskDraft, readBatchDraft } = require('../core/review-options.js');
const { createPalette } = require('./palette.js');
const { APPEARANCE_PRESETS, ACTION_PRESETS, matchAppearancePreset, matchActionPreset, parseSettingsImport, summarizeSettingsImport } = require('../core/appearance-snapshot.js');
const { DEFAULT_EDGE, readProofDraft, FACTORY_APPEARANCE, FACTORY_ACTIONS, normalizeHexColor, readExportDraft, readSmartAreaValue, readSelectionDraft, readContractDraft } = require('../core/preferences.js');
const { formatColor, contrastLabel, contrastRatio } = require('../core/color.js');
function containsNode(parent, child) {
  for (let node = child; node; node = node.parentNode) if (node === parent) return true;
  return false;
}
const ACCENT_SWATCHES = Object.freeze([
  [undefined, 'Monochrome (default)'],
  ['#EDEDED', 'Neutral Light'],
  ['#808080', 'Neutral Mid'],
  ['#BDBDBD', 'Silver'],
  ['#FFFFFF', 'White'],
  ['#A0A0A0', 'Gray 160'],
  ['#666666', 'Gray 102'],
  ['#383838', 'Graphite'],
  ['#151515', 'Charcoal']
]);
const SELECTION_PRESETS = Object.freeze([1, 2, 4, 8, 16, 32, 64, 128]);
function middleTruncate(text, max = 44) {
  const s = String(text || '');
  if (s.length <= max || max < 10) return s;
  const tail = Math.min(18, Math.floor((max - 1) / 2));
  const head = max - 1 - tail;
  return s.slice(0, head) + '…' + s.slice(s.length - tail);
}
function createPanel(doc, tools, draft, appearanceDraft, visibilityDraft, handlers, version, orderDraft = [], settingsTabDraft = 'export', defaultsDraft = null, lastToolDraft = null) {
  const elements = {}, controls = {}, toolNodes = {}, radioGroups = {};
  const numberControls = {}, committedNumbers = {}, clearNumberDraft = {}, sizeControls = [], removers = [], disableNodes = [];
  let appearance = { ...appearanceDraft }, visibility = { ...visibilityDraft };
  let activeDefaults = defaultsDraft ? { appearance: { ...FACTORY_APPEARANCE, ...defaultsDraft.appearance }, actions: { ...FACTORY_ACTIONS, ...defaultsDraft.actions }, custom: !!defaultsDraft.custom } : { appearance: { ...FACTORY_APPEARANCE }, actions: { ...FACTORY_ACTIONS }, custom: false };
  let arranger = null, settingsWindow = null, palette = null, activeSettingsTab = 'view', syncingControls = false, uiDisabled = false, lastDisabled = null;
  let accentFormat = 'hex', importVisibilityMode = 'merge', sizeBeforeEdit = null;
  let statusText = null, statusState = null, externalState = null, appearanceState = handlers.appearanceSaved === false ? 'preview' : 'saved';
  let conflictMode = draft.conflictMode === 'number' ? 'number' : draft.overwrite === false ? 'stop' : 'replace';
  let readyForBaseline = false;
  const launch = handlers.launch || createLaunchHistory(tools);
  let reviewEdges = readBatchDraft(draft).reviewEdges;
  const motion = createMotion(handlers.motionTimers);
  const unsaved = new Set();
  const tabScroll = {};
  let shortcuts = [], ordered = tools;
  function savedScope(scope, ok) {
    const scopes = scope === 'selection' ? ['expand', 'contract'] : scope === 'mask' ? MASK_FIELDS : [scope];
    for (const key of scopes) {
      if (ok === true) unsaved.delete(key);
      else unsaved.add(key);
    }
    return ok;
  }
  function paletteParamScope(id) {
    if (id === 'layers.change-mask' || id === 'batch.change-mask') return 'mask';
    if (id === 'png.review-batch' || id === 'png.review-all') return 'batch';
    if (id === 'png.proof') return 'proof';
    if (id === 'selection.expand') return 'expand';
    if (id === 'selection.contract') return 'contract';
    if (id === 'png.selection-smart') return 'smart';
    if (id === 'png.export-copy' || id === 'png.export-only') return 'png';
    return null;
  }
  function validatePaletteParam(tool, param) {
    if (!param) return { ok: true, param: null };
    const v = param.value;
    if (paletteParamScope(tool.id) === 'mask') {
      return Number.isInteger(v) && v >= 1 && v <= 255 ? { ok: true, param } : { ok: false, param, message: 'Use a threshold from 1 to 255.' };
    }
    if (paletteParamScope(tool.id) === 'batch') {
      return REVIEW_PRESETS.includes(v) ? { ok: true, param } : { ok: false, param, message: 'Choose 1200, 1600, 2048 or 3840 px.' };
    }
    if (tool.id === 'png.proof') {
      return Number.isInteger(v) && v >= 64 && v <= 8192 ? { ok: true, param } : { ok: false, param, message: 'Out of range (64–8192 px whole)' };
    }
    if (tool.id === 'selection.expand' || tool.id === 'selection.contract') {
      return Number.isInteger(v) && v >= 1 && v <= 500 ? { ok: true, param } : { ok: false, param, message: 'Out of range (1–500 px whole)' };
    }
    if (tool.id === 'png.selection-smart') {
      return Number.isFinite(v) && v >= 0 && v <= 100 ? { ok: true, param } : { ok: false, param, message: 'Out of range (0–100%)' };
    }
    if (tool.id === 'png.export-copy' || tool.id === 'png.export-only') {
      return Number.isInteger(v) && v >= 0 && v <= 9 ? { ok: true, param } : { ok: false, param, message: 'Out of range (0–9 level)' };
    }
    return { ok: true, param: null };
  }
  function paramPatch(id, value) {
    const scope = paletteParamScope(id);
    const field = { proof: 'proofEdgePx', expand: 'expandPx', contract: 'contractPx', smart: 'smartAreaBlurPercent',
      png: 'compression', mask: 'maskThreshold' }[scope];
    if (scope === 'batch') return { reviewEdges: [value] };
    return field ? { [field]: value || 0 } : {};
  }
  function launchEntry(tool, param) {
    const patch = param ? paramPatch(tool.id, param.value) : {};
    return entryFor(tool, { ...buildCurrentValues(), ...patch });
  }
  const runTool = (id, param = null, replay = null) => {
    if (uiDisabled || settingsWindow.isOpen() || arranger.active) return false;
    if (param && param.value !== undefined) {
      const patch = paramPatch(id, param.value);
      applyActionsValues(patch, false);
      const scope = paletteParamScope(id);
      if (handlers.changed && savedScope(scope, handlers.changed(scope)) === false) return false;
      for (const [field, val] of Object.entries(patch)) if (field !== 'reviewEdges') recordCommittedNumber(field, val);
    }
    if (palette && !handlers.managedLastTool) {
      const tool = tools.find(t => t.id === id);
      try { launch.record(replay || launchEntry(tool)); }
      catch (error) { if (handlers.error) handlers.error('Quick Launch', error); return false; }
      palette.setLastTool(id);
    }
    if (toolNodes[id] && toolNodes[id].children[0]) motion.fade(toolNodes[id].children[0], 0.48);
    return replay ? handlers.run(id, replay) : handlers.run(id);
  };
  function listen(node, event, fn) { node.addEventListener(event, fn); removers.push(() => node.removeEventListener(event, fn)); }
  function setAttr(node, name, value) { if (node.getAttribute(name) !== value) node.setAttribute(name, value); }
  function removeAttr(node, name) { if (node.getAttribute(name) !== null) node.removeAttribute(name); }
  function make(tag, text, attrs) {
    const el = doc.createElement(tag);
    if (text != null) el.textContent = text;
    for (const [key, value] of Object.entries(attrs || {})) el.setAttribute(key, value);
    if (attrs && attrs.id) elements[attrs.id] = el;
    return el;
  }
  const append = (parent, nodes) => { nodes.forEach(node => parent.appendChild(node)); return parent; };
  const focus = createFocus(doc);
  function control(id, label, callback, className, title, description) {
    let disabled = false, spaceDown = false;
    const el = make('div', null, { id, role: 'button', tabindex: '0', 'aria-label': title || label, 'aria-disabled': 'false' });
    el.className = 'pt-control ' + (className || '');
    focus.bind(el);
    if (description) el.setAttribute('data-hint', description);
    hints.bind(el, () => ({ title: el.getAttribute('data-hint-title') || el.getAttribute('aria-label'), body: el.getAttribute('data-hint') }));
    if (label) el.appendChild(make('span', label));
    const activate = event => { hints.dismiss(); if (!disabled) return callback(event); };
    listen(el, 'click', activate);
    listen(el, 'keydown', e => {
      if (e.isComposing || e.keyCode === 229 || e.defaultPrevented) return;
      if (navigationKey(e) === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) { e.preventDefault(); if (!e.repeat) return activate(e); }
      if (navigationKey(e) === ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); spaceDown = !disabled; }
    });
    listen(el, 'keyup', e => { if (navigationKey(e) === ' ' && spaceDown) { e.preventDefault(); spaceDown = false; return activate(e); } });
    listen(el, 'blur', () => { spaceDown = false; });
    controls[id] = value => {
      if (disabled === value) return;
      disabled = value; spaceDown = false;
      el.setAttribute('aria-disabled', String(value)); el.setAttribute('tabindex', value ? '-1' : '0');
    };
    return el;
  }
  function setWidgetDisabled(node, value) {
    if (!node) return;
    if (node.disabled !== value) node.disabled = value;
    if (value) setAttr(node, 'disabled', ''); else removeAttr(node, 'disabled');
  }
  const root = make('div', null, { id: 'photoshoptool' }); root.appendChild(make('style', CSS));
  const sizing = make('style', '', { id: 'sizing' }); root.appendChild(sizing);
  const dialog = make('dialog', null, { id: 'settingsDialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Photoshop Tool · Settings', tabindex: '-1' });
  Object.assign(dialog.style, { width: '100%', height: '100%', maxWidth: '100%', maxHeight: '100%', minWidth: '0', minHeight: '0', padding: '0', margin: '0', border: '0', outline: 'none', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxSizing: 'border-box' });
  const settingsRoot = make('div', null, { id: 'photoshoptool-settings' }); dialog.appendChild(settingsRoot); root.appendChild(dialog);
  settingsRoot.appendChild(make('style', CSS.replace(/#photoshoptool/g, '#photoshoptool-settings') + '\n#photoshoptool-settings {width:100%;height:100%;max-height:100%;overflow:hidden;}\n#photoshoptool-settings .pt-scroll {padding:8px 3px 4px 0;}\n#photoshoptool-settings #options {margin:0;padding:0;border:0;background-color:transparent;}'));
  const settingsSizing = make('style', '', { id: 'settingsSizing' }); settingsRoot.appendChild(settingsSizing);
  const mainHints = createTooltips(doc, root, handlers.tooltipTimers), settingsHints = createTooltips(doc, settingsRoot, handlers.tooltipTimers, 'settings-tooltip');
  let bindingHints = mainHints;
  const hints = { bind: (...args) => bindingHints.bind(...args),
    dismiss(reason) { const a = mainHints.dismiss(reason), b = settingsHints.dismiss(reason); return a || b; },
    relayout() { mainHints.relayout(); settingsHints.relayout(); },
    enable(value) { mainHints.enable(value); settingsHints.enable(value); },
    report: () => ({ ...mainHints.report(), settings: settingsHints.report() }),
    destroy() { mainHints.destroy(); settingsHints.destroy(); }
  };
  const scroll = make('div', null, { id: 'scroll', class: 'pt-scroll', tabindex: '0', role: 'region', 'aria-label': 'Photoshop Tool content' });
  focus.bind(scroll);
  listen(scroll, 'scroll', mainHints.relayout);
  listen(scroll, 'keydown', event => scrollKey(scroll, event));
  const toolbar = make('div', null, { id: 'toolbar', class: 'pt-toolbar' }), sections = [];
  const eyebrow = make('div', 'QUICK TOOLS', { id: 'toolHeading', class: 'pt-eyebrow' });
  let compactHeading = false;
  function updateHeading(state) {
    const text = ({ working: compactHeading ? 'BUSY' : 'WORKING', success: 'DONE', error: 'CHECK' })[state] || (compactHeading ? 'TOOLS' : 'QUICK TOOLS');
    if (eyebrow.textContent !== text) eyebrow.textContent = text;
  }
  toolbar.appendChild(eyebrow);
  const groups = new Map();
  const categories = { 'Quick actions': 'edit', 'Export & copy': 'export', 'Area & transform': 'mask', Layers: 'layer' };
  const sectionButtons = [];
  let importRevision = 0, lastCopied = null;
  function resetButton(card, id, label, reset) {
    sectionButtons.push(id);
    card.children[0].appendChild(control(id, 'Reset', reset, 'pt-section-reset', 'Reset ' + label));
  }
  function resetFields(card, scope, label, keys) {
    resetButton(card, 'section-' + scope, label, () => {
      const patch = {};
      for (const key of keys) if (activeDefaults.actions[key] !== undefined) patch[key] = activeDefaults.actions[key];
      saveActionGroup(patch);
    });
  }
  tools.forEach(tool => {
    const group = tool.group || 'Tools';
    if (!groups.has(group)) {
      const section = make('div', null, { class: 'pt-section' });
      const actions = make('div', null, { class: 'pt-actions', role: 'group', 'aria-label': group });
      append(section, [make('div', group, { class: 'pt-section-title', 'data-category': categories[group] || 'layer' }), actions]);
      groups.set(group, { section, actions, tools: [] }); sections.push(section);
    }
    const node = control(tool.id, null, event => { if (!arranger || !arranger.activate(tool.id, event)) return runTool(tool.id); }, 'pt-action' + (tool.emphasis === 'primary' ? ' pt-primary' : ''), tool.title, tool.description);
    if (['layers.change-mask', 'batch.change-mask', 'layers.black-mask'].includes(tool.id)) setAttr(node, 'data-mask', 'true');
    node.setAttribute('data-hint-title', tool.hint || tool.label);
    append(node, [toolIcon(doc, tool), make('span', tool.label, { class: 'pt-caption' })]); toolNodes[tool.id] = node;
    groups.get(group).actions.appendChild(node); groups.get(group).tools.push(tool);
  });
  const utilities = make('div', null, { class: 'pt-tools' });
  const quickLaunch = control('quickLaunch', null, () => { if (palette) { if (palette.isOpen()) palette.close(false); else palette.open(quickLaunch); } }, 'pt-small', 'Quick launch tool', 'Search tools or run with parameters (/ or Ctrl+K). Repeat last: Ctrl+Shift+Enter.'); quickLaunch.appendChild(icon(doc, 'search'));
  quickLaunch.setAttribute('aria-expanded', 'false'); quickLaunch.setAttribute('aria-haspopup', 'listbox'); quickLaunch.setAttribute('aria-controls', 'commandPalette');
  const labelToggle = control('labels', null, () => applyAppearance({ labels: !appearance.labels }), 'pt-small', 'Show button labels', 'Switch between captions and icons only. Hover or focus any button for its full description.'); labelToggle.appendChild(icon(doc, 'labels'));
  const arrange = control('arrange', null, () => arranger.setActive(!arranger.active), 'pt-small', 'Arrange buttons', 'Drag buttons within a section, pick two positions, or use arrow keys. Your order is saved automatically.'); arrange.appendChild(icon(doc, 'arrange'));
  arrange.setAttribute('aria-pressed', 'false');
  const arrangeBar = make('div', null, { id: 'arrangeBar', class: 'pt-arrange-bar' }); arrangeBar.hidden = true;
  const arrangeHint = make('div', 'Drag, or pick a button and its new position. Arrow keys move it.', { id: 'arrangeHint', class: 'pt-hint', role: 'status', 'aria-live': 'polite' });
  const arrangeActions = make('div', null, { class: 'pt-choice-group' });
  append(arrangeActions, [control('arrangeDone', 'Done', () => { arranger.setActive(false); if (focus.keyboard() && arrange.focus) arrange.focus(); }, 'pt-choice', 'Finish arranging buttons'), control('arrangeReset', 'Reset order', () => arranger.reset(), 'pt-choice', 'Restore default button order', 'Only the order changes. Visibility, appearance and export options are kept.')]);
  append(arrangeBar, [arrangeHint, arrangeActions]);
  const options = make('div', null, { id: 'options' }); options.hidden = true;
  const gear = control('settings', null, () => setOptions(!settingsWindow.isOpen()), 'pt-small', 'Settings', 'Open settings in a separate window.'); gear.appendChild(icon(doc, 'settings'));
  gear.setAttribute('aria-expanded', 'false'); gear.setAttribute('aria-controls', 'settingsDialog'); gear.setAttribute('aria-haspopup', 'dialog');
  append(utilities, [quickLaunch, arrange, labelToggle, gear]); toolbar.appendChild(utilities);
  append(scroll, [arrangeBar, ...sections]);
  const empty = make('div', null, { id: 'emptyTools', class: 'pt-empty' });
  empty.appendChild(make('p', 'No tools shown', { class: 'pt-empty-title' }));
  empty.appendChild(make('p', 'All buttons are hidden. Pick which tools to show in Settings.', { class: 'pt-empty-hint' }));
  empty.appendChild(control('chooseTools', 'Choose buttons', () => { selectSettingsTab('tools'); setOptions(true); }, 'pt-text', 'Choose visible buttons')); scroll.appendChild(empty);
  const status = control('status', null, () => {
    details.hidden = !details.hidden; status.setAttribute('aria-expanded', String(!details.hidden));
  }, 'pt-status', 'Show operation details');
  status.className = 'pt-status'; status.setAttribute('aria-expanded', 'false'); status.setAttribute('aria-controls', 'details');
  const statusGlyph = make('span', '·', { id: 'statusGlyph', class: 'pt-dot', 'aria-hidden': 'true' });
  append(status, [statusGlyph, make('span', 'Ready', { id: 'statusText', class: 'pt-status-text', role: 'status', 'aria-live': 'polite' })]);
  const details = make('div', '', { id: 'details', class: 'pt-detail' }); details.hidden = true;
  const statusRow = make('div', null, { class: 'pt-status-row' });
  const copyLog = control('copyReport', null, handlers.copyReport, 'pt-small', 'Copy diagnostic text report', 'Copy recent operations and errors as text for sharing with Ctrl+V. Replaces any image in the clipboard.'); copyLog.appendChild(icon(doc, 'report'));
  append(statusRow, [status, copyLog]);
  append(scroll, [statusRow, details, make('p', '', { id: 'reportStatus', class: 'pt-hint', role: 'status', 'aria-live': 'polite' })]); elements.reportStatus.hidden = true;
  const external = control('external', 'Enable external paste', handlers.external, 'pt-text', 'Enable Photoshop Export Clipboard', 'Allow images copied in Photoshop to be pasted into other applications. Changes the Photoshop Export Clipboard preference.'); external.hidden = true;
  scroll.appendChild(external);
  const settingsScroll = make('div', null, { id: 'settingsScroll', class: 'pt-scroll', tabindex: '0', role: 'region', 'aria-label': 'Settings content' });
  focus.bind(settingsScroll);
  settingsScroll.appendChild(options);
  listen(settingsScroll, 'scroll', settingsHints.relayout); listen(settingsScroll, 'keydown', event => scrollKey(settingsScroll, event));
  bindingHints = settingsHints;
  const settingsPanels = {}, settingsTabs = {}, tabOrder = ['view', 'tools', 'export', 'help'];
  const closeSettings = control('settingsClose', 'Close', () => setOptions(false), 'pt-settings-close', 'Close settings');
  const tabList = make('div', null, { id: 'settingsTabs', class: 'pt-settings-tabs', role: 'tablist', 'aria-label': 'Settings sections' }); settingsRoot.appendChild(tabList); settingsRoot.appendChild(settingsScroll);
  for (const [id, label] of [['view', 'View'], ['tools', 'Buttons'], ['export', 'Actions'], ['help', 'Help']]) {
    const tab = control('tab-' + id, label, () => selectSettingsTab(id), 'pt-tab', label + ' settings');
    tab.setAttribute('role', 'tab'); tab.setAttribute('aria-controls', 'settings-' + id); tabList.appendChild(tab); settingsTabs[id] = tab;
    listen(tab, 'keydown', event => {
      let next;
      if (navigationKey(event) === 'ArrowRight') next = tabOrder[(tabOrder.indexOf(id) + 1) % tabOrder.length];
      if (navigationKey(event) === 'ArrowLeft') next = tabOrder[(tabOrder.indexOf(id) + tabOrder.length - 1) % tabOrder.length];
      if (navigationKey(event) === 'Home') next = tabOrder[0]; if (navigationKey(event) === 'End') next = tabOrder[tabOrder.length - 1];
      if (next) { event.preventDefault(); selectSettingsTab(next); if (settingsTabs[next].focus) settingsTabs[next].focus(); }
    });
    const section = make('div', null, { id: 'settings-' + id, role: 'tabpanel', 'aria-labelledby': 'tab-' + id });
    settingsPanels[id] = section; options.appendChild(section);
  }
  function closeAccentPopover(restoreFocus = false) {
    if (!elements.accentPopover || elements.accentPopover.hidden) return false;
    elements.accentPopover.hidden = true;
    elements.accentPopover.open = false;
    removeAttr(elements.accentPopover, 'open');
    setAttr(elements.accentSwatch, 'aria-expanded', 'false');
    if (restoreFocus && elements.accentSwatch.focus) elements.accentSwatch.focus();
    return true;
  }
  function selectSettingsTab(id, initial = false) {
    if (!tabOrder.includes(id)) id = 'export';
    if (!initial && id === activeSettingsTab) return;
    if (!initial) tabScroll[activeSettingsTab] = settingsScroll.scrollTop || 0;
    hints.dismiss(); closeAccentPopover(false); activeSettingsTab = id;
    for (const name of tabOrder) { const selected = name === id; settingsPanels[name].hidden = !selected; setAttr(settingsTabs[name], 'aria-selected', String(selected)); setAttr(settingsTabs[name], 'tabindex', selected ? '0' : '-1'); }
    settingsScroll.scrollTop = tabScroll[id] || 0;
    if (!initial) motion.fade(settingsPanels[id]);
    if (!initial && handlers.settingsTab) handlers.settingsTab(id);
  }
  function settingsCard(parent, title, glyph) {
    const card = make('div', null, { class: 'pt-settings-card' });
    card.appendChild(append(make('div', null, { class: 'pt-card-title', role: 'heading', 'aria-level': '3' }), [icon(doc, glyph), make('span', title, { class: 'pt-heading-text' })]));
    parent.appendChild(card); return card;
  }
  function checkbox(id, text, checked, change, title, glyph) {
    const box = make('sp-checkbox', text, { id });
    box.checked = !!checked;
    if (checked) setAttr(box, 'checked', '');
    focus.bind(box);
    listen(box, 'change', () => {
      if (box.checked) setAttr(box, 'checked', ''); else removeAttr(box, 'checked');
      change();
    });
    disableNodes.push(box);
    hints.bind(box, () => ({ title: title || text }), box);
    if (!glyph) return box;
    const row = append(make('div', null, { class: 'pt-visibility-row' }), [icon(doc, glyph), box]);
    return row;
  }
  function switchControl(id, text, checked, change, title) {
    const sw = make('sp-switch', text, { id });
    sw.checked = !!checked;
    if (checked) setAttr(sw, 'checked', '');
    focus.bind(sw);
    listen(sw, 'change', () => {
      if (sw.checked) setAttr(sw, 'checked', ''); else removeAttr(sw, 'checked');
      change();
    });
    disableNodes.push(sw);
    hints.bind(sw, () => ({ title: title || text }), sw);
    return sw;
  }
  function radioGroup(id, prefix, label, values, current, onPick, parent) {
    const wrapper = make('div', null, { class: 'pt-setting-row' });
    wrapper.appendChild(make('div', label, { class: 'pt-setting-name' }));
    const groupEl = make('sp-radio-group', null, { id, role: 'radiogroup', 'aria-label': label, selected: current });
    const items = [];
    let lastClickPicked = null;
    for (const [value, text] of values) {
      const radio = make('sp-radio', text, { id: prefix + '-' + value, value });
      radio.value = value;
      radio.checked = value === current;
      if (value === current) setAttr(radio, 'checked', '');
      focus.bind(radio);
      hints.bind(radio, () => ({ title: text + ' ' + label.toLowerCase() }));
      disableNodes.push(radio);
      listen(radio, 'click', () => { if (!radio.disabled) { lastClickPicked = value; onPick(value); } });
      items.push(radio);
      groupEl.appendChild(radio);
    }
    groupEl.selected = current;
    disableNodes.push(groupEl);
    listen(groupEl, 'keydown', () => { lastClickPicked = null; });
    listen(groupEl, 'change', event => {
      if (syncingControls || groupEl.disabled) return;
      const chosen = groupEl.selected || (event && event.target && event.target.value) || (items.find(r => r.checked) || {}).value;
      if (chosen && chosen === lastClickPicked) { lastClickPicked = null; return; }
      lastClickPicked = null;
      if (chosen && values.some(([v]) => v === chosen)) onPick(chosen);
    });
    radioGroups[id] = {
      groupEl, items,
      sync(value) {
        if (lastClickPicked !== null && value !== lastClickPicked) lastClickPicked = null;
        if (groupEl.selected === value && groupEl.getAttribute('selected') === value && items.every(r => Boolean(r.checked) === (r.value === value))) return;
        syncingControls = true;
        groupEl.selected = value; setAttr(groupEl, 'selected', value);
        for (const r of items) { const on = r.value === value; r.checked = on; if (on) setAttr(r, 'checked', ''); else removeAttr(r, 'checked'); }
        syncingControls = false;
      }
    };
    wrapper.appendChild(groupEl); parent.appendChild(wrapper);
    return radioGroups[id];
  }
  function dropdownControl(id, label, itemsData, current, onSelect, className = 'pt-dropdown', parent) {
    const wrapper = make('div', null, { class: 'pt-inline-control' });
    wrapper.appendChild(make('span', label, { class: 'pt-setting-name' }));
    const dropdown = make('sp-picker', null, { id, class: className, 'aria-label': label });
    focus.bind(dropdown);
    const menu = make('sp-menu', null, { slot: 'options' });
    const items = [];
    let lastClickPicked = null;
    function readDropdownValue(event) {
      if (event && event.target && event.target !== dropdown && event.target.value != null) return String(event.target.value);
      if (Number.isInteger(dropdown.selectedIndex) && items[dropdown.selectedIndex]) return items[dropdown.selectedIndex].value;
      if (typeof dropdown.value === 'string' && dropdown.value) return dropdown.value;
      const hit = items.find(item => item.selected);
      return hit ? hit.value : null;
    }
    function sync(value) {
      if (lastClickPicked !== null && value !== lastClickPicked) lastClickPicked = null;
      const idx = items.findIndex(item => item.value === value);
      if (dropdown.selectedIndex === idx && dropdown.value === value && items.every(item => Boolean(item.selected) === (item.value === value))) return;
      syncingControls = true;
      items.forEach(item => {
        const match = item.value === value;
        item.selected = match;
        if (match) setAttr(item, 'selected', ''); else removeAttr(item, 'selected');
      });
      // UXP sp-picker.value is getter-only (derived from sp-menu selectedOptions); mutate via selectedIndex.
      if (dropdown.selectedIndex !== idx) dropdown.selectedIndex = idx;
      syncingControls = false;
    }
    itemsData.forEach(([value, text, disabledItem]) => {
      const item = make('sp-menu-item', text, { value });
      item.value = value;
      if (disabledItem) setAttr(item, 'disabled', '');
      listen(item, 'click', () => {
        if (dropdown.disabled || disabledItem) return;
        lastClickPicked = value;
        sync(value);
        onSelect(value);
      });
      items.push(item); menu.appendChild(item);
    });
    listen(dropdown, 'keydown', () => { lastClickPicked = null; });
    listen(dropdown, 'change', event => {
      if (syncingControls || dropdown.disabled) return;
      const val = readDropdownValue(event);
      if (val != null && val === lastClickPicked) { lastClickPicked = null; return; }
      lastClickPicked = null;
      if (val != null) { sync(val); onSelect(val); }
    });
    disableNodes.push(dropdown);
    hints.bind(dropdown, () => ({ title: label }));
    dropdown.appendChild(menu); wrapper.appendChild(dropdown); parent.appendChild(wrapper);
    sync(current);
    return { dropdown, sync };
  }
  const settingsStatus = make('p', 'Changes save automatically', { id: 'settingsStatus', class: 'pt-settings-status', role: 'status', 'aria-live': 'polite', tabindex: '0', 'data-state': 'idle' });
  focus.bind(settingsStatus);
  const settingsFooter = append(make('div', null, { class: 'pt-settings-footer' }), [settingsStatus, closeSettings]); settingsRoot.appendChild(settingsFooter);
  function setSettingsStatus(text, state = 'idle') {
    if (state === 'saved' || state === 'error') motion.fade(settingsStatus);
    if (settingsStatus.textContent !== text) settingsStatus.textContent = text;
    setAttr(settingsStatus, 'data-state', state);
  }
  function persistSetting(scope, readCheck) {
    if (readCheck) {
      try { readCheck(); } catch (err) { setSettingsStatus('Not saved · ' + String(err && err.message || err), 'error'); return false; }
    }
    const saved = savedScope(scope, handlers.changed(scope));
    if (saved === true) setSettingsStatus('Saved', 'saved');
    else if (saved === false) setSettingsStatus('Not saved · see error details', 'error');
    return saved;
  }
  function recordCommittedNumber(id, value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return;
    committedNumbers[id] = n === 0 ? 0 : n;
    if (clearNumberDraft[id]) clearNumberDraft[id]();
  }
  function numberSetting(id, label, value, min, max, step, unit, reset, scope, parent = settingsPanels.export, onPreview = null, onCommit = null, railMax = max, invalidMessage = null, afterCommit = null) {
    const input = make('input', null, { id, type: 'number', min: String(min), max: String(max), step: String(step), 'aria-label': label + ' · ' + unit }); input.value = String(value);
    hints.bind(input, () => ({ title: label + ' · ' + unit }));
    const validateLocal = v => (id !== 'maskFeatherPx' || v === 0 || v >= 0.1) && Number.isFinite(v) && v >= min && v <= max && (step !== 1 || Number.isInteger(v));
    const unsavedKey = scope === 'mask' ? id : scope;
    let committedByEnter = false, lastCommitOk = true, hadUnsaved = null;
    clearNumberDraft[id] = () => { hadUnsaved = null; };
    recordCommittedNumber(id, value);
    const markInvalid = () => {
      lastCommitOk = false;
      setAttr(input, 'aria-invalid', 'true');
      setSettingsStatus('Not saved · ' + (invalidMessage || (label + ' must be from ' + min + ' to ' + max + ' ' + unit)), 'error');
    };
    const preview = val => {
      if (scope !== 'appearance') {
        if (hadUnsaved === null) hadUnsaved = unsaved.has(unsavedKey);
        unsaved.add(unsavedKey);
      }
      if (validateLocal(val)) { removeAttr(input, 'aria-invalid'); setSettingsStatus('Editing…', 'editing'); }
      else setAttr(input, 'aria-invalid', 'true'), setSettingsStatus(invalidMessage || (label + ' must be from ' + min + ' to ' + max + ' ' + unit), 'error');
      if (onPreview) onPreview(val); else handlers.draft();
      if (readyForBaseline) syncBaselineState();
    };
    const commit = val => {
      if (!validateLocal(val)) { if (onCommit) onCommit(val); else if (scope !== 'mask') persistSetting(scope); markInvalid(); return; }
      removeAttr(input, 'aria-invalid');
      const res = onCommit ? onCommit(val) : persistSetting(scope);
      lastCommitOk = res !== false;
      if (lastCommitOk) {
        recordCommittedNumber(id, val);
        if (id === 'buttonSize') sizeBeforeEdit = null;
      }
      if (afterCommit) afterCommit(val);
      if (readyForBaseline) syncBaselineState();
    };
    const revertDraft = () => {
      const committed = committedNumbers[id];
      if (!Number.isFinite(committed)) return false;
      const isInvalid = input.getAttribute('aria-invalid') === 'true';
      const raw = String(input.value || '').trim();
      const parsed = raw ? Number(raw) : NaN;
      const dirty = isInvalid || !raw || !Number.isFinite(parsed) || parsed !== committed || (id === 'buttonSize' && sizeBeforeEdit !== null);
      if (!dirty) return false;
      committedByEnter = false;
      if (id === 'buttonSize' && sizeBeforeEdit) {
        const prior = sizeBeforeEdit; sizeBeforeEdit = null;
        applyAppearance({ buttonSize: prior.buttonSize }, false, false);
        appearanceState = prior.state;
      }
      input.value = String(committed);
      removeAttr(input, 'aria-invalid');
      numberControls[id].sync(committed, true);
      if (scope !== 'appearance') {
        if (hadUnsaved === false) unsaved.delete(unsavedKey);
        hadUnsaved = null;
        if (afterCommit) afterCommit(committed);
        handlers.draft();
      } else {
        syncPresetDropdown();
      }
      if (readyForBaseline) syncBaselineState();
      setSettingsStatus('Edit reverted', 'idle');
      return true;
    };
    listen(input, 'input', () => { committedByEnter = false; preview(String(input.value).trim() ? Number(input.value) : NaN); });
    listen(input, 'change', () => {
      if (committedByEnter) { committedByEnter = false; return; }
      commit(String(input.value).trim() ? Number(input.value) : NaN);
    });
    const resetButton = control('reset-' + id, 'Reset', () => {
      committedByEnter = false;
      numberControls[id].reset();
    }, 'pt-value-reset', 'Reset ' + label.toLowerCase());
    const field = append(make('label', null, { class: 'pt-number-field' }), [make('span', label, { class: 'pt-field-label' }), append(make('span', null, { class: 'pt-number-value' }), [input, make('span', unit, { class: 'pt-unit' })])]);
    const slider = make('sp-slider', null, { id: 'slider-' + id, class: 'pt-slider', 'show-value': 'false', 'aria-label': label + ' · ' + unit });
    focus.bind(slider);
    hints.bind(slider, () => ({ title: label + ' · ' + unit + ' · Double-click to reset' }));
    parent.appendChild(append(make('div', null, { class: 'pt-slider-setting' }), [append(make('div', null, { class: 'pt-value-row' }), [field, resetButton]), slider]));
    numberControls[id] = bindSlider(input, slider, { min, max, step, railMax, reset, preview, commit, onInvalid: markInvalid, validate: validateLocal });
    listen(input, 'keydown', event => {
      if (!event || event.repeat || event.isComposing || event.keyCode === 229) return;
      const nav = navigationKey(event);
      if (nav === 'Enter') {
        const val = String(input.value).trim() ? Number(input.value) : NaN;
        if (validateLocal(val) && lastCommitOk) committedByEnter = true;
      } else if (nav === 'Escape' && revertDraft()) {
        event.preventDefault();
        if (event.stopPropagation) event.stopPropagation();
      }
    });
    return input;
  }

  // --- Actions Tab ---
  let actionPresetControl = null;
  function syncActionPreset() {
    if (!actionPresetControl || !elements.expandPx || !elements.contractPx || !elements.smartAreaBlurPercent || !elements.compression || !srgbCheck) return;
    actionPresetControl.sync(matchActionPreset({
      expandPx: Number(elements.expandPx.value),
      contractPx: Number(elements.contractPx.value),
      smartAreaBlurPercent: Number(elements.smartAreaBlurPercent.value),
      conflictMode,
      srgb: !!srgbCheck.checked,
      compression: Number(elements.compression.value)
    }));
  }
  const workflowCard = settingsCard(settingsPanels.export, 'Workflow preset', 'arrange');
  actionPresetControl = dropdownControl('actionPreset', 'Profile', [
    ...ACTION_PRESETS.map(p => [p.id, p.label]),
    ['custom', 'Custom', true]
  ], 'custom', presetId => {
    const found = ACTION_PRESETS.find(p => p.id === presetId);
    if (found) saveActionGroup(found.patch);
  }, 'pt-dropdown', workflowCard);
  workflowCard.appendChild(make('p', 'Applies Expand, Contract, Smart Area and PNG defaults together.', { class: 'pt-hint' }));

  const selectionPresetDropdowns = {};
  function syncSelectionPreset(inputId, val) {
    if (selectionPresetDropdowns[inputId]) selectionPresetDropdowns[inputId].sync(SELECTION_PRESETS.includes(val) ? String(val) : 'custom');
  }
  function createSelectionPresetControl(dropdownId, inputId, scope, card, initialVal) {
    const ctrl = dropdownControl(dropdownId, 'Quick step', [
      ...SELECTION_PRESETS.map(n => [String(n), n === 8 ? '8 px (Default)' : n + ' px']),
      ['custom', 'Custom', true]
    ], SELECTION_PRESETS.includes(Number(initialVal)) ? String(initialVal) : 'custom', val => {
      const n = Number(val);
      if (!Number.isInteger(n) || n < 1 || n > 500) return;
      elements[inputId].value = String(n); removeAttr(elements[inputId], 'aria-invalid');
      numberControls[inputId].sync(n, n <= 64); handlers.draft(); if (persistSetting(scope) !== false) recordCommittedNumber(inputId, n); syncActionPreset(); if (readyForBaseline) syncBaselineState();
    }, 'pt-dropdown-compact', card);
    selectionPresetDropdowns[inputId] = ctrl;
    return ctrl;
  }

  const cluster = label => settingsPanels.export.appendChild(make('div', label, { class: 'pt-option-cluster', role: 'heading', 'aria-level': '2' }));
  cluster('Selection');
  const expandCard = settingsCard(settingsPanels.export, 'Expand Selection', 'expand');
  createSelectionPresetControl('expandPreset', 'expandPx', 'expand', expandCard, draft.expandPx ?? 8);
  const expandPx = numberSetting('expandPx', 'Grow by', draft.expandPx ?? 8, 1, 500, 1, 'px', () => activeDefaults.actions.expandPx ?? 8, 'expand', expandCard, val => { if (Number.isInteger(val)) syncSelectionPreset('expandPx', val); syncActionPreset(); handlers.draft(); }, null, 64, 'Expand Selection must be a whole number from 1 to 500 px', val => { syncSelectionPreset('expandPx', val); syncActionPreset(); });
  syncSelectionPreset('expandPx', Number(draft.expandPx ?? 8));
  expandCard.appendChild(make('p', 'Grow the current selection · 1–500 px.', { class: 'pt-hint' }));

  const contractCard = settingsCard(settingsPanels.export, 'Contract Selection', 'shrink');
  createSelectionPresetControl('contractPreset', 'contractPx', 'contract', contractCard, draft.contractPx ?? 8);
  const contractPx = numberSetting('contractPx', 'Shrink by', draft.contractPx ?? 8, 1, 500, 1, 'px', () => activeDefaults.actions.contractPx ?? 8, 'contract', contractCard, val => { if (Number.isInteger(val)) syncSelectionPreset('contractPx', val); syncActionPreset(); handlers.draft(); }, null, 64, 'Contract Selection must be a whole number from 1 to 500 px', val => { syncSelectionPreset('contractPx', val); syncActionPreset(); });
  syncSelectionPreset('contractPx', Number(draft.contractPx ?? 8));
  contractCard.appendChild(make('p', 'Shrink the current selection · enable Contract in Buttons or bind a shortcut.', { class: 'pt-hint' }));

  cluster('Masking and extraction');
  const maskCard = settingsCard(settingsPanels.export, 'Change-Only Edit Mask', 'mask');
  maskCard.appendChild(make('p', 'Select two aligned frames. Place the AI edit above the original.', { class: 'pt-hint' }));
  const maskLabels = { maskThreshold: 'Threshold', maskExpandPx: 'Expand mask', maskFeatherPx: 'Feather inside' };
  for (const [field, min, max, step, unit, rail] of [
    ['maskThreshold', 1, 255, 1, 'level', 64], ['maskExpandPx', 0, 500, 1, 'px', 32], ['maskFeatherPx', 0, 250, 0.1, 'px', 12]
  ]) {
    numberSetting(field, maskLabels[field], draft[field] ?? FACTORY_ACTIONS[field], min, max, step, unit,
      () => activeDefaults.actions[field] ?? FACTORY_ACTIONS[field], 'mask', maskCard, null, null, rail,
      field === 'maskFeatherPx' ? 'Mask feather must be 0 or 0.1–250 px' : null);
  }
  maskCard.appendChild(make('p', 'Raise threshold to ignore noise. Expand includes nearby pixels. Feather softens the inside edge only.', { class: 'pt-hint' }));

  setAttr(maskCard, 'data-mask', 'true');
  resetFields(maskCard, 'mask', 'mask settings', MASK_FIELDS);
  const folderLine = make('div', null, { class: 'pt-folder-line' });
  const folderLabel = make('p', '', { class: 'pt-hint', id: 'folderMaskLabel' });
  function syncFolder() {
    const name = handlers.folderMasks && handlers.folderMasks.folderName();
    folderLabel.textContent = name ? 'Folder · ' + middleTruncate(name, 28) : 'Folder Mask asks for a folder on first use.';
    elements.forgetFolder.hidden = !name;
  }
  append(folderLine, [folderLabel, control('forgetFolder', 'Change folder', () => {
    if (handlers.folderMasks) handlers.folderMasks.forget();
    syncFolder();
    setSettingsStatus('Choose a new folder next time you run Folder Mask.');
  }, 'pt-value-reset', 'Choose another folder on the next batch')]);
  maskCard.appendChild(folderLine);
  maskCard.appendChild(make('p', 'Pair shot_before and shot_after, or matching names in Before and After. Verified PSDs go to Change Masks.', { class: 'pt-hint' }));
  syncFolder();
  const smartCard = settingsCard(settingsPanels.export, 'Smart Area', 'selection');
  const smartAreaBlurPercent = numberSetting('smartAreaBlurPercent', 'Edge blur', draft.smartAreaBlurPercent ?? 5, 0, 100, 0.1, '%', () => activeDefaults.actions.smartAreaBlurPercent ?? 5, 'smart', smartCard, () => { syncActionPreset(); handlers.draft(); }, null, 100, 'Smart Area edge blur must be from 0 to 100%', () => syncActionPreset());
  smartCard.appendChild(make('p', 'Of the shorter side · baked into an editable mask.', { class: 'pt-hint' }));

  cluster('Output');
  const pngCard = settingsCard(settingsPanels.export, 'PNG export', 'file');
  radioGroup('pngConflict', 'conflict', 'Existing PNG', [['replace', 'Replace'], ['number', 'Numbered'], ['stop', 'Stop']], conflictMode, mode => {
    conflictMode = mode; radioGroups.pngConflict.sync(mode); persistSetting('png'); syncActionPreset(); if (readyForBaseline) syncBaselineState();
  }, pngCard);
  const srgbCheck = checkbox('srgb', 'Convert copy to sRGB', draft.srgb, () => { persistSetting('png'); syncActionPreset(); if (readyForBaseline) syncBaselineState(); });
  pngCard.appendChild(srgbCheck);
  const compression = numberSetting('compression', 'Compression', draft.compression, 0, 9, 1, 'level', () => activeDefaults.actions.compression ?? 6, 'png', pngCard, () => { syncActionPreset(); handlers.draft(); }, null, 9, 'Compression must be a whole number from 0 to 9', () => syncActionPreset());
  pngCard.appendChild(make('p', 'Always lossless · 0 fastest / 9 smallest.', { class: 'pt-hint' }));
  const proofCard = settingsCard(settingsPanels.export, 'Review PNG', 'export');
  const proofBar = make('div', null, { class: 'pt-choice-group pt-review-sizes', role: 'group', 'aria-label': 'Review long edge in pixels' });
  proofCard.appendChild(proofBar);
  const reviewControls = [];
  function sizeChoices(group, prefix, pick) {
    for (const edge of REVIEW_PRESETS) {
      const id = prefix + edge;
      reviewControls.push(id);
      const node = control(id, String(edge), () => { pick(edge); motion.fade(node, 0.32); },
        'pt-choice', (prefix === 'batch-' ? 'Include ' : 'Review at ') + edge + ' px');
      group.appendChild(node);
    }
  }
  function syncSizes() {
    for (const edge of REVIEW_PRESETS) {
      setAttr(elements['proof-' + edge], 'aria-pressed', String(Number(proofEdgePx.value) === edge));
      setAttr(elements['batch-' + edge], 'aria-pressed', String(reviewEdges.includes(edge)));
    }
  }
  sizeChoices(proofBar, 'proof-', edge => saveActionGroup({ proofEdgePx: edge }));
  const proofEdgePx = numberSetting('proofEdgePx', 'Max long edge', draft.proofEdgePx ?? DEFAULT_EDGE, 64, 8192, 1, 'px',
    () => activeDefaults.actions.proofEdgePx ?? DEFAULT_EDGE, 'proof', proofCard, () => { syncSizes(); handlers.draft(); }, null, 3840, null, syncSizes);
  proofCard.appendChild(make('p', 'Numbered sRGB copy · no upscaling · clipboard stays intact. Try “proof 1200” in Quick launch.', { class: 'pt-hint' }));
  const batchCard = settingsCard(settingsPanels.export, 'Batch Review PNG', 'copy');
  const batchBar = make('div', null, { class: 'pt-choice-group pt-review-sizes', role: 'group', 'aria-label': 'Batch sizes in pixels' });
  batchCard.appendChild(make('p', 'Choose one or more long edges in pixels.', { class: 'pt-hint' }));
  sizeChoices(batchBar, 'batch-', edge => {
    const next = REVIEW_PRESETS.filter(n => n === edge ? !reviewEdges.includes(n) : reviewEdges.includes(n));
    if (!next.length) { setSettingsStatus('Keep at least one batch size selected.', 'error'); return; }
    saveActionGroup({ reviewEdges: next });
  });
  batchCard.appendChild(batchBar);
  batchCard.appendChild(make('p', 'Batch Review uses this document. Review All Open Docs processes open local PSD and PSB projects. Enable either in Buttons.', { class: 'pt-hint' }));
  syncSizes();
  syncActionPreset();
  resetFields(pngCard, 'png', 'PNG options', ['compression', 'srgb', 'overwrite', 'conflictMode']);
  resetFields(batchCard, 'review', 'batch review sizes', ['reviewEdges']);
  settingsPanels.export.appendChild(control('resetActions', 'Reset actions', () => resetActionsToDefaults(), 'pt-text', 'Reset action parameters to defaults'));

  // --- Buttons Tab ---
  const filterRow = make('div', null, { class: 'pt-filter-row' });
  const buttonFilter = make('input', null, { id: 'buttonFilter', type: 'text', placeholder: 'Filter buttons…', 'aria-label': 'Filter buttons by name' });
  hints.bind(buttonFilter, () => ({ title: 'Filter buttons by name · Escape clears' }));
  disableNodes.push(buttonFilter);
  const showAllBtn = control('showAllTools', 'Show all', () => {
    tools.forEach(tool => { visibility[tool.id] = true; syncCheckbox(elements['visible-' + tool.id], true); });
    updateVisibility(); saveVisibilityFeedback();
  }, 'pt-value-reset', 'Show all tools');
  const resetVisBtn = control('resetVisibility', 'Defaults', () => {
    visibility = {};
    tools.forEach(tool => syncCheckbox(elements['visible-' + tool.id], tool.defaultVisible !== false));
    updateVisibility(); saveVisibilityFeedback();
  }, 'pt-value-reset', 'Restore default tool visibility');
  append(filterRow, [buttonFilter, showAllBtn, resetVisBtn]);
  settingsPanels.tools.appendChild(filterRow);
  const buttonCount = make('p', '', { id: 'buttonCount', class: 'pt-hint', role: 'status' });
  settingsPanels.tools.appendChild(buttonCount);
  const toolCards = [];
  for (const group of groups.values()) {
    const card = settingsCard(settingsPanels.tools, group.tools[0].group || 'Tools', group.tools[0].compact ? 'smart' : 'labels');
    resetButton(card, 'section-tools-' + toolCards.length, (group.tools[0].group || 'tools') + ' visibility', () => {
      for (const tool of group.tools) {
        delete visibility[tool.id];
        syncCheckbox(elements['visible-' + tool.id], tool.defaultVisible !== false);
      }
      updateVisibility(); saveVisibilityFeedback();
    });
    const list = make('div', null, { class: 'pt-tool-options' }); card.appendChild(list);
    const items = [];
    group.tools.forEach(tool => {
      const row = checkbox('visible-' + tool.id, tool.label, isVisible(tool), () => {
        visibility[tool.id] = elements['visible-' + tool.id].checked; updateVisibility(); saveVisibilityFeedback();
      }, tool.title, tool.icon);
      row.appendChild(make('span', '', { id: 'slot-' + tool.id, class: 'pt-key', 'aria-hidden': 'true' }));
      list.appendChild(row);
      const entry = { row, text: indexTool(tool).short };
      items.push(entry);
    });
    toolCards.push({ card, items });
  }
  const buttonFilterEmpty = make('p', 'No buttons match this filter.', { id: 'buttonFilterEmpty', class: 'pt-hint', role: 'status', 'aria-live': 'polite' });
  buttonFilterEmpty.hidden = true;
  settingsPanels.tools.appendChild(buttonFilterEmpty);
  function applyButtonFilter() {
    const tokens = String(buttonFilter.value || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    let totalShown = 0;
    for (const group of toolCards) {
      let shown = 0;
      for (const item of group.items) {
        const match = tokens.every(token => matches(item.text, token));
        if (item.row.hidden !== !match) item.row.hidden = !match;
        if (match) shown++;
      }
      const hideCard = shown === 0;
      if (group.card.hidden !== hideCard) group.card.hidden = hideCard;
      totalShown += shown;
    }
    if (buttonFilterEmpty.hidden !== (totalShown > 0)) buttonFilterEmpty.hidden = totalShown > 0;
  }
  listen(buttonFilter, 'input', applyButtonFilter);
  listen(buttonFilter, 'keydown', event => {
    if (navigationKey(event) === 'Escape' && buttonFilter.value) {
      event.preventDefault(); if (event.stopPropagation) event.stopPropagation();
      buttonFilter.value = ''; applyButtonFilter();
    }
  });
  settingsPanels.tools.appendChild(control('arrangeTools', 'Arrange buttons', () => { setOptions(false); arranger.setActive(true); }, 'pt-text', 'Arrange buttons'));

  // --- View Tab ---
  const snapCard = settingsCard(settingsPanels.view, 'Snapshots', 'copy');
  const viewCard = settingsCard(settingsPanels.view, 'Appearance', 'settings');
  resetButton(viewCard, 'resetAppearance', 'appearance', () => resetAppearanceToDefaults());
  let presetControl = null;
  function syncPresetDropdown() { if (presetControl) presetControl.sync(matchAppearancePreset(appearance)); }
  presetControl = dropdownControl('appearancePreset', 'Preset', [
    ...APPEARANCE_PRESETS.map(p => [p.id, p.label]),
    ['custom', 'Custom', true]
  ], matchAppearancePreset(appearance), presetId => {
    const found = APPEARANCE_PRESETS.find(p => p.id === presetId);
    if (!found) return;
    const patch = { ...found.patch };
    if (patch.buttonSize === undefined) patch.buttonSize = undefined;
    applyAppearance(patch);
  }, 'pt-dropdown', viewCard);

  function syncCheckbox(node, checked) {
    if (!node) return;
    const next = !!checked;
    if (Boolean(node.checked) === next && (next ? node.getAttribute('checked') === '' : node.getAttribute('checked') === null)) return;
    node.checked = next;
    if (next) setAttr(node, 'checked', ''); else removeAttr(node, 'checked');
  }
  function saveVisibilityFeedback() {
    const saved = savedScope('visibility', handlers.visibility({ ...visibility }));
    setSettingsStatus(saved === true ? 'Saved' : saved === false ? 'Not saved · see error details' : 'Visibility updated', saved === true ? 'saved' : saved === false ? 'error' : 'idle');
  }

  radioGroup('group-size', 'size', 'Density', [['compact', 'Compact'], ['roomy', 'Roomy']], appearance.size, val => applyAppearance({ size: val }), viewCard);
  const defaultHeight = () => {
    if (activeDefaults.custom && activeDefaults.appearance.buttonSize !== undefined && activeDefaults.appearance.size === appearance.size) return activeDefaults.appearance.buttonSize;
    return appearance.size === 'roomy' ? 48 : 40;
  };
  function setHeight(value, save) {
    if (!Number.isInteger(value) || value < 36 || value > 4096) {
      setAttr(elements.buttonSize, 'aria-invalid', 'true'); setSettingsStatus('Height must be a whole number from 36 to 4096 px', 'error'); return false;
    }
    if (!save && !sizeBeforeEdit) sizeBeforeEdit = { buttonSize: appearance.buttonSize, state: appearanceState };
    removeAttr(elements.buttonSize, 'aria-invalid');
    const baseline = appearance.size === 'roomy' ? 48 : 40;
    const saved = applyAppearance({ buttonSize: value === baseline ? undefined : value }, false, save);
    if (save) setSettingsStatus(saved === true ? 'Saved' : saved === false ? 'Not saved · see error details' : 'Size preview updated', saved === true ? 'saved' : saved === false ? 'error' : 'idle');
    return saved;
  }
  numberSetting('buttonSize', 'Main button height', appearance.buttonSize ?? defaultHeight(), 36, 4096, 1, 'px', () => defaultHeight(), 'appearance', viewCard, value => setHeight(value, false), value => setHeight(value, true), 96, 'Height must be a whole number from 36 to 4096 px');
  sizeControls.push('buttonSize');

  radioGroup('group-corners', 'corners', 'Corners', [['square', 'Square'], ['soft', 'Rounded']], appearance.corners, val => applyAppearance({ corners: val }), viewCard);
  radioGroup('group-theme', 'theme', 'Theme', [['host', 'Auto'], ['dark', 'Dark'], ['light', 'Light']], appearance.theme, val => applyAppearance({ theme: val }), viewCard);
  viewCard.appendChild(switchControl('appearance-labels', 'Button labels', appearance.labels, () => applyAppearance({ labels: elements['appearance-labels'].checked }), 'Toggle visible text captions on toolbar buttons'));

  viewCard.appendChild(switchControl('reduceMotion', 'Reduce motion', !!appearance.reduceMotion,
    () => applyAppearance({ reduceMotion: elements.reduceMotion.checked }), 'Disable interface fades'));

  // Compact Accent Color Control (Swatch + Multi-format Input + Reset + <sp-popover> Picker)
  const colorWrap = make('div', null, { class: 'pt-color-wrap' });
  colorWrap.appendChild(make('div', 'Highlight tone', { class: 'pt-setting-name' }));
  const colorRow = make('div', null, { class: 'pt-color-row' });
  const accentSwatch = control('accentSwatch', null, () => {
    const open = elements.accentPopover.hidden;
    elements.accentPopover.hidden = !open;
    elements.accentPopover.open = open;
    if (open) {
      setAttr(elements.accentPopover, 'open', '');
      if (typeof elements.accentPopover.scrollIntoView === 'function') elements.accentPopover.scrollIntoView({ block: 'nearest' });
      const activeChip = swatchChips.find(c => (c.hex || undefined) === (appearance.accentColor || undefined)) || swatchChips[0];
      if (activeChip && activeChip.chip.focus) activeChip.chip.focus();
    } else removeAttr(elements.accentPopover, 'open');
    setAttr(accentSwatch, 'aria-expanded', String(open));
  }, 'pt-color-swatch', 'Pick accent color', 'Open accent color swatches (Monochrome by default)');
  setAttr(accentSwatch, 'aria-expanded', 'false'); setAttr(accentSwatch, 'aria-controls', 'accentPopover');
  const accentInput = make('input', null, { id: 'accentColor', type: 'text', class: 'pt-color-input', placeholder: 'Monochrome', 'aria-label': 'Accent color (#RRGGBB, RGB, HSL, or Monochrome)' });
  hints.bind(accentInput, () => ({ title: 'Accent color (#RRGGBB, RGB, HSL, or Monochrome)' }));
  disableNodes.push(accentInput);
  const resetAccent = control('reset-accentColor', 'Reset', () => {
    closeAccentPopover(false);
    removeAttr(accentInput, 'aria-invalid');
    applyAppearance({ accentColor: activeDefaults.custom ? activeDefaults.appearance.accentColor : undefined });
    syncAccentUI(true);
  }, 'pt-value-reset', 'Reset accent color to default');
  append(colorRow, [accentSwatch, accentInput, resetAccent]);
  colorWrap.appendChild(colorRow);

  const accentPopover = make('sp-popover', null, { id: 'accentPopover', class: 'pt-color-pop' });
  accentPopover.hidden = true;
  accentPopover.appendChild(make('div', 'Neutral highlights', { class: 'pt-popover-title' }));
  const accentContrast = make('div', 'Monochrome · adaptive contrast', { id: 'accentContrast', class: 'pt-contrast-hint' });
  accentPopover.appendChild(accentContrast);
  const swatchGrid = make('div', null, { class: 'pt-swatch-grid' });
  const swatchChips = [];
  ACCENT_SWATCHES.forEach(([hex, label], idx) => {
    const chip = control('swatch-' + idx, null, () => {
      if (accentInput) removeAttr(accentInput, 'aria-invalid');
      applyAppearance({ accentColor: hex });
      syncAccentUI(true);
      closeAccentPopover(true);
    }, 'pt-swatch-chip', label);
    if (hex) chip.style.backgroundColor = hex;
    else chip.style.backgroundColor = 'var(--raised)';
    listen(chip, 'keydown', event => {
      let nextIdx = -1;
      if (navigationKey(event) === 'ArrowRight' || navigationKey(event) === 'ArrowDown') nextIdx = (idx + 1) % swatchChips.length;
      else if (navigationKey(event) === 'ArrowLeft' || navigationKey(event) === 'ArrowUp') nextIdx = (idx - 1 + swatchChips.length) % swatchChips.length;
      else if (navigationKey(event) === 'Home') nextIdx = 0;
      else if (navigationKey(event) === 'End') nextIdx = swatchChips.length - 1;
      if (nextIdx >= 0) {
        event.preventDefault();
        const target = swatchChips[nextIdx].chip;
        if (target.focus) target.focus();
      }
    });
    swatchChips.push({ chip, hex });
    swatchGrid.appendChild(chip);
  });
  accentPopover.appendChild(swatchGrid);
  const formatRow = make('div', null, { class: 'pt-choice-group pt-format-row', role: 'group', 'aria-label': 'Color format' });
  const formatButtons = {};
  for (const [fmt, label] of [['hex', 'HEX'], ['rgb', 'RGB'], ['hsl', 'HSL']]) {
    const btn = control('accentFormat-' + fmt, label, () => {
      accentFormat = fmt;
      for (const [k, b] of Object.entries(formatButtons)) setAttr(b, 'aria-pressed', String(k === fmt));
      syncAccentUI(true);
    }, 'pt-choice', 'Display accent color as ' + label);
    setAttr(btn, 'aria-pressed', String(fmt === accentFormat));
    formatButtons[fmt] = btn;
    formatRow.appendChild(btn);
  }
  accentPopover.appendChild(formatRow);
  colorWrap.appendChild(accentPopover);
  viewCard.appendChild(colorWrap);
  viewCard.appendChild(make('p', 'All highlights use neutral gray. Imported colors convert to gray automatically.', { class: 'pt-hint' }));
  listen(settingsRoot, 'mousedown', event => {
    if (!elements.accentPopover.hidden && !containsNode(elements.accentPopover, event.target) && !containsNode(accentSwatch, event.target)) closeAccentPopover(false);
  });
  listen(settingsRoot, 'focusin', event => {
    if (!elements.accentPopover.hidden && !containsNode(elements.accentPopover, event.target) && !containsNode(accentSwatch, event.target)) closeAccentPopover(false);
  });

  let toneBeforeEdit = null;
  function revertAccentDraft() {
    if (!accentInput) return false;
    const isInvalid = accentInput.getAttribute('aria-invalid') === 'true';
    const raw = String(accentInput.value || '').trim();
    const parsed = normalizeHexColor(raw);
    const dirty = isInvalid || (parsed !== appearance.accentColor && (raw !== '' || appearance.accentColor !== undefined));
    if (!dirty && !toneBeforeEdit) return false;
    if (toneBeforeEdit) {
      const prior = toneBeforeEdit; toneBeforeEdit = null;
      applyAppearance({ accentColor: prior.color }, false, false);
      appearanceState = prior.state;
    }
    removeAttr(accentInput, 'aria-invalid');
    syncAccentUI(true);
    if (readyForBaseline) syncBaselineState();
    setSettingsStatus('Color edit reverted', 'idle');
    return true;
  }
  listen(accentInput, 'input', () => {
    if (!toneBeforeEdit) toneBeforeEdit = { color: appearance.accentColor, state: appearanceState };
    const raw = String(accentInput.value || '').trim();
    const parsed = normalizeHexColor(raw);
    if (parsed === null) {
      setAttr(accentInput, 'aria-invalid', 'true');
      setSettingsStatus('Accent must be #RGB, #RRGGBB, RGB, HSL or Monochrome', 'error');
      if (readyForBaseline) syncBaselineState();
      return;
    }
    removeAttr(accentInput, 'aria-invalid');
    applyAppearance({ accentColor: parsed }, false, false);
    setSettingsStatus('Editing…', 'editing');
  });
  function commitAccentInput() {
    const raw = String(accentInput.value || '').trim();
    const parsed = normalizeHexColor(raw);
    if (parsed === null) { setAttr(accentInput, 'aria-invalid', 'true'); setSettingsStatus('Not saved · invalid accent color', 'error'); return; }
    removeAttr(accentInput, 'aria-invalid');
    if (parsed === appearance.accentColor && appearanceState === 'saved' && !toneBeforeEdit) return;
    applyAppearance({ accentColor: parsed }, false, true);
    syncAccentUI(true);
  }
  listen(accentInput, 'change', commitAccentInput);
  listen(accentInput, 'keydown', event => {
    if (navigationKey(event) === 'Enter' && !event.repeat && !event.isComposing) commitAccentInput();
    else if (navigationKey(event) === 'Escape' && revertAccentDraft()) { event.preventDefault(); if (event.stopPropagation) event.stopPropagation(); }
  });

  // Snapshots & Defaults Card
  const defaultCard = settingsCard(settingsPanels.view, 'Local defaults', 'settings');
  async function importSnapshot() {
    const token = ++importRevision;
    const before = JSON.stringify([buildCurrentValues(), appearance, visibility, arranger.order(), importVisibilityMode, importText.value, elements.accentColor.value, elements.buttonSize.value]);
    try {
      const text = await handlers.importFile();
      if (token !== importRevision || text == null) return;
      if (before !== JSON.stringify([buildCurrentValues(), appearance, visibility, arranger.order(), importVisibilityMode, importText.value, elements.accentColor.value, elements.buttonSize.value])) {
        setSettingsStatus('Settings changed. Choose the file again to import.', 'error'); return;
      }
      applyImported(parseImport(text), false);
    } catch (error) {
      if (token === importRevision) setSettingsStatus('Import failed · ' + String(error.message || error), 'error');
    }
  }
  const appearanceActions = make('div', null, { class: 'pt-report-actions pt-snapshot-actions' });
  append(appearanceActions, [
    control('copyAllSettings', 'Copy snapshot', () => handlers.copyAllSettings && handlers.copyAllSettings(), 'pt-text', 'Copy all settings JSON'),
    control('importSnapshot', 'Import JSON', importSnapshot, 'pt-text', 'Apply a JSON file to current settings'),
    control('restoreSnapshot', 'Import copy', () => {
      try { if (lastCopied) applyImported(parseImport(lastCopied), false); }
      catch (error) { setSettingsStatus('Import failed · ' + String(error.message || error), 'error'); }
    }, 'pt-text', 'Apply the last settings snapshot copied in this session'),
    control('toggleImport', 'Paste / Import', () => {
      importPanel.hidden = !importPanel.hidden;
      setAttr(elements.toggleImport, 'aria-expanded', String(!importPanel.hidden));
      if (!importPanel.hidden) { updateImportPreview(); if (importText.focus) importText.focus(); }
    }, 'pt-text', 'Paste or import a settings JSON snapshot')
  ]);
  elements.restoreSnapshot.hidden = true;
  elements.importSnapshot.hidden = !handlers.importFile;
  setAttr(elements.toggleImport, 'aria-expanded', 'false');
  setAttr(elements.toggleImport, 'aria-controls', 'importPanel');
  snapCard.appendChild(appearanceActions);

  const importPanel = make('div', null, { id: 'importPanel', class: 'pt-import-panel' }); importPanel.hidden = true;
  importPanel.appendChild(make('p', 'Paste a settings or appearance JSON snapshot with Ctrl+V:', { class: 'pt-hint' }));
  const importText = make('textarea', null, { id: 'importSettingsText', placeholder: '{"schema":1,"appearance":{...}}', 'aria-label': 'Paste settings JSON snapshot', class: 'pt-appearance-text' });
  disableNodes.push(importText);
  const importPreview = make('div', '', { id: 'importPreview', class: 'pt-import-preview', role: 'status', 'aria-live': 'polite' });
  importPreview.hidden = true;
  importPanel.appendChild(importText);
  radioGroup('importVisibilityMode', 'import-vis', 'Buttons on import', [['merge', 'Merge'], ['replace', 'Replace']], 'merge', mode => {
    importVisibilityMode = mode; radioGroups.importVisibilityMode.sync(mode); updateImportPreview();
  }, importPanel);
  const importActions = make('div', null, { class: 'pt-report-actions' });
  function parseImport(raw) { return parseSettingsImport(raw, 'Photoshop Tool', appearance); }
  function updateImportPreview() {
    const raw = String(importText.value || '').trim();
    if (!raw) {
      removeAttr(importText, 'aria-invalid');
      importPreview.hidden = true;
      importPreview.textContent = '';
      removeAttr(importPreview, 'data-state');
      return;
    }
    try {
      const parsed = parseImport(raw);
      removeAttr(importText, 'aria-invalid');
      const diff = summarizeSettingsImport(parsed, {
        appearance,
        actions: buildCurrentValuesNumeric(),
        visibility,
        order: arranger ? arranger.order() : orderDraft,
        visibilityMode: importVisibilityMode,
        tools
      });
      importPreview.textContent = 'Preview: ' + diff.summary;
      setAttr(importPreview, 'data-state', 'valid');
      importPreview.hidden = false;
    } catch (error) {
      setAttr(importText, 'aria-invalid', 'true');
      importPreview.textContent = 'Invalid snapshot: ' + String(error && error.message || error);
      setAttr(importPreview, 'data-state', 'error');
      importPreview.hidden = false;
    }
  }
  function closeImportPanel(restoreFocus = false) {
    if (importPanel.hidden) return false;
    importPanel.hidden = true;
    setAttr(elements.toggleImport, 'aria-expanded', 'false');
    if (restoreFocus && elements.toggleImport.focus) elements.toggleImport.focus();
    return true;
  }
  function runImport(promote) {
    try {
      const parsed = parseImport(importText.value);
      removeAttr(importText, 'aria-invalid');
      const ok = applyImported(parsed, promote);
      if (ok !== false) {
        importPreview.hidden = true;
        closeImportPanel(false);
      }
    } catch (error) {
      setAttr(importText, 'aria-invalid', 'true');
      importPreview.textContent = 'Invalid snapshot: ' + String(error && error.message || error);
      setAttr(importPreview, 'data-state', 'error');
      importPreview.hidden = false;
      setSettingsStatus('Import invalid: ' + String(error && error.message || error), 'error');
    }
  }
  listen(importText, 'input', updateImportPreview);
  listen(importPanel, 'keydown', event => {
    if (navigationKey(event) === 'Escape' && closeImportPanel(true)) {
      event.preventDefault(); if (event.stopPropagation) event.stopPropagation();
    }
  });
  append(importActions, [
    control('applyImport', 'Apply live', () => runImport(false), 'pt-text', 'Validate and apply pasted settings live'),
    control('promoteImportDefault', 'Save as local default', () => runImport(true), 'pt-text', 'Apply pasted settings and promote them to local defaults')
  ]);
  append(importPanel, [importPreview, importActions]);
  snapCard.appendChild(importPanel);

  const defaultActions = make('div', null, { class: 'pt-report-actions' });
  append(defaultActions, [
    control('saveAsDefault', 'Save as default', () => promoteCurrentAsDefaults(), 'pt-text', 'Promote current settings to local defaults'),
    control('copyAppearance', 'Copy appearance', () => handlers.copyAppearance && handlers.copyAppearance(), 'pt-text', 'Copy appearance JSON'),
    control('resetFactoryDefaults', 'Factory defaults', () => restoreFactoryDefaults(), 'pt-text', 'Clear custom local defaults and restore factory values'),
    control('copyDefaultConfig', 'Export defaults', () => handlers.copyDefaultConfig && handlers.copyDefaultConfig(), 'pt-text', 'Copy local/factory default configuration JSON')
  ]);
  const defaultsBaseline = make('div', 'Baseline: Factory defaults · All at baseline', { id: 'defaultsBaseline', class: 'pt-baseline-status', role: 'status', 'aria-live': 'polite', 'data-custom': 'false' });
  defaultCard.appendChild(defaultActions);
  defaultCard.appendChild(defaultsBaseline);
  defaultCard.appendChild(make('p', 'Reset uses your local defaults. Factory defaults clears them.', { class: 'pt-hint' }));
  const appearanceText = make('textarea', null, { id: 'appearanceText', readonly: '', 'aria-label': 'Appearance JSON · select and copy', class: 'pt-appearance-text' }); appearanceText.hidden = true; snapCard.appendChild(appearanceText);

  // --- Help Tab ---
  settingsPanels.help.appendChild(make('p', 'Photoshop Tool ' + version + ' · Made by Nasaat', { class: 'pt-hint' }));
  const keysCard = settingsCard(settingsPanels.help, 'Panel shortcuts', 'labels');
  for (const [command, key] of [['Quick launch', 'Ctrl + K   /'], ['Repeat last', 'Alt + Enter'], ['Pin in Quick Launch', 'Alt + P'], ['Show favorites', 'Alt + F'], ['Settings', 'Ctrl + ,'], ['Visible tools', 'Alt + 1–9']]) {
    const row = make('div', null, { class: 'pt-key-row' });
    append(row, [make('span', command), make('span', key, { class: 'pt-key' })]); keysCard.appendChild(row);
  }
  keysCard.appendChild(make('p', 'EN / RU · panel focus only. Try “вписать”, “сжать 6”, “превью 1600”. Use Cmd on Mac.', { class: 'pt-hint' }));
  keysCard.appendChild(make('p', 'Quick Launch remembers three commands with their settings. Pin a result for later. Enter repeats it without changing your current settings.', { class: 'pt-hint' }));
  const helpCard = settingsCard(settingsPanels.help, 'Diagnostics', 'report');
  helpCard.appendChild(make('p', 'Copy replaces the image clipboard. Save .txt keeps it.', { class: 'pt-hint' }));
  const reportActions = make('div', null, { class: 'pt-report-actions' });
  append(reportActions, [control('copyReportHelp', 'Copy report', handlers.copyReport, 'pt-text', 'Copy report'), control('report', 'Save .txt', handlers.report, 'pt-text', 'Save report')]);
  helpCard.appendChild(reportActions);
  const help = make('div', null, { id: 'help' }); help.hidden = true;
  const helpButton = control('helpToggle', 'Tool guide', () => { help.hidden = !help.hidden; helpButton.setAttribute('aria-expanded', String(!help.hidden)); }, 'pt-text', 'Help and diagnostics', 'Show tool instructions, limitations and Copy/Save report actions.'); helpButton.setAttribute('aria-expanded', 'false'); helpButton.setAttribute('aria-controls', 'help');
  append(settingsPanels.help, [helpButton, help]);
  [
    'Photoshop Tool ' + version + ' · Made by Nasaat',
    'Shortcuts (EN/RU/FR layout-independent): / or Ctrl+K opens Quick Command Palette, Ctrl+Shift+Enter or Alt+Enter repeats the last tool, and Ctrl+, opens Settings.',
    'Type diff 12 to set a change threshold. For frames use two visible, aligned layers in Normal mode at 100% over an opaque original. The upper layer must have no pixel mask.',
    'Folder Mask uses the largest per-channel difference. Expansion grows the boundary. Feather stays inside it. Each PSD is reopened and checked before it is named.',
    'Retouch adds a blank layer. Grain creates an adjustable overlay. Freq. Sep. splits the visible RGB composite into two editable layers.',
    'Use batch 2048 for the current project or review all 2048 for every eligible open project. Choose several sizes in Actions.',
    'Alt+click a result or use Alt+P to pin its current parameters. Alt+F filters favorites. Enter runs a saved command with its original settings.',
    'Type expand 24, contract 16, smart 10, or png 0 in Quick Launch and press Enter to save the value and run.',
    'Arrange buttons: use the arrow icon in the sticky toolbar. Drag within a section, pick a button and its new position, or use arrow keys. Done/Escape ends arranging; Reset order keeps other settings.',
    'Expand Selection and Contract Selection grow or shrink an existing pixel selection by 1–500 px (8 px by default). Use Actions quick steps or double-click any slider to reset it.',
    'Smart Area extracts the current pixel selection from one selected pixel layer or stamps the visible composite. Blur is baked once into a normal parent pixel mask (Feather = 0). PNG/clipboard contain unmasked contents.',
    'PNG export supports Replace, Numbered (Design (2).png), or Stop on conflict without modifying the source PSD. Copy copies the full visible composition.',
    'Snapshots: Copy settings, restore the last copy, import a JSON file or paste and preview it. Save as local default sets the baseline for Reset.',
    'Smart Object, Camera Raw, Black Mask / Invert, Curves, Hue / Sat, Solid Color and Fill Current Layer work in unsaved documents with single-step undo.',
    'Fit Layer centers a full layer inside the canvas. Stamp Visible creates a new composite layer and keeps the originals. Review PNG saves a numbered sRGB preview. Enable these tools in Buttons.',
    'Quick PSD saves images as layered PSDs beside originals with collision numbering, or saves existing PSD/PSB files in place.'
  ].forEach(text => help.appendChild(make('p', text, { class: 'pt-hint' })));

  const footer = append(make('div', null, { class: 'pt-footer' }), [make('span', 'Made by Nasaat'), make('span', 'v' + version, { class: 'pt-version' })]);
  append(root, [toolbar, scroll, footer]);
  let usableWidth = 0;
  function columns() {
    if (usableWidth <= 0) return;
    const min = appearance.labels ? 76 : 44;
    const count = Math.max(1, Math.min(4, Math.floor((usableWidth + 6) / (min + 6))));
    setAttr(root, 'data-columns', String(count));
    setAttr(root, 'data-layer-columns', usableWidth < 188 ? '2' : usableWidth < 248 ? '3' : '4');
  }
  const viewport = createViewport(doc, scroll, footer, { header: toolbar, layout(width, height, inner) {
    usableWidth = (inner || width - 16) - 3;
    compactHeading = width < 220;
    updateHeading(statusState);
    setAttr(root, 'data-narrow', String(width < 254));
    setAttr(root, 'data-short', String(height < 175));
    columns();
  } });
  const settingsViewport = createViewport(doc, settingsScroll, settingsFooter, { header: tabList });
  settingsWindow = createSettingsWindow(dialog, options, gear, settingsViewport, {
    opening() { hints.dismiss(); closeAccentPopover(false); if (palette) palette.close(false); arranger.setActive(false); focus.clear(); },
    opened() { syncFolder(); if (dialog.focus) dialog.focus(); },
    closed(reason) { importRevision++; motion.clear(); hints.dismiss(); closeAccentPopover(false); focus.clear(); if (reason === 'close' && focus.keyboard() && gear.focus) gear.focus(); },
    error(error) { setSettingsStatus('Could not open settings: ' + String(error && error.message || error), 'error'); if (handlers.error) handlers.error('settings window', error); }
  });
  arranger = createReorder(doc, tools, toolNodes, orderDraft, {
    apply(next) {
      ordered = next;
      for (const group of groups.values()) {
        const ids = next.filter(tool => (tool.group || 'Tools') === group.actions.getAttribute('aria-label'));
        if (ids.every((tool, i) => group.actions.children[i] === toolNodes[tool.id])) continue;
        for (const tool of ids) group.actions.appendChild(toolNodes[tool.id]);
      }
      syncShortcuts();
    },
    save(ids) { if (handlers.order) return savedScope('order', handlers.order(ids)); },
    state(active, picked) { root.setAttribute('data-arranging', String(active)); arrangeBar.hidden = !active; arrange.setAttribute('aria-pressed', String(active)); hints.enable(!active); const text = picked ? 'Choose a new position in this section, drag, or use arrow keys.' : 'Drag, or pick a button and its new position. Arrow keys move it.'; if (arrangeHint.textContent !== text) arrangeHint.textContent = text; }
  });
  function toolHintMeta(tool) {
    if (['layers.change-mask', 'batch.change-mask', 'png.review-batch', 'png.review-all'].includes(tool.id)) {
      try { return optionHint(launchEntry(tool)); } catch (_) { return 'Check Actions'; }
    }
    if (tool.id === 'png.proof') return String(elements.proofEdgePx.value) + ' px';
    if (tool.id === 'selection.expand') return String(elements.expandPx.value || 8) + ' px';
    if (tool.id === 'selection.contract') return String(elements.contractPx.value || 8) + ' px';
    if (tool.id === 'png.selection-smart') return String(elements.smartAreaBlurPercent.value ?? 5) + '%';
    if (tool.id === 'png.export-copy' || tool.id === 'png.export-only') return (conflictMode === 'number' ? 'Numbered' : conflictMode === 'stop' ? 'Stop' : 'Replace') + ' · L' + String(elements.compression.value ?? 6);
    return '';
  }
  bindingHints = mainHints;
  palette = createPalette(doc, root, tools, {
    launch, launchEntry, control, motion,
    run: runTool,
    orderedTools: () => ordered,
    hintFor: toolHintMeta,
    supportsParam: tool => Boolean(paletteParamScope(tool.id)),
    validateParam: validatePaletteParam,
    paramHint: (tool, param) => paletteParamScope(tool.id) === 'mask' ? 'Threshold ' + param.value + ' · Run' : tool.id === 'png.selection-smart' ? 'Set ' + param.value + '% · Run' : (tool.id === 'png.export-copy' || tool.id === 'png.export-only') ? 'Set L' + param.value + ' · Run' : 'Set ' + param.value + ' px · Run',
    isVisible: tool => isVisible(tool),
    isDisabled: () => uiDisabled || settingsWindow.isOpen() || arranger.active,
    managedLastTool: Boolean(handlers.managedLastTool),
    onOpen() { hints.dismiss(); motion.fade(palette.element); },
    onClose() { hints.dismiss(); motion.stop(palette.element); motion.stop(elements.palettePin); motion.stop(palette.list); }
  });
  if (lastToolDraft) palette.setLastTool(lastToolDraft);
  Object.assign(elements, { commandPalette: palette.element, paletteInput: palette.input, paletteList: palette.list, paletteEmpty: palette.empty, paletteError: palette.error });
  function escape(e) {
    if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || navigationKey(e) !== 'Escape') return;
    focus.key(e);
    if (closeAccentPopover(true) || (settingsWindow.isOpen() && revertAccentDraft()) || (palette && palette.close(true)) || hints.dismiss() || (settingsWindow.isOpen() && activeSettingsTab === 'view' && closeImportPanel(true)) || arranger.escape()) { e.preventDefault(); if (e.stopPropagation) e.stopPropagation(); return; }
    if (settingsWindow.isOpen()) { e.preventDefault(); if (e.stopPropagation) e.stopPropagation(); setOptions(false); }
  }
  listen(root, 'keydown', event => {
    escape(event);
    if (settingsWindow.isOpen() || arranger.active || uiDisabled || palette.isOpen()) return;
    const action = shortcut(event);
    if (!action || (typeof action === 'number' && !shortcuts[action - 1])) return;
    event.preventDefault();
    const last = palette.lastTool();
    if (action === 'settings') setOptions(true);
    else if (action === 'palette' || (action === 'repeat' && (!last || !toolNodes[last]))) palette.open(quickLaunch);
    else if (action === 'repeat') {
      const recent = launch.recent()[0];
      return runTool(last, null, recent && recent.id === last ? recent : null);
    } else return runTool(shortcuts[action - 1].id);
  });
  listen(dialog, 'keydown', escape);
  for (const group of groups.values()) group.density = group.tools.every(tool => tool.compact) ? 'compact' : 'standard';
  const disableControlIds = [...sectionButtons, 'forgetFolder', 'importSnapshot', 'restoreSnapshot', ...reviewControls, 'palettePin', 'paletteFavorites', ...tools.map(t => t.id), 'quickLaunch', 'labels', ...swatchChips.map((_, i) => 'swatch-' + i), 'external', 'report', 'copyReport', 'copyReportHelp', 'arrange', 'arrangeDone', 'arrangeReset', 'arrangeTools', 'settings', 'chooseTools', 'copyAppearance', 'copyAllSettings', 'toggleImport', 'applyImport', 'promoteImportDefault', 'saveAsDefault', 'resetAppearance', 'resetFactoryDefaults', 'copyDefaultConfig', 'resetActions', 'showAllTools', 'resetVisibility', 'accentSwatch', 'reset-accentColor', 'accentFormat-hex', 'accentFormat-rgb', 'accentFormat-hsl'];
  const actionInputIds = [...MASK_FIELDS, 'srgb', 'compression', 'smartAreaBlurPercent', 'expandPx', 'contractPx', 'proofEdgePx'];
  const actionResetIds = [...MASK_FIELDS, 'compression', 'smartAreaBlurPercent', 'expandPx', 'contractPx', 'proofEdgePx'];
  const numberControlEntries = Object.entries(numberControls);
  function setOptions(open) { hints.dismiss(); closeAccentPopover(false); if (open) settingsWindow.open(); else settingsWindow.close(); }
  function isVisible(tool) { return typeof visibility[tool.id] === 'boolean' ? visibility[tool.id] : tool.defaultVisible !== false; }
  function syncShortcuts() {
    shortcuts = ordered.filter(isVisible).slice(0, 9);
    for (const tool of ordered) {
      const position = shortcuts.indexOf(tool);
      if (position === -1) removeAttr(toolNodes[tool.id], 'aria-keyshortcuts');
      else setAttr(toolNodes[tool.id], 'aria-keyshortcuts', 'Alt+' + (position + 1));
      const key = elements['slot-' + tool.id];
      if (key) {
        const text = position === -1 ? '' : 'Alt ' + (position + 1);
        if (key.hidden !== (position === -1)) key.hidden = position === -1;
        if (key.textContent !== text) key.textContent = text;
      }
    }
  }
  function updateVisibility() {
    hints.dismiss(); if (arranger) arranger.cancel();
    let count = 0;
    tools.forEach(tool => {
      const visible = isVisible(tool), node = toolNodes[tool.id];
      if (node.hidden !== !visible) node.hidden = !visible;
      if (visible) count++;
    });
    syncShortcuts();
    buttonCount.textContent = count + ' of ' + tools.length + ' visible · Alt + 1–9 follows panel order';
    setAttr(root, 'data-tool-layout', count > 3 ? 'grid' : 'row'); empty.hidden = count !== 0;
    for (const group of groups.values()) {
      let visible = 0;
      for (const tool of group.tools) if (isVisible(tool)) visible++;
      group.section.hidden = visible === 0;
      setAttr(group.actions, 'data-layout', visible > 3 ? 'grid' : 'row');
      setAttr(group.actions, 'data-density', group.density);
    }
  }
  function syncAccentUI(force = false) {
    const color = appearance.accentColor;
    if (accentSwatch) accentSwatch.style.backgroundColor = color || 'var(--surface)';
    if (accentContrast) accentContrast.textContent = contrastLabel(color, appearance.theme === 'light' ? '#E5E5E5' : '#2A2A2A');
    if (accentInput && (force || (doc.activeElement !== accentInput && accentInput.getAttribute('aria-invalid') !== 'true'))) {
      const next = color ? formatColor(color, accentFormat) : '';
      if (accentInput.value !== next) accentInput.value = next;
      removeAttr(accentInput, 'aria-invalid');
    }
    for (const entry of swatchChips) setAttr(entry.chip, 'aria-pressed', String((entry.hex || undefined) === (color || undefined)));
  }
  function setResetModified(id, baseLabel, modified, defaultHint = '') {
    const node = elements[id];
    if (!node) return;
    setAttr(node, 'data-modified', modified ? 'true' : 'false');
    setAttr(node, 'aria-label', modified && defaultHint ? baseLabel + ' (modified from ' + defaultHint + ')' : baseLabel);
  }
  function syncBaselineState() {
    if (!elements.defaultsBaseline || !elements.buttonSize || !elements.expandPx) return;
    const defApp = activeDefaults.appearance || FACTORY_APPEARANCE;
    const defAct = activeDefaults.actions || FACTORY_ACTIONS;
    const baseHeight = defApp.buttonSize ?? (defApp.size === 'roomy' ? 48 : 40);
    const curHeight = Number(String(elements.buttonSize.value || '').trim());
    const heightMod = !Number.isInteger(curHeight) || curHeight !== baseHeight || elements.buttonSize.getAttribute('aria-invalid') === 'true';
    const accentInvalid = elements.accentColor && elements.accentColor.getAttribute('aria-invalid') === 'true';
    const accentMod = Boolean(accentInvalid) || (appearance.accentColor || undefined) !== (defApp.accentColor || undefined);
    const appMods = [
      appearance.labels !== defApp.labels,
      appearance.size !== defApp.size,
      appearance.corners !== defApp.corners,
      appearance.theme !== defApp.theme,
      !!appearance.reduceMotion !== !!defApp.reduceMotion,
      heightMod,
      accentMod
    ].filter(Boolean).length;

    const baseExpand = defAct.expandPx ?? 8;
    const curExpand = Number(String(elements.expandPx.value || '').trim());
    const expandMod = !Number.isInteger(curExpand) || curExpand !== baseExpand || elements.expandPx.getAttribute('aria-invalid') === 'true';

    const baseContract = defAct.contractPx ?? 8;
    const curContract = Number(String(elements.contractPx.value || '').trim());
    const contractMod = !Number.isInteger(curContract) || curContract !== baseContract || elements.contractPx.getAttribute('aria-invalid') === 'true';

    const baseBlur = defAct.smartAreaBlurPercent ?? 5;
    const curBlur = Number(String(elements.smartAreaBlurPercent.value || '').trim());
    const blurMod = !Number.isFinite(curBlur) || curBlur !== baseBlur || elements.smartAreaBlurPercent.getAttribute('aria-invalid') === 'true';

    const baseComp = defAct.compression ?? 6;
    const curComp = Number(String(elements.compression.value || '').trim());
    const compMod = !Number.isInteger(curComp) || curComp !== baseComp || elements.compression.getAttribute('aria-invalid') === 'true';

    const baseSrgb = defAct.srgb === true;
    const srgbMod = Boolean(srgbCheck && srgbCheck.checked) !== baseSrgb;
    const baseConflict = defAct.conflictMode === 'number' ? 'number' : defAct.overwrite === false ? 'stop' : 'replace';
    const conflictMod = conflictMode !== baseConflict;
    const baseProof = defAct.proofEdgePx ?? DEFAULT_EDGE;
    const curProof = Number(String(proofEdgePx.value || '').trim());
    const proofMod = !Number.isInteger(curProof) || curProof !== baseProof || proofEdgePx.getAttribute('aria-invalid') === 'true';
    const maskMods = MASK_FIELDS.map(key => {
      const base = defAct[key] ?? FACTORY_ACTIONS[key];
      const changed = !String(elements[key].value).trim() || Number(elements[key].value) !== base || elements[key].getAttribute('aria-invalid') === 'true';
      setResetModified('reset-' + key, 'Reset ' + maskLabels[key].toLowerCase(), changed, base + (key === 'maskThreshold' ? '' : ' px'));
      return changed;
    });
    const batchMod = reviewEdges.join() !== (defAct.reviewEdges || FACTORY_ACTIONS.reviewEdges).join();
    const actMods = [...maskMods, batchMod, proofMod, expandMod, contractMod, blurMod, compMod, srgbMod, conflictMod].filter(Boolean).length;

    setResetModified('reset-buttonSize', 'Reset main button height', heightMod, baseHeight + ' px');
    setResetModified('reset-accentColor', 'Reset accent color to default', accentMod, defApp.accentColor || 'Monochrome');
    setResetModified('reset-expandPx', 'Reset grow by', expandMod, baseExpand + ' px');
    setResetModified('reset-contractPx', 'Reset shrink by', contractMod, baseContract + ' px');
    setResetModified('reset-smartAreaBlurPercent', 'Reset edge blur', blurMod, baseBlur + '%');
    setResetModified('reset-proofEdgePx', 'Reset review long edge', proofMod, baseProof + ' px');
    setResetModified('reset-compression', 'Reset compression', compMod, 'level ' + baseComp);
    setResetModified('resetAppearance', 'Reset appearance to defaults', appMods > 0, appMods + ' modified');
    setResetModified('resetActions', 'Reset action parameters to defaults', actMods > 0, actMods + ' modified');

    const totalMods = appMods + actMods;
    setAttr(elements.defaultsBaseline, 'data-custom', activeDefaults.custom ? 'true' : 'false');
    const baseText = activeDefaults.custom ? 'Baseline: Local custom defaults' : 'Baseline: Factory defaults';
    const nextText = baseText + (totalMods > 0 ? ' · ' + totalMods + ' modified' : ' · All at baseline');
    if (elements.defaultsBaseline.textContent !== nextText) elements.defaultsBaseline.textContent = nextText;
  }
  function applyAppearance(patch, initial, save = true) {
    hints.dismiss();
    const has = key => Object.prototype.hasOwnProperty.call(patch, key);
    appearance = { ...appearance, ...patch };
    if (initial || has('reduceMotion')) {
      if (!appearance.reduceMotion) delete appearance.reduceMotion;
      motion.enable(!appearance.reduceMotion);
      syncCheckbox(elements.reduceMotion, !!appearance.reduceMotion);
    }
    if (initial || has('accentColor')) {
      appearance.accentColor = normalizeHexColor(appearance.accentColor);
      if (!appearance.accentColor) delete appearance.accentColor;
      if (initial || save) toneBeforeEdit = null;
    }
    if (patch.size && !has('buttonSize')) delete appearance.buttonSize;
    if (has('buttonSize') && patch.buttonSize === undefined) delete appearance.buttonSize;
    const pixels = appearance.buttonSize ?? (appearance.size === 'roomy' ? 48 : 40);
    const themeBg = appearance.theme === 'light' ? '#EEEEEE' : '#222222';
    const accentContrastVal = appearance.accentColor ? contrastRatio(appearance.accentColor, themeBg) : null;
    const focusRule = appearance.theme === 'host' ? '--focus-ring:var(--fg);' : accentContrastVal !== null && accentContrastVal < 3 ? '--focus-ring:' + (appearance.theme === 'light' ? '#222222' : '#EFEFEF') + ';' : '';
    const accentRule = (appearance.accentColor ? '--accent:' + appearance.accentColor + ';' : '') + focusRule;
    const sizeRule = '#photoshoptool.pt-root {--size:' + pixels + 'px;' + accentRule + '}';
    const settingsRule = '#photoshoptool-settings.pt-root {' + accentRule + '}';
    if (sizing.textContent !== sizeRule) sizing.textContent = sizeRule;
    if (settingsSizing.textContent !== settingsRule) settingsSizing.textContent = settingsRule;
    if (initial || patch.size || has('buttonSize')) {
      if (elements.buttonSize) {
        const text = String(pixels);
        if (elements.buttonSize.value !== text) elements.buttonSize.value = text;
        removeAttr(elements.buttonSize, 'aria-invalid');
        numberControls.buttonSize.sync(pixels, !!patch.size);
      }
    }
    const className = 'pt-root pt-' + appearance.theme + (appearance.labels ? ' pt-labels' : '') + (appearance.size === 'roomy' ? ' pt-roomy' : '') + (appearance.corners === 'soft' ? ' pt-soft' : '');
    if (root.className !== className) root.className = className;
    if (settingsRoot.className !== className) settingsRoot.className = className;
    if (initial || has('labels')) {
      columns();
      syncCheckbox(elements['appearance-labels'], appearance.labels);
      setAttr(labelToggle, 'aria-pressed', String(appearance.labels));
      setAttr(labelToggle, 'aria-label', appearance.labels ? 'Hide button labels' : 'Show button labels');
    }
    if (initial || has('size')) radioGroups['group-size'].sync(appearance.size);
    if (initial || has('corners')) radioGroups['group-corners'].sync(appearance.corners);
    if (initial || has('theme')) radioGroups['group-theme'].sync(appearance.theme);
    if (initial || has('accentColor') || has('theme')) syncAccentUI();
    if (initial || has('size') || has('corners') || has('labels') || has('buttonSize')) syncPresetDropdown();
    if (readyForBaseline) syncBaselineState();
    if (!initial) {
      appearanceState = 'preview';
      if (save) {
        const saved = handlers.appearance({ ...appearance });
        if (saved === true) appearanceState = 'saved';
        if (saved !== false && (patch.size || has('buttonSize'))) {
          recordCommittedNumber('buttonSize', pixels);
          sizeBeforeEdit = null;
        }
        setSettingsStatus(saved === true ? 'Saved' : saved === false ? 'Not saved · see error details' : 'Preview · not saved', saved === true ? 'saved' : saved === false ? 'error' : 'idle');
        return saved;
      }
    } else {
      recordCommittedNumber('buttonSize', pixels);
      sizeBeforeEdit = null;
    }
  }
  function applyActionsValues(actionsPatch, saveScopes = true) {
    if (!actionsPatch) return true;
    if (actionsPatch.reviewEdges !== undefined) reviewEdges = readBatchDraft(actionsPatch).reviewEdges;
    for (const key of MASK_FIELDS) if (actionsPatch[key] !== undefined) {
      elements[key].value = String(actionsPatch[key]); removeAttr(elements[key], 'aria-invalid');
      numberControls[key].sync(actionsPatch[key], true);
    }
    if (actionsPatch.proofEdgePx !== undefined) {
      proofEdgePx.value = String(actionsPatch.proofEdgePx); removeAttr(proofEdgePx, 'aria-invalid');
      numberControls.proofEdgePx.sync(actionsPatch.proofEdgePx, true);
    }
    if (actionsPatch.reviewEdges !== undefined || actionsPatch.proofEdgePx !== undefined) syncSizes();
    if (actionsPatch.expandPx !== undefined) {
      expandPx.value = String(actionsPatch.expandPx); removeAttr(expandPx, 'aria-invalid');
      numberControls.expandPx.sync(actionsPatch.expandPx, true); syncSelectionPreset('expandPx', actionsPatch.expandPx);
    }
    if (actionsPatch.contractPx !== undefined) {
      contractPx.value = String(actionsPatch.contractPx); removeAttr(contractPx, 'aria-invalid');
      numberControls.contractPx.sync(actionsPatch.contractPx, true); syncSelectionPreset('contractPx', actionsPatch.contractPx);
    }
    if (actionsPatch.smartAreaBlurPercent !== undefined) {
      smartAreaBlurPercent.value = String(actionsPatch.smartAreaBlurPercent); removeAttr(smartAreaBlurPercent, 'aria-invalid');
      numberControls.smartAreaBlurPercent.sync(actionsPatch.smartAreaBlurPercent, true);
    }
    if (actionsPatch.compression !== undefined) {
      compression.value = String(actionsPatch.compression); removeAttr(compression, 'aria-invalid');
      numberControls.compression.sync(actionsPatch.compression, true);
    }
    if (actionsPatch.srgb !== undefined) syncCheckbox(srgbCheck, actionsPatch.srgb);
    if (actionsPatch.conflictMode !== undefined || actionsPatch.overwrite !== undefined) {
      conflictMode = actionsPatch.conflictMode === 'number' ? 'number' : actionsPatch.conflictMode === 'stop' ? 'stop' : actionsPatch.overwrite === false ? 'stop' : 'replace';
      radioGroups.pngConflict.sync(conflictMode);
    }
    syncActionPreset();
    if (readyForBaseline) syncBaselineState();
    handlers.draft();
    if (!saveScopes) return true;
    let ok = true;
    if (actionsPatch.reviewEdges !== undefined && persistSetting('batch') === false) ok = false;
    if (MASK_FIELDS.some(key => actionsPatch[key] !== undefined)) {
      if (persistSetting('mask') === false) ok = false;
      else for (const key of MASK_FIELDS) if (actionsPatch[key] !== undefined) recordCommittedNumber(key, actionsPatch[key]);
    }
    if (actionsPatch.proofEdgePx !== undefined) {
      if (persistSetting('proof') === false) ok = false;
      else recordCommittedNumber('proofEdgePx', actionsPatch.proofEdgePx);
    }
    const hasExpand = actionsPatch.expandPx !== undefined, hasContract = actionsPatch.contractPx !== undefined;
    if (hasExpand && hasContract) {
      if (persistSetting('selection') === false) ok = false;
      else { recordCommittedNumber('expandPx', actionsPatch.expandPx); recordCommittedNumber('contractPx', actionsPatch.contractPx); }
    } else if (hasExpand) {
      if (persistSetting('expand') === false) ok = false;
      else recordCommittedNumber('expandPx', actionsPatch.expandPx);
    } else if (hasContract) {
      if (persistSetting('contract') === false) ok = false;
      else recordCommittedNumber('contractPx', actionsPatch.contractPx);
    }
    if (actionsPatch.smartAreaBlurPercent !== undefined) {
      if (persistSetting('smart') === false) ok = false;
      else recordCommittedNumber('smartAreaBlurPercent', actionsPatch.smartAreaBlurPercent);
    }
    if (actionsPatch.conflictMode !== undefined || actionsPatch.overwrite !== undefined || actionsPatch.srgb !== undefined || actionsPatch.compression !== undefined) {
      if (persistSetting('png') === false) ok = false;
      else if (actionsPatch.compression !== undefined) recordCommittedNumber('compression', actionsPatch.compression);
    }
    if (!ok) setSettingsStatus('Not saved · check action preferences', 'error');
    return ok;
  }
  function buildCurrentValues() {
    return {
      overwrite: conflictMode === 'replace',
      conflictMode,
      srgb: !!srgbCheck.checked,
      reviewEdges: reviewEdges.slice(),
      ...Object.fromEntries(MASK_FIELDS.map(key => [key, String(elements[key].value)])),
      proofEdgePx: String(proofEdgePx.value),
      compression: String(compression.value),
      smartAreaBlurPercent: String(smartAreaBlurPercent.value),
      expandPx: String(expandPx.value),
      contractPx: String(contractPx.value)
    };
  }
  function buildCurrentValuesNumeric() {
    const numOrUndef = raw => String(raw == null ? '' : raw).trim() ? Number(raw) : undefined;
    return {
      overwrite: conflictMode === 'replace',
      conflictMode,
      srgb: !!srgbCheck.checked,
      reviewEdges: reviewEdges.slice(),
      ...Object.fromEntries(MASK_FIELDS.map(key => [key, numOrUndef(elements[key].value)])),
      proofEdgePx: numOrUndef(proofEdgePx.value),
      compression: numOrUndef(compression.value),
      smartAreaBlurPercent: numOrUndef(smartAreaBlurPercent.value),
      expandPx: numOrUndef(expandPx.value),
      contractPx: numOrUndef(contractPx.value)
    };
  }
  function validatedActionsObject() {
    const v = buildCurrentValues();
    const exp = readExportDraft(v), smart = readSmartAreaValue(v), sel = readSelectionDraft(v), con = readContractDraft(v);
    return { ...readMaskDraft(v), ...readBatchDraft(v), ...readProofDraft(v), expandPx: sel.expandPx, contractPx: con.contractPx, smartAreaBlurPercent: smart.blurPercent, overwrite: exp.overwrite, ...(exp.conflictMode ? { conflictMode: exp.conflictMode } : {}), srgb: exp.srgb, compression: exp.compression };
  }
  function promoteCurrentAsDefaults() {
    try {
      const a = appearanceExportValidated();
      const act = validatedActionsObject();
      if (!handlers.saveDefaults) { setSettingsStatus('Local defaults not supported here.', 'error'); return false; }
      const saved = handlers.saveDefaults({ schema: 1, appearance: a.appearance, actions: act });
      if (!saved) { setSettingsStatus('Not saved · check preference storage', 'error'); return false; }
      activeDefaults = { schema: 1, custom: true, appearance: { ...saved.appearance }, actions: { ...saved.actions } };
      syncBaselineState();
      setSettingsStatus('Saved current settings as local default', 'saved');
      return true;
    } catch (error) {
      setSettingsStatus('Cannot save defaults: ' + String(error && error.message || error), 'error');
      return false;
    }
  }
  function applyImported(parsed, promote, clearDefaults = false) {
    const bundle = { ...parsed };
    if (parsed.visibility && importVisibilityMode === 'merge') bundle.visibility = { ...visibility, ...parsed.visibility };
    if (promote) {
      const actions = { ...activeDefaults.actions, ...parsed.actions };
      if (parsed.actions && parsed.actions.conflictMode === undefined && parsed.actions.overwrite !== undefined) delete actions.conflictMode;
      bundle.defaults = { schema: 1, appearance: parsed.appearance || activeDefaults.appearance, actions };
    }
    if (clearDefaults) bundle.clearDefaults = true;
    // In production persist the entire validated bundle before touching live controls.
    // The individual callbacks also support embedding the panel without a shared store.
    const result = handlers.importSettings ? handlers.importSettings(bundle) : null;
    if (result && result.error) {
      setSettingsStatus(result.error, 'error');
      return false;
    }
    const committed = !!result;
    let ok = true;
    if (clearDefaults) {
      if (!committed && handlers.clearDefaults && !handlers.clearDefaults()) { setSettingsStatus('Not saved · check preference storage', 'error'); return false; }
      activeDefaults = { custom: false, appearance: { ...FACTORY_APPEARANCE }, actions: { ...FACTORY_ACTIONS } };
    }
    if (bundle.appearance) {
      const app = bundle.appearance;
      toneBeforeEdit = null;
      const res = applyAppearance({ ...app, reduceMotion: !!app.reduceMotion, buttonSize: app.buttonSize, accentColor: app.accentColor }, false, !committed);
      if (committed) {
        appearanceState = 'saved';
        recordCommittedNumber('buttonSize', appearance.buttonSize ?? (appearance.size === 'roomy' ? 48 : 40));
        sizeBeforeEdit = null;
      }
      syncAccentUI(true);
      if (res === false) ok = false;
    }
    if (bundle.actions) {
      if (!applyActionsValues(bundle.actions, !committed)) ok = false;
      if (committed) {
        const a = bundle.actions;
        for (const key of MASK_FIELDS) if (a[key] !== undefined) { unsaved.delete(key); recordCommittedNumber(key, a[key]); }
        for (const [field, scope] of [['reviewEdges', 'batch'], ['expandPx', 'expand'], ['contractPx', 'contract'], ['proofEdgePx', 'proof'], ['smartAreaBlurPercent', 'smart']]) {
          if (a[field] !== undefined) { unsaved.delete(scope); if (field !== 'reviewEdges') recordCommittedNumber(field, a[field]); }
        }
        if (a.compression !== undefined) recordCommittedNumber('compression', a.compression);
        if (['compression', 'srgb', 'overwrite', 'conflictMode'].some(field => a[field] !== undefined)) unsaved.delete('png');
      }
    }
    if (bundle.visibility) {
      visibility = { ...bundle.visibility };
      tools.forEach(tool => syncCheckbox(elements['visible-' + tool.id], isVisible(tool)));
      updateVisibility();
      if (savedScope('visibility', committed || handlers.visibility({ ...visibility })) === false) ok = false;
    }
    if (bundle.order && arranger) {
      if (arranger.setOrder(bundle.order, !committed) === false) ok = false;
      if (committed) unsaved.delete('order');
    }
    if (promote && ok) {
      const saved = committed ? result.defaults : handlers.saveDefaults && handlers.saveDefaults(bundle.defaults);
      if (saved) activeDefaults = { schema: 1, custom: true, appearance: { ...saved.appearance }, actions: { ...saved.actions } };
      else ok = false;
    }
    handlers.draft();
    syncBaselineState();
    const message = clearDefaults ? 'Factory defaults restored' : promote ? 'Imported & saved as local default' : 'Settings imported & saved';
    setSettingsStatus(ok ? message : 'Not saved · see error details', ok ? 'saved' : 'error');
    return ok;
  }
  function resetAppearanceToDefaults() {
    const base = activeDefaults.appearance;
    applyAppearance({ reduceMotion: !!base.reduceMotion, labels: base.labels, size: base.size, corners: base.corners, theme: base.theme, buttonSize: base.buttonSize, accentColor: base.accentColor });
    syncAccentUI(true);
  }
  function saveActionGroup(actions) {
    if (!handlers.importSettings) return applyActionsValues(actions, true);
    const saved = applyImported({ actions }, false);
    if (saved) setSettingsStatus('Action settings saved', 'saved');
    else syncActionPreset();
    return saved;
  }
  function resetActionsToDefaults() {
    saveActionGroup(activeDefaults.actions);
  }
  function restoreFactoryDefaults() {
    applyImported({ appearance: FACTORY_APPEARANCE, actions: FACTORY_ACTIONS }, false, true);
  }
  function appearanceExportValidated() {
    const raw = String(elements.buttonSize.value).trim(), value = Number(raw);
    if (!raw || !Number.isInteger(value) || value < 36 || value > 4096) throw new Error('Fix the main button height before copying appearance.');
    if (elements.accentColor) {
      const hex = normalizeHexColor(elements.accentColor.value);
      if (hex === null) throw new Error('Fix the accent color before copying appearance.');
    }
    return { appearance: { ...appearance }, state: appearanceState };
  }
  readyForBaseline = true;
  selectSettingsTab(settingsTabDraft, true); updateVisibility(); applyAppearance({}, true); syncBaselineState();
  return { root, elements, mount: viewport.mount, settingsOpen: settingsWindow.isOpen, arranging: () => arranger.active, lastTool: () => palette ? palette.lastTool() : null, setLastTool(id) { if (palette) palette.setLastTool(id); }, dismissHints() { motion.clear(); viewport.reset(); hints.dismiss('panel-hidden'); closeAccentPopover(false); if (palette) palette.close(false); arranger.setActive(false); settingsWindow.close(); }, tooltipReport: hints.report, settingsTab: () => activeSettingsTab, scrollReport: () => ({ layout: viewport.report(), height: scroll.clientHeight, contentHeight: scroll.scrollHeight, top: scroll.scrollTop, settings: settingsWindow.report() }), order: arranger.order,
    dispose() {
      importRevision++; motion.destroy(); viewport.destroy(); settingsWindow.destroy(); arranger.destroy(); if (palette) palette.destroy(); hints.destroy(); focus.destroy();
      for (const [, field] of numberControlEntries) field.destroy();
      removers.splice(0).forEach(remove => remove());
    },
    appearance: () => ({ ...appearance }), visibility: () => ({ ...visibility }), defaults: () => ({ ...activeDefaults }),
    appearanceExport: appearanceExportValidated,
    settingsExport() {
      const exp = appearanceExportValidated();
      const flags = Object.fromEntries(tools.map(tool => [tool.id, isVisible(tool)]));
      return { appearance: exp.appearance, actions: validatedActionsObject(), visibility: flags, order: arranger.order(), state: unsaved.size ? 'preview' : exp.state };
    },
    appearanceCopyResult(text, error, label = 'Appearance copied · paste with Ctrl+V', remember = false) {
      if (!error && text && remember) {
        lastCopied = text;
        elements.restoreSnapshot.hidden = false;
      }
      appearanceText.value = text || ''; appearanceText.hidden = !error || !text;
      setSettingsStatus(error ? 'Not copied: ' + String(error.message || error) + (text ? ' Select the JSON below.' : '') : label, error ? 'error' : 'saved');
    },
    values: buildCurrentValues,
    reportStatus(text) {
      const value = String(text || ''), state = /^Report not\b|^Not\b/i.test(value) ? 'error' : /^Report (?:copied|saved)\b/i.test(value) ? 'success' : 'idle';
      elements.reportStatus.textContent = value; elements.reportStatus.hidden = !value; elements.reportStatus.setAttribute('data-state', state);
      if (settingsWindow.isOpen()) setSettingsStatus(value, state === 'success' ? 'saved' : state);
    },
    status(text, state, needsExternal) {
      if (text !== statusText || state !== statusState) {
        if (state !== statusState) {
          statusGlyph.textContent = ({ working: '…', success: '✓', error: '!', ready: '·' })[state] || '·';
          updateHeading(state);
          if (state !== 'ready') { motion.fade(statusGlyph, 0.6); motion.fade(eyebrow); }
        }
        statusText = text; statusState = state;
        const firstLine = String(text).split('\n')[0];
        elements.statusText.textContent = middleTruncate(firstLine, 44);
        elements.reportStatus.hidden = true;
        details.textContent = text; details.setAttribute('data-state', state);
        status.setAttribute('data-hint', String(text).slice(0, 500) + '\nClick to expand the full details.'); status.setAttribute('data-state', state);
        statusRow.setAttribute('data-state', state);
        if (state === 'error') details.hidden = false;
        status.setAttribute('aria-expanded', String(!details.hidden));
      }
      if (needsExternal !== externalState) { external.hidden = !needsExternal; externalState = needsExternal; }
    },
    disable(value) {
      const next = !!value;
      uiDisabled = next;
      if (next) { hints.dismiss(); closeAccentPopover(false); if (palette) palette.close(false); if (arranger.active) arranger.setActive(false); }
      if (lastDisabled === next) return;
      lastDisabled = next;
      setAttr(root, 'aria-busy', String(next));
      for (const id of disableControlIds) if (controls[id]) controls[id](next);
      for (const id of actionInputIds) if (elements[id]) setWidgetDisabled(elements[id], next);
      for (const id of actionResetIds) if (controls['reset-' + id]) controls['reset-' + id](next);
      for (const node of disableNodes) setWidgetDisabled(node, next);
      for (const [id, field] of numberControlEntries) { field.disable(next); if (sizeControls.includes(id)) { setWidgetDisabled(elements[id], next); controls['reset-' + id](next); } }
    }
  };
}
module.exports = { createPanel, middleTruncate };
