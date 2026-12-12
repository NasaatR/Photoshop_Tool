'use strict';
// Physical key codes are shared by EN and RU. Key is only a fallback in hosts
// which omit code. Ignore editing, native widget navigation and IME sequences.
const nativeFields = new Set(['input', 'textarea', 'select', 'sp-textfield', 'sp-slider', 'sp-picker', 'sp-menu', 'sp-menu-item', 'sp-radio', 'sp-radio-group', 'sp-checkbox', 'sp-switch']);
function navigationKey(event) {
  const code = event.code || event.key;
  if (code === 'NumpadEnter') return 'Enter';
  if (code === 'Space' || code === 'Spacebar') return ' ';
  return code;
}
function editing(target) {
  for (let node = target; node; node = node.parentNode) {
    if (nativeFields.has(String(node.tagName || '').toLowerCase()) || node.isContentEditable) return true;
    if (node.getAttribute && (node.getAttribute('contenteditable') === 'true' || node.getAttribute('role') === 'textbox')) return true;
  }
  return false;
}
function shortcut(event) {
  if (event.defaultPrevented || event.repeat || event.isComposing || event.keyCode === 229 ||
      (event.metaKey && event.ctrlKey) || editing(event.target)) return null;
  const mod = !!(event.ctrlKey || event.metaKey), alt = !!event.altKey, shift = !!event.shiftKey;
  const key = String(event.key || '').toLowerCase();
  const code = event.code || ({ '/': 'Slash', k: 'KeyK', 'л': 'KeyK', ',': 'Comma', 'б': 'Comma', enter: 'Enter',
    '1': 'Digit1', '2': 'Digit2', '3': 'Digit3', '4': 'Digit4', '5': 'Digit5', '6': 'Digit6', '7': 'Digit7', '8': 'Digit8', '9': 'Digit9' })[key];
  if (!alt && !shift && ((!mod && code === 'Slash') || (mod && code === 'KeyK'))) return 'palette';
  if (!alt && !shift && mod && code === 'Comma') return 'settings';
  if (['Enter', 'NumpadEnter'].includes(code) && ((mod && shift && !alt) || (alt && !mod && !shift))) return 'repeat';
  if (alt && !mod && !shift && /^Digit[1-9]$/.test(code)) return Number(code.slice(-1));
  return null;
}

const aliases = {
  'quick.retouch': 'ретушь штамп лечение heal clone',
  'quick.grain': 'зерно шум noise',
  'quick.frequency': 'частотное разложение текстура low high',
  'batch.change-mask': 'папка маски кадры до после серия folder before after',
  'png.export-copy': 'пнг сохранить копировать экспорт',
  'png.export-only': 'только пнг сохранить без копирования',
  'png.copy-only': 'копировать копия буфер композиция',
  'png.selection-smart': 'область смарт выделение размытие',
  'png.proof': 'превью проверка обзор согласование proof preview',
  'png.review-batch': 'пакет превью размеры серия batch proofs',
  'png.review-all': 'все документы открытые превью all open docs',
  'layers.change-mask': 'изменения разница маска правки порог нейросеть diff difference restore ai threshold',
  'psd.quick-save': 'псд сохранить быстро',
  'selection.expand': 'расширить увеличить выделение',
  'selection.contract': 'сжать уменьшить выделение',
  'layers.fill-current': 'заполнить холст слой',
  'layers.fit-current': 'вписать слой холст',
  'layers.stamp-visible': 'слепок сводный видимые объединить',
  'layers.smart-object': 'объект смарт конвертировать',
  'layers.camera-raw': 'камера рав фильтр',
  'layers.black-mask': 'маска инверсия черная чёрная',
  'layers.curves': 'кривые',
  'layers.hue-saturation': 'тон насыщенность',
  'layers.solid-color': 'заливка цвет'
};
const wrongLayout = {};
const ru = 'йцукенгшщзфывапролдячсмить', en = 'qwertyuiopasdfghjklzxcvbnm';
for (let i = 0; i < ru.length; i++) wrongLayout[ru[i]] = en[i];
function alternate(token) {
  return token.replace(/[а-я]/g, ch => wrongLayout[ch] || ch);
}
function indexTool(tool) {
  const alias = aliases[tool.id] || '';
  const label = tool.label.toLowerCase(), title = tool.title.toLowerCase();
  const short = [label, title, alias, tool.group || '', tool.id].join(' ').toLowerCase();
  return { label, title, alias, short, hay: short + ' ' + (tool.description || '').toLowerCase() };
}
function matches(index, token) {
  return index.includes(token) || index.includes(alternate(token));
}
module.exports = { navigationKey, editing, shortcut, indexTool, matches, alternate };
