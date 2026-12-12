'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { bindSlider } = require('../plugin/ui/sliders.js');
const { makeDocument } = require('./ui-fixture.cjs');
function fixture(overrides = {}) {
  const doc = makeDocument(), input = doc.createElement('input'), slider = doc.createElement('sp-slider'), previews = [], commits = [];
  input.value = '8'; const binding = bindSlider(input, slider, { min: 1, max: 500, step: 1, railMax: 64, reset: 8, preview: v => previews.push(v), commit: v => commits.push(v), ...overrides });
  return { input, slider, previews, commits, binding };
}
test('native slider previews without saving on every tick and commits an exact current value on release', async () => {
  const f = fixture(); f.slider.value = 12; await f.slider.fire('input'); f.slider.value = 16; await f.slider.fire('input');
  assert.equal(f.input.value, '16'); assert.deepEqual(f.previews, [12, 16]); assert.deepEqual(f.commits, []);
  await f.slider.fire('change'); assert.deepEqual(f.commits, [16]);
});
test('exact values extend the convenience rail without shrinking it under a moving thumb', async () => {
  const f = fixture(); f.input.value = '500'; await f.input.fire('input'); assert.equal(f.slider.value, 500); assert.equal(f.slider.getAttribute('max'), '500');
  f.binding.sync(120); assert.equal(f.slider.getAttribute('max'), '500'); assert.equal(f.slider.value, 120);
  f.input.value = '1.5'; await f.input.fire('input'); assert.equal(f.input.value, '1.5'); assert.equal(f.slider.value, 120);
  f.input.value = ''; await f.input.fire('input'); assert.equal(f.slider.value, 120);
});
test('double-click reset synchronizes both values and late release cannot restore the previous drag', async () => {
  const f = fixture(); f.input.value = '500'; await f.input.fire('input'); await f.slider.fire('dblclick');
  assert.equal(f.input.value, '8'); assert.equal(f.slider.value, 8); assert.equal(f.slider.getAttribute('max'), '64');
  await f.slider.fire('change'); assert.deepEqual(f.commits, [8], 'late reset events must not duplicate storage writes');
  f.binding.disable(true); f.slider.value = 40; await f.slider.fire('input'); await f.slider.fire('dblclick'); assert.equal(f.input.value, '8');
  assert.equal(f.slider.getAttribute('disabled'), ''); f.binding.disable(false); assert.equal(f.slider.getAttribute('disabled'), null);
});
test('zero and fractional action settings retain exact values and presets can define reset dynamically', async () => {
  const f = fixture({ min: 0, max: 100, step: 0.1, reset: () => 5 });
  f.input.value = '0'; await f.input.fire('input'); assert.equal(f.slider.value, 0);
  f.slider.value = 12.5; await f.slider.fire('input'); assert.equal(f.input.value, '12.5');
  await f.slider.fire('dblclick'); assert.equal(f.input.value, '5'); assert.equal(f.commits.at(-1), 5);
});
test('slider handles extreme boundaries, -0 normalization, 0-default dblclick reset and preserves numeric dblclick', async () => {
  const zeroDefault = fixture({ min: 0, max: 100, step: 0.1, reset: () => 0 });
  assert.equal((zeroDefault.input.listeners.dblclick || []).length, 0, 'numeric input must keep standard text selection');
  zeroDefault.input.value = '-0'; await zeroDefault.input.fire('input');
  assert.equal(Object.is(zeroDefault.slider.value, 0), true);
  zeroDefault.slider.value = 42.5; await zeroDefault.slider.fire('input');
  await zeroDefault.slider.fire('dblclick');
  assert.equal(zeroDefault.input.value, '0'); assert.equal(Object.is(zeroDefault.commits.at(-1), 0), true);
  zeroDefault.slider.value = 75; await zeroDefault.slider.fire('change');
  assert.equal(zeroDefault.input.value, '0', 'late post-reset change cannot override zero default');
  zeroDefault.binding.destroy();

  const extreme = fixture({ min: 36, max: 4096, step: 1, railMax: 96, reset: 40 });
  extreme.input.value = '4096'; await extreme.input.fire('input');
  assert.equal(extreme.slider.getAttribute('max'), '4096'); assert.equal(extreme.slider.value, 4096);
  extreme.input.value = '1e2'; await extreme.input.fire('input');
  assert.equal(extreme.slider.value, 100);
  extreme.input.value = 'Infinity'; await extreme.input.fire('input');
  assert.equal(extreme.slider.value, 100, 'non-finite input must not corrupt slider');
  await extreme.slider.fire('dblclick');
  assert.equal(extreme.input.value, '40'); assert.equal(extreme.slider.getAttribute('max'), '96');
  extreme.binding.destroy();
});
test('slider destroy detaches all input and slider listeners', async () => {
  const f = fixture();
  f.binding.destroy();
  for (const type of ['input', 'change', 'keydown']) assert.equal((f.input.listeners[type] || []).length, 0);
  for (const type of ['input', 'change', 'dblclick', 'pointerdown', 'mousedown', 'keydown']) assert.equal((f.slider.listeners[type] || []).length, 0);
  f.slider.value = 24; await f.slider.fire('input'); await f.slider.fire('change');
  assert.deepEqual(f.previews, []); assert.deepEqual(f.commits, []);
});
test('double-click reset guards against stale post-reset drag/change events and resumes on fresh pointerdown', async () => {
  const f = fixture({ railMin: 4 });
  f.input.value = '2'; await f.input.fire('input');
  assert.equal(f.slider.getAttribute('min'), '2');
  f.slider.value = 40; await f.slider.fire('input');
  await f.slider.fire('dblclick');
  assert.equal(f.input.value, '8'); assert.equal(f.slider.value, 8); assert.equal(f.slider.getAttribute('min'), '4');
  // Simulated stale pointerup/change carrying the pre-reset value right after dblclick:
  f.slider.value = 40; await f.slider.fire('change');
  assert.equal(f.input.value, '8'); assert.equal(f.slider.value, 8); assert.deepEqual(f.commits, [8]);
  // Fresh pointer interaction clears guard immediately:
  await f.slider.fire('pointerdown');
  f.slider.value = 24; await f.slider.fire('input'); await f.slider.fire('change');
  assert.equal(f.input.value, '24'); assert.deepEqual(f.commits, [8, 24]);
  f.input.value = '12'; await f.input.fire('keydown', { key: 'Enter' });
  assert.deepEqual(f.commits, [8, 24, 12]);
  f.binding.destroy();
});
