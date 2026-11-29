'use strict';
const { withHistory, markCancellation } = require('../../core/host.js');
const { step } = require('../../core/layers.js');
const { readSelectionDraft, readContractDraft } = require('../../core/preferences.js');
function validate(doc) {
  if (!doc) throw new Error('Open a document first.');
  if (doc.quickMaskMode) throw new Error('Exit Quick Mask mode first.');
  if (!doc.selection.bounds) throw new Error('Make a pixel selection first.');
}
function createSelectionService(host) {
  async function modify(mode, job) {
    const { app } = host, source = app.activeDocument;
    job.record.host = host.version;
    const isContract = mode === 'contract';
    const amount = isContract ? readContractDraft(job.options).contractPx : readSelectionDraft(job.options).expandPx;
    validate(source); const sourceID = source.id;
    const title = isContract ? 'Contract Selection' : 'Expand Selection';
    job.progress('Waiting for Photoshop…');
    await host.modal('Photoshop Tool: ' + title, async ctx => {
      try {
        host.cancel(ctx);
        if (!app.activeDocument || app.activeDocument.id !== sourceID || !host.byID(sourceID)) throw new Error('The active document changed. Run ' + title + ' again.');
        validate(source);
        const bounds = source.selection.bounds;
        job.record.source = { id: sourceID, selection: true, bounds: { left: bounds.left, top: bounds.top, right: bounds.right, bottom: bounds.bottom } };
        await withHistory(ctx, sourceID, 'Photoshop Tool: ' + title, async () => {
          await step(job, isContract ? 'contract-selection' : 'expand-selection', (isContract ? 'Contracting' : 'Expanding') + ' the selection by ' + amount + ' px…', async () => {
            host.cancel(ctx);
            await (isContract ? source.selection.contract(amount, false) : source.selection.expand(amount, false));
            host.cancel(ctx);
          });
        }, job.warn);
        if (isContract) {
          job.record.selectionContracted = true; job.record.contractPx = amount;
          job.record.message = 'Selection contracted by ' + amount + ' px';
        } else {
          job.record.selectionExpanded = true; job.record.expandPx = amount;
          job.record.message = 'Selection expanded by ' + amount + ' px';
        }
      } catch (error) {
        throw markCancellation(ctx, error);
      }
    });
  }
  return { expand: job => modify('expand', job), contract: job => modify('contract', job) };
}
module.exports = { createSelectionService };
