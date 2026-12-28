/*
  Crevasse pixel art: 16x16 tiles and the 17x17 penguin faces, as character rows (see pixels.js). Tile characters:

    G hidden snow face   F open face   L light bevel   D shadow bevel   S grid line
    1-8 the numbers (classic colours)  K black   R red   W white   C ice cyan   B ice blue   H red "hit" ground

  tilePalette fills in the face colours from the skin's tokens; Pebble gets a one-bit palette.
*/
import {blankRows, linePixels, patchRows} from "./pixels.js";

export const TILE = 16;
const BEVEL = 2;  // raised-tile bevel width, as the period tiles were drawn

const DIGITS = {
  1: ["...##...", "..###...", ".####...", "...##...", "...##...", "...##...", "...##...", ".######.", ".######."],
  2: [".######.", "##....##", "......##", ".....##.", "...###..", ".###....", "##......", "########", "########"],
  3: [".######.", "##....##", "......##", "...####.", "......##", "......##", "......##", "##....##", ".######."],
  4: ["....###.", "...####.", "..##.##.", ".##..##.", "##...##.", "########", "########", ".....##.", ".....##."],
  5: ["########", "##......", "##......", "#######.", "......##", "......##", "......##", "##....##", ".######."],
  6: ["..#####.", ".##.....", "##......", "#######.", "##....##", "##....##", "##....##", "##....##", ".######."],
  7: ["########", "########", "......##", ".....##.", "....##..", "...##...", "...##...", "..##....", "..##...."],
  8: [".######.", "##....##", "##....##", ".######.", "##....##", "##....##", "##....##", "##....##", ".######."],
};
const QUESTION_MARK = [".######.", "##....##", "......##", ".....##.", "...###..", "...##...", "........", "...##...", "...##..."];
const GLYPH_AT = {x: 4, y: 4};  // where an 8x9 glyph sits in a tile (centred in the area inside the grid line)

const FLAG = [
  "................",
  "................",
  "................",
  "......RRK.......",
  "....RRRRK.......",
  "..RRRRRRK.......",
  "....RRRRK.......",
  "......RRK.......",
  "........K.......",
  "........K.......",
  "......KKKKK.....",
  "....KKKKKKKKK...",
  "................",
  "................",
  "................",
  "................",
];

// The crevasse: a zigzag gash in the ice, as the x-spans of its hole per row of a 13x13 glyph (drawn at 2,2).
const CRACK_SPANS = [null, [9, 11], [8, 11], [7, 10], [6, 9], [5, 9], [5, 10], [6, 9], [5, 8], [4, 7], [3, 6], [2, 4], null];
const CRACK_AT = 2;
const CRACK_LINES = [[12, 0], [1, 12], [0, 12], [11, 6], [12, 7]];  // hairline cracks running off the gash

export const NUMBER_COLORS = {1: "#0000ff", 2: "#008000", 3: "#ff0000", 4: "#000080", 5: "#800000", 6: "#008080", 7: "#000000", 8: "#808080"};
const ICE = {K: "#000000", R: "#ff0000", W: "#ffffff", C: "#7fd4ff", B: "#1c5aa0", H: "#ff0000"};

/**
 * Pure function. The tile palette: face colours from the skin, the rest classic. mono (Pebble): white tiles, raised
 * ones with a black edge, dotted grid lines, and black numbers and flags.
 *
 * Examples:
 *   tilePalette({face: "#c0c0c0", light: "#ffffff", shadow: "#808080"}, false).G // "#c0c0c0"
 *   tilePalette({face: "#c0c0c0", light: "#ffffff", shadow: "#808080"}, true)[3] // "#000000"
 */
export function tilePalette({face, light, shadow}, mono) {
  if (mono) {
    const black = Object.fromEntries(Object.keys(NUMBER_COLORS).map(n => [n, "#000000"]));
    return {...ICE, ...black, G: "#c0c0c0", F: "#ffffff", L: "#ffffff", S: "#808080", D: "#000000", R: "#000000", H: "#808080", C: "#ffffff", B: "#000000"};
  }
  return {...ICE, ...NUMBER_COLORS, G: face, F: face, L: light, S: shadow, D: shadow};
}

/**
 * Pure function. A raised snow tile: light bevel on the top and left, shadow on the bottom and right, split along
 * the anti-diagonal at the corners. mono (Pebble): a dotted grey square with a white top-left edge and a black
 * bottom-right edge, like the period's one-bit buttons.
 *
 * Examples:
 *   hiddenRows()[0] // "LLLLLLLLLLLLLLLD"
 *   hiddenRows()[8] // "LLGGGGGGGGGGGGDD"
 *   hiddenRows()[15] // "DDDDDDDDDDDDDDDD"
 *   hiddenRows(true)[8] // "LGGGGGGGGGGGGGGD"
 */
export function hiddenRows(mono = false) {
  const last = TILE - 1;
  if (mono) return Array.from({length: TILE}, (_, y) => Array.from({length: TILE}, (_, x) =>
    (x === last || y === last ? "D" : x === 0 || y === 0 ? "L" : "G")).join(""));
  return Array.from({length: TILE}, (_, y) => Array.from({length: TILE}, (_, x) => {
    const edge = x < BEVEL || y < BEVEL || x >= TILE - BEVEL || y >= TILE - BEVEL;
    if (!edge) return "G";
    return (x < BEVEL || y < BEVEL) && x + y < TILE - 1 ? "L" : "D";
  }).join(""));
}

/**
 * Pure function. An open tile: flat face with a one-pixel grid line on its top and left.
 *
 * Examples:
 *   openRows()[0] // "SSSSSSSSSSSSSSSS"
 *   openRows()[5] // "SFFFFFFFFFFFFFFF"
 */
export function openRows() {
  return Array.from({length: TILE}, (_, y) => (y === 0 ? "S".repeat(TILE) : "S" + "F".repeat(TILE - 1)));
}

/**
 * Pure function. Draws glyph rows onto tile rows at (x, y): "." is transparent, "#" becomes `ink`, other
 * characters are copied.
 *
 * Examples:
 *   stamp(["....", "...."], ["#.", "K#"], 1, 0, "3") // [".3..", ".K3."]
 */
export function stamp(rows, glyph, x, y, ink) {
  const patches = [];
  glyph.forEach((line, dy) => [...line].forEach((ch, dx) => { if (ch !== ".") patches.push([x + dx, y + dy, ch === "#" ? ink : ch]); }));
  return patchRows(rows, patches);
}

/**
 * Pure function. The 13x13 crevasse glyph, lit from the top left: a gash in the ice (CRACK_SPANS) going from black
 * depth (K) through blue ice (B) to the lit far wall (C) on its lower-right edges, a white snow lip on the near
 * (upper-left) side, and hairline cracks running off it.
 *
 * Examples:
 *   crackGlyph().length // 13
 *   crackGlyph()[6] // "....WCKKKBCK."
 *   crackGlyph()[9] // "...WKBBC....."
 */
export function crackGlyph() {
  const size = 13, hole = (x, y) => {
    const span = CRACK_SPANS[y];
    return !!span && x >= span[0] && x <= span[1];
  };
  return Array.from({length: size}, (_, y) => Array.from({length: size}, (_, x) => {
    if (hole(x, y)) {
      if (!hole(x + 1, y) || !hole(x, y + 1)) return "C";
      return !hole(x + 2, y) || !hole(x, y + 2) ? "B" : "K";
    }
    if (CRACK_LINES.some(([cx, cy]) => cx === x && cy === y)) return "K";
    if (hole(x + 1, y) || hole(x, y + 1)) return "W";
    return ".";
  }).join(""));
}

/**
 * Pure function. Tile rows for a cell look (see crevasse.js cellLook).
 *
 * Examples:
 *   tileRows("open3")[7] // "SFFFFFF3333FFFFF"
 *   tileRows("flag")[11] // "LLGGKKKKKKKKKGDD"
 *   tileRows("pressed")[0] // "SSSSSSSSSSSSSSSS"
 */
export function tileRows(look, mono = false) {
  if (look === "hidden") return hiddenRows(mono);
  if (look === "pressed" || look === "open0") return openRows();
  if (look === "flag") return stamp(hiddenRows(mono), FLAG, 0, 0, "K");
  if (look === "question") return stamp(hiddenRows(mono), QUESTION_MARK, GLYPH_AT.x, GLYPH_AT.y, "K");
  if (look === "question-pressed") return stamp(openRows(), QUESTION_MARK, GLYPH_AT.x, GLYPH_AT.y, "K");
  if (look.startsWith("open")) { const n = look.slice(4); return stamp(openRows(), DIGITS[n], GLYPH_AT.x, GLYPH_AT.y, n); }
  if (look === "crevasse") return stamp(openRows(), crackGlyph(), CRACK_AT, CRACK_AT, "K");
  if (look === "hit") return stamp(hitGround(), crackGlyph(), CRACK_AT, CRACK_AT, "K");
  if (look === "wrong") return stamp(stamp(openRows(), crackGlyph(), CRACK_AT, CRACK_AT, "K"), wrongCross(), 0, 0, "R");
  throw new Error(`No tile for ${look}`);
}

/**
 * Pure function. The ground of the crevasse that was stepped on: red, shattered by white cracks running from the
 * middle to the edges.
 *
 * Examples:
 *   hitGround()[8][8] // "W"
 *   hitGround()[0] // "SSSSSSSSSSSSSSSS"
 */
export function hitGround() {
  const mid = TILE / 2, ends = [[1, 1], [14, 2], [1, 13], [15, 15], [9, 1], [1, 7], [15, 9], [6, 15]];
  const cracks = ends.flatMap(([x, y]) => linePixels(mid, mid, x, y)).map(([x, y]) => [x, y, "W"]);
  return patchRows(openRows().map(row => row.replace(/F/g, "H")), cracks.filter(([x, y]) => x > 0 && y > 0));
}

/**
 * Pure function. A two-pixel-wide red X over a tile (a flag that was planted on safe snow).
 *
 * Examples:
 *   wrongCross()[3][3] // "#"
 *   wrongCross()[3][12] // "#"
 */
export function wrongCross() {
  const lo = 3, hi = TILE - 4, pixels = [
    ...linePixels(lo, lo, hi, hi), ...linePixels(lo + 1, lo, hi, hi - 1),
    ...linePixels(hi, lo, lo, hi), ...linePixels(hi - 1, lo, lo, hi - 1),
  ];
  return patchRows(blankRows(TILE, TILE), pixels.map(([x, y]) => [x, y, "#"]));
}

// ---- the penguin face button (17x17) ----------------------------------------------------------------------------

const FACE_BASE = [
  "......kkkkk......",
  "....kkkkkkkkk....",
  "...kkkkkkkkkkk...",
  "..kkkwwwkwwwkkk..",
  ".kkkwwwwwwwwwkkk.",
  ".kkwwkwwwwwkwwkk.",
  "kkkwwkwwwwwkwwkkk",
  "kkkwwwwwwwwwwwkkk",
  "kkkwwwwooowwwwkkk",
  "kkkwwwwwowwwwwkkk",
  ".kkkwwwwwwwwwkkk.",
  ".kkkkwwwwwwwkkkk.",
  "..kkkkwwwwwkkkk..",
  "...kkkkkkkkkkk...",
  "....kkkkkkkkk....",
  "......kkkkk......",
  ".................",
];
export const FACE_PALETTE = {k: "#000000", w: "#ffffff", o: "#ff9c00", y: "#ffff00", c: "#00c0ff", p: "#ff6a8a"};
export const FACE_PALETTE_MONO = {k: "#000000", w: "#ffffff", o: "#000000", y: "#000000", c: "#ffffff", p: "#000000"};  // Pebble: beak, tongue and stars in black

const FACE_PATCHES = {
  normal: [],
  surprised: [[4, 4, "kkk"], [4, 5, "kwk"], [4, 6, "kkk"], [10, 4, "kkk"], [10, 5, "kwk"], [10, 6, "kkk"],
    [7, 8, "ooo"], [7, 9, "oko"], [7, 10, "ooo"]],
  dizzy: [[4, 4, "kwk"], [4, 5, "wkw"], [4, 6, "kwk"], [10, 4, "kwk"], [10, 5, "wkw"], [10, 6, "kwk"],
    [7, 8, "ooo"], [8, 9, "p"], [8, 10, "p"], [1, 0, "y"], [15, 1, "y"], [0, 3, "y"], [16, 4, "y"]],
  cool: [[3, 4, "kkkkkkkkkkk"], [3, 5, "kkkkwwwkkkk"], [4, 6, "kkwwwwwkk"], [5, 5, "c"], [12, 5, "c"],
    [6, 9, "kwowk"], [6, 10, "wkkkw"]],
};

/**
 * Pure function. Rows of the penguin face: "normal", "surprised" (a tile is held down), "dizzy" (lost),
 * "cool" (won, sunglasses on).
 *
 * Examples:
 *   faceRows("normal")[5] // ".kkwwkwwwwwkwwkk."
 *   faceRows("cool")[4] // ".kkkkkkkkkkkkkkk."
 */
export function faceRows(mood) {
  const patches = FACE_PATCHES[mood];
  if (!patches) throw new Error(`No penguin face for ${mood}`);
  return patchRows(FACE_BASE, patches);
}

