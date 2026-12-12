'use strict';
// The review and mask commands do not depend on any export/selection draft.
const REVIEW_PRESETS = Object.freeze([1200, 1600, 2048, 3840]);
const DEFAULT_BATCH = Object.freeze([1600]);
const MASK_DEFAULTS = Object.freeze({ maskThreshold: 12, maskExpandPx: 0, maskFeatherPx: 0 });
const MASK_FIELDS = Object.freeze(Object.keys(MASK_DEFAULTS));
function readBatchDraft({ reviewEdges = DEFAULT_BATCH } = {}) {
  if (!Array.isArray(reviewEdges) || !reviewEdges.length || reviewEdges.length > REVIEW_PRESETS.length ||
      new Set(reviewEdges).size !== reviewEdges.length || !Array.from(reviewEdges).every(n => REVIEW_PRESETS.includes(n))) {
    throw new Error('Choose one or more different Review PNG sizes (1200, 1600, 2048 or 3840 px).');
  }
  return { reviewEdges: REVIEW_PRESETS.filter(n => reviewEdges.includes(n)) };
}
function readMaskDraft(draft = {}) {
  const values = {};
  for (const key of MASK_FIELDS) {
    const raw = draft[key] === undefined ? MASK_DEFAULTS[key] : draft[key];
    const value = typeof raw === 'string' && raw.trim() ? Number(raw) : raw;
    if (key === 'maskThreshold' && (!Number.isInteger(value) || value < 1 || value > 255)) {
      throw new Error('Change threshold must be a whole number from 1 to 255.');
    }
    if (key === 'maskExpandPx' && (!Number.isInteger(value) || value < 0 || value > 500)) {
      throw new Error('Mask expansion must be a whole number from 0 to 500 px.');
    }
    if (key === 'maskFeatherPx' && (!Number.isFinite(value) || value !== 0 && (value < 0.1 || value > 250))) {
      throw new Error('Mask feather must be 0 or 0.1–250 px.');
    }
    values[key] = value || 0;
  }
  return values;
}
module.exports = { REVIEW_PRESETS, DEFAULT_BATCH, MASK_DEFAULTS, MASK_FIELDS, readBatchDraft, readMaskDraft };
