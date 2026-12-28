/**
 * Reading font files into documents: TTF, OTF, WOFF (opentype.js), WOFF2 (decompressed first with woff2-encoder).
 */
import {parse} from "./ot.js";
import {docFromFont} from "./fontdoc.js";

const SIGNATURES = {woff2: "wOF2", woff: "wOFF", otf: "OTTO", true: "true", collection: "ttcf"};
const TRUETYPE_VERSION = 0x00010000;
const SIGNATURE_BYTES = 4;  // every font format starts with a four byte signature or version

/** Pure function. The kind of font data from its first four bytes: "woff2", "woff", "collection", "sfnt" or null. @example sniffFont(new Uint8Array([0x77, 0x4F, 0x46, 0x32])) // "woff2" @example sniffFont(new Uint8Array([1, 2])) // null */
export function sniffFont(bytes) {
  if (bytes.length < SIGNATURE_BYTES) return null;
  const tag = String.fromCharCode(...bytes.slice(0, 4));
  if (tag === SIGNATURES.woff2) return "woff2";
  if (tag === SIGNATURES.woff) return "woff";
  if (tag === SIGNATURES.collection) return "collection";
  const version = new DataView(bytes.buffer, bytes.byteOffset, Math.min(bytes.byteLength, 4)).getUint32(0);
  return tag === SIGNATURES.otf || tag === SIGNATURES.true || version === TRUETYPE_VERSION ? "sfnt" : null;
}

/**
 * Command. Parses font file bytes into an opentype.js Font. Throws an Error in plain words for anything that is not a font this editor reads.
 * @param {ArrayBuffer|Uint8Array} data
 * @param {string} name - File name, for messages
 * @returns {Promise<object>} opentype.js Font
 */
export async function parseFontBytes(data, name) {
  let bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (!bytes.length) throw new Error(`${name} is empty.`);
  const kind = sniffFont(bytes);
  if (kind === null) throw new Error(`${name} is not a font file: it must be TTF, OTF, WOFF or WOFF2 (its first bytes are not a font signature).`);
  if (kind === "collection") throw new Error(`${name} is a font collection (TTC); export one font from it as TTF first.`);
  if (kind === "woff2") {
    try { const {default: decompress} = await import("woff2-encoder/decompress"); bytes = await decompress(bytes); } catch (error) { throw new Error(`${name} could not be unpacked as WOFF2: ${error.message}`); }
  }
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  try { return parse(buffer); } catch (error) { throw new Error(`${name} could not be read as a font: ${error instanceof RangeError ? "the file is cut short or damaged" : error.message}.`); }
}

/** Command. Reads font file bytes into a document. @param {string} origin - e.g. "file:My.ttf" or "library:lobster/400" */
export async function docFromBytes(data, name, origin) {
  return docFromFont(await parseFontBytes(data, name), origin);
}
