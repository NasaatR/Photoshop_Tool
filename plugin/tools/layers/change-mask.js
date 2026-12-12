'use strict';
const { layersByID, requireLayer, selectLayer, savedChannel, step } = require('../../core/layers.js');
const { readMaskDraft } = require('../../core/review-options.js');

async function hasMask(host, doc, id) {
  const [result] = await host.batch({ _obj: 'get', _target: [
    { _property: 'hasUserMask' }, { _ref: 'layer', _id: id }, { _ref: 'document', _id: doc.id }
  ] });
  if (typeof result.hasUserMask !== 'boolean') throw new Error('Cannot verify the edited layer mask.');
  return result.hasUserMask;
}
async function planChangeMask(host, doc, selected, options) {
  host.validate(doc, false);
  const settings = readMaskDraft(options);
  if (selected.length !== 2) throw new Error('Select exactly two frames, with the AI edit above the original.');
  // Photoshop can return targetLayersIDs in either order. Walk the visible stack order.
  const current = layersByID(doc, host.C);
  const [top, base] = [...current.keys()].filter(id => selected.includes(id));
  const edit = current.get(top), original = current.get(base);
  if (!edit || !original || (edit.parent?.id ?? null) !== (original.parent?.id ?? null)) {
    throw new Error('Choose an original and an edit in the same layer stack.');
  }
  for (const layer of [edit, original]) {
    if (![host.C.LayerKind.NORMAL, host.C.LayerKind.SMARTOBJECT].includes(layer.kind) || layer.isClippingMask) {
      throw new Error('Choose two unclipped pixel layers or Smart Objects.');
    }
    for (let item = layer; item; item = item.parent) {
      if (!item.visible) throw new Error('Show both frames and their parent group first.');
    }
    const bounds = layer.boundsNoEffects;
    if (!bounds || bounds.right <= bounds.left || bounds.bottom <= bounds.top) throw new Error('Both frames need image pixels.');
    if (layer.blendMode !== host.C.BlendMode.NORMAL || layer.opacity !== 100 || layer.fillOpacity !== 100) {
      throw new Error('Use Normal blending, 100% opacity and 100% fill on both frames.');
    }
  }
  for (let group = edit.parent; group; group = group.parent) {
    if (group.allLocked) throw new Error('Unlock the parent group first.');
  }
  if (edit.isBackgroundLayer || edit.allLocked || edit.pixelsLocked) throw new Error('Unlock the edited layer first.');
  if (await hasMask(host, doc, top)) throw new Error('The upper layer already has a pixel mask. It was left intact.');
  return { top, base, ...settings };
}

function requireActive(host, id) {
  if (!host.app.activeDocument || host.app.activeDocument.id !== id) throw new Error('The comparison document changed.');
}

// Make a document from just the selected layers. No visibility changes, filter,
// rasterization or blend-mode writes ever target the parent document.
async function differenceSelection(host, ctx, doc, plan, job) {
  const before = new Set(host.app.documents.map(d => d.id));
  let work, failure;
  try {
    await step(job, 'isolate-frames', 'Isolating the two frames…', async () => {
      host.cancel(ctx); requireActive(host, doc.id);
      const live = doc.activeLayers.map(layer => layer.id);
      if (live.length !== 2 || !live.includes(plan.base) || !live.includes(plan.top)) throw new Error('The selected frames changed.');
      await host.batch({ _obj: 'make', _target: [{ _ref: 'document' }], version: 0, name: 'Photoshop Tool — Difference',
        using: { _ref: 'layer', _enum: 'ordinal', _value: 'targetEnum' } });
      const created = host.app.documents.filter(d => !before.has(d.id));
      if (created.length !== 1 || !Number.isInteger(created[0].id)) throw new Error('Could not identify one new comparison document.');
      work = created[0];
      await host.own(ctx, work); host.cancel(ctx); requireActive(host, work.id);
      job.record.comparisonDocumentID = work.id;
      if (work.layers.length !== 2 || work.width !== doc.width || work.height !== doc.height ||
          work.mode !== doc.mode || work.bitsPerChannel !== doc.bitsPerChannel ||
          work.layers.some(layer => !layer.visible || layer.kind === host.C.LayerKind.GROUP)) {
        throw new Error('Photoshop did not isolate two matching frames.');
      }
      work.activeChannels = work.componentChannels;
      if (work.selection.bounds) await work.selection.deselect();
      // A translucent base would blend against the flattening matte. Verify the
      // lower frame before comparing so that matte cannot pass as an AI change.
      if (!work.layers[1].isBackgroundLayer) {
        host.cancel(ctx);
        await work.selection.load(work.layers[1], host.C.SelectionType.REPLACE);
        host.cancel(ctx);
        const b = work.selection.bounds;
        if (!b || !work.selection.solid || b.left > 0 || b.top > 0 || b.right < doc.width || b.bottom < doc.height) {
          throw new Error('Use an opaque original that covers the canvas.');
        }
        await work.selection.deselect();
      }
    });
    await step(job, 'difference', 'Comparing the frames with Difference…', async () => {
      host.cancel(ctx); requireActive(host, work.id);
      const upper = work.layers[0].id;
      await selectLayer(host, work, upper);
      host.cancel(ctx);
      await host.batch({ _obj: 'set', _target: [{ _ref: 'layer', _id: upper }, { _ref: 'document', _id: work.id }],
        to: { _obj: 'layer', mode: { _enum: 'blendMode', _value: 'difference' } } });
      host.cancel(ctx); requireActive(host, work.id);
      if (requireLayer(host, work, upper).blendMode !== host.C.BlendMode.DIFFERENCE) throw new Error('Difference blending was not applied.');
      await work.flatten();
      host.cancel(ctx); requireActive(host, work.id);
      if (work.layers.length !== 1 || work.layers[0].kind !== host.C.LayerKind.NORMAL) throw new Error('Could not render the comparison.');
    });
    return await step(job, 'threshold-difference', 'Isolating changes at level ' + plan.maskThreshold + '…', async () => {
      work.activeChannels = work.componentChannels;
      if (work.mode === host.C.DocumentMode.RGB) await host.batch({ _obj: 'desaturate' });
      host.cancel(ctx); requireActive(host, work.id);
      await host.batch({ _obj: 'thresholdClassEvent', level: plan.maskThreshold });
      host.cancel(ctx); requireActive(host, work.id);
      // A component is enough after desaturation. Use the actual cross-document
      // channel, never a clipboard copy or the pixel layer's transparency.
      const channel = work.componentChannels[0];
      if (!channel) throw new Error('Missing difference channel.');
      const histogram = channel.histogram;
      const exactCounts = histogram && histogram.length === 256 && histogram.reduce((sum, n) => sum + n, 0) === work.width * work.height;
      if (exactCounts && histogram[0] + histogram[255] !== work.width * work.height) throw new Error('Threshold did not produce a binary channel.');
      const empty = exactCounts && !histogram[255];
      await host.select(doc.id); host.cancel(ctx);
      if (!empty) await doc.selection.load(channel, host.C.SelectionType.REPLACE);
      host.cancel(ctx);
      requireActive(host, doc.id);
      if (!empty && !doc.selection.bounds) throw new Error('Could not load the thresholded channel.');
      return !empty;
    });
  } catch (error) {
    failure = error;
    throw error;
  } finally {
    if (work && !ctx.isCancelled) {
      try { await host.close(ctx, work); }
      catch (error) {
        if (!failure) throw error;
        job.warn('Could not close the temporary comparison.', error);
      } finally {
        if (!ctx.isCancelled && host.byID(doc.id)) await host.select(doc.id).catch(error => job.warn('Could not restore document focus.', error));
      }
    }
  }
}

async function refineSelection(host, ctx, doc, plan) {
  const { maskExpandPx, maskFeatherPx } = plan;
  if (maskExpandPx) {
    await doc.selection.expand(maskExpandPx, false);
    host.cancel(ctx);
    if (!doc.selection.bounds) throw new Error('The change region disappeared during expansion.');
  }
  if (!maskFeatherPx) return;
  // Limit feather coverage to the expanded region. This protects low-amplitude
  // AI noise outside the requested boundary, even with a large feather radius.
  const name = 'PT boundary ' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  if (doc.channels.some(channel => channel.name === name)) throw new Error('Temporary boundary name already exists.');
  await doc.selection.save(name); host.cancel(ctx);
  doc.activeChannels = doc.componentChannels;
  await doc.selection.feather(maskFeatherPx, false); host.cancel(ctx);
  if (!doc.selection.bounds) throw new Error('Feather removed the change region. Reduce the radius.');
  await doc.selection.load(savedChannel(host, doc, name), host.C.SelectionType.INTERSECT); host.cancel(ctx);
  if (!doc.selection.bounds) throw new Error('The change region is too small to feather.');
  await savedChannel(host, doc, name).remove(); host.cancel(ctx);
  doc.activeChannels = doc.componentChannels;
}
async function changeMask(host, ctx, doc, plan, job) {
  const any = await differenceSelection(host, ctx, doc, plan, job);
  host.cancel(ctx); requireActive(host, doc.id);
  if (any) await step(job, 'refine-changes', 'Shaping the change boundary…', () => refineSelection(host, ctx, doc, plan));
  const id = plan.top;
  await step(job, 'reveal-changes', 'Adding the editable mask to the upper frame…', async () => {
    host.cancel(ctx); requireActive(host, doc.id); requireLayer(host, doc, plan.base);
    await selectLayer(host, doc, id); host.cancel(ctx); doc.activeChannels = doc.componentChannels;
    if (await hasMask(host, doc, id)) throw new Error('The edit already has a mask.');
    host.cancel(ctx);
    if (!!doc.selection.bounds !== any) throw new Error('The change region was lost.');
    await host.batch({ _obj: 'make', new: { _class: 'channel' }, at: { _ref: 'channel', _enum: 'channel', _value: 'mask' },
      using: { _enum: 'userMaskEnabled', _value: any ? 'revealSelection' : 'hideAll' } });
    host.cancel(ctx);
    if (!(await hasMask(host, doc, id))) throw new Error('Photoshop did not add the edit mask.');
    host.cancel(ctx);
    requireLayer(host, doc, id).layerMaskDensity = 100;
    requireLayer(host, doc, id).layerMaskFeather = 0;
    if (requireLayer(host, doc, id).layerMaskDensity !== 100 || requireLayer(host, doc, id).layerMaskFeather !== 0) {
      throw new Error('Photoshop did not preserve the hard outside boundary.');
    }
    if (doc.selection.bounds) await doc.selection.deselect();
    host.cancel(ctx); doc.activeChannels = doc.componentChannels;
  });
  return { id, any };
}
module.exports = { planChangeMask, changeMask };
