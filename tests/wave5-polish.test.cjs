'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const registry = require('../plugin/tools/index.js');
const { createPanel } = require('../plugin/ui/panel.js');
const { normalizeAppearance, normalizeExport, FACTORY_APPEARANCE } = require('../plugin/core/preferences.js');
const css = require('../plugin/ui/styles.js');
const { makeDocument, Element } = require('./ui-fixture.cjs');

function find(root, id) { if (root.id === id) return root; for (const child of root.children) { const hit = find(child, id); if (hit) return hit; } return null; }

function panel(overrides = {}) {
  const runs = [];
  const doc = makeDocument();
  doc.defaultView = new Element('window', doc);
  const view = createPanel(doc, registry.list(), normalizeExport(null), { ...FACTORY_APPEARANCE }, {}, {
    run: id => runs.push(id), external() {}, report() {}, copyReport() {}, draft() {}, changed() { return true; }, appearance() { return true; }, visibility() { return true; }, ...overrides
  }, '2.8');
  return { doc, view, runs };
}

function mainFixture(storedInit = {}, storageWrites = null) {
  const doc = makeDocument(), root = doc.createElement('root'), stored = new Map(Object.entries(storedInit));
  let setup;
  const ps = {
    app: { version: '26.9.0', documents: [], activeDocument: null, preferences: { general: { exportClipboard: true } }, async showAlert() {} },
    constants: { SelectionType: { REPLACE: 'replace' }, LayerKind: { NORMAL: 'pixel', SMARTOBJECT: 'smart', TEXT: 'text', GROUP: 'group' }, ChannelType: { COMPONENT: 'component' } },
    core: { async executeAsModal(work) { return work({ isCancelled: false, hostControl: { async suspendHistory() { return 1; }, async resumeHistory() {} } }); } },
    action: { async batchPlay() { return [{}]; } }
  };
  const uxp = { host: { name: 'Photoshop', version: '26.9.0' }, versions: { uxp: '9.5.0' }, storage: { localFileSystem: { async getFileForSaving() { return null; } }, formats: { binary: 'binary' } }, entrypoints: { setup(s) { setup = s; } } };
  const navigator = { platform: 'Win32', clipboard: { async writeText() {}, readText() { throw new Error('Unexpected clipboard read'); } } };
  const entry = path.resolve(__dirname, '../plugin/main.js');
  vm.runInNewContext(fs.readFileSync(entry, 'utf8'), {
    document: doc, navigator,
    localStorage: {
      getItem: k => stored.get(k) || null,
      setItem: (k, v) => { if (storageWrites) storageWrites.push(k); stored.set(k, v); },
      removeItem: k => stored.delete(k)
    },
    require: id => id === 'photoshop' ? ps : id === 'uxp' ? uxp : require(path.resolve(path.dirname(entry), id))
  });
  return { doc, root, stored, setup };
}

test('Accent draft Escape revert resets baseline modified counters and data-modified flags', async () => {
  const { view } = panel(), e = view.elements;
  await e.settings.fire('click');
  assert.match(e.defaultsBaseline.textContent, /All at baseline/);
  e.accentColor.value = 'not-a-color';
  await e.accentColor.fire('input');
  assert.equal(e['reset-accentColor'].getAttribute('data-modified'), 'true');
  assert.equal(e.resetAppearance.getAttribute('data-modified'), 'true');
  assert.match(e.defaultsBaseline.textContent, /1 modified/);

  await e.accentColor.fire('keydown', { key: 'Escape' });
  assert.equal(e.accentColor.getAttribute('aria-invalid'), null);
  assert.equal(e['reset-accentColor'].getAttribute('data-modified'), 'false');
  assert.equal(e.resetAppearance.getAttribute('data-modified'), 'false');
  assert.match(e.defaultsBaseline.textContent, /All at baseline/);
  assert.equal(e.settingsStatus.textContent, 'Color edit reverted');
  view.dispose();
});

test('Partial action snapshot import saves only touched scopes without unrelated draft interference', async () => {
  const f = mainFixture();
  f.setup.panels.relayPanel.create(f.root);
  await find(f.root, 'settings').fire('click');
  // Put an invalid draft in expandPx
  find(f.root, 'expandPx').value = '999';
  await find(f.root, 'expandPx').fire('input');
  assert.equal(find(f.root, 'expandPx').getAttribute('aria-invalid'), 'true');

  // Import a partial snapshot touching only png compression
  await find(f.root, 'toggleImport').fire('click');
  find(f.root, 'importSettingsText').value = JSON.stringify({ schema: 1, actions: { compression: 2 } });
  await find(f.root, 'applyImport').fire('click');
  assert.equal(find(f.root, 'compression').value, '2');
  assert.equal(JSON.parse(f.stored.get('pngrelay.settings.v1')).compression, 2);
  assert.match(find(f.root, 'settingsStatus').textContent, /Settings imported & saved/);
  assert.equal(find(f.root, 'expandPx').value, '999', 'unrelated invalid draft remains intact');
  f.setup.panels.relayPanel.destroy();
});

test('buttonSize Enter commit deduplicates blur and retries when initial storage write fails', async () => {
  let writes = 0, allowSave = false;
  const { view } = panel({ appearance() { writes++; return allowSave; } }), e = view.elements;
  e.buttonSize.value = '52'; await e.buttonSize.fire('input');
  await e.buttonSize.fire('keydown', { key: 'Enter' });
  assert.equal(writes, 1);
  assert.match(e.settingsStatus.textContent, /Not saved/);
  // Because save failed, subsequent blur/change must retry rather than suppress!
  allowSave = true;
  await e.buttonSize.fire('change');
  assert.equal(writes, 2);
  assert.equal(e.settingsStatus.textContent, 'Saved');
  // Once saved on Enter, subsequent blur/change is deduplicated cleanly
  e.buttonSize.value = '56'; await e.buttonSize.fire('input');
  await e.buttonSize.fire('keydown', { key: 'Enter' });
  await e.buttonSize.fire('change');
  assert.equal(writes, 3);
  view.dispose();
});

test('lastTool writes once per valid run and skips rejected readOptions invocations', async () => {
  const writes = [];
  const f = mainFixture({}, writes);
  f.setup.panels.relayPanel.create(f.root);
  const before = writes.length;

  // Invalid expandPx draft causes readOptions to reject before execution
  find(f.root, 'expandPx').value = '999';
  await find(f.root, 'selection.expand').fire('click');
  assert.equal(f.stored.get('photoshoptool.lastTool.v1'), undefined, 'rejected readOptions must not persist lastTool');

  // Valid Copy invocation persists lastTool exactly once
  writes.length = 0;
  await find(f.root, 'png.copy-only').fire('click');
  const lastToolWrites = writes.filter(k => k === 'photoshoptool.lastTool.v1');
  assert.equal(lastToolWrites.length, 1);
  assert.equal(JSON.parse(f.stored.get('photoshoptool.lastTool.v1')), 'png.copy-only');
  assert.ok(before >= 0);
  f.setup.panels.relayPanel.destroy();
});

test('Command palette clears param errors on row navigation and styles allow narrow wrapping', async () => {
  const { view } = panel(), e = view.elements;
  await view.root.fire('keydown', { key: '/', code: 'Slash' });
  e.paletteInput.value = 'selection 999';
  await e.paletteInput.fire('input');
  assert.equal(e.paletteList.children.length, 3);
  await e.paletteInput.fire('keydown', { key: 'Enter' });
  assert.equal(e.paletteError.hidden, false);
  assert.equal(e.paletteInput.getAttribute('aria-invalid'), 'true');

  await e.paletteInput.fire('keydown', { key: 'ArrowDown' });
  assert.equal(e.paletteError.hidden, true);
  assert.equal(e.paletteInput.getAttribute('aria-invalid'), null);
  assert.match(css, /\.pt-baseline-status\s*\{[^}]*word-wrap:break-word/);
  assert.match(css, /\.pt-palette-error\s*\{[^}]*word-wrap:break-word/);
  view.dispose();
  for (const node of [view.root, e.accentColor, e.paletteInput, e.buttonSize]) {
    for (const [type, list] of Object.entries(node.listeners || {})) assert.equal(list.length, 0, (node.id || node.tagName) + ' leaked ' + type);
  }
});
