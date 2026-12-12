'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture } = require('./fixture.cjs');
const { nextPNGName } = require('../plugin/tools/png/service.js');
const { REVIEW_PRESETS } = require('../plugin/core/review-options.js');
const batch = 'png.review-batch', all = 'png.review-all';

test('Four-size review works independently of clipboard, ordinary compression and existing PNGs', async () => {
  const f = fixture();
  f.app.preferences.general.exportClipboard = false;
  const old = new f.Entry('design — REVIEW 1600px.png');
  f.files.set(old.name, old);
  const two = f.makeDoc('Else.psd', 'C:/Art/Else.psd');
  f.app.activeDocument = f.source;
  const r = await f.runner.run(batch, { reviewEdges: REVIEW_PRESETS.slice().reverse(), compression: '', overwrite: true, srgb: false });
  assert.equal(r.status, 'complete', r.error); assert.equal(r.batch.total, 1); assert.equal(r.batch.saved, 4);
  assert.equal(f.files.get(old.name), old); assert.equal(f.files.size, 5);
  assert.deepEqual(r.batch.results[0].files.map(i => [i.edge, i.width, i.height]), [
    [1200, 1200, 633], [1600, 1600, 844], [2048, 2048, 1080], [3840, 3840, 2025]
  ]);
  assert.equal(r.batch.results[0].files[1].filename, 'Design — Review 1600px (2).png');
  assert.ok(r.batch.results[0].files.every(file => file.verification.method === 'PNG structure + CRC'));
  assert.equal(f.app.activeDocument, f.source); assert.deepEqual(f.app.documents, [f.source, two]);
  assert.equal(f.events.filter(k => k === 'modal').length, 1);
  assert.equal(f.events.filter(k => k === 'profile').length, 4);
  assert.ok(!f.events.includes('copy') && !f.events.includes('open'));
  assert.equal(f.source.width, 4096); assert.deepEqual(f.source.selection.mask, [0, 64, 128, 255]);
});
test('Review All snapshots eligible docs, reuses folders, restores focus, skips unsaved, inaccessible and unsupported inputs', async () => {
  const f = fixture();
  f.makeDoc('Cloud', '');
  f.makeDoc('Bad.psd', 'C:/Art/Bad.psd').quickMaskMode = true;
  f.makeDoc('HDR.psb', 'C:/Art/HDR.psb').bitsPerChannel = 32;
  const inaccessible = f.makeDoc('No path', '');
  Object.defineProperty(inaccessible, 'path', { get() { throw new Error('Access denied'); } });
  const start = f.makeDoc('Эскиз.psb', 'C:/Art/Эскиз.psb', 100, 200, f.C.BitsPerChannelType.EIGHT);
  start.mode = f.C.DocumentMode.GRAYSCALE;
  const r = await f.runner.run(all, { reviewEdges: [1200, 3840] });
  assert.equal(r.status, 'complete', r.error);
  assert.equal(r.batch.total, 6); assert.equal(r.batch.skipped, 4); assert.equal(r.batch.completed, 2);
  assert.equal(r.batch.saved, 4); assert.equal(f.folderCalls(), 1);
  assert.ok(f.events.indexOf('folder') < f.events.indexOf('modal')); assert.equal(f.events.filter(e => e === 'modal').length, 1);
  for (const edge of [1200, 3840]) {
    const file = f.files.get('Эскиз — Review ' + edge + 'px.png');
    assert.deepEqual(file.image, { width: 100, height: 200, depth: f.C.BitsPerChannelType.EIGHT, mode: 'RGB' });
  }
  assert.equal(start.mode, 'GRAY'); assert.equal(f.app.activeDocument, start); assert.equal(f.app.documents.length, 6);
  assert.equal(r.warnings.length, 4); assert.match(r.message, /4 skipped/);
});
test('All-open job will not enroll newly opened projects while waiting for modal access', async () => {
  let f;
  f = fixture({ modal() { f.makeDoc('New.psd', 'C:/Art/New.psd'); f.app.activeDocument = f.source; } });
  const r = await f.runner.run(all);
  assert.equal(r.status, 'complete'); assert.equal(r.batch.total, 1);
  assert.deepEqual([...f.files.keys()], ['Design — Review 1600px.png']);
});
test('Active document switch aborts the batch before exporting', async () => {
  const f = fixture({ changedDocument: true });
  const r = await f.runner.run(all);
  assert.equal(r.status, 'error'); assert.match(r.error, /active document changed/);
  assert.equal(f.files.size, 0); assert.ok(!f.events.includes('duplicate'));
});
test('Save As while preflighting all documents skips the stale target, completes the other and records a partial error', async () => {
  let f;
  f = fixture({ folder() { f.source.path = 'C:/Art/Moved.psd'; } });
  const start = f.makeDoc('Current.psd', 'C:/Art/Current.psd');
  const r = await f.runner.run(all);
  assert.equal(r.status, 'error'); assert.equal(r.pngSaved, true);
  assert.equal(r.batch.failed, 1); assert.match(r.batch.results[0].error.message, /changed/);
  assert.deepEqual([...f.files.keys()], ['Current — Review 1600px.png']); assert.equal(f.app.activeDocument, start);
  assert.doesNotMatch(f.statuses.at(-1)[0], /copying did not finish/i);
});
test('A damaged first review cannot replace a file or prevent the next project from completing', async () => {
  let count = 0;
  const fail = { read() { fail.corruptPNG = ++count === 1; } };
  const f = fixture(fail);
  f.makeDoc('Second.psd', 'C:/Art/Second.psd');
  const r = await f.runner.run(all, { reviewEdges: [1200, 2048] });
  assert.equal(r.status, 'error'); assert.equal(r.batch.completed, 1); assert.equal(r.batch.failed, 1);
  assert.match(r.batch.results[0].error.message, /checksum failed/i);
  assert.equal(f.app.documents.length, 2); assert.equal(f.files.size, 2);
  assert.ok([...f.files.keys()].every(name => name.startsWith('Second — Review')));
});
test('Native cancellation after one file stops the remaining sizes and documents with a truthful saved count', async () => {
  let n = 0;
  const f = fixture({ save() { if (++n === 2) throw Object.assign(new Error('Stopped'), { number: -128 }); } });
  const start = f.makeDoc('Two.psd', 'C:/Art/Two.psd');
  const r = await f.runner.run(all, { reviewEdges: REVIEW_PRESETS });
  assert.equal(r.status, 'cancelled'); assert.equal(r.batch.saved, 1); assert.equal(r.batch.results[0].status, 'cancelled');
  assert.equal(r.batch.results[1].status, 'pending'); assert.equal(n, 2);
  assert.equal(f.app.activeDocument, start); assert.equal(f.files.size, 1);
  assert.match(f.statuses.at(-1)[0], /1 review PNG/); assert.doesNotMatch(f.statuses.at(-1)[0], /copying/i);
});
test('No valid local documents or malformed batch sizes cannot create a scratch or request a folder', async () => {
  const f = fixture();
  for (const reviewEdges of [[], [1200, 1200], [1201], ['1600'], null, {}, 2048, [3840, 0]]) {
    assert.equal((await f.runner.run(all, { reviewEdges })).status, 'error');
  }
  f.source.path = '';
  assert.equal((await f.runner.run(all)).status, 'error');
  assert.equal(f.folderCalls(), 0); assert.ok(!f.events.includes('modal')); assert.equal(f.files.size, 0);
});
test('Review numbering reserves the size label even on long names and never overwrites an open PNG', async () => {
  const stem = 'Проект'.repeat(50), label = ' — Review 2048px.png';
  const first = nextPNGName(stem + label, new Set()), second = nextPNGName(stem + label, new Set([first.toLowerCase()]));
  assert.ok(first.length <= 240 && first.endsWith(label)); assert.ok(second.endsWith(' — Review 2048px (2).png'));
  const f = fixture();
  f.makeDoc('Review', 'C:/Art/Design — REVIEW 1600px.png');
  f.app.activeDocument = f.source;
  assert.equal((await f.runner.run(batch)).status, 'complete');
  assert.deepEqual([...f.files.keys()], ['Design — Review 1600px (2).png']);
});
