'use strict';
const { normalizeOrder } = require('./tool-order.js');
const { normalizeColor, hexToRgb, rgbToHex } = require('./color.js');
const EXPORT_KEY = 'pngrelay.settings.v1';
const APPEARANCE_KEY = 'pngrelay.appearance.v1';
const TOOLS_KEY = 'photoshoptool.tools.v1';
const COPY_BUTTON_KEY = 'photoshoptool.copyButton.v1';
const DESIGN_KEY = 'photoshoptool.designRefresh.v1';
const ORDER_KEY = 'photoshoptool.order.v1';
const SMART_AREA_KEY = 'photoshoptool.smartArea.v2';
const PROOF_KEY = 'photoshoptool.proof.v1';
const SELECTION_KEY = 'photoshoptool.selection.v1';
const SETTINGS_TAB_KEY = 'photoshoptool.settingsTab.v1';
const DEFAULTS_KEY = 'photoshoptool.defaults.v1';
const LAST_TOOL_KEY = 'photoshoptool.lastTool.v1';
const { MASK_DEFAULTS, MASK_FIELDS, DEFAULT_BATCH, readMaskDraft, readBatchDraft } = require('./review-options.js');
const MASK_KEY = 'photoshoptool.editMask.v1';
const BATCH_KEY = 'photoshoptool.reviewBatch.v1';
const DEFAULT_EDGE = 1600;
function readProofDraft(draft = {}) {
  const edge = Number(draft.proofEdgePx === undefined ? DEFAULT_EDGE : draft.proofEdgePx);
  if (!Number.isInteger(edge) || edge < 64 || edge > 8192) throw new Error('Review PNG long edge must be a whole number from 64 to 8192 px.');
  return { proofEdgePx: edge };
}
const FACTORY_APPEARANCE = Object.freeze({ schema: 1, labels: true, size: 'compact', corners: 'soft', theme: 'host' });
const FACTORY_ACTIONS = Object.freeze({ ...MASK_DEFAULTS, reviewEdges: DEFAULT_BATCH, proofEdgePx: DEFAULT_EDGE, expandPx: 8, contractPx: 8, smartAreaBlurPercent: 5, overwrite: true, srgb: false, compression: 6 });
function normalizeHexColor(value) {
  if (value != null && typeof value !== 'string') return null;
  const hex = normalizeColor(value);
  if (!hex) return hex;
  // Accept pre-3.2 accents but never emit a chromatic UI token.
  const { r, g, b } = hexToRgb(hex);
  const tone = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
  return rgbToHex(tone, tone, tone);
}
function normalizeSelection(raw) {
  const r = raw && raw.schema === 1 ? raw : {};
  const expandPx = Number.isInteger(r.expandPx) && r.expandPx >= 1 && r.expandPx <= 500 ? r.expandPx : 8;
  const contractPx = Number.isInteger(r.contractPx) && r.contractPx >= 1 && r.contractPx <= 500 ? r.contractPx : undefined;
  return { schema: 1, expandPx, ...(contractPx === undefined ? {} : { contractPx }) };
}
function selectionContractPx(raw) {
  return Number.isInteger(raw && raw.contractPx) && raw.contractPx >= 1 && raw.contractPx <= 500 ? raw.contractPx : 8;
}
function readSelectionDraft(draft) {
  const raw = draft.expandPx == null ? '8' : String(draft.expandPx), expandPx = Number(raw);
  if (!raw.trim() || !Number.isInteger(expandPx) || expandPx < 1 || expandPx > 500) throw new Error('Expand Selection must be a whole number from 1 to 500 px.');
  return { expandPx };
}
function readContractDraft(draft) {
  const raw = draft.contractPx == null ? '8' : String(draft.contractPx), contractPx = Number(raw);
  if (!raw.trim() || !Number.isInteger(contractPx) || contractPx < 1 || contractPx > 500) throw new Error('Contract Selection must be a whole number from 1 to 500 px.');
  return { contractPx };
}
function normalizeSmartArea(raw) {
  const r = raw && raw.schema === 2 ? raw : {};
  const legacyZero = raw && raw.schema === 1 && raw.feather === 0;
  return { schema: 2, blurPercent: typeof r.blurPercent === 'number' && Number.isFinite(r.blurPercent) && r.blurPercent >= 0 && r.blurPercent <= 100 ? r.blurPercent : legacyZero ? 0 : 5 };
}
function readSmartAreaValue(draft) {
  const raw = draft.smartAreaBlurPercent == null ? '5' : String(draft.smartAreaBlurPercent), parsed = Number(raw);
  if (!raw.trim() || !Number.isFinite(parsed) || parsed < 0 || parsed > 100) throw new Error('Smart Area edge blur must be from 0 to 100%.');
  return { schema: 2, blurPercent: parsed === 0 ? 0 : parsed };
}
function readSmartAreaDraft(draft) { return { ...readExportDraft(draft), maskBlurPercent: readSmartAreaValue(draft).blurPercent }; }
function normalizeExport(raw) {
  const r = raw && raw.schema === 1 ? raw : {};
  const conflictMode = r.conflictMode === 'number' ? 'number' : r.conflictMode === 'stop' || r.overwrite === false ? 'stop' : 'replace';
  const overwrite = conflictMode === 'replace' && r.overwrite !== false;
  return { schema: 1, overwrite, srgb: r.srgb === true,
    compression: Number.isInteger(r.compression) && r.compression >= 0 && r.compression <= 9 ? r.compression : 6,
    ...(conflictMode === 'number' ? { conflictMode: 'number' } : {}) };
}
function normalizeAppearance(raw) {
  const r = raw && raw.schema === 1 ? raw : {};
  const accentColor = normalizeHexColor(r.accentColor);
  return { schema: 1, labels: r.labels === true, size: r.size === 'roomy' ? 'roomy' : 'compact',
    corners: r.corners === 'soft' ? 'soft' : 'square', theme: ['host', 'dark', 'light'].includes(r.theme) ? r.theme : 'host',
    ...(r.reduceMotion === true ? { reduceMotion: true } : {}),
    ...(Number.isInteger(r.buttonSize) && r.buttonSize >= 36 && r.buttonSize <= 4096 ? { buttonSize: r.buttonSize } : {}),
    ...(typeof accentColor === 'string' ? { accentColor } : {}) };
}
function normalizeDefaults(raw) {
  const r = raw && raw.schema === 1 ? raw : null;
  if (!r) return { schema: 1, custom: false, appearance: { ...FACTORY_APPEARANCE }, actions: { ...FACTORY_ACTIONS } };
  const a = r.appearance && typeof r.appearance === 'object' ? normalizeAppearance({ schema: 1, ...FACTORY_APPEARANCE, ...r.appearance }) : { ...FACTORY_APPEARANCE };
  const act = r.actions && typeof r.actions === 'object' ? r.actions : {};
  const exp = normalizeExport({ schema: 1, ...act });
  const expandPx = Number.isInteger(act.expandPx) && act.expandPx >= 1 && act.expandPx <= 500 ? act.expandPx : FACTORY_ACTIONS.expandPx;
  const contractPx = Number.isInteger(act.contractPx) && act.contractPx >= 1 && act.contractPx <= 500 ? act.contractPx : FACTORY_ACTIONS.contractPx;
  const smartAreaBlurPercent = typeof act.smartAreaBlurPercent === 'number' && Number.isFinite(act.smartAreaBlurPercent) && act.smartAreaBlurPercent >= 0 && act.smartAreaBlurPercent <= 100 ? act.smartAreaBlurPercent : FACTORY_ACTIONS.smartAreaBlurPercent;
  const proofEdgePx = Number.isInteger(act.proofEdgePx) && act.proofEdgePx >= 64 && act.proofEdgePx <= 8192 ? act.proofEdgePx : DEFAULT_EDGE;
  let mask = MASK_DEFAULTS, batch = { reviewEdges: DEFAULT_BATCH };
  try { mask = readMaskDraft(act); } catch (_) {}
  try { batch = readBatchDraft(act); } catch (_) {}
  return { schema: 1, custom: true, appearance: a,
    actions: { ...mask, ...batch, proofEdgePx, expandPx, contractPx, smartAreaBlurPercent, overwrite: exp.overwrite, ...(exp.conflictMode ? { conflictMode: exp.conflictMode } : {}), srgb: exp.srgb, compression: exp.compression } };
}
function readExportDraft(draft) {
  const raw = String(draft.compression), parsed = Number(raw);
  if (!raw.trim() || !Number.isInteger(parsed) || parsed < 0 || parsed > 9) throw new Error('Compression must be a whole number from 0 to 9.');
  const compression = parsed === 0 ? 0 : parsed;
  const conflictMode = draft.conflictMode === 'number' ? 'number' : draft.conflictMode === 'stop' ? 'stop' : draft.overwrite === false ? 'stop' : 'replace';
  return normalizeExport({ schema: 1, overwrite: conflictMode === 'replace', conflictMode: conflictMode === 'number' ? 'number' : undefined, srgb: draft.srgb, compression });
}
function createPreferences(storage) {
  const problems = [];
  function read(key, fallback) { try { return JSON.parse(storage.getItem(key) || 'null'); } catch (_) { if (problems.length < 6) problems.push('Stored preference could not be read: ' + key); return fallback; } }
  function readGroup(key, parse) {
    const raw = read(key);
    try { return parse(raw && raw.schema === 1 ? raw : {}); }
    catch (_) { if (problems.length < 6) problems.push('Stored preference is invalid: ' + key); return parse(); }
  }
  function saveGroup(key, next) {
    storage.setItem(key, JSON.stringify({ schema: 1, ...next }));
    return next;
  }
  return {
    mask: () => readGroup(MASK_KEY, readMaskDraft),
    saveMask: value => saveGroup(MASK_KEY, readMaskDraft(value)),
    batch: () => readGroup(BATCH_KEY, readBatchDraft),
    saveBatch: value => saveGroup(BATCH_KEY, readBatchDraft(value)),
    problems: () => problems.slice(),
    importSettings: bundle => importSettings(storage, bundle),
    settingsTab() { const id = read(SETTINGS_TAB_KEY); return ['view', 'tools', 'export', 'help'].includes(id) ? id : 'export'; },
    saveSettingsTab(id) { if (!['view', 'tools', 'export', 'help'].includes(id)) throw new Error('Unknown settings section.'); storage.setItem(SETTINGS_TAB_KEY, JSON.stringify(id)); return id; },
    lastTool() { const id = read(LAST_TOOL_KEY); return typeof id === 'string' && /^[a-z][a-z0-9.-]+$/.test(id) ? id : null; },
    saveLastTool(id) { if (typeof id !== 'string' || !/^[a-z][a-z0-9.-]+$/.test(id)) return null; storage.setItem(LAST_TOOL_KEY, JSON.stringify(id)); return id; },
    defaults: () => normalizeDefaults(read(DEFAULTS_KEY)),
    saveDefaults(value) { const next = normalizeDefaults({ schema: 1, ...value }); storage.setItem(DEFAULTS_KEY, JSON.stringify({ schema: 1, appearance: next.appearance, actions: next.actions })); return next; },
    clearDefaults() { if (typeof storage.removeItem === 'function') storage.removeItem(DEFAULTS_KEY); else storage.setItem(DEFAULTS_KEY, 'null'); return normalizeDefaults(null); },
    export: () => normalizeExport(read(EXPORT_KEY)), appearance: () => normalizeAppearance(read(APPEARANCE_KEY)),
    smartArea: () => normalizeSmartArea(read(SMART_AREA_KEY) ?? read('photoshoptool.smartArea.v1')),
    proof() {
      const raw = read(PROOF_KEY);
      try { return readProofDraft(raw && raw.schema === 1 ? raw : {}); }
      catch (_) { return { proofEdgePx: DEFAULT_EDGE }; }
    },
    saveProof(value) { const next = readProofDraft(value); storage.setItem(PROOF_KEY, JSON.stringify({ schema: 1, ...next })); return next; },
    selection: () => normalizeSelection(read(SELECTION_KEY)),
    saveSelection(value) { const next = normalizeSelection(value); storage.setItem(SELECTION_KEY, JSON.stringify(next)); return next; },
    saveSmartArea(value) { const next = normalizeSmartArea(value); storage.setItem(SMART_AREA_KEY, JSON.stringify(next)); return next; },
    order() { const raw = read(ORDER_KEY); return raw && raw.schema === 1 ? normalizeOrder(raw.ids) : []; },
    saveOrder(value) { const next = normalizeOrder(value); storage.setItem(ORDER_KEY, JSON.stringify({ schema: 1, ids: next })); return next; },
    saveExport(value) { const next = normalizeExport(value); storage.setItem(EXPORT_KEY, JSON.stringify(next)); return next; },
    saveAppearance(value) { const next = normalizeAppearance(value); storage.setItem(APPEARANCE_KEY, JSON.stringify(next)); return next; },
    refreshAppearance(value) {
      if (read(DESIGN_KEY) === 1) return value;
      const next = { ...value, corners: 'soft', labels: true };
      try { storage.setItem(APPEARANCE_KEY, JSON.stringify(next)); storage.setItem(DESIGN_KEY, '1'); }
      catch (_) { problems.push('Updated appearance could not be saved.'); }
      return next;
    },
    visibility() { const r = read(TOOLS_KEY); return r && r.schema === 1 && r.visible && typeof r.visible === 'object' ? { ...r.visible } : {}; },
    exposeCopyButton(visible) {
      if (read(COPY_BUTTON_KEY) === 1) return visible;
      const next = { ...visible, 'png.copy-only': true };
      try { storage.setItem(TOOLS_KEY, JSON.stringify({ schema: 1, visible: next })); storage.setItem(COPY_BUTTON_KEY, '1'); }
      catch (_) { problems.push('Copy button visibility could not be saved.'); }
      return next;
    },
    saveVisibility(visible) { const next = {}; for (const [id, value] of Object.entries(visible)) if (typeof value === 'boolean') next[id] = value; storage.setItem(TOOLS_KEY, JSON.stringify({ schema: 1, visible: next })); return next; }
  };
}
// Build every value first, then journal only affected preference keys. A quota
// failure on the last write must not leave the first groups silently changed.
function importSettings(storage, bundle) {
  const staged = new Map(), original = new Map(), written = [];
  const read = key => {
    if (!original.has(key)) original.set(key, storage.getItem(key));
    return original.get(key);
  };
  const draft = createPreferences({ getItem: read, setItem(key, value) { read(key); staged.set(key, value); } });
  if (bundle.appearance) draft.saveAppearance({ ...bundle.appearance, schema: 1 });
  if (bundle.visibility) draft.saveVisibility(bundle.visibility);
  if (bundle.order) draft.saveOrder(bundle.order);
  const a = bundle.actions || {};
  if (a.expandPx !== undefined || a.contractPx !== undefined) {
    const selection = draft.selection();
    if (a.expandPx !== undefined) Object.assign(selection, readSelectionDraft(a));
    if (a.contractPx !== undefined) Object.assign(selection, readContractDraft(a));
    draft.saveSelection(selection);
  }
  if (a.smartAreaBlurPercent !== undefined) draft.saveSmartArea(readSmartAreaValue(a));
  if (MASK_FIELDS.some(key => a[key] !== undefined)) draft.saveMask({ ...draft.mask(), ...a });
  if (a.reviewEdges !== undefined) draft.saveBatch(a);
  if (a.proofEdgePx !== undefined) draft.saveProof(a);
  if (['overwrite', 'conflictMode', 'srgb', 'compression'].some(key => a[key] !== undefined)) {
    const next = { ...draft.export(), ...a };
    if (a.overwrite !== undefined && a.conflictMode === undefined) delete next.conflictMode;
    draft.saveExport(readExportDraft(next));
  }
  const defaults = bundle.defaults ? draft.saveDefaults(bundle.defaults) : null;
  if (bundle.clearDefaults) { read(DEFAULTS_KEY); staged.set(DEFAULTS_KEY, null); }
  if (draft.problems().length) throw new Error('Stored settings could not be read. Import stopped.');
  const write = (key, value) => {
    if (value == null && typeof storage.removeItem === 'function') storage.removeItem(key);
    else storage.setItem(key, value == null ? 'null' : value);
  };
  try {
    for (const [key, value] of staged) {
      if (original.get(key) === value) continue;
      write(key, value);
      written.push(key);
    }
  } catch (cause) {
    let cleanupError;
    for (const key of written.reverse()) {
      try { write(key, original.get(key)); } catch (error) { cleanupError = error; }
    }
    const error = new Error(cleanupError ? 'Not saved · recovery incomplete. Check preferences before retrying.' : 'Not saved · previous settings retained. Check available storage.');
    error.cause = cause; error.cleanupError = cleanupError;
    throw error;
  }
  return defaults;
}
module.exports = { createPreferences, DEFAULT_EDGE, readProofDraft, FACTORY_APPEARANCE, FACTORY_ACTIONS, normalizeHexColor, normalizeExport, normalizeAppearance, normalizeDefaults, readExportDraft, normalizeSmartArea, readSmartAreaDraft, readSmartAreaValue, normalizeSelection, selectionContractPx, readSelectionDraft, readContractDraft };
