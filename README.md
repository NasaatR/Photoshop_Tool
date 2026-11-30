# Photoshop Tool

[![Check toolbox](https://github.com/NasaatR/Photoshop_Tool/actions/workflows/check.yml/badge.svg?branch=develop)](https://github.com/NasaatR/Photoshop_Tool/actions/workflows/check.yml)
![Version](https://img.shields.io/badge/version-v2.8%20(2.8.0)-222222)
![Photoshop](https://img.shields.io/badge/Photoshop-26.9%2B%20UXP%20v5-222222)
![Dependencies](https://img.shields.io/badge/dependencies-0-222222)
[![License: MIT](https://img.shields.io/badge/license-MIT-222222)](LICENSE)

Modular Adobe Photoshop UXP toolbox by NasaatR for one-click lossless PNG export/copy, Smart Area extraction, layered Quick PSD saves, pixel selection steps, and nondestructive layer workflows. All 14 commands share one registry, single-flight modal runner, preference store, and diagnostic reporter.

[Инструкция на русском](README.ru.md)

## Download and install

**Latest release (v2.8 / native 2.8.0):** [Download Photoshop-Tool-v2.8.ccx](https://github.com/NasaatR/Photoshop_Tool/raw/refs/heads/develop/dist/Photoshop-Tool-v2.8.ccx) · [SHA-256](dist/SHA256SUMS.txt)

1. Close Photoshop, double-click `Photoshop-Tool-v2.8.ccx`, and confirm install/update in Creative Cloud Desktop (unload any UDT dev copy first).
2. Open Photoshop → **Plugins → Photoshop Tool → Photoshop Tool**.
3. Approve file (`fullAccess`) and clipboard (`readAndWrite`) permissions. Export resolves the saved PSD's folder automatically with no folder picker.

Plugin ID `com.nasaat.pngrelay`, menu command IDs, and legacy `pngrelay.*` preferences remain preserved from PNG Relay. Source and `.ccx` packages live on branch `develop` (`main` stays unchanged).

## Features and tools

| Group | Tool (Panel label) | Default | Behavior |
| --- | --- | --- | --- |
| **Export & copy** | **PNG + Copy** | Visible | Export full-resolution lossless 8/16-bit PNG beside the PSD and copy the visible composition. |
| **Export & copy** | **Copy** | Visible | Copy the entire visible composition once (ignoring selection/active layer). No files saved; works on unsaved docs. |
| **Export & copy** | **Smart Area** | Visible | Extract selection (or full canvas) to an embedded Smart Object with a one-pass baked pixel mask (`Feather = 0`), open contents, export PNG, and copy. |
| **Export & copy** | **Quick PSD** | Visible | Save a local image as a layered PSD beside its original with collision numbering and continue editing in it (existing PSD/PSB saves in place). |
| **Export & copy** | **PNG only** | Hidden | Save lossless PNG without changing the clipboard; works with Export Clipboard disabled. |
| **Area & transform** | **Fill Layer** | Visible | Scale one unlocked layer proportionally to cover and center on canvas in one undo step without rasterizing. |
| **Area & transform** | **Expand Selection** | Visible | Grow pixel selection outward (`1–500 px`, default `8 px`) with quick-step presets in one undo step. |
| **Area & transform** | **Contract Selection** (`Contract`) | Hidden | Shrink pixel selection inward (`1–500 px`, default `8 px`). Enable in **Buttons** or launch from Quick Command Palette. |
| **Area & transform** | **Camera Raw** | Visible | Convert selected layers (or visible composite) to a Smart Object and open Camera Raw as an editable Smart Filter. |
| **Area & transform** | **Mask** | Visible | Add a full black Hide All mask, or invert the entire existing pixel mask while preserving density, feather, and selection. |
| **Layers** | **Smart Object** | Visible | Convert selected layers/groups in place, or stamp visible layers when none is selected. Reuses existing Smart Objects. |
| **Layers** | **Curves** | Visible | Add a neutral Curves adjustment clipped directly above one selected layer/group. |
| **Layers** | **Hue / Sat** | Visible | Add a neutral Hue/Saturation adjustment clipped directly above one selected layer/group. |
| **Layers** | **Solid Color** | Visible | Open Photoshop's native color picker and insert an unclipped Solid Color fill above any clipping chain. |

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
| `expand 24` · `contract 16` · `smart 12.5` · `png 0` | Inside Quick Command Palette | Validate, preview (`Set … · Run`), save that scoped parameter, and run immediately (`Out of range` blocks safely). |
| `Arrow` / `Home` / `End` / `Enter` / `Escape` | Palette, tabs, swatches, modal | Navigate controls/swatches or dismiss overlays in priority order (`Accent popover → Accent revert → Quick launch → Tooltip → Import panel → Arrange → Settings`). |

- **Native Spectrum UXP controls & workflow profiles:** `<sp-radio-group>` for Density, Corners, Theme (`Auto`/`Dark`/`Light`), PNG conflict mode, and import visibility mode; `<sp-switch>` for Button labels; `<sp-checkbox>` for tool visibility and sRGB; explicit-width `<sp-dropdown>` for **Appearance presets** (`Compact · Rounded`, `Compact · Square`, `Compact · Icons Only`, `Roomy · Labels`, `Roomy · Icons Only`, `Minimal · 36 px`), **Workflow presets** (`Balanced · Replace`, `Iterative · Numbered PNG`, `Web · sRGB + Small`, `Archival · Stop + Fast 0`), and **Expand / Contract** quick steps.
- **Strict `R=G=B` monochrome & WCAG 2.2 AA contrast:** All neutral surfaces, borders, inputs, dialogs, and `<sp-popover>` / `<sp-menu>` overlays use pure `R=G=B` grays meeting WCAG 2.2 AA (`>= 4.5:1` text, `>= 3.0:1` UI boundaries). Optional **Accent color** accepts `#RGB`, `#RRGGBB`, `rgb()`, `hsl()`, or `Monochrome` with a `HEX`/`RGB`/`HSL` format toggle, swatch grid (`Arrow`/`Home`/`End`), live WCAG contrast readout, `Escape` draft revert, and automatic high-contrast `--focus-ring` fallback when an accent has `< 3:1` contrast.
- **Sliders, baseline status & `Modified` markers:** Every `<sp-slider>` pairs with an exact numeric field and **Reset** button; rails extend dynamically (`36–4096 px`, `1–500 px`, `0–100%`), deduplicate `Enter` + `blur` commits (while still retrying after failed storage writes), preserve `0`/`false`, and reset cleanly on slider double-click. **Snapshots & Defaults** displays your live baseline (`Factory defaults` vs `Local custom defaults · N modified`) and highlights modified **Reset** controls with zero layout shift.
- **Buttons filter & arrange:** Search/filter tools in **Buttons** (with live empty-state status), recover via **Show all** / **Defaults**, or reorder within sections via drag, two-click pick, or `Arrow` keys.

## Settings snapshot copy / paste workflow

Settings snapshots export strictly allowlisted local JSON (`schema: 1`, units, `appearance`, `actions`, `visibility`, `order`) with **zero local paths, tokens, or secrets**, and never read the system clipboard:

| Control | Location | Purpose |
| --- | --- | --- |
| **Copy appearance** | Settings → View → Snapshots & Defaults | Copy visual preview values (`theme`, `size`, `corners`, `labels`, `buttonSize`, `accentColor`). |
| **Copy all** | Settings → View → Snapshots & Defaults | Copy full configuration (`appearance`, `actions`, `visibility`, `order`). |
| **Export defaults** | Settings → View → Snapshots & Defaults | Copy your active local or factory baseline (`local-defaults` / `factory-defaults`). |
| **Paste / Import** | Settings → View → Snapshots & Defaults | Paste JSON (`Ctrl+V`), inspect live **Pre-flight diff**, pick **Merge** or **Replace** for button visibility, then click **Apply live** or **Save as local default**. |
| **Save as default** / **Reset appearance** / **Factory defaults** | Settings → View → Snapshots & Defaults | Promote current settings to `photoshoptool.defaults.v1`, reset appearance to active defaults, or clear custom defaults. |
| **Reset actions** | Settings → Actions | Reset Expand, Contract, Smart Area, and PNG export settings to active defaults. |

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

- **Verified locally (Node 26 + mocks + build):** `npm test` (210/210 tests passing across core, color formats, WCAG 2.2 AA contrast & focus fallbacks, layout-independent `KeyboardEvent.code` shortcuts, Repeat Last single-write persistence, Quick Command Palette & inline parameter runs, baseline/modified tracking & `Escape` revert, workflow presets, scoped partial snapshot imports, export, Smart Area, Quick PSD, Expand/Contract Selection, layers, sliders, tooltips, viewport, settings window, listener lifecycle, and UXP CSS rules), `npm run build`, `npm run check`, and independent Python `zipfile` CCX archive verification (43 entries, SHA-256 `fbdfaea9ef7054af87fa8a23e6adb4dff29c60619fa90fda128ea3bd79937976`).
- **Not verified in live Photoshop here:** Native Photoshop `26.9+` Windows rendering of `<sp-radio-group>`, `<sp-switch>`, `<sp-dropdown>`, `<sp-popover>`, command palette layout, modal focus/scroll, live Stamp Visible/selection alpha/Gaussian blur, and Microsoft Defender acceptance remain unverified without a live Photoshop host run.

Original project: **[NasaatR/Photoshop_Tool](https://github.com/NasaatR/Photoshop_Tool)** · [MIT License](LICENSE) · Bundled icons from [Lucide](https://github.com/lucide-icons/lucide) ([LICENSE-LUCIDE.txt](LICENSE-LUCIDE.txt)). Understated UI credit: **Made by Nasaat**.
