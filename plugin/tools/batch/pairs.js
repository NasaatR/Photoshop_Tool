'use strict';
const { numberedName } = require('../../core/safe-output.js');
const { canonical } = require('../../core/output-access.js');
const image = /^(.+)\.(?:png|jpe?g|tiff?|psd|bmp)$/i;
const byName = (a, b) => a.name < b.name ? -1 : a.name === b.name ? 0 : 1;
async function scan(folder) {
  if (!folder || !folder.isFolder) throw new Error('Choose a local frame folder.');
  const entries = await folder.getEntries(), index = new Map();
  function add(file, side, stem) {
    const key = stem.trim().normalize('NFC').toLowerCase();
    if (!key || !file.nativePath) throw new Error('Use named frames on a local disk.');
    if (!index.has(key)) index.set(key, { name: stem.trim().normalize('NFC'), before: [], after: [] });
    index.get(key)[side].push(file);
  }
  for (const entry of entries.slice().sort(byName)) {
    if (entry.isFolder && /^(before|after)$/i.test(entry.name)) {
      for (const child of await entry.getEntries()) {
        const match = child.isFile && image.exec(child.name);
        if (match) add(child, entry.name.toLowerCase(), match[1]);
      }
    } else {
      const match = entry.isFile && image.exec(entry.name);
      if (!match) continue;
      const suffix = /^(.+)[_. -](before|after)$/i.exec(match[1]);
      const prefix = /^(before|after)[_. -](.+)$/i.exec(match[1]);
      if (suffix) add(entry, suffix[2].toLowerCase(), suffix[1]);
      else if (prefix) add(entry, prefix[1].toLowerCase(), prefix[2]);
    }
  }
  const pairs = [], skipped = [];
  for (const item of [...index.values()].sort(byName)) {
    if (item.before.length !== 1 || item.after.length !== 1 ||
        canonical(item.before[0].nativePath) === canonical(item.after[0].nativePath)) {
      skipped.push({ name: item.name, reason: !item.before.length || !item.after.length ? 'Missing partner' : 'Ambiguous pair' });
    } else pairs.push({ name: item.name, before: item.before[0], after: item.after[0] });
  }
  return { pairs, skipped };
}
async function destination(folder) {
  const matches = (await folder.getEntries()).filter(f => f.name.toLowerCase() === 'change masks');
  if (matches.length > 1 || matches.length && !matches[0].isFolder) throw new Error('The Change Masks output folder is unavailable.');
  return matches[0] || folder.createFolder('Change Masks');
}
async function availableName(folder, stem, docs) {
  const used = new Set((await folder.getEntries()).map(f => f.name.toLowerCase()));
  for (const d of docs) {
    const path = canonical(d.path), pos = path.lastIndexOf('/');
    if (pos > 0 && path.slice(0, pos) === canonical(folder.nativePath)) used.add(path.slice(pos + 1));
  }
  return numberedName(stem, used, '.psd', ' - Mask');
}
module.exports = { scan, destination, availableName };
