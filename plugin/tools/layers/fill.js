'use strict';
const { requireLayer, step } = require('../../core/layers.js');
function scalePercent(bounds, width, height, fit = false) {
  if (!bounds || ![bounds.left, bounds.top, bounds.right, bounds.bottom, width, height].every(Number.isFinite) || width <= 0 || height <= 0 || bounds.right <= bounds.left || bounds.bottom <= bounds.top) throw new Error('The selected layer has no usable image bounds.');
  const ratio = fit ? Math.min : Math.max;
  return ratio(width / (bounds.right - bounds.left), height / (bounds.bottom - bounds.top)) * 100;
}
const cover = (bounds, width, height) => scalePercent(bounds, width, height);
function center(bounds, width, height) {
  cover(bounds, width, height);
  return { x: width / 2 - (bounds.left + bounds.right) / 2, y: height / 2 - (bounds.top + bounds.bottom) / 2 };
}
const ADJUSTMENT_KINDS = new Set([
  'BRIGHTNESSCONTRAST', 'LEVELS', 'CURVES', 'EXPOSURE', 'VIBRANCE',
  'HUESATURATION', 'COLORBALANCE', 'BLACKANDWHITE', 'PHOTOFILTER',
  'CHANNELMIXER', 'COLORLOOKUP', 'INVERT', 'POSTERIZE', 'THRESHOLD',
  'GRADIENTMAP', 'SELECTIVECOLOR'
]);
function isAdjustmentKind(host, kind) {
  if (kind == null) return false;
  const LK = host && host.C && host.C.LayerKind ? host.C.LayerKind : {};
  for (const key of ADJUSTMENT_KINDS) {
    if (LK[key] != null && kind === LK[key]) return true;
  }
  const norm = String(kind).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return ADJUSTMENT_KINDS.has(norm) || norm === 'ADJUSTMENT';
}
function validateFill(host, doc, id, fit = false) {
  const layer = requireLayer(host, doc, id);
  if (layer.isBackgroundLayer || layer.locked || layer.allLocked || layer.positionLocked || layer.pixelsLocked) throw new Error('Unlock the selected layer before transforming it.');
  if (isAdjustmentKind(host, layer.kind)) throw new Error((fit ? 'Fit' : 'Fill') + ' Current Layer cannot transform an adjustment layer.');
  for (let group = layer.parent; group; group = group.parent) {
    if (group.allLocked || group.positionLocked) throw new Error('Unlock the parent group before transforming the layer.');
  }
  const linked = layer.linkedLayers;
  if (linked && Array.from(linked).some(other => other.id !== id)) throw new Error('Unlink the selected layer first so other linked layers are not transformed.');
  cover(layer.boundsNoEffects, doc.width, doc.height);
}
async function fillCurrentLayer(host, ctx, doc, id, job, fit = false) {
  const before = requireLayer(host, doc, id).boundsNoEffects;
  const percent = scalePercent(before, doc.width, doc.height, fit);
  await step(job, fit ? 'fit-layer' : 'fill-layer', fit ? 'Fitting the entire layer inside the canvas…' : 'Filling the canvas with the selected layer…', async () => {
    host.cancel(ctx);
    if (Math.abs(percent - 100) > 0.000001) await requireLayer(host, doc, id).scale(percent, percent, host.C.AnchorPosition.MIDDLECENTER);
    host.cancel(ctx);
    const offset = center(requireLayer(host, doc, id).boundsNoEffects, doc.width, doc.height);
    if (Math.abs(offset.x) > 0.000001 || Math.abs(offset.y) > 0.000001) await requireLayer(host, doc, id).translate(offset.x, offset.y);
    host.cancel(ctx);
  });
  return { id, percent, before: { left: before.left, top: before.top, right: before.right, bottom: before.bottom } };
}
module.exports = { cover, center, validateFill, fillCurrentLayer };
