'use strict';
// Bundled official Lucide assets. Exact names/commit: icon-data.json.
// ISC / applicable Feather MIT notices: LICENSE-LUCIDE.txt.
const { icons } = require('./icon-data.json');
function icon(doc, name) {
  const asset = icons[name];
  if (!asset) throw new Error('Unknown bundled icon: ' + name);
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', class: 'pt-icon', 'aria-hidden': 'true', focusable: 'false', 'data-icon': asset.name })) svg.setAttribute(key, value);
  for (const node of asset.nodes) {
    const child = doc.createElementNS('http://www.w3.org/2000/svg', node.tag);
    for (const [key, value] of Object.entries({ fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...node.attrs })) child.setAttribute(key, value);
    svg.appendChild(child);
  }
  return svg;
}
function taggedIcon(doc, format, glyph) {
  const node = doc.createElement('div'); node.setAttribute('class', 'pt-format-icon'); node.setAttribute('aria-hidden', 'true');
  const label = doc.createElement('span'); label.setAttribute('class', 'pt-format-tag'); label.textContent = format;
  node.appendChild(icon(doc, glyph)); node.appendChild(label); return node;
}
function formatIcon(doc, format, glyph = 'file') {
  if (!['PNG', 'PSD'].includes(format)) throw new Error('Unknown file format icon.');
  return taggedIcon(doc, format, glyph);
}
function toolIcon(doc, tool) {
  if (tool.format) return formatIcon(doc, tool.format, tool.formatGlyph);
  if (tool.iconTag) return taggedIcon(doc, tool.iconTag, tool.icon);
  return icon(doc, tool.icon);
}
module.exports = { icon, formatIcon, toolIcon };
