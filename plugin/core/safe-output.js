'use strict';
// Rebuild the truncated stem only when the number gains a digit. Reserve
// space for the label so even very long review names cannot look like masters.
function numberedName(base, occupied, extension, label = '') {
  let prefix = '', reserved = -1;
  for (let n = 1; n <= 10000; n++) {
    const suffix = label + (n === 1 ? '' : ' (' + n + ')') + extension;
    if (reserved !== suffix.length) {
      reserved = suffix.length;
      prefix = '';
      for (const char of base) {
        if (prefix.length + char.length + reserved > 240) break;
        prefix += char;
      }
      prefix = prefix.replace(/[. ]+$/g, '') || (extension === '.psd' ? 'Untitled' : 'Export');
    }
    const candidate = prefix + suffix;
    if (!occupied.has(candidate.toLowerCase())) return candidate;
  }
  throw new Error(extension === '.psd' ? 'Too many PSD files with this name. Choose another name with Save As.' : 'Too many numbered PNG files with this name.');
}
async function findEntry(folder, name) {
  const entries = await folder.getEntries();
  const key = name.toLowerCase();
  let match = null;
  for (const entry of entries) {
    if (entry.name.toLowerCase() !== key) continue;
    if (match) throw new Error('Multiple output names differ only by case. Rename one before replacing a PNG.');
    match = entry;
  }
  return match;
}
async function commitOutput(folder, stage, name, overwrite, cancel, warn) {
  cancel();
  const old = await findEntry(folder, name);
  cancel();
  if (old && !old.isFile) throw new Error('The output name is occupied by a folder.');
  if (old && !overwrite) throw new Error('PNG already exists. Enable Replace existing PNG to update it.');
  let backup = null;
  const originalName = old && old.name;
  if (old) {
    const backupName = '.photoshoptool-backup-' + Date.now() + '-' + Math.random().toString(16).slice(2) + '.png';
    await old.moveTo(folder, { newName: backupName, overwrite: false });
    // Retain the moved handle directly. A failing second lookup must not strand
    // the previous export without recovery context.
    backup = old;
  }
  try { cancel(); await stage.moveTo(folder, { newName: name, overwrite: false }); }
  catch (primary) {
    if (backup) {
      try { await backup.moveTo(folder, { newName: originalName, overwrite: false }); }
      catch (e) { warn('Previous PNG retained as ' + backup.name + '. Restore it manually before retrying.', e); }
    }
    throw primary;
  }
  if (backup) try { await backup.delete(); } catch (e) { warn('Previous PNG backup retained: ' + backup.name, e); }
}
module.exports = { findEntry, commitOutput, numberedName };
