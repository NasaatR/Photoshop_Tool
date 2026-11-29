'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const registry = require('../plugin/tools/index.js');
const { createPanel } = require('../plugin/ui/panel.js');
const { createTooltips } = require('../plugin/ui/tooltips.js');
const { normalizeAppearance, normalizeExport } = require('../plugin/core/preferences.js');
const { contrastRatio } = require('../plugin/core/color.js');
const css = require('../plugin/ui/styles.js');
const { makeDocument, Element } = require('./ui-fixture.cjs');

function find(root, id) { if (root.id === id) return root; for (const child of root.children) { const hit = find(child, id); if (hit) return hit; } return null; }

function panel(overrides = {}) {
  const runs = [];
  const doc = makeDocument();
  doc.defaultView = new Element('window', doc);
  const view = createPanel(doc, registry.list(), normalizeExport(null), normalizeAppearance(null), {}, {
    run: id => runs.push(id), external() {}, report() {}, copyReport() {}, draft() {}, changed() { return true; }, appearance() { return true; }, visibility() { return true; }, ...overrides
  }, '2.6');
  return { doc, view, runs };
}

function parseThemeVars(block) {
  const vars = {};
  for (const [, name, hex] of block.matchAll(/--([a-z-]+)\s*:\s*#([0-9a-fA-F]{6})/g)) {
    vars[name] = '#' + hex.toUpperCase();
  }
  return vars;
}

test('WCAG 2.2 AA contrast: all neutral R=G=B surfaces, text, status tones and UI control borders pass in Dark and Light', () => {
  const themeBlocks = css.match(/#photoshoptool\.pt-(?:dark|light)\s*\{[^}]+\}/g) || [];
  assert.equal(themeBlocks.length, 2);
  for (const block of themeBlocks) {
    const t = parseThemeVars(block);
    // Strict R=G=B neutral monochrome across all non-semantic tokens (including control-border)
    for (const key of ['bg', 'fg', 'muted', 'border', 'control-border', 'hover', 'hover-border', 'active', 'surface', 'raised', 'primary', 'primary-hover', 'primary-border', 'status-bg', 'tile-border', 'field']) {
      const hex = t[key];
      assert.ok(hex, 'missing token ' + key);
      assert.equal(hex.slice(1, 3), hex.slice(3, 5), key + ' R!=G ' + hex);
      assert.equal(hex.slice(3, 5), hex.slice(5, 7), key + ' G!=B ' + hex);
    }
    // WCAG 1.4.3 text >= 4.5:1
    for (const bgKey of ['bg', 'surface', 'raised', 'primary', 'hover', 'field', 'status-bg']) {
      assert.ok(contrastRatio(t.fg, t[bgKey]) >= 4.5, 'fg on ' + bgKey);
      assert.ok(contrastRatio(t.muted, t[bgKey]) >= 4.5, 'muted on ' + bgKey + ' (' + contrastRatio(t.muted, t[bgKey]).toFixed(2) + ')');
    }
    assert.ok(contrastRatio(t.working, t['status-bg']) >= 4.5, 'working on status-bg');
    assert.ok(contrastRatio(t.success, t.bg) >= 4.5, 'success on bg');
    assert.ok(contrastRatio(t.error, t['error-bg']) >= 4.5, 'error on error-bg');
    // WCAG 1.4.11 UI components & borders >= 3.0:1
    assert.ok(contrastRatio(t['control-border'], t.bg) >= 3.0, 'control-border on bg');
    assert.ok(contrastRatio(t['control-border'], t.surface) >= 3.0, 'control-border on surface');
    assert.ok(contrastRatio(t['primary-border'], t.bg) >= 3.0, 'primary-border on bg');
    assert.ok(contrastRatio(t['hover-border'], t.bg) >= 3.0, 'hover-border on bg');
  }
  assert.match(css, /\.pt-scroll\[data-keyboard-focus="true"\]:focus\s*\{[^}]*--focus-ring/);
  assert.match(css, /\.pt-palette-item\[data-active="true"\] \.pt-palette-meta\s*\{color:var\(--fg\);\}/);
  assert.match(css, /\.pt-value-row\s*\{[^}]*flex-wrap:wrap/);
});

test('Low-contrast custom accent keeps user accent color while falling back --focus-ring to >= 3:1 theme fg', async () => {
  const { view } = panel(), e = view.elements;
  await e['theme-light'].fire('click');
  await e['swatch-1'].fire('click'); // #EDEDED on #EEEEEE Light theme = 1.01:1
  assert.equal(view.appearance().accentColor, '#EDEDED');
  assert.match(e.sizing.textContent, /--accent:#EDEDED;/);
  assert.match(e.sizing.textContent, /--focus-ring:#222222;/);
  assert.match(e.settingsSizing.textContent, /--focus-ring:#222222;/);
  // High-contrast accent uses accent itself for focus ring
  await e['theme-dark'].fire('click');
  await e['swatch-3'].fire('click'); // #3B82F6 on #222222 Dark theme = 4.33:1
  assert.match(e.sizing.textContent, /--accent:#3B82F6;/);
  assert.doesNotMatch(e.sizing.textContent, /--focus-ring:/);
  view.dispose();
});

test('Keyboard APG, focus visibility on scroll/palette/settings/arrange, and outside popover dismissal work cleanly', async () => {
  const { doc, view } = panel(), e = view.elements;
  // Scroll containers get visible ring only on keyboard focus
  await doc.fire('keydown', { key: 'Tab' });
  await e.scroll.fire('focus');
  assert.equal(e.scroll.getAttribute('data-keyboard-focus'), 'true');
  await e.settingsScroll.fire('focus');
  assert.equal(e.settingsScroll.getAttribute('data-keyboard-focus'), 'true');
  await doc.fire('mousedown');
  assert.equal(e.scroll.getAttribute('data-keyboard-focus'), null);

  // Settings dialog ARIA + initial focus without triggering tab tooltips
  assert.equal(e.settingsDialog.getAttribute('role'), 'dialog');
  assert.equal(e.settingsDialog.getAttribute('aria-modal'), 'true');
  await e.settings.fire('click');
  assert.equal(e.settingsDialog.focused, true);
  assert.equal(find(e['photoshoptool-settings'], 'settings-tooltip').hidden, true);

  // Accent popover closes on outside mousedown or outside focusin; swatch clears invalid accent draft
  e.accentColor.value = 'bad-color'; await e.accentColor.fire('input');
  assert.equal(e.accentColor.getAttribute('aria-invalid'), 'true');
  await e.accentSwatch.fire('click');
  assert.equal(e.accentPopover.hidden, false);
  await e['photoshoptool-settings'].fire('mousedown', { target: e.copyAppearance });
  assert.equal(e.accentPopover.hidden, true);
  await e.accentSwatch.fire('click');
  await e['photoshoptool-settings'].fire('focusin', { target: e.buttonSize });
  assert.equal(e.accentPopover.hidden, true);
  await e.accentSwatch.fire('click');
  await e['swatch-3'].fire('click');
  assert.equal(e.accentColor.getAttribute('aria-invalid'), null);
  assert.equal(e.accentColor.value, '#3B82F6');
  await e.settingsClose.fire('click');

  // Quick Command Palette: aria-modal, live empty status, Tab trap, Escape capture focus return, Enter focus return
  assert.equal(e.commandPalette.getAttribute('aria-modal'), 'true');
  assert.equal(e.paletteEmpty.getAttribute('role'), 'status');
  assert.equal(e.paletteEmpty.getAttribute('aria-live'), 'polite');
  await e.quickLaunch.fire('mousedown');
  await e.quickLaunch.fire('click');
  let tabPrevented = false;
  await e.paletteInput.fire('keydown', { key: 'Tab', preventDefault() { tabPrevented = true; } });
  assert.equal(tabPrevented, true);
  let escStopped = false;
  await doc.fire('keydown', { key: 'Escape' }); // browser capture phase on document
  await e.paletteInput.fire('keydown', { key: 'Escape', stopPropagation() { escStopped = true; } });
  assert.equal(escStopped, true);
  assert.equal(e.commandPalette.hidden, true);
  assert.equal(e.quickLaunch.focused, true);
  assert.equal(e.quickLaunch.getAttribute('data-keyboard-focus'), 'true', 'Capture-phase keydown keeps keyboard focus ring after Escape stopPropagation');

  // Enter executes tool and returns focus instead of stranding inside hidden palette
  e.quickLaunch.focused = false;
  await view.root.fire('keydown', { key: '/' });
  await e.paletteInput.fire('keydown', { key: 'Enter' });
  assert.equal(e.commandPalette.hidden, true);
  assert.equal(e.quickLaunch.focused, true);

  // Arrange Done via keyboard returns focus to arrange trigger
  await doc.fire('keydown', { key: 'Enter' });
  await e.arrange.fire('click');
  e.arrange.focused = false;
  await e.arrangeDone.fire('click');
  assert.equal(e.arrange.focused, true);

  // Buttons filter empty live status
  e.buttonFilter.value = 'zzzz-missing'; await e.buttonFilter.fire('input');
  assert.equal(e.buttonFilterEmpty.hidden, false);
  await e.buttonFilter.fire('keydown', { key: 'Escape' });
  assert.equal(e.buttonFilterEmpty.hidden, true);
  view.dispose();
});

test('Performance & lifecycle: slider drag avoids redundant DOM rewrites, tooltips skip scroll shown inflation, and dispose leaves zero listeners', async () => {
  const { doc, view } = panel(), e = view.elements;
  const writesBeforeDrag = e.sizing.writes;
  const radioBefore = e['group-theme'].getAttribute('selected');
  e['slider-buttonSize'].value = 60; await e['slider-buttonSize'].fire('input');
  e['slider-buttonSize'].value = 60; await e['slider-buttonSize'].fire('input'); // duplicate value tick
  assert.equal(e.sizing.writes, writesBeforeDrag + 1);
  assert.equal(e['group-theme'].getAttribute('selected'), radioBefore);

  // Tooltip relayout on scroll/resize does not inflate shown counter or leave timers
  const timer = { set() { return 1; }, clear() {} };
  const tipRoot = doc.createElement('div');
  tipRoot.rect = { left: 0, top: 0, width: 240, height: 300 };
  const btn = doc.createElement('div');
  btn.rect = { left: 10, top: 40, width: 40, height: 40 };
  tipRoot.appendChild(btn);
  const tips = createTooltips(doc, tipRoot, timer);
  tips.bind(btn, () => ({ title: 'Copy' }));
  await btn.fire('focus');
  assert.equal(tips.report().shown, 1);
  btn.rect = { left: 10, top: 70, width: 40, height: 40 };
  tips.relayout();
  assert.equal(tips.report().shown, 1);
  tips.destroy();

  // Full teardown removes every owned listener including palette rows, scroll, settingsRoot, and window
  view.dispose();
  const checkedNodes = [
    doc, doc.defaultView, view.root, e['photoshoptool-settings'], e.scroll, e.settingsScroll,
    e.arrangeDone, e.arrangeReset, e.settingsClose, e.helpToggle, e.status, e.copyReport,
    e.paletteInput, ...e.paletteList.children, ...registry.list().map(t => e[t.id])
  ];
  for (const node of checkedNodes) {
    for (const [type, list] of Object.entries(node.listeners || {})) {
      assert.equal(list.length, 0, (node.id || node.tagName) + ' leaked ' + type);
    }
  }

  // Verify focus.js registers and detaches document listeners in capture phase (true)
  const { createFocus } = require('../plugin/ui/focus.js');
  const calls = [];
  const spyDoc = {
    addEventListener(type, fn, cap) { calls.push(['add', type, cap, fn]); },
    removeEventListener(type, fn, cap) { calls.push(['remove', type, cap, fn]); }
  };
  const focus = createFocus(spyDoc);
  focus.destroy();
  assert.deepEqual(calls.map(c => [c[0], c[1], c[2]]), [
    ['add', 'keydown', true],
    ['add', 'mousedown', true],
    ['remove', 'keydown', true],
    ['remove', 'mousedown', true]
  ]);
  assert.equal(calls[0][3], calls[2][3]);
  assert.equal(calls[1][3], calls[3][3]);
});
