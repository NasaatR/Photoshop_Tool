'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { makeDocument } = require('./ui-fixture.cjs');
const { shortcut } = require('../plugin/ui/shortcuts.js');
const { createPanel } = require('../plugin/ui/panel.js');
const { createMotion } = require('../plugin/ui/motion.js');
const { createSettingsWindow } = require('../plugin/ui/settings-window.js');
const { createPreferences, normalizeExport, normalizeHexColor, FACTORY_APPEARANCE, FACTORY_ACTIONS } = require('../plugin/core/preferences.js');
const { parseSettingsImport, settingsSnapshot } = require('../plugin/core/appearance-snapshot.js');
const registry = require('../plugin/tools/index.js');
const product = require('../plugin/product.json');

function panel(settings = {}) {
  const doc = makeDocument(), runs = [], changes = [], tools = registry.list();
  const view = createPanel(doc, tools, normalizeExport(null), { ...FACTORY_APPEARANCE }, {}, {
    run: id => runs.push(id), draft() {}, changed(scope) { changes.push(scope); return true; },
    appearance() { changes.push('appearance'); return true; }, visibility: () => true, order: () => true,
    ...settings
  }, product.displayVersion);
  return { doc, view, e: view.elements, runs, changes };
}
function assertNeutral(text) {
  assert.doesNotMatch(text, /border-(left|inline-start)|borderLeft|\b(?:blue|red|lime|green|purple|yellow|orange|cyan)\b/i);
  let count = 0;
  for (const [, hex] of text.matchAll(/#([\da-f]{3,8})\b/gi)) {
    const n = hex.length < 5 ? 1 : 2;
    assert.equal(hex.slice(0, n), hex.slice(n, 2 * n), hex);
    assert.equal(hex.slice(0, n), hex.slice(2 * n, 3 * n), hex); count++;
  }
  for (const [, r, g, b] of text.matchAll(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/gi)) {
    assert.equal(r, g); assert.equal(g, b); count++;
  }
  return count;
}

test('light, dark, host, feedback colors and dynamic styles stay monochrome with no left rule', async t => {
  const css = require('../plugin/ui/styles.js'); assert.ok(assertNeutral(css) > 40);
  assert.match(css, /prefers-color-scheme:lightest/);
  const { view, e } = panel(); t.after(() => view.dispose());
  for (const theme of ['light', 'dark', 'host']) {
    await e['theme-' + theme].fire('click');
    for (const value of ['#ff5500', 'rgb(20, 220, 95)', 'hsl(240, 100%, 50%)', '#101010', '#F8F8F8']) {
      e.accentColor.value = value; await e.accentColor.fire('input'); await e.accentColor.fire('change');
      assert.equal(view.appearance().accentColor, normalizeHexColor(value));
      assert.ok(assertNeutral(e.sizing.textContent) >= 1);
      assert.ok(assertNeutral(e.settingsSizing.textContent) >= 1);
    }
    for (const state of ['working', 'success', 'error', 'ready']) view.status(state, state);
  }
  assert.equal(normalizeHexColor('#3b82f6'), '#7B7B7B');
  assert.equal(normalizeHexColor('#808080'), '#808080');
});

test('physical key codes win over the localized key with safe fallback and AltGr/IME protection', () => {
  for (const key of ['k', 'л']) assert.equal(shortcut({ code: 'KeyK', key, ctrlKey: true }), 'palette');
  assert.equal(shortcut({ key: 'л', metaKey: true }), 'palette');
  assert.equal(shortcut({ key: 'б', ctrlKey: true }), 'settings');
  assert.equal(shortcut({ code: 'KeyZ', key: 'л', ctrlKey: true }), null);
  assert.equal(shortcut({ code: 'NumpadEnter', altKey: true }), 'repeat');
  const doc = makeDocument(), nested = doc.createElement('sp-slider').appendChild(doc.createElement('span'));
  for (const extra of [{ keyCode: 229 }, { repeat: true }, { isComposing: true }, { ctrlKey: true }, { shiftKey: true },
    { target: nested }, { target: doc.createElement('textarea') }, { target: { isContentEditable: true } }, { defaultPrevented: true }]) {
    assert.equal(shortcut({ code: 'Digit1', altKey: true, ...extra }), null);
  }
});

test('Alt+digits follow current visible order, including after import, and stop while modal, arranging or busy', async t => {
  const { view, e, runs } = panel(); t.after(() => view.dispose());
  const first = () => view.root.fire('keydown', { code: 'Digit1', altKey: true });
  await first();
  e['visible-png.export-copy'].checked = false; await e['visible-png.export-copy'].fire('change');
  await first(); assert.equal(e['png.copy-only'].getAttribute('aria-keyshortcuts'), 'Alt+1');
  await e.settings.fire('click'); await first();
  await e.toggleImport.fire('click'); e.importSettingsText.value = JSON.stringify({ order: ['png.proof'], visibility: { 'png.proof': true } });
  await e.applyImport.fire('click'); await e.settingsClose.fire('click'); await first();
  assert.equal(e['png.proof'].getAttribute('aria-keyshortcuts'), 'Alt+1');
  await e.arrange.fire('click'); await first(); await e.arrangeDone.fire('click');
  view.disable(true); await first(); view.disable(false);
  assert.deepEqual(runs, ['png.export-copy', 'png.copy-only', 'png.proof']);
});

test('Quick Launch accepts Russian actions, a decimal comma, and copy typed with a Russian keyboard', async t => {
  const { view, e, runs, changes } = panel(); t.after(() => view.dispose());
  for (const [query, id] of [['превью 1200', 'png.proof'], ['область 12,5', 'png.selection-smart'], ['сжать 6', 'selection.contract'], ['сщзн', 'png.copy-only']]) {
    await view.root.fire('keydown', { code: 'KeyK', ctrlKey: true, key: 'л' });
    e.paletteInput.value = query; await e.paletteInput.fire('input');
    const before = runs.length;
    await e.paletteInput.fire('keydown', { code: 'Enter', isComposing: true }); assert.equal(runs.length, before);
    await e.paletteInput.fire('keydown', { code: 'NumpadEnter' });
    assert.equal(runs.at(-1), id, query);
  }
  assert.equal(e.proofEdgePx.value, '1200'); assert.equal(e.smartAreaBlurPercent.value, '12.5'); assert.equal(e.contractPx.value, '6');
  assert.deepEqual(changes, ['proof', 'smart', 'contract']);
  await view.root.fire('keydown', { code: 'Slash', key: '.' });
  e.paletteInput.value = 'превью 9000'; await e.paletteInput.fire('input');
  await e.paletteInput.fire('keydown', { key: 'Enter' }); assert.equal(runs.length, 4);
  assert.equal(e.paletteError.hidden, false); assert.equal(e.proofEdgePx.value, '1200');
});

test('all six numeric controls reset once for a click pair plus dblclick and ignore stale Spectrum change', async t => {
  const { view, e, changes } = panel(); t.after(() => view.dispose());
  for (const [key, start, target] of [['buttonSize', 72, 40], ['smartAreaBlurPercent', 15, 5], ['compression', 0, 6],
    ['expandPx', 33, 8], ['contractPx', 96, 8], ['proofEdgePx', 6500, 1600]]) {
    const slider = e['slider-' + key];
    slider.value = start; await slider.fire('input');
    assert.equal(e[key].value, String(start));
    const count = changes.length;
    await slider.fire('click', { detail: 2 }); await slider.fire('dblclick');
    slider.value = start; await slider.fire('change');
    assert.equal(changes.length, count + 1, key); assert.equal(e[key].value, String(target)); assert.equal(slider.value, target);
    await slider.fire('pointerdown'); slider.value = start; await slider.fire('change');
    assert.equal(e[key].value, String(start)); assert.equal(changes.length, count + 2, key);
  }
});

test('panel uses positive scroll heights and fits 1–4 columns across short, narrow and wide layouts', async t => {
  const { view, doc, e } = panel(); t.after(() => view.dispose());
  const host = doc.createElement('host'); host.appendChild(view.root);
  for (const [width, height, main, compact] of [[176, 96, 1, 2], [240, 320, 2, 3], [272, 480, 3, 4], [360, 460, 4, 4], [1050, 800, 4, 4]]) {
    host.clientHeight = height; host.clientWidth = width; view.mount(host);
    assert.equal(view.root.getAttribute('data-columns'), String(main));
    assert.equal(view.root.getAttribute('data-layer-columns'), String(compact));
    assert.equal(view.root.getAttribute('data-short'), String(height < 175));
    assert.equal(view.root.getAttribute('data-narrow'), String(width < 254));
    assert.equal(e.toolHeading.textContent, width < 220 ? 'TOOLS' : 'QUICK TOOLS');
    assert.ok(parseInt(e.scroll.style.height, 10) > 0);
  }
  host.clientWidth = 240; view.mount(host); await e.labels.fire('click');
  assert.equal(view.root.getAttribute('data-columns'), '4');
  host.clientWidth = 0; host.rect = { width: 176, height: 96 }; view.mount(host);
  view.status('Working…', 'working'); assert.equal(e.toolHeading.textContent, 'BUSY');
  assert.equal(view.root.getAttribute('data-columns'), '3');
  view.dismissHints(); assert.equal(e.scroll.style.height, '');
});

test('settings preserve the scroll offset of each tab independently', async t => {
  const { view, e } = panel(); t.after(() => view.dispose());
  await e.settings.fire('click'); await e['tab-view'].fire('click'); e.settingsScroll.scrollTop = 137;
  await e['tab-tools'].fire('click'); e.settingsScroll.scrollTop = 84;
  await e['tab-view'].fire('click'); assert.equal(e.settingsScroll.scrollTop, 137);
  await e['tab-tools'].fire('click'); assert.equal(e.settingsScroll.scrollTop, 84);
});

test('micro-animations share one short timer and restore opacity on reduce motion, hide and destroy', async () => {
  const queue = new Map(); let seq = 0;
  const timers = { set(fn) { queue.set(++seq, fn); return seq; }, clear(id) { queue.delete(id); } };
  const motion = createMotion(timers), node = { style: { opacity: '0.9' } }, other = { style: {} };
  motion.fade(node); motion.fade(other); motion.fade(node);
  for (let i = 0; i < 5; i++) {
    assert.equal(queue.size, 1);
    const [id, fn] = queue.entries().next().value; queue.delete(id); fn();
  }
  assert.equal(node.style.opacity, '0.9'); assert.equal(other.style.opacity, ''); assert.equal(queue.size, 0);
  motion.fade(node); motion.enable(false); motion.fade(other); assert.equal(queue.size, 0);
  motion.enable(true); motion.fade(node); motion.destroy(); assert.equal(queue.size, 0);
  const { view, e } = panel({ motionTimers: timers });
  await e.quickLaunch.fire('click'); assert.equal(queue.size, 1); view.dismissHints(); assert.equal(queue.size, 0);
  e.reduceMotion.checked = true; await e.reduceMotion.fire('change'); view.status('Working…', 'working');
  assert.equal(queue.size, 0); view.dispose();
});

test('modal setup errors cannot leave an unhandled native rejection or a stuck gear', async () => {
  const d = makeDocument(), dialog = d.createElement('dialog'), content = d.createElement('div'), trigger = d.createElement('button');
  dialog.uxpShowModal = () => Promise.reject(new Error('later native rejection'));
  const errors = [];
  const win = createSettingsWindow(dialog, content, trigger, { mount() { throw new Error('layout'); }, report() {}, destroy() {} }, { error: e => errors.push(e.message) });
  win.open(); await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(errors, ['layout']); assert.equal(win.isOpen(), false);
  assert.equal(trigger.getAttribute('aria-expanded'), 'false'); assert.equal(content.hidden, true); win.destroy();
});

test('snapshot rejects invalid values before application and preserves omitted settings in manual patches', () => {
  const current = { ...FACTORY_APPEARANCE, buttonSize: 64, reduceMotion: true };
  for (const value of [{ visibility: { constructor: true } }, { visibility: { 'png.proof': 1 } }, { actions: [] },
    { order: ['png.proof', 'png.proof'] }, { appearance: { reduceMotion: 1 } }, { actions: { proofEdgePx: 20 } },
    { actions: { expandPx: 4 }, units: { expandPx: 'cm' } }, { actions: { conflictMode: 'number', overwrite: true } },
    { appearance: { labels: 'false' } }, { order: ['constructor'] }, { theme: 'dark', extra: 'x'.repeat(65536) }]) {
    assert.throws(() => parseSettingsImport(JSON.stringify(value)));
  }
  const patch = parseSettingsImport('{"theme":"light"}', product.name, current);
  assert.equal(patch.appearance.buttonSize, 64); assert.equal(patch.appearance.reduceMotion, true);
  const clean = settingsSnapshot(product, { appearance: FACTORY_APPEARANCE, actions: FACTORY_ACTIONS, order: [], visibility: {}, state: 'saved' });
  assert.deepEqual(clean.order, []); assert.deepEqual(clean.visibility, {});
  const reset = parseSettingsImport(JSON.stringify(clean), product.name, current);
  assert.equal(reset.appearance.buttonSize, undefined); assert.equal(reset.appearance.reduceMotion, undefined);
});

test('settings journal restores exact previous bytes and removes newly created keys on a last-write failure', () => {
  const store = new Map([['pngrelay.appearance.v1', '{ "schema": 1, "theme": "dark" }'], ['unrelated', 'leave alone']]);
  const before = new Map(store), calls = [];
  const prefs = createPreferences({ getItem: k => store.get(k) ?? null, removeItem: k => store.delete(k), setItem(k, v) {
    calls.push(k); if (k === 'photoshoptool.defaults.v1') throw new Error('quota'); store.set(k, v);
  } });
  assert.throws(() => prefs.importSettings({ appearance: FACTORY_APPEARANCE, actions: FACTORY_ACTIONS, visibility: { 'png.proof': true }, order: ['png.proof'],
    defaults: { appearance: FACTORY_APPEARANCE, actions: FACTORY_ACTIONS } }), /previous settings retained/);
  assert.deepEqual(store, before); assert.ok(calls.length >= 8);
});

test('journal fails before writes if a read fails and reports an incomplete rollback distinctly', () => {
  let writes = 0;
  const prefs = createPreferences({ getItem() { throw new Error('offline'); }, setItem() { writes++; } });
  assert.throws(() => prefs.importSettings({ actions: FACTORY_ACTIONS })); assert.equal(writes, 0);
  const bad = createPreferences({ getItem: () => null, setItem() { if (++writes >= 2) throw new Error('quota'); } });
  assert.throws(() => bad.importSettings({ appearance: FACTORY_APPEARANCE, order: [] }), e => /incomplete/.test(e.message) && e.cause.message === 'quota' && e.cleanupError.message === 'quota');
});

test('Buttons accepts multiple Russian search terms and Escape clears the filter', async t => {
  const { view, e } = panel(); t.after(() => view.dispose());
  await e.settings.fire('click'); await e['tab-tools'].fire('click');
  e.buttonFilter.value = 'слой вписать'; await e.buttonFilter.fire('input');
  assert.equal(e['visible-layers.fit-current'].parentNode.hidden, false);
  assert.equal(e['visible-layers.fill-current'].parentNode.hidden, true);
  await e.buttonFilter.fire('keydown', { key: 'Escape' });
  assert.equal(e.buttonFilter.value, ''); assert.equal(e['visible-layers.fill-current'].parentNode.hidden, false);
});

test('stale persisted lastTool opens Quick Launch safely and Alt+digit works without event.code', async t => {
  assert.equal(shortcut({ key: '3', altKey: true }), 3);
  const { view, doc, e, runs } = panel(); t.after(() => view.dispose());
  view.setLastTool('legacy.removed-tool');
  await view.root.fire('keydown', { code: 'Enter', altKey: true });
  assert.equal(runs.length, 0);
  assert.equal(e.commandPalette.hidden, false);
  await e.paletteInput.fire('keydown', { key: 'Escape' });
  const host = doc.createElement('host'); host.appendChild(view.root);
  host.clientHeight = 96; host.clientWidth = 16; view.mount(host);
  assert.equal(view.root.getAttribute('data-columns'), null);
});

test('committing a partial PNG action import without compression clears the unsaved png scope', async t => {
  const { view, e } = panel({
    importSettings() { return {}; }
  });
  t.after(() => view.dispose());
  e.compression.value = '4'; await e.compression.fire('input');
  assert.equal(view.settingsExport().state, 'preview');
  await e.settings.fire('click'); await e['tab-view'].fire('click'); await e.toggleImport.fire('click');
  e.importSettingsText.value = JSON.stringify({ actions: { srgb: true } });
  await e.applyImport.fire('click');
  assert.equal(view.settingsExport().state, 'saved');
});
