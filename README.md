# Photoshop Tool

[![Check toolbox](https://github.com/NasaatR/Photoshop_Tool/actions/workflows/check.yml/badge.svg?branch=develop)](https://github.com/NasaatR/Photoshop_Tool/actions/workflows/check.yml)
![Version](https://img.shields.io/badge/version-v3.2%20(3.2.0)-222222)
![Photoshop](https://img.shields.io/badge/Photoshop-26.9%2B%20UXP%20v5-222222)
![Dependencies](https://img.shields.io/badge/dependencies-0-222222)
[![License: MIT](https://img.shields.io/badge/license-MIT-222222)](LICENSE)

Photoshop Tool by NasaatR brings 17 commands for PNG export, layered PSD saves, selections and layers to a single UXP panel. Use the panel, Photoshop menu or Quick Launch.

[Инструкция на русском](README.ru.md)

## Download and install

**Latest release (v3.2 / native 3.2.0):** [Download Photoshop-Tool-v3.2.ccx](https://github.com/NasaatR/Photoshop_Tool/raw/refs/heads/develop/dist/Photoshop-Tool-v3.2.ccx) · [SHA-256](dist/SHA256SUMS.txt)

1. Close Photoshop, double-click `Photoshop-Tool-v3.2.ccx`, and confirm install/update in Creative Cloud Desktop (or build locally with Node.js 22+: `npm run build`, zero dependencies; unload any UDT dev copy first).
2. Open Photoshop → **Plugins → Photoshop Tool → Photoshop Tool**.
3. Approve file (`fullAccess`) and clipboard (`readAndWrite`) permissions. Export resolves the saved PSD's folder automatically with no folder picker.

The plugin retains `com.nasaat.pngrelay`, panel ID `relayPanel`, all original command IDs and the legacy `pngrelay.*` preference keys. Source and `.ccx` packages live on branch `develop` (`main` stays unchanged). See [ASTRA_CHANGES.md](ASTRA_CHANGES.md) for the v3.2 release notes and native host checklist.

## Features and tools

| Group | Tool (Panel label) | Default | Behavior |
| --- | --- | --- | --- |
| **Export & copy** | **PNG + Copy** | Visible | Export full-resolution lossless 8/16-bit PNG beside the PSD and copy the visible composition. |
| **Export & copy** | **Copy** | Visible | Copy the entire visible composition once (ignoring selection/active layer). No files saved; works on unsaved docs. |
| **Export & copy** | **Smart Area** | Visible | Extract selection (or full canvas) to an embedded Smart Object with a one-pass baked pixel mask (`Feather = 0`), open contents, export PNG, and copy. |
| **Export & copy** | **Quick PSD** | Visible | Save a local image as a layered PSD beside its original with collision numbering and continue editing in it (existing PSD/PSB saves in place). |
| **Export & copy** | **PNG only** | Hidden | Save lossless PNG without changing the clipboard; works with Export Clipboard disabled. |
| **Export & copy** | **Review PNG** | Hidden | Save a numbered sRGB PNG beside the project, without upscaling or copying. The long edge defaults to 1600 px and accepts 64–8192 px. |
| **Area & transform** | **Fill Layer** | Visible | Scale one unlocked layer proportionally to cover and center on canvas in one undo step without rasterizing. |
| **Area & transform** | **Fit Layer** | Hidden | Center one layer and fit all its content inside the canvas. May leave margins. |
| **Area & transform** | **Expand Selection** | Visible | Grow pixel selection outward (`1–500 px`, default `8 px`) with quick-step presets in one undo step. |
| **Area & transform** | **Contract Selection** (`Contract`) | Hidden | Shrink pixel selection inward (`1–500 px`, default `8 px`). Enable in **Buttons** or launch from Quick Command Palette. |
| **Area & transform** | **Camera Raw** | Visible | Convert selected layers (or visible composite) to a Smart Object and open Camera Raw as an editable Smart Filter. |
| **Area & transform** | **Mask** | Visible | Add a full black Hide All mask, or invert the entire existing pixel mask while preserving density, feather, and selection. |
| **Layers** | **Smart Object** | Visible | Convert selected layers/groups in place, or stamp visible layers when none is selected. Reuses existing Smart Objects. |
| **Layers** | **Curves** | Visible | Add a neutral Curves adjustment clipped directly above one selected layer/group. |
| **Layers** | **Hue / Sat** | Visible | Add a neutral Hue/Saturation adjustment clipped directly above one selected layer/group. |
| **Layers** | **Solid Color** | Visible | Open Photoshop's native color picker and insert an unclipped Solid Color fill above any clipping chain. |
| **Layers** | **Stamp Visible** | Hidden | Create a merged pixel copy at the top of the stack while preserving the original layers and selection. |

### Export & scene safety

- **Full-fidelity PNG pipeline:** Exports from one temporary merged document (never reopens saved PNGs), verifies binary signature/dimensions/depth/mode/CRCs before committing, and supports **Replace**, **Numbered** (`Name (2).png`), or **Stop** on conflict (**Actions → PNG export**).
- **Atomic-style backup & diagnostics:** Replacements stage a temporary backup and restore on failure. Diagnostics (**Copy report** / **Save .txt**) keep the last 8 operations, 100 session events, and active sanitized `configuration` (`defaultsCustom`, `lastTool`, `actions`) with Windows/Unix local paths redacted.
- **No silent mutations:** Layer/selection commands revalidate `targetLayersIDs` inside `executeAsModal`, run single-flight, guard `Background` clipping/mask targets up front, block execution while Settings are open, and roll back via `suspendHistory` on error or cancellation.

## Interface, presets, and keyboard shortcuts

The sticky single-row panel header keeps **Quick launch**, **Arrange**, **Labels**, and **Settings** accessible down to `176×96`, with middle-truncated status filenames (`… (2).png`) and expandable details. Settings open in a resizable native modal (`300×260`–`1200×1200`) with **View**, **Buttons**, **Actions**, and **Help** tabs.

| Shortcut / Input | Scope | Action |
| --- | --- | --- |
| `/` or `Ctrl+K` (`Cmd+K`) | Focused panel (outside text inputs) | Open **Quick Command Palette** (layout-independent `KeyboardEvent.code` for EN/RU/FR). |
| `Ctrl+Shift+Enter` or `Alt+Enter` | Focused panel (outside text inputs) | Repeat persisted **Last** tool (`photoshoptool.lastTool.v1`), or open palette if none yet. |
| `Ctrl+,` (`Cmd+,`) | Focused panel (outside text inputs) | Open **Settings** modal. |
| `Alt+1` through `Alt+9` | Panel focus | Run one of the first nine visible tools in its current position. **Buttons** shows the assigned numbers. |
| `proof 1200` · `превью 1200` · `область 12,5` · `сжать 6` | Quick Launch | Set a review edge in pixels, Smart Area blur in percent, or a selection contraction in pixels. Both decimal separators work in search. |
| `expand 24` · `contract 16` · `smart 12.5` · `png 0` | Inside Quick Command Palette | Validate, preview (`Set … · Run`), save that scoped parameter, and run immediately (`Out of range` blocks safely). |
| `Arrow` / `Home` / `End` / `Enter` / `Escape` | Palette, tabs, swatches, modal | Navigate controls/swatches or dismiss overlays in priority order (`Accent popover → Accent revert → Quick launch → Tooltip → Import panel → Arrange → Settings`). |

- **Native Spectrum UXP controls & workflow profiles:** `<sp-radio-group>` for Density, Corners, Theme (`Auto`/`Dark`/`Light`), PNG conflict mode, and import visibility mode; `<sp-switch>` for Button labels; `<sp-checkbox>` for tool visibility and sRGB; explicit-width `<sp-picker>` for **Appearance presets** (`Compact · Rounded`, `Compact · Square`, `Compact · Icons Only`, `Roomy · Labels`, `Roomy · Icons Only`, `Minimal · 36 px`), **Workflow presets** (`Balanced · Replace`, `Iterative · Numbered PNG`, `Web · sRGB + Small`, `Archival · Stop + Fast 0`), and **Expand / Contract** quick steps.
- All plugin-defined colors use equal RGB channels. Legacy hex, RGB and HSL accents convert to neutral grays. A glyph and text identify each status. **View → Reduce motion** disables brief fades. Each settings tab remembers its scroll position during the session.
- Double-click any of the six sliders or use **Reset** to restore its active default. You can also type a precise value and press Enter. **Review PNG** stores the long edge independently of the full-size PNG settings.
- **Buttons filter & arrange:** Search/filter tools in **Buttons** (with live empty-state status), recover via **Show all** / **Defaults**, or reorder within sections via drag, two-click pick, or `Arrow` keys.

## Settings snapshot copy / paste workflow

In **View → Snapshots & Defaults**, copy local settings as JSON. Snapshots exclude document paths and account data. The plugin never reads the clipboard. Import validates the values first. If a write fails, the plugin tries to restore the previous values and reports whether recovery succeeded.

| Control | Location | Purpose |
| --- | --- | --- |
| **Copy appearance** | Settings → View → Snapshots & Defaults | Copy visual preview values (`theme`, `size`, `corners`, `labels`, `buttonSize`, `accentColor`, `reduceMotion`). |
| **Copy settings** | Settings → View → Snapshots & Defaults | Copy full configuration (`appearance`, `actions`, `visibility`, `order`). |
| **Export defaults** | Settings → View → Snapshots & Defaults | Copy your active local or factory baseline (`local-defaults` / `factory-defaults`). |
| **Paste / Import** | Settings → View → Snapshots & Defaults | Paste JSON (`Ctrl+V`), inspect live **Pre-flight diff**, pick **Merge** or **Replace** for button visibility, then click **Apply live** or **Save as local default**. |
| **Save as default** / **Reset appearance** / **Factory defaults** | Settings → View → Snapshots & Defaults | Promote current settings to `photoshoptool.defaults.v1`, reset appearance to active defaults, or clear custom defaults. |
| **Reset actions** | Settings → Actions | Restore the active defaults for selections, Smart Area, Review PNG and full-size PNGs. |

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
npm run check   # Verify syntax, registry/manifest parity, UXP imports, and no clipboard reads
```

Zero npm dependencies. Strictly adheres to Adobe UXP CSS rules (Flexbox only—no CSS Grid, no `font` shorthand, no `text-transform`, no CSS transitions/keyframes, `<sp-popover>` above textfields).

## Verified checks and host scope

Version 3.2 passed 261/261 automated host and DOM tests, reproducible CCX packaging (46 entries, SHA-256 `2cc7beab1c4f529988d02023a8142927715a5f072edef6b9f7541314f2dcce71`), and static checks. Interactive live Photoshop visual/workflow verification remains outstanding; see the checklist in [ASTRA_CHANGES.md](ASTRA_CHANGES.md).

Original project: **[NasaatR/Photoshop_Tool](https://github.com/NasaatR/Photoshop_Tool)** · [MIT License](LICENSE) · Bundled icons from [Lucide](https://github.com/lucide-icons/lucide) ([LICENSE-LUCIDE.txt](LICENSE-LUCIDE.txt)). Understated UI credit: **Made by Nasaat**.
