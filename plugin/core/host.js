'use strict';
function assertResults(results, actionName = 'action') {
  // batch() submits exactly one descriptor. Even a resolved promise can carry an error.
  if (!Array.isArray(results) || results.length !== 1 || !results[0] || typeof results[0] !== 'object' || Array.isArray(results[0])) {
    throw new Error('Photoshop returned an invalid result for ' + actionName + '.');
  }
  const result = results[0];
  if (String(result._obj).toLowerCase() === 'error' || typeof result.result === 'number' && result.result < 0) {
    const e = new Error(result.message || 'Photoshop action failed: ' + actionName);
    e.number = result.result; e.step = actionName;
    throw markCancellation(null, e);
  }
  return results;
}
function isCancellation(error) {
  for (let item = error, depth = 0; item && typeof item === 'object' && depth < 8; item = item.cause, depth++) {
    if (item.cancelled === true || [item.number, item.code, item.result].some(code => code === -128 || code === '-128')) return true;
  }
  return false;
}
function markCancellation(ctx, error) {
  if (!(ctx && ctx.isCancelled) && !isCancellation(error)) return error;
  const result = error && typeof error === 'object' ? error : new Error('Cancelled.');
  try { result.cancelled = true; return result; }
  catch (_) {
    // Native exceptions can be read-only.
    return Object.assign(new Error(result.message || 'Cancelled.'), { cancelled: true, cause: result, number: result.number, code: result.code });
  }
}
function cancel(ctx) {
  if (ctx.isCancelled) throw markCancellation(ctx, new Error('Cancelled.'));
}
async function withHistory(ctx, documentID, name, work, warn) {
  cancel(ctx);
  const id = await ctx.hostControl.suspendHistory({ documentID, name });
  if (id == null || id === 0xffffffff) throw new Error('Photoshop could not start a reversible history step.');
  let value, error, failed = false;
  try { cancel(ctx); value = await work(); cancel(ctx); } catch (e) { failed = true; error = e; }
  try { await ctx.hostControl.resumeHistory(id, !failed); }
  catch (e) { if (!failed) throw e; try { warn('History cleanup failed: ' + String(e && e.message != null ? e.message : e), e); } catch (_) {} }
  if (failed) throw error; return value;
}
function createHost(ps, environment = {}) {
  const { app, core, constants: C, action } = ps;
  const byID = id => app.documents.find(d => d.id === id);
  const batch = async descriptor => assertResults(await action.batchPlay([{ ...descriptor, _options: { dialogOptions: 'dontDisplay', ...descriptor._options } }], {}), descriptor._obj);
  let version = environment.photoshop;
  if (!version) try { version = app.version; } catch (_) {}
  return { app, C, byID, cancel, batch, version: version || 'unavailable',
    async modal(name, work, options = {}) {
      try {
        return await core.executeAsModal(async ctx => { cancel(ctx); return work(ctx); },
          { commandName: name, timeOut: 2, interactive: options.interactive === true });
      } catch (error) { throw markCancellation(null, error); }
    },
    async select(id) {
      if (!byID(id)) throw new Error('The operation document was closed.');
      if (app.activeDocument && app.activeDocument.id === id) return;
      await batch({ _obj: 'select', _target: [{ _ref: 'document', _id: id }] });
      if (!app.activeDocument || app.activeDocument.id !== id) throw new Error('Photoshop did not activate the requested document.');
    },
    async own(ctx, doc) { await ctx.hostControl.registerAutoCloseDocument(doc.id); return doc; },
    async close(ctx, doc) { if (!doc || !byID(doc.id) || ctx.isCancelled) return; const id = doc.id; await doc.close(C.SaveOptions.DONOTSAVECHANGES); await ctx.hostControl.unregisterAutoCloseDocument(id); },
    validate(doc, copy) {
      if (!doc) throw new Error('Open a document first.');
      if (doc.quickMaskMode) throw new Error('Exit Quick Mask mode first.');
      if (![C.DocumentMode.RGB, C.DocumentMode.GRAYSCALE].includes(doc.mode)) throw new Error('Use RGB or Grayscale. Original color mode is not converted automatically.');
      if (![C.BitsPerChannelType.EIGHT, C.BitsPerChannelType.SIXTEEN].includes(doc.bitsPerChannel)) throw new Error('Use 8 or 16 bits per channel. 32-bit HDR is not converted automatically.');
      if (copy && !(app.preferences && app.preferences.general && app.preferences.general.exportClipboard === true)) throw new Error('Enable external paste in the panel, then try again.');
    }
  };
}
module.exports = { createHost, assertResults, withHistory, isCancellation, markCancellation };
