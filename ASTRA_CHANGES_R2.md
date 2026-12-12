# Photoshop Tool 3.3 · Astra Round 2

**Native version 3.3.0** · 12 December 2026 · Made by Nasaat · [Original project](https://github.com/NasaatR/Photoshop_Tool)

## Install or apply the update

- **Install the plugin** by extracting the ZIP and opening [Photoshop-Tool-v3.3.ccx](dist/Photoshop-Tool-v3.3.ccx) in Creative Cloud Desktop after closing Photoshop. Unload any development copy first. Open **Plugins → Photoshop Tool → Photoshop Tool**. The packaged installer contains the full plugin and both license notices.
- **Update the source** by extracting this ZIP over the root of the supplied 3.2.0 tree on `develop`. It includes 29 modified files and 11 new files, including this note and both build outputs. There are no deletions. The source patch depends on the unchanged files in the input archive. Keep a clean copy of the input for rollback.
- The input contained no Git history. Work was based on that snapshot on local `develop`. No remote commit or merge was made. The project still uses `com.nasaat.pngrelay`, `relayPanel`, the 17 existing commands, legacy preferences and the same permissions. There are now 20 registered commands. The minimum target is Photoshop 26.9, UXP manifest v5, API v2.

| Artifact | SHA-256 |
| --- | --- |
| Photoshop_Tool_r2_input.zip | `c955656d23235e726681d982492995d3cca5efceab4ea734af38fd80dcac0a10` |
| Photoshop-Tool-v3.3.ccx | `2aa87e536eb882bb8f76836da7b325a0f0fb7ea71b553033dba6dd4b7848424b` |

## Change-Only Edit Mask

Put the aligned AI edit above the original, select both and click **Edit Mask** (DIFF). The registry ID is `layers.change-mask` and the Photoshop command is `changeOnlyEditMask`. No project path, file export or clipboard action is required.

| Settings → Actions | Default | Effect |
| --- | --- | --- |
| Threshold | 12 | Higher values ignore more drift. Range 1–255, whole levels. |
| Expand mask | 0 px | Grow the detected region by 0–500 whole pixels. This explicitly includes some neighboring pixels. |
| Feather inside | 0 px | Turn off at zero or soften by 0.1–250 px. Intersect the soft selection with the saved boundary to keep exterior coverage zero. |

Use RGB or grayscale, 8 or 16 bits per channel. Select two visible, unclipped pixel layers or Smart Objects in the same stack at Normal, 100% opacity and fill. The lower layer must cover the canvas opaquely. A locked Background is supported. Unlock the edit, which must have no existing pixel mask. Exit Quick Mask first.

The command resolves native target IDs and checks the actual stack order. It saves any pixel selection to a temporary alpha channel. Photoshop isolates the two layers in an owned temporary document. Difference blending, flattening, RGB desaturation and thresholding run there. The thresholded channel loads into the original document as a selection. The upper edit receives an editable reveal mask, or a black mask for an empty comparison. Density is 100% and live Feather is zero. The original selection is restored and the new mask is targeted. The parent history step commits only after these operations succeed. Cancellation or an error requests rollback.

The source pixel data stays intact. The intended bit-exact region is the area **outside the final mask** in an aligned two-frame composite. For the strictest boundary leave expansion at zero. Large noise, misregistration and global color shifts can pass the threshold. Additional visible layers, effects, color conversion and lossy export can change displayed values independently. Inspect the mask before delivery. Live Photoshop pixel equality remains unverified.

## Review PNGs

In **Settings → Actions**, choose 1200, 1600, 2048 or 3840 px. The single **Review PNG** command still accepts a custom 64–8192 px edge. Batch sizes are separate and start at 1600 px. Enable the optional buttons under **Settings → Buttons** or launch from search or the menu.

| Action | Registry and Photoshop IDs | Scope |
| --- | --- | --- |
| Batch Review PNG | `png.review-batch` · `batchReviewPng` | One or more sizes for the active document |
| Review All Open Docs | `png.review-all` · `reviewAllOpenDocs` | Same sizes for the eligible projects open when invoked |

All-open review is a separate command to keep the default scope predictable. Local PSDs, PSBs and valid remembered Smart Area project locations are eligible. Unsupported modes, unsaved projects and unmapped temporary PSBs are skipped. The service resolves folders ahead of modal work and rechecks IDs, paths, dimensions, mode and depth. Each size starts from a fresh merged duplicate, uses sRGB and caps the long edge at source resolution. The suffix in `Frame — Review 2048px.png` describes the preset even for a smaller original.

Existing names receive numbered alternatives. PNG structure and CRCs are verified before promotion. No clipboard write occurs. A project error stops its remaining sizes and permits the next project to run. Cancellation stops the queue. Files already saved remain on disk. The operation report includes partial counts and per-project results. Focus is restored when the host still allows it.

## Quick Launch and panel

- Press **Ctrl+K / Cmd+K** or **/** in the focused panel, then **Enter** to repeat the newest of three distinct command and parameter combinations. **Alt+Enter** or **Ctrl+Shift+Enter** repeats directly. A valid invocation is remembered before host execution, so it remains available after host cancellation. Repeating uses the current target document with the captured options, including the original PNG conflict policy.
- **Alt+P**, **Pin** or Alt-click a row to store a favorite. **Alt+F** filters to favorites. Arrow keys select configurations and Enter runs one. Try `diff 18`, `маска 15`, `batch 2048` or `все документы 1200`. Executing a numeric query stores that parameter. Pinning a query and replaying saved entries leave current settings alone.
- History and up to 32 favorites are local under `photoshoptool.quickLaunch.v1`. Only validated command IDs and parameters are stored. No paths, search strings or document IDs are saved there. Invalid entries are ignored. Settings snapshots include the mask and batch groups but exclude launch history and favorites.
- The panel uses physical key codes for RU/EN input, keyboard-only focus rings and short shared fades that respect Reduce motion. Hovering over results keeps the keyboard choice stable. The compact header, wrapped parameter labels and DIFF tag support narrow and icon-only layouts.
- The static checker scans JavaScript under `plugin/ui/` for chromatic long hex, shorthand hex, RGB/HSL family functions, inset box shadows, left rules and pseudo-elements. Theme tokens and equal-channel long hex are supported. Static checks do not inspect the colors rendered by native Photoshop widgets.

## Verification

Node.js 24.24.0 and npm 11.21.3. No installation step is needed. The supplied baseline passed 261/261 tests. Round 2 adds 49 tests.

| Check | Result |
| --- | --- |
| `npm test` | 310 passed, zero failures, cancellations or skips |
| `npm run build` | Reproducible CCX with 50 entries, manifest first, both licenses included |
| `npm run check` | Syntax, version, registry, manifest, permissions, runtime imports and UI checks passed |
| Independent checks | Seven injected UI violations rejected. Offline pixel checker passed known-good RGB/RGBA encodings and rejected both unmasked and fully hidden controls. |
| Patch replay | Applying the ZIP to a clean copy of the input, running all three commands again and comparing the installer byte for byte reproduced the release. |

### Pixel check for a live Photoshop installation

From the complete updated source tree, run `node scripts/mask-probe.cjs make mask-test` with a new folder name. This optional development check runs outside the plugin.

1. Open `original.png` from that folder as 8-bit RGB. Open `edit.png` with the same profile interpretation. Duplicate its layer into the original document at the exact same position. Keep the 128 × 96 canvas unchanged.
2. Select both layers, put the edit on top and run **Edit Mask** with threshold 12, expand 0 and feather 0. The expected edit is a 32 × 32 square. Every exterior channel in the upper frame has drifted by two levels.
3. Save a full-resolution, non-interlaced RGB PNG copy as `mask-test/result.png` without resizing, changing profiles or reducing colors. Keep both layers visible.
4. Run `node scripts/mask-probe.cjs check mask-test/result.png`. A pass requires **0 mismatches** among 11,264 exterior pixels and 1,024 edit pixels. The command exits with an error on drift, missing edits, transparency or invalid input. The checker decodes this controlled fixture only. Routine PNG exports still validate structure and CRCs.

### Further native checks outstanding

- Verify install and upgrade on Photoshop 26.9+ with real user preferences. Check docked 176 × 96 and floating layouts, host themes, RU/EN shortcuts, focus, motion, and keyboard and pointer pinning.
- Compare RGB and grayscale pairs at 8 and 16 bits, including a Smart Object, identical frames, an existing feathered selection, a noisy background, and an edge near the canvas boundary. Check mask focus, unchanged layer bytes, one Undo, cancellation and absence of leftover channels or scratch documents.
- Try mixed saved and unsaved projects with existing outputs. Verify suffixes, sizes, profiles, source save state, original focus and clipboard integrity. Cancel during the second size and reconcile the report with the files on disk.
- Reload the panel and repeat a pinned command after changing its default. Check that the new default stays in place. Test Settings export and import under both a fresh and an upgraded profile.

Photoshop and Creative Cloud Desktop were unavailable in the build environment. The automated suite uses host and DOM doubles. It cannot certify native rendering, installation, clipboard behavior or exact Photoshop pixel results.
