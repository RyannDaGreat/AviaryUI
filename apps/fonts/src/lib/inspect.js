/**
 * Reads a bundled font file for the detail view: which characters it has, which OpenType features, its metrics.
 * woff2 -> sfnt with woff2-encoder (WASM, loaded on first use) -> opentype.js.
 */
import * as opentype from "opentype.js";
import {fetchBytes} from "./fontload.js";

const inspected = new Map();  // "id/key" -> Promise<Inspection>
const FIRST_PRINTABLE = 0x20, LAST_ASCII_CONTROL = 0x7f, LAST_C1_CONTROL = 0x9f;

/** Pure function. Is this code point something a glyph grid should show (not a control character)?
 * @example isPrintable(65) // true
 * @example isPrintable(0x85) // false */
export const isPrintable = code => code >= FIRST_PRINTABLE && !(code >= LAST_ASCII_CONTROL && code <= LAST_C1_CONTROL);

/** Pure function. Writes a code point as U+XXXX. @example codeLabel(65) // "U+0041" @example codeLabel(0x1F600) // "U+1F600" */
export const codeLabel = code => `U+${code.toString(16).toUpperCase().padStart(4, "0")}`;

/** Pure function. Unique feature tags of a GSUB/GPOS table, in file order. */
const tagsOf = table => [...new Set((table?.features ?? []).map(feature => feature.tag))];

/**
 * Query. Parses the font behind one bundled file.
 * @param {object} entry - Catalogue entry
 * @param {string} key - Style key
 * @returns {Promise<{codes: number[], features: string[], glyphCount: number, unitsPerEm: number, ascender: number, descender: number, font: object}>}
 */
export function inspectFont(entry, key) {
  const id = `${entry.id}/${key}`;
  if (!inspected.has(id)) {
    inspected.set(id, fetchBytes(entry, key).then(async data => {
      const {default: decompress} = await import("woff2-encoder/decompress");  // WASM, loaded on first use
      const sfnt = await decompress(data);
      const font = opentype.parse(sfnt.buffer.slice(sfnt.byteOffset, sfnt.byteOffset + sfnt.byteLength));
      const codes = new Set();
      for (let at = 0; at < font.glyphs.length; at++) for (const code of font.glyphs.get(at).unicodes ?? []) if (isPrintable(code)) codes.add(code);
      const features = [...new Set([...tagsOf(font.tables.gsub), ...tagsOf(font.tables.gpos)])];
      return {codes: [...codes].sort((a, b) => a - b), features, glyphCount: font.glyphs.length, unitsPerEm: font.unitsPerEm, ascender: font.ascender, descender: font.descender, font, sfnt};
    }));
    inspected.get(id).catch(() => inspected.delete(id));
  }
  return inspected.get(id);
}

/** Query. The font file as TTF/OTF bytes (the woff2 decompressed), for the "Download TTF" button. */
export async function sfntBytes(entry, key) { return (await inspectFont(entry, key)).sfnt; }

export const FEATURE_INFO = {
  kern: ["Kerning", "AV To Ty"], liga: ["Standard ligatures", "fi fl ffi office"], clig: ["Contextual ligatures", "fi fl ffi office"], dlig: ["Discretionary ligatures", "st ct sp Th"],
  calt: ["Contextual alternates", "calt -> == != >="], smcp: ["Small capitals", "Small Capitals"], c2sc: ["Capitals to small capitals", "ABC Capitals"],
  onum: ["Old-style figures", "0123456789"], lnum: ["Lining figures", "0123456789"], pnum: ["Proportional figures", "1111 0000"], tnum: ["Tabular figures", "1111 0000"],
  frac: ["Fractions", "1/2 3/4 5/8"], zero: ["Slashed zero", "0 O 100"], case: ["Case-sensitive forms", "(H-O) [A] {B}"], sups: ["Superscript", "x2 E=mc2 H2O"],
  subs: ["Subscript", "H2O CO2"], ordn: ["Ordinals", "1a 2o No."], swsh: ["Swashes", "Quiet Wind"], salt: ["Stylistic alternates", "agy Rag"],
  ccmp: ["Glyph composition", "Åñé"], locl: ["Localized forms", "Ǆ ŉ"], mark: ["Mark positioning", "é ñ ü"], mkmk: ["Mark to mark", "é ñ ü"], aalt: ["All alternates", "agy"],
  titl: ["Titling", "TITLING"], hist: ["Historical forms", "sS"], init: ["Initial forms", "abc"], medi: ["Medial forms", "abc"], fina: ["Final forms", "abc"],
  dnom: ["Denominators", "1/2 3/4 12"], numr: ["Numerators", "1/2 3/4 12"], pcap: ["Petite capitals", "Petite Capitals"], unic: ["Unicase", "Unicase Text"], falt: ["Final glyph on line alternates", "Alternates"],
  rlig: ["Required ligatures", "fi fl"], rvrn: ["Required variation alternates", "abc"], hlig: ["Historical ligatures", "ct st"], cpsp: ["Capital spacing", "HOH"],
};
/** Pure function. Name and sample text of an OpenType feature tag; ss01-ss20 and cv01-cv99 are named by number.
 * @example featureInfo("ss03") // ["Stylistic set 3", "agy Rag 123"]
 * @example featureInfo("smcp")[0] // "Small capitals" */
export function featureInfo(tag) {
  if (FEATURE_INFO[tag]) return FEATURE_INFO[tag];
  if (/^ss\d\d$/.test(tag)) return [`Stylistic set ${Number(tag.slice(2))}`, "agy Rag 123"];
  if (/^cv\d\d$/.test(tag)) return [`Character variant ${Number(tag.slice(2))}`, "agy Rag 123"];
  return [`Feature ${tag}`, "Sphinx of black quartz"];
}
