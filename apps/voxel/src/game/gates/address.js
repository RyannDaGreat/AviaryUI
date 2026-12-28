/**
 * Gate addresses: three glyphs, drawn from an alphabet of GLYPH_COUNT, that name one destination. A glyph is a 5 by 5 pixel figure made left-right
 * symmetric from a hash (so every glyph is a distinct, balanced little sign without anyone drawing 24 of them by hand). Every belt world has a fixed
 * address; a gate of the home world gets one from where it stands. The dialer shows the glyphs of each destination and the player dials a destination by
 * its row, or keys the three glyphs by hand.
 *
 * Pure functions only (no DOM, no three.js): the dial panel and the node tests import it.
 */
import {hash3} from "../noise.js";

/** Glyphs in the alphabet, glyphs in an address, and the hash salt of addresses and of glyph shapes. */
export const GLYPH_COUNT = 24, ADDRESS_LENGTH = 3, ADDRESS_SALT = 4290, GLYPH_SALT = 4291;
/** A glyph is 5 columns wide and 5 rows tall; its left 3 columns are chosen, the right 2 mirror them. */
const GLYPH_COLS = 5, GLYPH_ROWS = 5, HALF_COLS = 3;
/** A glyph lights at least this many and at most this many pixels (fewer reads as a speck, more as a blob). */
const MIN_LIT = 8, MAX_LIT = 15;

/**
 * Pure function. A glyph as five strings of five characters, "#" lit and "." dark, mirrored left to right. The shape is the first hash whose lit count is
 * balanced, so the same index always draws the same glyph.
 *
 * @param {number} index - 0 to GLYPH_COUNT - 1
 * @returns {string[]}
 * @example glyphBitmap(0).length // 5
 * @example glyphBitmap(3) // the same five strings every time
 * @example glyphBitmap(1).every(row => row === [...row].reverse().join("")) // true: mirrored
 */
export function glyphBitmap(index) {
  for (let tries = 0; ; tries++) {
    const bits = hash3(index, tries, 0, GLYPH_SALT);
    const rows = Array.from({length: GLYPH_ROWS}, (_, y) => {
      const half = Array.from({length: HALF_COLS}, (_, x) => (bits >>> (y * HALF_COLS + x)) & 1 ? "#" : ".").join("");
      return half + [...half.slice(0, GLYPH_COLS - HALF_COLS)].reverse().join("");
    });
    const lit = rows.join("").split("#").length - 1;
    if (lit >= MIN_LIT && lit <= MAX_LIT) return rows;
  }
}

/**
 * Pure function. The address of a name: ADDRESS_LENGTH glyph indices, all different (a dialer reads three distinct signs).
 *
 * @param {string} name - "world:moon", "gate:home:10,64,20", any stable text
 * @param {number} [bump] - a retry counter: a different address for the same name (when two names collide)
 * @returns {number[]}
 * @example addressOf("world:moon").length // 3
 * @example addressOf("world:moon") // the same three numbers every time
 * @example new Set(addressOf("gate:home:10,64,20")).size // 3
 */
export function addressOf(name, bump = 0) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619) >>> 0;
  const out = [];
  for (let k = 0; out.length < ADDRESS_LENGTH; k++) {
    const g = hash3(h, bump, k, ADDRESS_SALT) % GLYPH_COUNT;
    if (!out.includes(g)) out.push(g);
  }
  return out;
}

/**
 * Pure function. Whether two addresses are the same.
 * @example sameAddress([1, 2, 3], [1, 2, 3]) // true
 * @example sameAddress([1, 2, 3], [3, 2, 1]) // false
 */
export const sameAddress = (a, b) => a.length === b.length && a.every((g, i) => g === b[i]);

/**
 * Pure function. Gives each name an address no earlier name has: a collision bumps the later name's address until it is free.
 *
 * @param {string[]} names
 * @returns {Map<string, number[]>}
 * @example [...assignAddresses(["a", "b"]).values()].length // 2
 */
export function assignAddresses(names) {
  const taken = [], out = new Map();
  for (const name of names) {
    let bump = 0, addr = addressOf(name);
    while (taken.some(t => sameAddress(t, addr))) addr = addressOf(name, ++bump);
    taken.push(addr); out.set(name, addr);
  }
  return out;
}
