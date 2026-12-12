'use strict';
// An offline acceptance fixture for the Photoshop host, never bundled in UXP.
// One known change, plus small drift in every channel of every other pixel.
const fs = require('node:fs'), path = require('node:path');
const { crc32, deflateSync, inflateSync } = require('node:zlib');
const width = 128, height = 96;
function inside(x, y) { return x >= 48 && x < 80 && y >= 32 && y < 64; }
function sample(x, y, c, frame) {
  const base = 16 + (x * 7 + y * 17 + c * 23) % 96;
  if (frame === 'original') return base;
  if (inside(x, y)) return base + 96;
  return frame === 'edit' ? base + 2 : base;
}
function chunk(type, data) {
  const buf = Buffer.alloc(12 + data.length);
  buf.writeUInt32BE(data.length); buf.write(type, 4, 'ascii'); data.copy(buf, 8);
  buf.writeUInt32BE(crc32(buf.subarray(4, -4)), buf.length - 4);
  return buf;
}
function framePNG(frame) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((1 + width * 3) * height);
  let i = 0;
  for (let y = 0; y < height; y++) {
    raw[i++] = 0;
    for (let x = 0; x < width; x++) for (let c = 0; c < 3; c++) raw[i++] = sample(x, y, c, frame);
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
function predict(type, a, b, d) {
  if (type === 0) return 0;
  if (type === 1) return a;
  if (type === 2) return b;
  if (type === 3) return (a + b) >>> 1;
  if (type !== 4) throw new Error('Invalid PNG filter.');
  const p = a + b - d, da = Math.abs(p - a), db = Math.abs(p - b), dd = Math.abs(p - d);
  return da <= db && da <= dd ? a : db <= dd ? b : d;
}
function compare(png) {
  const { verifyPNG } = require('../plugin/tools/png/verify-file.js');
  const header = verifyPNG(png, { width, height, bitDepth: 8, mode: 'RGB' });
  if (png[28]) throw new Error('Save a non-interlaced PNG.');
  const parts = [];
  for (let pos = 8; pos < png.length;) {
    const n = png.readUInt32BE(pos), type = png.toString('ascii', pos + 4, pos + 8);
    if (type === 'tRNS' || type === 'acTL') throw new Error('Use an opaque, single-frame export.');
    if (type === 'IDAT') parts.push(png.subarray(pos + 8, pos + 8 + n));
    pos += 12 + n;
  }
  const channels = header.colorType === 6 ? 4 : 3, stride = width * channels;
  const size = height * (stride + 1), data = inflateSync(Buffer.concat(parts), { maxOutputLength: size });
  if (data.length !== size) throw new Error('Incomplete pixel data.');
  const counts = { exteriorPixels: 0, exteriorMismatches: 0, editPixels: 0, editMismatches: 0 };
  let prev = Buffer.alloc(stride), offset = 0;
  for (let y = 0; y < height; y++) {
    const filter = data[offset++], row = Buffer.alloc(stride);
    for (let i = 0; i < stride; i++) {
      const left = i >= channels ? row[i - channels] : 0, corner = i >= channels ? prev[i - channels] : 0;
      row[i] = data[offset++] + predict(filter, left, prev[i], corner);
    }
    for (let x = 0; x < width; x++) {
      const zone = inside(x, y) ? 'edit' : 'exterior';
      counts[zone + 'Pixels']++;
      let different = channels === 4 && row[x * channels + 3] !== 255;
      for (let c = 0; c < 3; c++) if (row[x * channels + c] !== sample(x, y, c, 'expected')) different = true;
      if (different) counts[zone + 'Mismatches']++;
    }
    prev = row;
  }
  return counts;
}
if (require.main === module) {
  const [, , mode, target] = process.argv;
  if (mode === 'make' && target) {
    fs.mkdirSync(target);
    for (const name of ['original', 'edit']) fs.writeFileSync(path.join(target, name + '.png'), framePNG(name), { flag: 'wx' });
    console.log('Place edit.png above original.png. Use threshold 12, expansion 0 and feather 0.');
  } else if (mode === 'check' && target) {
    const result = compare(fs.readFileSync(target));
    console.log(JSON.stringify(result));
    if (result.exteriorMismatches || result.editMismatches) process.exitCode = 1;
  } else {
    console.error('Use make <new-folder> or check <full-resolution-output.png>.');
    process.exitCode = 2;
  }
}
module.exports = { framePNG, compare };
