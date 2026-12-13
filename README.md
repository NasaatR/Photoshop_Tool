# Photoshop Tool

[![Check toolbox](https://github.com/NasaatR/Photoshop_Tool/actions/workflows/check.yml/badge.svg?branch=develop)](https://github.com/NasaatR/Photoshop_Tool/actions/workflows/check.yml)
![Version](https://img.shields.io/badge/version-v3.5%20(3.5.0)-222222)
![Photoshop](https://img.shields.io/badge/Photoshop-26.9%2B%20UXP%20v5-222222)
![Dependencies](https://img.shields.io/badge/dependencies-0-222222)
[![License: MIT](https://img.shields.io/badge/license-MIT-222222)](LICENSE)

Photoshop Tool by NasaatR brings 24 commands for PNG export, layered PSD saves, selections and layers to a single UXP panel. Use the panel, Photoshop menu or Quick Launch.

[Инструкция на русском](README.ru.md)

## Download and install

**v3.5 · native 3.5.0** · [Photoshop-Tool-v3.5.ccx](dist/Photoshop-Tool-v3.5.ccx) · [SHA-256](dist/SHA256SUMS.txt)

1. Unload any development copy in UDT and close Photoshop. Double-click `Photoshop-Tool-v3.5.ccx` from the extracted `dist` folder. Confirm the installation in Creative Cloud Desktop.
2. Open Photoshop → **Plugins → Photoshop Tool → Photoshop Tool**.
3. Approve file (`fullAccess`) and clipboard (`readAndWrite`) permissions. Export resolves the saved PSD's folder automatically with no folder picker.

The `develop` update preserves `com.nasaat.pngrelay`, panel ID `relayPanel`, the original commands and legacy `pngrelay.*` preferences. See [Round 2 release notes and Photoshop checks](ASTRA_CHANGES_R2.md) for source installation and verification.

## Folder Mask and Quick actions

1. Place `shot_before.png` and `shot_after.png` in one local folder. Prefixes also work, as do matching stems in `Before/` and `After/`. Supported inputs are PNG, JPEG, BMP, TIFF and PSD. Close the paired files first. Each pair must have matching dimensions, profile, pixel aspect, color mode and depth, with opaque full-canvas pixels in RGB or Grayscale at 8 or 16 bpc.
2. Run **Quick actions → Folder Mask**. Photoshop reads each pair serially. The threshold is inclusive on the largest absolute channel difference in 8-bit levels. Use **Settings → Actions → Change-Only Edit Mask** for threshold (12), expansion (0 px), inward feather (0 px) and changing the session folder. Global color shifts or misalignment can reveal a large part of the edit.
3. Check **Change Masks** inside the selected folder. The lower layer holds the original composite and the upper layer contains the edit with an editable mask. Before assigning a final filename the tool reopens each staged PSD and compares the entire base, saved mask, protected composite pixels and fully revealed pixels against the inputs decoded by Photoshop. A mismatch prevents publication. This does not reproduce the original file encoding or preserve each source's internal layer structure.
4. Missing or ambiguous partners are skipped. Existing outputs are numbered on rerun. Cancel through Photoshop. Earlier verified files remain. Inspect any `PT-pending-*.psd` after interruption before removing it. Resolve the cause and rerun with the remaining pairs. No input is saved.

**Retouch** adds a blank layer. Choose Current & Below in the brush. **Grain** adds a separate 35% Overlay layer with monochromatic Gaussian noise. **Freq. Sep.** splits the visible RGB composite into a blurred Low layer and a Linear Light High layer. The starting radius scales with the shorter edge, from 1 to 20 px. Each command uses one history step.

**Settings → View → Snapshots** lets you copy all settings, restore the latest successful copy from this panel session or import a JSON file in one step. Paste / Import offers a preview. Section resets use your active defaults. Session folders are excluded. Neutral surfaces retain color on status dots, mask icons, active controls and category headings.

## Features and tools

| Group | Tool (Panel label) | Default | Behavior |
| --- | --- | --- | --- |
| **Export & copy** | **PNG + Copy** | Visible | Export full-resolution lossless 8/16-bit PNG beside the PSD and copy the visible composition. |
| **Export & copy** | **Copy** | Visible | Copy the entire visible composition once (ignoring selection/active layer). No files saved; works on unsaved docs. |
| **Export & copy** | **Smart Area** | Visible | Extract selection (or full canvas) to an embedded Smart Object with a one-pass baked pixel mask (`Feather = 0`), open contents, export PNG, and copy. |
| **Export & copy** | **Quick PSD** | Visible | Save a local image as a layered PSD beside its original with collision numbering and continue editing in it (existing PSD/PSB saves in place). |
| **Export & copy** | **PNG only** | Hidden | Save lossless PNG without changing the clipboard; works with Export Clipboard disabled. |
| **Export & copy** | **Review PNG** | Hidden | Save a numbered sRGB PNG beside the project, without upscaling or copying. The long edge defaults to 1600 px and accepts 64–8192 px. |
| **Export & copy** | **Batch Review PNG** | Hidden | Export one or more review sizes for the active project. |
| **Export & copy** | **Review All Open Docs** | Hidden | Apply those sizes to eligible open projects. The report lists saved files and skipped or failed projects. |
| **Area & transform** | **Fill Layer** | Visible | Scale one unlocked layer proportionally to cover and center on canvas in one undo step without rasterizing. |
| **Area & transform** | **Fit Layer** | Hidden | Center one layer and fit all its content inside the canvas. May leave margins. |
| **Area & transform** | **Expand Selection** | Visible | Grow pixel selection outward (`1–500 px`, default `8 px`) with quick-step presets in one undo step. |
| **Area & transform** | **Contract Selection** (`Contract`) | Hidden | Shrink pixel selection inward (`1–500 px`, default `8 px`). Enable in **Buttons** or launch from Quick Command Palette. |
| **Area & transform** | **Camera Raw** | Visible | Convert selected layers (or visible composite) to a Smart Object and open Camera Raw as an editable Smart Filter. |
| **Area & transform** | **Mask** | Visible | Add a full black Hide All mask, or invert the entire existing pixel mask while preserving density, feather, and selection. |
| **Area & transform** | **Change-Only Edit Mask** (`Edit Mask`) | Visible | Compare two selected frames and add an editable pixel mask to the upper layer in one undo step. |
| **Layers** | **Smart Object** | Visible | Convert selected layers/groups in place, or stamp visible layers when none is selected. Reuses existing Smart Objects. |
| **Layers** | **Curves** | Visible | Add a neutral Curves adjustment clipped directly above one selected layer/group. |
| **Layers** | **Hue / Sat** | Visible | Add a neutral Hue/Saturation adjustment clipped directly above one selected layer/group. |
| **Layers** | **Solid Color** | Visible | Open Photoshop's native color picker and insert an unclipped Solid Color fill above any clipping chain. |
| **Layers** | **Stamp Visible** | Hidden | Create a merged pixel copy at the top of the stack while preserving the original layers and selection. |

### Export & scene safety

- **Full-fidelity PNG pipeline:** Exports from one temporary merged document (never reopens saved PNGs), verifies binary signature/dimensions/depth/mode/CRCs before committing, and supports **Replace**, **Numbered** (`Name (2).png`), or **Stop** on conflict (**Actions → PNG export**).
- **Atomic-style backup & diagnostics:** Replacements stage a temporary backup and restore on failure. Diagnostics (**Copy report** / **Save .txt**) keep the last 8 operations, 100 session events, and active sanitized `configuration` (`defaultsCustom`, `lastTool`, `actions`) with Windows/Unix local paths redacted.
- **No silent mutations:** Layer/selection commands revalidate `targetLayersIDs` inside `executeAsModal`, run single-flight, guard `Background` clipping/mask targets up front, block execution while Settings are open, and roll back via `suspendHistory` on error or cancellation.

## Restore a frame after an AI edit

1. Place the aligned edit above the opaque full-canvas original. Select both layers in the same group or at the root. Use two visible, unclipped pixel layers or Smart Objects in Normal mode at 100% opacity and fill. Unlock the edit and start with no pixel mask on it. Use RGB or grayscale at 8 or 16 bits per channel.
2. Click **Edit Mask** (DIFF). A temporary document isolates the pair for Difference, desaturation and threshold. The upper frame gets a reveal mask, or a black mask if no changes pass the threshold. The original pixel selection is restored.
3. For a different result, undo once and adjust **Settings → Actions → Change-Only Edit Mask**. Start at threshold **12** (1–255), expand **0 px** (0–500) and feather **0 px** (off or 0.1–250). Raise the threshold to suppress noise. Expansion admits nearby pixels. Feathering stays inside that boundary. Inspect the mask before export, especially for displaced frames or global color shifts.

## Review a project or a set of open projects

In **Settings → Actions**, choose one or more long edges for Batch Review PNG from 1200, 1600, 2048 and 3840 px. The initial selection is 1600. Enable the two batch buttons in **Buttons** or run them from Quick Launch or the Photoshop menu. **Review All Open Docs** is a separate command. Each size uses a fresh render of the source, capped at its native resolution. Files such as `Frame — Review 1200px.png` are saved beside eligible local projects in sRGB, with numbering on collision. The clipboard stays unchanged. Files already saved remain on disk after cancellation.

## Interface, presets, and keyboard shortcuts

The sticky single-row panel header keeps **Quick launch**, **Arrange**, **Labels**, and **Settings** accessible down to `176×96`, with middle-truncated status filenames (`… (2).png`) and expandable details. Settings open in a resizable native modal (`300×260`–`1200×1200`) with **View**, **Buttons**, **Actions**, and **Help** tabs.

| Shortcut / Input | Scope | Action |
| --- | --- | --- |
| `/` or `Ctrl+K` (`Cmd+K`) | Focused panel (outside text inputs) | Open **Quick Command Palette** (layout-independent `KeyboardEvent.code` for EN/RU/FR). |
| `Ctrl+Shift+Enter` or `Alt+Enter` | Panel outside text fields | Repeat the last invocation with its saved parameters on the current document. |
| `Enter` with an empty search | Quick Launch | Run the selected command. The newest of three recent command and parameter combinations comes first. |
| `Alt+P` or Alt-click a row | Quick Launch | Pin or unpin an exact configuration without executing it. |
| `Alt+F` | Quick Launch | Toggle the favorites list. Press Enter to run a favorite. |
| `diff 18` · `маска 15` · `batch 2048` · `review all 1200` | Quick Launch | Set a threshold or a single batch preset and run the matching command. |
| `Ctrl+,` (`Cmd+,`) | Focused panel (outside text inputs) | Open **Settings** modal. |
| `Alt+1` through `Alt+9` | Panel focus | Run one of the first nine visible tools in its current position. **Buttons** shows the assigned numbers. |
| `proof 1200` · `превью 1200` · `область 12,5` · `сжать 6` | Quick Launch | Set a review edge in pixels, Smart Area blur in percent, or a selection contraction in pixels. Both decimal separators work in search. |
| `expand 24` · `contract 16` · `smart 12.5` · `png 0` | Inside Quick Command Palette | Validate, preview (`Set … · Run`), save that scoped parameter, and run immediately (`Out of range` blocks safely). |
| `Arrow` / `Home` / `End` / `Enter` / `Escape` | Palette, tabs, swatches, modal | Navigate controls/swatches or dismiss overlays in priority order (`Accent popover → Accent revert → Quick launch → Tooltip → Import panel → Arrange → Settings`). |

- **Native Spectrum UXP controls & workflow profiles:** `<sp-radio-group>` for Density, Corners, Theme (`Auto`/`Dark`/`Light`), PNG conflict mode, and import visibility mode; `<sp-switch>` for Button labels; `<sp-checkbox>` for tool visibility and sRGB; explicit-width `<sp-picker>` for **Appearance presets** (`Compact · Rounded`, `Compact · Square`, `Compact · Icons Only`, `Roomy · Labels`, `Roomy · Icons Only`, `Minimal · 36 px`), **Workflow presets** (`Balanced · Replace`, `Iterative · Numbered PNG`, `Web · sRGB + Small`, `Archival · Stop + Fast 0`), and **Expand / Contract** quick steps.
- All plugin-defined colors use equal RGB channels. Legacy hex, RGB and HSL accents convert to neutral grays. A glyph and text identify each status. **View → Reduce motion** disables brief fades. Each settings tab remembers its scroll position during the session.
- Double-click any of the nine sliders or use **Reset** to restore its active default. You can also type a precise value and press Enter. **Review PNG** stores the long edge independently of the full-size PNG settings.
- History and up to 32 favorites stay on this device. Repeating a saved entry leaves the current settings unchanged. A validated command can enter history even if Photoshop later cancels it.
- **Buttons filter & arrange:** Search/filter tools in **Buttons** (with live empty-state status), recover via **Show all** / **Defaults**, or reorder within sections via drag, two-click pick, or `Arrow` keys.

## Settings snapshot copy / paste workflow

In **View → Snapshots**, copy local settings as JSON. Snapshots exclude document paths and account data. The plugin never reads the clipboard. Import validates the values first. If a write fails, the plugin tries to restore the previous values and reports whether recovery succeeded.

| Control | Location | Purpose |
| --- | --- | --- |
| **Copy appearance** | Settings → View → Local defaults | Copy visual preview values (`theme`, `size`, `corners`, `labels`, `buttonSize`, `accentColor`, `reduceMotion`). |
| **Copy snapshot** | Settings → View → Snapshots | Copy full configuration (`appearance`, `actions`, `visibility`, `order`). |
| **Export defaults** | Settings → View → Local defaults | Copy your active local or factory baseline (`local-defaults` / `factory-defaults`). |
| **Paste / Import** | Settings → View → Snapshots | Paste JSON (`Ctrl+V`), inspect live **Pre-flight diff**, pick **Merge** or **Replace** for button visibility, then click **Apply live** or **Save as local default**. |
| **Save as default** / **Reset appearance** / **Factory defaults** | Settings → View → Local defaults | Promote current settings to `photoshoptool.defaults.v1`, reset appearance to active defaults, or clear custom defaults. |
| **Reset actions** | Settings → Actions | Restore the active defaults for selections, Smart Area, Edit Mask, batch sizes, Review PNG and full-size PNGs. |

If clipboard access is denied during copy, a selectable read-only JSON textarea appears inline so you can copy manually without losing data.

## Architecture and development

| Path | Responsibility |
| --- | --- |
| `plugin/core/` | Registry, single-flight runner, diagnostics, modal/history host helpers, folder access, safe file commit, color helpers, preferences, and snapshots. |
| `plugin/tools/` | Bundled `png`, `psd`, `selection`, and `layers` modules ([tool authoring guide](docs/adding-tools.md)). |
| `plugin/ui/` | Sticky-header panel, Quick Command Palette, modal settings window, Spectrum slider binding, reorder mode, scoped tooltips, capture-phase keyboard focus, viewport sizing, and UXP CSS. |
| `scripts/` | Manifest/metadata generation from `package.json` (`x.y.0` → `vX.Y`), reproducible CCX ZIP packager, and static import/permission checks. |
| `tests/` | Node `--test` suite with mocked Photoshop/UXP/DOM boundaries. |

```sh
npm test        # Run all unit and mocked DOM/UXP tests (Node 22+)
npm run build   # Generate plugin/manifest.json, plugin/product.json, dist/*.ccx & SHA256SUMS.txt
npm run check   # Verify syntax, registry/manifest parity, UXP imports, monochrome UI and no clipboard reads
```

Zero npm dependencies. Strictly adheres to Adobe UXP CSS rules (Flexbox only—no CSS Grid, no `font` shorthand, no `text-transform`, no CSS transitions/keyframes, `<sp-popover>` above textfields).

## Verified checks and host scope

See [Round 2 verification](ASTRA_CHANGES_R2.md) for automated test results, the installer checksum and the remaining native Photoshop checks. The host fixtures simulate selections and pixels. Live Photoshop rendering still needs verification.

Original project: **[NasaatR/Photoshop_Tool](https://github.com/NasaatR/Photoshop_Tool)** · [MIT License](LICENSE) · Bundled icons from [Lucide](https://github.com/lucide-icons/lucide) ([LICENSE-LUCIDE.txt](LICENSE-LUCIDE.txt)). Understated UI credit: **Made by Nasaat**.
