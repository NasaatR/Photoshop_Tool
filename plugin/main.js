'use strict';
const ps = require('photoshop');
const uxp = require('uxp');
const product = require('./product.json');
const registry = require('./tools/index.js');
const { createHost } = require('./core/host.js');
const { getEnvironment } = require('./core/environment.js');
const { createRunner } = require('./core/runner.js');
const { createDiagnostics, formatReport, copyReport } = require('./core/diagnostics.js');
const { createPreferences, readExportDraft, readSmartAreaValue, readSelectionDraft, readContractDraft, selectionContractPx } = require('./core/preferences.js');
const { createOutputAccess } = require('./core/output-access.js');
const { createPNGService } = require('./tools/png/service.js');
const { createLayerService } = require('./tools/layers/service.js');
const { createPSDService } = require('./tools/psd/service.js');
const { createSelectionService } = require('./tools/selection/service.js');
const { createPanel } = require('./ui/panel.js');
const { appearanceSnapshot, settingsSnapshot } = require('./core/appearance-snapshot.js');
const preferences = createPreferences(localStorage);
const diagnostics = createDiagnostics();
const environment = getEnvironment(ps, uxp);
const host = createHost(ps, environment);
const outputAccess = createOutputAccess(uxp.storage.localFileSystem);
const services = { host, layers: createLayerService(host), selection: createSelectionService(host), psd: createPSDService(host, uxp.storage.localFileSystem, outputAccess), png: createPNGService(host, outputAccess, file => file.read({ format: uxp.storage.formats.binary })) };
let order = preferences.order();
let settingsTab = preferences.settingsTab();
let defaults = preferences.defaults();
let lastTool = preferences.lastTool();
const sel = preferences.selection();
let draft = { ...preferences.export(), smartAreaBlurPercent: preferences.smartArea().blurPercent, expandPx: sel.expandPx, contractPx: selectionContractPx(sel) }, appearance = preferences.refreshAppearance(preferences.appearance()), visibility = preferences.exposeCopyButton(preferences.visibility());
let view = null, uiBusy = false, pending = preferences.problems().length ? [preferences.problems().join('\n'), 'error'] : ['Ready', 'ready'];
const roots = new WeakSet(), lifecycle = { creates: 0, shows: 0, destroys: 0 };
preferences.problems().forEach(message => diagnostics.event('warning', 'preferences', message));
const errorMessage = error => error && error.message != null ? String(error.message) : String(error);
function exportClipboardEnabled() { try { return ps.app.preferences.general.exportClipboard === true; } catch (_) { return false; } }
function status(text, state = 'working') { pending = [text, state]; if (view) view.status(text, state, !exportClipboardEnabled()); }
const runner = createRunner(registry, context => ({ ...context, services }), status, product.version, diagnostics);
function failure(scope, error) { diagnostics.error(scope, error); status(errorMessage(error), 'error'); }
function capture() { if (view) { draft = view.values(); appearance = view.appearance(); visibility = view.visibility(); order = view.order(); } }
function disable(value) { uiBusy = value; if (view) view.disable(value); }
async function showMenuAlert(message) { try { await ps.app.showAlert(message); } catch (alertError) { diagnostics.error('alert', alertError); } }
async function invoke(id, menu) {
  if (runner.busy || uiBusy || view && view.settingsOpen()) return;
  let value;
  try { capture(); const tool = registry.get(id); value = tool.readOptions ? tool.readOptions(draft) : {}; } catch (e) { runner.reject(id, e); const message = errorMessage(e); status(message, 'error'); if (menu) await showMenuAlert(message); return; }
  lastTool = id;
  try { preferences.saveLastTool(id); } catch (_) {}
  if (view) view.setLastTool(id);
  disable(true);
  try { const result = await runner.run(id, value); if (menu && result.status === 'error') await showMenuAlert(pending[0]); }
  catch (e) { failure('tool invocation', e); }
  finally { disable(false); }
}
async function external() {
  if (uiBusy || runner.busy) return; disable(true);
  try { await host.modal('Photoshop Tool: Enable external paste', async () => { ps.app.preferences.general.exportClipboard = true; }); status('External paste enabled.', 'ready'); }
  catch (e) { failure('external paste preference', e); } finally { disable(false); }
}
function reportText() {
  capture();
  let platform = 'unknown';
  try { platform = navigator.platform || 'unknown'; } catch (_) {}
  const actionsSummary = {
    conflictMode: draft.conflictMode || (draft.overwrite === false ? 'stop' : 'replace'),
    srgb: draft.srgb === true,
    compression: draft.compression,
    smartAreaBlurPercent: draft.smartAreaBlurPercent,
    expandPx: draft.expandPx,
    contractPx: draft.contractPx
  };
  return formatReport({ schema: 2, product: product.name, version: product.version, displayVersion: product.displayVersion, generatedAt: new Date().toISOString(), photoshop: environment.photoshop, environment, platform,
    status: pending[0], statusState: pending[1], exportClipboard: exportClipboardEnabled(), lastOperation: runner.report(),
    configuration: { defaultsCustom: defaults.custom, lastTool, actions: actionsSummary },
    interface: { ...lifecycle, appearance, visibility, order, tooltip: view ? view.tooltipReport() : null, settingsTab: view ? view.settingsTab() : null, scroll: view ? view.scrollReport() : null, width: view ? view.root.clientWidth : null, height: view ? view.root.clientHeight : null, backgroundPolling: false, animations: false },
    tools: registry.list().map(t => t.id), diagnostics: diagnostics.report() });
}
function reportStatus(text) { if (view) view.reportStatus(text); }
async function writeSnapshotClipboard(buildPayload, scope, successLabel) {
  if (!view || uiBusy || runner.busy) return;
  const target = view; let text = '';
  disable(true);
  try {
    text = JSON.stringify(buildPayload(target), null, 2);
    const clipboard = typeof navigator === 'undefined' ? null : navigator.clipboard;
    if (!clipboard || typeof clipboard.writeText !== 'function') throw new Error('Text clipboard is unavailable.');
    await clipboard.writeText(text);
    if (view === target) target.appearanceCopyResult(text, null, successLabel);
  } catch (error) {
    diagnostics.error(scope, error);
    if (view === target) target.appearanceCopyResult(text, error);
  } finally { disable(false); }
}
async function copyAppearance() {
  return writeSnapshotClipboard(target => appearanceSnapshot(product, target.appearanceExport()), 'copy appearance', 'Appearance copied · paste with Ctrl+V');
}
async function copyAllSettings() {
  return writeSnapshotClipboard(target => settingsSnapshot(product, target.settingsExport()), 'copy settings', 'All settings copied · paste with Ctrl+V');
}
async function copyDefaultConfig() {
  return writeSnapshotClipboard(() => {
    const current = preferences.defaults();
    return settingsSnapshot(product, { appearance: current.appearance, actions: current.actions, state: 'saved', snapshotKind: current.custom ? 'local-defaults' : 'factory-defaults' });
  }, 'copy defaults', 'Default config copied · paste with Ctrl+V');
}
async function report(destination) {
  if (uiBusy || runner.busy) return; disable(true);
  try {
    if (destination === 'clipboard') {
      const clipboard = typeof navigator === 'undefined' ? null : navigator.clipboard;
      await copyReport(clipboard, reportText());
      diagnostics.event('info', 'report', 'Report copied to text clipboard.');
      reportStatus('Report copied. Paste it with Ctrl+V.');
      return;
    }
    const file = await uxp.storage.localFileSystem.getFileForSaving('Photoshop-Tool-report.txt', { types: ['txt'] });
    if (!file) { reportStatus('Report save cancelled.'); return; }
    await file.write(reportText());
    diagnostics.event('info', 'report', 'Report saved to a text file.');
    reportStatus('Report saved. Clipboard unchanged.');
  } catch (e) { diagnostics.error('report ' + destination, e); reportStatus('Report not ' + (destination === 'clipboard' ? 'copied' : 'saved') + ': ' + errorMessage(e) + (destination === 'clipboard' ? ' Use Save report.' : '')); }
  finally { disable(false); }
}
function mount(root) {
  if (!roots.has(root)) {
    if (root.style) Object.assign(root.style, { backgroundColor: 'var(--uxp-host-background-color, #252525)', width: '100%', height: '100%', minWidth: '0', minHeight: '0', display: 'flex', flexDirection: 'column', overflow: 'hidden', margin: '0', padding: '0', boxSizing: 'border-box' });
    roots.add(root);
  }
  if (!view) view = createPanel(root.ownerDocument || document, registry.list(), draft, appearance, visibility, {
    appearanceSaved: !preferences.problems().some(message => /appearance/.test(message)),
    run: id => invoke(id, false), external, report: () => report('file'), copyReport: () => report('clipboard'), copyAppearance, copyAllSettings, copyDefaultConfig, draft: capture, error: failure,
    changed(scope) {
      try {
        capture();
        if (scope === 'expand') preferences.saveSelection({ ...preferences.selection(), ...readSelectionDraft(draft) });
        else if (scope === 'contract') preferences.saveSelection({ ...preferences.selection(), ...readContractDraft(draft) });
        else if (scope === 'selection') preferences.saveSelection({ schema: 1, ...readSelectionDraft(draft), ...readContractDraft(draft) });
        else if (scope === 'smart') preferences.saveSmartArea(readSmartAreaValue(draft));
        else preferences.saveExport(readExportDraft(draft));
        return true;
      } catch (e) { failure('action preferences', e); return false; }
    },
    appearance(value) { appearance = value; try { preferences.saveAppearance(value); return true; } catch (e) { failure('appearance preferences', e); return false; } },
    order(value) { order = value; try { order = preferences.saveOrder(value); } catch (e) { failure('tool order preferences', e); } },
    settingsTab(value) { settingsTab = value; try { preferences.saveSettingsTab(value); } catch (e) { failure('settings navigation', e); } },
    visibility(value) { visibility = value; try { preferences.saveVisibility(value); return true; } catch (e) { failure('tool visibility preferences', e); return false; } },
    saveDefaults(value) { try { defaults = preferences.saveDefaults(value); return defaults; } catch (e) { failure('local default preferences', e); return null; } },
    clearDefaults() { try { defaults = preferences.clearDefaults(); return defaults; } catch (e) { failure('local default preferences', e); return null; } },
    lastTool(id) { lastTool = id; try { preferences.saveLastTool(id); } catch (_) {} }
  }, product.displayVersion, order, settingsTab, defaults, lastTool);
  if (view.root.parentNode !== root) root.appendChild(view.root);
  view.mount(root);
  view.disable(uiBusy); status(pending[0], pending[1]);
}
const commands = {};
registry.list().forEach(tool => { commands[tool.commandId] = () => invoke(tool.id, true); });
uxp.entrypoints.setup({ commands, panels: { relayPanel: {
  create(root) { lifecycle.creates++; mount(root); }, show(root) { lifecycle.shows++; mount(root); },
  hide() { if (view) view.dismissHints(); },
  destroy() { lifecycle.destroys++; capture(); if (view) view.dispose(); if (view && view.root.parentNode) view.root.parentNode.removeChild(view.root); view = null; }
} } });
