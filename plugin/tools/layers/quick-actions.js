'use strict';
const { layersByID, onlyNewPixel, requireLayer, selectLayer, stampVisible, step } = require('../../core/layers.js');

const QUICK = Object.freeze({ retouch: 'Retouch Layer', grain: 'Film Grain', frequency: 'Frequency Separation' });
async function quickAction(mode, host, ctx, doc, job) {
  const { C } = host;
  const originals = new Set(layersByID(doc, C).keys());
  function check() {
    host.cancel(ctx);
    if (host.app.activeDocument?.id !== doc.id) throw new Error('Quick action target changed.');
  }
  async function target(id) {
    check();
    await selectLayer(host, doc, id);
    check();
    doc.activeChannels = doc.componentChannels;
    return requireLayer(host, doc, id);
  }
  async function makeTop(name) {
    check();
    await host.batch({ _obj: 'make', _target: [{ _ref: 'layer' }], using: { _obj: 'layer', name } });
    check();
    const id = onlyNewPixel(host, doc, originals, 'Could not identify the new retouch layer.');
    if (doc.layers[0].id !== id) await requireLayer(host, doc, id).move(doc.layers[0], C.ElementPlacement.PLACEBEFORE);
    const layer = await target(id);
    if (layer.isClippingMask) layer.isClippingMask = false;
    if (doc.layers[0].id !== id) throw new Error('The new layer must be above the original stack.');
    return id;
  }
  if (mode === 'retouch') {
    const id = await makeTop('Retouch · Sample Current & Below');
    return { id, message: 'Retouch layer ready · use Current & Below' };
  }
  if (mode === 'grain') {
    const id = await makeTop('Grain · 4% monochromatic');
    await step(job, 'grain-fill', 'Filling the new layer with neutral gray…', async () => {
      await target(id);
      await host.batch({ _obj: 'fill', using: { _enum: 'fillContents', _value: 'gray' },
        opacity: { _unit: 'percentUnit', _value: 100 }, mode: { _enum: 'blendMode', _value: 'normal' } });
    });
    await step(job, 'grain-noise', 'Adding monochromatic grain…', async () => {
      const layer = await target(id);
      await layer.applyAddNoise(4, C.NoiseDistribution.GAUSSIAN, true);
      check();
      requireLayer(host, doc, id).blendMode = C.BlendMode.OVERLAY;
      requireLayer(host, doc, id).opacity = 35;
      if (requireLayer(host, doc, id).blendMode !== C.BlendMode.OVERLAY) throw new Error('Grain blend mode was not applied.');
    });
    return { id, message: 'Grain added · adjust Overlay opacity' };
  }
  if (mode !== 'frequency') throw new Error('Unknown quick action.');
  const low = await stampVisible(host, ctx, doc, job, originals);
  await target(low);
  const stack = new Set(layersByID(doc, C).keys());
  await host.batch({ _obj: 'duplicate', _target: [{ _ref: 'layer', _id: low }, { _ref: 'document', _id: doc.id }] });
  check();
  const high = onlyNewPixel(host, doc, stack, 'Could not isolate the high-frequency copy.');
  if (doc.layers[0].id !== high || doc.layers[1].id !== low) throw new Error('Unexpected frequency layer order.');
  const radius = Math.max(1, Math.min(20, Math.round(Math.min(doc.width, doc.height) / 300)));
  await step(job, 'low-frequency', 'Separating color and tone…', async () => {
    const layer = await target(low);
    layer.name = 'Low · Color · ' + radius + ' px';
    await layer.applyGaussianBlur(radius);
    check();
  });
  const deep = doc.bitsPerChannel === C.BitsPerChannelType.SIXTEEN;
  await step(job, 'high-frequency', 'Recovering fine texture…', async () => {
    const layer = await target(high);
    layer.name = 'High · Texture';
    // Subtract with 128 offset in 8 bpc. At Photoshop's 16-bit scale,
    // Add with an inverted source synthesizes the midpoint without clipping.
    await host.batch({ _obj: 'applyImageEvent', with: {
      _obj: 'calculation', to: { _ref: [{ _ref: 'channel', _enum: 'channel', _value: 'RGB' },
        { _ref: 'layer', _id: low }, { _ref: 'document', _id: doc.id }] },
      calculation: { _enum: 'calculationType', _value: deep ? 'add' : 'subtract' },
      invert: deep, scale: 2, offset: deep ? 0 : 128, preserveTransparency: true
    } });
    check();
    requireLayer(host, doc, high).blendMode = C.BlendMode.LINEARLIGHT;
    if (requireLayer(host, doc, high).blendMode !== C.BlendMode.LINEARLIGHT) throw new Error('Linear Light was not applied.');
    await target(low);
  });
  return { id: low, high, message: 'Frequency separation · Low ' + radius + ' px + High' };
}
module.exports = { QUICK, quickAction };
