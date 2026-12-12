'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHost } = require('../plugin/core/host.js');
const { createBatchMaskService } = require('../plugin/tools/batch/service.js');
const { refine } = require('../plugin/tools/batch/mask.js');
const { scan, destination } = require('../plugin/tools/batch/pairs.js');

function folder(name, path = 'D:/Frames') {
  const entries = [];
  return { name, nativePath: path, entries, isFolder: true, async getEntries() { return entries.slice(); },
    async createFolder(key) { const result = folder(key, path + '/' + key); entries.push(result); return result; },
    add(key, data) {
      const file = { isFile: true, name: key, nativePath: path + '/' + key, ...data,
        async delete() { entries.splice(entries.indexOf(file), 1); },
        async moveTo(target, options) {
          assert.equal(target.entries, entries);
          assert.equal(options.overwrite, false);
          assert.ok(!entries.some(item => item.name === options.newName));
          file.name = options.newName; file.nativePath = path + '/' + file.name;
        } };
      entries.push(file); return file;
    },
    async createFile(key, options) {
      assert.equal(options.overwrite, false); assert.ok(!entries.some(f => f.name === key));
      return this.add(key);
    }
  };
}

function fixture({ width = 4, height = 1, depth = 8, channels = 3, corrupt, cancel, alpha = false } = {}) {
  const root = folder('Frames'), max = depth === 16 ? 32768 : 255;
  const T = depth === 16 ? Uint16Array : Uint8Array;
  const src = new T(width * height * channels).fill(10), edit = src.slice();
  edit[channels - 1] += Math.ceil(12 * max / 255) - 1;
  edit[channels] += Math.ceil(12 * max / 255);
  edit[edit.length - 1] = max;
  const file = root.add('shot_before.png', { samples: src });
  const result = root.add('shot_after.png', { samples: edit });
  const C = { DocumentMode: { RGB: 'RGB', GRAYSCALE: 'Grayscale' }, BitsPerChannelType: { EIGHT: 8, SIXTEEN: 16 },
    LayerKind: { NORMAL: 'pixel', GROUP: 'group' }, BlendMode: { NORMAL: 'normal' }, SaveOptions: { DONOTSAVECHANGES: 'discard' } };
  let id = 1, owner, ctx, allocated = 0, picks = 0;
  const modal = [], events = [], original = { id, path: 'D:/other.psd' };
  const app = { documents: [original], activeDocument: original, async open(entry) {
    return addDoc(entry.nativePath, entry.samples, entry.layers, entry.profile);
  } };
  const byID = key => app.documents.find(d => d.id === key);
  function addDoc(path, data, layers, profile = 'sRGB') {
    const doc = { path, id: ++id, width, height, bitsPerChannel: depth, colorProfileName: profile,
      mode: channels === 3 ? 'RGB' : 'Grayscale', selection: {}, componentChannels: [1],
      layers: layers ? structuredClone(layers) : [{ id: ++id, kind: 'pixel', opacity: 100, fillOpacity: 100, visible: true, blendMode: 'normal', data }],
      get activeLayers() { return [this.layers[0]]; },
      async duplicate(name, merged) { assert.equal(merged, true); return addDoc('', data.slice()); },
      async duplicateLayers(list, destination) { destination.layers.unshift({ ...list[0], id: ++id }); },
      async close(mode) {
        assert.equal(mode, 'discard'); assert.ok(owner.has(doc.id)); app.documents.splice(app.documents.indexOf(doc), 1);
        app.activeDocument = app.documents.at(-1);
      },
      saveAs: { async psd(entry, options, asCopy) {
        assert.ok(options.layers && options.embedColorProfile && asCopy); events.push('stage');
        entry.layers = structuredClone(doc.layers);
        if (corrupt === 'layer') entry.layers[1].data[channels]++;
        if (corrupt === 'mask') entry.layers[0].mask[0] = 4;
        if (corrupt === 'edit') entry.layers[0].data[channels]++;
        if (corrupt === 'disabled') entry.layers[0].userMaskEnabled = false;
        if (corrupt === 'save') throw new Error('disk full');
        if (cancel === 'save') ctx.isCancelled = true;
      } }
    };
    app.documents.push(doc); app.activeDocument = doc; return doc;
  }
  const host = createHost({ app, constants: C, core: { async executeAsModal(work, options) {
    modal.push(options.commandName); owner = new Set();
    ctx = { hostControl: { registerAutoCloseDocument: key => owner.add(key), unregisterAutoCloseDocument: key => owner.delete(key) } };
    try { return await work(ctx); }
    finally {
      if (ctx.isCancelled) { for (const key of owner) if (byID(key)) await byID(key).close('discard'); }
      else assert.equal(owner.size, 0);
    }
  } }, action: { async batchPlay([c]) {
    const top = app.activeDocument.layers?.[0];
    events.push(c._obj);
    if (c._obj === 'select') app.activeDocument = byID(c._target[0]._id);
    else if (c._obj === 'make') {
      assert.equal(c.using._value, 'hideAll'); top.hasUserMask = true; top.userMaskEnabled = true;
    } else if (c._obj === 'get') {
      assert.equal(c._target[0]._id, top.id);
      return [{ hasUserMask: top.hasUserMask, userMaskEnabled: top.userMaskEnabled }];
    } else assert.fail(c._obj);
    return [{}];
  } } });
  function image(samples, rows, components, componentSize) {
    allocated++; let closed = false;
    return { width, height: rows, components, componentSize, async getData(options) {
      assert.equal(closed, false); assert.deepEqual(options, { chunky: true, fullRange: false }); return samples;
    }, dispose() { assert.equal(closed, false); closed = true; allocated--; } };
  }
  const imaging = {
    async getPixels({ documentID, layerID, sourceBounds: b, componentSize, applyAlpha }) {
      assert.equal(componentSize, depth); assert.equal(applyAlpha, false);
      const doc = byID(documentID), [top, base] = doc.layers;
      const n = (b.bottom - b.top) * width, stride = channels + Number(alpha);
      const samples = new T(n * stride);
      for (let i = 0, j = b.top * width; i < n; i++, j++) {
        const layer = base && (layerID === base.id || !top.mask[j]) ? base : top;
        for (let c = 0; c < channels; c++) samples[i * stride + c] = layer.data[j * channels + c];
        if (alpha) samples[i * stride + channels] = corrupt === 'alpha' ? max - 1 : max;
      }
      if (base && layerID == null && corrupt === 'composite') samples[0]++;
      if (cancel === 'compare') ctx.isCancelled = true;
      return { imageData: image(samples, b.bottom - b.top, stride, depth), sourceBounds: b, level: corrupt === 'resolution' ? 1 : 0 };
    },
    async createImageDataFromBuffer(values, options) {
      assert.equal(options.colorSpace, 'Grayscale');
      return image(structuredClone(values, { transfer: [values.buffer] }), height, 1, 8);
    },
    async putLayerMask(options) {
      const top = byID(options.documentID).layers[0];
      assert.ok(options.replace && top.hasUserMask); assert.equal(options.layerID, top.id);
      top.mask = await options.imageData.getData({ chunky: true, fullRange: false });
    },
    async getLayerMask({ documentID, sourceBounds: b }) {
      const values = byID(documentID).layers[0].mask.slice(b.top * width, b.bottom * width);
      return { imageData: image(T.from(values, v => Math.round(v * max / 255)), b.bottom - b.top, 1, depth) };
    }
  };
  const fs = { async getFolder() { picks++; return cancel === 'picker' ? null : root; } };
  const service = createBatchMaskService(host, fs, imaging);
  const warnings = [], job = { record: {}, options: {}, progress() {}, warn(text) { warnings.push(text); } };
  return { root, service, job, file, result, app, modal, warnings, events, run: () => service.run(job), picks: () => picks,
    outputs: () => root.entries.find(e => e.isFolder)?.entries || [],
    clean() { assert.equal(allocated, 0); assert.deepEqual(app.documents, [original]); assert.equal(app.activeDocument, original); }
  };
}

test('Pairs folders, NFC and prefix/suffix names deterministically, skips ambiguous or incomplete inputs', async () => {
  const root = folder('Shots'), left = await root.createFolder('Before'), right = await root.createFolder('after');
  left.add('A\u0301.tif'); right.add('Á.PSD');
  for (const name of ['x.before.png', 'x.After.jpg', 'before-X.tiff', 'only-before.bmp', 'before a.tif', 'a-after.png', 'misc.gif']) root.add(name);
  const { pairs, skipped } = await scan(root);
  assert.deepEqual(pairs.map(p => p.name.normalize('NFC')), ['a', 'Á']);
  assert.deepEqual(skipped.map(p => p.reason), ['Ambiguous pair', 'Missing partner']);
  root.add('CHANGE MASKS'); await assert.rejects(destination(root), /unavailable/);
});
for (const depth of [8, 16]) for (const channels of [1, 3]) {
  test('Full paired PSD round trip, exact threshold and alpha at ' + depth + ' bpc / ' + channels + ' channels', async () => {
    const f = fixture({ depth, channels, alpha: true }), before = f.file.samples.slice(), after = f.result.samples.slice();
    await f.run(); f.clean();
    const [out] = f.outputs();
    assert.equal(out.name, 'shot - Mask.psd');
    assert.deepEqual([...out.layers[0].mask], [0, 255, 0, 255]);
    assert.deepEqual(out.layers[1].data, before); assert.deepEqual(out.layers[0].data, after);
    assert.deepEqual(f.file.samples, before); assert.deepEqual(f.result.samples, after);
    assert.equal(f.job.record.folderBatch.frames[0].protectedPixels, 2);
    assert.equal(f.job.record.folderBatch.saved, 1); assert.ok(f.events.indexOf('make') < f.events.indexOf('stage'));
    assert.equal(f.service.folderName(), 'Frames');
    await f.run(); f.clean(); assert.equal(f.picks(), 1);
    assert.equal(new Set(f.outputs().map(x => x.name)).size, 2);
    f.service.forget(); await f.run(); f.clean(); assert.equal(f.picks(), 2);
  });
}
test('Tiled verification includes the last partial strip and exact 16-bit image samples', async () => {
  const f = fixture({ depth: 16, width: 1024, height: 257 });
  await f.run(); f.clean(); assert.equal(f.job.record.folderBatch.frames[0].protectedPixels, 1024 * 257 - 2);
  assert.equal(f.outputs()[0].layers[0].mask.at(-1), 255);
});
test('An identical frame produces a black mask. Expansion and feather stay inside the chosen radius', async () => {
  const f = fixture(); f.result.samples = f.file.samples.slice(); await f.run(); f.clean();
  assert.equal(f.job.record.folderBatch.frames[0].protectedPixels, 4);
  const options = { maskExpandPx: 1, maskFeatherPx: 1 };
  const m = new Uint8Array(25); m[12] = 255;
  assert.deepEqual([...refine(m, 5, 5, options, () => {})], [0,0,0,0,0,0,128,128,128,0,0,128,255,128,0,0,128,128,128,0,0,0,0,0,0]);
});
for (const [corrupt, message] of Object.entries({ layer: /background/, composite: /background/, edit: /edit verification/, mask: /saved mask/,
  disabled: /enabled edit mask/, alpha: /opaque/, resolution: /full-resolution/, save: /disk full/ })) {
  test('Rejects corrupt ' + corrupt + ' before publication and cleans up owned files', async () => {
    const f = fixture({ corrupt, alpha: true }); await assert.rejects(f.run(), message); f.clean();
    assert.equal(f.outputs().length, 0); assert.equal(f.job.record.folderBatch.failed, 1);
  });
}
test('Pairs run serially, record the first failure and keep successful verified outputs', async () => {
  const f = fixture(); f.result.profile = 'Other'; f.root.add('z_before.psd', { samples: f.file.samples });
  f.root.add('z_after.png', { samples: f.result.samples }); f.root.add('x_before.png');
  await assert.rejects(f.run(), /profile/); f.clean();
  assert.equal(f.outputs()[0].name, 'z - Mask.psd'); assert.equal(f.modal.length, 2);
  const { saved, failed, skipped } = f.job.record.folderBatch; assert.deepEqual([saved, failed, skipped], [1, 1, 1]);
});
test('Never adopts or closes an existing input document', async () => {
  const f = fixture(); const original = f.app.activeDocument; original.path = f.result.nativePath;
  await assert.rejects(f.run(), /already open/); f.clean(); assert.equal(f.outputs().length, 0);
});
for (const cancel of ['picker', 'compare', 'save']) test('Cancel at ' + cancel + ' never publishes or advances', async () => {
  const f = fixture({ cancel }); f.root.add('z_before.psd', { samples: f.file.samples }); f.root.add('z_after.png', { samples: f.result.samples });
  await assert.rejects(f.run(), e => e.cancelled === true); f.clean(); assert.ok(f.modal.length < 2);
  assert.ok(f.outputs().every(file => file.name.startsWith('PT-pending-')));
  if (cancel === 'save') assert.equal(f.warnings.length, 1);
});
