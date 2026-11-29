'use strict';
// Strictly opaque color parsing/formatting helpers for #RGB/#RRGGBB, rgb(), hsl(), and Monochrome.
const MONOCHROME_RE = /^(?:none|auto|monochrome|default)$/i;
const BYTE_HEX = n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0').toUpperCase();
function rgbToHex(r, g, b) {
  return '#' + BYTE_HEX(r) + BYTE_HEX(g) + BYTE_HEX(b);
}
function hexToRgb(hex) {
  if (typeof hex !== 'string' || !/^#[0-9A-Fa-f]{6}$/.test(hex)) return null;
  return { r: parseInt(hex.slice(1, 3), 16), g: parseInt(hex.slice(3, 5), 16), b: parseInt(hex.slice(5, 7), 16) };
}
function parseChannel(token, max) {
  const s = String(token || '').trim();
  if (!s) return null;
  if (s.endsWith('%')) {
    const pct = Number(s.slice(0, -1));
    return Number.isFinite(pct) && pct >= 0 && pct <= 100 ? (pct / 100) * max : null;
  }
  const num = Number(s);
  return Number.isFinite(num) && num >= 0 && num <= max ? num : null;
}
function parsePercent(token) {
  const s = String(token || '').trim();
  if (!s.endsWith('%')) return null;
  const pct = Number(s.slice(0, -1));
  return Number.isFinite(pct) && pct >= 0 && pct <= 100 ? pct : null;
}
function parseAlpha(token) {
  if (token == null) return 1;
  const s = String(token).trim();
  if (!s) return null;
  if (s.endsWith('%')) {
    const pct = Number(s.slice(0, -1));
    return Number.isFinite(pct) && pct >= 0 && pct <= 100 ? pct / 100 : null;
  }
  const num = Number(s);
  return Number.isFinite(num) && num >= 0 && num <= 1 ? num : null;
}
function hslToRgb(h, sPct, lPct) {
  const hue = ((h % 360) + 360) % 360;
  const s = sPct / 100, l = lPct / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((hue / 60) % 2 - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return { r: Math.round((r + m) * 255), g: Math.round((g + m) * 255), b: Math.round((b + m) * 255) };
}
function rgbToHsl(r, g, b) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn), d = max - min;
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (d !== 0) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
  }
  return { h: Math.round(h) % 360, s: Math.round(s * 100), l: Math.round(l * 100) };
}
function splitColorArgs(body) {
  const slashParts = body.split('/');
  if (slashParts.length > 2) return null;
  const main = slashParts[0].trim();
  const parts = main.includes(',') ? main.split(',').map(p => p.trim()) : main.split(/\s+/).filter(Boolean);
  if (slashParts.length === 2) {
    if (parts.length !== 3) return null;
    parts.push(slashParts[1].trim());
  }
  return parts;
}
function normalizeColor(value) {
  if (value == null) return undefined;
  const text = String(value).trim();
  if (!text || MONOCHROME_RE.test(text)) return undefined;
  const hex = text.startsWith('#') ? text.slice(1) : text;
  if (/^[0-9a-fA-F]{3}$/.test(hex)) return '#' + hex.split('').map(c => c + c).join('').toUpperCase();
  if (/^[0-9a-fA-F]{6}$/.test(hex)) return '#' + hex.toUpperCase();
  const rgbMatch = /^rgba?\(([^)]+)\)$/i.exec(text);
  if (rgbMatch) {
    const args = splitColorArgs(rgbMatch[1]);
    if (!args || (args.length !== 3 && args.length !== 4)) return null;
    const isRgba = /^rgba\(/i.test(text);
    if (args.length === 4) {
      if (!isRgba && !rgbMatch[1].includes('/')) return null;
      const alpha = parseAlpha(args[3]);
      if (alpha !== 1) return null;
    }
    const r = parseChannel(args[0], 255), g = parseChannel(args[1], 255), b = parseChannel(args[2], 255);
    if (r === null || g === null || b === null) return null;
    return rgbToHex(r, g, b);
  }
  const hslMatch = /^hsla?\(([^)]+)\)$/i.exec(text);
  if (hslMatch) {
    const args = splitColorArgs(hslMatch[1]);
    if (!args || (args.length !== 3 && args.length !== 4)) return null;
    const isHsla = /^hsla\(/i.test(text);
    if (args.length === 4) {
      if (!isHsla && !hslMatch[1].includes('/')) return null;
      const alpha = parseAlpha(args[3]);
      if (alpha !== 1) return null;
    }
    const hText = args[0].replace(/deg$/i, '').trim();
    const h = Number(hText), s = parsePercent(args[1]), l = parsePercent(args[2]);
    if (!hText || !Number.isFinite(h) || s === null || l === null) return null;
    const { r, g, b } = hslToRgb(h, s, l);
    return rgbToHex(r, g, b);
  }
  return null;
}
function formatColor(hex, format = 'hex') {
  if (!hex) return '';
  const canonical = normalizeColor(hex);
  if (!canonical) return '';
  if (format === 'rgb') {
    const rgb = hexToRgb(canonical);
    return 'rgb(' + rgb.r + ', ' + rgb.g + ', ' + rgb.b + ')';
  }
  if (format === 'hsl') {
    const rgb = hexToRgb(canonical), hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    return 'hsl(' + hsl.h + ', ' + hsl.s + '%, ' + hsl.l + '%)';
  }
  return canonical;
}
function luminance(hex) {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  const channel = v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}
function contrastRatio(hexA, hexB) {
  const la = luminance(hexA), lb = luminance(hexB);
  if (la === null || lb === null) return null;
  const hi = Math.max(la, lb), lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}
function contrastLabel(accentHex, surfaceHex) {
  if (!accentHex) return 'Monochrome · adaptive contrast';
  const ratio = contrastRatio(accentHex, surfaceHex);
  if (ratio === null) return '';
  const rounded = ratio.toFixed(1) + ':1';
  const rgb = hexToRgb(accentHex);
  const neutral = rgb && rgb.r === rgb.g && rgb.g === rgb.b ? ' · Neutral' : '';
  const tier = ratio >= 4.5 ? ' · AA' : ratio >= 3 ? ' · AA UI' : ' · Low contrast';
  return rounded + tier + neutral;
}
module.exports = { normalizeColor, formatColor, hexToRgb, rgbToHex, rgbToHsl, hslToRgb, contrastRatio, contrastLabel };
