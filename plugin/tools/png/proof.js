'use strict';
// A separate export profile. Proof never inherits Replace or clipboard behavior.
const { readProofDraft } = require('../../core/preferences.js');
function proofSize(width, height, edge) {
  readProofDraft({ proofEdgePx: edge });
  if (![width, height].every(v => Number.isInteger(v) && v > 0)) throw new Error('Invalid review image dimensions.');
  const scale = Math.min(1, edge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
async function resizeProof(doc, ctx, host, job) {
  const target = proofSize(doc.width, doc.height, job.options.proofEdgePx);
  if (doc.width !== target.width || doc.height !== target.height) {
    job.progress('Scaling the review copy…');
    host.cancel(ctx);
    await doc.resizeImage(target.width, target.height);
    host.cancel(ctx);
    if (doc.width !== target.width || doc.height !== target.height) throw new Error('Photoshop did not apply the requested review size.');
  }
}
module.exports = { proofSize, resizeProof };
