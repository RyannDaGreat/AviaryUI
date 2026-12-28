/**
 * Pixel art of the outside of the Tardis, as plain data (no canvas, no three.js): a 3x5 pixel font for the sign, and the picture of a door leaf, one character per pixel. The props (props.js) paint these
 * one pixel at a time on a canvas of exactly the same size in pixels (1 pixel = 1/16 of a block, the game's 16 pixels per block), with nearest-neighbour filtering, so nothing is ever smoothed.
 */

/** Width and height of a font glyph in pixels, and the empty pixels between two glyphs and between two lines. */
export const GLYPH = {w: 3, h: 5, gap: 1};
/** The 3x5 font: one string per row, "1" is a lit pixel. Capital letters only (the sign and its words are capitals). */
const FONT = {
  A: ["010", "101", "111", "101", "101"], B: ["110", "101", "110", "101", "110"], C: ["011", "100", "100", "100", "011"], D: ["110", "101", "101", "101", "110"],
  E: ["111", "100", "110", "100", "111"], F: ["111", "100", "110", "100", "100"], G: ["011", "100", "101", "101", "011"], H: ["101", "101", "111", "101", "101"],
  I: ["111", "010", "010", "010", "111"], J: ["001", "001", "001", "101", "010"], K: ["101", "101", "110", "101", "101"], L: ["100", "100", "100", "100", "111"],
  M: ["101", "111", "111", "101", "101"], N: ["110", "101", "101", "101", "101"], O: ["010", "101", "101", "101", "010"], P: ["110", "101", "110", "100", "100"],
  Q: ["010", "101", "101", "110", "011"], R: ["110", "101", "110", "101", "101"], S: ["011", "100", "010", "001", "110"], T: ["111", "010", "010", "010", "010"],
  U: ["101", "101", "101", "101", "111"], V: ["101", "101", "101", "101", "010"], W: ["101", "101", "111", "111", "101"], X: ["101", "101", "010", "101", "101"],
  Y: ["101", "101", "010", "010", "010"], Z: ["111", "001", "010", "100", "111"], " ": ["000", "000", "000", "000", "000"],
};

/**
 * Pure function. The width in pixels of a line of text in the font.
 *
 * @param {string} line - capitals and spaces
 * @returns {number}
 * @example lineWidth("BOX") // 11
 * @example lineWidth("CALL") // 15
 */
export const lineWidth = line => line.length * GLYPH.w + (line.length - 1) * GLYPH.gap;

/**
 * Pure function. The lit pixels of lines of text centred in a w x h pixel board (whole pixels only: a half pixel goes to the left and up).
 *
 * @param {string[]} lines - capitals and spaces, one per line
 * @param {number} w @param {number} h - board size in pixels
 * @returns {Array<[number, number]>} [x, y] of each lit pixel
 * @throws {Error} for a character the font does not have, or text that does not fit the board
 *
 * @example textPixels(["BOX"], 12, 6).length // 27 (lit pixels of B, O and X)
 * @example Math.min(...textPixels(["CALL", "BOX"], 24, 12).map(p => p[0])) // 4 (a 15 pixel line centred in 24)
 */
export function textPixels(lines, w, h) {
  const total = lines.length * GLYPH.h + (lines.length - 1) * GLYPH.gap, out = [];
  if (total > h || Math.max(...lines.map(lineWidth)) > w) throw new Error(`pixels: "${lines.join("/")}" does not fit a ${w} x ${h} board`);
  const y0 = Math.floor((h - total) / 2);
  lines.forEach((line, row) => {
    const x0 = Math.floor((w - lineWidth(line)) / 2), y = y0 + row * (GLYPH.h + GLYPH.gap);
    [...line].forEach((ch, i) => {
      const glyph = FONT[ch];
      if (!glyph) throw new Error(`pixels: the font has no "${ch}"`);
      glyph.forEach((bits, gy) => [...bits].forEach((bit, gx) => { if (bit === "1") out.push([x0 + i * (GLYPH.w + GLYPH.gap) + gx, y + gy]); }));
    });
  });
  return out;
}

/** Width and height of a door leaf in pixels (7 by 30: 0.4375 by 1.875 blocks; two of them fill the 13 by 30 pixel opening with a pixel to spare each side). */
export const LEAF = {w: 7, h: 30};
/** The colours of a door leaf, by the character that stands for them in its picture: body blue, raised panel, dark frame line, lit glass, steel handle. */
export const LEAF_COLOURS = {b: "#0f3f95", p: "#1650b2", l: "#082a66", g: "#f1edc4", s: "#c9ced6"};

/**
 * Pure function. The picture of one door leaf: LEAF.h rows of LEAF.w characters, each a key of LEAF_COLOURS. A dark frame line round the edge, a window with a cross of bars (the glass lit), two raised
 * panels under it, and a steel handle by the free edge (`handleRight`: the free edge is on the right of the picture).
 *
 * @param {boolean} handleRight - whether the free edge (the middle of the door) is the right edge of this leaf's picture
 * @returns {string[]}
 *
 * @example leafArt(true).length // 30
 * @example leafArt(true)[0] // "lllllll"
 * @example leafArt(true)[16].endsWith("s") // false (the handle sits a pixel in from the edge line: "ps" is not at the end)
 */
export function leafArt(handleRight) {
  const rows = Array.from({length: LEAF.h}, () => Array(LEAF.w).fill("b"));
  const set = (x, y, c) => { rows[y][x] = c; };
  for (let x = 0; x < LEAF.w; x++) { set(x, 0, "l"); set(x, LEAF.h - 1, "l"); }
  for (let y = 0; y < LEAF.h; y++) { set(0, y, "l"); set(LEAF.w - 1, y, "l"); }
  for (let y = 3; y < 15; y++) for (let x = 2; x < 5; x++) set(x, y, y === 8 || x === 3 ? "b" : "g"); // the window: glass with a cross of bars
  for (let x = 1; x < LEAF.w - 1; x++) for (const y of [2, 15]) set(x, y, "l"); // frame of the window
  for (const [y0, y1] of [[17, 22], [24, 28]]) for (let y = y0; y <= y1; y++) for (let x = 2; x < 5; x++) set(x, y, y === y0 || y === y1 ? "l" : "p"); // two raised panels
  const hx = handleRight ? LEAF.w - 2 : 1;
  for (let y = 14 + 3; y < 14 + 6; y++) set(hx, y, "s"); // the handle: three pixels of steel
  return rows.map(r => r.join(""));
}
