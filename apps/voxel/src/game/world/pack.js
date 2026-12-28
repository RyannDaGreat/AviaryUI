/**
 * Compressed blocks of a column (R296: "perhaps chunks could be compressed zipped? would that help?"). The blocks of a column are mostly a few kinds of block in big runs, so a palette pass
 * (each 16 x 16 x 16 section keeps the distinct ids it holds and one small index per cell) and then deflate take a column of the deep band from about 120 KiB to about 6 KiB (agents/reports/hellcoaster295.md:
 * measured over the whole hell coaster corridor), and unpacking one takes about a tenth of a millisecond, where generating the column takes tens. The world keeps the columns it lets go
 * of in this form (world.js `shelve`), which is what lets a ride keep the land along its whole route (World.setCorridor) in a few MiB.
 *
 * Layout of a packed column, before deflate: a u16 count of sections, then for each section a u16 index (as in Column.secs), a u8 kind, and its data. Kind 0: the whole section is one id (u16;
 * the section comes back as the shared uniform section of that id, column.js uniformSection). Kind 1: a palette of n u16 ids (u16 n first), then one index per cell, 1, 2, 4, 8 or 16 bits wide
 * by n, least bits first, the cells of a section in order.
 */
import {deflateSync, inflateSync} from "fflate";
import {SECTION_CELLS, uniformSection, isShared} from "../column.js";

/** Deflate level of a packed column: 1 is the fastest, and the palette pass has already done most of the work (measured: level 6 saves about a fifth more and takes three times as long). */
const DEFLATE_LEVEL = 1;
/** Widths (bits) of a cell's index by palette size: the narrowest that holds every index. */
const bitsFor = n => n <= 2 ? 1 : n <= 4 ? 2 : n <= 16 ? 4 : n <= 256 ? 8 : 16;

/**
 * Pure function. Palette pass of one section: the ids it holds and one index per cell, packed.
 *
 * @param {Uint16Array} sec - SECTION_CELLS block ids
 * @returns {Uint8Array} u16 n, n u16 ids, then the packed indexes
 *
 * @example unpackPalette(packPalette(Uint16Array.from({length: 4096}, (_, i) => i % 3)), 4096).slice(0, 6) // Uint16Array [0, 1, 2, 0, 1, 2]
 */
export function packPalette(sec) {
  const ids = [...new Set(sec)], index = new Map(ids.map((id, i) => [id, i])), bits = bitsFor(ids.length), head = 2 + 2 * ids.length;
  const out = new Uint8Array(head + Math.ceil(sec.length * bits / 8)), view = new DataView(out.buffer);
  view.setUint16(0, ids.length, true);
  ids.forEach((id, i) => view.setUint16(2 + 2 * i, id, true));
  if (bits === 16) { for (let i = 0; i < sec.length; i++) view.setUint16(head + 2 * i, index.get(sec[i]), true); return out; }
  for (let i = 0, at = head, acc = 0, n = 0; i < sec.length; i++) {
    acc |= index.get(sec[i]) << n; n += bits;
    if (n >= 8) { out[at++] = acc & 255; acc >>>= 8; n -= 8; }
    if (i === sec.length - 1 && n > 0) out[at] = acc & 255; // the last, part-filled byte
  }
  return out;
}

/**
 * Pure function. Undoes packPalette.
 *
 * @param {Uint8Array} bytes @param {number} cells - cells in the section
 * @returns {Uint16Array}
 * @example unpackPalette(packPalette(Uint16Array.of(7, 7, 9, 7, 9, 9, 7, 7)), 8) // Uint16Array [7, 7, 9, 7, 9, 9, 7, 7]
 */
export function unpackPalette(bytes, cells) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), n = view.getUint16(0, true), bits = bitsFor(n), head = 2 + 2 * n, out = new Uint16Array(cells);
  const ids = Array.from({length: n}, (_, i) => view.getUint16(2 + 2 * i, true));
  if (bits === 16) { for (let i = 0; i < cells; i++) out[i] = ids[view.getUint16(head + 2 * i, true)]; return out; }
  const mask = (1 << bits) - 1, perByte = 8 / bits;
  for (let i = 0; i < cells; i++) out[i] = ids[(bytes[head + Math.floor(i / perByte)] >> ((i % perByte) * bits)) & mask];
  return out;
}

/** Size in bytes of the palette pass's output for a section of `cells` cells and `n` ids. @example paletteBytes(4096, 2) // 4 + 512 */
const paletteBytes = (cells, n) => 2 + 2 * n + (bitsFor(n) === 16 ? 2 * cells : Math.ceil(cells * bitsFor(n) / 8));

/**
 * Pure function. The sections of a column packed into one byte array (palette pass per section, then deflate over all of them).
 *
 * @param {Array<Uint16Array|undefined>} secs - Column.secs (undefined: air; a shared section is one id all over)
 * @returns {Uint8Array}
 *
 * @example
 * const secs = []; secs[3] = uniformSection(5); secs[4] = Uint16Array.from({length: 4096}, (_, i) => i < 100 ? 2 : 0);
 * const back = unpackSecs(packSecs(secs)); back[3][0] === 5 && isShared(back[3]) && back[4][99] === 2 && back[4][100] === 0 && back[0] === undefined // true
 * packSecs(secs).length < 100 // true: a run of one id costs next to nothing
 */
export function packSecs(secs) {
  const parts = [];
  secs.forEach((sec, i) => {
    if (!sec) return;
    const uniform = isShared(sec), body = uniform ? new Uint8Array(2) : packPalette(sec), head = new Uint8Array(5);
    new DataView(head.buffer).setUint16(0, i, true); head[2] = uniform ? 0 : 1;
    if (uniform) new DataView(body.buffer).setUint16(0, sec[0], true);
    parts.push(head.subarray(0, 3), body);
  });
  const count = new Uint8Array(2); new DataView(count.buffer).setUint16(0, parts.length / 2, true);
  const all = new Uint8Array(2 + parts.reduce((n, p) => n + p.length, 0));
  all.set(count, 0); let at = 2;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return deflateSync(all, {level: DEFLATE_LEVEL});
}

/**
 * Pure function. Undoes packSecs.
 *
 * @param {Uint8Array} packed
 * @returns {Array<Uint16Array|undefined>} Column.secs (the uniform sections shared again)
 */
export function unpackSecs(packed) {
  const bytes = inflateSync(packed), view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), count = view.getUint16(0, true), secs = [];
  let at = 2;
  for (let k = 0; k < count; k++) {
    const i = view.getUint16(at, true), kind = bytes[at + 2];
    at += 3;
    if (kind === 0) { secs[i] = uniformSection(view.getUint16(at, true)); at += 2; continue; }
    const n = view.getUint16(at, true), size = paletteBytes(SECTION_CELLS, n);
    secs[i] = unpackPalette(bytes.subarray(at, at + size), SECTION_CELLS); at += size;
  }
  return secs;
}
