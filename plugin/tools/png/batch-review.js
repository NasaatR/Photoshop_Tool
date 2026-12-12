'use strict';
const { readBatchDraft } = require('../../core/review-options.js');
const { isCancellation, markCancellation } = require('../../core/host.js');
const { cleanText, errorDetails } = require('../../core/diagnostics.js');
const { location } = require('./logic.js');

const reviewOptions = edge => ({ proofEdgePx: edge, srgb: true, compression: 6, overwrite: false, conflictMode: 'number' });
function reviewSummary(batch) {
  return batch.saved + ' review PNG' + (batch.saved === 1 ? '' : 's') + ' saved · ' +
    batch.completed + '/' + batch.total + ' docs complete' +
    (batch.skipped ? ' · ' + batch.skipped + ' skipped' : '') + (batch.failed ? ' · ' + batch.failed + ' failed' : '');
}

// Freeze membership and paths before the first await. Only the original document
// IDs can be exported, never a document opened during preflight or a scratch copy.
async function batchReview(host, resolveFolder, exportImage, roots, all, job) {
  const { record, progress, warn } = job, { app } = host;
  const { reviewEdges } = readBatchDraft(job.options);
  if (!app.activeDocument) throw new Error('Open a local PSD or PSB first.');
  const initial = app.activeDocument.id;
  const ids = all ? app.documents.map(d => d.id) : [initial];
  const batch = { total: ids.length, completed: 0, skipped: 0, failed: 0, saved: 0, edges: reviewEdges, results: [] };
  Object.assign(record, { mode: all ? 'reviewAll' : 'reviewBatch', host: host.version, batch });
  const targets = [], folders = new Map(), queue = [];
  function issue(item, error, skip) {
    if (isCancellation(error)) throw error;
    if (skip) batch.skipped++; else batch.failed++;
    item.status = skip ? 'skipped' : 'failed';
    item.error = errorDetails(error);
    warn('Doc ' + item.id + (skip ? ' skipped · ' : ' failed · ') + cleanText(error?.message || error, 220));
  }
  for (const id of ids) {
    const item = { id, status: 'pending', files: [] };
    batch.results.push(item);
    try {
      const doc = host.byID(id);
      host.validate(doc, false);
      const path = String(doc.path || '');
      const mapped = roots.get(id);
      const root = mapped && mapped.path === path ? mapped : location(path);
      targets.push({ id, path, item, root, width: doc.width, height: doc.height, depth: doc.bitsPerChannel, mode: doc.mode });
    } catch (error) { issue(item, error, true); }
  }
  for (const target of targets) {
    const { root } = target;
    try {
      if (!folders.has(root.folder)) folders.set(root.folder, resolveFolder(root, progress));
      queue.push({ ...target, folder: await folders.get(root.folder) });
    } catch (error) { issue(target.item, error, false); }
  }
  if (!queue.length) throw new Error('No eligible local PSD or PSB to review.');
  const name = all ? 'Review All Open Docs' : 'Batch Review PNG';
  await host.modal('Photoshop Tool: ' + name, async ctx => {
    if (!app.activeDocument || app.activeDocument.id !== initial) throw new Error('The active document changed. Start the review again.');
    try {
      for (const [index, target] of queue.entries()) {
        const { item, id, path, root, folder } = target;
        try {
          for (const edge of reviewEdges) {
            host.cancel(ctx);
            const doc = host.byID(id);
            if (!doc || String(doc.path || '') !== path || doc.width !== target.width || doc.height !== target.height ||
                doc.mode !== target.mode || doc.bitsPerChannel !== target.depth) throw new Error('Project closed or changed during review.');
            host.validate(doc, false);
            await host.select(id); host.cancel(ctx);
            const child = { ...job, record: { mode: 'proof' }, options: reviewOptions(edge),
              progress: text => progress((index + 1) + '/' + queue.length + ' · ' + edge + ' px · ' + text) };
            const label = ' — Review ' + edge + 'px';
            await exportImage(ctx, doc, root, root.base + label + '.png', folder, false, child);
            const { filename, width, height, verification } = child.record;
            item.files.push({ edge, filename, width, height, verification });
            batch.saved++; record.pngSaved = true;
          }
          item.status = 'complete'; batch.completed++;
        } catch (error) {
          if (ctx.isCancelled || isCancellation(error)) { item.status = 'cancelled'; throw markCancellation(ctx, error); }
          issue(item, error, false);
        }
      }
      host.cancel(ctx);
    } finally {
      if (!ctx.isCancelled && host.byID(initial)) {
        try { await host.select(initial); } catch (error) { warn('Could not restore the starting document.', error); }
      }
    }
  });
  if (batch.failed) throw new Error('Some documents could not be reviewed. See details.');
  record.message = reviewSummary(batch);
}
module.exports = { batchReview, reviewSummary, reviewOptions };
