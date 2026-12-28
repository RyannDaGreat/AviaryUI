/**
 * The Wickfolk script (agents/plans/undermere2.md "The script"): numbers in eights and four word glyphs, plus the tile painters that cut
 * them into plaques and onto the Heart's dials. Original: a numeral is drawn inside an octagon frame; a dot is 0, one to three upright
 * strokes are 1 to 3, a cross stroke is 4, the cross stroke with one to three uprights is 5 to 7. A bigger number stacks its digits, the
 * eights on top. The player learns it from the world (the numbered murals, the Harbor's tally board, the memorial's cairns in rows of eight).
 */
import {lighten, darken} from "../../textures/color.js";

/** The base: they counted in eights. */
export const BASE = 8;
/** The word glyphs, by key: an open dome (the sky), the dome stopped up (the sky closed: their creed), a wick's flame, and a chevron (up). */
export const WORDS = ["sky", "shut", "flame", "up"];

/**
 * Pure function. The digits of a whole number in eights, most significant first.
 *
 * @param {number} n - a whole number >= 0
 * @returns {number[]}
 * @example toEights(29) // [3, 5]
 * @example toEights(8) // [1, 0]
 * @example toEights(0) // [0]
 */
export function toEights(n) {
  if (!Number.isInteger(n) || n < 0) throw new Error(`toEights: ${n} is not a whole number`);
  const out = [];
  do { out.unshift(n % BASE); n = Math.floor(n / BASE); } while (n > 0);
  return out;
}

/**
 * Pure function. The number written by digits in eights (most significant first).
 *
 * @example fromEights([3, 5]) // 29
 * @example fromEights([1, 0]) // 8
 */
export const fromEights = digits => digits.reduce((n, d) => n * BASE + d, 0);

/** Tile layout (pixels of 16): the octagon frame's inset and corner cut, the strokes' rows and columns, the cross stroke's row. */
const FRAME_IN = 1, FRAME_CUT = 4, STROKE_TOP = 4, STROKE_BOTTOM = 11, STROKE_X = [5, 7, 9], CROSS_Y = 8, CROSS_X = [4, 11];
/** Colours: a plaque is slate with brass cut into it; a dial is brass with dark cuts; the shadow of a cut sits one pixel down and right. */
const SLATE = [56, 60, 70], BRASS = [206, 162, 82], INK_DARK = [44, 34, 26];

/**
 * Command. Paints a cut line of pixels with its shadow one pixel down and to the right (engraved look).
 *
 * @param {object} t - textures/core.js Pixmap @param {number[][]} pts - [x, y] pixels @param {number[]} ink @param {number[]} shadow
 */
function cut(t, pts, ink, shadow) {
  for (const [x, y] of pts) t.set(x + 1, y + 1, shadow);
  for (const [x, y] of pts) t.set(x, y, ink);
}

/** Pure function. The pixels of a horizontal run. @example hRun(1, 3, 5) // [[1, 5], [2, 5], [3, 5]] */
const hRun = (x0, x1, y) => Array.from({length: x1 - x0 + 1}, (_, i) => [x0 + i, y]);
/** Pure function. The pixels of a vertical run. @example vRun(2, 0, 1) // [[2, 0], [2, 1]] */
const vRun = (x, y0, y1) => Array.from({length: y1 - y0 + 1}, (_, i) => [x, y0 + i]);

/**
 * Pure function. The pixels of the octagon frame of a numeral (inset FRAME_IN, corners cut FRAME_CUT).
 *
 * @returns {number[][]}
 * @example octagonFrame().length > 40 // true
 */
export function octagonFrame() {
  const a = FRAME_IN, b = 15 - FRAME_IN, c = FRAME_CUT, pts = [...hRun(a + c, b - c, a), ...hRun(a + c, b - c, b), ...vRun(a, a + c, b - c), ...vRun(b, a + c, b - c)];
  for (let i = 1; i < c; i++) pts.push([a + c - i, a + i], [b - c + i, a + i], [a + c - i, b - i], [b - c + i, b - i]);
  return pts;
}

/**
 * Pure function. The strokes of a numeral inside its frame.
 *
 * @param {number} digit - 0..7
 * @returns {number[][]} pixels
 * @example numeralStrokes(0).length // 4 (the dot)
 * @example numeralStrokes(4).length // 8 (the cross stroke)
 * @example numeralStrokes(7).length // 8 + 3 * 8
 */
export function numeralStrokes(digit) {
  if (!(digit >= 0 && digit < BASE)) throw new Error(`numeralStrokes: ${digit} is not a digit in eights`);
  if (digit === 0) return [[7, 7], [8, 7], [7, 8], [8, 8]];
  const uprights = digit % 4, pts = digit >= 4 ? hRun(CROSS_X[0], CROSS_X[1], CROSS_Y) : [];
  const xs = uprights === 1 ? [STROKE_X[1]] : uprights === 2 ? [STROKE_X[0] + 1, STROKE_X[2] - 1] : uprights === 3 ? STROKE_X : [];
  for (const x of xs) pts.push(...vRun(x, STROKE_TOP, STROKE_BOTTOM));
  return pts;
}

/**
 * Pure function. The pixels of a word glyph (no frame: words are told from numerals by that).
 *
 * @param {string} word - one of WORDS
 * @returns {{ink: number[][], fill: number[][]}} cut lines, and filled pixels (the closed sky is a filled dome)
 * @example wordStrokes("up").ink.length > 10 // true
 * @example wordStrokes("shut").fill.length > 20 // true
 */
export function wordStrokes(word) {
  const dome = [...hRun(5, 10, 3), [4, 4], [11, 4], [3, 5], [12, 5], ...vRun(2, 6, 10), ...vRun(13, 6, 10)], ground = hRun(1, 14, 12);
  switch (word) {
    case "sky": return {ink: [...dome, ...ground], fill: []};
    case "shut": {
      const fill = [];
      for (let y = 4; y <= 11; y++) for (let x = 3; x <= 12; x++) if (y > 4 || (x > 3 && x < 12)) if (!(y === 5 && (x === 3 || x === 12))) fill.push([x, y]);
      return {ink: [...dome, ...ground], fill};
    }
    case "flame": return {ink: [...vRun(7, 9, 13), ...vRun(8, 9, 13), [7, 3], [6, 4], [8, 4], [5, 5], [9, 5], [5, 6], [10, 6], [5, 7], [10, 7], [6, 8], [9, 8], ...hRun(4, 11, 14)], fill: [[7, 5], [8, 6], [7, 6], [8, 7], [7, 7]]};
    case "up": return {ink: [[7, 2], [8, 2], [6, 3], [9, 3], [5, 4], [10, 4], [4, 5], [11, 5], [3, 6], [12, 6], ...vRun(7, 4, 13), ...vRun(8, 4, 13), ...hRun(4, 11, 14)], fill: []};
    default: throw new Error(`wordStrokes: no word "${word}"`);
  }
}

/**
 * Command. Fills a tile with a calm ground: the base colour with a few lighter and darker pixels from the rng.
 *
 * @param {object} t - Pixmap @param {number[]} c @param {() => number} r
 */
function plainGround(t, c, r) {
  const dark = darken(c, 0.12), light = lighten(c, 0.1);
  t.each(() => { const v = r(); return v < 0.12 ? dark : v > 0.9 ? light : c; });
}

/**
 * Pure function. The painters of the script's tiles, for textures/recipes.js: um_num_0..7 (slate plaques), um_dial_0..7 (brass dials),
 * um_word_<word> (slate plaques).
 *
 * @returns {Record<string, Function>} tile name -> painter (tile, colour, rng)
 * @example Object.keys(scriptTileRecipes()).length // 20
 */
export function scriptTileRecipes() {
  const out = {};
  for (let d = 0; d < BASE; d++) {
    out[`um_num_${d}`] = (t, c, r) => { plainGround(t, SLATE, r); cut(t, octagonFrame(), BRASS, darken(SLATE, 0.45)); cut(t, numeralStrokes(d), lighten(BRASS, 0.15), darken(SLATE, 0.45)); };
    out[`um_dial_${d}`] = (t, c, r) => { plainGround(t, BRASS, r); cut(t, octagonFrame(), INK_DARK, darken(BRASS, 0.3)); cut(t, numeralStrokes(d), INK_DARK, darken(BRASS, 0.3)); };
  }
  for (const w of WORDS) out[`um_word_${w}`] = (t, c, r) => {
    plainGround(t, SLATE, r);
    const {ink, fill} = wordStrokes(w);
    for (const [x, y] of fill) t.set(x, y, darken(BRASS, 0.15));
    cut(t, ink, BRASS, darken(SLATE, 0.45));
  };
  return out;
}
