/**
 * A GPOS table that holds kerning: one `kern` feature (script DFLT and latn), one lookup of type 9 (extension) whose subtables are
 * pair adjustment, format 1 (explicit pairs, x advance only). Browsers (HarfBuzz) read kerning from GPOS and ignore the legacy `kern`
 * table, so this is what makes kerning show in a web page.
 *
 * Offsets inside a pair adjustment subtable are 16 bit, so one subtable can hold about 16000 pairs; more pairs go in more subtables,
 * split by the first glyph (the extension wrapper reaches each of them with a 32 bit offset). Pure functions over numbers and bytes.
 */

const TAG_DFLT = "DFLT", TAG_LATN = "latn", TAG_KERN = "kern";
const GPOS_VERSION_1_0 = 0x00010000;
const HEADER_BYTES = 10;                 // version u32 + three u16 offsets
const SCRIPT_LIST_BYTES = 26;            // count u16, 2 records of 6, one Script (4) with its default LangSys (8)
const SCRIPT_RECORD_OFFSET = 14;         // both script records point at the one Script table after the two records
const FEATURE_LIST_BYTES = 14;           // count u16, 1 record of 6, one Feature table (6)
const LOOKUP_TYPE_PAIR = 2, LOOKUP_TYPE_EXTENSION = 9;
const EXTENSION_RECORD_BYTES = 8;        // format u16, extension lookup type u16, offset u32
const PAIR_POS_HEADER_BYTES = 10;        // format, coverageOffset, valueFormat1, valueFormat2, pairSetCount (u16 each)
const PAIR_SET_HEADER_BYTES = 2;         // pairValueCount
const PAIR_RECORD_BYTES = 4;             // second glyph u16 + x advance i16
const COVERAGE_HEADER_BYTES = 4;         // format u16, glyphCount u16
const VALUE_FORMAT_X_ADVANCE = 0x0004;
const U16_MAX = 0xFFFF;                  // offsets inside a subtable are u16: the last pair set must start at or before this
const INT16_MIN = -32768, INT16_MAX = 32767;
const NO_REQUIRED_FEATURE = 0xFFFF;

/** Pure function. Writes ASCII text as 4 tag bytes into a DataView. */
const putTag = (view, at, tag) => { for (let i = 0; i < 4; i++) view.setUint8(at + i, tag.charCodeAt(i)); };

/**
 * Pure function. Groups pairs by first glyph: `[{left, rights: [{right, value}, ...]}]`, both sorted by glyph index; zero values are left out and values clamped to 16 bits.
 * @example groupPairs([{left: 5, right: 9, value: -10}, {left: 2, right: 3, value: -4}, {left: 5, right: 7, value: 0}]) // [{left: 2, rights: [{right: 3, value: -4}]}, {left: 5, rights: [{right: 9, value: -10}]}]
 */
export function groupPairs(pairs) {
  const byLeft = new Map();
  for (const {left, right, value} of pairs) {
    const rounded = Math.max(INT16_MIN, Math.min(INT16_MAX, Math.round(value)));
    if (!rounded) continue;
    if (!byLeft.has(left)) byLeft.set(left, []);
    byLeft.get(left).push({right, value: rounded});
  }
  return [...byLeft.keys()].sort((a, b) => a - b).map(left => ({left, rights: byLeft.get(left).sort((a, b) => a.right - b.right)}));
}

/**
 * Pure function. Splits grouped pairs into runs (one per pair adjustment subtable) so that every pair set starts at an offset that fits in 16 bits.
 * @param {{left: number, rights: object[]}[]} groups
 * @returns {{left: number, rights: object[]}[][]}
 * @example splitGroups([{left: 1, rights: [{right: 2, value: -5}]}]).length // 1
 * @example splitGroups(Array.from({length: 8000}, (_, i) => ({left: i, rights: [{right: 1, value: -5}]}))).length // 2
 */
export function splitGroups(groups) {
  const runs = [];
  let run = [], setBytes = 0;
  /** Pure function. Byte offset where the newest pair set of a subtable would start, with `count` first glyphs and `bytesBefore` bytes of earlier sets. */
  const newestSetStart = (count, bytesBefore) => PAIR_POS_HEADER_BYTES + 2 * count + COVERAGE_HEADER_BYTES + 2 * count + bytesBefore;
  for (const group of groups) {
    if (run.length && newestSetStart(run.length + 1, setBytes) > U16_MAX) { runs.push(run); run = []; setBytes = 0; }
    run.push(group);
    setBytes += PAIR_SET_HEADER_BYTES + PAIR_RECORD_BYTES * group.rights.length;
  }
  if (run.length) runs.push(run);
  return runs;
}

/**
 * Pure function. One pair adjustment subtable (format 1) for a run of groups.
 * @returns {Uint8Array}
 */
function pairPosSubtable(run) {
  const count = run.length;
  const coverageOffset = PAIR_POS_HEADER_BYTES + 2 * count;
  let setOffset = coverageOffset + COVERAGE_HEADER_BYTES + 2 * count;
  const total = setOffset + run.reduce((sum, group) => sum + PAIR_SET_HEADER_BYTES + PAIR_RECORD_BYTES * group.rights.length, 0);
  const data = new Uint8Array(total), view = new DataView(data.buffer);
  view.setUint16(0, 1); view.setUint16(2, coverageOffset); view.setUint16(4, VALUE_FORMAT_X_ADVANCE); view.setUint16(6, 0); view.setUint16(8, count);
  view.setUint16(coverageOffset, 1); view.setUint16(coverageOffset + 2, count);
  run.forEach((group, i) => {
    view.setUint16(PAIR_POS_HEADER_BYTES + 2 * i, setOffset);
    view.setUint16(coverageOffset + COVERAGE_HEADER_BYTES + 2 * i, group.left);
    view.setUint16(setOffset, group.rights.length);
    group.rights.forEach((pair, k) => { view.setUint16(setOffset + PAIR_SET_HEADER_BYTES + k * PAIR_RECORD_BYTES, pair.right); view.setInt16(setOffset + PAIR_SET_HEADER_BYTES + k * PAIR_RECORD_BYTES + 2, pair.value); });
    setOffset += PAIR_SET_HEADER_BYTES + PAIR_RECORD_BYTES * group.rights.length;
  });
  return data;
}

/**
 * Pure function. A GPOS table with `kern` pair adjustments for glyph-index pairs, or null when no pair is non-zero.
 *
 * @param {{left: number, right: number, value: number}[]} pairs - Glyph indices and the x advance change in font units (negative = closer)
 * @returns {Uint8Array|null}
 * @example buildGposKern([{left: 1, right: 2, value: -50}]).length // 94
 * @example buildGposKern([{left: 1, right: 2, value: 0}]) // null
 */
export function buildGposKern(pairs) {
  const runs = splitGroups(groupPairs(pairs));
  if (!runs.length) return null;
  const subtables = runs.map(pairPosSubtable);
  const lookupOffset = HEADER_BYTES + SCRIPT_LIST_BYTES + FEATURE_LIST_BYTES + 4;  // + lookup list header (count u16, one offset u16)
  const lookupHeader = 6 + 2 * subtables.length;                                    // type, flag, subtable count, then the offsets
  const extensionsEnd = lookupHeader + EXTENSION_RECORD_BYTES * subtables.length;
  const total = lookupOffset + extensionsEnd + subtables.reduce((sum, s) => sum + s.length, 0);
  const data = new Uint8Array(total), view = new DataView(data.buffer);
  view.setUint32(0, GPOS_VERSION_1_0);
  view.setUint16(4, HEADER_BYTES); view.setUint16(6, HEADER_BYTES + SCRIPT_LIST_BYTES); view.setUint16(8, HEADER_BYTES + SCRIPT_LIST_BYTES + FEATURE_LIST_BYTES);
  // script list: DFLT and latn share one Script whose default language system uses feature 0
  let at = HEADER_BYTES;
  view.setUint16(at, 2);
  putTag(view, at + 2, TAG_DFLT); view.setUint16(at + 6, SCRIPT_RECORD_OFFSET);
  putTag(view, at + 8, TAG_LATN); view.setUint16(at + 12, SCRIPT_RECORD_OFFSET);
  const script = at + SCRIPT_RECORD_OFFSET;
  view.setUint16(script, 4); view.setUint16(script + 2, 0);                       // default LangSys 4 bytes on, no other language systems
  view.setUint16(script + 4, 0); view.setUint16(script + 6, NO_REQUIRED_FEATURE); view.setUint16(script + 8, 1); view.setUint16(script + 10, 0);
  // feature list: one `kern` feature using lookup 0
  at = HEADER_BYTES + SCRIPT_LIST_BYTES;
  view.setUint16(at, 1); putTag(view, at + 2, TAG_KERN); view.setUint16(at + 6, 8);
  view.setUint16(at + 8, 0); view.setUint16(at + 10, 1); view.setUint16(at + 12, 0);
  // lookup list: one extension lookup
  at = HEADER_BYTES + SCRIPT_LIST_BYTES + FEATURE_LIST_BYTES;
  view.setUint16(at, 1); view.setUint16(at + 2, 4);
  const lookup = at + 4;
  view.setUint16(lookup, LOOKUP_TYPE_EXTENSION); view.setUint16(lookup + 2, 0); view.setUint16(lookup + 4, subtables.length);
  let subtableStart = lookup + extensionsEnd;
  subtables.forEach((subtable, i) => {
    const record = lookupHeader + EXTENSION_RECORD_BYTES * i;
    view.setUint16(lookup + 6 + 2 * i, record);
    view.setUint16(lookup + record, 1); view.setUint16(lookup + record + 2, LOOKUP_TYPE_PAIR); view.setUint32(lookup + record + 4, subtableStart - (lookup + record));
    data.set(subtable, subtableStart);
    subtableStart += subtable.length;
  });
  return data;
}
