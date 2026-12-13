# Changelog

## 3.5 (native 3.5.0)

- Fixed Quick Launch metadata and inline parameter hints for Folder Mask (`batch.change-mask`) to show mask settings (`T12 · +0 px · Feather 0 px`) and `Threshold N · Run` instead of `px` units.
- Added explicit `Escape` draft recovery for all numeric Settings inputs: dirty or invalid drafts revert to the last committed value, clear `aria-invalid` and unsaved preview state (including `buttonSize` live `--size` rollback), and keep Settings open while clean `Escape` continues to dismiss tooltips and close Settings.
- Rebuilt reproducible `dist/Photoshop-Tool-v3.5.ccx` on `develop` without modifying previously issued `v3.4` installer bytes.

## 3.4 (native 3.4.0) · Astra Round 3

- Folder Mask creates verified two-layer PSDs from paired local frames with a separate user mask, explicit cancellation boundaries and collision numbering.
- Retouch, Grain and Frequency Separation share the existing history and selection safeguards.
- Settings now separate snapshots, appearance and local defaults. Import a JSON file or restore the current session copy, and reset individual sections.
- Category headings, current controls, mask icons and status indicators have dedicated dark and light colors. Panel and card surfaces remain neutral.
- The integration target is `develop`. The plugin identity, panel ID, existing commands and permissions are unchanged.

## 3.3 (native 3.3.0) · Astra Round 2

- Change-Only Edit Mask compares two selected frames in a temporary document and masks the upper edit. Threshold, expansion and inward feather are independent of Smart Area.
- Batch Review PNG exports selected 1200, 1600, 2048 and 3840 px presets. Review All Open Docs is an explicit second action with per-document results.
- Quick Launch remembers the last three parameter combinations and up to 32 favorites locally. Use Alt+P to pin and Alt+F to filter.
- Added scoped mask and batch preferences, snapshot validation, keyboard and focus fixes, shared fades and stricter monochrome checks for all UI JavaScript.
- [Round 2 notes](ASTRA_CHANGES_R2.md) cover packaging, tests, safety limits and live Photoshop checks.

## 3.2 (native 3.2.0) · Astra Round 1

- Added optional Review PNG, Fit Layer and Stamp Visible. All 14 previous commands and saved toolbar layouts remain available.
- Added neutral light and dark styling, reduced motion, responsive tool columns, RU/EN search, and Alt+1 through Alt+9 for visible actions.
- Made settings imports and workflow preset saves recoverable. Added complete visibility and ordering snapshots, review size, and late slider event protection.
- Hardened native selection and mask targets, modal cancellation, temporary file promotion, Save As handling, and PSD cleanup. Large PNG checksum scans yield to the host.
- See [ASTRA_CHANGES.md](ASTRA_CHANGES.md) for verification and remaining native host checks.

## 3.1 (native 3.1.0)

- **PNG & host cancellation parity:** Mark `host.cancel(ctx)` errors with `cancelled = true`, propagate `cause.cancelled` through `step()`, and wrap `png/service.js` modal execution in `markCancellation(ctx, error)` so cancelled PNG/Smart Area runs report `cancelled` (`ready` state, no error `showAlert`) consistently with Layers, Quick PSD, and Selection tools.
- **Hidden-layer Black Mask / Invert reliability:** Temporarily unhide `visible === false` target layers and hidden parent groups top-down via fresh IDs before `invert`, then restore `visible = false` in `finally`, preventing Photoshop `-25920` errors.
- **Spectrum UXP control deduplication, Fill preflight & macOS POSIX paths:** Clear stale `lastClickPicked` in `radioGroup` and `dropdownControl` on programmatic `sync()` to a different value and on `keydown`, reject `pixelsLocked` and non-image Adjustment layers in `Fill Current Layer` (keeping vector shapes allowed), and accept macOS POSIX local paths in `png/logic.js` and `psd/service.js` consistently with `core/output-access.js` (214/214 passing).

## 3.0 (native 3.0.0)

- **Fix infinite-height Settings modal & clipped footer feedback loop:** Constrain `<dialog id="settingsDialog">` and `#photoshoptool-settings` to `100% × 100%; overflow: hidden` (matching Adobe UXP modal sizing), remove uncounted vertical margins from `.pt-settings-tabs` and `.pt-toolbar` (moving spacing into `.pt-scroll` padding), reset Adobe UXP's default `6px` user-agent margins on `input`, `textarea`, and `sp-picker`, count computed header/footer vertical margins with `Math.ceil` subpixel rounding in `ui/viewport.js`, cap measured height against the parent `<dialog>`, and call `viewport.reset()` on Settings close so reopening never carries stale pixel heights or background observers.
- **Regression coverage:** Add viewport feedback-loop / dialog-cap / margin / `reset()` tests in `tests/viewport.test.cjs` and dialog/chrome CSS boundary checks in `tests/ui.test.cjs` (211/211 passing).

## 2.9 (native 2.9.0)

- **Fix blank panel crash in live Photoshop UXP (`sp-picker` read-only `value`):** In Adobe UXP Spectrum (`dynamic-torqnative.dll`), `<sp-dropdown>` / `<sp-picker>` expose `value` as a getter-only property derived from `<sp-menu>` `selectedOptions`; setting `dropdown.value = value` during `createPanel()` threw `TypeError: Cannot set property value of [object Object] which has only a getter` in v2.4–v2.8 and aborted `relayPanel.create()`, leaving the panel completely blank. Migrate deprecated `<sp-dropdown>` controls and CSS selectors to canonical `<sp-picker>`, synchronize selection strictly via `<sp-menu-item>.selected` + `picker.selectedIndex` with `click`/`change` deduplication, initialize `<sp-radio-group>.selected` after appending `<sp-radio>` children, and keep `<sp-popover>.open` synced.
- **UXP Spectrum contract tests & live host verification:** Enforce real UXP getter-only `value` descriptors for `sp-picker`, `sp-dropdown`, `sp-menu`, and `sp-radio-group` in `tests/ui-fixture.cjs` so future regressions fail `npm test` immediately; verified clean UPIA install and zero-error, zero-warning `relayPanel` load in live **Adobe Photoshop (Beta) 28.2** on Windows 11.

## 2.8 (native 2.8.0)

- **Settings baseline & scoped import polish:** Clear `#defaultsBaseline` modified count and `data-modified` markers immediately when reverting an invalid accent draft via `Escape`, scope `applyActionsValues()` writes strictly to modified fields without `&&` short-circuiting so partial snapshot imports succeed alongside unrelated invalid drafts, and return save status from `setHeight` so `buttonSize` `Enter`+`blur` deduplication retries accurately after storage failures.
- **Last-tool & Command Palette hardening:** Persist `photoshoptool.lastTool.v1` once per valid run in `main.js` only after `readOptions` succeeds (skipping rejected invocations and duplicate `localStorage` writes), clear stale `#paletteError` / `aria-invalid` state when navigating palette rows with `Arrow`/`Home`/`End`, and add `word-wrap:break-word` / narrow wrapping margin polish for `300 px` Settings and `176 px` panel layouts.
- **Documentation & release lock:** Refresh `README.md` and `README.ru.md` with badges, concise tool/shortcut/snapshot tables, exact v2.8 build checksums, and Wave 5 regression coverage (`tests/wave5-polish.test.cjs`).

## 2.7 (native 2.7.0)

- **Power-user keyboard shortcuts & Repeat Last (`KeyboardEvent.code`):** Support layout-independent shortcuts across EN/RU/FR keyboards (`/` or `Ctrl+K` for Quick Command Palette, `Ctrl+Shift+Enter` or `Alt+Enter` to repeat the last tool in one keystroke even from other focused buttons, and `Ctrl+,` to open Settings), and persist the last executed tool under `photoshoptool.lastTool.v1` across panel reloads and menu invocations.
- **Inline palette parameter execution:** Type `expand 24`, `contract 16`, `smart 12.5`, or `png 0` directly inside the Quick Command Palette to validate, preview (`Set 24 px · Run`), persist only that scoped setting, and execute immediately; out-of-range or invalid values display inline `aria-invalid` / `#paletteError` feedback without running.
- **Settings baseline & override craft:** Add a live `#defaultsBaseline` status indicator (`Factory defaults` vs `Local custom defaults · N modified`), mark overridden `Reset` controls (`data-modified="true"`) with descriptive `aria-label` hints without layout shift, and deduplicate `Enter` + `blur` commits on numeric inputs.
- **Host & diagnostics hardening:** Guard **Curves** and **Hue / Sat** against locked `Background` layers before `suspendHistory`, redact full `/Users/...` and `/home/...` Unix paths in `cleanText`, and include sanitized active `configuration` (`defaultsCustom`, `lastTool`, `actions`) in clipboard/TXT diagnostic reports.

## 2.6 (native 2.6.0)

- **WCAG 2.2 AA contrast & focus hardening:** Upgrade Dark (`#B6B6B6`) and Light (`#1558B0`, `#707070`, `#767676`) neutral `R=G=B` control-border and text contrast tokens (`>= 4.5:1` text, `>= 3.0:1` UI boundaries), raise hovered/active Command Palette metadata contrast to `--fg`, add adaptive `--focus-ring` fallback (`var(--fg)`) when a low-contrast custom accent (`< 3:1`) is picked, and expose keyboard focus rings (`data-keyboard-focus`) on `#scroll` / `#settingsScroll`.
- **Keyboard & overlay accessibility:** Add `role="dialog"` / `aria-modal="true"` semantics to Settings and Command Palette, `Tab` focus trapping inside Quick Command Palette, initial modal focus on Settings open without triggering tab tooltips, `arrangeDone` keyboard focus return, capture-phase `focus.js` keyboard tracking across `Escape` `stopPropagation()`, outside `mousedown`/`focusin` dismissal for `accentPopover`, and live `#buttonFilterEmpty` feedback.
- **Performance & listener lifecycle:** Pre-index Command Palette search text, update active palette rows in O(1), skip unchanged DOM list/meta writes, lift `orderTools` import out of hot palette ranking, skip redundant `applyAppearance` / radio / dropdown / `disable()` writes during slider drags and repeated mounts, avoid scroll-tick `shown` inflation in `ui/tooltips.js`, and verify zero leaked listeners on full `dispose()`.

## 2.5 (native 2.5.0)

- Add **Quick Command Palette** (`/` or `Ctrl+K` / toolbar search icon) with fuzzy multi-word matching across all 14 commands (including hidden tools like **Contract Selection** and **PNG only**), active parameter badges, **Last** tool priority for one-keystroke repeat, and full WAI-ARIA APG keyboard navigation (`ArrowUp`/`ArrowDown`/`Home`/`End`/`Enter`/`Escape`).
- Add **Workflow presets** (`Balanced · Replace`, `Iterative · Numbered PNG`, `Web · sRGB + Small`, `Archival · Stop + Fast 0`) in **Actions** alongside a symmetric **Quick step** dropdown for **Contract Selection**.
- Add **Pre-flight import diff preview** and **Merge / Replace** visibility mode to **Paste / Import**, fix stale `conflictMode` carry-over when promoting `overwrite: true` over a `Numbered` local default, and support flat `buttonSize`/`accentColor` imports.
- Expand **Accent color** to support `#RGB`, `#RRGGBB`, `rgb()`, `hsl()`, and monochrome keywords with a `HEX` / `RGB` / `HSL` format switcher, live WCAG contrast readout, Arrow-key swatch navigation, and `Escape` draft revert inside `<sp-popover>`.
- Harden UXP keyboard focus indicators (`data-keyboard-focus` on Spectrum widgets and status footer), deduplicate radio `click` + `change` saves, normalize `-0`, and ensure narrow responsive wrapping (`176×96` panel / `300×260` settings window).

## 2.4 (native 2.4.0)

- Audit and upgrade all Settings controls to semantic Spectrum UXP widgets: `<sp-radio-group>` + `<sp-radio>` for Density, Corners, Theme, and PNG conflict mode; `<sp-switch>` for instant Button labels; `<sp-checkbox>` for multi-select visibility and sRGB; explicit-width `<sp-dropdown>` for Layout presets and Expand quick steps.
- Harden Adobe UXP CSS compliance and strict `R=G=B` monochrome: remove unsupported CSS `transition`, `@keyframes`, `animation`, `prefers-reduced-motion`, and `text-transform`; replace blue focus `box-shadow` with crisp `outline` rings; propagate theme tokens to `<sp-popover>`, `<sp-menu>`, `<sp-menu-item>`, and `<sp-dropdown>`.
- Add optional compact **Accent color** control (clickable swatch + editable `#RRGGBB` input + Reset + themed `<sp-popover>` picker floating above inputs with `Escape` dismissal priority).
- Harden `ui/sliders.js` double-click reset against late `pointerup`/`change` events, add symmetric `railMin`/`railMax` extension, discoverable double-click hints, `Enter` commit, and per-field `aria-invalid` error reporting.
- Add **Copy all settings**, **Paste / Import** JSON validation and live apply (without reading the clipboard), and **Local defaults promotion** (`photoshoptool.defaults.v1` + **Save as default**, **Export defaults**, **Reset appearance**, **Reset actions**, and **Factory defaults**).
- Pin the main `QUICK TOOLS` toolbar above the scroll viewport, middle-truncate long filenames in single-line status, add **Contract Selection** (`selection.contract`, `defaultVisible: false` with Lucide `shrink`), **Numbered** PNG conflict mode (`Name (2).png`), and **Buttons** search filter + **Show all** / **Defaults** recovery.

## 2.3 (native 2.3.0)

- Optimize UI DOM updates, drag/tooltip listener lifecycles, and full teardown disposal across panel, sliders, tooltips, focus, and reorder modules.

## 2.2 (native 2.2.0)

- Refine hover states, keyboard focus rings, and interactive control feedback.

## 2.1 (native 2.1.0)

- Polish UI hierarchy, dark/light theme contrast, semantic status states, and accessibility attributes.

## 2.0 (native 2.0.0)

- Harden error/cancellation handling, prune PNG root cache for closed documents, and clean up UI disposal paths.

## 1.9 (native 1.9.0)

- Replace mixed tool/utility glyphs with a pinned, bundled Lucide outline family. Fill Current Layer uses Scaling, Smart Area uses Scan and Expand Selection uses Expand; retain persistent PNG/PSD labels and all command IDs. Keep applicable ISC/Feather notices in the CCX.
- Refine neutral button surfaces, borders, radii, hover/focus/disabled states and section rhythm; preserve four-column wrapping, compact Layers and explicit appearance overrides. Add Choose buttons recovery when every tool is hidden.
- Keep native settings tabs above their scroll viewport. Group action parameters and appearance controls, align icon/name/visibility rows, retain native sliders/exact inputs/scoped resets/drafts/last tab. Observe footer/tab wrapping so feedback cannot silently displace Close; prefer clientHeight to content-box resize hints.
- Add Copy appearance with safe versioned local-preview JSON, units, override/persistence semantics, invalid-draft validation and a selectable fallback on clipboard denial. No document data, paths, clipboard reads, network or new permissions. Show Saved for appearance/visibility only after acknowledged storage.
- Retain workflows, plugin identity, settings and issued installers. Regression checks cover export, empty-panel recovery and viewport changes alongside existing host mocks. SVG assets were inspected separately; live browser preview was policy-blocked and native Photoshop rendering/execution remains unverified.

## 1.8 (native 1.8.0)

- Move settings to one native resizable UXP dialog with independent scrolling, theme, name-only hints and a Close/status footer. Retain controls, drafts, last tab and main panel scroll; handle Close, Escape, titlebar dismissal, reopen, stale completion, errors and teardown. Block plugin document commands while settings are open.
- Show custom focus outlines only for keyboard navigation; clear pointer focus frames, including the settings gear. Preserve keyboard return focus without a lingering frame after native titlebar dismissal.
- Give Expand Selection the official Lucide outward-arrow icon, with applicable notices packaged in LICENSE-LUCIDE.txt. Promote Camera Raw and Mask / Invert to standard-size Area & transform buttons; keep four other Layers commands compact and preserve IDs, visibility and saved ordering.
- Preserve workflows, installation identity, preferences and previously issued installers. Add dialog/focus/tooltip-scope/command-guard regression coverage. Native Photoshop window rendering, resize and focus remain unverified here.

## 1.7 (native 1.7.0)

- Use a four-column main button flow with wrapping minimum hit/caption widths. Reduce default icon button height to 40 px (Roomy 48), preserving compact Layers, PNG/PSD glyphs and the normal-flow scroll viewport.
- Add native UXP Spectrum sliders beside exact input for main button height and action parameters. Preview height without rebuilding buttons; persist on release. Extend convenience rails for valid typed values, keep rails stable while dragging and avoid redundant CSS/control writes.
- Pair slider/number/reset values, support double-click reset on sliders, preserve numeric-field text selection, zero/fractional values and unrelated invalid drafts. Reset height follows the active density preset; choosing a preset clears the optional custom height while retaining legacy appearance keys/values.
- Preserve workflows, IDs, visibility/order and old installers. Tests cover synchronization, preview/commit, resets, rail extension, disabled state and persistence; native Photoshop rendering/slider execution remains unverified here.

## 1.6 (native 1.6.0)

- Add Expand Selection using the native selection.expand API: default 8 px, configurable integer 1–500 px, one undo step per click, no layer/pixel/channel/file/clipboard mutation. Validate missing selections, Quick Mask and document changes; retain native errors and roll back partial/cancelled expansion.
- Put Fill Current Layer and Expand Selection in a large Area & transform group, matching save/Smart Area sizing. Keep six layer controls compact and retain Fill IDs/visibility/order data. Add persistent PNG/PSD text inside save glyphs, also in icon-only mode.
- Clarify settings as View, Buttons, Actions and Help. Open Actions initially and persist the last tab. Group action parameters with exact units and individual Reset controls. Save PNG, Smart Area and selection settings independently; preserve invalid drafts and show Saved only after storage acknowledgement.
- Preserve the normal-flow scroll/resize fix, tooltips, existing workflows/identity/settings and old installers. Add native-selection contract and UI/persistence regressions; real Photoshop rendering/selection execution remains unverified here.

## 1.5 (native 1.5.0)

- Smart Area now creates an ordinary pixel mask with blur baked once into its pixels. Explicitly select the mask channel by owner/document IDs, deselect the pixel selection for the filter and keep live Feather at 0. Later brush edits are not continuously softened, and no Smart Filter or image blur is added. Preserve exact selection, parent history rollback and existing masks.
- Replace pixel feather with Edge blur % of the region’s shorter bounding-box side, default 5%, range 0–100. Use one native Gaussian pass (0.1–250 px); report requested/effective radius and limiting. Zero skips blur; clamp the inset to retain a nonempty core. No full-image JavaScript buffers or extra documents are added.
- Store percentage preferences under smartArea.v2; retain the old v1 pixel preference unchanged, preserve zero and start nonzero legacy values at the new 5% default. Keep other preferences, tool IDs, order, panel layout and issued installers.
- Cover pixel-mask targeting, one-pass baking, zero/full-canvas/tiny/thin cases, scale-relative percentages, native failure/cancellation rollback and setting persistence with regression tests. Native Photoshop painting/visual execution remains unverified here.

## 1.4 (native 1.4.0)

- Rename Extract + PNG to Smart Area while preserving its tool/command IDs, visibility and order. Add an editable feathered pixel mask to the parent Smart Object, contract inward for a useful edge fade, preserve exact selection and roll back mask/extraction failures together. PNG/clipboard still contain the unmasked contents. Add independent 0–1000 px feather preferences with 24 px default and tiny/thin-region handling.
- Add Fill Current Layer: proportional canvas cover and centering, mask-focused owner targeting, exact selection restoration and one history step. Reject empty/ambiguous/locked/linked targets before transforming; keep the canvas and unrelated layers intact.
- Add Quick PSD: native layered/profile-preserving save beside a local image, continue in the PSD, avoid occupied/open output names, and save existing PSD/PSB in place. Unsaved/cloud input gets a PSD save picker. Retain primary native failures and uncertain document-backed output; never replace the original image.
- Keep the 1.3 normal-flow viewport, resize/scroll, compact controls, settings, stable installation identity and old installers. Regression tests cover masks, transforms, PSD collisions/recovery, tool-specific settings and UI persistence. Native Photoshop execution/visual/reopened-output checks remain unverified here.

## 1.3 (native 1.3.0)

- Restore the main content/footer to normal flow after the 1.2 absolute-inset/auto-height viewport was reported to render blank except for the footer.
- Derive an explicit positive scroll height from the mounted host container, panel padding and footer. Use feature-detected ResizeObserver plus mount/show/window resize and one deferred layout pass; no polling. Unknown/zero measurements keep the working flow fallback instead of assigning zero height.
- Reuse one observer per host, avoid duplicate size writes, dispose listeners/timers and retain the original controls, visibility, appearance and order. Preserve tabbed settings, compact hints and mask inversion.
- Add numeric layout, zero-size startup/reopen, resize, observer failure and entrypoint integration regressions. Expose layout metrics/warnings in diagnostics. Native Photoshop visual confirmation remains outstanding.

## 1.2 (native 1.2.0)

- Make Black Mask / Invert conditional: add a full black pixel mask when absent; otherwise select and invert the whole existing mask. Preserve source pixels, mask density/feather, exact pixel selection and one-step history rollback. Report create/invert effects only after commit; retain stable tool/command IDs.
- Replace detailed hover descriptions with compact title-only hints, intrinsic width capped at 220 px and smaller padding. Preserve the 1.1 hover stability/placement/lifecycle fixes.
- Bound the main scroll viewport by panel edges with a fixed credit footer; prevent child shrinking and allow native overflow scroll. Add Page Up/Page Down and focused Home/End, preserving text-input keys and revealing Settings on open.
- Reorganize Settings into View / Tools / Export / Help tabs with roving keyboard navigation, short visibility labels, synchronized caption controls, an Arrange shortcut and direct report actions. Keep long usage text behind Tool guide and retain drafts across tabs.
- Add whole-mask inversion/repeat/failure, scroll-boundary and settings-tab regression coverage. Latest Photoshop host acceptance remains outstanding.

## 1.1 (native 1.1.0)

- Fix premature tooltip dismissal paths: fit height into free space above/below the anchor rather than covering the hovered button, ignore child blur/layout events, reposition on real resize/scroll, retain pointer transfer and cancel stale timers. Cache geometry during pointer movement; include tooltip counters/last dismissal in reports.
- Resolve all Layers command targets with native targetLayersIDs inside the modal scope. Validate IDs, target the owner layer and select component channels without reading a selected mask's DOM Channel properties. Preserve selection/masks and rollback semantics; invalid targets never broaden to composite input.
- Keep an existing pixel mask as a successful no-op. Add mask-focused/unsupported-DOM and sequential Black mask → Curves → Hue/Saturation regressions.
- Add Arrange buttons mode: internal mouse dragging, two-position clicking, keyboard arrows, Done/Escape and Reset order. Persist stable-ID order independently of appearance/visibility/export settings; keep sections, hidden tools and new-tool defaults. Reordering never executes tools and cleans up document listeners.
- Native Photoshop validation of these fixes remains outstanding; mocked/source/build/installer checks are recorded separately.

## 1.0 (native 1.0.0)

- Migrate the owner-requested release policy from 0.3.5 to personal sequential labels: 1.0, 1.1 … 1.9 → 2.0. Derive display/native metadata and installer names from package.json; preserve every issued package, plugin/command ID and preference key. JSON reports retain native version plus displayVersion.
- Replace title-only hints with a shared in-panel tooltip for tools, settings and report actions. Include action names/descriptions, immediate keyboard focus, short hover intent, canceled stale timers, hoverable text, bounded placement, Escape dismissal and hide/destroy cleanup. No host/document polling.
- Make Layers icons 32×32 px (Roomy 36×36), with 18 px glyphs and natural wrapping instead of two stretched columns. Caption mode uses compact three-column 56/62 px buttons. Preserve appearance/visibility preferences and resizable scrolling layout.
- Skip redundant native Move operations for adjustments/fills already above their target; keep explicit placement for groups/clipping chains. Add hover/focus/rapid-transfer/geometry/lifecycle/version and placement regressions.
- The owner reported 0.3.5 working. Version 1.0 is source/mocked/build checked here; native tooltip/layout and update acceptance remain unverified.

## 0.3.5

- Add six registry-driven layer commands: Smart Object, Smart Object + Camera Raw, full black layer mask, clipped Curves, clipped Hue/Saturation and Solid Color fill with native color picker.
- Convert selected layers/groups in place; with no selected layers, stamp the full visible composite nondestructively. Reuse existing Smart Objects; convert-only no-ops without a new history state. Keep exact pixel selections, original layers and document focus; do not open contents, export or use clipboard/folder access.
- Share safe numeric-ID layer/stamp helpers with the existing extraction pipeline. Re-resolve after native ID replacement/consumed helpers; keep owned selection channels and history rollback bounded to the actual document.
- Honor explicit native dialog options and interactive modal execution for Camera Raw/color picker. Apply Camera Raw as a Smart Filter; classify native cancellation, roll back the command and keep export-specific retry instructions out of layer-only errors.
- Add clipped adjustments directly above the chosen layer/group, guard existing pixel masks, require an unlocked Background for a new black mask, and preserve clipping chains when inserting an unclipped fill. No automatic mode/depth changes.
- Separate Export & copy / Layers in the compact rounded responsive panel; rename the existing export workflow to Extract + PNG without changing its command ID. Preserve saved visibility/appearance, scroll, resize limits and installation identity.
- Add mocked layer-ID/group/selection/clipping/dialog/cancellation/rollback and UI regressions. Build/source/CCX checks do not replace native Photoshop/Windows verification; host acceptance remains outstanding.

## 0.3.4

- Fix a stale-layer-handle path in Smart Object composite preparation: native Stamp Visible can consume the temporary helper, so cache primitive IDs, re-resolve live layers after each mutation and skip cleanup when an owned helper is already absent.
- Create the helper with native make and identify it from the live layer-ID difference instead of depending on a createLayer return wrapper when no layer is active. Re-resolve region/Smart Object/channel references across copy, delete and conversion; preserve original-layer guards and history rollback.
- Add exact Smart Object substep, owned IDs and original-cause diagnostics. Read Photoshop version from UXP host metadata instead of reporting undefined from app.version; include UXP version/source.
- Reproduce the reported no-active-layer/selected-region failure with invalidated mock handles and verify the fix. Native Photoshop confirmation remains outstanding.
- Record the owner's concise Photoshop workflow/UI preferences for future changes without modifying the attached project playbook.

## 0.3.3

- Extend Smart Object extraction: text/group/adjustment/smart/multiple/no-layer inputs use a native visible-composite stamp; no pixel selection uses the entire canvas. Preserve the direct selected-pixel-layer path when a selection exists.
- Preserve exact selection/feathering with a short-lived alpha channel, move the owned stamp helper above root layers, require original layer IDs to survive stamping and remove owned intermediates. Retain exactly one new Smart Object; rollback preparation failures in one parent history step.
- Separate Smart Object preparation into a bundled module, keep stable commands/permissions and record input/scope in diagnostic reports.
- Refresh the compact panel with rounded filled tools, captions, normalized icon bounds, separate report icon, status indicator, grouped options and two-column layout for extra tools. Apply captions/rounding once while preserving theme/density and later overrides.
- Add mocked coverage for composite cases, exact selection restoration, nested placement, empty/invalid stamp, cleanup failures, rollback/cancellation and appearance migration. Native Photoshop and visual acceptance remain outstanding.

## 0.3.2

- Show a dedicated Copy image button beside PNG + Copy by default. Expose the previously optional Copy command once on update, preserving other settings and subsequent visibility choices.
- Clarify that Copy transfers the full visible composition as one image, ignoring the current selection/active layer, with no output file or folder access. PNG + Copy continues to perform both effects; native image copy never uses the text-report clipboard code.
- Remove the output PNG document open/close cycle. Save and copy from one operation-owned merged document; verify the staged binary PNG signature, geometry, depth/color type, chunk structure and CRCs before copying/committing.
- Preserve output backup/recovery, partial-success reporting, cancellation and source state. Log the new integrity-verification method explicitly; this does not decode/visually inspect exported pixels.
- Add regression tests for full-composition copy, default/upgrade visibility, no PNG reopening, malformed/truncated/corrupt PNGs and read/depth failures. Native Photoshop/clipboard/flash acceptance remains outstanding.

## 0.3.1

- Set an explicit independent panel size range (176×96–4096×4096), remove viewport-height coupling and place content/settings/report controls in one scroll body.
- Restore automatic PNG export beside the saved PSD/PSB with no folder picker. Declare fullAccess and resolve/verify the intended project folder directly before modal work; old settings remain untouched.
- Add one-click Copy report beside the operation status and in Help & report, plus Save report .txt. Declare the UXP clipboard write permission; never read clipboard data.
- Capture the last eight operations/100 session events, timed steps, source/options context, option-validation failures, partial effects, nested errors and separate cleanup failures. Redact absolute local paths in shared reports and report export failures honestly.
- Add mocked regression coverage for the requested workflows. Native Photoshop resize, filesystem and clipboard acceptance remain to be checked on Windows.

## 0.3.0

- Establish Photoshop Tool as a modular successor to PNG Relay, retaining plugin/menu IDs and local preference/folder keys.
- Share registry-driven buttons and menu commands, single-flight execution, checked modal/history helpers, explicit folder access, diagnostics and safe file commit.
- Add optional PNG only and Copy only commands. Copy only uses no file/folder access and supports unsaved documents.
- Revalidate selection bounds/layer identity after folder access. Retain a direct moved-backup handle for recovery without a second lookup.
- Generate runtime metadata/menu manifest and reproducible CCX from one version source; add checks, documentation and CI.
- Native Photoshop 0.3.0 and Defender testing remain outstanding. Earlier 0.1.1 host functionality was reported working by the user.

## 0.2.0 — earlier conversation build

Compact square icon panel, optional captions/appearance settings, scoped styles and one PNG open for verification/copy. Source recovery for this repository used the implementation recorded in the conversation; old temporary workspace files were removed by environment maintenance. A byte-identical 0.2.0 archive was not used as a baseline.

## 0.1.1 — earlier conversation build

JavaScript entrypoint, folder-scoped permissions, local diagnostic reports and installable CCX. User reported successful installation and core functions.
