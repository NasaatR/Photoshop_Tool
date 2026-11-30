'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const registry = require('../plugin/tools/index.js');
const { createPanel } = require('../plugin/ui/panel.js');
const { normalizeAppearance, normalizeExport, FACTORY_APPEARANCE } = require('../plugin/core/preferences.js');
const { cleanText, createDiagnostics } = require('../plugin/core/diagnostics.js');
const css = require('../plugin/ui/styles.js');
const { makeDocument, Element } = require('./ui-fixture.cjs');
const { layerFixture } = require('./layer-fixture.cjs');

function find(root, id) { if (root.id === id) return root; for (const child of root.children) { const hit = find(child, id); if (hit) return hit; } return null; }

function panel(overrides = {}) {
  const runs = [];
  const doc = makeDocument();
  doc.defaultView = new Element('window', doc);
  const view = createPanel(doc, registry.list(), normalizeExport(null), { ...FACTORY_APPEARANCE }, {}, {
    run: id => runs.push(id), external() {}, report() {}, copyReport() {}, draft() {}, changed() { return true; }, appearance() { return true; }, visibility() { return true; }, ...overrides
  }, '2.7');
  return { doc, view, runs };
}

function mainFixture(storedInit = {}, overrides = {}) {
  const doc = makeDocument(), root = doc.createElement('root'), stored = new Map(Object.entries(storedInit));
  const copiedText = [];
  let setup;
  const activeDoc = overrides.activeDocument || null;
  const ps = {
    app: {
      version: '26.9.0',
      documents: activeDoc ? [activeDoc] : [],
      activeDocument: activeDoc,
      preferences: { general: { exportClipboard: true } },
      async showAlert() {}
    },
    constants: { SelectionType: { REPLACE: 'replace' }, LayerKind: { NORMAL: 'pixel', SMARTOBJECT: 'smart', TEXT: 'text', GROUP: 'group' }, ChannelType: { COMPONENT: 'component' } },
    core: { async executeAsModal(work) { return work({ isCancelled: false, hostControl: { async suspendHistory() { return 1; }, async resumeHistory() {} } }); } },
    action: { async batchPlay() { return [{}]; } }
  };
  const uxp = { host: { name: 'Photoshop', version: '26.9.0' }, versions: { uxp: '9.4.0' }, storage: { localFileSystem: { async getFileForSaving() { return null; } }, formats: { binary: 'binary' } }, entrypoints: { setup(s) { setup = s; } } };
  const navigator = { platform: 'Win32', clipboard: { async writeText(text) { copiedText.push(text); }, readText() { throw new Error('Unexpected clipboard read'); } } };
  const entry = path.resolve(__dirname, '../plugin/main.js');
  vm.runInNewContext(fs.readFileSync(entry, 'utf8'), {
    document: doc, navigator,
    localStorage: { getItem: k => stored.get(k) || null, setItem: (k, v) => stored.set(k, v), removeItem: k => stored.delete(k) },
    require: id => id === 'photoshop' ? ps : id === 'uxp' ? uxp : require(path.resolve(path.dirname(entry), id))
  });
  return { doc, root, stored, setup, copiedText, ps };
}

test('layout-independent KeyboardEvent.code shortcuts work on RU/non-Latin layouts, Repeat Last, and Settings', async () => {
  const { view, runs } = panel(), e = view.elements;
  // Repeat Last falls back to opening Quick Command Palette when no lastTool exists yet
  await view.root.fire('keydown', { key: 'Enter', code: 'Enter', ctrlKey: true, shiftKey: true });
  assert.equal(e.commandPalette.hidden, false);
  await e.paletteInput.fire('keydown', { key: 'Escape' });
  assert.equal(e.commandPalette.hidden, true);

  // Russian layout Slash ('.' with code 'Slash') opens palette
  await view.root.fire('keydown', { key: '.', code: 'Slash' });
  assert.equal(e.commandPalette.hidden, false);
  // Run a tool through the palette so lastTool is tracked
  e.paletteInput.value = 'copy'; await e.paletteInput.fire('input');
  await e.paletteInput.fire('keydown', { key: 'Enter' });
  assert.deepEqual(runs, ['png.copy-only']);

  // Russian layout Ctrl+K ('л' with code 'KeyK') opens palette
  await view.root.fire('keydown', { key: 'л', code: 'KeyK', ctrlKey: true });
  assert.equal(e.commandPalette.hidden, false);
  await e.paletteInput.fire('keydown', { key: 'Escape' });

  // Shift+Slash ('?') must NOT hijack
  await view.root.fire('keydown', { key: '?', code: 'Slash', shiftKey: true });
  assert.equal(e.commandPalette.hidden, true);

  // Repeat Last via Ctrl+Shift+Enter and Alt+Enter: focused tool button must not swallow modified Enter, and root executes lastTool
  let swallowed = false;
  await e['png.export-copy'].fire('keydown', { key: 'Enter', code: 'Enter', ctrlKey: true, shiftKey: true, preventDefault() { swallowed = true; } });
  assert.equal(swallowed, false, 'Tool button must not swallow Ctrl+Shift+Enter');
  await view.root.fire('keydown', { key: 'Enter', code: 'Enter', ctrlKey: true, shiftKey: true, target: e['png.export-copy'] });
  assert.deepEqual(runs, ['png.copy-only', 'png.copy-only']);
  await view.root.fire('keydown', { key: 'Enter', code: 'Enter', altKey: true, target: e['png.export-copy'] });
  assert.deepEqual(runs, ['png.copy-only', 'png.copy-only', 'png.copy-only']);

  // Ctrl+Comma (including Russian 'б' with code 'Comma') opens Settings
  await view.root.fire('keydown', { key: 'б', code: 'Comma', ctrlKey: true });
  assert.equal(view.settingsOpen(), true);
  await e.settingsClose.fire('click');
  view.dispose();
});

test('lastTool persists across panel destroy/recreate and command menu invocation', async () => {
  const f = mainFixture();
  f.setup.panels.relayPanel.create(f.root);
  // Trigger Repeat Last after simulating a menu command or panel tool selection
  const viewBtn = find(f.root, 'selection.expand');
  await viewBtn.fire('click'); // no active document -> runner records error, still records lastTool!
  assert.equal(JSON.parse(f.stored.get('photoshoptool.lastTool.v1')), 'selection.expand');

  f.setup.panels.relayPanel.destroy();
  const reloaded = mainFixture(Object.fromEntries(f.stored));
  reloaded.setup.panels.relayPanel.create(reloaded.root);
  await find(reloaded.root, 'quickLaunch').fire('click');
  assert.equal(find(reloaded.root, 'paletteList').children[0].getAttribute('id'), 'palette-opt-selection.expand');
  assert.match(find(reloaded.root, 'paletteList').children[0].children[2].textContent, /^Last · /);
  reloaded.setup.panels.relayPanel.destroy();
});

test('Quick Command Palette inline parameter execution updates scoped setting and blocks out-of-range args', async () => {
  const savedScopes = [];
  const { view, runs } = panel({
    changed(scope) { savedScopes.push(scope); return true; }
  }), e = view.elements;

  // Type "expand 24" -> previews "Set 24 px · Run" and executes with 24 px saved
  await view.root.fire('keydown', { key: '/', code: 'Slash' });
  e.paletteInput.value = 'expand 24'; await e.paletteInput.fire('input');
  assert.equal(e.paletteList.children.length, 1);
  assert.equal(e.paletteList.children[0].getAttribute('id'), 'palette-opt-selection.expand');
  assert.match(e.paletteList.children[0].children[2].textContent, /Set 24 px · Run/);
  await e.paletteInput.fire('keydown', { key: 'Enter' });
  assert.deepEqual(runs, ['selection.expand']);
  assert.deepEqual(savedScopes, ['expand']);
  assert.equal(e.expandPx.value, '24');
  assert.equal(e['slider-expandPx'].value, 24);
  assert.equal(e.expandPreset.value, 'custom');
  assert.equal(e['reset-expandPx'].getAttribute('data-modified'), 'true');

  // Unrelated invalid PNG compression draft must not block "contract 16"
  e.compression.value = '99'; await e.compression.fire('input');
  await view.root.fire('keydown', { key: '/', code: 'Slash' });
  e.paletteInput.value = 'contract 16'; await e.paletteInput.fire('input');
  await e.paletteInput.fire('keydown', { key: 'Enter' });
  assert.deepEqual(runs, ['selection.expand', 'selection.contract']);
  assert.equal(e.contractPx.value, '16');
  assert.equal(e.contractPreset.value, '16');
  assert.equal(e.compression.value, '99', 'unrelated invalid draft stays intact');

  // Smart Area fractional % and PNG compression level 0
  await view.root.fire('keydown', { key: '/', code: 'Slash' });
  e.paletteInput.value = 'smart 12.5'; await e.paletteInput.fire('input');
  assert.match(e.paletteList.children[0].children[2].textContent, /Set 12\.5% · Run/);
  await e.paletteInput.fire('keydown', { key: 'Enter' });
  assert.equal(e.smartAreaBlurPercent.value, '12.5');

  await view.root.fire('keydown', { key: '/', code: 'Slash' });
  e.paletteInput.value = 'export png 0'; await e.paletteInput.fire('input');
  assert.match(e.paletteList.children[0].children[2].textContent, /Set L0 · Run/);
  await e.paletteInput.fire('keydown', { key: 'Enter' });
  assert.equal(e.compression.value, '0');

  // Out-of-range or non-integer argument blocks execution cleanly with aria-invalid + #paletteError
  const runsBeforeBad = runs.length;
  for (const badQuery of ['expand 999', 'expand 1.5', 'png 10', 'smart 101']) {
    await view.root.fire('keydown', { key: '/', code: 'Slash' });
    e.paletteInput.value = badQuery; await e.paletteInput.fire('input');
    assert.equal(e.paletteList.children[0].getAttribute('data-invalid-param'), 'true', badQuery);
    await e.paletteInput.fire('keydown', { key: 'Enter' });
    assert.equal(runs.length, runsBeforeBad, badQuery + ' must not run');
    assert.equal(e.commandPalette.hidden, false);
    assert.equal(e.paletteInput.getAttribute('aria-invalid'), 'true');
    assert.equal(e.paletteError.hidden, false);
    await e.paletteInput.fire('keydown', { key: 'Escape' });
  }
  view.dispose();
});

test('Settings Baseline indicator, per-field data-modified flags and Enter/blur write deduplication work', async () => {
  let expandWrites = 0;
  const { view } = panel({
    changed(scope) { if (scope === 'expand') expandWrites++; return true; }
  }), e = view.elements;
  assert.equal(e.defaultsBaseline.getAttribute('data-custom'), 'false');
  assert.match(e.defaultsBaseline.textContent, /Baseline: Factory defaults · All at baseline/);
  assert.equal(e['reset-expandPx'].getAttribute('data-modified'), 'false');
  assert.equal(e.resetActions.getAttribute('data-modified'), 'false');

  // Typing 32 + Enter + blur (change) commits once, not twice
  e.expandPx.value = '32'; await e.expandPx.fire('input');
  await e.expandPx.fire('keydown', { key: 'Enter' });
  await e.expandPx.fire('change');
  assert.equal(expandWrites, 1, 'Enter followed by blur must not write twice');
  assert.equal(e['reset-expandPx'].getAttribute('data-modified'), 'true');
  assert.equal(e.resetActions.getAttribute('data-modified'), 'true');
  assert.match(e['reset-expandPx'].getAttribute('aria-label'), /modified from 8 px/);
  assert.match(e.defaultsBaseline.textContent, /1 modified/);

  // Promote to local default clears modified flags and switches baseline label
  await e.settings.fire('click');
  await find(e['photoshoptool-settings'], 'saveAsDefault').fire('click'); // without saveDefaults handler -> test via mainFixture
  view.dispose();

  const mf = mainFixture();
  mf.setup.panels.relayPanel.create(mf.root);
  await find(mf.root, 'settings').fire('click');
  find(mf.root, 'expandPx').value = '32'; await find(mf.root, 'expandPx').fire('change');
  await find(mf.root, 'swatch-3').fire('click');
  assert.match(find(mf.root, 'defaultsBaseline').textContent, /2 modified/);
  assert.equal(find(mf.root, 'reset-accentColor').getAttribute('data-modified'), 'true');
  assert.equal(find(mf.root, 'resetAppearance').getAttribute('data-modified'), 'true');

  await find(mf.root, 'saveAsDefault').fire('click');
  assert.equal(find(mf.root, 'defaultsBaseline').getAttribute('data-custom'), 'true');
  assert.match(find(mf.root, 'defaultsBaseline').textContent, /Baseline: Local custom defaults · All at baseline/);
  assert.equal(find(mf.root, 'reset-expandPx').getAttribute('data-modified'), 'false');
  assert.equal(find(mf.root, 'reset-accentColor').getAttribute('data-modified'), 'false');

  await find(mf.root, 'resetFactoryDefaults').fire('click');
  assert.equal(find(mf.root, 'defaultsBaseline').getAttribute('data-custom'), 'false');
  assert.match(find(mf.root, 'defaultsBaseline').textContent, /Baseline: Factory defaults · All at baseline/);
  mf.setup.panels.relayPanel.destroy();

  // Command menu invocation updates persisted lastTool as well
  const cmdFix = mainFixture();
  cmdFix.setup.panels.relayPanel.create(cmdFix.root);
  await cmdFix.setup.commands.copyImageOnly();
  assert.equal(JSON.parse(cmdFix.stored.get('photoshoptool.lastTool.v1')), 'png.copy-only');
  cmdFix.setup.panels.relayPanel.destroy();
});

test('Host and diagnostics hardening: Background layer adjustment guard, Unix path redaction and config report', async () => {
  // Curves and Hue/Sat reject Background layer before suspendHistory
  for (const id of ['layers.curves', 'layers.hue-saturation']) {
    const lf = layerFixture();
    lf.data.get(lf.original).isBackgroundLayer = true;
    const r = await lf.run(id);
    assert.equal(r.status, 'error');
    assert.match(r.error, /Unlock the Background layer/);
    assert.ok(!lf.events.includes('suspend'), id + ' must reject before history');
  }

  // Unix and Windows paths are both completely redacted without leaking filenames
  assert.equal(cleanText('Failed at /Users/Nasaat/Projects/Client_Secret.psd'), 'Failed at [local path]');
  assert.equal(cleanText('Failed at /home/nasaat/work/secret.png'), 'Failed at [local path]');
  assert.equal(cleanText('Failed at C:\\Users\\Nasaat\\Client.psd'), 'Failed at [local path]');
  const diag = createDiagnostics();
  diag.error('test', new Error('/Users/Nasaat/Private/secret.psd missing'));
  assert.doesNotMatch(JSON.stringify(diag.report()), /Private|secret\.psd|Nasaat/);

  // main.js Copy report includes sanitized active configuration & lastTool with zero paths
  const mf = mainFixture({
    'photoshoptool.defaults.v1': JSON.stringify({ schema: 1, appearance: { theme: 'dark', labels: true, size: 'compact', corners: 'soft' }, actions: { expandPx: 16, contractPx: 12, smartAreaBlurPercent: 0, overwrite: false, conflictMode: 'number', srgb: true, compression: 4 } }),
    'photoshoptool.selection.v1': JSON.stringify({ schema: 1, expandPx: 24, contractPx: 12 }),
    'photoshoptool.lastTool.v1': JSON.stringify('selection.expand')
  });
  mf.setup.panels.relayPanel.create(mf.root);
  await find(mf.root, 'copyReport').fire('click');
  assert.equal(mf.copiedText.length, 1);
  assert.match(mf.copiedText[0], /"defaultsCustom": true/);
  assert.match(mf.copiedText[0], /"lastTool": "selection\.expand"/);
  assert.match(mf.copiedText[0], /"expandPx": "24"/);
  mf.setup.panels.relayPanel.destroy();

  // CSS compliance check for Wave 4 classes + full dispose cleanup
  assert.doesNotMatch(css, /transition\s*:|@keyframes|animation\s*:|text-transform\s*:|display\s*:\s*grid|\bfont\s*:/i);
  assert.match(css, /\.pt-value-reset\[data-modified="true"\]/);
  assert.match(css, /\.pt-baseline-status/);
  assert.match(css, /\.pt-palette-error/);
  const { view } = panel(), e = view.elements;
  view.dispose();
  for (const node of [view.root, e.expandPx, e.paletteInput, e.paletteError]) {
    for (const [type, list] of Object.entries(node.listeners || {})) assert.equal(list.length, 0, (node.id || node.tagName) + ' leaked ' + type);
  }
});
