'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { appearanceSnapshot, settingsSnapshot, parseSettingsImport, ACTION_PRESETS, matchActionPreset, summarizeSettingsImport } = require('../plugin/core/appearance-snapshot.js');
test('appearance export is a portable allowlist with exact preview types, inheritance and persistence', () => {
  const product = { name: 'Photoshop Tool', version: '1.9.0' }, a = { labels: false, size: 'compact', corners: 'soft', theme: 'host', password: 'secret', path: 'private' };
  const s = appearanceSnapshot(product, { appearance: a, state: 'saved' });
  assert.equal(s.appearance.labels, false); assert.equal(s.appearance.theme, 'host'); assert.equal('buttonSize' in s.appearance, false);
  assert.equal(s.effective.mainButtonHeight, 40); assert.equal(s.effective.compactButtonSize, 32); assert.equal(s.persistence, 'saved');
  assert.doesNotMatch(JSON.stringify(s), /secret|private|password|path/); assert.equal(s.scope, 'local'); assert.equal(s.schema, 1);
  const large = appearanceSnapshot(product, { appearance: { ...a, labels: true, buttonSize: 210, size: 'roomy', accentColor: '#3b82f6' }, state: 'preview' });
  assert.equal(large.appearance.buttonSize, 210); assert.equal(large.appearance.accentColor, '#7B7B7B'); assert.equal(large.units.buttonSize, 'px'); assert.equal(large.effective.mainButtonHeight, 240); assert.equal(large.effective.compactButtonSize, 62); assert.equal(large.persistence, 'unsaved');
  assert.throws(() => appearanceSnapshot(product, { appearance: { ...a, buttonSize: 0 } }), /height/);
  assert.throws(() => appearanceSnapshot(product, { appearance: { ...a, theme: 'secret' } }), /unsupported/);
  assert.throws(() => appearanceSnapshot(product, { appearance: { ...a, accentColor: 'not-hex' } }), /hex/);
});
test('settingsSnapshot and parseSettingsImport round-trip portable settings and reject malformed imports', () => {
  const product = { name: 'Photoshop Tool', version: '2.4.0' };
  const snap = settingsSnapshot(product, {
    appearance: { labels: true, size: 'roomy', corners: 'soft', theme: 'dark', buttonSize: 52, accentColor: '#10b981' },
    actions: { expandPx: 16, contractPx: 12, smartAreaBlurPercent: 2.5, overwrite: false, conflictMode: 'number', srgb: true, compression: 4 },
    visibility: { 'png.export-only': true, 'selection.contract': true },
    order: ['png.copy-only', 'png.export-copy'],
    state: 'saved'
  });
  assert.equal(snap.kind, 'settings'); assert.equal(snap.scope, 'local'); assert.equal(snap.actions.conflictMode, 'number');
  const parsed = parseSettingsImport(JSON.stringify(snap));
  assert.equal(parsed.appearance.accentColor, '#919191'); assert.equal(parsed.actions.expandPx, 16); assert.equal(parsed.actions.contractPx, 12);
  assert.equal(parsed.actions.conflictMode, 'number'); assert.equal(parsed.visibility['selection.contract'], true);
  assert.deepEqual(parsed.order, ['png.copy-only', 'png.export-copy']);
  for (const bad of ['', '{bad', '[]', '{"schema":99}', '{"product":"Other"}', '{"units":{"expandPx":"rem"},"actions":{"expandPx":8}}', '{"appearance":{"buttonSize":10}}', '{"actions":{"smartAreaBlurPercent":101}}']) {
    assert.throws(() => parseSettingsImport(bad));
  }
});
test('action presets, flat appearance imports and pre-flight diff summary work with 0/false values', () => {
  assert.equal(matchActionPreset(ACTION_PRESETS[0].patch), 'balanced-replace');
  assert.equal(matchActionPreset({ expandPx: 16, contractPx: 16, smartAreaBlurPercent: 0, conflictMode: 'stop', overwrite: false, srgb: false, compression: 0 }), 'archival-stop');
  assert.equal(matchActionPreset({ expandPx: 16, contractPx: 16, smartAreaBlurPercent: 0, conflictMode: 'number', overwrite: false, srgb: false, compression: 0 }), 'custom');
  const flatHeight = parseSettingsImport('{"buttonSize":64}');
  assert.equal(flatHeight.appearance.buttonSize, 64);
  const flatColor = parseSettingsImport('{"accentColor":"rgb(59, 130, 246)"}');
  assert.equal(flatColor.appearance.accentColor, '#7B7B7B');
  const parsed = parseSettingsImport(JSON.stringify({
    schema: 1,
    appearance: { theme: 'dark', labels: false, size: 'compact', corners: 'soft' },
    actions: { expandPx: 16, smartAreaBlurPercent: 0, conflictMode: 'stop', compression: 0 },
    visibility: { 'selection.contract': true }
  }));
  const diffMerge = summarizeSettingsImport(parsed, {
    appearance: { theme: 'host', labels: true, size: 'compact', corners: 'soft' },
    actions: { expandPx: 8, contractPx: 8, smartAreaBlurPercent: 5, conflictMode: 'replace', srgb: false, compression: 6 },
    visibility: { 'png.export-only': true },
    visibilityMode: 'merge',
    tools: [{ id: 'selection.contract', defaultVisible: false }, { id: 'png.export-only', defaultVisible: false }]
  });
  assert.match(diffMerge.summary, /Appearance: theme host -> dark, labels true -> false/);
  assert.match(diffMerge.summary, /Actions: conflictMode replace -> stop, expandPx 8 -> 16, smartAreaBlurPercent 5 -> 0, compression 6 -> 0/);
  assert.match(diffMerge.summary, /Buttons \(merge\): 1 change/);
  const diffReplace = summarizeSettingsImport(parsed, {
    appearance: { theme: 'host', labels: true, size: 'compact', corners: 'soft' },
    actions: { expandPx: 8, contractPx: 8, smartAreaBlurPercent: 5, conflictMode: 'replace', srgb: false, compression: 6 },
    visibility: { 'png.export-only': true },
    visibilityMode: 'replace',
    tools: [{ id: 'selection.contract', defaultVisible: false }, { id: 'png.export-only', defaultVisible: false }]
  });
  assert.match(diffReplace.summary, /Buttons \(replace\): 2 changes/);
});
