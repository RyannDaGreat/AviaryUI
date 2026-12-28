/**
 * Byte-level sfnt (TrueType / OpenType file) helpers: read the table directory, write a file again with one more table
 * (opentype.js can not write `kern`), and build a legacy `kern` table. Pure functions over bytes.
 */

const SFNT_HEADER_BYTES = 12;
const TABLE_RECORD_BYTES = 16;
const HEAD_ADJUSTMENT_OFFSET = 8;       // head.checkSumAdjustment: bytes from the start of the head table
const CHECKSUM_MAGIC = 0xB1B0AFBA;      // the whole file sums to this once head.checkSumAdjustment is set (OpenType spec)
const KERN_HEADER_BYTES = 4;            // kern table: version u16 + nTables u16
const KERN_SUBTABLE_HEADER_BYTES = 14;  // subtable: version, length, coverage, nPairs, searchRange, entrySelector, rangeShift (u16 each)
const KERN_PAIR_BYTES = 6;              // left u16, right u16, value i16
const KERN_LENGTH_MAX = 0xFFFF;         // a format 0 subtable stores its byte length in a u16
const KERN_COVERAGE_HORIZONTAL = 1;     // coverage: horizontal kerning, format 0 in the high byte
const INT16_MIN = -32768, INT16_MAX = 32767;  // kern values are 16-bit FWORDs

/** Hard format limit: the most pairs one `kern` format 0 subtable can hold ((65535 - 14) / 6 = 10920), because its length is a u16. */
export const KERN_MAX_PAIRS = Math.floor((KERN_LENGTH_MAX - KERN_SUBTABLE_HEADER_BYTES) / KERN_PAIR_BYTES);

/** Pure function. Checksum of table bytes: the sum of big-endian uint32 words, zero padded at the end. @example tableChecksum(new Uint8Array([0, 0, 0, 1, 0, 0, 0, 2])) // 3 */
export function tableChecksum(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let sum = 0;
  const whole = bytes.byteLength - (bytes.byteLength % 4);
  for (let i = 0; i < whole; i += 4) sum = (sum + view.getUint32(i)) >>> 0;
  if (whole < bytes.byteLength) {
    let tail = 0;
    for (let i = whole; i < bytes.byteLength; i++) tail |= bytes[i] << (24 - 8 * (i - whole));
    sum = (sum + (tail >>> 0)) >>> 0;
  }
  return sum;
}

/**
 * Pure function. Reads the table directory of an sfnt file.
 * @param {Uint8Array} bytes - TTF or OTF file
 * @returns {{sfntVersion: number, tables: {tag: string, data: Uint8Array}[]}}
 */
export function readSfnt(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint16(4), tables = [];
  for (let i = 0; i < count; i++) {
    const at = SFNT_HEADER_BYTES + i * TABLE_RECORD_BYTES;
    const tag = String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
    const offset = view.getUint32(at + 8), size = view.getUint32(at + 12);
    tables.push({tag, data: bytes.slice(offset, offset + size)});
  }
  return {sfntVersion: view.getUint32(0), tables};
}

/**
 * Pure function. Writes an sfnt file: sorted table directory, 4-byte padded tables, table checksums, and head.checkSumAdjustment.
 * @param {number} sfntVersion - 0x4F54544F ("OTTO") for CFF, 0x00010000 for TrueType
 * @param {{tag: string, data: Uint8Array}[]} tables
 * @returns {Uint8Array}
 * @example const file = writeSfnt(0x4F54544F, [{tag: "head", data: new Uint8Array(54)}]); readSfnt(file).tables[0].tag // "head"
 */
export function writeSfnt(sfntVersion, tables) {
  const sorted = [...tables].sort((a, b) => a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0);
  const count = sorted.length;
  const entrySelector = Math.floor(Math.log2(count)), searchRange = 2 ** entrySelector * TABLE_RECORD_BYTES;
  /** Pure function. A byte length rounded up to a multiple of 4 (tables are padded). @example padded(5) // 8 */
  const padded = size => (size + 3) & ~3;
  const directoryBytes = SFNT_HEADER_BYTES + count * TABLE_RECORD_BYTES;
  const total = directoryBytes + sorted.reduce((sum, table) => sum + padded(table.data.length), 0);
  const out = new Uint8Array(total), view = new DataView(out.buffer);
  view.setUint32(0, sfntVersion); view.setUint16(4, count); view.setUint16(6, searchRange);
  view.setUint16(8, entrySelector); view.setUint16(10, count * TABLE_RECORD_BYTES - searchRange);
  let offset = directoryBytes, headOffset = -1;
  sorted.forEach((table, i) => {
    const at = SFNT_HEADER_BYTES + i * TABLE_RECORD_BYTES;
    const data = table.tag === "head" ? table.data.slice() : table.data;
    if (table.tag === "head") { new DataView(data.buffer).setUint32(HEAD_ADJUSTMENT_OFFSET, 0); headOffset = offset; }
    for (let k = 0; k < 4; k++) out[at + k] = table.tag.charCodeAt(k);
    view.setUint32(at + 4, tableChecksum(data)); view.setUint32(at + 8, offset); view.setUint32(at + 12, data.length);
    out.set(data, offset);
    offset += padded(data.length);
  });
  if (headOffset >= 0) view.setUint32(headOffset + HEAD_ADJUSTMENT_OFFSET, (CHECKSUM_MAGIC - tableChecksum(out)) >>> 0);
  return out;
}

/** Pure function. The file with table `tag` added, or replaced if there is one. */
export function withTable(bytes, tag, data) {
  const {sfntVersion, tables} = readSfnt(bytes);
  return writeSfnt(sfntVersion, [...tables.filter(table => table.tag !== tag), {tag, data}]);
}

/** Pure function. The file with several tables added or replaced: `{GPOS: bytes, kern: bytes}`. */
export function withTables(bytes, tables) {
  const {sfntVersion, tables: existing} = readSfnt(bytes);
  return writeSfnt(sfntVersion, [...existing.filter(table => !(table.tag in tables)), ...Object.entries(tables).map(([tag, data]) => ({tag, data}))]);
}

/**
 * Pure function. A `kern` table (version 0, one horizontal format 0 subtable) from glyph-index pairs. Zero values are
 * left out and values are clamped to the 16-bit range. If there are more pairs than one subtable can hold
 * (`KERN_MAX_PAIRS`), the ones with the largest absolute value are kept.
 *
 * @param {{left: number, right: number, value: number}[]} pairs - Glyph indices and kerning in font units (negative = closer)
 * @returns {{data: Uint8Array, kept: number, dropped: number}}
 * @example buildKernTable([{left: 1, right: 2, value: -50}]).kept // 1
 * @example new DataView(buildKernTable([{left: 1, right: 2, value: -50}]).data.buffer).getInt16(KERN_HEADER_BYTES + KERN_SUBTABLE_HEADER_BYTES + 4) // -50
 */
export function buildKernTable(pairs) {
  const nonZero = pairs.map(pair => ({...pair, value: Math.max(INT16_MIN, Math.min(INT16_MAX, Math.round(pair.value)))})).filter(pair => pair.value !== 0);
  const strongest = nonZero.length > KERN_MAX_PAIRS ? [...nonZero].sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, KERN_MAX_PAIRS) : nonZero;
  const sorted = strongest.sort((a, b) => a.left - b.left || a.right - b.right);
  const count = sorted.length;
  const entrySelector = count ? Math.floor(Math.log2(count)) : 0, searchRange = count ? 2 ** entrySelector * KERN_PAIR_BYTES : 0;
  const subtableBytes = KERN_SUBTABLE_HEADER_BYTES + count * KERN_PAIR_BYTES;
  const data = new Uint8Array(KERN_HEADER_BYTES + subtableBytes), view = new DataView(data.buffer);
  view.setUint16(0, 0); view.setUint16(2, 1);
  const base = KERN_HEADER_BYTES;
  view.setUint16(base, 0); view.setUint16(base + 2, subtableBytes); view.setUint16(base + 4, KERN_COVERAGE_HORIZONTAL);
  view.setUint16(base + 6, count); view.setUint16(base + 8, searchRange); view.setUint16(base + 10, entrySelector);
  view.setUint16(base + 12, count * KERN_PAIR_BYTES - searchRange);
  sorted.forEach((pair, i) => {
    const at = base + KERN_SUBTABLE_HEADER_BYTES + i * KERN_PAIR_BYTES;
    view.setUint16(at, pair.left); view.setUint16(at + 2, pair.right); view.setInt16(at + 4, pair.value);
  });
  return {data, kept: count, dropped: nonZero.length - count};
}
