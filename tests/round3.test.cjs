'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { layerFixture } = require('./layer-fixture.cjs');
const { makeDocument } = require('./ui-fixture.cjs');
const { createPanel } = require('../plugin/ui/panel.js');
const { FACTORY_ACTIONS, FACTORY_APPEARANCE } = require('../plugin/core/preferences.js');
const { settingsSnapshot } = require('../plugin/core/appearance-snapshot.js');
const registry = require('../plugin/tools/index.js'), product = require('../plugin/product.json');

for (const mode of ['retouch','grain','frequency']) test(mode + ' preserves originals and pixel selection in a single history step', async () => {
  const f = layerFixture(), prev = structuredClone(f.data), sel = f.doc.selection.mask;
  const r = await f.run('quick.' + mode);
  assert.equal(r.status, 'complete', r.error); assert.deepEqual(f.commits, [true]);
  for (const [id, value] of prev) assert.deepEqual(f.data.get(id), value);
  assert.deepEqual(f.doc.selection.mask, sel); assert.equal(f.doc.channels.length, 1);
  const [top, low] = f.doc.layers;
  assert.equal(f.doc.layers.length, prev.size + (mode === 'frequency' ? 2 : 1));
  assert.equal(f.active[0], mode === 'frequency' ? low.id : top.id);
  if (mode === 'retouch') { assert.equal(top.empty, true); assert.match(top.name, /Retouch/); }
  if (mode === 'grain') {
    assert.equal(top.filled, 'gray'); assert.deepEqual(top.applyAddNoiseArgs, [4, 'gaussian', true]);
    assert.equal(top.blendMode, 'overlay'); assert.equal(top.opacity, 35);
  }
  if (mode === 'frequency') {
    assert.equal(top.blendMode, 'linearLight'); assert.equal(top.calculation.calculation._value, 'subtract');
    assert.equal(top.calculation.invert, false); assert.equal(top.calculation.offset, 128); assert.equal(top.calculation.scale, 2);
    assert.deepEqual(low.applyGaussianBlurArgs, [6]); assert.equal(top.calculation.to._ref[1]._id, low.id);
  }
});
test('16-bit split uses inverted Add and clamps radius, non-RGB is rejected before mutation', async () => {
  const f = layerFixture(); Object.assign(f.doc, { bitsPerChannel: 16, width: 9000, height: 9000 });
  const r = await f.run('quick.frequency'); assert.equal(r.status, 'complete', r.error);
  const [top, low] = f.doc.layers;
  assert.equal(top.calculation.calculation._value, 'add'); assert.equal(top.calculation.scale, 2);
  assert.equal(top.calculation.invert, true); assert.equal(top.calculation.offset, 0); assert.deepEqual(low.applyGaussianBlurArgs, [20]);
  const g = layerFixture(); g.doc.mode = 'GRAY';
  assert.equal((await g.run('quick.frequency')).status, 'error'); assert.deepEqual(g.commits, []);
});
for (const [mode, fail] of [['grain', { filter: 'applyAddNoise' }], ['frequency', { filter: 'applyGaussianBlur' }],
  ['frequency', { action: 'applyImageEvent' }], ['retouch', { restore: true }]]) {
  test('Host failure unwinds quick action ' + JSON.stringify(fail), async () => {
    const f = layerFixture(fail), before = structuredClone(f.data);
    assert.equal((await f.run('quick.' + mode)).status, 'error'); assert.deepEqual(f.commits, [false]); assert.deepEqual(f.data, before);
  });
}
function panel(t, overrides = {}) {
  const saved = [], runs = [];
  const view = createPanel(makeDocument(), registry.list(), { ...FACTORY_ACTIONS, maskThreshold: 92, maskExpandPx: 20, compression: 0 },
    { ...FACTORY_APPEARANCE, labels: false }, {}, { draft() {}, changed: () => true, appearance: () => true, order: () => true,
      run: (...args) => runs.push(args), visibility: () => true, importSettings(bundle) { saved.push(bundle); return { ok: true }; }, ...overrides }, product.displayVersion);
  t.after(() => view.dispose()); return { view, e: view.elements, saved, runs };
}
test('Quick actions and mask indicators point at registered commands', async t => {
  const { e, runs } = panel(t);
  for (const id of ['quick.retouch','quick.grain','quick.frequency','batch.change-mask']) {
    await e[id].fire('click'); assert.equal(runs.at(-1)[0], id);
  }
  for (const id of ['batch.change-mask', 'layers.change-mask', 'layers.black-mask']) assert.equal(e[id].getAttribute('data-mask'), 'true');
});
test('Section resets are independent of unrelated drafts and preserve zero or false values', async t => {
  const { e, saved } = panel(t);
  await e.settings.fire('click'); e.compression.value = '';
  await e['section-mask'].fire('click');
  assert.deepEqual(saved.at(-1).actions, { maskThreshold: 12, maskExpandPx: 0, maskFeatherPx: 0 });
  assert.equal(e.compression.value, ''); assert.equal(e.maskThreshold.value, '12');
  await e['section-review'].fire('click'); assert.deepEqual(saved.at(-1).actions, { reviewEdges: [1600] });
  await e['section-png'].fire('click'); assert.equal(saved.at(-1).actions.overwrite, FACTORY_ACTIONS.overwrite);
  assert.equal(saved.at(-1).actions.maskThreshold, undefined);
});
test('Only successful settings copies enable one-click session import', async t => {
  const { view, e, saved } = panel(t);
  await e.settings.fire('click');
  const snapshot = JSON.stringify(settingsSnapshot(product, view.settingsExport()));
  assert.doesNotMatch(snapshot, /nativePath|token|documentID|clipboard|:\/\/|[a-z]:\\/i);
  view.appearanceCopyResult(snapshot, new Error('clipboard unavailable'), 'test', true); assert.ok(e.restoreSnapshot.hidden);
  view.appearanceCopyResult(snapshot, null, 'localized label', true); assert.ok(!e.restoreSnapshot.hidden);
  await e['section-mask'].fire('click'); await e.restoreSnapshot.fire('click');
  assert.equal(e.maskThreshold.value, '92'); assert.equal(saved.at(-1).actions.compression, 0);
  assert.equal(saved.at(-1).appearance.labels, false);
});
test('Import JSON uses the same validation and atomic transaction as paste', async t => {
  let text = '{invalid';
  const { view, e, saved } = panel(t, { importFile: async () => text });
  await e.settings.fire('click'); await e.importSnapshot.fire('click');
  assert.equal(saved.length, 0); assert.match(e.settingsStatus.textContent, /failed/);
  text = JSON.stringify(settingsSnapshot(product, view.settingsExport()));
  await e['section-mask'].fire('click'); await e.importSnapshot.fire('click');
  assert.equal(e.maskThreshold.value, '92'); assert.equal(saved.length, 2);
});
test('A pending picker cannot overwrite newer drafts or mutate a disposed panel', async t => {
  let resolve;
  const { e, view, saved } = panel(t, { importFile: () => new Promise(ok => { resolve = ok; }) });
  await e.settings.fire('click');
  const text = JSON.stringify(settingsSnapshot(product, view.settingsExport()));
  const pending = e.importSnapshot.fire('click'); e.maskThreshold.value = '66'; resolve(text); await pending;
  assert.equal(saved.length, 0); assert.equal(e.maskThreshold.value, '66'); assert.match(e.settingsStatus.textContent, /changed/);
  const second = e.importSnapshot.fire('click'); view.dismissHints(); resolve(text); await second; assert.equal(saved.length, 0);
});
test('Semantic colors remain distinct and confined to indicators. Runtime CSS stays compatible with UXP', () => {
  const themes = require('../plugin/ui/indicator-colors.json');
  for (const [theme, palette] of Object.entries(themes)) {
    assert.equal(new Set(Object.values(palette)).size, 8);
    for (const color of Object.values(palette)) {
      const [r,g,b] = color.slice(1).match(/../g).map(str => parseInt(str,16)/255);
      assert.ok(r !== g || g !== b);
      const linear = n => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
      const l = 0.2126*linear(r)+0.7152*linear(g)+0.0722*linear(b);
      const chrome = linear((theme === 'dark' ? 49 : 235)/255);
      assert.ok((Math.max(l,chrome)+0.05)/(Math.min(l,chrome)+0.05) >= 4.5, color);
    }
  }
  const semantic = require('../plugin/ui/indicators.js');
  const css = require('../plugin/ui/styles.js') + semantic;
  assert.doesNotMatch(css, /border-left|border-inline|display\s*:\s*(inline-)?grid|\bgrid-template|oklch\s*\(|\bfont\s*:|\btransition(?:-\w+)?\s*:/i);
  for (const [,selector,body] of semantic.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (/background-color\s*:\s*var\(--signal-/.test(body)) assert.match(selector,/\.pt-dot|\.pt-choice\[aria-pressed/);
  }
});
test('Folder Mask shows mask metadata and threshold units (never px) in Quick Launch', async t => {
  const { e } = panel(t);
  await e.quickLaunch.fire('click');
  e.paletteInput.value = 'folder';
  await e.paletteInput.fire('input');
  const row = e.paletteList.children[0];
  assert.equal(row.getAttribute('id'), 'palette-opt-batch.change-mask');
  assert.match(row.children[2].textContent, /T92 · \+20 px · Feather 0 px/);
  e.paletteInput.value = 'папка 18';
  await e.paletteInput.fire('input');
  assert.equal(e.paletteList.children[0].children[2].textContent, 'Threshold 18 · Run');
  assert.doesNotMatch(e.paletteList.children[0].children[2].textContent, /\bpx\b/);
  e.paletteInput.value = 'folder 300';
  await e.paletteInput.fire('input');
  assert.equal(e.paletteList.children[0].getAttribute('data-invalid-param'), 'true');
  assert.match(e.paletteList.children[0].children[2].textContent, /1 to 255/);
});
test('Escape reverts dirty or invalid numeric drafts without closing Settings and rolls back buttonSize preview cleanly', async t => {
  let allowSave = true;
  const { view, e } = panel(t, { changed: () => allowSave, appearance: () => allowSave });
  await e.settings.fire('click');
  assert.equal(view.settingsOpen(), true);
  // Path 1: unsaved valid draft -> invalid action draft reverts on Escape, clears aria-invalid & unsaved, and 2nd clean Escape bubbles
  e.expandPx.value = '24';
  await e.expandPx.fire('input');
  assert.equal(view.settingsExport().state, 'preview');
  e.expandPx.value = '9999';
  await e.expandPx.fire('input');
  assert.equal(e.expandPx.getAttribute('aria-invalid'), 'true');
  assert.throws(() => view.settingsExport(), /Expand Selection/);
  let prevented = false, stopped = false;
  await e.expandPx.fire('keydown', { key: 'Escape', preventDefault() { prevented = true; }, stopPropagation() { stopped = true; } });
  assert.equal(prevented, true); assert.equal(stopped, true);
  assert.equal(e.expandPx.value, '8'); assert.equal(e.expandPx.getAttribute('aria-invalid'), null);
  assert.equal(view.values().expandPx, '8'); assert.equal(view.settingsOpen(), true);
  assert.equal(e.settingsStatus.textContent, 'Edit reverted');
  assert.equal(view.settingsExport().state, 'saved');
  prevented = false; stopped = false;
  await e.expandPx.fire('keydown', { key: 'Escape', preventDefault() { prevented = true; }, stopPropagation() { stopped = true; } });
  assert.equal(prevented, false); assert.equal(stopped, false);
  // Path 2: buttonSize live preview + invalid follow-up rolls back --size CSS and appearanceState
  e.buttonSize.value = '120';
  await e.buttonSize.fire('input');
  assert.match(e.sizing.textContent, /--size:120px/);
  assert.equal(view.appearanceExport().state, 'preview');
  e.buttonSize.value = '20';
  await e.buttonSize.fire('input');
  assert.equal(e.buttonSize.getAttribute('aria-invalid'), 'true');
  prevented = false; stopped = false;
  await e.buttonSize.fire('keydown', { key: 'Escape', preventDefault() { prevented = true; }, stopPropagation() { stopped = true; } });
  assert.equal(prevented, true); assert.equal(stopped, true);
  assert.equal(e.buttonSize.value, '40'); assert.equal(e.buttonSize.getAttribute('aria-invalid'), null);
  assert.match(e.sizing.textContent, /--size:40px/);
  assert.equal(view.appearanceExport().state, 'saved');
  assert.equal(view.settingsOpen(), true);
  // Path 3: failed storage write on Quick step / commit never overwrites committed revert baseline
  allowSave = false;
  const item16 = e.expandPreset.children[0].children.find(item => item.value === '16');
  await item16.fire('click');
  assert.equal(e.expandPx.value, '16');
  prevented = false;
  await e.expandPx.fire('keydown', { key: 'Escape', preventDefault() { prevented = true; }, stopPropagation() {} });
  assert.equal(prevented, true);
  assert.equal(e.expandPx.value, '8');
  assert.equal(view.settingsExport().state, 'preview', 'failed save unsaved flag stays intact');
});
