/**
 * Text layout and glyph lookup for the editor, as pure functions over a font document: where each glyph of a line of text
 * goes (advances, kerning and the substitutions of switched-on features), and which glyphs match a search.
 */
import {glyphMaps, kerningOf, nameForCode} from "./fontdoc.js";

const NOTDEF_INDEX = 0;
const HEX_QUERY = /^u\+([0-9a-f]{1,6})$/i;
const GLYPH_NAME_WITH_SUFFIX = /^[A-Za-z_][\w-]*\.[\w.-]+$/;

/**
 * Pure function. Positions the glyphs of a line of text: each character maps to its glyph (a missing one to .notdef), the
 * single substitutions of the switched-on features replace glyphs, and the pair kerning of the (substituted) neighbours is added.
 *
 * @param {object} doc - Font document
 * @param {string} text
 * @param {Set<string>} [features] - Feature tags switched on, e.g. new Set(["ss01"])
 * @param {(index: number) => number} [advanceOf] - Advance of a glyph index (default: the document's), so a glyph being dragged can show live
 * @returns {{items: {index: number, x: number, kern: number}[], width: number}} `x` is the pen position of each glyph in font units; `kern` the adjustment before it
 *
 * @example const doc = {glyphs: [{name: ".notdef", unicodes: [], advance: 500}, {name: "A", unicodes: [65], advance: 600}, {name: "V", unicodes: [86], advance: 600}], kerning: {"A|V": -100}, subs: []};
 * layoutText(doc, "AV").items.map(item => item.x).join() // "0,500"
 * @example layoutText(doc, "AV").width // 1100
 * @example layoutText({...doc, subs: [{feature: "ss01", from: "A", to: "V"}]}, "A", new Set(["ss01"])).items[0].index // 2
 */
export function layoutText(doc, text, features = new Set(), advanceOf = index => doc.glyphs[index].advance) {
  const {byName, byChar} = glyphMaps(doc);
  const swaps = new Map();
  for (const {feature, from, to} of doc.subs) if (features.has(feature) && byName.has(from) && byName.has(to) && !swaps.has(byName.get(from))) swaps.set(byName.get(from), byName.get(to));
  const items = [];
  let x = 0, previous = null;
  for (const char of Array.from(text)) {
    let index = byChar.get(char.codePointAt(0)) ?? NOTDEF_INDEX;
    index = swaps.get(index) ?? index;
    const kern = previous === null ? 0 : kerningOf(doc, doc.glyphs[previous].name, doc.glyphs[index].name);
    x += kern;
    items.push({index, x, kern});
    x += advanceOf(index);
    previous = index;
  }
  return {items, width: x};
}

/** Pure function. The distinct neighbouring glyph pairs of a line of text, as glyph names: `[left, right]` in order of first appearance. @example adjacentPairs({glyphs: [{name: ".notdef", unicodes: []}, {name: "A", unicodes: [65]}], subs: []}, "AAA") // [["A", "A"]] */
export function adjacentPairs(doc, text, features = new Set()) {
  const {items} = layoutText(doc, text, features, () => 0), seen = new Set(), pairs = [];
  items.forEach((item, i) => {
    if (!i) return;
    const left = doc.glyphs[items[i - 1].index].name, right = doc.glyphs[item.index].name, key = `${left}|${right}`;
    if (!seen.has(key)) { seen.add(key); pairs.push([left, right]); }
  });
  return pairs;
}

/**
 * Pure function. Does a glyph match a search? The query is a character ("a"), a code ("U+0061"), or part of a glyph name.
 * @example glyphMatches({name: "a.alt", unicodes: []}, "alt") // true
 * @example glyphMatches({name: "A", unicodes: [65]}, "a") // true
 * @example glyphMatches({name: "A", unicodes: [65]}, "U+41") // true
 * @example glyphMatches({name: "B", unicodes: [66]}, "A") // false
 */
export function glyphMatches(glyph, query) {
  const text = query.trim();
  if (!text) return true;
  const hex = HEX_QUERY.exec(text);
  if (hex && glyph.unicodes.includes(parseInt(hex[1], 16))) return true;
  if (Array.from(text).length === 1 && glyph.unicodes.includes(text.codePointAt(0))) return true;
  return glyph.name.toLowerCase().includes(text.toLowerCase());
}

/**
 * Pure function. What the user typed to add glyphs: characters ("abc"), a code ("U+00E9"), or a glyph name with a suffix ("a.alt").
 * @returns {{name: string, unicode: number|null}[]}
 * @example parseGlyphRequest("ab") // [{name: "a", unicode: 97}, {name: "b", unicode: 98}]
 * @example parseGlyphRequest("a.alt") // [{name: "a.alt", unicode: null}]
 * @example parseGlyphRequest("U+00E9") // [{name: "uni00E9", unicode: 233}]
 */
export function parseGlyphRequest(text) {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const hex = HEX_QUERY.exec(trimmed);
  if (hex) { const code = parseInt(hex[1], 16); return [{name: nameForCode(code), unicode: code}]; }
  if (GLYPH_NAME_WITH_SUFFIX.test(trimmed)) return [{name: trimmed, unicode: null}];
  return Array.from(trimmed).filter(char => !/\s/.test(char)).map(char => ({name: nameForCode(char.codePointAt(0)), unicode: char.codePointAt(0)}));
}

/** Pure function. Printable text for a glyph: its character, else "·". @example glyphLabel({unicodes: [65]}) // "A" */
export const glyphLabel = glyph => glyph.unicodes.length ? String.fromCodePoint(glyph.unicodes[0]) : "·";

/** Pure function. "U+0041" for a code. @example codeLabel(65) // "U+0041" */
export const codeLabel = code => `U+${code.toString(16).toUpperCase().padStart(4, "0")}`;
