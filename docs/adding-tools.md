# Adding a bundled tool

The plugin has one lifecycle owner (`main.js`), one registry and one single-flight runner. Tools are bundled local modules, not downloaded scripts or runtime plugins.

1. Create `plugin/tools/<name>/index.js` exporting an array of tool definitions.
2. Add the module to `plugin/tools/index.js`.
3. Map a glyph from the pinned Lucide data in `ui/icon-data.json` through `ui/icons.js`. Keep the bundled license.
4. Add meaningful tests, then run `npm test`, `npm run build` and `npm run check`.
5. Test the affected path in real Photoshop. Bump `package.json` before issuing changed installer bytes.

Example of a read-only document information tool (example only; not installed):

```js
module.exports = [{
  id: 'document.info',
  commandId: 'documentInfo',
  title: 'Document Information',
  label: 'Document',
  icon: 'copy',
  defaultVisible: true,
  description: 'Show current pixel dimensions',
  async execute(ctx) {
    const doc = ctx.services.host.app.activeDocument;
    if (!doc) throw new Error('Open a document first.');
    ctx.record.width = doc.width;
    ctx.record.height = doc.height;
    ctx.record.message = 'Document';
  }
}];
```

`id` is stable lowercase dotted text. `commandId` must be unique and is emitted into the generated manifest. Avoid changing old IDs: Photoshop Actions may refer to them. Existing `exportCopy` and `selectionSmart` are preserved. Metadata changes automatically reach the panel and menu during build.

Optional `emphasis: 'primary'` gives an important tool the primary neutral surface without hardcoded IDs in the UI. The shared in-panel tooltip shows a concise name (`hint` or `label`); `title` remains the accessible/menu name. Keep detailed usage in the Tool guide, not the hover hint. Do not rely on HTML title. Labels are shown by default after the 0.3.3 design refresh; keep them short and provide a descriptive tooltip. Optional `group` metadata assigns a tool section (Export & copy / Layers). Standard sections adapt from one to four columns. Use `compact: true` for the small Layers toolbar. Empty sections are hidden. All icons use a 24×24 viewBox; keep geometry inside it. Appearance refresh runs once and preserves future explicit overrides.

`readOptions(draft)` is optional and runs before execution. Use it for tool-specific validation; an unrelated invalid PNG compression field must not prevent a different tool. A tool without this method receives an empty options object. Keep persistent tool settings under a versioned tool-specific key, retaining the original PNG keys.

Quick Launch stores canonical options and stable tool IDs locally. Keep `readOptions` pure and limited to replayable parameters. Update `core/quick-launch.js` for any mapping between validated options and draft fields. Cover replay, deduplication and damaged settings. Keep paths, document IDs and arbitrary objects out of launch history.

Use `KeyboardEvent.code` and the shared navigation helpers for RU/EN input. The static check scans JavaScript under `plugin/ui/`. Use theme tokens or full-length neutral hex. Avoid left rules, pseudo-element accents and inset shadows. Respect Reduce motion.

`execute(ctx)` receives validated `options`, `services`, an operation `record`, `progress(text)` and bounded `warn(text, optionalError)`. Progress is recorded as timed steps; include the current phase before a consequential operation. Pass cleanup exceptions as the second warning argument to preserve their codes/stacks separately from the primary failure. Await every asynchronous operation. Set `record.message` for a custom completion message. Record `pngSaved`, `imageCopied` or other effects only after the corresponding operation is acknowledged. Do not log private scene content, capability tokens or credentials. Diagnostics retain eight operation snapshots and 100 session events, exposed through Copy report/Save report.

For mutations, use `ctx.services.host.modal(name, async executionContext => …)` and the documented host APIs. Resolve required file Entries/pickers before modal work and revalidate document/layer IDs afterward. The runner serializes all registered tools, but does not automatically put read-only work or file dialogs into a modal scope.

`core/host.js` exposes checked `batch()` (defaults to no dialogs, preserves an explicit descriptor `_options.dialogOptions`), cancellation, temporary-document ownership/closing and `withHistory`. Use `modal(name, work, { interactive: true })` only for native dialogs/workspaces that accept input, and revalidate focus/IDs after interaction. History is per document and does not undo exported files. Use operation-owned duplicates for rendering/conversion; never flatten/rasterize the original incidentally. Keep cleanup errors from masking the primary operation error.

`core/output-access.js` uses the user-requested `fullAccess` permission and `getEntryWithUrl` to resolve and verify exactly the saved project's folder, with no folder picker or token persistence. It re-resolves each operation so moves/disappearing paths are checked. `core/safe-output.js` stages replacement with backup/restore handling. Do not turn I/O errors into “file missing” or write arbitrary paths from untrusted tool input. A backup mechanism is not a transaction or a lock against other applications. Only explicit report/appearance-copy actions use the text clipboard API; no clipboard reads are allowed.

Long-lived services are injected in `main.js`. A complex tool can add its own service there rather than hiding host state inside the registry or importing global Photoshop objects from pure logic. Avoid timers, polling, whole-panel replacement and global CSS. Controls must preserve keyboard/disabled states and long labels; scope styles beneath `#photoshoptool`.

`core/layers.js` shares numeric-ID lookup, checked substeps, owned-layer cleanup and Stamp Visible. Never keep a Layer wrapper across structural mutations. `tools/layers/service.js` provides independent layer commands with one history boundary and acknowledges effects only after commit. Native Cancel (-128 or the color picker's `value: false`) is reported as cancelled, with no PNG recovery advice.

`tools/png/smart-object.js` owns selection/composite planning and the parent history boundary. It saves the exact selection, stamps with `duplicate:true`, validates preservation of original IDs, removes only owned intermediates and opens/registers a new contents document. The PNG service owns file export/clipboard afterward, so an export error does not roll back an already committed Smart Object.

`plugin/product.json` and `plugin/manifest.json` are generated. Do not edit their versions/menu lists manually. `package.json.version` is the native x.y.0 source for personal display x.y (one-digit y, rollover 1.9 → 2.0); `scripts/version.cjs` derives display version and installer filename. `package.json` is the version source, and the command registry is the tool source. New platform capabilities/permissions require an explicit design decision; metadata cannot grant an API.

The original project is https://github.com/NasaatR/Photoshop_Tool. Preserve applicable MIT notices in substantial reuse. `Made by Nasaat` is product branding, not an additional licensing condition.

`core/tool-order.js` keeps stable-ID ordering within registry sections. `ui/reorder.js` implements explicit arrangement with drag, click and keyboard fallbacks; its callbacks move existing button nodes and persist once per completed move. New tools append in their section; do not reset saved order when adding a module. Dispose document listeners with the panel.

Smart Area keeps its legacy PNG tool ID. `tools/png/soft-mask.js` adds a parent-object mask inside extraction history, using exact selection retention and guarded native contraction. Its proportional blur lives under `photoshoptool.smartArea.v2` (schema 2, `blurPercent`), separate from PNG and legacy v1 pixel preferences. It selects the mask explicitly, deselects pixels and bakes one native Gaussian pass; live Feather is 0. Never route it through a Layer filter or add a persistent filter. Keep originals/old masks untouched and record effective radius/caps. `tools/layers/fill.js` provides proportional canvas cover/centering inside the existing layer history/target preparation. `tools/psd/service.js` uses native `saveAs.psd` with `asCopy=false` for conversion and `save()` for existing PSD/PSB projects; it must not use PNG replacement rules or modify the original image.

`tools/selection/` provides native selection-only operations independent of layer/file/clipboard state. Expand uses integer 1–500 px with a default of 8 and one history step. The standard-size Area & transform group contains Expand, Fill, Camera Raw and Mask / Invert; Smart Object and the adjustment/fill commands remain compact in Layers. A `format` field of PNG/PSD selects the bundled persistent file-format glyph; it is not a hideable caption. Settings callbacks save only their own scope and preserve unrelated drafts. The last settings tab uses a separate preference key.

Numeric settings use native sp-slider via ui/sliders.js beside exact input. Respect separate preview/commit callbacks and valid domains; a convenience rail is not a validation limit. Keep double-click Reset on sliders only, not numeric inputs. Main layout uses four-column wrapping flex flow; optional appearance.buttonSize affects height while the Layers tier stays compact.

Settings use one native resizable dialog via ui/settings-window.js with persistent controls, a separate viewport/footer and revision-guarded lifecycle. Scope hints to their current surface with unique IDs; mirror canonical theme classes. Preserve main scroll and drafts on close/reopen. Main dispatch blocks document commands while the dialog is open; report copy/save remain available. Use ui/focus.js for keyboard-only custom outlines and dispose owned listeners. The official Lucide Expand asset and its notices are bundled separately from the original MIT project license.

Fixed icons use ui/icon-data.json, a pinned selection from official Lucide SVG assets, rendered by ui/icons.js. Reuse the semantic map; bundle a genuine asset and its license when extending it. Fill=scaling, Smart Area=scan, Expand=expand. Keep the format tags in icon-only mode. Settings cards retain existing control nodes; tabs stay above settingsScroll in normal flow. The viewport observes header/footer size changes, including feedback wrapping. Copy appearance exports an allowlisted current-preview snapshot through the explicit text clipboard action, with selectable fallback and truthful persistence status.
