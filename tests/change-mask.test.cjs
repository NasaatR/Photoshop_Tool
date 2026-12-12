'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { layerFixture } = require('./layer-fixture.cjs');
const { readMaskDraft } = require('../plugin/core/review-options.js');
const registry = require('../plugin/tools/index.js');
const action = 'layers.change-mask';

// A small 1D test double with explicit channels and pixels. The filters below
// model control flow and coverage, not Photoshop's exact blend/feather kernels.
function frames(fault = {}) {
  const f = layerFixture(fault);
  const { doc, app, C, ctx, ps, original, other, events } = f;
  C.BlendMode = { DIFFERENCE: 'difference', NORMAL: 'normal' };
  C.SaveOptions = { DONOTSAVECHANGES: 9 };
  C.SelectionType = { INTERSECT: 'intersect', REPLACE: 'replace' };
  const backdrop = [9, 12, 23, 33, 17, 18, 19, 39, 43];
  const changed = fault.identical ? backdrop.slice() : [8, 11, 24, 35, 155, 18, 20, 40, 42];
  doc.width = backdrop.length; doc.height = 1;
  doc.mode = fault.gray ? C.DocumentMode.GRAYSCALE : C.DocumentMode.RGB;
  doc.bitsPerChannel = fault.depth || 8;
  const bounds = { top: 0, bottom: 1, left: 0, right: doc.width };
  for (const [id, pixels] of [[original, backdrop], [other, changed]]) {
    Object.assign(f.data.get(id), { pixels, blendMode: 'normal', fillOpacity: 100, opacity: 100 });
  }
  f.data.get(original).isBackgroundLayer = !fault.pixelBase;
  if (fault.smart) f.data.get(other).kind = C.LayerKind.SMARTOBJECT;
  const unrelated = f.add('Do not compare');
  f.data.get(unrelated).pixels = backdrop.map(() => 255);
  f.select(fault.reverse ? [other, original] : [original, other]);
  doc.activeChannels = [new Proxy({}, { get() { throw new Error('Unsafe mask DOM getter'); } })];
  const originalLoad = doc.selection.load;
  doc.selection.load = async function(channel, mode) {
    if (mode === 'replace') {
      events.push('loadDiff');
      assert.equal(app.activeDocument, doc); assert.equal(channel, work.componentChannels[0]);
      this.mask = channel.pixels.slice(); this.bounds = fault.loadLost ? null : bounds;
    } else if (mode === 'intersect') {
      events.push('intersect');
      this.mask = this.mask.map((value, i) => Math.min(value, channel.mask[i]));
    } else await originalLoad.call(this, channel);
  };
  doc.selection.expand = async function(n, canvas) {
    events.push('grow'); assert.equal(canvas, false);
    this.mask = this.mask.map((_, i, a) => Math.max(...a.slice(Math.max(0, i - n), i + n + 1)));
  };
  doc.selection.feather = async function(radius, canvas) {
    events.push('feather'); assert.equal(canvas, false); assert.ok(radius > 0);
    this.mask = this.mask.map((v, i, a) => Math.round(((a[i - 1] || 0) + v * 2 + (a[i + 1] || 0)) / 4));
    if (fault.collapse) this.bounds = null;
  };
  const autoClose = new Set();
  ctx.hostControl.registerAutoCloseDocument = async id => { assert.notEqual(id, doc.id); autoClose.add(id); };
  ctx.hostControl.unregisterAutoCloseDocument = async id => { assert.equal(autoClose.delete(id), true); };
  const modal = ps.core.executeAsModal;
  ps.core.executeAsModal = async (...args) => {
    try { return await modal(...args); }
    finally {
      app.documents = app.documents.filter(d => !autoClose.has(d.id));
      if (autoClose.has(app.activeDocument.id)) app.activeDocument = doc;
      autoClose.clear();
    }
  };
  let work, serial = 80;
  function makeScratch() {
    const channel = { kind: 'component', get histogram() {
      const bins = Array(256).fill(0);
      for (const pixel of channel.pixels) bins[pixel]++;
      return bins;
    } };
    let flattened = false;
    const copies = doc.layers.filter(l => f.active.includes(l.id)).map(l => new Proxy({ ...structuredClone(f.data.get(l.id)), id: ++serial }, {
      get(target, key) { if (flattened) throw new Error('Stale layer handle after flatten'); return target[key]; }
    }));
    work = {
      id: 700, width: doc.width, height: doc.height, mode: doc.mode, bitsPerChannel: doc.bitsPerChannel,
      layers: copies, activeLayers: copies, componentChannels: [channel],
      selection: { bounds: null, async load(layer) { assert.equal(layer.id, copies[1].id); this.solid = !fault.alpha; this.bounds = bounds; },
        async deselect() { this.bounds = null; } },
      async flatten() {
        assert.equal(app.activeDocument, work); assert.equal(this.selection.bounds, null);
        assert.equal(copies[0].blendMode, 'difference');
        assert.equal(copies[1].blendMode, 'normal');
        channel.pixels = copies[0].pixels.map((n, i) => Math.abs(n - copies[1].pixels[i]));
        this.layers = this.activeLayers = [{ id: ++serial, kind: C.LayerKind.NORMAL }];
        flattened = true; events.push('flatten');
      },
      async close(option) {
        assert.equal(option, C.SaveOptions.DONOTSAVECHANGES); events.push('closeWork');
        if (fault.close) throw new Error('Close failed');
        app.documents = app.documents.filter(d => d !== work); app.activeDocument = doc;
      }
    };
    if (fault.badSize) work.width++;
    if (fault.extra) work.layers.push(f.layer(unrelated));
    app.documents.push(work); app.activeDocument = work;
  }
  const play = ps.action.batchPlay;
  ps.action.batchPlay = async commands => {
    const [c] = commands;
    assert.equal(c._options.dialogOptions, 'dontDisplay');
    if (c._obj === 'make' && c._target?.[0]._ref === 'document') {
      assert.equal(c.using._value, 'targetEnum'); assert.equal(doc.selection.bounds, null); events.push('isolate');
      if (!fault.noDoc) makeScratch();
    } else if (c._obj === 'select' && c._target[0]._ref === 'document') {
      assert.equal(c._target[0]._id, doc.id); app.activeDocument = doc;
    } else if (work && app.activeDocument === work) {
      events.push(c._obj);
      if (fault.stop === c._obj) return [{ _obj: 'error', result: fault.code || -34, message: 'Comparison failed' }];
      if (c._obj === 'select') {
        assert.equal(c._target[1]._id, work.id);
        work.activeLayers = [work.layers.find(l => l.id === c._target[0]._id)];
      } else if (c._obj === 'set') {
        assert.equal(c._target[1]._id, work.id);
        assert.equal(c._target[0]._id, work.layers[0].id);
        assert.equal(c.to.mode._enum, 'blendMode');
        if (!fault.noBlend) work.layers[0].blendMode = c.to.mode._value;
      } else if (c._obj === 'desaturate') assert.equal(work.mode, 'RGB');
      else if (c._obj === 'thresholdClassEvent') {
        const channel = work.componentChannels[0];
        if (!fault.noThreshold) channel.pixels = channel.pixels.map(v => v >= c.level ? 255 : 0);
        if (fault.cancel) ctx.isCancelled = true;
      } else assert.fail('Unexpected scratch action ' + c._obj);
    } else if (c._obj === 'make' && c.new) {
      events.push('makeEditMask');
      assert.equal(c.new._class, 'channel'); assert.equal(c.at._value, 'mask');
      assert.deepEqual(f.active, [other]); assert.equal(app.activeDocument, doc);
      assert.equal(c.using._value, fault.identical ? 'hideAll' : 'revealSelection');
      if (!fault.noMask) Object.assign(f.data.get(other), { hasUserMask: true, mask: fault.identical ? backdrop.map(() => 0) : doc.selection.mask.slice() });
    } else return play(commands);
    return [{}];
  };
  return Object.assign(f, { unrelated, autoClose });
}

test('Edit Mask validates independent threshold, expansion and feather limits before mutation', () => {
  assert.deepEqual(registry.get(action).readOptions({ compression: '', expandPx: 'oops' }), { maskThreshold: 12, maskExpandPx: 0, maskFeatherPx: 0 });
  assert.equal(readMaskDraft({ maskThreshold: '255', maskExpandPx: '500', maskFeatherPx: '250' }).maskThreshold, 255);
  for (const field of ['maskThreshold', 'maskExpandPx', 'maskFeatherPx']) {
    for (const value of ['', -1, null, NaN, true, Infinity, ' ', [], 501]) assert.throws(() => readMaskDraft({ [field]: value }));
  }
  for (const options of [{ maskThreshold: 0 }, { maskThreshold: 256 }, { maskThreshold: 1.5 }, { maskExpandPx: 1.2 }, { maskFeatherPx: 0.01 }]) {
    assert.throws(() => readMaskDraft(options));
  }
});
for (const options of [{}, { reverse: true, smart: true, depth: 16 }, { gray: true, depth: 16, pixelBase: true }]) {
  test('Edit Mask resolves real stack order, masks one change, preserves all originals ' + JSON.stringify(options), async () => {
    const f = frames(options), old = structuredClone(f.data), saved = f.doc.selection.mask;
    const r = await f.run(action);
    assert.equal(r.status, 'complete', r.error); assert.deepEqual(f.commits, [true]); assert.equal(r.changeMaskAdded, true);
    assert.equal(r.layerID, f.other); assert.equal(r.changeMaskPlan.base, f.original);
    assert.equal(r.pngSaved || r.imageCopied, false);
    const top = f.data.get(f.other);
    assert.deepEqual(top.mask, [0, 0, 0, 0, 255, 0, 0, 0, 0]);
    assert.deepEqual(top.pixels, old.get(f.other).pixels); assert.equal(top.blendMode, 'normal');
    assert.equal(top.layerMaskFeather, 0); assert.equal(top.layerMaskDensity, 100);
    assert.deepEqual(f.data.get(f.original), old.get(f.original)); assert.deepEqual(f.data.get(f.unrelated), old.get(f.unrelated));
    assert.deepEqual(f.doc.selection.mask, saved); assert.equal(f.doc.channels.length, 1);
    assert.equal(f.app.activeDocument, f.doc); assert.equal(f.app.documents.length, 1); assert.equal(f.autoClose.size, 0);
    assert.equal(f.events.includes('desaturate'), !options.gray);
    assert.ok(f.events.indexOf('flatten') < f.events.indexOf('thresholdClassEvent'));
    assert.deepEqual(f.descriptors.at(-1)._target.map(t => t._id), [undefined, f.other, f.doc.id]);
    assert.equal((await f.run('layers.curves')).status, 'complete');
  });
}
test('Expanded feather intersects the exact change region and leaves exterior fixture samples bit-identical', async () => {
  const f = frames();
  f.doc.selection.bounds = null; f.doc.selection.mask = null;
  const r = await f.run(action, { maskThreshold: 24, maskExpandPx: 1, maskFeatherPx: 0.5 });
  assert.equal(r.status, 'complete', r.error);
  const { mask, pixels } = f.data.get(f.other), base = f.data.get(f.original).pixels;
  assert.deepEqual(mask, [0, 0, 0, 191, 255, 191, 0, 0, 0]);
  const composite = mask.map((a, i) => (pixels[i] * a + base[i] * (255 - a)) / 255);
  for (const i of [0, 1, 2, 6, 7, 8]) assert.equal(composite[i], base[i]);
  assert.equal(f.doc.selection.bounds, null); assert.equal(f.doc.channels.length, 1);
  assert.deepEqual(f.events.filter(e => ['grow', 'feather', 'intersect'].includes(e)), ['grow', 'feather', 'intersect']);
});
test('Identical frames produce a black mask without loading an empty selection or revealing everything', async () => {
  const f = frames({ identical: true });
  const result = await f.run(action, { maskExpandPx: 1, maskFeatherPx: 3 });
  assert.equal(result.status, 'complete', result.error); assert.equal(result.noChanges, true);
  assert.ok(f.data.get(f.other).mask.every(n => n === 0)); assert.ok(!f.events.includes('loadDiff')); assert.ok(!f.events.includes('grow'));
});
test('Unsafe frame pairs, masks, locks and invalid modes fail before history or temporary documents', async () => {
  for (const setup of [f => f.select([]), f => f.select([f.original]), f => f.select([f.original, f.other, f.unrelated]),
    f => { f.doc.quickMaskMode = true; }, f => { f.doc.mode = 'CMYK'; }, f => { f.doc.bitsPerChannel = 32; },
    ...[{ kind: 'text' }, { isClippingMask: true }, { allLocked: true }, { pixelsLocked: true }, { visible: false },
      { blendMode: 'overlay' }, { fillOpacity: 12 }, { empty: true }, { hasUserMask: true }].map(patch => f => Object.assign(f.data.get(f.other), patch))]) {
    const f = frames(); setup(f);
    const result = await f.run(action);
    assert.equal(result.status, 'error'); assert.equal(f.events.includes('suspend'), false); assert.ok(!f.events.includes('isolate'));
  }
});
for (const fault of [{ badSize: true }, { extra: true }, { noDoc: true }, { noBlend: true }, { noThreshold: true },
  { pixelBase: true, alpha: true }, { loadLost: true }, { collapse: true }, { noMask: true }, { restore: true },
  { stop: 'thresholdClassEvent' }, { stop: 'desaturate', code: -128 }, { cancel: true }, { close: true }]) {
  test('Edit Mask restores layers, channels and selection on ' + JSON.stringify(fault), async () => {
    const f = frames(fault), original = structuredClone(f.data), selection = structuredClone(f.doc.selection.mask);
    const r = await f.run(action, { maskFeatherPx: fault.collapse ? 1 : 0 });
    assert.equal(r.status, fault.cancel || fault.code === -128 ? 'cancelled' : 'error', r.error);
    assert.deepEqual(f.commits, [false]); assert.ok(!r.changeMaskAdded); assert.ok(!r.mutationCommitted);
    assert.equal(f.app.documents.length, 1); assert.deepEqual(f.data, original); assert.equal(f.doc.channels.length, 1);
    assert.deepEqual(f.doc.selection.mask, selection);
  });
}
test('Edit Mask keeps the primary descriptor failure when scratch close also fails', async () => {
  const f = frames({ stop: 'thresholdClassEvent', close: true });
  const r = await f.run(action);
  assert.equal(r.code, -34); assert.equal(r.failure.step, 'threshold-difference');
  assert.match(r.error, /Comparison failed/); assert.match(r.cleanupErrors[0].message, /Close failed/);
});

test('Offline host probe distinguishes a correct composite from both unchanged and fully revealed frames', () => {
  const { compare, framePNG } = require('../scripts/mask-probe.cjs');
  const perfect = { exteriorPixels: 11264, exteriorMismatches: 0, editPixels: 1024, editMismatches: 0 };
  assert.deepEqual(compare(framePNG('expected')), perfect);
  assert.deepEqual(compare(framePNG('original')), { ...perfect, editMismatches: 1024 });
  assert.deepEqual(compare(framePNG('edit')), { ...perfect, exteriorMismatches: 11264 });
  const bad = framePNG('expected'); bad[50] ^= 1;
  assert.throws(() => compare(bad), /checksum/);
});
