'use strict';
const { canonical } = require('../../core/output-access.js');
const { readMaskDraft } = require('../../core/review-options.js');
const { isCancellation, markCancellation } = require('../../core/host.js');
const { errorDetails } = require('../../core/diagnostics.js');
const { selectLayer, requireLayer } = require('../../core/layers.js');
const { compare, verify } = require('./mask.js');
const { scan, destination, availableName } = require('./pairs.js');

function formatOf(host, doc) {
  host.validate(doc, false);
  if (![doc.width, doc.height].every(n => Number.isInteger(n) && n > 0 && n <= 30000)) throw new Error('The frame exceeds PSD canvas limits.');
  const depth = doc.bitsPerChannel === host.C.BitsPerChannelType.EIGHT ? 8 : 16;
  return { depth, channels: doc.mode === host.C.DocumentMode.RGB ? 3 : 1, max: depth === 8 ? 255 : 32768 };
}
function sameFormat(host, a, b) {
  formatOf(host, b);
  for (const key of ['width', 'height', 'mode', 'bitsPerChannel', 'colorProfileName', 'colorProfileType', 'pixelAspectRatio']) {
    if (a[key] !== b[key]) throw new Error('Frames must have identical dimensions, depth, mode, pixel aspect and profile (' + key + ').');
  }
}
function alreadyOpen(host, file) {
  return host.app.documents.some(d => canonical(d.path) === canonical(file.nativePath));
}
async function installMask(host, ctx, imaging, doc, id, mask) {
  await selectLayer(host, doc, id);
  doc.activeChannels = doc.componentChannels;
  host.cancel(ctx);
  if (host.app.activeDocument.id !== doc.id) throw new Error('The mask target changed.');
  await host.batch({ _obj: 'make', new: { _class: 'channel' }, at: { _ref: 'channel', _enum: 'channel', _value: 'mask' },
    using: { _enum: 'userMaskEnabled', _value: 'hideAll' } });
  host.cancel(ctx);
  const imageData = await imaging.createImageDataFromBuffer(mask.slice(), {
    width: doc.width, height: doc.height, components: 1, chunky: true, colorSpace: 'Grayscale', colorProfile: 'Gray Gamma 2.2'
  });
  try {
    host.cancel(ctx);
    await imaging.putLayerMask({ documentID: doc.id, layerID: id, kind: 'user', imageData, replace: true });
  } finally { imageData.dispose(); }
  host.cancel(ctx);
  requireLayer(host, doc, id).layerMaskDensity = 100;
  requireLayer(host, doc, id).layerMaskFeather = 0;
  doc.activeChannels = doc.componentChannels;
}
async function inspect(host, doc) {
  if (doc.layers.length !== 2 || doc.layers.some(l => l.kind !== host.C.LayerKind.NORMAL || !l.visible ||
      l.blendMode !== host.C.BlendMode.NORMAL || l.opacity !== 100 || l.fillOpacity !== 100)) throw new Error('Expected two opaque Normal pixel layers.');
  const top = doc.layers[0], id = top.id;
  const [result] = await host.batch({ _obj: 'get', _target: [{ _ref: 'layer', _id: id }, { _ref: 'document', _id: doc.id }] });
  if (result.hasUserMask !== true || result.userMaskEnabled !== true ||
      requireLayer(host, doc, id).layerMaskDensity !== 100 || requireLayer(host, doc, id).layerMaskFeather !== 0) {
    throw new Error('PSD requires an enabled edit mask with full density and zero live feather.');
  }
}

// Only fresh documents owned by this modal scope can be closed. The original
// source stays open until the staged PSD has been reopened and compared.
async function processPair(host, ctx, imaging, pair, output, job, report) {
  const claimed = new Set(), original = host.app.documents.length ? host.app.activeDocument.id : null;
  let stage, primary, cleanup, publishing = false;
  const check = () => host.cancel(ctx);
  async function create(open) {
    check();
    const previous = new Set(host.app.documents.map(d => d.id));
    const doc = await open();
    if (!doc || !Number.isInteger(doc.id) || previous.has(doc.id) || !host.byID(doc.id)) throw new Error('Expected a new document. Close the paired files before running.');
    claimed.add(doc.id);
    await host.own(ctx, doc);
    check();
    await host.select(doc.id);
    return doc;
  }
  async function load(file) {
    if (alreadyOpen(host, file)) throw new Error('An input or staged PSD is already open. Close it before running.');
    const doc = await create(() => host.app.open(file));
    if (canonical(doc.path) !== canonical(file.nativePath)) throw new Error('Photoshop opened an unexpected file.');
    return doc;
  }
  async function close(doc) {
    check();
    const id = doc.id;
    if (!claimed.has(id)) throw new Error('Refusing to close an unrelated document.');
    await host.close(ctx, doc);
    if (host.byID(id)) throw new Error('A temporary document is still open.');
    claimed.delete(id);
  }
  function phase(value) {
    check();
    report.step = value;
    job.record.operationStep = 'folder-' + value;
    job.progress('Pair ' + report.index + '/' + job.record.folderBatch.total + ' · ' + value);
  }
  try {
    phase('open');
    const before = await load(pair.before), format = formatOf(host, before);
    const after = await load(pair.after);
    sameFormat(host, before, after);
    phase('compare');
    const mask = await compare(imaging, before, after, format, job.options, check);
    phase('assemble');
    // Merge only into disposable copies. File-backed inputs never receive edits.
    await host.select(before.id);
    const work = await create(() => before.duplicate('Change Mask', true));
    sameFormat(host, before, work);
    if (work.layers.length !== 1) throw new Error('Could not isolate the original composite.');
    const baseID = work.layers[0].id;
    if (work.selection.bounds) await work.selection.deselect();
    if (!work.layers[0].isBackgroundLayer) work.layers[0].name = 'Before';
    await host.select(after.id);
    const edit = await create(() => after.duplicate('Edited frame', true));
    if (edit.layers.length !== 1) throw new Error('Could not isolate the edited composite.');
    await edit.duplicateLayers([edit.layers[0]], work);
    check();
    await close(edit);
    await host.select(work.id);
    if (work.layers.length !== 2 || work.layers[1].id !== baseID) throw new Error('Unexpected PSD layer order.');
    const editID = work.layers[0].id;
    requireLayer(host, work, editID).name = 'After · Changes';
    phase('mask');
    await installMask(host, ctx, imaging, work, editID, mask);
    await inspect(host, work);
    phase('stage');
    const temporary = 'PT-pending-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10) + '.psd';
    stage = await output.createFile(temporary, { overwrite: false });
    check();
    await work.saveAs.psd(stage, { layers: true, alphaChannels: true, embedColorProfile: true, maximizeCompatibility: true }, true);
    await close(work);
    phase('verify');
    const reopened = await load(stage);
    sameFormat(host, before, reopened);
    await inspect(host, reopened);
    report.protectedPixels = await verify(imaging, before, after, reopened, format, mask, check);
    report.basePixels = before.width * before.height;
    await close(reopened);
    await close(after);
    await close(before);
    phase('publish');
    const name = await availableName(output, pair.name, host.app.documents);
    check();
    publishing = true;
    await stage.moveTo(output, { newName: name, overwrite: false });
    stage = null;
    report.output = name;
    report.step = 'verified';
    job.record.folderBatch.saved++;
  } catch (error) {
    primary = markCancellation(ctx, error);
    throw primary;
  } finally {
    const warn = (message, e) => { cleanup ||= e; job.warn(message, e); };
    if (!ctx.isCancelled) {
      for (const id of [...claimed].reverse()) {
        try { const doc = host.byID(id); if (doc) await close(doc); }
        catch (e) { warn('Temporary document cleanup failed.', e); }
      }
      if (original != null && host.byID(original)) {
        try { await host.select(original); } catch (e) { warn('Could not restore the original document.', e); }
      }
    }
    if (stage) {
      try {
        if (publishing || ctx.isCancelled || alreadyOpen(host, stage)) job.warn('Check the Change Masks folder for an unconfirmed PSD. Existing outputs were kept.');
        else await stage.delete();
      } catch (e) { warn('Check the output folder for a pending PSD.', e); }
    }
    if (cleanup && !primary) throw cleanup;
  }
}

function createBatchMaskService(host, fs, imaging) {
  let selected = null;
  return {
    forget() { selected = null; },
    folderName() { return selected && selected.name; },
    async run(job) {
      readMaskDraft(job.options);
      if (!imaging || !['getPixels', 'getLayerMask', 'createImageDataFromBuffer', 'putLayerMask'].every(k => typeof imaging[k] === 'function')) {
        throw new Error('Photoshop Imaging API required for pixel verification.');
      }
      job.progress('Choose a folder with before and after frames…');
      const root = selected || await fs.getFolder();
      if (!root) throw Object.assign(new Error('Folder selection cancelled.'), { cancelled: true });
      let pairs, skipped, output;
      try {
        ({ pairs, skipped } = await scan(root));
        if (!pairs.length) throw new Error('No unique pairs. Use shot_before.png + shot_after.png or matching names in Before/After folders.');
        output = await destination(root);
        selected = root;
      } catch (error) { selected = null; throw error; }
      const result = job.record.folderBatch = { total: pairs.length, saved: 0, skipped: skipped.length, failed: 0, issues: skipped.slice(0, 20), frames: [] };
      let firstError;
      for (const [i, pair] of pairs.entries()) {
        const report = { index: i + 1, name: pair.name, step: 'start' };
        if (result.frames.length === 50) result.frames.shift();
        result.frames.push(report);
        const saved = result.saved;
        try {
          await host.modal('Change Mask · ' + (i + 1) + '/' + pairs.length, ctx => processPair(host, ctx, imaging, pair, output, job, report));
        } catch (error) {
          if (isCancellation(error)) throw error;
          if (saved !== result.saved) throw error;
          firstError ||= error;
          result.failed++;
          if (result.issues.length < 50) result.issues.push({ name: pair.name, step: report.step, error: errorDetails(error) });
          if (job.record.cleanupErrors || report.step === 'publish') break;
        }
      }
      if (firstError) throw firstError;
      job.record.message = result.saved + ' verified PSDs · Change Masks' + (result.skipped ? ' · ' + result.skipped + ' unpaired or ambiguous names skipped' : '');
    }
  };
}
module.exports = { createBatchMaskService, processPair, formatOf, sameFormat };
