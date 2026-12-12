'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { fixture } = require('./fixture.cjs');
const { layerFixture } = require('./layer-fixture.cjs');
const { chunk, pngFixture } = require('./png-fixture.cjs');
const { verifyPNG, verifyPNGAsync } = require('../plugin/tools/png/verify-file.js');
const { proofSize } = require('../plugin/tools/png/proof.js');
const { assertResults, markCancellation, isCancellation, withHistory } = require('../plugin/core/host.js');
const { createManifest } = require('../scripts/build.cjs');
const registry = require('../plugin/tools/index.js');

test('UXP v5 manifest keeps all original command IDs, the panel and existing permissions', () => {
  const product = require('../plugin/product.json'), m = require('../plugin/manifest.json');
  assert.deepEqual(m, createManifest(product, registry.list()));
  assert.equal(m.manifestVersion, 5);
  assert.equal(m.id, 'com.nasaat.pngrelay');
  assert.equal(m.main, 'main.js');
  assert.deepEqual(m.host, { app: 'PS', minVersion: '26.9.0', data: { apiVersion: 2, enableMenuRecording: true } });
  assert.deepEqual(m.requiredPermissions, { localFileSystem: 'fullAccess', clipboard: 'readAndWrite' });
  const [panel, ...commands] = m.entrypoints;
  assert.equal(panel.id, 'relayPanel');
  for (const axis of ['width', 'height']) for (const pref of [panel.preferredDockedSize, panel.preferredFloatingSize]) {
    assert.ok(panel.minimumSize[axis] <= pref[axis] && pref[axis] <= panel.maximumSize[axis]);
  }
  assert.ok(commands.every(c => c.type === 'command' && c.label.default.trim()));
  const legacy = ['exportCopy', 'copyImageOnly', 'selectionSmart', 'exportPngOnly', 'quickPsd', 'expandSelection',
    'contractSelection', 'fillCurrentLayer', 'convertSmartObject', 'smartCameraRaw', 'addBlackMask', 'addClippedCurves', 'addClippedHueSaturation', 'addSolidColor'];
  const added = ['fitCurrentLayer', 'stampVisible', 'exportReviewPng', 'batchReviewPng', 'reviewAllOpenDocs'];
  assert.deepEqual(commands.map(c => c.id).sort(), [...legacy, ...added, 'changeOnlyEditMask', 'batchFolderChangeMask', 'retouchLayer', 'addFilmGrain', 'frequencySeparation'].sort());
  for (const id of added) assert.equal(registry.list().find(t => t.commandId === id).defaultVisible, false);
  for (const commandId of ['relayPanel', 'constructor', 'toString', '']) {
    assert.throws(() => createManifest(product, [{ ...registry.list()[0], commandId }]), /command ID/);
  }
});

test('batchPlay fails closed on malformed replies and errors without a native rejection', () => {
  for (const reply of [undefined, [], [[]], [null], ['OK'], [{}, {}]]) assert.throws(() => assertResults(reply, 'select'), /invalid result for select/);
  assert.deepEqual(assertResults([{}]), [{}]);
  assert.throws(() => assertResults([{ result: -25920 }], 'invert'), e => e.step === 'invert' && e.number === -25920);
  assert.throws(() => assertResults([{ _obj: 'Error', result: -128 }]), isCancellation);
  const original = Object.freeze({ number: -128, message: 'Escape' });
  const error = markCancellation(null, original);
  assert.equal(error.cause, original); assert.equal(error.cancelled, true); assert.equal(error.number, -128);
  assert.equal(isCancellation({ cause: { code: '-128' } }), true);
  const cyclic = {}; cyclic.cause = cyclic; assert.equal(isCancellation(cyclic), false);
});

test('history cancellation at either await boundary rolls back exactly once', async () => {
  for (const early of [false, true]) {
    const commits = [], ctx = { hostControl: {
      async suspendHistory() { ctx.isCancelled = early; return 73; },
      async resumeHistory(id, commit) { assert.equal(id, 73); commits.push(commit); }
    } };
    let worked = false;
    await assert.rejects(withHistory(ctx, 1, 'test', async () => { worked = true; ctx.isCancelled = true; }), isCancellation);
    assert.equal(worked, !early); assert.deepEqual(commits, [false]);
  }
});

test('Review PNG uses one scaled sRGB scratch, never touches the master or clipboard, and numbers collisions', async () => {
  const f = fixture(), old = new f.Entry('Design.png'), mask = f.source.selection.mask;
  f.files.set(old.name, old); f.app.preferences.general.exportClipboard = false;
  const run = () => f.runner.run('png.proof', { proofEdgePx: 1200, srgb: false, overwrite: true, compression: 0 });
  const first = await run();
  assert.equal(first.status, 'complete', first.error); assert.equal(first.filename, 'Design — Review.png');
  assert.equal(first.width, 1200); assert.equal(first.height, 633); assert.equal(first.verification.bitDepth, 16);
  assert.equal(f.source.width, 4096); assert.equal(f.source.selection.mask, mask);
  assert.equal(f.app.activeDocument, f.source); assert.equal(f.app.documents.length, 1);
  assert.deepEqual(f.events.filter(k => ['duplicate', 'resizeImage', 'profile', 'save', 'read', 'copy', 'open'].includes(k)), ['duplicate', 'resizeImage', 'profile', 'save', 'read']);
  const initial = f.files.get(first.filename);
  assert.equal((await run()).filename, 'Design — Review (2).png');
  assert.equal(f.files.get(first.filename), initial); assert.equal(f.files.get(old.name), old); assert.equal(f.files.size, 3);
});

test('proof bounds never upscale or round to zero, invalid input fails before opening a folder', async () => {
  assert.deepEqual(proofSize(1, 200000, 64), { width: 1, height: 64 });
  assert.deepEqual(proofSize(100, 50, 8192), { width: 100, height: 50 });
  const f = fixture(); f.source.width = 120; f.source.height = 140;
  for (const proofEdgePx of [63, 64.5, 'abc', Infinity, 8193]) {
    assert.equal((await f.runner.run('png.proof', { proofEdgePx })).status, 'error');
  }
  assert.equal(f.folderCalls(), 0);
  assert.equal((await f.run('png.proof')).width, 120); assert.ok(!f.events.includes('resizeImage'));
});

test('proof refuses ignored resizes, profile failures and damaged files without residue', async () => {
  for (const failure of ['resizeImage', 'ignoreResize', 'profile', 'corruptPNG']) {
    const f = fixture({ [failure]: true });
    const result = await f.run('png.proof');
    assert.equal(result.status, 'error', failure); assert.equal(result.pngSaved, false);
    assert.equal(f.app.documents.length, 1); assert.equal(f.files.size, 0); assert.equal(f.copied.length, 0);
  }
});

test('Save As while resolving a folder stops the export before any duplicate or write', async () => {
  const f = fixture({ folder() { f.source.path = 'C:/Moved/Design.psd'; } });
  assert.match((await f.run()).error, /save location changed/);
  assert.ok(!f.events.includes('duplicate')); assert.equal(f.files.size, 0);
});

test('Save As of Smart Area content invalidates its remembered parent export name', async () => {
  const f = fixture();
  const original = await f.run('png.selection-smart'); assert.equal(original.status, 'complete', original.error);
  f.app.activeDocument.path = 'C:/Art/Relocated.psd';
  const next = await f.run('png.export-only'); assert.equal(next.filename, 'Relocated.png');
  assert.equal(f.files.size, 2); assert.ok(f.files.has(original.filename));
});

test('a concurrent file appearing after preflight is safe even when Replace is enabled', async () => {
  const f = fixture({ read() { f.files.set(newcomer.name, newcomer); } }), newcomer = new f.Entry('Design.png');
  const r = await f.run('png.export-only');
  assert.equal(r.status, 'error'); assert.equal(r.pngSaved, false); assert.equal(f.files.get('Design.png'), newcomer);
  assert.equal(f.files.size, 1); assert.ok(!f.events.includes('backup'));
});

test('ambiguous case collisions on case-sensitive storage stop before the copy', async () => {
  const f = fixture();
  for (const name of ['Design.png', 'DESIGN.PNG']) f.files.set(name, new f.Entry(name));
  assert.match((await f.run()).error, /differ only by case/);
  assert.equal(f.files.size, 2); assert.equal(f.copied.length, 0);
});

test('cancellation after backup restores original casing and removes the staged file', async () => {
  const f = fixture({ backup() { f.ctx.isCancelled = true; } }), previous = new f.Entry('DESIGN.PNG');
  f.files.set(previous.name, previous);
  const result = await f.run('png.export-only');
  assert.equal(result.status, 'cancelled'); assert.equal(result.pngSaved, false);
  assert.deepEqual([...f.files.keys()], ['DESIGN.PNG']); assert.equal(f.files.get('DESIGN.PNG'), previous);
});

test('native clipboard cancellation prevents file promotion and cleans the scratch', async () => {
  const f = fixture({ copy() { throw Object.freeze({ message: 'Escape', number: -128 }); } });
  const result = await f.run();
  assert.equal(result.status, 'cancelled'); assert.equal(result.code, -128); assert.equal(f.files.size, 0);
  assert.equal(f.app.documents.length, 1); assert.equal(f.runner.busy, false);
});

test('Copy Composition tolerates an unreadable source path and guards against a non-isolated duplicate', async () => {
  const f = fixture();
  Object.defineProperty(f.source, 'path', { get() { throw new Error('No local file'); } });
  assert.equal((await f.run('png.copy-only')).status, 'complete');
  f.source.duplicate = async () => f.source;
  assert.match((await f.run('png.copy-only')).error, /isolated/);
  assert.equal(f.copied.length, 1); assert.equal(f.app.activeDocument, f.source); assert.ok(f.source.selection.bounds);
});

test('large CRC scans cooperate with Escape and match synchronous validation on byte views', async () => {
  const expected = { width: 1, height: 1, bitDepth: 16, mode: 'RGB' };
  const bytes = pngFixture(1, 1, 16, 6, { beforeImage: [chunk('tEXt', Buffer.alloc(4 * 1024 * 1024))] });
  const view = Buffer.concat([Buffer.alloc(7), bytes, Buffer.alloc(4)]).subarray(7, -4);
  let pauses = 0;
  assert.deepEqual(await verifyPNGAsync(view, expected, undefined, async () => { pauses++; }), verifyPNG(view, expected));
  assert.equal(pauses, 1);
  let cancel = false;
  await assert.rejects(verifyPNGAsync(view, expected, () => { if (cancel) throw new Error('Stopped'); }, async () => { cancel = true; }), /Stopped/);
});

test('invalid length, order and duplicate PLTE chunks fail both validators', async () => {
  const palette = chunk('PLTE', Buffer.alloc(3)), expected = { width: 1, height: 1, bitDepth: 16, mode: 'RGB' };
  for (const options of [{ afterImage: [palette] }, { beforeImage: [palette, palette] }, { beforeImage: [chunk('PLTE', Buffer.alloc(2))] }]) {
    const png = pngFixture(1, 1, 16, 6, options);
    assert.throws(() => verifyPNG(png, expected), /palette/);
    await assert.rejects(verifyPNGAsync(png, expected), /palette/);
  }
});

test('Fit centers a proportionally scaled portrait layer and restores the exact feathered selection', async () => {
  const f = layerFixture(), mask = f.doc.selection.mask;
  f.data.get(f.original).bounds = { left: 30, top: -50, right: 530, bottom: 950 };
  const r = await f.run('layers.fit-current');
  assert.equal(r.status, 'complete', r.error); assert.equal(r.layerFitted, true); assert.equal(r.fitTransform.mode, 'contain');
  const b = f.data.get(f.original).bounds;
  assert.equal(b.bottom - b.top, f.doc.height); assert.equal(b.right - b.left, f.doc.height / 2);
  assert.equal(b.right + b.left, f.doc.width); assert.equal(b.top + b.bottom, f.doc.height);
  assert.equal(f.doc.selection.mask, mask); assert.equal(f.doc.channels.length, 1); assert.deepEqual(f.commits, [true]);
});

test('Fit rejects locked groups and linked layers before history starts', async () => {
  const f = layerFixture(), group = f.add('Group', f.C.LayerKind.GROUP), child = f.add('Child', f.C.LayerKind.NORMAL, group);
  f.select([child]); f.data.get(group).positionLocked = true;
  assert.match((await f.run('layers.fit-current')).error, /parent group/);
  f.data.get(group).positionLocked = false; f.data.get(child).linkedLayers = [{ id: f.other }];
  assert.match((await f.run('layers.fit-current')).error, /Unlink/);
  assert.deepEqual(f.commits, []); assert.ok(!f.events.includes('scale'));
});

test('Stamp Visible creates one top pixel layer, excludes hidden layers and leaves source pixels intact', async () => {
  const f = layerFixture(), mask = f.doc.selection.mask; f.data.get(f.other).visible = false;
  const r = await f.run('layers.stamp-visible'); assert.equal(r.status, 'complete', r.error); assert.equal(r.stamped, true);
  assert.equal(f.data.size, 3); assert.equal(f.doc.layers[0].id, f.active[0]); assert.equal(f.data.get(f.other).visible, false);
  assert.deepEqual(f.data.get(f.active[0]).composition, [f.original]); assert.equal(f.doc.selection.mask, mask);
  assert.equal(f.doc.channels.length, 1); assert.deepEqual(f.commits, [true]);
});

test('restoring the selection is part of the Fit and Stamp transactions', async () => {
  for (const id of ['layers.fit-current', 'layers.stamp-visible']) {
    const f = layerFixture({ restore: true }), before = structuredClone(f.data);
    const r = await f.run(id); assert.equal(r.status, 'error'); assert.deepEqual(f.data, before);
    assert.equal(r.stamped, undefined); assert.equal(r.layerFitted, undefined);
    assert.deepEqual(f.commits, [false]); assert.equal(f.doc.channels.length, 1);
  }
});

test('mask descriptors identify their layer and document even with a mask thumbnail active', async () => {
  const f = layerFixture();
  f.doc.activeChannels = [{ get kind() { throw new Error('Mask channel has no kind'); } }];
  f.data.get(f.original).hasUserMask = true; f.data.get(f.original).mask = [0, 40, 255];
  const r = await f.run('layers.black-mask'); assert.equal(r.status, 'complete', r.error);
  const targets = f.descriptors.filter(c => c._obj === 'select' && c._target[0]._ref === 'channel');
  assert.ok(targets.length >= 2);
  for (const c of targets) assert.deepEqual(c._target.slice(1), [{ _ref: 'layer', _id: f.original }, { _ref: 'document', _id: f.doc.id }]);
});

test('selection bounds changing during the modal wait or collapsing mid-contract fail safely', async () => {
  const f = layerFixture({ onModal({ doc }) { doc.selection.bounds.left++; } });
  assert.match((await f.run('selection.expand', { expandPx: 8 })).error, /bounds changed/); assert.deepEqual(f.commits, []);
  const g = layerFixture(), mask = g.doc.selection.mask;
  g.doc.selection.contract = async () => { g.doc.selection.bounds = null; g.doc.selection.mask = null; };
  const r = await g.run('selection.contract', { contractPx: 8 });
  assert.match(r.error, /disappeared/); assert.equal(r.selectionContracted, undefined);
  assert.deepEqual(g.commits, [false]); assert.equal(g.doc.selection.mask, mask);
});

test('mask-only DOM getters cannot veto full export or crash Smart Area validation', async () => {
  const f = fixture();
  f.source.activeChannels = [{ get kind() { throw new Error('Undefined channel'); } }];
  Object.defineProperty(f.source, 'activeLayers', { get() { throw new Error('No DOM target'); } });
  assert.equal((await f.run('png.export-only')).status, 'complete');
  assert.match((await f.run('png.selection-smart')).error, /composite channel/);
  assert.equal(f.app.documents.length, 1); assert.equal(f.files.size, 1);
});

test('long numbered review names keep the Review label and complete Unicode characters', () => {
  const { nextPNGName } = require('../plugin/tools/png/service.js');
  const occupied = new Set(), request = '😀'.repeat(145) + ' — Review.png';
  for (let n = 1; n <= 11; n++) {
    const name = nextPNGName(request, occupied);
    assert.ok(name.length <= 240);
    assert.ok(name.endsWith(' — Review' + (n === 1 ? '' : ' (' + n + ')') + '.png'));
    assert.equal(Buffer.from(name).toString('utf8'), name); occupied.add(name.toLowerCase());
  }
});

test('resolved but ineffective selects are rejected before acting on another document or layer', async () => {
  const { createHost } = require('../plugin/core/host.js'), { selectLayer } = require('../plugin/core/layers.js');
  const doc = { id: 1, layers: [{ id: 2, kind: 'pixel' }], activeLayers: [] };
  const host = createHost({ app: { activeDocument: doc, documents: [doc, { id: 2 }] }, action: { batchPlay: async () => [{}] } });
  await assert.rejects(host.select(2), /did not activate/);
  await assert.rejects(selectLayer(host, doc, 2), /did not select/);
});

test('a failed options snapshot or diagnostic sink cannot wedge subsequent tools', async () => {
  const { createRunner } = require('../plugin/core/runner.js');
  const fail = () => { throw new Error('Detached'); };
  const runner = createRunner({ get: () => ({ execute() {} }) }, job => job, fail, '3.2', { operation: fail, event: fail, error: fail });
  const result = await runner.run('test', { get bad() { throw new Error('Stale options'); } });
  assert.equal(result.error, 'Stale options'); assert.equal(runner.busy, false);
  assert.equal((await runner.run('test', {})).status, 'complete');
});
