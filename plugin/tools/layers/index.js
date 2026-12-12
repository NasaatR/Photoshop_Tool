'use strict';
const definitions = [
  ['layers.fill-current', 'fillCurrentLayer', 'Fill Current Layer', 'Fill Layer', 'fill', 'Scale one selected layer proportionally to cover the full canvas and center it. Overflow stays outside the canvas. No rasterizing or canvas resize.', 'fill'],
  ['layers.smart-object', 'convertSmartObject', 'Convert to Smart Object', 'Smart Object', 'smart', 'Convert selected layers to a Smart Object. With no selected layer, stamp the full visible composition first.', 'smart'],
  ['layers.camera-raw', 'smartCameraRaw', 'Smart Object + Camera Raw', 'Camera Raw', 'camera', 'Convert selected layers to a Smart Object and open Camera Raw as a Smart Filter. With no layer selected, stamp visible layers first.', 'camera'],
  ['layers.black-mask', 'addBlackMask', 'Black Mask / Invert', 'Mask', 'mask', 'Add a black pixel mask, or invert the existing mask on the selected layer.', 'mask'],
  ['layers.curves', 'addClippedCurves', 'Curves · Clipped to Layer', 'Curves', 'curves', 'Add a neutral Curves adjustment immediately above one selected layer, clipped to it.', 'curves'],
  ['layers.hue-saturation', 'addClippedHueSaturation', 'Hue/Saturation · Clipped to Layer', 'Hue / Sat', 'hue', 'Add a neutral Hue/Saturation adjustment immediately above one selected layer, clipped to it.', 'hue'],
  ['layers.solid-color', 'addSolidColor', 'Add Solid Color Fill', 'Solid Color', 'color', 'Choose a color and add an editable Solid Color fill layer. It is not clipped.', 'color'],
  ['layers.fit-current', 'fitCurrentLayer', 'Fit Layer to Canvas', 'Fit Layer', 'shrink', 'Center the whole selected layer inside the canvas, preserving proportions. May leave margins.', 'fit'],
  ['layers.stamp-visible', 'stampVisible', 'Stamp Visible to New Layer', 'Stamp Visible', 'copy', 'Add a merged pixel copy of visible layers above the stack. Preserve the originals and exact selection.', 'stamp'],
];
module.exports = definitions.map(([id, commandId, title, label, icon, description, mode]) => ({
  id, commandId, title, label, icon, description, hint: ['mask', 'fill', 'fit', 'stamp'].includes(mode) ? title : label,
  group: ['fill', 'fit', 'camera', 'mask'].includes(mode) ? 'Area & transform' : 'Layers',
  compact: !['fill', 'fit', 'camera', 'mask'].includes(mode), defaultVisible: !['fit', 'stamp'].includes(mode),
  execute: job => job.services.layers.run(mode, job)
}));

module.exports.push({
  id: 'layers.change-mask', commandId: 'changeOnlyEditMask', title: 'Change-Only Edit Mask', label: 'Edit Mask',
  icon: 'mask', iconTag: 'DIFF', hint: 'Change-Only Edit Mask', group: 'Area & transform', defaultVisible: true,
  description: 'Select two aligned frames. Mask the upper edit wherever it matches the original underneath. Set threshold, expansion and feather in Actions.',
  readOptions: require('../../core/review-options.js').readMaskDraft,
  execute: job => job.services.layers.run('changeMask', job)
});

for (const [mode, commandId, title, label, icon, description] of [
  ['retouch', 'retouchLayer', 'Retouch Layer', 'Retouch', 'retouch', 'Create a blank top layer for healing or cloning. Choose Current & Below in the brush options.'],
  ['grain', 'addFilmGrain', 'Film Grain', 'Grain', 'grain', 'Create a separate Overlay layer with 4% monochromatic Gaussian noise at 35% opacity.'],
  ['frequency', 'frequencySeparation', 'Frequency Separation', 'Freq. Sep.', 'frequency', 'Split the visible RGB composite into editable Low color and High texture layers. Originals stay intact.']
]) module.exports.push({
  id: 'quick.' + mode, commandId, title, label, icon, description, hint: title, group: 'Quick actions',
  execute: job => job.services.layers.run(mode, job)
});
module.exports.push({
  id: 'batch.change-mask', commandId: 'batchFolderChangeMask', title: 'Batch Folder Change-Only Edit Mask',
  label: 'Folder Mask', icon: 'folderMask', iconTag: 'PSD', hint: 'Batch Folder Masks', group: 'Quick actions',
  description: 'Pair before and after frames. Save verified layered PSDs in Change Masks. Choose another folder in Actions.',
  readOptions: require('../../core/review-options.js').readMaskDraft,
  execute: job => job.services.folderMasks.run(job)
});
