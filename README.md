# Photoshop Tool

Modular Adobe Photoshop UXP toolbox by NasaatR for one-click lossless PNG export/copy, Smart Area extraction, layered Quick PSD saves, pixel selection steps, and nondestructive layer workflows. All 14 commands share one registry, single-flight modal runner, preference store, and diagnostic reporter.

[Инструкция на русском](README.ru.md)

## Download and install

**Latest preview (v2.7 / native 2.7.0):** [Download Photoshop-Tool-v2.7.ccx](https://github.com/NasaatR/Photoshop_Tool/raw/refs/heads/develop/dist/Photoshop-Tool-v2.7.ccx) · [SHA-256](dist/SHA256SUMS.txt)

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
| **Area & transform** | **Contract Selection** *(hidden by default)* | Shrink pixel selection inward (`1–500 px`, default `8 px`). Enable in **Buttons** or launch from Quick Command Palette. |
| **Area & transform** | **Camera Raw** | Convert selected layers (or visible composite) to a Smart Object and open Camera Raw as an editable Smart Filter. |
| **Area & transform** | **Mask** | Add a full black Hide All mask, or invert the entire existing pixel mask while preserving density, feather, and selection. |
| **Layers** | **Smart Object** | Convert selected layers/groups in place, or stamp visible layers when none is selected. Reuses existing Smart Objects. |
| **Layers** | **Curves** | Add a neutral Curves adjustment clipped directly above one selected layer/group. |
| **Layers** | **Hue / Sat** | Add a neutral Hue/Saturation adjustment clipped directly above one selected layer/group. |
| **Layers** | **Solid Color** | Open Photoshop's native color picker and insert an unclipped Solid Color fill above any clipping chain. |

### Export & scene safety
- **Full-fidelity PNG pipeline:** Exports from one temporary merged document (never reopens saved PNGs), verifies binary signature/dimensions/depth/mode/CRCs before committing, and supports **Replace**, **Numbered** (`Name (2).png`), or **Stop** on conflict (**Actions → PNG export**).
- **Atomic-style backup & diagnostics:** Replacements stage a temporary backup and restore on failure. Diagnostics (**Copy report** / **Save .txt**) keep the last 8 operations, 100 session events, and active sanitized `configuration` (`defaultsCustom`, `lastTool`, `actions`) with Windows/Unix local paths redacted.
- **No silent mutations:** Layer/selection commands revalidate `targetLayersIDs` inside `executeAsModal`, run single-flight, guard `Background` clipping/mask targets up front, block execution while Settings are open, and roll back via `suspendHistory` on error or cancellation.

## Interface, presets, and keyboard shortcuts

The sticky single-row panel header keeps **Quick launch**, **Arrange**, **Labels**, and **Settings** accessible down to `176×96`, with middle-truncated status filenames (`… (2).png`) and expandable details. Settings open in a resizable native modal (`300×260`–`1200×1200`) with **View**, **Buttons**, **Actions**, and **Help** tabs:

- **Layout-independent shortcuts (EN / RU / FR):** With the panel focused, `/` or `Ctrl+K` opens **Quick Command Palette**, `Ctrl+Shift+Enter` or `Alt+Enter` immediately repeats the persisted **Last** tool (`photoshoptool.lastTool.v1`), and `Ctrl+,` opens **Settings**—matched via physical `KeyboardEvent.code` so Cyrillic/non-Latin layouts work natively.
- **Quick Command Palette + inline parameters (`/` or `Ctrl+K`):** Fuzzy-search all 14 commands (including hidden tools) with live parameter badges, persisted **Last** priority, `Arrow`/`Home`/`End`/`Enter`/`Escape` APG navigation, and modal `Tab` trapping. Type `expand 24`, `contract 16`, `smart 12.5`, or `png 0` to apply that scoped setting and run immediately (`Out of range` inputs show inline errors without running).
- **Native Spectrum UXP controls & workflow profiles:** `<sp-radio-group>` for Density, Corners, Theme (`Auto`/`Dark`/`Light`), PNG conflict mode, and import visibility mode; `<sp-switch>` for Button labels; `<sp-checkbox>` for tool visibility and sRGB; explicit-width `<sp-dropdown>` for **Appearance presets**, **Workflow presets** (`Balanced · Replace`, `Iterative · Numbered PNG`, `Web · sRGB + Small`, `Archival · Stop + Fast 0`), and **Expand / Contract** quick steps.
- **Strict `R=G=B` monochrome & WCAG 2.2 AA contrast:** All neutral surfaces, borders, inputs, dialogs, and `<sp-popover>` / `<sp-menu>` overlays use pure `R=G=B` grays meeting WCAG 2.2 AA (`>= 4.5:1` text, `>= 3.0:1` UI boundaries). Optional **Accent color** accepts `#RGB`, `#RRGGBB`, `rgb()`, `hsl()`, or `Monochrome` with a `HEX`/`RGB`/`HSL` format toggle, swatch grid (`Arrow`/`Home`/`End`), live WCAG contrast readout, `Escape` draft revert, and automatic high-contrast `--focus-ring` fallback when an accent has `< 3:1` contrast.
- **Sliders, baseline status & `Modified` markers:** Every `<sp-slider>` pairs with an exact numeric field and **Reset** button; rails extend dynamically (`36–4096 px`, `1–500 px`, `0–100%`), deduplicate `Enter` + `blur` commits, preserve `0`/`false`, and reset cleanly on slider double-click. **Snapshots & Defaults** displays your live baseline (`Factory defaults` vs `Local custom defaults · N modified`) and highlights modified **Reset** controls with zero layout shift.
- **Buttons filter & arrange:** Search/filter tools in **Buttons** (with live empty-state status), recover via **Show all** / **Defaults**, or reorder within sections via drag, two-click pick, or `Arrow` keys.
- **Keyboard & `Escape` hierarchy:** Capture-phase `data-keyboard-focus` outlines (including scrollable regions), tab roving (`ArrowLeft`/`ArrowRight`/`Home`/`End`), `PageUp`/`PageDown` scroll, and ordered `Escape` dismissal (`Accent popover → Accent revert → Quick launch → Tooltip → Import panel → Arrange → Settings`).

## Settings snapshot copy / paste workflow

Settings snapshots export strictly allowlisted local JSON (`schema: 1`, units, `appearance`, `actions`, `visibility`, `order`) with **zero local paths, tokens, or secrets**, and never read the system clipboard:

1. **Copy a snapshot (Settings → View → Snapshots & Defaults):**
   - **Copy appearance** copies only visual preview values (`theme`, `size`, `corners`, `labels`, `buttonSize`, `accentColor`).
   - **Copy all** copies your full configuration (`appearance`, `actions`, `visibility`, `order`).
   - **Export defaults** copies your active local or factory baseline (`local-defaults` / `factory-defaults`).
   - If clipboard access is denied, a selectable read-only JSON box appears so you can copy manually.
2. **Paste & preview diff:**
   - Click **Paste / Import**, paste JSON with `Ctrl+V` into the text box, and choose **Merge** (updates only listed button overrides) or **Replace** (resets omitted buttons to defaults) for tool visibility.
   - A live **Pre-flight diff** previews exact changes before anything is written; invalid JSON or out-of-range units are rejected with field errors.
3. **Apply live or promote to defaults:**
   - **Apply live** applies and saves settings right away without changing your Reset baseline.
   - **Save as local default** applies settings and promotes them to `photoshoptool.defaults.v1` so slider double-clicks and **Reset** restore your new baseline.
   - **Save as default** promotes current UI values directly; **Reset appearance**, **Reset actions**, and **Factory defaults** restore local or built-in defaults cleanly.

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

- **Verified locally (Node 26 + mocks + build):** `npm test` (205/205 tests passing across core, color formats, WCAG 2.2 AA contrast & focus fallbacks, layout-independent `KeyboardEvent.code` shortcuts, Repeat Last persistence, Quick Command Palette & inline parameter runs, baseline/modified tracking, workflow presets, pre-flight diff imports, export, Smart Area, Quick PSD, Expand/Contract Selection, layers, sliders, tooltips, viewport, settings window, listener lifecycle, and UXP CSS rules), `npm run build`, `npm run check`, and independent Python `zipfile` CCX archive verification (43 entries, SHA-256 `c901b22629a1285a4febf3e79030452a7dd4e0b8ead60d278ce3c7088677e9a6`).
- **Not verified in live Photoshop here:** Native Photoshop `26.9+` Windows rendering of `<sp-radio-group>`, `<sp-switch>`, `<sp-dropdown>`, `<sp-popover>`, command palette layout, modal focus/scroll, live Stamp Visible/selection alpha/Gaussian blur, and Microsoft Defender acceptance remain unverified without a live Photoshop host run.

Original project: **[NasaatR/Photoshop_Tool](https://github.com/NasaatR/Photoshop_Tool)** · [MIT License](LICENSE) · Bundled icons from [Lucide](https://github.com/lucide-icons/lucide) ([LICENSE-LUCIDE.txt](LICENSE-LUCIDE.txt)). Understated UI credit: **Made by Nasaat**.
