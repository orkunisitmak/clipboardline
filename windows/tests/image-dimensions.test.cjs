'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { imageDimensions, withinPixelLimit } = require('../lib/image-dimensions.cjs');

function makePngHeader(width, height) {
  const buf = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

function makeJpegHeader(width, height) {
  // SOI + APP0 (4 bytes) + SOF0 (11 bytes)
  const buf = Buffer.alloc(2 + 2 + 4 + 2 + 11);
  buf[0] = 0xff; buf[1] = 0xd8;
  buf[2] = 0xff; buf[3] = 0xe0; buf.writeUInt16BE(4, 4);
  buf[8] = 0xff; buf[9] = 0xc0; buf.writeUInt16BE(11, 10);
  buf[12] = 8;
  buf.writeUInt16BE(height, 13);
  buf.writeUInt16BE(width, 15);
  return buf;
}

function makeGifHeader(width, height) {
  const buf = Buffer.alloc(10);
  buf.write('GIF89a', 0, 'ascii');
  buf.writeUInt16LE(width, 6);
  buf.writeUInt16LE(height, 8);
  return buf;
}

function makeBmpHeader(width, height) {
  const buf = Buffer.alloc(26);
  buf.write('BM', 0, 'ascii');
  buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(width, 18);
  buf.writeInt32LE(height, 22);
  return buf;
}

function makeWebpVP8X(width, height) {
  const buf = Buffer.alloc(30);
  buf.write('RIFF', 0, 'ascii');
  buf.write('WEBP', 8, 'ascii');
  buf.write('VP8X', 12, 'ascii');
  const w = width - 1, h = height - 1;
  buf[24] = w & 0xff; buf[25] = (w >> 8) & 0xff; buf[26] = (w >> 16) & 0xff;
  buf[27] = h & 0xff; buf[28] = (h >> 8) & 0xff; buf[29] = (h >> 16) & 0xff;
  return buf;
}

test('parses dimensions from PNG, JPEG, GIF, BMP, and WebP headers without decoding pixels', () => {
  assert.deepEqual(imageDimensions(makePngHeader(1920, 1080)), { width: 1920, height: 1080 });
  assert.deepEqual(imageDimensions(makeJpegHeader(800, 600)), { width: 800, height: 600 });
  assert.deepEqual(imageDimensions(makeGifHeader(320, 240)), { width: 320, height: 240 });
  assert.deepEqual(imageDimensions(makeBmpHeader(640, -480)), { width: 640, height: 480 });
  assert.deepEqual(imageDimensions(makeWebpVP8X(4000, 3000)), { width: 4000, height: 3000 });
});

test('withinPixelLimit rejects decompression-bomb dimensions and malformed buffers', () => {
  assert.equal(withinPixelLimit(makePngHeader(4000, 4000), 16_000_000), true);
  assert.equal(withinPixelLimit(makePngHeader(4001, 4000), 16_000_000), false);
  assert.equal(withinPixelLimit(makePngHeader(20000, 20000), 80_000_000), false);
  assert.equal(withinPixelLimit(makePngHeader(0, 100), 16_000_000), false);
  assert.equal(withinPixelLimit(Buffer.from('not an image'), 16_000_000), false);
  assert.equal(withinPixelLimit(Buffer.alloc(0), 16_000_000), false);
});

test('rejects JPEG non-0xFF marker spoofing, ICO embedded oversized payloads, and parses compact VP8L WebP', () => {
  // Crafted JPEG: SOI + fake non-0xFF 0xC0 1x1 + real FF C0 10000x10000
  const spoofedJpeg = Buffer.from([
    0xff, 0xd8,
    0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00,
    0xff, 0xc0, 0x00, 0x0b, 0x08, 0x27, 0x10, 0x27, 0x10, 0x00, 0x00, 0x00, 0x00
  ]);
  assert.equal(imageDimensions(spoofedJpeg), null);
  assert.equal(withinPixelLimit(spoofedJpeg, 80_000_000), false);

  // Crafted ICO: 1x1 directory entry pointing to an embedded 10000x10000 PNG header
  const embeddedPng = makePngHeader(10000, 10000);
  const icoHeader = Buffer.alloc(22);
  icoHeader.writeUInt16LE(0, 0);
  icoHeader.writeUInt16LE(1, 2);
  icoHeader.writeUInt16LE(1, 4);
  icoHeader[6] = 1; icoHeader[7] = 1;
  icoHeader.writeUInt32LE(embeddedPng.length, 14);
  icoHeader.writeUInt32LE(22, 18);
  const spoofedIco = Buffer.concat([icoHeader, embeddedPng]);
  assert.deepEqual(imageDimensions(spoofedIco), { width: 10000, height: 10000 });
  assert.equal(withinPixelLimit(spoofedIco, 80_000_000), false);

  // Valid 26-byte VP8L lossless WebP (1x1)
  const vp8l = Buffer.alloc(26);
  vp8l.write('RIFF', 0, 'ascii');
  vp8l.writeUInt32LE(18, 4);
  vp8l.write('WEBP', 8, 'ascii');
  vp8l.write('VP8L', 12, 'ascii');
  vp8l.writeUInt32LE(6, 16);
  vp8l[20] = 0x2f;
  vp8l.writeUInt32LE((15 - 1) | ((25 - 1) << 14), 21);
  assert.deepEqual(imageDimensions(vp8l), { width: 15, height: 25 });
});
