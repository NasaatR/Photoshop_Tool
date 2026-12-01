'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const registry = require('../plugin/tools/index.js');
const { createPanel } = require('../plugin/ui/panel.js');
const { normalizeAppearance, normalizeExport } = require('../plugin/core/preferences.js');
const { normalizeColor, formatColor, contrastRatio, contrastLabel } = require('../plugin/core/color.js');
const { viewportHeight } = require('../plugin/ui/viewport.js');
const { makeDocument } = require('./ui-fixture.cjs');

function panel(overrides = {}) {
  const runs = [];
  const view = createPanel(makeDocument(), registry.list(), normalizeExport(null), normalizeAppearance(null), {}, {
    run: id => runs.push(id), external() {}, report() {}, copyReport() {}, draft() {}, changed() { return true; }, appearance() { return true; }, visibility() { return true; }, ...overrides
  }, '2.5');
  return { view, runs };
}
function find(root, id) { if (root.id === id) return root; for (const child of root.children) { const result = find(child, id); if (result) return result; } return null; }
function mainFixture(storedInit = {}) {
  const doc = makeDocument(), root = doc.createElement('root'), stored = new Map(Object.entries(storedInit));
  let setup;
  const ps = { app: { version: '26.9.0', documents: [], activeDocument: null, preferences: { general: { exportClipboard: true } }, async showAlert() {} }, constants: {}, core: {}, action: {} };
  const uxp = { host: { name: 'Photoshop', version: '26.9.0' }, versions: { uxp: '9.4.0' }, storage: { localFileSystem: { async getFileForSaving() { return null; } } }, entrypoints: { setup(s) { setup = s; } } };
  const navigator = { platform: 'Win32', clipboard: { async writeText() {}, readText() { throw new Error('Unexpected clipboard read'); } } };
  const entry = path.resolve(__dirname, '../plugin/main.js');
  vm.runInNewContext(fs.readFileSync(entry, 'utf8'), {
    document: doc, navigator,
    localStorage: { getItem: k => stored.get(k) || null, setItem: (k, v) => stored.set(k, v), removeItem: k => stored.delete(k) },
    require: id => id === 'photoshop' ? ps : id === 'uxp' ? uxp : require(path.resolve(path.dirname(entry), id))
  });
  return { root, stored, setup };
}

test('color helpers parse HEX, rgb(), hsl(), monochrome and calculate WCAG contrast', () => {
  assert.equal(normalizeColor('#000'), '#000000');
  assert.equal(normalizeColor('3b82f6'), '#3B82F6');
  assert.equal(normalizeColor('rgb(59, 130, 246)'), '#3B82F6');
  assert.equal(normalizeColor('rgb(0 0 0)'), '#000000');
  assert.equal(normalizeColor('rgb(100%, 0%, 50%)'), '#FF0080');
  assert.equal(normalizeColor('rgba(59, 130, 246, 1)'), '#3B82F6');
  assert.equal(normalizeColor('rgba(59, 130, 246, 0.5)'), null);
  assert.equal(normalizeColor('hsl(217, 91%, 60%)'), '#3C83F6');
  assert.equal(normalizeColor('hsl(0deg 0% 0%)'), '#000000');
  assert.equal(normalizeColor('monochrome'), undefined);
  assert.equal(normalizeColor(''), undefined);
  assert.equal(normalizeColor('rgb(256, 0, 0)'), null);
  assert.equal(normalizeColor('hsl(120, 101%, 50%)'), null);
  assert.equal(formatColor('#3B82F6', 'hex'), '#3B82F6');
  assert.equal(formatColor('#3B82F6', 'rgb'), 'rgb(59, 130, 246)');
  assert.equal(formatColor('#3B82F6', 'hsl'), 'hsl(217, 91%, 60%)');
  assert.ok(contrastRatio('#FFFFFF', '#000000') > 20.9);
  assert.match(contrastLabel(undefined, '#2A2A2A'), /Monochrome/);
  assert.match(contrastLabel('#EDEDED', '#2A2A2A'), /AA.*Neutral/);
});

test('Quick Command Palette launches hidden tools, tracks last tool, supports keyboard APG and respects lock states', async () => {
  const { view, runs } = panel(), e = view.elements;
  // Open via "/" keyboard shortcut on root
  await view.root.fire('keydown', { key: '/' });
  assert.equal(e.commandPalette.hidden, false);
  assert.equal(e.quickLaunch.getAttribute('aria-expanded'), 'true');
  assert.equal(e.paletteList.children.length, registry.list().length);
  // Filter to hidden Contract Selection tool and verify active parameter + Hidden meta
  e.paletteInput.value = 'contract'; await e.paletteInput.fire('input');
  assert.equal(e.paletteList.children.length, 1);
  assert.match(e.paletteList.children[0].children[2].textContent, /8 px · Hidden/);
  assert.equal(e.paletteInput.getAttribute('aria-activedescendant'), 'palette-opt-selection.contract');
  await e.paletteInput.fire('keydown', { key: 'Enter' });
  assert.deepEqual(runs, ['selection.contract']);
  assert.equal(e.commandPalette.hidden, true);
  // Reopen via Ctrl+K -> last tool appears first with "Last" badge; Arrow navigation wraps cleanly
  await view.root.fire('keydown', { key: 'k', ctrlKey: true });
  assert.equal(e.commandPalette.hidden, false);
  assert.equal(e.paletteList.children[0].getAttribute('id'), 'palette-opt-selection.contract');
  assert.match(e.paletteList.children[0].children[2].textContent, /^Last · /);
  await e.paletteInput.fire('keydown', { key: 'ArrowDown' });
  assert.notEqual(e.paletteInput.getAttribute('aria-activedescendant'), 'palette-opt-selection.contract');
  await e.paletteInput.fire('keydown', { key: 'Home' });
  assert.equal(e.paletteInput.getAttribute('aria-activedescendant'), 'palette-opt-selection.contract');
  // Empty query returns "No matching tools"
  e.paletteInput.value = 'zzzz-none'; await e.paletteInput.fire('input');
  assert.equal(e.paletteEmpty.hidden, false); assert.equal(e.paletteList.hidden, true);
  await e.paletteInput.fire('keydown', { key: 'Escape' });
  assert.equal(e.commandPalette.hidden, true); assert.equal(e.quickLaunch.focused, true);
  // Blocked when Settings dialog or busy state is active
  await e.settings.fire('click');
  await view.root.fire('keydown', { key: '/' });
  assert.equal(e.commandPalette.hidden, true);
  await e.settingsClose.fire('click');
  await e.quickLaunch.fire('click');
  assert.equal(e.commandPalette.hidden, false);
  view.disable(true);
  assert.equal(e.commandPalette.hidden, true);
  view.disable(false);
  view.dispose();
});

test('Workflow action presets and Contract Quick step apply together, persist across reload and track Custom', async () => {
  const f = mainFixture(); f.setup.panels.relayPanel.create(f.root);
  const preset = find(f.root, 'actionPreset');
  assert.equal(preset.value, 'balanced-replace');
  const pickOption = async (picker, val) => {
    const items = picker.children[0].children;
    picker.selectedIndex = items.findIndex(item => item.value === val);
    await picker.fire('change');
  };
  await pickOption(preset, 'archival-stop');
  assert.equal(find(f.root, 'expandPx').value, '16');
  assert.equal(find(f.root, 'contractPx').value, '16');
  assert.equal(find(f.root, 'contractPreset').value, '16');
  assert.equal(find(f.root, 'smartAreaBlurPercent').value, '0');
  assert.equal(find(f.root, 'compression').value, '0');
  assert.equal(find(f.root, 'pngConflict').selected, 'stop');
  assert.equal(find(f.root, 'srgb').checked, false);
  assert.equal(JSON.parse(f.stored.get('photoshoptool.smartArea.v2')).blurPercent, 0);
  assert.equal(JSON.parse(f.stored.get('pngrelay.settings.v1')).compression, 0);
  assert.equal(JSON.parse(f.stored.get('pngrelay.settings.v1')).overwrite, false);
  // Contract Quick step syncs back to Custom when manual value typed
  await pickOption(find(f.root, 'contractPreset'), '32');
  assert.equal(find(f.root, 'contractPx').value, '32');
  assert.equal(preset.value, 'custom');
  // Reload preserves 0/false action values
  f.setup.panels.relayPanel.destroy();
  const reloaded = mainFixture(Object.fromEntries(f.stored));
  reloaded.setup.panels.relayPanel.create(reloaded.root);
  assert.equal(find(reloaded.root, 'contractPx').value, '32');
  assert.equal(find(reloaded.root, 'smartAreaBlurPercent').value, '0');
  assert.equal(find(reloaded.root, 'compression').value, '0');
  assert.equal(find(reloaded.root, 'pngConflict').selected, 'stop');
  reloaded.setup.panels.relayPanel.destroy();
});

test('Color picker formats (HEX/RGB/HSL), swatch arrow nav, contrast readout and Escape draft revert work', async () => {
  const { view } = panel(), e = view.elements;
  await e.settings.fire('click');
  await e.accentSwatch.fire('click');
  assert.equal(e['swatch-0'].focused, true);
  // Arrow key roving inside swatch grid
  await e['swatch-0'].fire('keydown', { key: 'ArrowRight' });
  assert.equal(e['swatch-1'].focused, true);
  await e['swatch-1'].fire('keydown', { key: 'End' });
  assert.equal(e['swatch-8'].focused, true);
  await e['swatch-8'].fire('keydown', { key: 'Home' });
  assert.equal(e['swatch-0'].focused, true);
  // Format toggle converts displayed color without mutating canonical #RRGGBB state
  e.accentColor.value = 'rgb(59, 130, 246)'; await e.accentColor.fire('change');
  assert.equal(view.appearance().accentColor, '#3B82F6');
  await e['accentFormat-rgb'].fire('click');
  assert.equal(e.accentColor.value, 'rgb(59, 130, 246)');
  await e['accentFormat-hsl'].fire('click');
  assert.equal(e.accentColor.value, 'hsl(217, 91%, 60%)');
  assert.match(e.accentContrast.textContent, /:1 · /);
  // Invalid draft reverts on Escape without closing Settings dialog
  e.accentColor.value = 'rgba(59, 130, 246, 0.5)'; await e.accentColor.fire('input');
  assert.equal(e.accentColor.getAttribute('aria-invalid'), 'true');
  await e.accentColor.fire('keydown', { key: 'Escape' });
  assert.equal(e.accentColor.getAttribute('aria-invalid'), null);
  assert.equal(e.accentColor.value, 'hsl(217, 91%, 60%)');
  assert.equal(view.settingsOpen(), true);
  view.dispose();
});

test('Settings stress: pre-flight import diff, Merge vs Replace, stale conflictMode promotion fix and extreme values', async () => {
  const f = mainFixture(); f.setup.panels.relayPanel.create(f.root);
  await find(f.root, 'settings').fire('click');
  await find(f.root, 'toggleImport').fire('click');
  const txt = find(f.root, 'importSettingsText'), preview = find(f.root, 'importPreview');
  // Live invalid preview
  txt.value = '{"schema":99}'; await txt.fire('input');
  assert.equal(preview.hidden, false); assert.equal(preview.getAttribute('data-state'), 'error');
  // Escape inside importPanel closes importPanel without closing Settings
  await find(f.root, 'importPanel').fire('keydown', { key: 'Escape' });
  assert.equal(find(f.root, 'importPanel').hidden, true);
  assert.equal(find(f.root, 'settingsDialog').open, true);
  // Reopen, paste Numbered local default and promote
  await find(f.root, 'toggleImport').fire('click');
  txt.value = JSON.stringify({
    schema: 1,
    appearance: { labels: false, size: 'compact', corners: 'square', theme: 'dark', buttonSize: 4096, accentColor: 'hsl(160, 84%, 39%)' },
    actions: { expandPx: 500, contractPx: 1, smartAreaBlurPercent: 0, conflictMode: 'number', srgb: false, compression: 0 },
    visibility: { 'selection.contract': true }
  });
  await txt.fire('input');
  assert.equal(preview.getAttribute('data-state'), 'valid');
  assert.match(preview.textContent, /Appearance:/);
  assert.match(preview.textContent, /Actions:/);
  assert.match(preview.textContent, /Buttons \(merge\): 1 change/);
  await find(f.root, 'promoteImportDefault').fire('click');
  assert.equal(find(f.root, 'slider-buttonSize').getAttribute('max'), '4096');
  assert.equal(find(f.root, 'expandPx').value, '500');
  assert.equal(find(f.root, 'contractPx').value, '1');
  assert.equal(find(f.root, 'smartAreaBlurPercent').value, '0');
  assert.equal(find(f.root, 'compression').value, '0');
  assert.equal(find(f.root, 'png.export-only').hidden, true, 'Merge mode must keep unrelated default visibility');
  // Promoting overwrite:true over a previous Numbered local default must clear stale conflictMode:'number'
  await find(f.root, 'toggleImport').fire('click');
  txt.value = JSON.stringify({ schema: 1, actions: { overwrite: true } });
  await find(f.root, 'promoteImportDefault').fire('click');
  assert.equal(find(f.root, 'pngConflict').selected, 'replace');
  assert.equal(JSON.parse(f.stored.get('photoshoptool.defaults.v1')).actions.conflictMode, undefined);
  assert.equal(JSON.parse(f.stored.get('photoshoptool.defaults.v1')).actions.overwrite, true);
  // Double-click slider reset restores promoted 0 default cleanly
  find(f.root, 'smartAreaBlurPercent').value = '55'; await find(f.root, 'smartAreaBlurPercent').fire('change');
  await find(f.root, 'slider-smartAreaBlurPercent').fire('dblclick');
  assert.equal(find(f.root, 'smartAreaBlurPercent').value, '0');
  // Out-of-bounds extreme inputs preserve draft & reject save without breaking valid state
  for (const [id, badVal] of [['buttonSize', '35'], ['buttonSize', '4097'], ['expandPx', '0'], ['expandPx', '501'], ['smartAreaBlurPercent', '-0.1'], ['smartAreaBlurPercent', '100.1'], ['compression', '10'], ['compression', '2.5']]) {
    find(f.root, id).value = badVal; await find(f.root, id).fire('change');
    assert.equal(find(f.root, id).getAttribute('aria-invalid'), 'true', id + '=' + badVal);
    assert.match(find(f.root, 'settingsStatus').textContent, /Not saved/);
  }
  f.setup.panels.relayPanel.destroy();
});

test('Keyboard focus rings, single-write radio selection and narrow responsive CSS/viewport rules hold', async () => {
  let appearanceWrites = 0;
  const { view } = panel({ appearance() { appearanceWrites++; return true; } }), e = view.elements;
  // Click followed by Spectrum change event on radio must not trigger duplicate persistence writes
  await e['theme-dark'].fire('click');
  e['group-theme'].selected = 'dark'; await e['group-theme'].fire('change');
  assert.equal(appearanceWrites, 1);
  // Keyboard focus tracking on Spectrum controls & settingsStatus
  await view.root.ownerDocument.fire('keydown', { key: 'Tab' });
  await e['slider-expandPx'].fire('focus');
  assert.equal(e['slider-expandPx'].getAttribute('data-keyboard-focus'), 'true');
  await e.settingsStatus.fire('focus');
  assert.equal(e.settingsStatus.getAttribute('data-keyboard-focus'), 'true');
  await view.root.ownerDocument.fire('mousedown');
  assert.equal(e['slider-expandPx'].getAttribute('data-keyboard-focus'), null);
  // CSS compliance & narrow responsive rules
  const css = require('../plugin/ui/styles.js');
  assert.match(css, /sp-slider\[data-keyboard-focus="true"\]:focus/);
  assert.match(css, /\.pt-inline-control\s*\{[^}]*flex-wrap:wrap/);
  assert.match(css, /\.pt-color-row\s*\{[^}]*flex-wrap:wrap/);
  assert.match(css, /\.pt-filter-row\s*\{[^}]*flex-wrap:wrap/);
  assert.match(css, /#photoshoptool sp-popover\s*\{[^}]*max-width:268px/);
  assert.doesNotMatch(css, /transition\s*:|@keyframes|animation\s*:|text-transform\s*:|display\s*:\s*grid|\bfont\s*:/i);
  // Narrow/minimum panel (176x96) and minimum settings dialog (300x260) viewport math remain positive
  assert.equal(viewportHeight(96, 19, 29), 32);
  assert.equal(viewportHeight(260, 44, 38), 162);
  view.dispose();
});
