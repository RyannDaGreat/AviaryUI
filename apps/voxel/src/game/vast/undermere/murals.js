/**
 * The eight walls of the Moot Hall: the Wickfolk's history in plaster, one block per picture cell, read in order round the hall. Numbered
 * under each panel in their script: 1 to 7, then 1 over 0 (the eighth panel teaches that they counted in eights). The eighth is only chalked
 * in: they left before it was painted (story.js, Tull's tally).
 *
 * 1 the burning sky and the line of people going down; 2 the door sealed, the flame kept; 3 the Heart over the deep fire; 4 the made sky over
 * houses and fen beds; 5 the dimming; 6 Pell's shaft to a white square, and a cell; 7 the Fall; 8 a chalk stair up to a white square.
 */

/** Picture size in blocks (width along the wall, height). */
export const MURAL_W = 10, MURAL_H = 9;

/** Picture letters to block keys (plaster colours, oak for brown, chalk for the unfinished lines). */
export const MURAL_KEYS = {
  w: "plaster_white", g: "plaster_gray", k: "plaster_black", r: "plaster_red", o: "plaster_orange", y: "plaster_yellow",
  G: "plaster_green", t: "plaster_teal", b: "plaster_blue", p: "plaster_purple", n: "oak_planks", c: "chalk",
};

/** The panels, top row first, each row MURAL_W letters. */
export const MURALS = [
  ["roryrorroy", "orrrkrrorr", "rrkrrrorkr", "gggggggkng", "ggggggkngg", "gggggknggg", "ggggkngggg", "gggknggggg", "ggkkkkgggg"],
  ["kkkkkkkkkk", "kggggggggk", "kgnnnnnngk", "kgnnynnngk", "kgnnnnnngk", "kgnnnnnngk", "kggggggggk", "kkkkokkkkk", "kkkoyokkkk"],
  ["kkkyyyykkk", "kkyttttykk", "kyttyyttyk", "kytykkytyk", "kyttyyttyk", "kkyttttykk", "kkkyyyykkk", "korororook", "oroyoryoro"],
  ["bwbbtbbwbb", "bbbwbbtbbw", "bbbbbbbbbb", "bggbbbbggb", "gnngbbgnng", "gnygbbgyng", "GGGGttGGGG", "GkGkttGkGG", "GGGGttGGGG"],
  ["kkkkpkkkkk", "kkkkkkkpkk", "kkkkkkkkkk", "kggkkkkggk", "gnngkkgnng", "gnkgkygkng", "ggggttgggg", "gkgkttgkgg", "ggggttgggg"],
  ["gggwwggggg", "gggwwggggg", "gggkkggggg", "gggkkggkgk", "gggkkggkgk", "gggkkggkgk", "gggykggkgk", "gggykggggg", "gggggggggg"],
  ["gggggggggg", "ggkgggkkgg", "kkgkkkgkkk", "kkkkgkkkkk", "kgkkkkkgkk", "kkkgkkkkkk", "knnkggknnk", "nnnggggnnn", "rgggrgggrg"],
  ["ggggggggcc", "ggggggggcc", "gggggggcgg", "ggggggcggg", "gggggcgggg", "gggccggggg", "ggcgcggggg", "gcgggggggg", "cggggggggg"],
];

/**
 * Pure function. The cells of a panel as [column, rowFromTop, blockKey].
 *
 * @param {number} i - panel index 0..7
 * @returns {Array<[number, number, string]>}
 * @example muralCells(7).filter(([, , k]) => k === "chalk").length // 13
 * @example muralCells(0).length // 90
 */
export function muralCells(i) {
  const rows = MURALS[i];
  if (!rows || rows.length !== MURAL_H || rows.some(r => r.length !== MURAL_W)) throw new Error(`mural ${i} is not ${MURAL_W} x ${MURAL_H}`);
  const out = [];
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const key = MURAL_KEYS[ch];
    if (!key) throw new Error(`mural ${i}: no block for "${ch}"`);
    out.push([x, y, key]);
  }));
  return out;
}
