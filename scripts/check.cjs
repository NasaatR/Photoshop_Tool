'use strict';
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), cp = require('node:child_process');
const { releaseInfo } = require('./version.cjs');
const { createManifest, walk } = require('./build.cjs');
const root = path.resolve(__dirname, '..'), plugin = path.join(root, 'plugin');
const pkg = require('../package.json'), product = require('../plugin/product.json'), manifest = require('../plugin/manifest.json'), registry = require('../plugin/tools/index.js');
assert.equal(product.version, pkg.version); assert.equal(manifest.version, pkg.version); assert.equal(manifest.id, 'com.nasaat.pngrelay');
assert.equal(product.displayVersion, releaseInfo(pkg.version).displayVersion);
assert.equal(manifest.manifestVersion, 5);
assert.equal(manifest.main, 'main.js');
assert.ok(fs.statSync(path.join(plugin, manifest.main)).isFile());
assert.deepEqual(manifest.host, { app: 'PS', minVersion: '26.9.0', data: { apiVersion: 2, enableMenuRecording: true } });
assert.deepEqual(manifest.requiredPermissions, { localFileSystem: 'fullAccess', clipboard: 'readAndWrite' });
assert.deepEqual(manifest, createManifest(product, registry.list()));
for (const file of walk(plugin)) {
  assert.ok(/\.(js|json)$/.test(file), 'Unexpected runtime file: ' + file);
  if (file.endsWith('.js')) {
    cp.execFileSync(process.execPath, ['--check', file]);
    const text = fs.readFileSync(file, 'utf8');
    if (path.dirname(file) === path.join(plugin, 'ui')) {
      assert.doesNotMatch(text, /border(?:-left|-inline-start|Left|InlineStart)/, file);
      for (const [, r, g, b] of text.matchAll(/#([\da-f]{2})([\da-f]{2})([\da-f]{2})\b/gi)) {
        assert.ok(r.toLowerCase() === g.toLowerCase() && r.toLowerCase() === b.toLowerCase(), 'Non-neutral UI color in ' + file);
      }
    }
    assert.doesNotMatch(text, /\b(?:eval|fetch|XMLHttpRequest|WebSocket)\s*\(|new\s+Function\s*\(|child_process/);
    assert.doesNotMatch(text, /\b(?:clipboard\.(?:read|readText|getContent|clearContent)|getFolder)\s*\(/);
    for (const [, name] of text.matchAll(/require\(['"]([^'"]+)['"]\)/g)) {
      if (name.startsWith('.')) assert.ok(fs.existsSync(path.resolve(path.dirname(file), name)), 'Missing module: ' + name);
      else assert.ok(['photoshop', 'uxp'].includes(name), 'Node/browser module in UXP source: ' + name);
    }
  }
}
console.log('Syntax, registry/manifest parity, version, runtime imports and permissions: pass');
