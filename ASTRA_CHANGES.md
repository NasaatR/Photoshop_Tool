# Photoshop Tool 3.2 · Astra Round 1

**Source patch for Nasaat’s Photoshop Tool / PNG Relay** · 12 December 2026

The supplied `Photoshop_Tool.zip` contains native version **3.1.0** in its package, product metadata and UXP manifest. Its README still advertised 3.0. This patch builds **3.2.0** using the repository’s release sequence. It preserves `com.nasaat.pngrelay`, panel `relayPanel`, the 14 existing command IDs and the legacy preference keys. The ZIP snapshot contains no Git history to verify a branch or commit.

## Apply and run

1. Keep a clean copy of the supplied source. If upgrading an existing setup, use **Settings → View → Snapshots & Defaults** to copy your settings to a text file. This replaces any image on the clipboard.
2. Extract `Photoshop_Tool_astra_r1.zip` over the repository root, next to `package.json`. Merge directories and replace matching files. The patch contains **45 modified files and 6 new files**, including this document. It has no wrapper folder, deletions, dependencies, installers or build output.
3. From the merged root, use Node.js 22 or newer and run the commands below. No package installation is necessary.

```sh
npm test
npm run build
npm run check
```

Load `plugin/manifest.json` in UXP Developer Tool for a development check. The build also writes `dist/Photoshop-Tool-v3.2.ccx` and `dist/SHA256SUMS.txt`. Unload the development copy before installing a packaged copy with the same ID.

For source rollback, restore the clean project into an empty directory. To recover a previous configuration, paste the snapshot saved before upgrading. Photoshop history cannot reverse a disk write or a clipboard change.

## Three optional commands

The new commands are available in the Photoshop menu and Quick Launch. Enable their buttons under **Settings → Buttons**. All three start hidden so existing workspaces keep their visible order.

| Command | Workflow | Constraints |
| --- | --- | --- |
| Review PNG · `exportReviewPng` | Save an sRGB review copy beside the local project. Type `proof 1200` or `превью 1200` in Quick Launch. | Default long edge 1600 px, range 64–8192 px. Keeps proportions, never upscales and leaves the clipboard intact. Files use `Design — Review.png`, then `Design — Review (2).png`. Compression level 6 and numbering are independent of normal PNG preferences. |
| Fit Layer · `fitCurrentLayer` | Center one layer and scale it proportionally until its entire bounds fit inside the canvas. | May leave margins. Fill Layer still covers the canvas. Both operate on the selected layer itself. Check for locks or links first. |
| Stamp Visible · `stampVisible` | Create one merged pixel layer at the top of the stack and select it for further editing. | Keeps the underlying layers and restores the original pixel selection. A failed selection restore triggers rollback. |

Fit and Stamp use a single Photoshop history step per command. For repeated resizing, use a Smart Object to retain an editable source.

## Panel and settings

- Plugin-defined dark, light and automatic themes use **R=G=B** for surfaces, controls, swatches, focus, status and error feedback. No vertical left accent rules. Legacy hex, RGB and HSL highlights become neutral grays. This conversion applies only to the interface. Photoshop’s Solid Color picker still accepts full color.
- A high-contrast primary action, text and status symbols separate working, complete and error states. The toolbar adapts to panel width, with up to four columns. The native settings dialog retains the scroll position for each of View, Buttons, Actions and Help during the session.
- Brief opacity fades share one timer. **View → Reduce motion** disables them. Hide and destruction clear pending animation work.
- Double-click any of the six sliders to restore its effective default. Reset buttons use the same path. A late Spectrum change cannot undo the reset or trigger a duplicate write. Exact input still accepts values outside the initial convenience range.
- **Copy settings** includes visible and hidden buttons, their order, appearance, review edge and action settings. **Paste / Import** previews differences, accepts partial patches, supports merge or replace for visibility and can promote local defaults. It validates schema, types, units, IDs, numeric ranges and conflicting overwrite flags. It rejects input longer than 65,536 characters.
- Import and action presets stage changes before updating controls. A failed write triggers best-effort restoration in reverse order. A second failure during recovery is reported explicitly. Clipboard denial exposes selectable JSON. The plugin never reads the clipboard.

### Keyboard and search

Shortcuts use physical `KeyboardEvent.code` positions on English and Russian layouts. They apply when the panel has focus. Editable fields, native widgets, IME composition, repeats, busy state, Arrange and the settings modal have guards. Photoshop or the OS may reserve combinations.

| Input | Result |
| --- | --- |
| `/` or `Ctrl+K` | Open Quick Launch. The physical K key also works with Russian Л. |
| `Ctrl+,` | Open Settings, including the Russian Б position. |
| `Ctrl+Shift+Enter` or `Alt+Enter` | Repeat the last tool. With no previous tool, open Quick Launch. |
| `Alt+1` through `Alt+9` | Run visible tools in panel order. Buttons shows the current assignments. |
| `область 12,5`, `сжать 6`, `вписать`, `слепок` | Find actions using Russian terms. Numeric searches save the corresponding parameter before running. |

Use Cmd in place of Ctrl on macOS. Number shortcuts use the top number row. Tool names and the primary UI remain in English.

## Host reliability and performance

- Build checks cover UXP manifest v5, Photoshop 26.9+, API v2, menu recording, panel dimensions, registry parity and command collisions. The existing `fullAccess` and `readAndWrite` permissions are unchanged.
- BatchPlay validates reply count, shape, resolved errors and key target postconditions. Native cancellation, including nested or read-only errors carrying code `-128`, propagates through modal and history boundaries. Diagnostic failures cannot hold the runner busy.
- The layer services resolve live IDs after mutations, scope mask descriptors to owner and document, and validate selected layers. History commits follow selection restoration. The selection tools recheck bounds after modal wait and roll back collapsed selections.
- A Save As during folder resolution stops the PNG export. Re-saving Smart Area contents invalidates the remembered parent path. Copy Composition tolerates inaccessible file paths and uses an explicit full-canvas rectangle on a merged scratch copy.
- Verification checks signature, dimensions, depth, mode, chunk order, palette, termination and CRCs. Large checks yield every 4 MiB to process cancellation. The staged file is still read into memory. Verification does not decode pixels or prove color or alpha fidelity.
- A name that first appears during encoding cannot be silently replaced. Ambiguous case collisions block replacement. Backup recovery preserves the original filename. If recovery fails, check the reported backup before retrying. File replacement is best effort across filesystem failures or external edits.
- Quick PSD rechecks size, Quick Mask and save location after acquiring modal access. If native save fails and the backing path cannot be confirmed, it retains the uncertain output for inspection.
- Search indexes are reused, single-layer lookups stop at the match, numbered exports reuse truncated stems and progress messages avoid repeated preference reads. No network calls, background polling, new dependencies or external executables were added to the runtime.

## Verification

| Check | Result |
| --- | --- |
| Supplied source ZIP SHA-256 | `790497f4b345b734e674a8c8271351749bbc85ab8457dc4f9cba5f04ee38ce6d` |
| Baseline and patched tests on Node.js 24.24.0 | 214 baseline tests passed. 259 patched tests passed, including 45 added cases. |
| Build and static checks | Passed. The generated manifest contains one panel and 17 commands. |
| Independent CCX inspection | 46 entries. Matched runtime files and both licenses byte for byte. |
| Rebuilt CCX SHA-256 | `f278642a0942d87e2d0968c21f6bdf66762cc2d60e53822bc1c520154764e149` |
| Patch replay | Extracted over a clean source copy, compared the full tree, reran tests and checks, and reproduced the same CCX. |

The tests use Photoshop, UXP and DOM fixtures. A live Photoshop session was unavailable. The browser could not reach the local preview. Panel sizing was tested through the DOM harness, including 176 × 96 and 360 × 460. No native installation, screenshot, visual fidelity or performance benchmark is claimed.

### Native checks before release

1. On a disposable PSD, load the panel and inspect both themes, host-drawn Spectrum states, narrow docking, dialog resizing, tab scroll, focus and Reduce motion. Hide the panel during Arrange, then run a menu command.
2. Try EN and RU layouts, changing visibility and order before using Alt+digits. Test slider resets, exact numeric entry, snapshot round-trip and clipboard refusal.
3. Export small and large transparent RGB and grayscale documents at 8 and 16 bits. Compare full-size and review PNGs, profiles, artboard coverage and external paste. Repeat with conflicts and Escape during a long export.
4. Fit a portrait layer on a landscape canvas. Stamp with hidden groups and a feathered selection. Undo each operation once. Exercise mask inversion, clipping, Camera Raw cancellation and Smart Area extraction on copies.
5. Check Quick PSD on local images, existing PSD/PSB files, and a cancelled Save As. Confirm that no temporary documents, channels or files remain after successful operations.
