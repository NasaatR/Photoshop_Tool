'use strict';
const { normalizeHexColor } = require('./preferences.js');
const { normalizeOrder } = require('./tool-order.js');
// Portable allowlist: no document, path, permission, account or window state.
const APPEARANCE_PRESETS = Object.freeze([
  { id: 'compact-soft', label: 'Compact · Rounded', patch: { size: 'compact', corners: 'soft', labels: true } },
  { id: 'compact-square', label: 'Compact · Square', patch: { size: 'compact', corners: 'square', labels: true } },
  { id: 'compact-icons', label: 'Compact · Icons Only', patch: { size: 'compact', corners: 'soft', labels: false } },
  { id: 'roomy-labels', label: 'Roomy · Labels', patch: { size: 'roomy', corners: 'soft', labels: true } },
  { id: 'roomy-icons', label: 'Roomy · Icons Only', patch: { size: 'roomy', corners: 'soft', labels: false } },
  { id: 'toolbar-36', label: 'Minimal · 36 px', patch: { size: 'compact', corners: 'square', labels: false, buttonSize: 36 } }
]);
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
  if (!appearance || typeof appearance !== 'object') throw new Error('Appearance settings are missing.');
  const { labels, size, corners, theme, buttonSize } = appearance;
  if (typeof labels !== 'boolean' || !['compact', 'roomy'].includes(size) || !['square', 'soft'].includes(corners) || !['host', 'dark', 'light'].includes(theme)) throw new Error('Appearance contains an unsupported value.');
  if (buttonSize !== undefined && (!Number.isInteger(buttonSize) || buttonSize < 36 || buttonSize > 4096)) throw new Error('Main button height must be a whole number from 36 to 4096 px.');
  let accentColor;
  if (appearance.accentColor !== undefined) {
    accentColor = normalizeHexColor(appearance.accentColor);
    if (accentColor === null) throw new Error('Accent color must be a valid #RRGGBB hex color or monochrome.');
  }
  return { labels, size, corners, theme, ...(buttonSize === undefined ? {} : { buttonSize }), ...(accentColor ? { accentColor } : {}) };
}
function appearanceSnapshot(product, { appearance, state }) {
  const overrides = validateAppearance(appearance);
  const { size, labels, buttonSize } = overrides;
  return { product: product.name, version: product.version, schema: 1, scope: 'local', snapshot: 'current-preview', persistence: state === 'saved' ? 'saved' : 'unsaved',
    units: { buttonSize: 'px', mainButtonHeight: 'px', compactButtonSize: 'px' }, appearance: overrides,
    effective: { mainButtonHeight: (buttonSize ?? (size === 'roomy' ? 48 : 40)) + (labels ? 30 : 0), compactButtonSize: labels ? (size === 'roomy' ? 62 : 56) : (size === 'roomy' ? 36 : 32) } };
}
function settingsSnapshot(product, { appearance, actions, visibility, order, state, snapshotKind = 'current-preview' }) {
  const cleanAppearance = validateAppearance(appearance);
  const cleanActions = {};
  if (actions && typeof actions === 'object') {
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
  const cleanVisibility = {};
  if (visibility && typeof visibility === 'object') {
    for (const [key, value] of Object.entries(visibility)) if (/^[a-z][a-z0-9.-]+$/.test(key) && typeof value === 'boolean') cleanVisibility[key] = value;
  }
  return {
    product: product.name, version: product.version, schema: 1, kind: 'settings', scope: 'local', snapshot: snapshotKind,
    persistence: state === 'saved' ? 'saved' : 'unsaved',
    units: { buttonSize: 'px', expandPx: 'px', contractPx: 'px', smartAreaBlurPercent: '%', compression: 'level' },
    appearance: cleanAppearance,
    ...(Object.keys(cleanActions).length ? { actions: cleanActions } : {}),
    ...(Object.keys(cleanVisibility).length ? { visibility: cleanVisibility } : {}),
    ...(Array.isArray(order) && order.length ? { order: normalizeOrder(order) } : {})
  };
}
function parseSettingsImport(rawText, productName = 'Photoshop Tool') {
  const text = String(rawText == null ? '' : rawText).trim();
  if (!text) throw new Error('Paste a settings JSON snapshot first.');
  let data;
  try { data = JSON.parse(text); } catch (_) { throw new Error('Settings snapshot is not valid JSON.'); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Settings snapshot must be a JSON object.');
  if (data.product !== undefined && data.product !== productName) throw new Error('Snapshot belongs to a different product.');
  if (data.schema !== undefined && data.schema !== 1) throw new Error('Unsupported settings snapshot schema.');
  if (data.units && typeof data.units === 'object') {
    if (data.units.buttonSize && data.units.buttonSize !== 'px') throw new Error('Unsupported buttonSize unit: expected px.');
    if (data.units.expandPx && data.units.expandPx !== 'px') throw new Error('Unsupported expandPx unit: expected px.');
    if (data.units.contractPx && data.units.contractPx !== 'px') throw new Error('Unsupported contractPx unit: expected px.');
    if (data.units.smartAreaBlurPercent && data.units.smartAreaBlurPercent !== '%') throw new Error('Unsupported smartAreaBlurPercent unit: expected %.');
  }
  const result = {};
  const rawAppearance = data.appearance && typeof data.appearance === 'object' ? data.appearance : (data.size || data.theme || data.corners || typeof data.labels === 'boolean' ? data : null);
  if (rawAppearance) {
    const candidate = { labels: rawAppearance.labels ?? true, size: rawAppearance.size ?? 'compact', corners: rawAppearance.corners ?? 'soft', theme: rawAppearance.theme ?? 'host',
      ...(rawAppearance.buttonSize !== undefined ? { buttonSize: rawAppearance.buttonSize } : {}),
      ...(rawAppearance.accentColor !== undefined ? { accentColor: rawAppearance.accentColor } : {}) };
    result.appearance = validateAppearance(candidate);
  }
  if (data.actions && typeof data.actions === 'object') {
    const a = {};
    if (data.actions.expandPx !== undefined) {
      if (!Number.isInteger(data.actions.expandPx) || data.actions.expandPx < 1 || data.actions.expandPx > 500) throw new Error('Expand Selection must be a whole number from 1 to 500 px.');
      a.expandPx = data.actions.expandPx;
    }
    if (data.actions.contractPx !== undefined) {
      if (!Number.isInteger(data.actions.contractPx) || data.actions.contractPx < 1 || data.actions.contractPx > 500) throw new Error('Contract Selection must be a whole number from 1 to 500 px.');
      a.contractPx = data.actions.contractPx;
    }
    if (data.actions.smartAreaBlurPercent !== undefined) {
      if (typeof data.actions.smartAreaBlurPercent !== 'number' || !Number.isFinite(data.actions.smartAreaBlurPercent) || data.actions.smartAreaBlurPercent < 0 || data.actions.smartAreaBlurPercent > 100) throw new Error('Smart Area edge blur must be from 0 to 100%.');
      a.smartAreaBlurPercent = data.actions.smartAreaBlurPercent;
    }
    if (data.actions.overwrite !== undefined) {
      if (typeof data.actions.overwrite !== 'boolean') throw new Error('Replace existing PNG must be true or false.');
      a.overwrite = data.actions.overwrite;
    }
    if (data.actions.conflictMode !== undefined) {
      if (!['replace', 'number', 'stop'].includes(data.actions.conflictMode)) throw new Error('Unsupported PNG conflict mode.');
      a.conflictMode = data.actions.conflictMode;
      a.overwrite = data.actions.conflictMode === 'replace';
    }
    if (data.actions.srgb !== undefined) {
      if (typeof data.actions.srgb !== 'boolean') throw new Error('Convert copy to sRGB must be true or false.');
      a.srgb = data.actions.srgb;
    }
    if (data.actions.compression !== undefined) {
      if (!Number.isInteger(data.actions.compression) || data.actions.compression < 0 || data.actions.compression > 9) throw new Error('Compression must be a whole number from 0 to 9.');
      a.compression = data.actions.compression;
    }
    if (Object.keys(a).length) result.actions = a;
  }
  if (data.visibility && typeof data.visibility === 'object' && !Array.isArray(data.visibility)) {
    const v = {};
    for (const [id, flag] of Object.entries(data.visibility)) {
      if (!/^[a-z][a-z0-9.-]+$/.test(id) || typeof flag !== 'boolean') throw new Error('Invalid visibility entry for tool: ' + id);
      v[id] = flag;
    }
    result.visibility = v;
  }
  if (data.order !== undefined) {
    if (!Array.isArray(data.order)) throw new Error('Tool order must be an array of tool IDs.');
    result.order = normalizeOrder(data.order);
  }
  if (!result.appearance && !result.actions && !result.visibility && !result.order) throw new Error('Snapshot contains no supported settings fields.');
  return result;
}
module.exports = { APPEARANCE_PRESETS, matchAppearancePreset, validateAppearance, appearanceSnapshot, settingsSnapshot, parseSettingsImport };
