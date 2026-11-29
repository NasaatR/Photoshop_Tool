'use strict';
// Native UXP Spectrum slider paired with exact numeric entry. A convenience
// rail may extend to a valid typed value; it never narrows the input contract.
function bindSlider(input, slider, { min, max, step, railMax = max, reset, preview, commit }) {
  let syncing = false, effectiveMax = railMax;
  const valid = value => Number.isFinite(value) && value >= min && value <= max && (step !== 1 || Number.isInteger(value));
  function read() { const text = String(input.value); return text.trim() ? Number(text) : NaN; }
  function sync(value, resetRail = false) {
    if (!valid(value)) return;
    syncing = true;
    effectiveMax = Math.max(resetRail ? railMax : effectiveMax, value);
    for (const [name, setting] of [['min', min], ['max', effectiveMax], ['step', step]]) if (slider.getAttribute(name) !== String(setting)) slider.setAttribute(name, String(setting));
    if (Number(slider.value) !== value) slider.value = value;
    syncing = false;
  }
  function fromSlider(save) {
    if (syncing || slider.disabled) return;
    const value = Number(slider.value);
    if (!valid(value)) return;
    input.value = String(value); preview(value); if (save) commit(value);
  }
  const onInput = () => { const value = read(); if (valid(value)) sync(value); };
  const onSliderInput = () => fromSlider(false);
  const onSliderChange = () => fromSlider(true);
  const onSliderReset = () => {
    if (slider.disabled) return;
    const value = typeof reset === 'function' ? reset() : reset;
    input.value = String(value); sync(value, true); preview(value); commit(value);
  };
  input.addEventListener('input', onInput);
  input.addEventListener('change', onInput);
  slider.addEventListener('input', onSliderInput);
  slider.addEventListener('change', onSliderChange);
  slider.addEventListener('dblclick', onSliderReset);
  sync(read());
  return {
    sync,
    disable(value) {
      if (slider.disabled === value && (value ? slider.getAttribute('disabled') === '' : slider.getAttribute('disabled') === null)) return;
      slider.disabled = value;
      if (value) slider.setAttribute('disabled', ''); else slider.removeAttribute('disabled');
    },
    destroy() {
      input.removeEventListener('input', onInput);
      input.removeEventListener('change', onInput);
      slider.removeEventListener('input', onSliderInput);
      slider.removeEventListener('change', onSliderChange);
      slider.removeEventListener('dblclick', onSliderReset);
    }
  };
}
module.exports = { bindSlider };
