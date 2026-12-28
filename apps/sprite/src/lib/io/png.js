/**
 * Exact PNG encoding. Canvas-based encoding stores premultiplied alpha and so changes the colour of semi-transparent
 * pixels (alpha 1 loses the colour entirely); this writes the pixels byte for byte. Runs in browsers and node.
 */
import {zlibSync} from "fflate";

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const BIT_DEPTH = 8;
const COLOR_TYPE_RGBA = 6;
const FILTER_NONE = 0; // per-row filter byte
const CRC_POLYNOMIAL = 0xedb88320; // the reflected CRC-32 polynomial the PNG spec uses
const CRC_TABLE = Uint32Array.from({length: 256}, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? CRC_POLYNOMIAL ^ (n >>> 1) : n >>> 1;
  return n;
});

/**
 * Pure function. CRC-32 of bytes, as PNG chunks use.
 *
 * @param {Uint8Array} bytes
 * @returns {number} unsigned 32-bit
 *
 * @example crc32(new TextEncoder().encode("IEND")) // 0xae426082
 */
export function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Pure function. One PNG chunk: length, type, data, CRC of type+data.
 *
 * @param {string} type - 4 ASCII letters @param {Uint8Array} data
 * @returns {Uint8Array} (12 + data.length) bytes
 *
 * @example pngChunk("IEND", new Uint8Array(0)) // Uint8Array [0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130]
 */
function pngChunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/**
 * Pure function. Encode pixels as an RGBA PNG, exactly (no premultiplication, no colour management).
 *
 * @param {Uint32Array} pixels - (h*w) 0xAABBGGRR @param {number} w @param {number} h
 * @returns {Uint8Array} PNG file bytes
 *
 * @example encodePng(Uint32Array.of(0xff0000ff), 1, 1) // Uint8Array [137, 80, 78, 71, 13, 10, 26, 10, ...] (a 1x1 red PNG)
 */
export function encodePng(pixels, w, h) {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1) throw new Error(`encodePng: size must be positive integers, got ${w}x${h}`);
  if (pixels.length !== w * h) throw new Error(`encodePng: ${pixels.length} pixels, expected ${w * h} (${w}x${h})`);
  const rgba = new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength); // 0xAABBGGRR is R,G,B,A in memory on little-endian machines (see ../color.js)
  const rowBytes = w * 4;
  const raw = new Uint8Array(h * (rowBytes + 1));
  for (let y = 0; y < h; y++) {
    raw[y * (rowBytes + 1)] = FILTER_NONE;
    raw.set(rgba.subarray(y * rowBytes, (y + 1) * rowBytes), y * (rowBytes + 1) + 1);
  }
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, w);
  view.setUint32(4, h);
  header.set([BIT_DEPTH, COLOR_TYPE_RGBA, 0, 0, 0], 8); // then compression 0, filter method 0, no interlace
  const parts = [Uint8Array.from(PNG_SIGNATURE), pngChunk("IHDR", header), pngChunk("IDAT", zlibSync(raw)), pngChunk("IEND", new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  parts.reduce((offset, p) => (out.set(p, offset), offset + p.length), 0);
  return out;
}
