/**
 * Block lettering for the giants' books: a 3 x 5 pixel font. A title is laid out as cells (column, row) that a builder turns into blocks.
 */

/** The glyphs: five rows of three cells, "#" filled. */
const FONT = {
  A: [".#.", "#.#", "###", "#.#", "#.#"], B: ["##.", "#.#", "##.", "#.#", "##."], C: [".##", "#..", "#..", "#..", ".##"],
  D: ["##.", "#.#", "#.#", "#.#", "##."], E: ["###", "#..", "##.", "#..", "###"], F: ["###", "#..", "##.", "#..", "#.."],
  G: [".##", "#..", "#.#", "#.#", ".##"], H: ["#.#", "#.#", "###", "#.#", "#.#"], I: ["###", ".#.", ".#.", ".#.", "###"],
  J: ["..#", "..#", "..#", "#.#", ".#."], K: ["#.#", "#.#", "##.", "#.#", "#.#"], L: ["#..", "#..", "#..", "#..", "###"],
  M: ["#.#", "###", "###", "#.#", "#.#"], N: ["###", "#.#", "#.#", "#.#", "#.#"], O: [".#.", "#.#", "#.#", "#.#", ".#."],
  P: ["##.", "#.#", "##.", "#..", "#.."], Q: [".#.", "#.#", "#.#", "###", "..#"], R: ["##.", "#.#", "##.", "#.#", "#.#"],
  S: [".##", "#..", ".#.", "..#", "##."], T: ["###", ".#.", ".#.", ".#.", ".#."], U: ["#.#", "#.#", "#.#", "#.#", "###"],
  V: ["#.#", "#.#", "#.#", "#.#", ".#."], W: ["#.#", "#.#", "###", "###", "#.#"], X: ["#.#", "#.#", ".#.", "#.#", "#.#"],
  Y: ["#.#", "#.#", ".#.", ".#.", ".#."], Z: ["###", "..#", ".#.", "#..", "###"],
  " ": ["...", "...", "...", "...", "..."], "'": [".#.", ".#.", "...", "...", "..."], ",": ["...", "...", "...", ".#.", "#.."],
};
/** Cells of one glyph on a side, and the gap between two letters. */
export const GLYPH = {width: 3, height: 5, gap: 1};

/**
 * Pure function. The width in cells of a line of text.
 *
 * @example textWidth("STEW") // 15
 * @example textWidth("") // 0
 */
export const textWidth = text => text.length ? text.length * (GLYPH.width + GLYPH.gap) - GLYPH.gap : 0;

/**
 * Pure function. The filled cells of a line of text: [column, row] with row 0 at the top. Unknown characters are left blank.
 *
 * @param {string} text - upper case letters, space, apostrophe, comma
 * @returns {Array<[number, number]>}
 * @example textCells("I").length // 9
 * @example textCells("A")[0] // [1, 0]
 */
export function textCells(text) {
  const out = [];
  [...text.toUpperCase()].forEach((ch, n) => (FONT[ch] ?? FONT[" "]).forEach((row, r) => [...row].forEach((c, k) => { if (c === "#") out.push([n * (GLYPH.width + GLYPH.gap) + k, r]); })));
  return out;
}
