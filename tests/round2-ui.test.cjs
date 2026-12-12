'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { makeDocument } = require('./ui-fixture.cjs');
const { createPanel } = require('../plugin/ui/panel.js');
const { createPreferences, FACTORY_ACTIONS, FACTORY_APPEARANCE } = require('../plugin/core/preferences.js');
const { parseSettingsImport, settingsSnapshot, summarizeSettingsImport } = require('../plugin/core/appearance-snapshot.js');
const { createLaunchHistory, entryFor, replayOptions, optionHint } = require('../plugin/core/quick-launch.js');
const { checkMonochrome } = require('../scripts/check.cjs');
const { REVIEW_PRESETS } = require('../plugin/core/review-options.js');
const registry = require('../plugin/tools/index.js'), product = require('../plugin/product.json');
const { layerFixture } = require('./layer-fixture.cjs');
const key = 'photoshoptool.quickLaunch.v1';
const makeStore = () => {
  const values = new Map();
  return { values, getItem: k => values.get(k), setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) };
};
const tool = id => registry.get(id);
const entry = (id, patch) => entryFor(tool(id), { ...FACTORY_ACTIONS, ...patch });
const launchFor = storage => createLaunchHistory(registry.list(), storage);
function panel(t, overrides = {}) {
  const runs = [], changes = [], storage = makeStore(), launch = launchFor(storage);
  const view = createPanel(makeDocument(), registry.list(), { ...FACTORY_ACTIONS }, { ...FACTORY_APPEARANCE }, {}, {
    launch, run: (...args) => runs.push(args), draft() {}, changed: scope => { changes.push(scope); return true; },
    appearance: () => true, order: () => true, visibility: () => true, ...overrides
  }, product.displayVersion);
  t.after(() => view.dispose());
  const e = view.elements;
  const query = async text => {
    if (e.commandPalette.hidden) await view.root.fire('keydown', { code: 'KeyK', key: 'л', ctrlKey: true });
    e.paletteInput.value = text; await e.paletteInput.fire('input');
  };
  return { view, e, query, runs, changes, launch, storage };
}
test('Review presets and mask controls retain independent drafts, values and double-click defaults', async t => {
  const { e, view, changes } = panel(t);
  await e.settings.fire('click');
  e.compression.value = '';
  for (const n of REVIEW_PRESETS) {
    await e['proof-' + n].fire('click');
    assert.equal(e.proofEdgePx.value, String(n)); assert.equal(e['slider-proofEdgePx'].value, n);
    assert.equal(e['proof-' + n].getAttribute('aria-pressed'), 'true');
    assert.equal(changes.at(-1), 'proof');
  }
  await e['batch-1600'].fire('click');
  assert.match(e.settingsStatus.textContent, /at least one/);
  for (const n of [1200, 2048, 3840]) await e['batch-' + n].fire('click');
  assert.deepEqual(view.values().reviewEdges, REVIEW_PRESETS); assert.equal(changes.at(-1), 'batch');
  for (const [field, n] of [['maskThreshold', 130], ['maskExpandPx', 450], ['maskFeatherPx', 22.5]]) {
    e[field].value = String(n); await e[field].fire('input');
    assert.equal(e['slider-' + field].value, n);
    await e[field].fire('keydown', { code: 'NumpadEnter' });
    const length = changes.length;
    await e[field].fire('change'); assert.equal(changes.length, length);
    assert.equal(changes.at(-1), 'mask');
    await e['slider-' + field].fire('dblclick');
    assert.equal(e[field].value, String(FACTORY_ACTIONS[field]));
    assert.equal(e['reset-' + field].getAttribute('data-modified'), 'false');
  }
  assert.equal(e.compression.value, '');
  view.disable(true);
  await e['batch-1200'].fire('click'); await e['proof-1200'].fire('click');
  assert.deepEqual(view.values().reviewEdges, REVIEW_PRESETS);
  assert.equal(e.proofEdgePx.value, '3840'); assert.equal(e['slider-maskThreshold'].disabled, true);
});
test('Settings snapshots validate typed mask, batch and units, summarize changes, and round-trip local defaults', () => {
  const store = makeStore(), p = createPreferences(store);
  const values = { maskThreshold: 40, maskFeatherPx: 3.5, maskExpandPx: 0, reviewEdges: [1200, 2048] };
  const full = settingsSnapshot(product, { appearance: FACTORY_APPEARANCE, actions: values });
  assert.equal(full.units.maskThreshold, 'level'); assert.equal(full.units.maskFeatherPx, 'px');
  const parsed = parseSettingsImport(JSON.stringify(full)); assert.deepEqual(parsed.actions, values);
  assert.equal(summarizeSettingsImport({ actions: values }, { actions: JSON.parse(JSON.stringify(values)) }).count, 0);
  assert.equal(summarizeSettingsImport({ actions: values }, { actions: FACTORY_ACTIONS }).count, 3);
  p.importSettings({ actions: values, defaults: { actions: values } });
  assert.deepEqual({ ...p.mask(), ...p.batch() }, values);
  const next = createPreferences(store);
  assert.deepEqual(next.defaults().actions.reviewEdges, values.reviewEdges);
  assert.equal(next.defaults().actions.maskFeatherPx, 3.5);
  next.importSettings({ actions: { maskExpandPx: 9 } });
  assert.deepEqual(next.mask(), { maskThreshold: 40, maskExpandPx: 9, maskFeatherPx: 3.5 });
  for (const actions of [{ maskThreshold: '1' }, { maskExpandPx: null }, { maskFeatherPx: 0.05 }, { reviewEdges: [1200, 1200] }]) {
    assert.throws(() => parseSettingsImport(JSON.stringify({ actions })));
  }
  assert.throws(() => parseSettingsImport('{"units":{"maskExpandPx":"%"},"actions":{"maskExpandPx":1}}'));
});
test('Rejection of a batch preference rolls back preceding mask writes and keeps controls at the last committed preset', async t => {
  const storage = makeStore(), p = createPreferences(storage);
  p.saveMask({ maskThreshold: 9 });
  const before = new Map(storage.values);
  storage.setItem = (k, v) => { if (k.includes('reviewBatch')) throw new Error('quota'); storage.values.set(k, v); };
  assert.throws(() => p.importSettings({ actions: { maskThreshold: 5, reviewEdges: [2048] } }), /previous settings/);
  assert.deepEqual(storage.values, before);
  const { view, e } = panel(t, { importSettings: () => ({ error: 'quota' }) });
  await e['batch-2048'].fire('click');
  assert.deepEqual(view.values().reviewEdges, [1600]); assert.equal(e.settingsStatus.textContent, 'quota');
});
test('Recent history captures three distinct parameter sets, deduplicates, promotes and revalidates every registry operation', () => {
  const storage = makeStore(), launch = launchFor(storage);
  for (const t of registry.list()) {
    const saved = entry(t.id, { conflictMode: 'number', overwrite: false, srgb: true });
    launch.record(saved); assert.deepEqual(replayOptions(t, saved), saved.options);
    assert.ok(launch.recent().length <= 3);
  }
  for (const n of [1200, 1600, 2048, 3840, 1600, 1600]) launch.record(entry('png.proof', { proofEdgePx: n }));
  assert.deepEqual(launchFor(storage).recent().map(item => item.options.proofEdgePx), [1600, 3840, 2048]);
  const smart = entry('png.selection-smart', { smartAreaBlurPercent: 12.5, srgb: true, conflictMode: 'number', compression: 1 });
  assert.match(optionHint(smart), /12.5% · Numbered · L1 · sRGB/);
  assert.equal(replayOptions(tool(smart.id), smart).maskBlurPercent, 12.5);
});
test('Corrupt stored commands, invalid parameter types, stale IDs and unexpected fields are never replayed', () => {
  const store = makeStore();
  const valid = entry('png.review-all', { reviewEdges: [1200, 3840] });
  const inputs = [null, { id: 'toString' }, { id: 'old.tool', options: {} },
    { id: 'png.proof', options: { proofEdgePx: '1200' } }, { id: 'png.export-copy', options: {} },
    { id: 'layers.change-mask', options: { maskThreshold: 0 } }, { id: 'selection.expand', options: { expandPx: 9, path: 'private' } },
    valid, valid];
  store.setItem(key, JSON.stringify({ schema: 1, recent: inputs, pins: inputs }));
  const launch = launchFor(store);
  assert.deepEqual(launch.recent(), [valid]); assert.deepEqual(launch.pins(), [valid]);
  launch.record(entry('layers.curves', { path: 'private', docID: 45, filename: 'file.psd' }));
  assert.doesNotMatch(store.getItem(key), /private|filename|docID/);
  store.setItem(key, '{'); assert.deepEqual(launchFor(store).recent(), []);
});
test('Pinning captures typed parameters without running or changing defaults. RU shortcuts show favorites and Enter executes once', async t => {
  const { query, e, view, runs, changes, storage } = panel(t);
  await query('превью 2048');
  for (const extra of [{ isComposing: true }, { repeat: true }, { ctrlKey: true }, { keyCode: 229 }]) {
    await e.paletteInput.fire('keydown', { altKey: true, code: 'KeyP', key: 'з', ...extra });
  }
  assert.equal(storage.getItem(key), undefined);
  await e.paletteInput.fire('keydown', { altKey: true, code: 'KeyP', key: 'з' });
  assert.equal(e.palettePin.getAttribute('aria-pressed'), 'true'); assert.equal(runs.length, 0);
  assert.equal(view.values().proofEdgePx, '1600'); assert.deepEqual(changes, []);
  await query('proof 1200'); await e.palettePin.fire('click');
  await e.paletteInput.fire('keydown', { altKey: true, code: 'KeyF', key: 'а' });
  assert.equal(e.paletteList.children.length, 2);
  assert.match(e.paletteList.children[0].children[2].textContent, /Pinned · 1200 px/);
  assert.equal(new Set(e.paletteList.children.map(n => n.id)).size, 2);
  await e.paletteInput.fire('keydown', { code: 'ArrowDown' });
  await e.paletteInput.fire('keydown', { code: 'Enter', repeat: true }); assert.equal(runs.length, 0);
  await e.paletteInput.fire('keydown', { code: 'Enter' });
  assert.deepEqual(runs, [['png.proof', entry('png.proof', { proofEdgePx: 2048 })]]);
  assert.equal(view.values().proofEdgePx, '1600');
  await query('');
  assert.match(e.paletteList.children[0].children[2].textContent, /^Last · Pinned · 2048/);
  await e.palettePin.fire('click');
  assert.equal(launchFor(storage).pins().length, 1);
  assert.equal(e.palettePin.getAttribute('aria-pressed'), 'false');
  await e.paletteInput.fire('keydown', { code: 'Escape' });
  await view.root.fire('keydown', { code: 'NumpadEnter', altKey: true });
  assert.deepEqual(runs[1], runs[0]);
});
test('Pin errors keep the palette open, leave favorites unchanged and recover cleanly', async t => {
  const storage = makeStore();
  storage.setItem = () => { throw new Error('quota'); };
  const launch = launchFor(storage);
  const { query, e, runs } = panel(t, { launch });
  await query('изменения 32');
  await e.palettePin.fire('click');
  assert.equal(e.commandPalette.hidden, false); assert.deepEqual(launch.pins(), []); assert.match(e.paletteError.textContent, /quota/);
  assert.equal(runs.length, 0);
  await query('изменения 999'); await e.paletteInput.fire('keydown', { code: 'Enter' });
  assert.ok(!e.paletteError.hidden); assert.equal(runs.length, 0);
  await query('маска 15'); await e.paletteInput.fire('keydown', { code: 'Enter' });
  assert.equal(runs[0][0], 'layers.change-mask'); assert.equal(e.maskThreshold.value, '15');
});
test('RU and EN batch queries select a single preset and replay does not apply the current batch or mask draft', async t => {
  const { e, query, runs, launch } = panel(t);
  for (const [text, id] of [['все документы 1200', 'png.review-all'], ['batch 2048', 'png.review-batch'], ['diff 36', 'layers.change-mask']]) {
    await query(text); await e.paletteInput.fire('keydown', { code: 'Enter' });
    assert.equal(runs.at(-1)[0], id, text);
  }
  assert.deepEqual(launch.recent().map(e => e.id), ['layers.change-mask', 'png.review-batch', 'png.review-all']);
  e.maskThreshold.value = ''; e.maskFeatherPx.value = '999';
  await query(''); await e.paletteInput.fire('keydown', { code: 'NumpadEnter' });
  assert.deepEqual(runs.at(-1)[1].options, { maskThreshold: 36, maskExpandPx: 0, maskFeatherPx: 0 });
  assert.equal(e.maskThreshold.value, '');
});
test('New controls, reused variant rows and keyboard focus cycle clean up on hide and disposal', async t => {
  const { query, e, view } = panel(t);
  for (const edge of [1200, 1600, 2048]) { await query('proof ' + edge); await e.palettePin.fire('click'); }
  await e.paletteFavorites.fire('click');
  const nodes = [e.palettePin, e.paletteFavorites, e.maskThreshold, e['slider-maskFeatherPx'], e['batch-2048'], ...e.paletteList.children];
  await e.paletteInput.fire('keydown', { code: 'Tab' });
  assert.equal(e.paletteFavorites.focused, true);
  await e.paletteFavorites.fire('keydown', { code: 'Tab' });
  assert.equal(e.palettePin.focused, true);
  view.dismissHints();
  assert.ok(e.commandPalette.hidden);
  view.dispose();
  for (const node of nodes) for (const list of Object.values(node.listeners)) assert.equal(list.length, 0, node.id);
});
function runtime(storage) {
  const fixture = layerFixture(), doc = makeDocument(), root = doc.createElement('root');
  let setup;
  fixture.app.preferences = { general: { exportClipboard: true } };
  const uxp = { host: { version: '27' }, storage: { localFileSystem: {} }, entrypoints: { setup: s => { setup = s; } } };
  const filename = path.resolve(__dirname, '../plugin/main.js');
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), { document: doc, localStorage: storage,
    require: id => id === 'photoshop' ? fixture.ps : id === 'uxp' ? uxp : require(path.resolve(path.dirname(filename), id)) });
  const find = (id, node = root) => {
    if (node.id === id) return node;
    for (const child of node.children) { const result = find(id, child); if (result) return result; }
  };
  return { fixture, root, setup, find, panel: setup.panels.relayPanel };
}
test('Real main entrypoint captures menu parameters even before mount and repeats after reload without mutating the new draft', async () => {
  const store = makeStore(), prefs = createPreferences(store);
  prefs.saveSelection({ schema: 1, expandPx: 16 });
  const before = runtime(store);
  await before.setup.commands.expandSelection();
  assert.equal(before.fixture.doc.selection.bounds.left, -14);
  prefs.saveSelection({ schema: 1, expandPx: 32 });
  const after = runtime(store);
  after.panel.create(after.root);
  await after.find('quickLaunch').fire('click'); await after.find('paletteInput').fire('keydown', { code: 'Enter' });
  assert.equal(after.fixture.doc.selection.bounds.left, -14);
  assert.equal(after.find('expandPx').value, '32'); assert.equal(prefs.selection().expandPx, 32);
  await after.find('selection.expand').fire('click'); assert.equal(after.fixture.doc.selection.bounds.left, -46);
  assert.deepEqual(launchFor(store).recent().map(e => e.options.expandPx), [32, 16]);
  after.panel.destroy();
});
test('Main persists only the mask group and review sizes across a panel reload, even with an invalid PNG draft', async () => {
  const store = makeStore(), a = runtime(store); a.panel.create(a.root);
  a.find('compression').value = '';
  a.find('maskThreshold').value = '41'; await a.find('maskThreshold').fire('change');
  await a.find('batch-3840').fire('click');
  assert.equal(store.getItem('pngrelay.settings.v1'), undefined);
  a.panel.destroy();
  const b = runtime(store); b.panel.create(b.root);
  assert.equal(b.find('maskThreshold').value, '41');
  assert.equal(b.find('batch-3840').getAttribute('aria-pressed'), 'true');
  b.panel.destroy();
});
test('Monochrome checker rejects CSS and runtime JS bypasses and allows ordinary neutral controls', () => {
  const bad = ['#fa0', '#AAA', '#fff0', '#FF0077', '#202021dd', 'rgb(5, 6, 9)', 'rgba(0 0 0 / 0.2)', 'hsl(240,60%,40%)',
    'HSLA ( 230, 0%, 40%, .2 )', 'border-left: 1px solid', 'borderInlineStartColor = x', 'borderLeftWidth: 3',
    'box-shadow: inset 3px 0 var(--fg)', 'box-shadow: 3px 0 ${fg} inset', 'node.style.boxShadow = "2px 0 0 #eeeeee inset"', '.row::before { width:3px }',
    '.a:before{content:"";left:0}', 'background:tomato', 'color:rgb/**/(1 2 3)'];
  for (const source of bad) assert.throws(() => checkMonochrome(source, 'fixture.js'), /fixture.js:/, source);
  for (const source of ['color:#aAaAaA', 'background-color:#787878ff', 'border:1px solid var(--fg)', 'node.style.color = "#101010"',
    'border-radius:8px', 'padding-left:4px', 'border-bottom:1px solid var(--border)', 'box-shadow: 0 1px 2px #444444']) {
    assert.doesNotThrow(() => checkMonochrome(source));
  }
});
test('Crossing rows on the way to Pin preserves keyboard choice and Alt-click pins the exact hovered variant', async t => {
  const { query, launch, runs, e } = panel(t);
  for (const n of [1200, 2048]) launch.record(entry('png.proof', { proofEdgePx: n }));
  await query('');
  const [first, second] = e.paletteList.children;
  await second.fire('mouseenter'); await second.fire('mousemove');
  assert.equal(e.paletteInput.getAttribute('aria-activedescendant'), first.id);
  await e.palettePin.fire('click');
  assert.deepEqual(launch.pins().map(x => x.options.proofEdgePx), [2048]);
  await second.fire('click', { altKey: true });
  assert.deepEqual(launch.pins().map(x => x.options.proofEdgePx), [1200, 2048]);
  assert.equal(e.paletteInput.getAttribute('aria-activedescendant'), second.id);
  assert.equal(runs.length, 0);
});
test('Narrow and short layouts retain one active command, code-first keys and a reachable favorites filter', async t => {
  const { view, query, launch, runs, e } = panel(t);
  const host = view.root.ownerDocument.createElement('host'); host.appendChild(view.root);
  launch.toggle(entry('png.review-batch', { reviewEdges: [1200, 3840] }));
  for (const [width, height] of [[176, 96], [240, 280], [272, 380], [360, 480]]) {
    host.clientHeight = height; host.clientWidth = width; view.mount(host);
    await query('');
    await e.paletteInput.fire('keydown', { code: 'KeyZ', key: 'Enter' });
    await e.paletteInput.fire('keydown', { code: 'End', key: 'э' });
    assert.equal(e.paletteList.children.at(-1).getAttribute('aria-selected'), 'true');
    await e.paletteFavorites.fire('keydown', { code: 'Space', key: 'ч', isComposing: true });
    await e.paletteFavorites.fire('keyup', { code: 'Space' });
    assert.equal(e.paletteFavorites.getAttribute('aria-pressed'), 'false');
    await e.paletteFavorites.fire('keydown', { code: 'Space', key: 'ч' });
    await e.paletteFavorites.fire('keyup', { code: 'Space', key: 'ч' });
    const [active] = e.paletteList.children;
    assert.equal(e.paletteList.children.length, 1);
    assert.equal(active.getAttribute('aria-selected'), 'true');
    assert.equal(active.id, e.paletteInput.getAttribute('aria-activedescendant'));
    assert.equal(e.paletteFavorites.getAttribute('aria-pressed'), 'true');
    await e.paletteInput.fire('keydown', { code: 'Escape' });
    assert.equal(e.paletteInput.getAttribute('aria-activedescendant'), null);
  }
  assert.equal(runs.length, 0);
});
test('History retries failed writes on repeat and keeps saved edge arrays independent of callers', () => {
  const store = makeStore(), save = store.setItem, errors = [];
  const launch = createLaunchHistory(registry.list(), store, e => errors.push(e.message));
  const command = entry('png.review-batch', { reviewEdges: [1200, 3840] });
  store.setItem = () => { throw new Error('quota'); };
  launch.record(command);
  assert.deepEqual(errors, ['quota']); assert.equal(store.getItem(key), undefined);
  assert.throws(() => { launch.recent()[0].options.reviewEdges[0] = 1600; }, TypeError);
  const list = launch.recent(); list.length = 0;
  assert.equal(launch.recent().length, 1);
  store.setItem = save; launch.record(command);
  assert.deepEqual(launchFor(store).recent(), [command]);
});
test('A subminimum mask feather stays invalid through Enter and change without committing or moving the slider', async t => {
  const { e, changes } = panel(t);
  const input = e.maskFeatherPx;
  input.value = '0.05'; await input.fire('input');
  await input.fire('keydown', { code: 'Enter' }); await input.fire('change');
  assert.equal(input.getAttribute('aria-invalid'), 'true');
  assert.equal(e['slider-maskFeatherPx'].value, 0);
  assert.match(e.settingsStatus.textContent, /0\.1/); assert.deepEqual(changes, []);
  input.value = '0.1'; await input.fire('input'); await input.fire('change');
  assert.equal(input.getAttribute('aria-invalid'), null); assert.deepEqual(changes, ['mask']);
});
test('Parallel fades share one timer, never overshoot the original opacity and honor Reduce motion immediately', () => {
  const { createMotion } = require('../plugin/ui/motion.js');
  const queue = new Map(); let seq = 0;
  const motion = createMotion({ set(fn) { queue.set(++seq, fn); return seq; }, clear(id) { queue.delete(id); } });
  const a = { style: { opacity: '0.48' } }, b = { style: { opacity: '' } };
  motion.fade(a); motion.fade(b);
  let prev = Number(a.style.opacity);
  while (queue.size) {
    assert.equal(queue.size, 1); assert.ok(seq < 10);
    const [[id, fn]] = queue; queue.delete(id); fn();
    assert.ok(Number(a.style.opacity) > prev && Number(a.style.opacity) <= 0.48);
    prev = Number(a.style.opacity);
  }
  assert.equal(b.style.opacity, ''); assert.equal(a.style.opacity, '0.48');
  motion.fade(a); motion.enable(false); motion.fade(b);
  assert.equal(queue.size, 0); assert.equal(a.style.opacity, '0.48'); assert.equal(b.style.opacity, '');
  motion.destroy();
});
