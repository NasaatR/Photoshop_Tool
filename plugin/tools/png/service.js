'use strict';
const { findEntry, commitOutput } = require('../../core/safe-output.js');
const { location, dimensions } = require('./logic.js');
const { selectionPlan, createSelectionSmartObject } = require('./smart-object.js');
const { verifyPNG } = require('./verify-file.js');
const { canonical } = require('../../core/output-access.js');
const { markCancellation } = require('../../core/host.js');
function nextPNGName(fileName, occupied) {
  const base = fileName.replace(/\.png$/i, '');
  for (let n = 1; n <= 10000; n++) {
    const suffix = (n === 1 ? '' : ' (' + n + ')') + '.png';
    let prefix = '';
    for (const char of base) { if (prefix.length + char.length + suffix.length > 240) break; prefix += char; }
    const candidate = (prefix.replace(/[. ]+$/g, '') || 'Export') + suffix;
    if (!occupied.has(candidate.toLowerCase())) return candidate;
  }
  throw new Error('Too many numbered PNG files with this name.');
}
function createPNGService(host, resolveFolder, readBinary) {
  const roots = new Map();
  const { app, C } = host;
  async function close(ctx, doc, warn) { try { await host.close(ctx, doc); } catch (e) { warn('Temporary document cleanup failed: ' + String(e && e.message != null ? e.message : e), e); } }
  async function prepareCopy(doc, options) {
    doc.activeChannels = doc.componentChannels;
    await doc.selection.deselect();
    if (options.srgb) {
      if (doc.mode !== C.DocumentMode.RGB) await doc.changeMode(C.ChangeMode.RGB);
      await doc.convertProfile('sRGB IEC61966-2.1', C.Intent.RELATIVECOLORIMETRIC, true, true);
    }
  }
  async function copyPixels(ctx, doc, record) {
    host.cancel(ctx);
    await doc.selection.selectAll();
    if (!doc.layers.length) throw new Error('No copyable image content.');
    await doc.layers[0].copy(true); record.imageCopied = true;
  }
  async function resolveOutputName(folder, rootFolder, requestedName, options) {
    const existing = await findEntry(folder, requestedName);
    if (options.conflictMode === 'number' && !options.overwrite) {
      const entries = typeof folder.getEntries === 'function' ? await folder.getEntries() : [];
      const occupied = new Set(entries.map(entry => String(entry.name || '').toLowerCase()));
      for (const d of app.documents) {
        const p = String(d.path || '').replace(/\\/g, '/'), split = p.lastIndexOf('/');
        if (split > 0 && canonical(p.slice(0, split)) === canonical(rootFolder)) occupied.add(p.slice(split + 1).toLowerCase());
      }
      if (existing) occupied.add(requestedName.toLowerCase());
      return { name: nextPNGName(requestedName, occupied), overwrite: false };
    }
    const target = canonical(rootFolder + '/' + requestedName);
    if (app.documents.some(d => canonical(d.path || '') === target)) throw new Error('Close the existing output PNG in Photoshop before replacing it.');
    if (existing && !existing.isFile) throw new Error('The output name is occupied by a folder.');
    if (existing && !options.overwrite) throw new Error('PNG already exists. Enable Replace existing PNG to update it.');
    return { name: requestedName, overwrite: options.overwrite };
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
      scratch = await source.duplicate('Photoshop Tool export', true);
      await host.own(ctx, scratch); await prepareCopy(scratch, options);
      const expected = dimensions(scratch);
      const bitDepth = expected.depth === C.BitsPerChannelType.SIXTEEN ? 16 : 8;
      const mode = scratch.mode === C.DocumentMode.RGB ? 'RGB' : 'Grayscale';
      host.cancel(ctx);
      stage = await folder.createFile(stagingName, { overwrite: false });
      progress('Saving lossless PNG…');
      await scratch.saveAs.png(stage, { method: C.PNGMethod.QUICK, compression: options.compression, interlaced: false }, true);
      host.cancel(ctx);
      progress('Verifying saved PNG…');
      record.verification = verifyPNG(await readBinary(stage), { width: expected.width, height: expected.height, bitDepth, mode }, () => host.cancel(ctx));
      host.cancel(ctx);
      let copyError, copyFailed = false;
      if (copy) {
        progress('Copying image…');
        try { await copyPixels(ctx, scratch, record); } catch (e) { copyError = e; copyFailed = true; }
      }
      await host.close(ctx, scratch); scratch = null; host.cancel(ctx);
      progress('Finishing PNG…');
      await commitOutput(folder, stage, name, overwrite, () => host.cancel(ctx), warn);
      committed = true; record.pngSaved = true; record.filename = name; Object.assign(record, expected);
      if (copyFailed) throw copyError;
    } finally {
      await close(ctx, scratch, warn);
      // A successful or uncertain move must never cause deletion of a final PNG.
      if (stage && !committed && stage.name === stagingName) try { await stage.delete(); } catch (e) { warn('A temporary PNG may remain beside the PSD.', e); }
    }
  }
  async function copyOnly(ctx, source, job) {
    let scratch;
    try {
      host.cancel(ctx); job.progress('Preparing image for the clipboard…');
      scratch = await source.duplicate('Photoshop Tool copy', true); await host.own(ctx, scratch);
      await prepareCopy(scratch, job.options); await copyPixels(ctx, scratch, job.record);
      Object.assign(job.record, dimensions(scratch));
    } finally { await close(ctx, scratch, job.warn); }
  }
  return { async run(mode, job) {
    if (!['document', 'selection', 'save', 'copy'].includes(mode)) throw new Error('Unknown PNG operation: ' + mode);
    const copy = mode !== 'save';
    const source = app.activeDocument;
    job.record.host = host.version; job.record.mode = mode;
    if (source) job.record.source = { id: source.id, ...dimensions(source), mode: source.mode, savedLocally: !!source.path,
      activeLayerIDs: source.activeLayers.map(layer => layer.id), selection: !!source.selection.bounds };
    host.validate(source, copy);
    const sourceID = source.id;
    const selection = mode === 'selection' ? selectionPlan(source, C) : null;
    const root = mode === 'copy' ? null : roots.get(sourceID) || location(source.path);
    const folder = root ? await resolveFolder(root, job.progress) : null;
    job.progress('Waiting for Photoshop…');
    await host.modal('Photoshop Tool: ' + (selection ? 'Smart Area' : mode === 'copy' ? 'Copy Image' : 'Export PNG'), async ctx => {
      if (!app.activeDocument || app.activeDocument.id !== sourceID) throw new Error('The active document changed. Run the tool again on the intended document.');
      host.validate(source, copy);
      let finishOn = sourceID;
      try {
        if (mode === 'copy') return await copyOnly(ctx, source, job);
        if (selection) {
          const current = selectionPlan(source, C);
          if (JSON.stringify(current) !== JSON.stringify(selection)) throw new Error('Layer or selection changed while preparing the export. Run the tool again.');
          const { content, targetName } = await createSelectionSmartObject(host, ctx, source, selection, root, job);
          finishOn = content.id; job.record.smartObjectCreated = true;
          const mapped = { folder: root.folder, base: targetName.replace(/\.png$/i, '') };
          for (const id of roots.keys()) if (!host.byID(id)) roots.delete(id);
          roots.set(content.id, mapped);
          await ctx.hostControl.unregisterAutoCloseDocument(content.id);
          await exportImage(ctx, content, mapped, targetName, folder, true, job);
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
