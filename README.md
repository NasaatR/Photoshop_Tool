# Photoshop Tool

Modular Adobe Photoshop UXP toolbox by NasaatR for one-click lossless PNG export/copy, Smart Area extraction, layered Quick PSD saves, pixel selection steps, and nondestructive layer workflows. All 14 commands share one registry, single-flight modal runner, preference store, and diagnostic reporter.

[Инструкция на русском](README.ru.md)

## Download and install

**Latest preview (v2.4 / native 2.4.0):** [Download Photoshop-Tool-v2.4.ccx](https://github.com/NasaatR/Photoshop_Tool/raw/refs/heads/develop/dist/Photoshop-Tool-v2.4.ccx) · [SHA-256](dist/SHA256SUMS.txt).

1. Close Photoshop, double-click the `.ccx` file, and confirm install/update in Creative Cloud Desktop (unload any UDT dev copy first).
2. Open Photoshop → **Plugins → Photoshop Tool → Photoshop Tool**.
3. Approve file (`fullAccess`) and clipboard (`readAndWrite`) permissions. Export resolves the saved PSD's folder automatically with no folder picker.

Plugin ID `com.nasaat.pngrelay`, menu command IDs, and legacy `pngrelay.*` preferences remain preserved from PNG Relay. Source and `.ccx` packages live on branch `develop` (`main` stays unchanged).

## Features and tools

| Group | Tool | Behavior |
| --- | --- | --- |
| **Export & copy** | **PNG + Copy** | Export full-resolution lossless 8/16-bit PNG beside the PSD and copy the visible composition. |
| **Export & copy** | **Copy** | Copy the entire visible composition once (ignoring selection/active layer). No files saved; works on unsaved docs. |
| **Export & copy** | **Smart Area** | Extract selection (or full canvas) to an embedded Smart Object with a one-pass baked pixel mask (`Feather = 0`), open contents, export PNG, and copy. |
| **Export & copy** | **Quick PSD** | Save a local image as a layered PSD beside its original with collision numbering and continue editing in it (existing PSD/PSB saves in place). |
| **Export & copy** | **PNG only** *(hidden by default)* | Save lossless PNG without changing the clipboard; works with Export Clipboard disabled. |
| **Area & transform** | **Fill Layer** | Scale one unlocked layer proportionally to cover and center on canvas in one undo step without rasterizing. |
| **Area & transform** | **Expand Selection** | Grow pixel selection outward (`1–500 px`, default `8 px`) with quick-step presets in one undo step. |
| **Area & transform** | **Contract Selection** *(hidden by default)* | Shrink pixel selection inward (`1–500 px`, default `8 px`). Enable in **Buttons** or bind a Photoshop keyboard shortcut. |
| **Area & transform** | **Camera Raw** | Convert selected layers (or visible composite) to a Smart Object and open Camera Raw as an editable Smart Filter. |
| **Area & transform** | **Mask** | Add a full black Hide All mask, or invert the entire existing pixel mask while preserving density, feather, and selection. |
| **Layers** | **Smart Object** | Convert selected layers/groups in place, or stamp visible layers when none is selected. Reuses existing Smart Objects. |
| **Layers** | **Curves** | Add a neutral Curves adjustment clipped directly above one selected layer/group. |
| **Layers** | **Hue / Sat** | Add a neutral Hue/Saturation adjustment clipped directly above one selected layer/group. |
| **Layers** | **Solid Color** | Open Photoshop's native color picker and insert an unclipped Solid Color fill above any clipping chain. |

### Export & safety behavior
- **Full-fidelity PNG pipeline:** Exports from one temporary merged document (never reopens the saved PNG), checks binary signature/dimensions/depth/mode/CRCs before committing, and supports **Replace**, **Numbered** (`Name (2).png`), or **Stop** on existing-file conflicts (`Actions → PNG export`).
- **Atomic-style backup & recovery:** Existing PNG replacements stage a temporary backup and restore it on commit failure; diagnostics retain the last 8 operations and 100 session events with local paths redacted.
- **No silent mutations:** All layer/selection tools revalidate `targetLayersIDs` inside `executeAsModal`, run in single-flight mode, block document execution while Settings are open, and roll back via `suspendHistory` on error/cancel.

## Settings, snapshots, and shortcuts

The sticky single-row panel header keeps **Arrange**, **Labels**, and **Settings** reachable at all panel heights (`176×96`–`4096×4096`), with middle-truncated status filenames (`… (2).png`) and expandable details. Settings open in a separate resizable native window (**View**, **Buttons**, **Actions**, **Help**) using UXP Spectrum controls:

- **UXP-native controls:** `<sp-radio-group>` for Density, Corners, Theme (`Auto`/`Dark`/`Light`), and PNG conflict mode; `<sp-switch>` for instant Button labels; `<sp-checkbox>` for multi-select button visibility and sRGB conversion; explicit-width `<sp-dropdown>` for Layout presets and Expand quick steps.
- **Strict monochrome & accent color:** All surfaces, borders, cards, inputs, dialogs, and `<sp-popover>` / `<sp-menu>` overlays use pure `R=G=B` neutral grays. Optional **Accent color** uses a compact swatch + editable `#RRGGBB` input + **Reset** + themed `<sp-popover>` picker.
- **Sliders & double-click reset:** Every `<sp-slider>` pairs with an exact numeric field and **Reset** button. Convenience rails expand dynamically for valid typed values (`36–4096 px`, `1–500 px`, `0–100%`). Double-clicking a slider resets it to its default (guarding against late `pointerup`/`change` events) while keeping numeric-field text selection intact.
- **Snapshots & local defaults:** **Copy appearance** exports safe versioned preview JSON; **Copy all** exports full local settings (`appearance`, `actions`, `visibility`, `order`) with zero paths or secrets. **Paste / Import** validates pasted JSON (`Ctrl+V` into the panel—no clipboard reads), applies live, or promotes it to **local defaults** (`Save as local default`), with one-click **Save as default**, **Export defaults**, **Reset appearance**, **Reset actions**, and **Factory defaults**.
- **Buttons filter & arrange:** Search/filter tools in **Buttons**, restore with **Show all** / **Defaults**, or reorder buttons within sections via drag, two-click pick, or `Arrow` keys (`Done` / `Escape` finishes; `Reset order` resets ordering only).
- **Keyboard & shortcuts:** Tab roving (`ArrowLeft`/`ArrowRight`/`Home`/`End`), `PageUp`/`PageDown`/`Home`/`End` scroll navigation, and `Escape` priority dismissal (`Accent popover → Tooltip → Arrange → Settings dialog`). All 14 commands appear in **Plugins → Photoshop Tool** for Photoshop keyboard shortcut assignment.

## Architecture and development

| Path | Responsibility |
| --- | --- |
| `plugin/core/` | Registry, single-flight runner, diagnostics, modal/history host helpers, folder access, safe file commit, preferences, and portable snapshots. |
| `plugin/tools/` | Bundled `png`, `psd`, `selection`, and `layers` modules ([tool authoring guide](docs/adding-tools.md)). |
| `plugin/ui/` | Sticky-header panel, modal settings window, Spectrum slider binding, reorder mode, scoped tooltips, keyboard focus, viewport sizing, and UXP CSS. |
| `scripts/` | Manifest/metadata generation from `package.json` (`x.y.0` → `vX.Y`), reproducible CCX ZIP packager, and static import/permission checks. |
| `tests/` | Node `--test` suite with mocked Photoshop/UXP/DOM boundaries. |

```sh
npm test        # Run all unit and mocked DOM/UXP tests (Node 22+)
npm run build   # Generate plugin/manifest.json, plugin/product.json, dist/*.ccx & SHA256SUMS.txt
npm run check   # Verify syntax, registry/manifest parity, UXP imports, and no clipboard reads
```

Zero npm dependencies. Strictly adheres to Adobe UXP CSS rules (Flexbox only—no CSS Grid, no `font` shorthand, no `text-transform`, no CSS transitions/keyframes, `<sp-popover>` above textfields).

## Verified checks and host scope

- **Verified locally (Node 22 + mocks + build):** `npm test` (188/188 tests passing across core, export, Smart Area, Quick PSD, Expand/Contract Selection, layers, sliders, tooltips, viewport, settings window, snapshots/import, and UXP CSS rules), `npm run build`, `npm run check`, and independent Python `zipfile` CCX archive verification (41 entries).
- **Not verified in live Photoshop here:** Native Photoshop `26.9+` Windows rendering of `<sp-radio-group>`, `<sp-switch>`, `<sp-dropdown>`, `<sp-popover>`, modal focus/scroll, live Stamp Visible/selection alpha/Gaussian blur, and Microsoft Defender acceptance remain unverified without a live Photoshop host run.

Original project: **[NasaatR/Photoshop_Tool](https://github.com/NasaatR/Photoshop_Tool)** · [MIT License](LICENSE) · Bundled icons from [Lucide](https://github.com/lucide-icons/lucide) ([LICENSE-LUCIDE.txt](LICENSE-LUCIDE.txt)). Understated UI credit: **Made by Nasaat**.
