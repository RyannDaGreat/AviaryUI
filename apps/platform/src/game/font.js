/* A crisp 5x7 pixel font for the HUD, title cards and signs, drawn in art pixels. Glyphs are pre-rendered per colour
   into a small strip canvas, then blitted with drawImage. Lowercase maps to uppercase; unknown chars draw as "?". */

const GLYPH_W = 5;
const GLYPH_H = 7;
const ADVANCE = 6;  // glyph width plus one pixel of spacing

/* Each glyph is 7 rows of 5 chars, "#" lit. */
const GLYPHS = {
  "A": [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  "B": ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  "C": [".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."],
  "D": ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  "E": ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  "F": ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  "G": [".###.", "#...#", "#....", "#.###", "#...#", "#...#", ".####"],
  "H": ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  "I": [".###.", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "J": ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  "K": ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  "L": ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  "M": ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  "N": ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  "O": [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  "P": ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  "Q": [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  "R": ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  "S": [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  "T": ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  "U": ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  "V": ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  "W": ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "#.#.#", ".#.#."],
  "X": ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  "Y": ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  "Z": ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
  ",": [".....", ".....", ".....", ".....", ".##..", "..#..", ".#..."],
  "!": ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."],
  "?": [".###.", "#...#", "....#", "...#.", "..#..", ".....", "..#.."],
  ":": [".....", ".##..", ".##..", ".....", ".##..", ".##..", "....."],
  "'": ["..#..", "..#..", ".#...", ".....", ".....", ".....", "....."],
  "\"": [".#.#.", ".#.#.", ".....", ".....", ".....", ".....", "....."],
  "-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  "_": [".....", ".....", ".....", ".....", ".....", ".....", "#####"],
  "+": [".....", "..#..", "..#..", "#####", "..#..", "..#..", "....."],
  "/": ["....#", "....#", "...#.", "..#..", ".#...", "#....", "#...."],
  "×": [".....", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "....."],
  "%": ["##..#", "##..#", "...#.", "..#..", ".#...", "#..##", "#..##"],
  "(": ["...#.", "..#..", ".#...", ".#...", ".#...", "..#..", "...#."],
  ")": [".#...", "..#..", "...#.", "...#.", "...#.", "..#..", ".#..."],
  "#": [".#.#.", ".#.#.", "#####", ".#.#.", "#####", ".#.#.", ".#.#."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
};
const CHARS = Object.keys(GLYPHS);
const INDEX = Object.fromEntries(CHARS.map((ch, i) => [ch, i]));
const strips = new Map();  // colour -> canvas holding every glyph in that colour

/**
 * Pure function. The glyph index of a character (lowercase folds to uppercase, unknown chars become "?").
 *
 * @example glyphIndex("a") === glyphIndex("A") // true
 * @example glyphIndex("~") === glyphIndex("?") // true
 */
function glyphIndex(ch) {
  return INDEX[ch.toUpperCase()] ?? INDEX["?"];
}

/** Command (creates and caches a canvas). The glyph strip for a CSS colour: glyph i sits at x = i * GLYPH_W. */
function glyphStrip(color) {
  if (strips.has(color)) return strips.get(color);
  const canvas = document.createElement("canvas");
  canvas.width = CHARS.length * GLYPH_W;
  canvas.height = GLYPH_H;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = color;
  CHARS.forEach((ch, i) => GLYPHS[ch].forEach((row, y) => [...row].forEach((px, x) => {
    if (px === "#") ctx.fillRect(i * GLYPH_W + x, y, 1, 1);
  })));
  strips.set(color, canvas);
  return canvas;
}

/**
 * Pure function. Width in art pixels of a line of text (no trailing spacing pixel).
 *
 * @example textWidth("HI") // 11
 * @example textWidth("HI", 2) // 22
 * @example textWidth("") // 0
 */
export function textWidth(text, scale = 1) {
  const n = [...text].length;
  return n ? (n * ADVANCE - 1) * scale : 0;
}

/** Command (draws). One run of glyphs in a colour with its left edge at x and top at y. */
function drawRun(ctx, chars, x, y, color, scale) {
  const strip = glyphStrip(color);
  chars.forEach((ch, i) => {
    ctx.drawImage(strip, glyphIndex(ch) * GLYPH_W, 0, GLYPH_W, GLYPH_H, x + i * ADVANCE * scale, y, GLYPH_W * scale, GLYPH_H * scale);
  });
}

/**
 * Command (draws). Draws one line of pixel text; y is the top of the text.
 *
 * @param {object} [opts] - {color = "#fff", align = "left"|"center"|"right", shadow = "#0008" or null, scale = 1}
 */
export function drawText(ctx, text, x, y, {color = "#fff", align = "left", shadow = "#0008", scale = 1} = {}) {
  const chars = [...String(text)];
  const w = textWidth(text, scale);
  const left = Math.round(align === "center" ? x - w / 2 : align === "right" ? x - w : x);
  const top = Math.round(y);
  const smoothing = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  if (shadow) drawRun(ctx, chars, left + scale, top + scale, shadow, scale);
  drawRun(ctx, chars, left, top, color, scale);
  ctx.imageSmoothingEnabled = smoothing;
}
