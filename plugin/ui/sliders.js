'use strict';
// Native UXP Spectrum slider paired with exact numeric entry. Convenience rails
// extend for valid typed values without narrowing the input contract.
function bindSlider(input, slider, { min, max, step, railMin = min, railMax = max, reset, preview, commit, onInvalid }) {
  let syncing = false, effectiveMin = railMin, effectiveMax = railMax, resetGuard = null;
  const cleanZero = value => value === 0 ? 0 : value;
  const valid = value => Number.isFinite(value) && value >= min && value <= max && (step !== 1 || Number.isInteger(value));
  function read() { const text = String(input.value); return text.trim() ? cleanZero(Number(text)) : NaN; }
  function sync(value, resetRail = false) {
    if (!valid(value)) return;
    syncing = true;
    effectiveMin = Math.min(resetRail ? railMin : effectiveMin, value);
    effectiveMax = Math.max(resetRail ? railMax : effectiveMax, value);
    for (const [name, setting] of [['min', effectiveMin], ['max', effectiveMax], ['step', step]]) if (slider.getAttribute(name) !== String(setting)) slider.setAttribute(name, String(setting));
    if (Number(slider.value) !== value) slider.value = value;
    syncing = false;
  }
  function clearGuard() { resetGuard = null; }
  function guardActive(value) {
    if (!resetGuard) return false;
    if (Date.now() > resetGuard.until) { resetGuard = null; return false; }
    // Protect against late pointerup/change events carrying pre-reset drag position.
    return value !== resetGuard.value;
  }
  function fromSlider(save) {
    if (syncing || slider.disabled) return;
    const value = Number(slider.value);
    if (guardActive(value)) {
      const target = resetGuard.value;
      sync(target, true);
      if (input.value !== String(target)) input.value = String(target);
      return;
    }
    if (!valid(value)) return;
    if (input.getAttribute('aria-invalid') !== null) input.removeAttribute('aria-invalid');
    input.value = String(value); preview(value); if (save) commit(value);
  }
  const onInput = () => {
    clearGuard();
    const value = read();
    if (valid(value)) {
      if (input.getAttribute('aria-invalid') !== null) input.removeAttribute('aria-invalid');
      sync(value);
    } else if (onInvalid) onInvalid();
  };
  const onInputKey = event => {
    clearGuard();
    if (event && event.key === 'Enter') {
      const value = read();
      if (valid(value)) { sync(value); preview(value); commit(value); }
      else if (onInvalid) onInvalid();
    }
  };
  const onSliderInput = () => fromSlider(false);
  const onSliderChange = () => fromSlider(true);
  const onSliderReset = () => {
    if (slider.disabled) return;
    const raw = typeof reset === 'function' ? reset() : reset;
    const value = cleanZero(raw);
    resetGuard = { value, until: Date.now() + 180 };
    if (input.getAttribute('aria-invalid') !== null) input.removeAttribute('aria-invalid');
    input.value = String(value); sync(value, true); preview(value); commit(value);
  };
  input.addEventListener('input', onInput);
  input.addEventListener('change', onInput);
  input.addEventListener('keydown', onInputKey);
  slider.addEventListener('pointerdown', clearGuard);
  slider.addEventListener('mousedown', clearGuard);
  slider.addEventListener('keydown', clearGuard);
  slider.addEventListener('input', onSliderInput);
  slider.addEventListener('change', onSliderChange);
  slider.addEventListener('dblclick', onSliderReset);
  sync(read());
  return {
    sync,
    reset() { onSliderReset(); },
    disable(value) {
      if (slider.disabled === value && (value ? slider.getAttribute('disabled') === '' : slider.getAttribute('disabled') === null)) return;
      slider.disabled = value;
      if (value) slider.setAttribute('disabled', ''); else slider.removeAttribute('disabled');
    },
    destroy() {
      clearGuard();
      input.removeEventListener('input', onInput);
      input.removeEventListener('change', onInput);
      input.removeEventListener('keydown', onInputKey);
      slider.removeEventListener('pointerdown', clearGuard);
      slider.removeEventListener('mousedown', clearGuard);
      slider.removeEventListener('keydown', clearGuard);
      slider.removeEventListener('input', onSliderInput);
      slider.removeEventListener('change', onSliderChange);
      slider.removeEventListener('dblclick', onSliderReset);
    }
  };
}
module.exports = { bindSlider };
