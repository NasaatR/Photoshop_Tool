'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const registry = require('../plugin/tools/index.js');
const { createPanel } = require('../plugin/ui/panel.js');
const { normalizeAppearance, normalizeExport } = require('../plugin/core/preferences.js');
const { makeDocument } = require('./ui-fixture.cjs');
function panel(overrides = {}) {
  let runs = [];
  const view = createPanel(makeDocument(), registry.list(), normalizeExport(null), normalizeAppearance(null), {}, { run: id => runs.push(id), external() {}, report() {}, copyReport() {}, draft() {}, changed() {}, appearance() {}, visibility() {}, ...overrides }, '0.3.1');
  return { view, runs };
}
test('panel shows Copy beside PNG + Copy; optional PNG only can be revealed without rebuilding', async () => {
  const { view } = panel(); assert.equal(view.elements['png.export-copy'].hidden, false); assert.equal(view.elements['png.copy-only'].hidden, false); assert.equal(view.elements['png.export-only'].hidden, true);
  const first = view.elements['png.export-copy']; view.elements['visible-png.export-only'].checked = true; await view.elements['visible-png.export-only'].fire('change');
  assert.equal(view.elements['png.export-only'].hidden, false); assert.equal(view.elements['png.export-copy'], first);
});
test('custom action keyboard supports Enter/Space without repeat or disabled activations', async () => {
  const { view, runs } = panel(), node = view.elements['png.export-copy'];
  await node.fire('keydown', { key: 'Enter' }); await node.fire('keydown', { key: 'Enter', repeat: true });
  await node.fire('keydown', { key: ' ' }); await node.fire('keyup', { key: ' ' }); assert.equal(runs.length, 2);
  view.disable(true); await node.fire('click'); await node.fire('keydown', { key: 'Enter' }); assert.equal(runs.length, 2); assert.equal(node.attributes.tabindex, '-1');
  view.disable(false); assert.equal(node.attributes.tabindex, '0');
});
test('status no-op does not repaint; errors keep full details accessible', () => {
  const { view } = panel(); view.status('Ready', 'ready', false); const writes = view.elements.statusText.writes;
  for (let i = 0; i < 50; i++) view.status('Ready', 'ready', false);
  assert.equal(view.elements.statusText.writes, writes);
  view.status('Failure\nFull original error', 'error', false); assert.equal(view.elements.details.hidden, false); assert.match(view.elements.details.textContent, /original error/);
});
test('appearance changes retain controls and invalid input drafts', async () => {
  const { view } = panel(); const original = view.elements['png.export-copy']; view.elements.compression.value = '';
  await view.elements.labels.fire('click'); await view.elements['theme-light'].fire('click'); assert.equal(view.elements['png.export-copy'], original); assert.equal(view.values().compression, ''); assert.equal(view.appearance().theme, 'light');
});
function find(root, id) { if (root.id === id) return root; for (const child of root.children) { const result = find(child, id); if (result) return result; } return null; }
function mainFixture(fail = {}) {
  const doc = makeDocument(), root = doc.createElement('root'), stored = new Map(Object.entries(fail.stored || {})); let setup, alerts = 0, writes = '', clipboardText = '', clipboardWrites = 0, pickers = 0;
  const ps = { app: { version: fail.noAppVersion ? undefined : 'mock-host', documents: [], activeDocument: null, preferences: { general: { exportClipboard: true } }, async showAlert() { alerts++; } }, constants: {}, core: {}, action: {} };
  const uxp = { host: fail.uxpHost, versions: fail.uxpVersions, storage: { localFileSystem: { async getFileForSaving() { pickers++; if (fail.cancelSave) return null; return { async write(text) { if (fail.save) throw new Error('Disk full'); writes = text; } }; } } }, entrypoints: { setup(s) { assert.equal(setup, undefined); setup = s; } } };
  const navigator = { platform: 'Win32', clipboard: { async writeText(text) { clipboardWrites++; if (fail.copy) throw new Error('Clipboard busy'); if (fail.decline) return false; clipboardText = text; }, readText() { throw new Error('Unexpected clipboard read'); } } };
  const entry = path.resolve(__dirname, '../plugin/main.js');
  vm.runInNewContext(fs.readFileSync(entry, 'utf8'), { document: doc, navigator, localStorage: { getItem: k => stored.get(k) || null, removeItem: k => stored.delete(k), setItem: (k, v) => { if (fail.selectionSave && k === 'photoshoptool.selection.v1') throw new Error('Preference storage failed'); stored.set(k, v); } },
    require: id => id === 'photoshop' ? ps : id === 'uxp' ? uxp : require(path.resolve(path.dirname(entry), id)) });
  return { root, stored, setup, alerts: () => alerts, pickers: () => pickers, clipboardWrites: () => clipboardWrites,
    report: () => JSON.parse(writes.slice(writes.indexOf('{'))), copied: () => JSON.parse(clipboardText.slice(clipboardText.indexOf('{'))) };
}
test('main loads all registry menu commands without HTML and performs no idle document work', () => {
  const f = mainFixture(); assert.equal(Object.keys(f.setup.commands).length, registry.list().length);
  f.setup.panels.relayPanel.create(f.root); const tree = f.root.children[0], status = find(tree, 'statusText'), writes = status.writes;
  for (let i = 0; i < 50; i++) f.setup.panels.relayPanel.show(f.root);
  assert.equal(f.root.children.length, 1); assert.equal(f.root.children[0], tree); assert.equal(status.writes, writes); assert.equal(f.alerts(), 0); assert.equal(f.root.style.height, '100%');
});
test('tool visibility and appearance survive recreation separately from export settings', async () => {
  const f = mainFixture(); f.setup.panels.relayPanel.create(f.root);
  await find(f.root, 'labels').fire('click'); const checkbox = find(f.root, 'visible-png.copy-only'); checkbox.checked = true; await checkbox.fire('change');
  f.setup.panels.relayPanel.destroy(); f.setup.panels.relayPanel.show(f.root);
  assert.equal(find(f.root, 'png.copy-only').hidden, false); assert.equal(JSON.parse(f.stored.get('pngrelay.appearance.v1')).labels, false); assert.equal(f.stored.has('pngrelay.settings.v1'), false);
});
test('update exposes Copy once even with an old hidden override, then respects later hiding', async () => {
  const f = mainFixture({ stored: { 'photoshoptool.tools.v1': JSON.stringify({ schema: 1, visible: { 'png.copy-only': false, 'png.selection-smart': false } }) } });
  f.setup.panels.relayPanel.create(f.root); assert.equal(find(f.root, 'png.copy-only').hidden, false); assert.equal(find(f.root, 'png.selection-smart').hidden, true);
  const checkbox = find(f.root, 'visible-png.copy-only'); checkbox.checked = false; await checkbox.fire('change');
  f.setup.panels.relayPanel.destroy(); f.setup.panels.relayPanel.show(f.root); assert.equal(find(f.root, 'png.copy-only').hidden, true);
  const reloaded = mainFixture({ stored: Object.fromEntries(f.stored) }); reloaded.setup.panels.relayPanel.create(reloaded.root); assert.equal(find(reloaded.root, 'png.copy-only').hidden, true);
});
test('design refresh enables rounded labeled tools once and retains theme, density and later choices', async () => {
  const old = { schema: 1, labels: false, corners: 'square', size: 'roomy', theme: 'light' };
  const f = mainFixture({ stored: { 'pngrelay.appearance.v1': JSON.stringify(old) } }); f.setup.panels.relayPanel.create(f.root);
  let saved = JSON.parse(f.stored.get('pngrelay.appearance.v1'));
  assert.equal(saved.labels, true); assert.equal(saved.corners, 'soft'); assert.equal(saved.theme, 'light'); assert.equal(saved.size, 'roomy');
  await find(f.root, 'labels').fire('click'); await find(f.root, 'corners-square').fire('click');
  const next = mainFixture({ stored: Object.fromEntries(f.stored) }); next.setup.panels.relayPanel.create(next.root);
  saved = JSON.parse(next.stored.get('pngrelay.appearance.v1')); assert.equal(saved.labels, false); assert.equal(saved.corners, 'square'); assert.equal(saved.theme, 'light');
});
test('rounded toolbar exposes distinct image/report actions, grid layout and busy state', async () => {
  const { view } = panel(); assert.equal(view.root.attributes['data-tool-layout'], 'grid');
  assert.equal(view.elements['png.export-copy'].parentNode.attributes['data-layout'], 'grid');
  assert.equal(view.elements['layers.curves'].parentNode.attributes['data-layout'], 'grid');
  view.elements['visible-png.export-only'].checked = true; await view.elements['visible-png.export-only'].fire('change');
  assert.equal(view.root.attributes['data-tool-layout'], 'grid'); view.disable(true); assert.equal(view.root.attributes['aria-busy'], 'true');
  assert.notEqual(view.elements['png.copy-only'].attributes['aria-label'], view.elements.copyReport.attributes['aria-label']);
  for (const node of [view.elements['png.selection-smart'].children[0], view.elements.settings.children[0]]) assert.equal(node.attributes.viewBox, '0 0 24 24');
});
test('local diagnostics include tool IDs and lifecycle counters without touching clipboard', async () => {
  const f = mainFixture(); f.setup.panels.relayPanel.create(f.root); await find(f.root, 'report').fire('click');
  const report = f.report(); assert.equal(report.tools.length, registry.list().length); assert.equal(report.interface.backgroundPolling, false); assert.equal(report.interface.creates, 1); assert.equal(f.alerts(), 0);
  assert.equal(f.clipboardWrites(), 0);
});
test('one-click report includes preflight errors and needs no file picker or clipboard read', async () => {
  const f = mainFixture(); f.setup.panels.relayPanel.create(f.root);
  await f.setup.commands.exportCopy();
  await find(f.root, 'copyReport').fire('click');
  const r = f.copied(); assert.equal(r.lastOperation.status, 'error'); assert.match(r.lastOperation.failure.message, /Open a document/);
  assert.ok(r.diagnostics.events.some(e => e.level === 'error')); assert.equal(r.platform, 'Win32');
  assert.equal(f.pickers(), 0); assert.equal(f.clipboardWrites(), 1); assert.match(find(f.root, 'reportStatus').textContent, /copied/);
  assert.equal(find(f.root, 'reportStatus').hidden, false);
});
test('copied report and operation both include the UXP host version when app.version is absent', async () => {
  const f = mainFixture({ noAppVersion: true, uxpHost: { name: 'Photoshop', version: '28.0.1' }, uxpVersions: { uxp: '9.4.0' } });
  f.setup.panels.relayPanel.create(f.root); await f.setup.commands.selectionSmart(); await find(f.root, 'copyReport').fire('click');
  const r = f.copied(); assert.equal(r.photoshop, '28.0.1'); assert.equal(r.lastOperation.host, '28.0.1');
  assert.equal(r.environment.versionSource, 'uxp.host.version'); assert.equal(r.environment.uxp, '9.4.0');
});
test('invalid export input becomes the reported operation instead of leaving a stale previous result', async () => {
  const f = mainFixture(); f.setup.panels.relayPanel.create(f.root); await f.setup.commands.exportCopy();
  find(f.root, 'compression').value = ''; await find(f.root, 'png.export-copy').fire('click');
  await find(f.root, 'copyReport').fire('click'); const r = f.copied();
  assert.equal(r.lastOperation.phase, 'Validating options'); assert.match(r.lastOperation.failure.message, /Compression/);
  assert.equal(r.diagnostics.operations.length, 2);
});
test('clipboard failure offers file export and preserves both report error and original failure', async () => {
  const f = mainFixture({ copy: true }); f.setup.panels.relayPanel.create(f.root); await f.setup.commands.exportCopy();
  await find(f.root, 'copyReport').fire('click'); assert.match(find(f.root, 'reportStatus').textContent, /Use Save report/);
  await find(f.root, 'report').fire('click'); const r = f.report();
  assert.match(r.lastOperation.failure.message, /Open a document/); assert.ok(r.diagnostics.events.some(e => e.scope === 'report clipboard' && /Clipboard busy/.test(e.error.message)));
  assert.equal(find(f.root, 'copyReport').attributes['aria-disabled'], 'false');
});
test('report save cancellation does not leave a stale success or block subsequent actions', async () => {
  const f = mainFixture({ cancelSave: true }); f.setup.panels.relayPanel.create(f.root); await find(f.root, 'report').fire('click');
  assert.match(find(f.root, 'reportStatus').textContent, /cancelled/); await find(f.root, 'copyReport').fire('click'); assert.equal(f.clipboardWrites(), 1);
});
test('failed report file write is captured in the next copied report without overwriting the tool failure', async () => {
  const f = mainFixture({ save: true }); f.setup.panels.relayPanel.create(f.root); await f.setup.commands.exportCopy();
  await find(f.root, 'report').fire('click'); assert.match(find(f.root, 'reportStatus').textContent, /not saved: Disk full/);
  await find(f.root, 'copyReport').fire('click'); const r = f.copied();
  assert.match(r.lastOperation.failure.message, /Open a document/); assert.ok(r.diagnostics.events.some(e => e.scope === 'report file' && e.error.message === 'Disk full'));
});
test('main panel and separate settings dialog own bounded independent scroll bodies', () => {
  const { createManifest } = require('../scripts/build.cjs'); const m = createManifest({ name: 'Test', id: 'test', version: '0.3.1' }, registry.list()), p = m.entrypoints[0];
  assert.ok(p.maximumSize.width > p.preferredFloatingSize.width * 4); assert.ok(p.maximumSize.height > p.preferredFloatingSize.height * 4);
  const { view } = panel(); const toolbar = view.elements.settings.parentNode.parentNode;
  assert.equal(toolbar.parentNode.id, 'photoshoptool'); assert.equal(view.elements.options.parentNode.id, 'settingsScroll'); assert.equal(view.elements.copyReport.parentNode.parentNode.id, 'scroll'); assert.equal(view.elements['photoshoptool-settings'].parentNode.tagName, 'dialog'); view.dispose();
  assert.doesNotMatch(require('../plugin/ui/styles.js'), /100vh/);
});
test('new layer section preserves hidden overrides and disappears when all its tools are hidden', async () => {
  const { view } = panel(); const section = view.elements['layers.smart-object'].parentNode.parentNode;
  assert.equal(section.hidden, false);
  for (const tool of registry.list().filter(tool => tool.group === 'Layers')) {
    assert.equal(view.elements[tool.id].children[0].attributes.viewBox, '0 0 24 24');
    const checkbox = view.elements['visible-' + tool.id]; checkbox.checked = false; await checkbox.fire('change');
  }
  assert.equal(section.hidden, true); assert.equal(view.elements['png.export-copy'].hidden, false);
});
test('layer commands are independent of an invalid PNG draft and report the actual host preflight', async () => {
  const f = mainFixture(); f.setup.panels.relayPanel.create(f.root); find(f.root, 'compression').value = '';
  await f.setup.commands.convertSmartObject(); await find(f.root, 'copyReport').fire('click');
  const r = f.copied(); assert.equal(r.lastOperation.tool, 'layers.smart-object');
  assert.match(r.lastOperation.error, /Open a document/); assert.doesNotMatch(r.lastOperation.error, /Compression/);
  assert.equal(f.pickers(), 0);
});
test('icon-only tools expose real hover/focus hints; Escape dismisses the hint before Options', async () => {
  const { view } = panel();
  await view.elements.settings.fire('click'); assert.equal(view.elements.options.hidden, false);
  await view.elements['layers.curves'].fire('focus');
  const hint = find(view.root, 'pt-tooltip');
  assert.equal(hint.hidden, false); assert.match(find(view.root, 'pt-tooltip-title').textContent, /Curves/);
  assert.equal(find(view.root, 'pt-tooltip-body'), null);
  await view.root.fire('keydown', { key: 'Escape' }); assert.equal(hint.hidden, true); assert.equal(view.elements.options.hidden, false);
  await view.root.fire('keydown', { key: 'Escape' }); assert.equal(view.elements.options.hidden, true);
  await view.elements['layers.black-mask'].fire('focus'); view.disable(true); assert.equal(hint.hidden, true);
  view.dispose();
});
test('compact layer toolbar preserves icon-only appearance and tool visibility through the version migration', async () => {
  const appearance = { schema: 1, labels: false, size: 'compact', corners: 'soft', theme: 'light' };
  const f = mainFixture({ stored: { 'pngrelay.appearance.v1': JSON.stringify(appearance), 'photoshoptool.designRefresh.v1': '1',
    'photoshoptool.tools.v1': JSON.stringify({ schema: 1, visible: { 'layers.curves': false } }) } });
  f.setup.panels.relayPanel.create(f.root);
  assert.equal(find(f.root, 'layers.curves').hidden, true); assert.equal(find(f.root, 'labels').getAttribute('aria-pressed'), 'false');
  assert.equal(find(f.root, 'layers.smart-object').parentNode.getAttribute('data-density'), 'compact');
  assert.equal(find(f.root, 'png.export-copy').parentNode.getAttribute('data-density'), 'standard');
  assert.deepEqual(JSON.parse(f.stored.get('pngrelay.appearance.v1')), appearance);
  await find(f.root, 'report').fire('click'); const report = f.report();
  assert.equal(report.version, require('../plugin/product.json').version); assert.equal(report.displayVersion, require('../plugin/product.json').displayVersion);
  f.setup.panels.relayPanel.hide(); f.setup.panels.relayPanel.destroy();
});
test('Arrange never runs a Photoshop tool and updates the actual toolbar before saving', async () => {
  const { view, runs } = panel(); const actions = view.elements['layers.smart-object'].parentNode;
  await view.elements.arrange.fire('click'); assert.equal(view.elements.arrangeBar.hidden, false);
  await view.elements['layers.smart-object'].fire('click'); await view.elements['layers.curves'].fire('click');
  assert.equal(runs.length, 0); assert.ok(actions.children.indexOf(view.elements['layers.smart-object']) > actions.children.indexOf(view.elements['layers.curves']));
  await view.elements.arrangeReset.fire('click'); assert.equal(actions.children[0].id, 'layers.smart-object');
  await view.elements.arrangeDone.fire('click'); await view.elements['layers.smart-object'].fire('click'); assert.deepEqual(runs, ['layers.smart-object']); view.dispose();
});
test('button order survives recreation/reload and keeps export settings and visibility', async () => {
  const f = mainFixture(); f.setup.panels.relayPanel.create(f.root);
  await find(f.root, 'arrange').fire('click'); await find(f.root, 'layers.smart-object').fire('click'); await find(f.root, 'layers.curves').fire('click');
  const saved = JSON.parse(f.stored.get('photoshoptool.order.v1')); assert.equal(saved.schema, 1);
  assert.ok(saved.ids.indexOf('layers.smart-object') > saved.ids.indexOf('layers.curves')); assert.equal(f.stored.has('pngrelay.settings.v1'), false);
  f.setup.panels.relayPanel.destroy();
  const reloaded = mainFixture({ stored: Object.fromEntries(f.stored) }); reloaded.setup.panels.relayPanel.create(reloaded.root);
  const actions = find(reloaded.root, 'layers.smart-object').parentNode;
  assert.ok(actions.children.indexOf(find(reloaded.root, 'layers.smart-object')) > actions.children.indexOf(find(reloaded.root, 'layers.curves')));
  await find(reloaded.root, 'report').fire('click'); assert.deepEqual(reloaded.report().interface.order, saved.ids);
  assert.ok(reloaded.report().interface.tooltip); reloaded.setup.panels.relayPanel.destroy();
});
test('compact Settings tabs keep independent drafts, roving keyboard navigation and synchronized label controls', async () => {
  const { view } = panel(); await view.elements.settings.fire('click');
  assert.equal(view.elements['settings-view'].hidden, true); assert.equal(view.elements['settings-export'].hidden, false);
  view.elements.compression.value = ''; await view.elements['tab-export'].fire('click');
  assert.equal(view.elements['settings-export'].hidden, false); assert.equal(view.elements['tab-export'].getAttribute('aria-selected'), 'true');
  await view.elements['tab-export'].fire('keydown', { key: 'ArrowRight' }); assert.equal(view.elements['settings-help'].hidden, false);
  await view.elements['tab-help'].fire('keydown', { key: 'Home' }); assert.equal(view.elements['settings-view'].hidden, false);
  view.elements['appearance-labels'].checked = true; await view.elements['appearance-labels'].fire('change'); assert.equal(view.appearance().labels, true);
  await view.elements.labels.fire('click'); assert.equal(view.elements['appearance-labels'].checked, false); assert.equal(view.values().compression, '');
  await view.elements.settingsClose.fire('click'); assert.equal(view.elements.options.hidden, true); view.dispose();
});
test('panel mount recovers content sizing after a zero-height create without rebuilding tools or settings', async () => {
  const f = mainFixture(); f.root.clientHeight = 0; f.root.rect = { height: 0 };
  f.setup.panels.relayPanel.create(f.root); const scroll = find(f.root, 'scroll'), button = find(f.root, 'layers.black-mask');
  assert.equal(scroll.style.height, undefined);
  const toolbar = find(f.root, 'toolbar'); toolbar.rect = { height: 28 };
  const footer = f.root.children[0].children.find(node => node.getAttribute('class') === 'pt-footer'); footer.rect = { height: 19 };
  f.root.clientHeight = 174; f.setup.panels.relayPanel.show(f.root);
  assert.equal(scroll.style.height, '111px'); assert.equal(scroll.style.flex, '0 0 auto');
  assert.equal(find(f.root, 'layers.black-mask'), button); assert.equal(button.hidden, false);
  await find(f.root, 'report').fire('click'); const layout = f.report().interface.scroll.layout;
  assert.equal(layout.mode, 'measured-normal-flow'); assert.equal(layout.hostHeight, 174); assert.equal(layout.height, 111);
  f.setup.panels.relayPanel.destroy();
});

test('new controls keep stable Smart Area identity, large Fill and independent Quick PSD options', async () => {
  const { view } = panel();
  assert.equal(view.elements['png.selection-smart'].getAttribute('aria-label'), 'Smart Area');
  assert.equal(registry.get('png.selection-smart').commandId, 'selectionSmart');
  assert.equal(view.elements['layers.fill-current'].parentNode.getAttribute('data-density'), 'standard');
  assert.equal(view.elements['psd.quick-save'].hidden, false);
  assert.equal(registry.get('psd.quick-save').readOptions, undefined);
  view.elements.smartAreaBlurPercent.value = ''; await view.elements['tab-help'].fire('click'); await view.elements['tab-export'].fire('click');
  assert.equal(view.values().smartAreaBlurPercent, '');
  view.disable(true); assert.equal(view.elements.smartAreaBlurPercent.disabled, true); view.disable(false);
  assert.equal(view.values().smartAreaBlurPercent, ''); view.dispose();
});
test('Smart Area feather persists through recreation without changing legacy export values or hiding new tools', async () => {
  const f = mainFixture({ stored: { 'photoshoptool.smartArea.v1': JSON.stringify({ schema: 1, feather: 0 }) } }); f.setup.panels.relayPanel.create(f.root);
  assert.equal(find(f.root, 'smartAreaBlurPercent').value, '0');
  find(f.root, 'smartAreaBlurPercent').value = '12.5'; await find(f.root, 'smartAreaBlurPercent').fire('change');
  assert.equal(JSON.parse(f.stored.get('photoshoptool.smartArea.v2')).blurPercent, 12.5);
  assert.equal(f.stored.has('pngrelay.settings.v1'), false);
  const reloaded = mainFixture({ stored: Object.fromEntries(f.stored) }); reloaded.setup.panels.relayPanel.create(reloaded.root);
  assert.equal(find(reloaded.root, 'smartAreaBlurPercent').value, '12.5');
  find(reloaded.root, 'smartAreaBlurPercent').value = '-1'; await find(reloaded.root, 'png.selection-smart').fire('click');
  await find(reloaded.root, 'copyReport').fire('click'); assert.match(reloaded.copied().lastOperation.error, /blur/);
  await find(reloaded.root, 'png.export-copy').fire('click'); await find(reloaded.root, 'copyReport').fire('click');
  assert.match(reloaded.copied().lastOperation.error, /Open a document/);
  for (const key of ['layers.fill-current', 'psd.quick-save']) assert.equal(find(reloaded.root, key).hidden, false);
  f.setup.panels.relayPanel.destroy(); reloaded.setup.panels.relayPanel.destroy();
});

test('PNG/PSD format names remain inside distinct glyphs with captions hidden; area tools share the large tier', () => {
  const { view } = panel();
  for (const [id, format] of [['png.export-copy', 'PNG'], ['png.export-only', 'PNG'], ['psd.quick-save', 'PSD']]) {
    const glyph = view.elements[id].children[0]; assert.equal(glyph.getAttribute('class'), 'pt-format-icon');
    assert.equal(glyph.children[1].textContent, format); assert.equal(glyph.children[1].getAttribute('class'), 'pt-format-tag');
  }
  const area = view.elements['selection.expand'].parentNode;
  assert.equal(area, view.elements['layers.fill-current'].parentNode); assert.equal(area.getAttribute('data-density'), 'standard');
  assert.equal(view.elements['layers.curves'].parentNode.getAttribute('data-density'), 'compact');
  assert.equal(view.elements['png.selection-smart'].parentNode.getAttribute('data-density'), 'standard');
  assert.equal(view.elements.expandPx.value, '8'); assert.equal(view.elements.expandPx.getAttribute('max'), '500');
  view.dispose();
});
test('action values autosave/reset independently of invalid PNG/Smart Area drafts and survive reload', async () => {
  const f = mainFixture(); f.setup.panels.relayPanel.create(f.root);
  assert.equal(find(f.root, 'settings-export').hidden, false);
  find(f.root, 'compression').value = ''; find(f.root, 'smartAreaBlurPercent').value = '';
  find(f.root, 'expandPx').value = '16'; await find(f.root, 'expandPx').fire('change');
  assert.equal(JSON.parse(f.stored.get('photoshoptool.selection.v1')).expandPx, 16);
  assert.equal(f.stored.has('pngrelay.settings.v1'), false); assert.equal(f.stored.has('photoshoptool.smartArea.v2'), false);
  assert.equal(find(f.root, 'settingsStatus').textContent, 'Saved');
  await find(f.root, 'reset-expandPx').fire('click'); assert.equal(find(f.root, 'expandPx').value, '8');
  assert.equal(find(f.root, 'compression').value, ''); assert.equal(find(f.root, 'smartAreaBlurPercent').value, '');
  await find(f.root, 'reset-smartAreaBlurPercent').fire('click'); assert.equal(JSON.parse(f.stored.get('photoshoptool.smartArea.v2')).blurPercent, 5);
  assert.equal(find(f.root, 'compression').value, '');
  await f.setup.commands.expandSelection(); await find(f.root, 'copyReport').fire('click'); assert.match(f.copied().lastOperation.error, /Open a document/);
  find(f.root, 'expandPx').value = '32'; await find(f.root, 'expandPx').fire('change');
  await find(f.root, 'tab-tools').fire('click');
  const reloaded = mainFixture({ stored: Object.fromEntries(f.stored) }); reloaded.setup.panels.relayPanel.create(reloaded.root);
  assert.equal(find(reloaded.root, 'expandPx').value, '32'); assert.equal(find(reloaded.root, 'settings-tools').hidden, false);
  assert.equal(find(reloaded.root, 'tab-tools').getAttribute('aria-selected'), 'true');
  f.setup.panels.relayPanel.destroy(); reloaded.setup.panels.relayPanel.destroy();
});
test('invalid Expand input keeps its draft, reports the error and leaves the saved value unchanged', async () => {
  const f = mainFixture({ stored: { 'photoshoptool.selection.v1': JSON.stringify({ schema: 1, expandPx: 12 }) } }); f.setup.panels.relayPanel.create(f.root);
  find(f.root, 'expandPx').value = '0'; await find(f.root, 'expandPx').fire('change');
  assert.equal(JSON.parse(f.stored.get('photoshoptool.selection.v1')).expandPx, 12);
  assert.equal(find(f.root, 'expandPx').value, '0'); assert.match(find(f.root, 'settingsStatus').textContent, /Not saved/);
  await find(f.root, 'selection.expand').fire('click'); await find(f.root, 'copyReport').fire('click');
  assert.match(f.copied().lastOperation.error, /1 to 500 px/);
  f.setup.panels.relayPanel.destroy();
});
test('failed settings storage never claims Saved or clears the draft, and reset is disabled during a tool run', async () => {
  const f = mainFixture({ selectionSave: true, stored: { 'photoshoptool.selection.v1': JSON.stringify({ schema: 1, expandPx: 8 }) } }); f.setup.panels.relayPanel.create(f.root);
  find(f.root, 'expandPx').value = '24'; await find(f.root, 'expandPx').fire('change');
  assert.equal(find(f.root, 'expandPx').value, '24'); assert.match(find(f.root, 'settingsStatus').textContent, /Not saved/);
  assert.equal(JSON.parse(f.stored.get('photoshoptool.selection.v1')).expandPx, 8);
  await find(f.root, 'copyReport').fire('click'); assert.ok(f.copied().diagnostics.events.some(event => event.scope === 'action preferences' && /storage failed/.test(event.message)));
  const { view } = panel(); view.elements.expandPx.value = '24'; view.disable(true); await view.elements['reset-expandPx'].fire('click'); assert.equal(view.elements.expandPx.value, '24');
  view.disable(false); await view.elements['reset-expandPx'].fire('click'); assert.equal(view.elements.expandPx.value, '8');
  view.dispose(); f.setup.panels.relayPanel.destroy();
});
test('main height slider previews existing buttons live, saves on release and resets to the active density preset', async () => {
  const f = mainFixture({ stored: { 'photoshoptool.designRefresh.v1': '1', 'pngrelay.appearance.v1': JSON.stringify({ schema: 1, labels: false, corners: 'soft', size: 'compact', theme: 'light' }) } }); f.setup.panels.relayPanel.create(f.root);
  const original = find(f.root, 'png.export-copy'), before = f.stored.get('pngrelay.appearance.v1'), slider = find(f.root, 'slider-buttonSize');
  assert.match(find(f.root, 'sizing').textContent, /40px/); slider.value = 56; await slider.fire('input');
  assert.match(find(f.root, 'sizing').textContent, /56px/); assert.equal(f.stored.get('pngrelay.appearance.v1'), before); assert.equal(find(f.root, 'png.export-copy'), original);
  await slider.fire('change'); assert.equal(JSON.parse(f.stored.get('pngrelay.appearance.v1')).buttonSize, 56); assert.equal(find(f.root, 'settingsStatus').textContent, 'Saved');
  await find(f.root, 'size-roomy').fire('click'); assert.match(find(f.root, 'sizing').textContent, /48px/); assert.equal(JSON.parse(f.stored.get('pngrelay.appearance.v1')).buttonSize, undefined);
  slider.value = 70; await slider.fire('input'); await slider.fire('change'); await find(f.root, 'reset-buttonSize').fire('click');
  assert.equal(find(f.root, 'buttonSize').value, '48'); assert.equal(JSON.parse(f.stored.get('pngrelay.appearance.v1')).buttonSize, undefined);
  f.setup.panels.relayPanel.destroy();
});
test('action sliders pair with exact inputs, preserve unrelated drafts and persist only their own group', async () => {
  const f = mainFixture(); f.setup.panels.relayPanel.create(f.root);
  find(f.root, 'compression').value = ''; const slider = find(f.root, 'slider-expandPx'); assert.equal(slider.tagName, 'sp-slider');
  slider.value = 24; await slider.fire('input'); assert.equal(find(f.root, 'expandPx').value, '24'); assert.equal(f.stored.has('photoshoptool.selection.v1'), false);
  await slider.fire('change'); assert.equal(JSON.parse(f.stored.get('photoshoptool.selection.v1')).expandPx, 24); assert.equal(find(f.root, 'compression').value, '');
  await slider.fire('dblclick'); assert.equal(find(f.root, 'expandPx').value, '8'); assert.equal(JSON.parse(f.stored.get('photoshoptool.selection.v1')).expandPx, 8);
  find(f.root, 'slider-smartAreaBlurPercent').value = 0; await find(f.root, 'slider-smartAreaBlurPercent').fire('change'); assert.equal(JSON.parse(f.stored.get('photoshoptool.smartArea.v2')).blurPercent, 0);
  f.setup.panels.relayPanel.destroy();
});
test('custom height reloads without resetting identity/theme/order and invalid typed height remains a draft', async () => {
  const f = mainFixture({ stored: { 'photoshoptool.designRefresh.v1': '1', 'pngrelay.appearance.v1': JSON.stringify({ schema: 1, labels: false, corners: 'soft', size: 'compact', theme: 'dark', buttonSize: 120 }) } }); f.setup.panels.relayPanel.create(f.root);
  assert.equal(find(f.root, 'buttonSize').value, '120'); assert.equal(find(f.root, 'slider-buttonSize').getAttribute('max'), '120');
  find(f.root, 'buttonSize').value = '20'; await find(f.root, 'buttonSize').fire('change'); await find(f.root, 'theme-light').fire('click');
  assert.equal(find(f.root, 'buttonSize').value, '20'); assert.match(find(f.root, 'sizing').textContent, /120px/); assert.equal(find(f.root, 'buttonSize').getAttribute('aria-invalid'), 'true');
  assert.equal(JSON.parse(f.stored.get('pngrelay.appearance.v1')).buttonSize, 120);
  f.setup.panels.relayPanel.destroy();
});
test('Settings is a separate themed window with reusable drafts and main scroll position preserved', async () => {
  const { view } = panel(); const input = view.elements.expandPx, main = view.elements.scroll;
  input.value = ''; main.scrollTop = 90; await view.elements.settings.fire('mousedown'); await view.elements.settings.fire('click');
  assert.equal(view.settingsOpen(), true); assert.equal(view.elements.settingsDialog.open, true); assert.equal(view.elements.options.parentNode, view.elements.settingsScroll);
  assert.equal(view.elements['photoshoptool-settings'].className, view.root.className); assert.equal(main.scrollTop, 90);
  await view.elements['theme-light'].fire('click'); assert.match(view.elements['photoshoptool-settings'].className, /pt-light/);
  await view.elements.settingsClose.fire('mousedown'); await view.elements.settingsClose.fire('click');
  assert.equal(view.settingsOpen(), false); assert.equal(view.elements.settings.getAttribute('aria-expanded'), 'false'); assert.equal(view.elements.settings.getAttribute('data-keyboard-focus'), null);
  await view.elements.settings.fire('click'); assert.equal(view.elements.expandPx, input); assert.equal(input.value, ''); assert.equal(view.elements.settingsDialog.dialogOpens, 2);
  view.dispose(); assert.equal(view.elements.settingsDialog.open, false);
});
test('settings hints belong to the dialog, use unique IDs and Escape dismisses the hint before closing', async () => {
  const { view } = panel(); view.elements['photoshoptool-settings'].rect = { left: 0, top: 0, width: 420, height: 560 };
  await view.elements.settings.fire('click'); await view.elements.expandPx.fire('focus');
  const hint = find(view.elements['photoshoptool-settings'], 'settings-tooltip'); assert.equal(hint.hidden, false); assert.equal(view.elements.expandPx.getAttribute('aria-describedby'), 'settings-tooltip');
  await view.elements.settingsDialog.fire('keydown', { key: 'Escape' }); assert.equal(hint.hidden, true); assert.equal(view.settingsOpen(), true);
  await view.elements.settingsDialog.fire('keydown', { key: 'Escape' }); assert.equal(view.settingsOpen(), false); assert.equal(view.elements.settings.focused, true);
  view.dispose();
});
test('Camera Raw and Mask are large, other layer tools stay compact and Expand has outward arrow paths', () => {
  const { view } = panel(); const area = view.elements['selection.expand'].parentNode;
  for (const id of ['layers.camera-raw', 'layers.black-mask', 'layers.fill-current']) assert.equal(view.elements[id].parentNode, area);
  assert.equal(area.getAttribute('data-density'), 'standard'); assert.equal(view.elements['layers.smart-object'].parentNode.getAttribute('data-density'), 'compact');
  assert.equal(view.elements['selection.expand'].children[0].children.length, 8);
  assert.equal(view.elements['selection.expand'].children[0].children[0].getAttribute('stroke'), 'currentColor');
  const css = require('../plugin/ui/styles.js'); assert.doesNotMatch(css, /\.pt-control:focus\s*\{/); assert.match(css, /data-keyboard-focus/);
  view.dispose();
});
test('native settings failure is diagnosable and running tools are blocked while settings is open', async () => {
  const f = mainFixture(); f.setup.panels.relayPanel.create(f.root);
  const dialog = find(f.root, 'settingsDialog'); dialog.uxpShowModal = () => Promise.reject(new Error('Window unavailable'));
  await find(f.root, 'settings').fire('click'); await Promise.resolve(); await find(f.root, 'copyReport').fire('click');
  assert.ok(f.copied().diagnostics.events.some(event => event.scope === 'settings window' && /Window unavailable/.test(event.message)));
  const good = mainFixture(); good.setup.panels.relayPanel.create(good.root); await find(good.root, 'settings').fire('click');
  await good.setup.commands.exportCopy(); await find(good.root, 'copyReportHelp').fire('click'); assert.equal(good.copied().lastOperation, null);
  assert.match(find(good.root, 'settingsStatus').textContent, /Report copied/);
  f.setup.panels.relayPanel.destroy(); good.setup.panels.relayPanel.destroy();
});

test('Fill, Smart Area and Expand have distinct authored glyphs; all tools use the same bundled icon family', () => {
  const { view } = panel(), data = require('../plugin/ui/icon-data.json');
  assert.equal(view.elements['layers.fill-current'].children[0].getAttribute('data-icon'), 'scaling');
  assert.equal(view.elements['png.selection-smart'].children[0].getAttribute('data-icon'), 'scan');
  assert.equal(view.elements['selection.expand'].children[0].getAttribute('data-icon'), 'expand');
  assert.equal(data.family, 'Lucide'); assert.match(data.sourceCommit, /^[a-f0-9]{40}$/);
  for (const tool of registry.list()) assert.ok(data.icons[tool.icon], tool.id);
  view.dispose();
});
test('settings tabs stay outside content scroll; the empty panel provides a route back to visibility', async () => {
  const { view } = panel(), e = view.elements;
  assert.equal(e.settingsTabs.parentNode, e['photoshoptool-settings']); assert.notEqual(e.settingsTabs.parentNode, e.options);
  for (const t of registry.list()) { e['visible-' + t.id].checked = false; await e['visible-' + t.id].fire('change'); }
  assert.equal(e.emptyTools.hidden, false); await e.chooseTools.fire('click'); assert.equal(view.settingsOpen(), true); assert.equal(view.settingsTab(), 'tools');
  e['visible-png.copy-only'].checked = true; await e['visible-png.copy-only'].fire('change'); assert.equal(e.emptyTools.hidden, true);
  view.dispose();
});
test('appearance preview/save status and export preserve drafts and recover invalid height through density presets', async () => {
  let succeed = false; const { view } = panel({ appearance() { return succeed; } }), e = view.elements;
  e.compression.value = ''; e.buttonSize.value = '64'; await e.buttonSize.fire('input'); assert.equal(view.appearanceExport().state, 'preview');
  await e.buttonSize.fire('change'); assert.equal(view.appearanceExport().state, 'preview'); assert.match(e.settingsStatus.textContent, /Not saved/);
  succeed = true; await e['theme-light'].fire('click'); assert.equal(view.appearanceExport().state, 'saved'); assert.equal(e.settingsStatus.textContent, 'Saved');
  e.buttonSize.value = ''; await e.buttonSize.fire('input'); assert.throws(() => view.appearanceExport(), /Fix.*height/);
  await e['size-roomy'].fire('click'); assert.equal(e.buttonSize.getAttribute('aria-invalid'), null); assert.equal(view.appearanceExport().appearance.buttonSize, undefined); assert.equal(e.compression.value, '');
  view.dispose();
});
test('Copy appearance exports the current safe preview; clipboard denial exposes selectable JSON and never claims copied', async () => {
  const f = mainFixture(); f.setup.panels.relayPanel.create(f.root); const height = find(f.root, 'buttonSize');
  height.value = '72'; await height.fire('input'); await find(f.root, 'copyAppearance').fire('click');
  const snapshot = f.copied(); assert.equal(snapshot.schema, 1); assert.equal(snapshot.snapshot, 'current-preview'); assert.equal(snapshot.persistence, 'unsaved'); assert.equal(snapshot.appearance.buttonSize, 72);
  assert.equal(snapshot.tools, undefined); assert.equal(snapshot.environment, undefined); assert.equal(find(f.root, 'appearanceText').hidden, true); assert.match(find(f.root, 'settingsStatus').textContent, /Appearance copied/);
  const denied = mainFixture({ copy: true }); denied.setup.panels.relayPanel.create(denied.root); await find(denied.root, 'copyAppearance').fire('click');
  assert.equal(find(denied.root, 'appearanceText').hidden, false); assert.equal(JSON.parse(find(denied.root, 'appearanceText').value).product, 'Photoshop Tool'); assert.match(find(denied.root, 'settingsStatus').textContent, /Not copied: Clipboard busy/);
  const n = denied.clipboardWrites(); find(denied.root, 'buttonSize').value = ''; await find(denied.root, 'copyAppearance').fire('click'); assert.equal(denied.clipboardWrites(), n); assert.equal(find(denied.root, 'appearanceText').hidden, true);
  f.setup.panels.relayPanel.destroy(); denied.setup.panels.relayPanel.destroy();
});
test('status, report and settings feedback expose semantic states and accessible disclosure attributes', async () => {
  let saveOk = true;
  const { view } = panel({ changed: () => saveOk }), e = view.elements;
  assert.equal(e.status.getAttribute('aria-expanded'), 'false');
  assert.equal(e.status.getAttribute('aria-controls'), 'details');
  assert.equal(e.helpToggle.getAttribute('aria-controls'), 'help');
  assert.equal(e.settingsStatus.getAttribute('data-state'), 'idle');
  view.status('Exporting…', 'working', false);
  assert.equal(e.status.parentNode.getAttribute('data-state'), 'working');
  assert.equal(e.details.getAttribute('data-state'), 'working');
  view.status('Failure\nDetails', 'error', false);
  assert.equal(e.details.getAttribute('data-state'), 'error');
  assert.equal(e.status.getAttribute('aria-expanded'), 'true');
  view.reportStatus('Report copied. Paste it with Ctrl+V.');
  assert.equal(e.reportStatus.getAttribute('data-state'), 'success');
  view.reportStatus('Report not copied: Busy');
  assert.equal(e.reportStatus.getAttribute('data-state'), 'error');
  e.expandPx.value = '14'; await e.expandPx.fire('input');
  assert.equal(e.settingsStatus.getAttribute('data-state'), 'editing');
  await e.expandPx.fire('change');
  assert.equal(e.settingsStatus.getAttribute('data-state'), 'saved');
  saveOk = false; e.expandPx.value = '16'; await e.expandPx.fire('change');
  assert.equal(e.settingsStatus.getAttribute('data-state'), 'error');
  const css = require('../plugin/ui/styles.js');
  assert.match(css, /\[data-state="working"\]/);
  assert.match(css, /\.pt-small\[aria-disabled="true"\]:hover/);
  view.dispose();
});
test('UXP CSS compliance, strict R=G=B neutral monochrome and keyboard focus rings', () => {
  const css = require('../plugin/ui/styles.js');
  assert.doesNotMatch(css, /\.pt-control:focus\s*\{/);
  assert.doesNotMatch(css, /transition\s*:|@keyframes|animation\s*:|text-transform\s*:|display\s*:\s*grid|oklch\s*\(/i);
  assert.doesNotMatch(css, /\bfont\s*:/);
  assert.match(css, /\.pt-control\[data-keyboard-focus="true"\]:focus\s*\{[^}]*outline:/);
  assert.match(css, /input\[type="number"\]:focus-visible/);
  assert.match(css, /#photoshoptool sp-picker\s*\{[^}]*width\s*:/);
  assert.match(css, /#photoshoptool sp-popover\s*\{/);
  assert.match(css, /#photoshoptool sp-menu\s*\{/);
  // Verify every neutral surface/border/text hex in .pt-dark and .pt-light has R=G=B channels.
  const themeBlocks = css.match(/#photoshoptool\.pt-(?:dark|light)\s*\{[^}]+\}/g) || [];
  assert.equal(themeBlocks.length, 2);
  for (const block of themeBlocks) {
    for (const [, name, hex] of block.matchAll(/--(bg|fg|muted|border|hover|hover-border|active|surface|raised|primary|primary-hover|primary-border|status-bg|tile-border|field|uxp-host-[a-z-]+)\s*:\s*#([0-9a-fA-F]{6})/g)) {
      assert.equal(hex.slice(0, 2).toLowerCase(), hex.slice(2, 4).toLowerCase(), name + ' R!=G #' + hex);
      assert.equal(hex.slice(2, 4).toLowerCase(), hex.slice(4, 6).toLowerCase(), name + ' G!=B #' + hex);
    }
  }
  const { view } = panel();
  const settingsStyle = view.elements['photoshoptool-settings'].children.find(n => n.tagName === 'style');
  assert.match(settingsStyle.textContent, /#photoshoptool-settings sp-popover\s*\{/);
  // Modal dialog & sibling chrome must stay strictly bounded with zero uncounted vertical margins
  assert.equal(view.elements.settingsDialog.style.width, '100%');
  assert.equal(view.elements.settingsDialog.style.height, '100%');
  assert.equal(view.elements.settingsDialog.style.overflow, 'hidden');
  assert.match(css, /#photoshoptool \.pt-toolbar\s*\{[^}]*margin:0;/);
  assert.match(css, /#photoshoptool \.pt-settings-tabs\s*\{[^}]*margin:0;/);
  assert.match(css, /#photoshoptool input\[type="number"\],#photoshoptool input\[type="text"\]\s*\{[^}]*margin:0;/);
  view.dispose();
});
test('control semantics use Spectrum radio groups, switch, checkboxes, explicit-width dropdowns and popover color picker', async () => {
  const { view } = panel(), e = view.elements;
  assert.equal(e['group-size'].tagName, 'sp-radio-group');
  assert.equal(e['size-compact'].tagName, 'sp-radio');
  assert.equal(e['group-corners'].tagName, 'sp-radio-group');
  assert.equal(e['group-theme'].tagName, 'sp-radio-group');
  assert.equal(e.pngConflict.tagName, 'sp-radio-group');
  assert.equal(e['appearance-labels'].tagName, 'sp-switch');
  assert.equal(e.srgb.tagName, 'sp-checkbox');
  assert.equal(e['visible-png.export-copy'].tagName, 'sp-checkbox');
  assert.equal(e.appearancePreset.tagName, 'sp-picker');
  assert.equal(e.expandPreset.tagName, 'sp-picker');
  assert.equal(e.accentPopover.tagName, 'sp-popover');
  // Real Adobe UXP sp-picker.value is getter-only; selecting works via selectedIndex or sp-menu-item
  assert.throws(() => { e.appearancePreset.value = 'roomy-labels'; }, TypeError);
  // Radio group keyboard change event works alongside click
  e['group-theme'].selected = 'dark'; await e['group-theme'].fire('change');
  assert.equal(view.appearance().theme, 'dark');
  // Preset picker syncs to Custom on manual edit
  const pickOption = async (picker, val) => {
    const items = picker.children[0].children;
    picker.selectedIndex = items.findIndex(item => item.value === val);
    await picker.fire('change');
  };
  await pickOption(e.appearancePreset, 'roomy-labels');
  assert.equal(view.appearance().size, 'roomy'); assert.equal(view.appearance().labels, true);
  e.buttonSize.value = '70'; await e.buttonSize.fire('change');
  assert.equal(e.appearancePreset.value, 'custom');
  // Expand quick step picker syncs slider/input & reverts to custom
  await pickOption(e.expandPreset, '32');
  assert.equal(e.expandPx.value, '32'); assert.equal(e['slider-expandPx'].value, 32);
  e.expandPx.value = '25'; await e.expandPx.fire('change');
  assert.equal(e.expandPreset.value, 'custom');
  view.dispose();
});
test('accent color picker uses sp-popover, Escape order, editable hex input and reset to monochrome', async () => {
  const { view } = panel(), e = view.elements;
  await e.settings.fire('click');
  await e.accentSwatch.fire('click');
  assert.equal(e.accentPopover.hidden, false); assert.equal(e.accentPopover.getAttribute('open'), '');
  // Escape dismisses accent popover before closing settings dialog
  await e.settingsDialog.fire('keydown', { key: 'Escape' });
  assert.equal(e.accentPopover.hidden, true); assert.equal(view.settingsOpen(), true);
  await e.accentSwatch.fire('click');
  await e['swatch-3'].fire('click'); // Silver #BDBDBD
  assert.equal(view.appearance().accentColor, '#BDBDBD');
  assert.match(e.sizing.textContent, /--accent:#BDBDBD;/);
  assert.equal(e.accentPopover.hidden, true);
  // Invalid partial hex marks aria-invalid without corrupting stored color
  e.accentColor.value = '#12'; await e.accentColor.fire('input');
  assert.equal(e.accentColor.getAttribute('aria-invalid'), 'true');
  await e['reset-accentColor'].fire('click');
  assert.equal(view.appearance().accentColor, undefined);
  assert.equal(e.accentColor.value, ''); assert.equal(e.accentColor.getAttribute('aria-invalid'), null);
  view.dispose();
});
test('Paste / Import snapshot validates data, applies live, promotes local defaults and restores factory defaults', async () => {
  const f = mainFixture(); f.setup.panels.relayPanel.create(f.root);
  await find(f.root, 'toggleImport').fire('click');
  assert.equal(find(f.root, 'importPanel').hidden, false);
  // Invalid JSON keeps draft and reports error
  find(f.root, 'importSettingsText').value = '{"schema":99}';
  await find(f.root, 'applyImport').fire('click');
  assert.equal(find(f.root, 'importSettingsText').getAttribute('aria-invalid'), 'true');
  assert.match(find(f.root, 'settingsStatus').textContent, /Import invalid/);
  // Valid full settings snapshot promotes local defaults
  const snap = JSON.stringify({
    schema: 1, product: 'Photoshop Tool',
    appearance: { labels: false, size: 'roomy', corners: 'square', theme: 'dark', buttonSize: 54, accentColor: '#10b981' },
    actions: { expandPx: 20, contractPx: 12, smartAreaBlurPercent: 2.5, conflictMode: 'number', srgb: true, compression: 3 },
    visibility: { 'selection.contract': true, 'png.export-only': true },
    order: ['png.copy-only', 'png.export-copy']
  });
  find(f.root, 'importSettingsText').value = snap;
  await find(f.root, 'promoteImportDefault').fire('click');
  assert.equal(find(f.root, 'importPanel').hidden, true);
  assert.equal(find(f.root, 'expandPx').value, '20');
  assert.equal(find(f.root, 'contractPx').value, '12');
  assert.equal(find(f.root, 'selection.contract').hidden, false);
  assert.equal(JSON.parse(f.stored.get('photoshoptool.defaults.v1')).actions.expandPx, 20);
  // Slider reset uses promoted local default (20 px) rather than factory 8 px
  find(f.root, 'expandPx').value = '99'; await find(f.root, 'expandPx').fire('change');
  await find(f.root, 'slider-expandPx').fire('dblclick');
  assert.equal(find(f.root, 'expandPx').value, '20');
  // Copy all settings and Copy defaults write clean JSON
  await find(f.root, 'copyAllSettings').fire('click');
  const copiedAll = f.copied();
  assert.equal(copiedAll.kind, 'settings'); assert.equal(copiedAll.actions.conflictMode, 'number');
  await find(f.root, 'copyDefaultConfig').fire('click');
  assert.equal(f.copied().snapshot, 'local-defaults');
  // Restore factory defaults resets back to built-in 8 px / compact / monochrome
  await find(f.root, 'resetFactoryDefaults').fire('click');
  assert.equal(find(f.root, 'expandPx').value, '8');
  assert.equal(find(f.root, 'accentColor').value, '');
  f.setup.panels.relayPanel.destroy();
});
test('Buttons tab filter, Show all/Defaults recovery and middle-truncated status filenames work cleanly', async () => {
  const { view } = panel(), e = view.elements;
  e.buttonFilter.value = 'contract'; await e.buttonFilter.fire('input');
  assert.equal(e['visible-selection.contract'].parentNode.hidden, false);
  assert.equal(e['visible-png.export-copy'].parentNode.hidden, true);
  await e.buttonFilter.fire('keydown', { key: 'Escape' });
  assert.equal(e.buttonFilter.value, ''); assert.equal(e['visible-png.export-copy'].parentNode.hidden, false);
  await e.showAllTools.fire('click');
  assert.equal(e['selection.contract'].hidden, false); assert.equal(e['png.export-only'].hidden, false);
  await e.resetVisibility.fire('click');
  assert.equal(e['selection.contract'].hidden, true); assert.equal(e['png.export-only'].hidden, true);
  const longName = 'Very_Long_Client_Campaign_Hero_KeyVisual_Master_Retouch_v14 (2).png';
  view.status(longName + '\nSaved in folder', 'success', false);
  assert.ok(e.statusText.textContent.length <= 44);
  assert.ok(e.statusText.textContent.includes('…'));
  assert.ok(e.statusText.textContent.endsWith(' (2).png'));
  assert.match(e.details.textContent, /Very_Long_Client_Campaign_Hero_KeyVisual_Master_Retouch_v14 \(2\)\.png/);
  view.dispose();
});
test('panel dispose removes all owned DOM and slider listeners without leaks', () => {
  const { view } = panel(), e = view.elements;
  view.dispose();
  for (const node of [view.root, e.scroll, e.settingsScroll, e.settingsDialog, e.settings, e.quickLaunch, e.paletteInput, e['tab-view'], e.pngConflict, e['conflict-replace'], e.srgb, e.actionPreset, e.expandPreset, e.contractPreset, e.appearancePreset, e['appearance-labels'], e['group-theme'], e['theme-light'], e.accentSwatch, e.accentColor, e['swatch-0'], e['accentFormat-hex'], e.importVisibilityMode, e.buttonFilter, e.importSettingsText, e.importPanel, e.expandPx, e['slider-expandPx'], e.contractPx, e['slider-contractPx'], e.buttonSize, e['slider-buttonSize'], e.settingsStatus]) {
    for (const [type, list] of Object.entries(node.listeners || {})) assert.equal(list.length, 0, node.getAttribute('id') + ' still has ' + type + ' listener');
  }
});
test('stale radioGroup and dropdownControl click dedup never swallows later keyboard change after sync', async () => {
  const { view } = panel(), e = view.elements;
  // Click light radio (no follow-up change fires), then Reset appearance syncs back to dark -> keyboard change back to light must work
  await e['theme-light'].fire('click');
  assert.equal(view.appearance().theme, 'light');
  await e.resetAppearance.fire('click');
  assert.equal(view.appearance().theme, 'host');
  e['group-theme'].selected = 'light';
  await e['group-theme'].fire('change', { target: e['theme-light'] });
  assert.equal(view.appearance().theme, 'light');
  // Dropdown: click 16 px menu item (no follow-up change), then Reset actions syncs back to 8 px -> keyboard change back to 16 px must work
  const menuItems = e.expandPreset.children[0].children;
  const item16 = menuItems.find(item => item.value === '16');
  const idx16 = menuItems.indexOf(item16);
  await item16.fire('click');
  assert.equal(e.expandPx.value, '16');
  await e.resetActions.fire('click');
  assert.equal(e.expandPx.value, '8');
  e.expandPreset.selectedIndex = idx16;
  await e.expandPreset.fire('change', { target: item16 });
  assert.equal(e.expandPx.value, '16');
  view.dispose();
});
test('failed import leaves the UI, storage and custom defaults untouched and keeps the paste available', async t => {
  const f = mainFixture({ selectionSave: true }); f.setup.panels.relayPanel.create(f.root);
  t.after(() => f.setup.panels.relayPanel.destroy());
  const get = id => find(f.root, id);
  await get('settings').fire('click'); await get('tab-view').fire('click'); await get('toggleImport').fire('click');
  const before = new Map(f.stored);
  const text = JSON.stringify({ appearance: { labels: false, reduceMotion: true }, actions: { expandPx: 27 },
    visibility: { 'png.proof': true }, order: ['png.proof', 'png.export-copy'] });
  get('importSettingsText').value = text; await get('importSettingsText').fire('input');
  await get('promoteImportDefault').fire('click');
  assert.deepEqual(f.stored, before); assert.equal(get('importSettingsText').value, text); assert.equal(get('importPanel').hidden, false);
  assert.match(get('settingsStatus').textContent, /previous settings retained/);
  assert.equal(get('reduceMotion').checked, false); assert.equal(get('png.proof').hidden, true); assert.equal(get('expandPx').value, '8');
  assert.equal(get('png.export-copy').getAttribute('aria-keyshortcuts'), 'Alt+1');
});

test('Copy all settings → Import → reload preserves order, neutral tone, motion, proof edge and every visibility flag', async t => {
  const source = mainFixture(); source.setup.panels.relayPanel.create(source.root);
  const use = (f, id) => find(f.root, id);
  const apply = async (f, settings) => {
    await use(f, 'toggleImport').fire('click'); use(f, 'importSettingsText').value = JSON.stringify(settings);
    await use(f, 'applyImport').fire('click'); assert.equal(use(f, 'importPanel').hidden, true);
  };
  await apply(source, { appearance: { theme: 'dark', accentColor: '#3b82f6', reduceMotion: true, buttonSize: 64 },
    actions: { proofEdgePx: 2048, conflictMode: 'number', compression: 0 }, visibility: { 'png.proof': true, 'png.export-copy': false }, order: ['png.proof'] });
  await use(source, 'copyAllSettings').fire('click');
  const payload = source.copied();
  assert.equal(payload.persistence, 'saved'); assert.equal(payload.appearance.accentColor, '#7B7B7B');
  assert.equal(payload.appearance.reduceMotion, true); assert.deepEqual(payload.order, ['png.proof']);
  assert.equal(Object.keys(payload.visibility).length, registry.list().length); assert.equal(payload.actions.compression, 0);
  assert.equal(payload.units.proofEdgePx, 'px'); assert.equal(payload.actions.proofEdgePx, 2048);
  assert.deepEqual(Object.keys(payload).sort(), ['product', 'version', 'kind', 'scope', 'schema', 'snapshot', 'persistence', 'appearance', 'order', 'visibility', 'units', 'actions'].sort());
  const second = mainFixture(); second.setup.panels.relayPanel.create(second.root);
  await apply(second, payload);
  const loaded = mainFixture({ stored: Object.fromEntries(second.stored) }); loaded.setup.panels.relayPanel.create(loaded.root);
  t.after(() => { for (const f of [source, second, loaded]) f.setup.panels.relayPanel.destroy(); });
  assert.equal(use(loaded, 'png.proof').getAttribute('aria-keyshortcuts'), 'Alt+1');
  assert.equal(use(loaded, 'png.export-copy').hidden, true); assert.equal(use(loaded, 'reduceMotion').checked, true);
  assert.equal(use(loaded, 'proofEdgePx').value, '2048'); assert.equal(use(loaded, 'buttonSize').value, '64');
  await use(loaded, 'copyAllSettings').fire('click'); assert.deepEqual(loaded.copied(), payload);
});

test('a clipboard write declined with false shows selectable JSON, including the unsaved review size', async t => {
  const f = mainFixture({ decline: true }); f.setup.panels.relayPanel.create(f.root);
  t.after(() => f.setup.panels.relayPanel.destroy());
  const edge = find(f.root, 'proofEdgePx'); edge.value = '1200'; await edge.fire('input');
  await find(f.root, 'copyAllSettings').fire('click');
  const fallback = find(f.root, 'appearanceText'), json = JSON.parse(fallback.value);
  assert.equal(fallback.hidden, false); assert.equal(json.actions.proofEdgePx, 1200); assert.equal(json.persistence, 'unsaved');
  assert.equal(f.stored.has('photoshoptool.proof.v1'), false); assert.equal(f.clipboardWrites(), 1);
  assert.match(find(f.root, 'settingsStatus').textContent, /declined/);
});

test('a failed workflow preset reverts the picker and keeps original slider values', async t => {
  const f = mainFixture({ selectionSave: true }); f.setup.panels.relayPanel.create(f.root);
  t.after(() => f.setup.panels.relayPanel.destroy());
  const picker = find(f.root, 'actionPreset'), before = new Map(f.stored);
  picker.selectedIndex = 2; await picker.fire('change', { target: picker });
  assert.equal(picker.value, 'balanced-replace'); assert.deepEqual(f.stored, before);
  assert.equal(find(f.root, 'expandPx').value, '8'); assert.equal(find(f.root, 'compression').value, '6');
  assert.equal(find(f.root, 'srgb').checked, false); assert.match(find(f.root, 'settingsStatus').textContent, /Not saved/);
});
test('hiding an arranging panel releases the menu guard and exits arrange mode', async t => {
  const f = mainFixture(), panel = f.setup.panels.relayPanel; panel.create(f.root);
  t.after(() => panel.destroy());
  await find(f.root, 'arrange').fire('click');
  await f.setup.commands.stampVisible(); assert.equal(f.stored.has('photoshoptool.lastTool.v1'), false);
  panel.hide(); await f.setup.commands.stampVisible();
  assert.equal(JSON.parse(f.stored.get('photoshoptool.lastTool.v1')), 'layers.stamp-visible');
  panel.show(f.root); assert.equal(find(f.root, 'arrange').getAttribute('aria-pressed'), 'false');
});
