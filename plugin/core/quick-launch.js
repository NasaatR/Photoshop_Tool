'use strict';
// Only canonical registry options are retained. Never serialize the panel draft,
// operation result, native IDs, filenames, documents or user-entered search text.
const KEY = 'photoshoptool.quickLaunch.v1';
const MAX_PINS = 32;
function entryFor(tool, draft) {
  return { id: tool.id, options: tool.readOptions ? tool.readOptions(draft) : {} };
}
function entryKey(entry) { return entry.id + ':' + JSON.stringify(entry.options); }
function replayOptions(tool, entry) {
  if (!entry || entry.id !== tool.id || !entry.options || typeof entry.options !== 'object' ||
      Array.isArray(entry.options)) throw new Error('Invalid Quick Launch entry.');
  const raw = entry.options;
  const draft = tool.id === 'png.selection-smart' ? { ...raw, smartAreaBlurPercent: raw.maskBlurPercent } : raw;
  const clean = entryFor(tool, draft).options;
  // A malformed saved command must never fall back to a default Replace action.
  if (Object.keys(raw).length !== Object.keys(clean).length ||
      Object.keys(clean).some(k => JSON.stringify(raw[k]) !== JSON.stringify(clean[k]))) {
    throw new Error('Quick Launch parameters changed. Pin this command again.');
  }
  return clean;
}
function optionHint({ id, options: o }) {
  if (o.maskThreshold != null) return 'T' + o.maskThreshold + ' · +' + o.maskExpandPx + ' px · Feather ' + o.maskFeatherPx + ' px';
  if (o.proofEdgePx != null) return o.proofEdgePx + ' px';
  if (o.reviewEdges) return o.reviewEdges.join(' / ') + ' px';
  if (o.expandPx != null || o.contractPx != null) return (o.expandPx ?? o.contractPx) + ' px';
  if (id === 'png.copy-only') return o.srgb ? 'sRGB' : 'Source profile';
  if (o.compression != null) {
    const mode = o.conflictMode === 'number' ? 'Numbered' : o.overwrite ? 'Replace' : 'Stop';
    return [o.maskBlurPercent != null ? o.maskBlurPercent + '%' : '', mode, 'L' + o.compression, o.srgb ? 'sRGB' : ''].filter(Boolean).join(' · ');
  }
  return '';
}
function createLaunchHistory(tools, storage, report = () => {}) {
  const registry = new Map(tools.map(t => [t.id, t]));
  let recent = [], pins = [], dirty = false;
  function clean(entry) {
    const tool = entry && registry.get(entry.id);
    if (!tool) throw new Error('Unknown Quick Launch command.');
    const options = replayOptions(tool, entry);
    if (options.reviewEdges) Object.freeze(options.reviewEdges);
    return Object.freeze({ id: entry.id, options: Object.freeze(options) });
  }
  function load(entries, limit) {
    const result = new Map();
    if (Array.isArray(entries)) for (const raw of entries.slice(0, MAX_PINS * 2)) {
      try {
        const entry = clean(raw);
        result.set(entryKey(entry), entry);
        if (result.size === limit) break;
      } catch (_) { /* Ignore obsolete or invalid commands individually. */ }
    }
    return [...result.values()];
  }
  if (storage) try {
    const text = storage.getItem(KEY);
    const data = text && text.length <= 65536 && JSON.parse(text);
    if (data && data.schema === 1) {
      recent = load(data.recent, 3);
      pins = load(data.pins, MAX_PINS);
    }
  } catch (error) { report(error); }
  function save(nextPins) {
    if (storage) storage.setItem(KEY, JSON.stringify({ schema: 1, recent, pins: nextPins }));
    dirty = false;
  }
  const pinned = entry => pins.some(item => entryKey(item) === entryKey(entry));
  return {
    recent: () => recent.slice(), pins: () => pins.slice(), pinned,
    record(raw) {
      const entry = clean(raw), key = entryKey(entry);
      if (!dirty && recent.length && entryKey(recent[0]) === key) return;
      recent = [entry, ...recent.filter(item => entryKey(item) !== key)].slice(0, 3);
      try { save(pins); } catch (error) { dirty = true; report(error); }
    },
    toggle(raw) {
      const entry = clean(raw), remove = pinned(entry);
      if (!remove && pins.length >= MAX_PINS) throw new Error('Unpin a favorite first (32 maximum).');
      const next = remove ? pins.filter(p => entryKey(p) !== entryKey(entry)) : [entry, ...pins];
      save(next);
      pins = next;
      return !remove;
    }
  };
}
module.exports = { createLaunchHistory, entryFor, entryKey, optionHint, replayOptions };
