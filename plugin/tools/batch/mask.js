'use strict';
// Pixel values are native Photoshop samples, including 0..32768 for 16 bpc.
// The threshold is inclusive and expressed in 8-bit levels for both depths.
const { readMaskDraft } = require('../../core/review-options.js');

function readTile(data, w, h, depth, components) {
  if (data.width !== w || data.height !== h || data.componentSize !== depth ||
      ![components, components + 1].includes(data.components)) {
    throw new Error('Photoshop returned a cropped tile or a different channel layout.');
  }
}
async function pixels(imaging, doc, bounds, format, layerID) {
  const request = { documentID: doc.id, sourceBounds: { ...bounds }, componentSize: format.depth, applyAlpha: false };
  if (layerID != null) request.layerID = layerID;
  const { imageData, sourceBounds, level } = await imaging.getPixels(request);
  try {
    if ((level != null && level !== 0) || !sourceBounds || Object.keys(bounds).some(k => sourceBounds[k] !== bounds[k])) {
      throw new Error('Only full-resolution, full-canvas frames are supported.');
    }
    const w = bounds.right, h = bounds.bottom - bounds.top;
    readTile(imageData, w, h, format.depth, format.channels);
    const stride = imageData.components;
    const values = await imageData.getData({ chunky: true, fullRange: false });
    if (values.length !== w * h * stride || values.BYTES_PER_ELEMENT !== format.depth / 8) throw new Error('Unexpected Photoshop sample storage.');
    if (stride > format.channels) {
      for (let i = stride - 1; i < values.length; i += stride) {
        if (values[i] !== format.max) throw new Error('Both source frames must be fully opaque.');
      }
    }
    return { values, stride };
  } finally { imageData.dispose(); }
}

// Eight-neighbor distance in two sweeps. Capping at radius + 1 keeps
// memory bounded; inward feather never extends the protected boundary.
function distanceTo(mask, w, h, inside, limit, check) {
  const d = new Uint16Array(mask.length);
  for (let y = 0; y < h; y++) {
    if (!(y % 64)) check();
    for (let x = 0, i = y * w; x < w; x++, i++) {
      if (!!mask[i] === inside) continue;
      let v = limit;
      if (x) v = Math.min(v, d[i - 1] + 1);
      if (y) {
        v = Math.min(v, d[i - w] + 1);
        if (x) v = Math.min(v, d[i - w - 1] + 1);
        if (x + 1 < w) v = Math.min(v, d[i - w + 1] + 1);
      }
      d[i] = v;
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    if (!(y % 64)) check();
    for (let x = w - 1, i = y * w + x; x >= 0; x--, i--) {
      let v = d[i];
      if (!v) continue;
      if (x + 1 < w) v = Math.min(v, d[i + 1] + 1);
      if (y + 1 < h) {
        v = Math.min(v, d[i + w] + 1);
        if (x) v = Math.min(v, d[i + w - 1] + 1);
        if (x + 1 < w) v = Math.min(v, d[i + w + 1] + 1);
      }
      d[i] = v;
    }
  }
  return d;
}
function refine(mask, w, h, options, check) {
  const { maskExpandPx: grow, maskFeatherPx: feather } = readMaskDraft(options);
  if (grow) {
    const d = distanceTo(mask, w, h, true, grow + 1, check);
    for (let i = 0; i < d.length; i++) mask[i] = d[i] <= grow ? 255 : 0;
  }
  if (feather) {
    const d = distanceTo(mask, w, h, false, Math.ceil(feather) + 1, check);
    for (let i = 0; i < d.length; i++) {
      if (mask[i]) mask[i] = Math.min(255, Math.round(255 * (d[i] - 0.5) / feather));
    }
  }
  return mask;
}
async function tiles(imaging, before, format, check, visit) {
  const { width, height } = before;
  const rows = Math.max(1, Math.floor(262144 / width));
  for (let top = 0; top < height; top += rows) {
    check();
    const bounds = { left: 0, top, right: width, bottom: Math.min(top + rows, height) };
    const src = await pixels(imaging, before, bounds, format);
    check();
    await visit(bounds, src, width * (bounds.bottom - top));
  }
}
async function compare(imaging, before, after, format, options, check) {
  const threshold = readMaskDraft(options).maskThreshold * format.max;
  const mask = new Uint8Array(before.width * before.height);
  await tiles(imaging, before, format, check, async (bounds, src, n) => {
    const edit = await pixels(imaging, after, bounds, format);
    check();
    for (let i = 0, j = bounds.top * before.width; i < n; i++, j++) {
      for (let k = 0; k < format.channels; k++) {
        if (Math.abs(src.values[i * src.stride + k] - edit.values[i * edit.stride + k]) * 255 >= threshold) {
          mask[j] = 255;
          break;
        }
      }
    }
  });
  return refine(mask, before.width, before.height, options, check);
}
async function verify(imaging, before, after, output, format, mask, check) {
  // Compare integer samples directly, including every lower-layer pixel.
  let protectedPixels = 0;
  const baseID = output.layers[1].id;
  await tiles(imaging, before, format, check, async (bounds, src, n) => {
    const edit = await pixels(imaging, after, bounds, format);
    check();
    const base = await pixels(imaging, output, bounds, format, baseID);
    check();
    const composite = await pixels(imaging, output, bounds, format);
    check();
    const { imageData } = await imaging.getLayerMask({ documentID: output.id, layerID: output.layers[0].id, kind: 'user', sourceBounds: { ...bounds } });
    try {
      if (![8, 16].includes(imageData.componentSize) || imageData.components !== 1 || imageData.width !== before.width ||
          imageData.height !== bounds.bottom - bounds.top) throw new Error('Could not inspect the complete saved layer mask.');
      const saved = await imageData.getData({ chunky: true, fullRange: false });
      if (saved.length !== n) throw new Error('Incomplete PSD mask tile.');
      const max = imageData.componentSize === 16 ? 32768 : 255;
      for (let i = 0, j = bounds.top * before.width; i < n; i++, j++) {
        if (Math.round(saved[i] * 255 / max) !== mask[j] || (!mask[j] && saved[i] !== 0) || (mask[j] === 255 && saved[i] !== max)) throw new Error('The saved mask differs from the computed mask.');
        if (!mask[j]) protectedPixels++;
        for (let k = 0; k < format.channels; k++) {
          if (mask[j] === 255 && edit.values[i * edit.stride + k] !== composite.values[i * composite.stride + k]) {
            throw new Error('PSD edit verification failed at pixel ' + j + ', channel ' + (k + 1) + '.');
          }
          const expected = src.values[i * src.stride + k];
          if (expected !== base.values[i * base.stride + k] || (!mask[j] && expected !== composite.values[i * composite.stride + k])) {
            throw new Error('PSD background verification failed at pixel ' + j + ', channel ' + (k + 1) + '.');
          }
        }
      }
    } finally { imageData.dispose(); }
  });
  return protectedPixels;
}
module.exports = { compare, verify, refine };
