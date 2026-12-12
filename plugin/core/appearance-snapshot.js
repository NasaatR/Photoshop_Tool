'use strict';
const { normalizeHexColor, readProofDraft, FACTORY_APPEARANCE } = require('./preferences.js');
const { MASK_FIELDS, readMaskDraft, readBatchDraft } = require('./review-options.js');
const { validID, normalizeOrder } = require('./tool-order.js');
// Portable allowlist: no document, path, permission, account or window state.
const APPEARANCE_PRESETS = Object.freeze([
  { id: 'compact-soft', label: 'Compact · Rounded', patch: { size: 'compact', corners: 'soft', labels: true } },
  { id: 'compact-square', label: 'Compact · Square', patch: { size: 'compact', corners: 'square', labels: true } },
  { id: 'compact-icons', label: 'Compact · Icons Only', patch: { size: 'compact', corners: 'soft', labels: false } },
  { id: 'roomy-labels', label: 'Roomy · Labels', patch: { size: 'roomy', corners: 'soft', labels: true } },
  { id: 'roomy-icons', label: 'Roomy · Icons Only', patch: { size: 'roomy', corners: 'soft', labels: false } },
  { id: 'toolbar-36', label: 'Minimal · 36 px', patch: { size: 'compact', corners: 'square', labels: false, buttonSize: 36 } }
]);
const ACTION_PRESETS = Object.freeze([
  { id: 'balanced-replace', label: 'Balanced · Replace (Default)', patch: { expandPx: 8, contractPx: 8, smartAreaBlurPercent: 5, conflictMode: 'replace', overwrite: true, srgb: false, compression: 6 } },
  { id: 'iterative-numbered', label: 'Iterative · Numbered PNG', patch: { expandPx: 8, contractPx: 8, smartAreaBlurPercent: 5, conflictMode: 'number', overwrite: false, srgb: false, compression: 6 } },
  { id: 'web-srgb-small', label: 'Web · sRGB + Small', patch: { expandPx: 4, contractPx: 4, smartAreaBlurPercent: 3, conflictMode: 'number', overwrite: false, srgb: true, compression: 9 } },
  { id: 'archival-stop', label: 'Archival · Stop + Fast 0', patch: { expandPx: 16, contractPx: 16, smartAreaBlurPercent: 0, conflictMode: 'stop', overwrite: false, srgb: false, compression: 0 } }
]);
function conflictModeFrom(actions = {}) {
  return actions.conflictMode === 'number' ? 'number' : actions.conflictMode === 'stop' || actions.overwrite === false ? 'stop' : 'replace';
}
function matchActionPreset(actions) {
  if (!actions || typeof actions !== 'object') return 'custom';
  const expandPx = Number(actions.expandPx), contractPx = Number(actions.contractPx);
  const blur = Number(actions.smartAreaBlurPercent), compression = Number(actions.compression);
  const mode = conflictModeFrom(actions), srgb = actions.srgb === true;
  for (const preset of ACTION_PRESETS) {
    const p = preset.patch;
    if (expandPx === p.expandPx && contractPx === p.contractPx && blur === p.smartAreaBlurPercent && mode === p.conflictMode && srgb === p.srgb && compression === p.compression) return preset.id;
  }
  return 'custom';
}
function matchAppearancePreset(appearance) {
  for (const preset of APPEARANCE_PRESETS) {
    const p = preset.patch;
    const sizeMatch = appearance.size === p.size && appearance.corners === p.corners && appearance.labels === p.labels;
    const heightMatch = p.buttonSize === undefined ? appearance.buttonSize === undefined : appearance.buttonSize === p.buttonSize;
    if (sizeMatch && heightMatch) return preset.id;
  }
  return 'custom';
}
function validateAppearance(appearance) {
  if (!appearance || typeof appearance !== 'object' || Array.isArray(appearance)) throw new Error('Appearance settings are missing.');
  const { labels, size, corners, theme, buttonSize } = appearance;
  if (typeof labels !== 'boolean' || !['compact', 'roomy'].includes(size) || !['square', 'soft'].includes(corners) || !['host', 'dark', 'light'].includes(theme)) throw new Error('Appearance contains an unsupported value.');
  if (buttonSize !== undefined && (!Number.isInteger(buttonSize) || buttonSize < 36 || buttonSize > 4096)) throw new Error('Main button height must be a whole number from 36 to 4096 px.');
  if (appearance.reduceMotion !== undefined && typeof appearance.reduceMotion !== 'boolean') throw new Error('Reduce motion must be true or false.');
  let accentColor;
  if (appearance.accentColor !== undefined) {
    accentColor = normalizeHexColor(appearance.accentColor);
    if (accentColor === null) throw new Error('Accent color must be a valid #RRGGBB hex, rgb(), hsl(), or monochrome value.');
  }
  return { labels, size, corners, theme, ...(appearance.reduceMotion === undefined ? {} : { reduceMotion: appearance.reduceMotion }), ...(buttonSize === undefined ? {} : { buttonSize }), ...(accentColor ? { accentColor } : {}) };
}
function appearanceSnapshot(product, { appearance, state }) {
  const overrides = validateAppearance(appearance);
  const { size, labels, buttonSize } = overrides;
  return { product: product.name, version: product.version, schema: 1, scope: 'local', snapshot: 'current-preview', persistence: state === 'saved' ? 'saved' : 'unsaved',
    units: { buttonSize: 'px', mainButtonHeight: 'px', compactButtonSize: 'px' }, appearance: overrides,
    effective: { mainButtonHeight: (buttonSize ?? (size === 'roomy' ? 48 : 40)) + (labels ? 30 : 0), compactButtonSize: labels ? (size === 'roomy' ? 62 : 56) : (size === 'roomy' ? 36 : 32) } };
}
function validateActions(actions) {
  const cleanActions = {};
  if (actions && typeof actions === 'object') {
    if (actions.reviewEdges !== undefined) Object.assign(cleanActions, readBatchDraft(actions));
    for (const key of MASK_FIELDS) {
      if (actions[key] === undefined) continue;
      if (typeof actions[key] !== 'number') throw new Error('Mask settings must be numbers.');
      cleanActions[key] = readMaskDraft({ [key]: actions[key] })[key];
    }
    if (actions.proofEdgePx !== undefined) {
      if (!Number.isInteger(actions.proofEdgePx)) throw new Error('Review PNG size must be an integer.');
      Object.assign(cleanActions, readProofDraft(actions));
    }
    if (actions.expandPx !== undefined) {
      if (!Number.isInteger(actions.expandPx) || actions.expandPx < 1 || actions.expandPx > 500) throw new Error('Expand Selection must be a whole number from 1 to 500 px.');
      cleanActions.expandPx = actions.expandPx;
    }
    if (actions.contractPx !== undefined) {
      if (!Number.isInteger(actions.contractPx) || actions.contractPx < 1 || actions.contractPx > 500) throw new Error('Contract Selection must be a whole number from 1 to 500 px.');
      cleanActions.contractPx = actions.contractPx;
    }
    if (actions.smartAreaBlurPercent !== undefined) {
      if (typeof actions.smartAreaBlurPercent !== 'number' || !Number.isFinite(actions.smartAreaBlurPercent) || actions.smartAreaBlurPercent < 0 || actions.smartAreaBlurPercent > 100) throw new Error('Smart Area edge blur must be from 0 to 100%.');
      cleanActions.smartAreaBlurPercent = actions.smartAreaBlurPercent;
    }
    if (actions.overwrite !== undefined) {
      if (typeof actions.overwrite !== 'boolean') throw new Error('Replace existing PNG must be true or false.');
      cleanActions.overwrite = actions.overwrite;
    }
    if (actions.conflictMode !== undefined) {
      if (!['replace', 'number', 'stop'].includes(actions.conflictMode)) throw new Error('Unsupported PNG conflict mode.');
      cleanActions.conflictMode = actions.conflictMode;
      if (actions.overwrite !== undefined && actions.overwrite !== (actions.conflictMode === 'replace')) throw new Error('Conflicting PNG overwrite and conflictMode settings.');
      cleanActions.overwrite = actions.conflictMode === 'replace';
    }
    if (actions.srgb !== undefined) {
      if (typeof actions.srgb !== 'boolean') throw new Error('Convert copy to sRGB must be true or false.');
      cleanActions.srgb = actions.srgb;
    }
    if (actions.compression !== undefined) {
      if (!Number.isInteger(actions.compression) || actions.compression < 0 || actions.compression > 9) throw new Error('Compression must be a whole number from 0 to 9.');
      cleanActions.compression = actions.compression;
    }
  }
  return cleanActions;
}
function settingsSnapshot(product, { appearance, actions, visibility, order, state, snapshotKind = 'current-preview' }) {
  const cleanAppearance = validateAppearance(appearance);
  const cleanActions = validateActions(actions);
  const cleanVisibility = {};
  if (visibility && typeof visibility === 'object') {
    for (const [key, value] of Object.entries(visibility)) if (validID(key) && typeof value === 'boolean') cleanVisibility[key] = value;
  }
  return {
    product: product.name, version: product.version, schema: 1, kind: 'settings', scope: 'local', snapshot: snapshotKind,
    persistence: state === 'saved' ? 'saved' : 'unsaved',
    units: { ...units },
    appearance: cleanAppearance,
    ...(Object.keys(cleanActions).length ? { actions: cleanActions } : {}),
    ...(visibility && typeof visibility === 'object' ? { visibility: cleanVisibility } : {}),
    ...(Array.isArray(order) ? { order: normalizeOrder(order) } : {})
  };
}
const appearanceKeys = ['theme', 'size', 'corners', 'labels', 'buttonSize', 'accentColor', 'reduceMotion'];
const units = { maskThreshold: 'level', maskExpandPx: 'px', maskFeatherPx: 'px', reviewEdges: 'px', buttonSize: 'px', expandPx: 'px', contractPx: 'px', proofEdgePx: 'px', smartAreaBlurPercent: '%', compression: 'level' };
function parseSettingsImport(rawText, productName = 'Photoshop Tool', current = FACTORY_APPEARANCE) {
  const text = String(rawText == null ? '' : rawText).trim();
  if (!text) throw new Error('Paste a settings JSON snapshot first.');
  if (text.length > 65536) throw new Error('Snapshot exceeds 65,536 characters.');
  let data;
  try { data = JSON.parse(text); } catch (_) { throw new Error('Settings snapshot is not valid JSON.'); }
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  if (!object(data)) throw new Error('Settings snapshot must be a JSON object.');
  if (data.product !== undefined && data.product !== productName) throw new Error('Snapshot belongs to a different product.');
  if (data.schema !== undefined && data.schema !== 1) throw new Error('Unsupported settings snapshot schema.');
  if (data.scope !== undefined && data.scope !== 'local') throw new Error('Unsupported snapshot scope.');
  if (data.kind !== undefined && !['settings', 'appearance'].includes(data.kind)) throw new Error('Unsupported snapshot kind.');
  for (const key of ['appearance', 'actions', 'visibility', 'units']) {
    if (data[key] !== undefined && !object(data[key])) throw new Error(key + ' must be a JSON object.');
  }
  for (const [key, unit] of Object.entries(units)) {
    if (data.units && data.units[key] !== undefined && data.units[key] !== unit) throw new Error('Unsupported ' + key + ' unit. Expected ' + unit + '.');
  }
  const result = {}, raw = data.appearance || data;
  const keys = appearanceKeys.filter(key => raw[key] !== undefined);
  if (data.appearance && !keys.length) throw new Error('No supported appearance values.');
  if (keys.length) {
    // A complete preview clears omitted overrides. A manual patch like
    // {"theme":"light"} must keep the user's layout and exact height.
    const complete = ['labels', 'size', 'corners', 'theme'].every(k => keys.includes(k));
    const candidate = complete ? {} : { ...current };
    for (const key of keys) candidate[key] = raw[key];
    result.appearance = validateAppearance(candidate);
  }
  if (data.actions) {
    const actions = validateActions(data.actions);
    if (!Object.keys(actions).length) throw new Error('No supported action values.');
    result.actions = actions;
  }
  if (data.visibility) {
    const entries = Object.entries(data.visibility);
    if (entries.length > 200 || entries.some(([id, flag]) => !validID(id) || typeof flag !== 'boolean')) throw new Error('Invalid button visibility list.');
    result.visibility = Object.fromEntries(entries);
  }
  if (data.order !== undefined) {
    if (!Array.isArray(data.order) || data.order.length > 200 || !data.order.every(validID) || new Set(data.order).size !== data.order.length) throw new Error('Tool order must contain unique tool IDs.');
    result.order = data.order.slice();
  }
  if (!Object.keys(result).length) throw new Error('Snapshot contains no supported settings fields.');
  return result;
}
function summarizeSettingsImport(parsed, current = {}) {
  const items = [];
  let count = 0;
  const fmt = val => val === undefined ? 'default' : val === '' ? 'none' : String(val);
  if (parsed.appearance) {
    const cur = current.appearance || {}, diffs = [];
    for (const key of appearanceKeys) {
      const next = parsed.appearance[key];
      if (cur[key] !== next) { diffs.push(key + ' ' + fmt(cur[key]) + ' -> ' + fmt(next)); count++; }
    }
    if (diffs.length) items.push('Appearance: ' + diffs.join(', '));
  }
  if (parsed.actions) {
    const cur = current.actions || {}, diffs = [];
    const nextMode = parsed.actions.conflictMode !== undefined || parsed.actions.overwrite !== undefined ? conflictModeFrom(parsed.actions) : undefined;
    const curMode = conflictModeFrom(cur);
    if (nextMode !== undefined && nextMode !== curMode) { diffs.push('conflictMode ' + curMode + ' -> ' + nextMode); count++; }
    for (const key of [...MASK_FIELDS, 'reviewEdges', 'expandPx', 'contractPx', 'smartAreaBlurPercent', 'srgb', 'compression', 'proofEdgePx']) {
      if (parsed.actions[key] !== undefined && JSON.stringify(cur[key]) !== JSON.stringify(parsed.actions[key])) {
        diffs.push(key + ' ' + fmt(cur[key]) + ' -> ' + fmt(parsed.actions[key])); count++;
      }
    }
    if (diffs.length) items.push('Actions: ' + diffs.join(', '));
  }
  if (parsed.visibility) {
    const mode = current.visibilityMode === 'replace' ? 'replace' : 'merge';
    const curVis = current.visibility || {}, tools = Array.isArray(current.tools) ? current.tools : [];
    let changed = 0;
    if (tools.length) {
      for (const tool of tools) {
        const before = typeof curVis[tool.id] === 'boolean' ? curVis[tool.id] : tool.defaultVisible !== false;
        const after = Object.prototype.hasOwnProperty.call(parsed.visibility, tool.id)
          ? parsed.visibility[tool.id]
          : (mode === 'replace' ? tool.defaultVisible !== false : before);
        if (before !== after) changed++;
      }
    } else {
      for (const [id, flag] of Object.entries(parsed.visibility)) if (curVis[id] !== flag) changed++;
    }
    if (changed > 0) { count += changed; items.push('Buttons (' + mode + '): ' + changed + (changed === 1 ? ' change' : ' changes')); }
  }
  if (parsed.order) {
    const curOrder = Array.isArray(current.order) ? current.order : [];
    const same = curOrder.length === parsed.order.length && curOrder.every((id, i) => id === parsed.order[i]);
    if (!same) { count++; items.push('Order: ' + parsed.order.length + ' tools'); }
  }
  return { count, items, summary: items.length ? items.join('\n') : 'No changes from current settings.' };
}
module.exports = { APPEARANCE_PRESETS, ACTION_PRESETS, matchAppearancePreset, matchActionPreset, validateAppearance, appearanceSnapshot, settingsSnapshot, parseSettingsImport, summarizeSettingsImport };
