'use strict';
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), cp = require('node:child_process');
const { releaseInfo } = require('./version.cjs');
const { createManifest, walk } = require('./build.cjs');
const root = path.resolve(__dirname, '..'), plugin = path.join(root, 'plugin');
const pkg = require('../package.json'), product = require('../plugin/product.json'), manifest = require('../plugin/manifest.json'), registry = require('../plugin/tools/index.js');
// Apply the same literal policy to CSS templates and JS DOM styles. Color input
// parsing stays in core. UI code uses explicit neutral long hex or theme tokens.
function checkMonochrome(source, file = 'UI') {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, '');
  const reject = (match, why) => {
    if (match) assert.fail(file + ':' + text.slice(0, match.index).split('\n').length + ' · ' + why + ' (' + match[0].slice(0, 60) + ')');
  };
  reject(/\bborder(?:-?left|-?inline-?start)/i.exec(text), 'Left borders are prohibited');
  reject(/\bborder-?inline(?:width|color|style)?\b/i.exec(text), 'Inline borders can create a left rule');
  reject(/\bbox-?shadow\b(?:[^;{}]|\$\{[^{};]*\})*?\binset\b/i.exec(text), 'Inset shadow accents are prohibited');
  reject(/:{1,2}\s*(?:before|after)\b/i.exec(text), 'No pseudo-element accent bars');
  reject(/\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix)\s*\(/i.exec(text), 'Use neutral long hex instead of color functions');
  reject(/\b(?:red|blue|green|teal|navy|orange|yellow|purple|violet|cyan|aqua|lime|magenta|fuchsia|maroon|olive|pink|gold|tomato|coral|salmon|brown|indigo|rebeccapurple)\b/i.exec(text), 'Non-neutral named UI color');
  for (const match of text.matchAll(/#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})\b/gi)) {
    const hex = match[1].toLowerCase();
    if (hex.length < 6) reject(match, 'Shorthand UI color');
    if (hex.slice(0, 2) !== hex.slice(2, 4) || hex.slice(0, 2) !== hex.slice(4, 6)) reject(match, 'Non-neutral UI color');
  }
}
module.exports = { checkMonochrome };
if (require.main === module) {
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
      if (file.startsWith(path.join(plugin, 'ui') + path.sep)) checkMonochrome(text, path.relative(root, file));
      assert.doesNotMatch(text, /\b(?:eval|fetch|XMLHttpRequest|WebSocket)\s*\(|new\s+Function\s*\(|child_process/);
      assert.doesNotMatch(text, /\bclipboard\.(?:read|readText|getContent|clearContent)\s*\(/);
      if (file !== path.join(plugin, 'tools', 'batch', 'service.js')) assert.doesNotMatch(text, /\bgetFolder\s*\(/);
      else assert.equal((text.match(/\bfs\.getFolder\s*\(/g) || []).length, 1, 'Only the explicit folder mask command may prompt once');
      for (const [, name] of text.matchAll(/require\(['"]([^'"]+)['"]\)/g)) {
        if (name.startsWith('.')) assert.ok(fs.existsSync(path.resolve(path.dirname(file), name)), 'Missing module: ' + name);
        else assert.ok(['photoshop', 'uxp'].includes(name), 'Node/browser module in UXP source: ' + name);
      }
    }
  }
  console.log('Syntax, registry/manifest parity, version, runtime imports, permissions and monochrome UI: pass');
}
