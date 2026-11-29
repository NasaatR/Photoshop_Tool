'use strict';
const CSS = require('./styles.js');
const { icon, formatIcon } = require('./icons.js');
const { createTooltips } = require('./tooltips.js');
const { createReorder } = require('./reorder.js');
const { scrollKey } = require('./scroll.js');
const { createViewport } = require('./viewport.js');
const { bindSlider } = require('./sliders.js');
const { createFocus } = require('./focus.js');
const { createSettingsWindow } = require('./settings-window.js');
function createPanel(doc, tools, draft, appearanceDraft, visibilityDraft, handlers, version, orderDraft = [], settingsTabDraft = 'export') {
  const elements = {}, controls = {}, toolNodes = {}, choices = {};
  const numberControls = {}, sizeControls = [], removers = [];
  let appearance = { ...appearanceDraft }, visibility = { ...visibilityDraft };
  let arranger = null, settingsWindow = null, activeSettingsTab = 'view';
  let statusText = null, statusState = null, externalState = null, appearanceState = handlers.appearanceSaved === false ? 'preview' : 'saved';
  function listen(node, event, fn) { node.addEventListener(event, fn); removers.push(() => node.removeEventListener(event, fn)); }
  function setAttr(node, name, value) { if (node.getAttribute(name) !== value) node.setAttribute(name, value); }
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
      if (e.key === 'Enter') { e.preventDefault(); if (!e.repeat) return activate(e); }
      if (e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); spaceDown = !disabled; }
    });
    listen(el, 'keyup', e => { if ((e.key === ' ' || e.key === 'Spacebar') && spaceDown) { e.preventDefault(); spaceDown = false; return activate(e); } });
    listen(el, 'blur', () => { spaceDown = false; });
    controls[id] = value => {
      if (disabled === value) return;
      disabled = value; spaceDown = false;
      el.setAttribute('aria-disabled', String(value)); el.setAttribute('tabindex', value ? '-1' : '0');
    };
    return el;
  }
  const root = make('div', null, { id: 'photoshoptool' }); root.appendChild(make('style', CSS));
  const sizing = make('style', '', { id: 'sizing' }); root.appendChild(sizing);
  const dialog = make('dialog', null, { id: 'settingsDialog' }); Object.assign(dialog.style, { padding: '0', margin: '0', border: '0' });
  const settingsRoot = make('div', null, { id: 'photoshoptool-settings' }); dialog.appendChild(settingsRoot); root.appendChild(dialog);
  settingsRoot.appendChild(make('style', CSS.replace(/#photoshoptool/g, '#photoshoptool-settings') + '\n#photoshoptool-settings #options {margin:0;padding:0;border:0;background-color:transparent;}'));
  const mainHints = createTooltips(doc, root, handlers.tooltipTimers), settingsHints = createTooltips(doc, settingsRoot, handlers.tooltipTimers, 'settings-tooltip');
  let bindingHints = mainHints;
  const hints = { bind: (...args) => bindingHints.bind(...args),
    dismiss(reason) { const a = mainHints.dismiss(reason), b = settingsHints.dismiss(reason); return a || b; },
    relayout() { mainHints.relayout(); settingsHints.relayout(); },
    enable(value) { mainHints.enable(value); settingsHints.enable(value); },
    report: () => ({ ...mainHints.report(), settings: settingsHints.report() }),
    destroy() { mainHints.destroy(); settingsHints.destroy(); }
  };
  const scroll = make('div', null, { id: 'scroll', class: 'pt-scroll', tabindex: '0', role: 'region', 'aria-label': 'Photoshop Tool content' }); root.appendChild(scroll);
  listen(scroll, 'scroll', mainHints.relayout);
  listen(scroll, 'keydown', event => scrollKey(scroll, event));
  const toolbar = make('div', null, { class: 'pt-toolbar' }), sections = [];
  toolbar.appendChild(make('div', 'QUICK TOOLS', { class: 'pt-eyebrow' }));
  const groups = new Map();
  tools.forEach(tool => {
    const group = tool.group || 'Tools';
    if (!groups.has(group)) {
      const section = make('div', null, { class: 'pt-section' });
      const actions = make('div', null, { class: 'pt-actions', role: 'group', 'aria-label': group });
      append(section, [make('div', group, { class: 'pt-section-title' }), actions]);
      groups.set(group, { section, actions, tools: [] }); sections.push(section);
    }
    const node = control(tool.id, null, event => { if (!arranger || !arranger.activate(tool.id, event)) return handlers.run(tool.id); }, 'pt-action' + (tool.emphasis === 'primary' ? ' pt-primary' : ''), tool.title, tool.description);
    node.setAttribute('data-hint-title', tool.hint || tool.label);
    append(node, [tool.format ? formatIcon(doc, tool.format) : icon(doc, tool.icon), make('span', tool.label, { class: 'pt-caption' })]); toolNodes[tool.id] = node;
    groups.get(group).actions.appendChild(node); groups.get(group).tools.push(tool);
  });
  const utilities = make('div', null, { class: 'pt-tools' });
  const labelToggle = control('labels', null, () => applyAppearance({ labels: !appearance.labels }), 'pt-small', 'Show button labels', 'Switch between captions and icons only. Hover or focus any button for its full description.'); labelToggle.appendChild(icon(doc, 'labels'));
  const arrange = control('arrange', null, () => arranger.setActive(!arranger.active), 'pt-small', 'Arrange buttons', 'Drag buttons within a section, pick two positions, or use arrow keys. Your order is saved automatically.'); arrange.appendChild(icon(doc, 'arrange'));
  arrange.setAttribute('aria-pressed', 'false');
  const arrangeBar = make('div', null, { id: 'arrangeBar', class: 'pt-arrange-bar' }); arrangeBar.hidden = true;
  const arrangeHint = make('div', 'Drag, or pick a button and its new position. Arrow keys move it.', { id: 'arrangeHint', class: 'pt-hint', role: 'status', 'aria-live': 'polite' });
  const arrangeActions = make('div', null, { class: 'pt-choice-group' });
  append(arrangeActions, [control('arrangeDone', 'Done', () => arranger.setActive(false), 'pt-choice', 'Finish arranging buttons'), control('arrangeReset', 'Reset order', () => arranger.reset(), 'pt-choice', 'Restore default button order', 'Only the order changes. Visibility, appearance and export options are kept.')]);
  append(arrangeBar, [arrangeHint, arrangeActions]);
  const options = make('div', null, { id: 'options' }); options.hidden = true;
  const gear = control('settings', null, () => setOptions(!settingsWindow.isOpen()), 'pt-small', 'Settings', 'Open settings in a separate window.'); gear.appendChild(icon(doc, 'settings'));
  gear.setAttribute('aria-expanded', 'false'); gear.setAttribute('aria-controls', 'settingsDialog'); gear.setAttribute('aria-haspopup', 'dialog');
  append(utilities, [arrange, labelToggle, gear]); toolbar.appendChild(utilities); append(scroll, [toolbar, arrangeBar, ...sections]);
  const empty = make('div', null, { id: 'emptyTools', class: 'pt-empty' });
  empty.appendChild(make('p', 'No tools shown', { class: 'pt-empty-title' }));
  empty.appendChild(make('p', 'All buttons are hidden. Pick which tools to show in Settings.', { class: 'pt-empty-hint' }));
  empty.appendChild(control('chooseTools', 'Choose buttons', () => { selectSettingsTab('tools'); setOptions(true); }, 'pt-text', 'Choose visible buttons')); scroll.appendChild(empty);
  const status = control('status', null, () => {
    details.hidden = !details.hidden; status.setAttribute('aria-expanded', String(!details.hidden));
  }, 'pt-status', 'Show operation details');
  status.className = 'pt-status'; status.setAttribute('aria-expanded', 'false'); status.setAttribute('aria-controls', 'details');
  append(status, [make('span', '', { class: 'pt-dot', 'aria-hidden': 'true' }), make('span', 'Ready', { id: 'statusText', class: 'pt-status-text', role: 'status', 'aria-live': 'polite' })]);
  const details = make('div', '', { id: 'details', class: 'pt-detail' }); details.hidden = true;
  const statusRow = make('div', null, { class: 'pt-status-row' });
  const copyLog = control('copyReport', null, handlers.copyReport, 'pt-small', 'Copy diagnostic text report', 'Copy recent operations and errors as text for sharing with Ctrl+V. Replaces any image in the clipboard.'); copyLog.appendChild(icon(doc, 'report'));
  append(statusRow, [status, copyLog]);
  append(scroll, [statusRow, details, make('p', '', { id: 'reportStatus', class: 'pt-hint', role: 'status', 'aria-live': 'polite' })]); elements.reportStatus.hidden = true;
  const external = control('external', 'Enable external paste', handlers.external, 'pt-text', 'Enable Photoshop Export Clipboard', 'Allow images copied in Photoshop to be pasted into other applications. Changes the Photoshop Export Clipboard preference.'); external.hidden = true;
  scroll.appendChild(external);
  const settingsScroll = make('div', null, { id: 'settingsScroll', class: 'pt-scroll', tabindex: '0', role: 'region', 'aria-label': 'Settings content' }); settingsRoot.appendChild(settingsScroll); settingsScroll.appendChild(options);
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
      if (event.key === 'ArrowRight') next = tabOrder[(tabOrder.indexOf(id) + 1) % tabOrder.length];
      if (event.key === 'ArrowLeft') next = tabOrder[(tabOrder.indexOf(id) + tabOrder.length - 1) % tabOrder.length];
      if (event.key === 'Home') next = tabOrder[0]; if (event.key === 'End') next = tabOrder[tabOrder.length - 1];
      if (next) { event.preventDefault(); selectSettingsTab(next); if (settingsTabs[next].focus) settingsTabs[next].focus(); }
    });
    const section = make('div', null, { id: 'settings-' + id, role: 'tabpanel', 'aria-labelledby': 'tab-' + id });
    settingsPanels[id] = section; options.appendChild(section);
  }
  function selectSettingsTab(id, initial = false) {
    if (!tabOrder.includes(id)) id = 'export';
    hints.dismiss(); activeSettingsTab = id;
    settingsScroll.scrollTop = 0;
    for (const name of tabOrder) { const selected = name === id; settingsPanels[name].hidden = !selected; setAttr(settingsTabs[name], 'aria-selected', String(selected)); setAttr(settingsTabs[name], 'tabindex', selected ? '0' : '-1'); }
    if (!initial && handlers.settingsTab) handlers.settingsTab(id);
  }
  function settingsCard(parent, title, glyph) {
    const card = make('div', null, { class: 'pt-settings-card' });
    card.appendChild(append(make('div', null, { class: 'pt-card-title', role: 'heading', 'aria-level': '3' }), [icon(doc, glyph), make('span', title)]));
    parent.appendChild(card); return card;
  }
  function checkbox(id, text, checked, change, title, glyph) {
    const input = make('input', null, { id, type: 'checkbox' }); input.checked = checked;
    listen(input, 'change', change);
    const label = append(make('label', null, glyph ? { class: 'pt-visibility-row' } : {}), glyph ? [icon(doc, glyph), make('span', text), input] : [input, make('span', text)]);
    hints.bind(label, () => ({ title: title || text }), input); return label;
  }
  const settingsStatus = make('p', 'Changes save automatically', { id: 'settingsStatus', class: 'pt-settings-status', role: 'status', 'aria-live': 'polite', tabindex: '0', 'data-state': 'idle' });
  const settingsFooter = append(make('div', null, { class: 'pt-settings-footer' }), [settingsStatus, closeSettings]); settingsRoot.appendChild(settingsFooter);
  function setSettingsStatus(text, state = 'idle') {
    if (settingsStatus.textContent !== text) settingsStatus.textContent = text;
    setAttr(settingsStatus, 'data-state', state);
  }
  function persistSetting(scope) {
    const saved = handlers.changed(scope);
    if (saved === true) setSettingsStatus('Saved', 'saved');
    else if (saved === false) setSettingsStatus('Not saved · see error details', 'error');
  }
  function numberSetting(id, label, value, min, max, step, unit, reset, scope, parent = settingsPanels.export, onPreview = null, onCommit = null, railMax = max) {
    const input = make('input', null, { id, type: 'number', min: String(min), max: String(max), step: String(step), 'aria-label': label + ' · ' + unit }); input.value = String(value);
    hints.bind(input, () => ({ title: label + ' · ' + unit }));
    const preview = value => { setSettingsStatus('Editing…', 'editing'); if (onPreview) onPreview(value); else handlers.draft(); };
    const commit = value => { if (onCommit) onCommit(value); else persistSetting(scope); };
    listen(input, 'input', () => preview(String(input.value).trim() ? Number(input.value) : NaN));
    listen(input, 'change', () => commit(String(input.value).trim() ? Number(input.value) : NaN));
    const resetButton = control('reset-' + id, 'Reset', () => { const value = typeof reset === 'function' ? reset() : reset; input.value = String(value); numberControls[id].sync(value, true); preview(value); commit(value); }, 'pt-value-reset', 'Reset ' + label.toLowerCase());
    const field = append(make('label', null, { class: 'pt-number-field' }), [make('span', label, { class: 'pt-field-label' }), append(make('span', null, { class: 'pt-number-value' }), [input, make('span', unit, { class: 'pt-unit' })])]);
    const slider = make('sp-slider', null, { id: 'slider-' + id, class: 'pt-slider', 'show-value': 'false', 'aria-label': label + ' · ' + unit });
    hints.bind(slider, () => ({ title: label + ' · ' + unit }));
    parent.appendChild(append(make('div', null, { class: 'pt-slider-setting' }), [append(make('div', null, { class: 'pt-value-row' }), [field, resetButton]), slider]));
    numberControls[id] = bindSlider(input, slider, { min, max, step, railMax, reset, preview, commit });
    return input;
  }
  const expandCard = settingsCard(settingsPanels.export, 'Expand Selection', 'expand');
  const expandPx = numberSetting('expandPx', 'Grow by', draft.expandPx ?? 8, 1, 500, 1, 'px', 8, 'selection', expandCard, null, null, 64);
  expandCard.appendChild(make('p', 'Grow the current selection · 1–500 px.', { class: 'pt-hint' }));
  const smartCard = settingsCard(settingsPanels.export, 'Smart Area', 'selection');
  const smartAreaBlurPercent = numberSetting('smartAreaBlurPercent', 'Edge blur', draft.smartAreaBlurPercent ?? 5, 0, 100, 0.1, '%', 5, 'smart', smartCard);
  smartCard.appendChild(make('p', 'Of the shorter side · baked into an editable mask.', { class: 'pt-hint' }));
  const pngCard = settingsCard(settingsPanels.export, 'PNG export', 'file');
  pngCard.appendChild(checkbox('overwrite', 'Replace existing PNG', draft.overwrite, () => persistSetting('png')));
  pngCard.appendChild(checkbox('srgb', 'Convert copy to sRGB', draft.srgb, () => persistSetting('png')));
  const compression = numberSetting('compression', 'Compression', draft.compression, 0, 9, 1, 'level', 6, 'png', pngCard);
  pngCard.appendChild(make('p', 'Always lossless · 0 fastest / 9 smallest.', { class: 'pt-hint' }));
  for (const group of groups.values()) {
    const card = settingsCard(settingsPanels.tools, group.tools[0].group || 'Tools', group.tools[0].compact ? 'smart' : 'labels'); const list = make('div', null, { class: 'pt-tool-options' }); card.appendChild(list);
    group.tools.forEach(tool => list.appendChild(checkbox('visible-' + tool.id, tool.label, isVisible(tool), () => {
      visibility[tool.id] = elements['visible-' + tool.id].checked; updateVisibility(); const saved = handlers.visibility({ ...visibility }); setSettingsStatus(saved === true ? 'Saved' : saved === false ? 'Not saved · see error details' : 'Visibility updated', saved === true ? 'saved' : saved === false ? 'error' : 'idle');
    }, tool.title, tool.icon)));
  }
  settingsPanels.tools.appendChild(control('arrangeTools', 'Arrange buttons', () => { setOptions(false); arranger.setActive(true); }, 'pt-text', 'Arrange buttons'));
  const viewCard = settingsCard(settingsPanels.view, 'Appearance', 'settings');
  function group(field, label, values) {
    const wrapper = make('div', null, { class: 'pt-setting-row' }); wrapper.appendChild(make('div', label, { class: 'pt-setting-name' }));
    const row = make('div', null, { class: 'pt-choice-group', role: 'group', 'aria-label': label });
    values.forEach(([value, text]) => { const id = field + '-' + value; const node = control(id, text, () => applyAppearance({ [field]: value }), 'pt-choice', text + ' ' + label.toLowerCase()); choices[id] = { node, field, value }; row.appendChild(node); });
    wrapper.appendChild(row); viewCard.appendChild(wrapper);
  }
  group('size', 'Density', [['compact', 'Compact'], ['roomy', 'Roomy']]);
  const defaultHeight = () => appearance.size === 'roomy' ? 48 : 40;
  function setHeight(value, save) {
    if (!Number.isInteger(value) || value < 36 || value > 4096) {
      elements.buttonSize.setAttribute('aria-invalid', 'true'); setSettingsStatus('Height must be a whole number from 36 to 4096 px', 'error'); return;
    }
    elements.buttonSize.removeAttribute('aria-invalid'); const saved = applyAppearance({ buttonSize: value === defaultHeight() ? undefined : value }, false, save);
    if (save) setSettingsStatus(saved === true ? 'Saved' : saved === false ? 'Not saved · see error details' : 'Size preview updated', saved === true ? 'saved' : saved === false ? 'error' : 'idle');
  }
  numberSetting('buttonSize', 'Main button height', appearance.buttonSize ?? defaultHeight(), 36, 4096, 1, 'px', () => defaultHeight(), 'appearance', viewCard, value => setHeight(value, false), value => setHeight(value, true), 96);
  sizeControls.push('buttonSize');
  group('corners', 'Corners', [['square', 'Square'], ['soft', 'Rounded']]);
  group('theme', 'Theme', [['host', 'Auto'], ['dark', 'Dark'], ['light', 'Light']]);
  viewCard.appendChild(checkbox('appearance-labels', 'Button labels', appearance.labels, () => applyAppearance({ labels: elements['appearance-labels'].checked })));
  const appearanceActions = make('div', null, { class: 'pt-report-actions' });
  appearanceActions.appendChild(control('copyAppearance', 'Copy appearance', () => handlers.copyAppearance && handlers.copyAppearance(), 'pt-text', 'Copy appearance')); settingsPanels.view.appendChild(appearanceActions);
  settingsPanels.view.appendChild(make('p', 'Copy layout as JSON · replaces the image clipboard.', { class: 'pt-hint' }));
  const appearanceText = make('textarea', null, { id: 'appearanceText', readonly: '', 'aria-label': 'Appearance JSON · select and copy', class: 'pt-appearance-text' }); appearanceText.hidden = true; settingsPanels.view.appendChild(appearanceText);
  settingsPanels.help.appendChild(make('p', 'Photoshop Tool ' + version + ' · Made by Nasaat', { class: 'pt-hint' }));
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
    'Arrange buttons: use the arrow icon in the toolbar. Drag within a section, pick a button and its new position, or use arrow keys. Done/Escape ends arranging; Reset order keeps other settings.',
    'Expand Selection grows an existing pixel selection by 8 px per click by default. Set Grow by in Actions settings. It edits the selection only, with one undo step; no selected layer or saved file is required.',
    'Smart Area extracts the current pixel selection from one selected pixel layer. With no suitable layer, it stamps the visible composition. Without a pixel selection, it uses the full canvas. A normal pixel mask blends its edges in the parent PSD. Blur is baked once, so later brush strokes remain unaffected (Feather = 0). PNG/clipboard contain the unmasked contents. Set Edge blur % in Actions settings.',
    'Original layers stay editable. Temporary composite layers/channels are removed; the new Smart Object stays in the PSD and its contents remain open. PNG + Copy inside them updates the same export in this session.',
    'Copy copies all visible layers as one full-canvas image, ignoring the current selection. It saves no file and also works without a saved PSD.',
    'PNG + Copy saves the PNG and copies the same prepared composition. The optional PNG only tool keeps the clipboard unchanged.',
    'Smart Object converts selected layers in place. With no selected layer, it stamps the visible composition without merging originals. An existing Smart Object is reused. These layer tools do not export or open contents.',
    'Camera Raw uses the same Smart Object target and opens the native filter dialog. Choose OK to apply a Smart Filter. Cancel rolls back this command. RGB / Grayscale, 8 / 16 bit only.',
    'Black Mask / Invert adds a full black mask if none exists, or inverts the entire existing pixel mask. The original pixel selection is restored; source pixels, mask density and feather are preserved.',
    'Curves and Hue / Sat add neutral adjustments clipped above one selected layer or group. Use Photoshop Properties to adjust them. Existing clipping chains follow Photoshop semantics.',
    'Solid Color opens the native color picker and adds an editable fill. Layer tools work in unsaved documents without export-folder access.',
    'Fill Current Layer scales one unlocked layer proportionally to cover the full document canvas and centers it. Overflow stays outside the canvas. The original pixel selection is restored. Unlink linked layers first.',
    'Quick PSD saves an image as a layered PSD beside its original, then continues editing in that PSD. Name conflicts get a numbered filename. Existing PSD/PSB projects save in place; documents without a local location ask once for a PSD destination.',
    'Full resolution · RGB / Grayscale · 8 / 16 bit. The source PSD is not automatically saved.',
    'PNG files go beside the project automatically. Native image paste depends on the receiving application.',
    'Copy report replaces the clipboard with diagnostic text. Reports contain filenames, the last eight operations and recent session events. Nothing is sent automatically.'
  ].forEach(text => help.appendChild(make('p', text, { class: 'pt-hint' })));
  const footer = append(make('div', null, { class: 'pt-footer' }), [make('span', 'Made by Nasaat'), make('span', 'v' + version, { class: 'pt-version' })]); root.appendChild(footer);
  const viewport = createViewport(doc, scroll, footer);
  const settingsViewport = createViewport(doc, settingsScroll, settingsFooter, { header: tabList });
  settingsWindow = createSettingsWindow(dialog, options, gear, settingsViewport, {
    opening() { hints.dismiss(); arranger.setActive(false); focus.clear(); },
    closed(reason) { hints.dismiss(); focus.clear(); if (reason === 'close' && focus.keyboard() && gear.focus) gear.focus(); },
    error(error) { setSettingsStatus('Could not open settings: ' + String(error && error.message || error), 'error'); if (handlers.error) handlers.error('settings window', error); }
  });
  arranger = createReorder(doc, tools, toolNodes, orderDraft, {
    apply(ordered) { for (const tool of ordered) groups.get(tool.group || 'Tools').actions.appendChild(toolNodes[tool.id]); },
    save(ids) { if (handlers.order) handlers.order(ids); },
    state(active, picked) { root.setAttribute('data-arranging', String(active)); arrangeBar.hidden = !active; arrange.setAttribute('aria-pressed', String(active)); hints.enable(!active); const text = picked ? 'Choose a new position in this section, drag, or use arrow keys.' : 'Drag, or pick a button and its new position. Arrow keys move it.'; if (arrangeHint.textContent !== text) arrangeHint.textContent = text; }
  });
  function escape(e) {
    if (e.key !== 'Escape') return;
    focus.key(e);
    if (hints.dismiss() || arranger.escape()) { e.preventDefault(); if (e.stopPropagation) e.stopPropagation(); return; }
    if (settingsWindow.isOpen()) { e.preventDefault(); if (e.stopPropagation) e.stopPropagation(); setOptions(false); }
  }
  listen(root, 'keydown', escape); listen(dialog, 'keydown', escape);
  for (const group of groups.values()) group.density = group.tools.every(tool => tool.compact) ? 'compact' : 'standard';
  const disableControlIds = [...tools.map(t => t.id), 'external', 'report', 'copyReport', 'copyReportHelp', 'arrange', 'arrangeDone', 'arrangeReset', 'arrangeTools', 'settings', 'chooseTools', 'copyAppearance'];
  const actionInputIds = ['overwrite', 'srgb', 'compression', 'smartAreaBlurPercent', 'expandPx'];
  const actionResetIds = ['compression', 'smartAreaBlurPercent', 'expandPx'];
  const choiceList = Object.values(choices);
  const numberControlEntries = Object.entries(numberControls);
  function setOptions(open) { hints.dismiss(); if (open) settingsWindow.open(); else settingsWindow.close(); }
  function isVisible(tool) { return typeof visibility[tool.id] === 'boolean' ? visibility[tool.id] : tool.defaultVisible !== false; }
  function updateVisibility() {
    hints.dismiss(); if (arranger) arranger.cancel();
    let count = 0;
    tools.forEach(tool => { const visible = isVisible(tool); toolNodes[tool.id].hidden = !visible; if (visible) count++; });
    setAttr(root, 'data-tool-layout', count > 3 ? 'grid' : 'row'); empty.hidden = count !== 0;
    for (const group of groups.values()) {
      let visible = 0;
      for (const tool of group.tools) if (isVisible(tool)) visible++;
      group.section.hidden = visible === 0;
      setAttr(group.actions, 'data-layout', visible > 3 ? 'grid' : 'row');
      setAttr(group.actions, 'data-density', group.density);
    }
  }
  function applyAppearance(patch, initial, save = true) {
    hints.dismiss();
    appearance = { ...appearance, ...patch };
    if (patch.size && !Object.prototype.hasOwnProperty.call(patch, 'buttonSize')) delete appearance.buttonSize;
    const pixels = appearance.buttonSize ?? (appearance.size === 'roomy' ? 48 : 40);
    const sizeRule = '#photoshoptool.pt-root {--size:' + pixels + 'px;}';
    if (sizing.textContent !== sizeRule) sizing.textContent = sizeRule;
    if (initial || patch.size || Object.prototype.hasOwnProperty.call(patch, 'buttonSize')) {
      if (elements.buttonSize) {
        const text = String(pixels);
        if (elements.buttonSize.value !== text) elements.buttonSize.value = text;
        if (elements.buttonSize.getAttribute('aria-invalid') !== null) elements.buttonSize.removeAttribute('aria-invalid');
        numberControls.buttonSize.sync(pixels, !!patch.size);
      }
    }
    const className = 'pt-root pt-' + appearance.theme + (appearance.labels ? ' pt-labels' : '') + (appearance.size === 'roomy' ? ' pt-roomy' : '') + (appearance.corners === 'soft' ? ' pt-soft' : '');
    if (root.className !== className) root.className = className;
    if (settingsRoot.className !== className) settingsRoot.className = className;
    if (elements['appearance-labels'].checked !== appearance.labels) elements['appearance-labels'].checked = appearance.labels;
    setAttr(labelToggle, 'aria-pressed', String(appearance.labels));
    setAttr(labelToggle, 'aria-label', appearance.labels ? 'Hide button labels' : 'Show button labels');
    for (const choice of choiceList) setAttr(choice.node, 'aria-pressed', String(appearance[choice.field] === choice.value));
    if (!initial) {
      appearanceState = 'preview';
      if (save) {
        const saved = handlers.appearance({ ...appearance });
        if (saved === true) appearanceState = 'saved';
        setSettingsStatus(saved === true ? 'Saved' : saved === false ? 'Not saved · see error details' : 'Preview · not saved', saved === true ? 'saved' : saved === false ? 'error' : 'idle');
        return saved;
      }
    }
  }
  selectSettingsTab(settingsTabDraft, true); updateVisibility(); applyAppearance({}, true);
  return { root, elements, mount: viewport.mount, settingsOpen: settingsWindow.isOpen, dismissHints() { hints.dismiss('panel-hidden'); arranger.cancel(); settingsWindow.close(); }, tooltipReport: hints.report, settingsTab: () => activeSettingsTab, scrollReport: () => ({ layout: viewport.report(), height: scroll.clientHeight, contentHeight: scroll.scrollHeight, top: scroll.scrollTop, settings: settingsWindow.report() }), order: arranger.order,
    dispose() {
      viewport.destroy(); settingsWindow.destroy(); arranger.destroy(); hints.destroy(); focus.destroy();
      for (const [, field] of numberControlEntries) field.destroy();
      removers.splice(0).forEach(remove => remove());
    },
    appearance: () => ({ ...appearance }), visibility: () => ({ ...visibility }),
    appearanceExport() {
      const raw = String(elements.buttonSize.value).trim(), value = Number(raw);
      if (!raw || !Number.isInteger(value) || value < 36 || value > 4096) throw new Error('Fix the main button height before copying appearance.');
      return { appearance: { ...appearance }, state: appearanceState };
    },
    appearanceCopyResult(text, error) {
      appearanceText.value = text || ''; appearanceText.hidden = !error || !text;
      setSettingsStatus(error ? 'Not copied: ' + String(error.message || error) + (text ? ' Select the JSON below.' : '') : 'Appearance copied · paste with Ctrl+V', error ? 'error' : 'saved');
    },
    values: () => ({ overwrite: elements.overwrite.checked, srgb: elements.srgb.checked, compression: String(compression.value), smartAreaBlurPercent: String(smartAreaBlurPercent.value), expandPx: String(expandPx.value) }),
    reportStatus(text) {
      const value = String(text || ''), state = /^Report not\b|^Not\b/i.test(value) ? 'error' : /^Report (?:copied|saved)\b/i.test(value) ? 'success' : 'idle';
      elements.reportStatus.textContent = value; elements.reportStatus.hidden = !value; elements.reportStatus.setAttribute('data-state', state);
      if (settingsWindow.isOpen()) setSettingsStatus(value, state === 'success' ? 'saved' : state);
    },
    status(text, state, needsExternal) {
      if (text !== statusText || state !== statusState) {
        statusText = text; statusState = state; elements.statusText.textContent = String(text).split('\n')[0];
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
      if (value) { hints.dismiss(); if (arranger.active) arranger.setActive(false); }
      setAttr(root, 'aria-busy', String(value));
      for (const id of disableControlIds) controls[id](value);
      for (const id of actionInputIds) if (elements[id].disabled !== value) elements[id].disabled = value;
      for (const id of actionResetIds) controls['reset-' + id](value);
      for (const [id, field] of numberControlEntries) { field.disable(value); if (sizeControls.includes(id)) { if (elements[id].disabled !== value) elements[id].disabled = value; controls['reset-' + id](value); } }
    }
  };
}
module.exports = { createPanel };
