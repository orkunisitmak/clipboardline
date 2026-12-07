'use strict';

// Parse image dimensions from container headers before handing untrusted bytes
// to nativeImage, preventing compressed decompression bombs from allocating
// huge pixel buffers in the Electron main process.
function pngDimensions(bytes) {
  if (bytes.length < 24) return null;
  if (bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47 ||
      bytes[4] !== 0x0d || bytes[5] !== 0x0a || bytes[6] !== 0x1a || bytes[7] !== 0x0a) return null;
  if (bytes.toString('ascii', 12, 16) !== 'IHDR') return null;
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
  return width > 0 && height > 0 ? { width, height } : null;
}

function gifDimensions(bytes) {
  if (bytes.length < 10) return null;
  const header = bytes.toString('ascii', 0, 6);
  if (header !== 'GIF87a' && header !== 'GIF89a') return null;
  const width = bytes.readUInt16LE(6), height = bytes.readUInt16LE(8);
  return width > 0 && height > 0 ? { width, height } : null;
}

function bmpDimensions(bytes) {
  if (bytes.length < 26 || bytes[0] !== 0x42 || bytes[1] !== 0x4d) return null;
  const dibSize = bytes.readUInt32LE(14);
  let width, height;
  if (dibSize === 12) {
    width = bytes.readUInt16LE(18);
    height = bytes.readUInt16LE(20);
  } else if (dibSize >= 40) {
    width = bytes.readInt32LE(18);
    height = Math.abs(bytes.readInt32LE(22));
  } else {
    return null;
  }
  return width > 0 && height > 0 ? { width, height } : null;
}

function jpegDimensions(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 1 < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    while (offset < bytes.length && bytes[offset] === 0xff) offset++;
    if (offset >= bytes.length) return null;
    const marker = bytes[offset++];
    if (marker === 0x00 || marker === 0xd8 || marker === 0xd9 || marker === 0xda) return null; // byte-stuffing, SOI, EOI, or SOS before SOF
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue; // standalone markers
    if (offset + 2 > bytes.length) return null;
    const length = bytes.readUInt16BE(offset);
    if (length < 2 || offset + length > bytes.length) return null;
    const isSOF = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isSOF) {
      if (length < 7 || offset + 7 > bytes.length) return null;
      const height = bytes.readUInt16BE(offset + 3);
      const width = bytes.readUInt16BE(offset + 5);
      return width > 0 && height > 0 ? { width, height } : null;
    }
    offset += length;
  }
  return null;
}

function webpDimensions(bytes) {
  if (bytes.length < 25 || bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP') return null;
  const chunk = bytes.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    if (bytes.length < 30) return null;
    const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
    const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
    return width > 0 && height > 0 ? { width, height } : null;
  }
  if (chunk === 'VP8L') {
    if (bytes[20] !== 0x2f) return null;
    const bits = bytes.readUInt32LE(21);
    const width = (bits & 0x3fff) + 1;
    const height = ((bits >> 14) & 0x3fff) + 1;
    return width > 0 && height > 0 ? { width, height } : null;
  }
  if (chunk === 'VP8 ') {
    if (bytes.length < 30 || bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null;
    const width = bytes.readUInt16LE(26) & 0x3fff;
    const height = bytes.readUInt16LE(28) & 0x3fff;
    return width > 0 && height > 0 ? { width, height } : null;
  }
  return null;
}

function icoDimensions(bytes) {
  if (bytes.length < 22 || bytes.readUInt16LE(0) !== 0 || bytes.readUInt16LE(2) !== 1) return null;
  const count = bytes.readUInt16LE(4);
  if (count < 1 || bytes.length < 6 + count * 16) return null;
  let maxPixels = 0, best = null;
  const consider = (dims) => {
    if (!dims || dims.width <= 0 || dims.height <= 0) return false;
    const pixels = dims.width * dims.height;
    if (pixels > maxPixels) { maxPixels = pixels; best = dims; }
    return true;
  };
  for (let i = 0; i < count; i++) {
    const base = 6 + i * 16;
    const dirDims = { width: bytes[base] || 256, height: bytes[base + 1] || 256 };
    const size = bytes.readUInt32LE(base + 8);
    const offset = bytes.readUInt32LE(base + 12);
    if (size < 16 || offset < 6 + count * 16 || offset + size > bytes.length) return null;
    const payload = bytes.subarray(offset, offset + size);
    let embedded = pngDimensions(payload);
    if (!embedded) {
      const dibSize = payload.readUInt32LE(0);
      if (dibSize < 40 || dibSize > payload.length) return null;
      const width = payload.readInt32LE(4);
      const rawHeight = Math.abs(payload.readInt32LE(8));
      const height = Math.ceil(rawHeight / 2);
      if (width <= 0 || height <= 0) return null;
      embedded = { width, height };
    }
    if (!consider(dirDims) || !consider(embedded)) return null;
  }
  return best;
}

function imageDimensions(input) {
  const bytes = Buffer.isBuffer(input) ? input : Buffer.from(input || []);
  return pngDimensions(bytes) || jpegDimensions(bytes) || webpDimensions(bytes) || gifDimensions(bytes) || bmpDimensions(bytes) || icoDimensions(bytes);
}

function withinPixelLimit(input, maxPixels) {
  const dims = imageDimensions(input);
  return Boolean(dims && dims.width > 0 && dims.height > 0 && dims.width * dims.height <= maxPixels);
}

module.exports = { imageDimensions, withinPixelLimit };
