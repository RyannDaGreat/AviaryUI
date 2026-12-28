/*
  Seven-segment digits drawn pixel by pixel, as the period's red LED counters were. A digit is 13 x 23 pixels;
  segments are 3 pixels thick and taper at their ends, with a one-pixel gap between neighbours.

      aaa
     f   b        segment letters
      ggg
     e   c
      ddd
*/

export const DIGIT_W = 13, DIGIT_H = 23;
const THICK = 3;
const MID = 11;  // row of the middle segment's centre line

const LIT = {
  "0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc", "5": "afgcd", "6": "afgedc", "7": "abc",
  "8": "abcdefg", "9": "abcdfg", "-": "g", " ": "",
};

/**
 * Pure function. The segments lit for a character.
 *
 * Examples:
 *   segmentsFor("7") // "abc"
 *   segmentsFor("-") // "g"
 */
export function segmentsFor(ch) {
  const lit = LIT[ch];
  if (lit === undefined) throw new Error(`No seven-segment form for "${ch}"`);
  return lit;
}

/**
 * Pure function. The segment a pixel of a digit belongs to, or "" for background.
 *
 * Examples:
 *   segmentAt(6, 1) // "a"
 *   segmentAt(1, 5) // "f"
 *   segmentAt(6, 11) // "g"
 *   segmentAt(0, 0) // ""
 */
export function segmentAt(x, y) {
  const right = DIGIT_W - 2, bottom = DIGIT_H - 2;
  for (let r = 0; r < THICK; r++) {
    const inRow = (row, from, to) => y === row && x >= from && x <= to;
    if (inRow(1 + r, 2 + r, right - 1 - r)) return "a";
    if (inRow(bottom - r, 2 + r, right - 1 - r)) return "d";
    const inCol = (col, from, to) => x === col && y >= from && y <= to;
    if (inCol(1 + r, 2 + r, MID - 1 - r)) return "f";
    if (inCol(right - r, 2 + r, MID - 1 - r)) return "b";
    if (inCol(1 + r, MID + 1 + r, bottom - 1 - r)) return "e";
    if (inCol(right - r, MID + 1 + r, bottom - 1 - r)) return "c";
  }
  if (y === MID && x >= 2 && x <= right - 1) return "g";
  if (Math.abs(y - MID) === 1 && x >= 3 && x <= right - 2) return "g";
  return "";
}

/**
 * Pure function. SVG path data for a run of characters: {lit, dim} paths of 1x1 squares (dim = unlit segments,
 * drawn faintly as on a real LED display).
 *
 * Examples:
 *   digitPaths("1").lit.startsWith("M11 2h1v1h-1z") // true
 *   digitPaths("8").dim // ""
 */
export function digitPaths(text) {
  let lit = "", dim = "";
  [...text].forEach((ch, i) => {
    const on = segmentsFor(ch);
    for (let y = 0; y < DIGIT_H; y++) for (let x = 0; x < DIGIT_W; x++) {
      const seg = segmentAt(x, y);
      if (!seg) continue;
      const square = `M${i * DIGIT_W + x} ${y}h1v1h-1z`;
      if (on.includes(seg)) lit += square; else dim += square;
    }
  });
  return {lit, dim};
}

/**
 * Pure function. A counter value as three display characters: clamped to what three digits show (-99..999),
 * zero-padded, with a leading minus for negatives.
 *
 * Examples:
 *   counterText(7) // "007"
 *   counterText(-4) // "-04"
 *   counterText(1500) // "999"
 */
export function counterText(value) {
  const v = Math.max(-99, Math.min(999, Math.trunc(value)));
  return v < 0 ? "-" + String(-v).padStart(2, "0") : String(v).padStart(3, "0");
}
