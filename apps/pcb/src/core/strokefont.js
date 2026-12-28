/**
 * A single-line stroke font for silkscreen text. Gerber has no text, so every label is drawn as pen strokes; the on-screen view and the
 * Gerber files use the same strokes, which is why they match. Each glyph is polylines on a 4 wide, 6 tall grid, y down.
 */
const CELLS_HIGH = 6;  // glyph height in grid cells
const ADVANCE = 5.4;  // cells from one glyph origin to the next (4 wide plus a gap)

const O = [[1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0]];
const P = [[0, 6], [0, 0], [3, 0], [4, 1], [4, 2], [3, 3], [0, 3]];

const GLYPHS = {
  " ": [], "0": [[[1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0]], [[0.6, 5.4], [3.4, 0.6]]],
  "1": [[[1, 1], [2, 0], [2, 6]], [[1, 6], [3, 6]]], "2": [[[0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [0, 6], [4, 6]]],
  "3": [[[0, 0], [4, 0], [2, 2.5], [3, 2.5], [4, 3.5], [4, 5], [3, 6], [1, 6], [0, 5]]], "4": [[[3, 6], [3, 0], [0, 4], [4, 4]]],
  "5": [[[4, 0], [0, 0], [0, 2.5], [3, 2.5], [4, 3.5], [4, 5], [3, 6], [0, 6]]], "6": [[[4, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 3.5], [3, 2.5], [0, 2.5]]],
  "7": [[[0, 0], [4, 0], [1.5, 6]]], "8": [[[1, 0], [3, 0], [4, 1], [4, 2], [3, 3], [1, 3], [0, 2], [0, 1], [1, 0]], [[1, 3], [0, 4], [0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [3, 3]]],
  "9": [[[0, 6], [3, 6], [4, 5], [4, 1], [3, 0], [1, 0], [0, 1], [0, 2.5], [1, 3.5], [4, 3.5]]],
  A: [[[0, 6], [0, 2], [2, 0], [4, 2], [4, 6]], [[0, 3.5], [4, 3.5]]], B: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 4], [3, 3], [0, 3]], [[3, 3], [4, 2], [4, 1], [3, 0], [0, 0]]],
  C: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5]]], D: [[[0, 0], [0, 6], [2.5, 6], [4, 4.5], [4, 1.5], [2.5, 0], [0, 0]]],
  E: [[[4, 0], [0, 0], [0, 6], [4, 6]], [[0, 3], [3, 3]]], F: [[[4, 0], [0, 0], [0, 6]], [[0, 3], [3, 3]]],
  G: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 3], [2, 3]]], H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]],
  I: [[[1, 0], [3, 0]], [[2, 0], [2, 6]], [[1, 6], [3, 6]]], J: [[[4, 0], [4, 5], [3, 6], [1, 6], [0, 5]]],
  K: [[[0, 0], [0, 6]], [[4, 0], [0, 3.5]], [[1.5, 2.5], [4, 6]]], L: [[[0, 0], [0, 6], [4, 6]]],
  M: [[[0, 6], [0, 0], [2, 3], [4, 0], [4, 6]]], N: [[[0, 6], [0, 0], [4, 6], [4, 0]]],
  O: [O], P: [P], Q: [O, [[2.5, 4.5], [4, 6.5]]], R: [P, [[2, 3], [4, 6]]],
  S: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 2], [1, 3], [3, 3], [4, 4], [4, 5], [3, 6], [1, 6], [0, 5]]], T: [[[0, 0], [4, 0]], [[2, 0], [2, 6]]],
  U: [[[0, 0], [0, 5], [1, 6], [3, 6], [4, 5], [4, 0]]], V: [[[0, 0], [2, 6], [4, 0]]], W: [[[0, 0], [1, 6], [2, 3], [3, 6], [4, 0]]],
  X: [[[0, 0], [4, 6]], [[4, 0], [0, 6]]], Y: [[[0, 0], [2, 3], [4, 0]], [[2, 3], [2, 6]]], Z: [[[0, 0], [4, 0], [0, 6], [4, 6]]],
  "-": [[[1, 3], [3, 3]]], "+": [[[1, 3], [3, 3]], [[2, 2], [2, 4]]], ".": [[[2, 5.5], [2, 6]]], ",": [[[2, 5.5], [1.5, 6.6]]], "_": [[[0, 6.6], [4, 6.6]]],
  "/": [[[0, 6], [4, 0]]], ":": [[[2, 1.5], [2, 2]], [[2, 4.5], [2, 5]]], "(": [[[3, 0], [1.5, 1.5], [1.5, 4.5], [3, 6]]], ")": [[[1, 0], [2.5, 1.5], [2.5, 4.5], [1, 6]]],
  "=": [[[0, 2], [4, 2]], [[0, 4], [4, 4]]], "!": [[[2, 0], [2, 4]], [[2, 5.5], [2, 6]]], "?": [[[0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [2, 3.5], [2, 4]], [[2, 5.5], [2, 6]]],
  "%": [[[0, 6], [4, 0]], [[0.5, 0.5], [1.5, 0.5]], [[2.5, 5.5], [3.5, 5.5]]], "'": [[[2, 0], [2, 1.5]]], "*": [[[0.5, 1], [3.5, 5]], [[3.5, 1], [0.5, 5]], [[2, 0.5], [2, 5.5]]], "#": [[[1, 0], [1, 6]], [[3, 0], [3, 6]], [[0, 2], [4, 2]], [[0, 4], [4, 4]]],
  "<": [[[3.5, 0.5], [0.5, 3], [3.5, 5.5]]], ">": [[[0.5, 0.5], [3.5, 3], [0.5, 5.5]]], "[": [[[3, 0], [1, 0], [1, 6], [3, 6]]], "]": [[[1, 0], [3, 0], [3, 6], [1, 6]]], "@": [[[3, 4], [3, 2], [1, 2], [1, 4], [3, 4], [4, 4], [4, 0.5], [0, 0.5], [0, 5.5], [4, 5.5]]],
};

/**
 * Pure function. Width of a text in mm at a character height.
 * @param {string} text
 * @param {number} size character height, mm
 * @returns {number}
 * @example textWidth('R10', 1).toFixed(2) // '2.47'
 */
export const textWidth = (text, size) => (Math.max(text.length - 1, 0) * ADVANCE + 4) * (size / CELLS_HIGH);

/**
 * Pure function. Pen strokes of a text, centred on the origin and read left to right (before mirroring or turning).
 * @param {string} text
 * @param {number} size character height in mm
 * @returns {number[][][]} polylines [[x, y], ...] in mm, y down
 * @example textStrokes('I', 1)[1] // [[0, -0.5], [0, 0.5]]  (the stem of the I, centred)
 * @example textStrokes('', 1) // []
 */
export function textStrokes(text, size) {
  const k = size / CELLS_HIGH, total = textWidth(text, size);
  const out = [];
  [...text.toUpperCase()].forEach((ch, i) => {
    for (const stroke of GLYPHS[ch] ?? GLYPHS["?"]) out.push(stroke.map(([x, y]) => [Math.round((x + i * ADVANCE) * k * 1e4) / 1e4 - total / 2 + 0, Math.round((y - CELLS_HIGH / 2) * k * 1e4) / 1e4]));
  });
  return out;
}

/**
 * Pure function. Strokes of a text placed on the board: turned counter-clockwise by rot degrees, mirrored (for the bottom side) and moved to (x, y).
 * @param {string} text
 * @param {{x: number, y: number, size: number, rot?: number, mirror?: boolean}} place
 * @returns {number[][][]}
 * @example textOnBoard('I', {x: 10, y: 5, size: 1})[1] // [[10, 4.5], [10, 5.5]]
 * @example textOnBoard('I', {x: 10, y: 5, size: 1, rot: 90})[1] // [[9.5, 5], [10.5, 5]]
 */
export function textOnBoard(text, {x, y, size, rot = 0, mirror = false}) {
  const c = Math.cos((rot * Math.PI) / 180), s = Math.sin((rot * Math.PI) / 180);
  const r = v => Math.round(v * 1e4) / 1e4 + 0;
  return textStrokes(text, size).map(stroke => stroke.map(([px, py]) => {
    const mx = mirror ? -px : px;
    return [r(mx * c + py * s + x), r(-mx * s + py * c + y)];
  }));
}
