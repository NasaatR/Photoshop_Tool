'use strict';
const { findEntry, commitOutput, numberedName } = require('../../core/safe-output.js');
const { location, dimensions } = require('./logic.js');
const { selectionPlan, createSelectionSmartObject } = require('./smart-object.js');
const { verifyPNGAsync } = require('./verify-file.js');
const { batchReview, reviewOptions } = require('./batch-review.js');
const { resizeProof } = require('./proof.js');
const { readProofDraft } = require('../../core/preferences.js');
const { canonical } = require('../../core/output-access.js');
const { markCancellation, isCancellation } = require('../../core/host.js');
function nextPNGName(fileName, occupied) {
  const base = fileName.replace(/\.png$/i, '');
  const review = base.match(/ — Review(?: (?:1200|1600|2048|3840)px)?$/);
  return review
    ? numberedName(base.slice(0, -review[0].length), occupied, '.png', review[0])
    : numberedName(base, occupied, '.png');
}
function createPNGService(host, resolveFolder, readBinary) {
  const roots = new Map();
  const { app, C } = host;
  async function close(ctx, doc, warn) { try { await host.close(ctx, doc); } catch (e) { warn('Temporary document cleanup failed: ' + String(e && e.message != null ? e.message : e), e); } }
  async function duplicate(ctx, source, name, warn) {
    const before = new Set(app.documents.map(doc => doc.id));
    const doc = await source.duplicate(name, true);
    if (!doc || !Number.isInteger(doc.id) || before.has(doc.id) || !host.byID(doc.id)) throw new Error('Photoshop did not create an isolated working copy.');
    try {
      await host.own(ctx, doc);
      host.cancel(ctx);
      if (!app.activeDocument || app.activeDocument.id !== doc.id) throw new Error('The merged copy is not the active document.');
      if (doc.width !== source.width || doc.height !== source.height || doc.mode !== source.mode || doc.bitsPerChannel !== source.bitsPerChannel) throw new Error('The merged copy differs from the original dimensions, depth or mode.');
      return doc;
    } catch (error) {
      await close(ctx, doc, warn);
      throw error;
    }
  }
  async function prepareCopy(ctx, doc, options) {
    doc.activeChannels = doc.componentChannels;
    await doc.selection.deselect();
    host.cancel(ctx);
    if (options.srgb) {
      if (doc.mode !== C.DocumentMode.RGB) await doc.changeMode(C.ChangeMode.RGB);
      host.cancel(ctx);
      await doc.convertProfile('sRGB IEC61966-2.1', C.Intent.RELATIVECOLORIMETRIC, true, true);
      host.cancel(ctx);
    }
  }
  async function copyPixels(ctx, doc, record) {
    host.cancel(ctx);
    // Select All can be scoped to an artboard. Select the full scratch canvas explicitly.
    await doc.selection.selectRectangle({ left: 0, top: 0, right: doc.width, bottom: doc.height }, C.SelectionType.REPLACE);
    host.cancel(ctx);
    if (!doc.layers.length) throw new Error('No copyable image content.');
    await doc.layers[0].copy(true); record.imageCopied = true;
  }
  async function resolveOutputName(folder, rootFolder, requestedName, options) {
    if (options.conflictMode === 'number' && !options.overwrite) {
      const entries = await folder.getEntries();
      const occupied = new Set(entries.map(entry => String(entry.name || '').toLowerCase()));
      for (const d of app.documents) {
        // An unrelated cloud document may deny access to its path. Numbered
        // outputs never overwrite a file, even when it appears after this scan.
        let path;
        try { path = d.path; } catch (error) { if (isCancellation(error)) throw error; continue; }
        const p = String(path || '').replace(/\\/g, '/'), split = p.lastIndexOf('/');
        if (split >= 0 && canonical(p.slice(0, split) || '/') === canonical(rootFolder)) occupied.add(p.slice(split + 1).toLowerCase());
      }
      return { name: nextPNGName(requestedName, occupied), overwrite: false };
    }
    const existing = await findEntry(folder, requestedName);
    const target = canonical(rootFolder.replace(/\/+$/, '') + '/' + requestedName);
    if (app.documents.some(d => canonical(d.path || '') === target)) throw new Error('Close the existing output PNG in Photoshop before replacing it.');
    if (existing && !existing.isFile) throw new Error('The output name is occupied by a folder.');
    if (existing && !options.overwrite) throw new Error('PNG already exists. Enable Replace existing PNG to update it.');
    // A file which appears during encoding was never selected for replacement.
    return { name: requestedName, overwrite: !!existing && options.overwrite };
  }
  async function exportImage(ctx, source, root, requestedName, folder, copy, job) {
    const { options, record, progress, warn } = job;
    const resolved = await resolveOutputName(folder, root.folder, requestedName, options);
    const name = resolved.name, overwrite = resolved.overwrite;
    let scratch, stage, committed = false;
    const stagingName = '.photoshoptool-export-' + Date.now() + '-' + Math.random().toString(16).slice(2) + '.png';
    record.targetFilename = name;
    try {
      host.cancel(ctx); progress('Preparing full-resolution image…');
      scratch = await duplicate(ctx, source, 'Photoshop Tool export', warn);
      if (record.mode === 'proof') await resizeProof(scratch, ctx, host, job);
      await prepareCopy(ctx, scratch, options);
      const expected = dimensions(scratch);
      const bitDepth = expected.depth === C.BitsPerChannelType.SIXTEEN ? 16 : 8;
      const mode = scratch.mode === C.DocumentMode.RGB ? 'RGB' : 'Grayscale';
      host.cancel(ctx);
      stage = await folder.createFile(stagingName, { overwrite: false });
      host.cancel(ctx);
      progress('Saving lossless PNG…');
      await scratch.saveAs.png(stage, { method: C.PNGMethod.QUICK, compression: options.compression, interlaced: false }, true);
      host.cancel(ctx);
      progress('Verifying saved PNG…');
      record.verification = await verifyPNGAsync(await readBinary(stage), { width: expected.width, height: expected.height, bitDepth, mode }, () => host.cancel(ctx));
      host.cancel(ctx);
      let copyError, copyFailed = false;
      if (copy) {
        progress('Copying image…');
        try { await copyPixels(ctx, scratch, record); } catch (e) {
          if (ctx.isCancelled || isCancellation(e)) throw e;
          copyError = e; copyFailed = true;
        }
      }
      await host.close(ctx, scratch); scratch = null; host.cancel(ctx);
      progress('Finishing PNG…');
      await commitOutput(folder, stage, name, overwrite, () => host.cancel(ctx), warn);
      committed = true; record.pngSaved = true; record.filename = name; Object.assign(record, expected);
      if (copyFailed) throw copyError;
    } finally {
      await close(ctx, scratch, warn);
      // A successful or uncertain move must never cause deletion of a final PNG.
      if (stage && !committed) try { if (stage.name === stagingName) await stage.delete(); } catch (e) { warn('A temporary PNG may remain beside the PSD.', e); }
    }
  }
  async function copyOnly(ctx, source, job) {
    let scratch;
    try {
      host.cancel(ctx); job.progress('Preparing image for the clipboard…');
      scratch = await duplicate(ctx, source, 'Photoshop Tool copy', job.warn);
      await prepareCopy(ctx, scratch, job.options); await copyPixels(ctx, scratch, job.record);
      Object.assign(job.record, dimensions(scratch));
    } finally { await close(ctx, scratch, job.warn); }
  }
  return { async run(mode, job) {
    if (mode === 'reviewAll' || mode === 'reviewBatch') return batchReview(host, resolveFolder, exportImage, roots, mode === 'reviewAll', job);
    if (!['document', 'selection', 'save', 'copy', 'proof'].includes(mode)) throw new Error('Unknown PNG operation: ' + mode);
    const proof = mode === 'proof', copy = mode !== 'save' && !proof;
    if (proof) job = { ...job, options: reviewOptions(readProofDraft(job.options).proofEdgePx) };
    let source = app.activeDocument;
    job.record.host = host.version; job.record.mode = mode;
    host.validate(source, copy);
    const sourceID = source.id;
    const selection = mode === 'selection' ? selectionPlan(source, C) : null;
    const path = mode === 'copy' ? null : String(source.path || '');
    const details = { id: sourceID, ...dimensions(source), mode: source.mode };
    if (path !== null) details.savedLocally = !!path;
    // Mask focus may make DOM layer/selection getters throw. A merged export
    // has no dependency on either, so diagnostics must not block it.
    if (selection) {
      details.activeLayerIDs = selection.layers.map(layer => layer.id);
      details.selection = !!selection.bounds;
    } else {
      try { details.activeLayerIDs = source.activeLayers.map(layer => layer.id); } catch (_) {}
      try { details.selection = !!source.selection.bounds; } catch (_) {}
    }
    job.record.source = details;
    if (roots.size) {
      const live = new Set(app.documents.map(doc => doc.id));
      for (const id of roots.keys()) if (!live.has(id)) roots.delete(id);
      if (path !== null && roots.has(sourceID) && roots.get(sourceID).path !== path) roots.delete(sourceID);
    }
    const root = mode === 'copy' ? null : roots.get(sourceID) || location(path);
    const folder = root ? await resolveFolder(root, job.progress) : null;
    job.progress('Waiting for Photoshop…');
    await host.modal('Photoshop Tool: ' + (selection ? 'Smart Area' : mode === 'copy' ? 'Copy Image' : proof ? 'Review PNG' : 'Export PNG'), async ctx => {
      source = host.byID(sourceID);
      if (!source || !app.activeDocument || app.activeDocument.id !== sourceID) throw new Error('The active document changed. Run the tool again on the intended document.');
      if (path !== null && String(source.path || '') !== path) throw new Error('The project save location changed. Run the tool again.');
      host.validate(source, copy);
      let finishOn = sourceID;
      try {
        if (mode === 'copy') return await copyOnly(ctx, source, job);
        if (selection) {
          const current = selectionPlan(source, C);
          if (JSON.stringify(current) !== JSON.stringify(selection)) throw new Error('Layer or selection changed while preparing the export. Run the tool again.');
          const { content, targetName } = await createSelectionSmartObject(host, ctx, source, selection, root, job);
          finishOn = content.id; job.record.smartObjectCreated = true;
          const mapped = { folder: root.folder, base: targetName.replace(/\.png$/i, ''), path: String(content.path || '') };
          await ctx.hostControl.unregisterAutoCloseDocument(content.id);
          roots.set(content.id, mapped);
          await exportImage(ctx, content, mapped, targetName, folder, true, job);
        } else if (proof) {
          await exportImage(ctx, source, root, root.base + ' — Review.png', folder, false, job);
          job.record.message = 'Review PNG saved · sRGB';
        } else await exportImage(ctx, source, root, root.base + '.png', folder, copy, job);
      } catch (error) {
        throw markCancellation(ctx, error);
      } finally {
        if (!ctx.isCancelled && host.byID(finishOn)) try { await host.select(finishOn); } catch (e) { job.warn('Could not restore document focus: ' + String(e && e.message != null ? e.message : e), e); }
      }
    });
  } };
}
module.exports = { createPNGService, nextPNGName };
