/**
 * Pixel pictures for the picture wall. A picture is `{id, name, cols, rows, colors}`: `colors` is row-major (row 0 on top),
 * each entry 0xRRGGBB, or -1 for "no colour" (the wall turns those into plain tiles).
 */

import {mixColor} from "./colors.js";

const NO_COLOR = -1;
const OPAQUE_ALPHA = 0.5;             // pixels from an image whose average alpha is below this become -1
const CHANNELS = 4;                   // RGBA bytes per pixel

// ------------------------------------------------------------------------------------------------ builders

/**
 * Pure function. A picture from rows of text and a legend mapping each character to a colour.
 * With `mirror`, each row is the LEFT HALF and is reflected to make the full width (symmetrical art).
 *
 * @param {string[]} rows - equal-length strings
 * @param {Object<string, number>} legend - character -> 0xRRGGBB
 * @param {boolean} mirror - reflect each row to the right
 * @returns {{cols: number, rows: number, colors: number[]}}
 *
 * @example fromAscii(["ab", "ba"], {a: 1, b: 2}).colors // [1, 2, 2, 1]
 * @example fromAscii(["ab"], {a: 1, b: 2}, true).colors // [1, 2, 2, 1]
 */
export function fromAscii(rows, legend, mirror = false) {
  const lines = mirror ? rows.map(r => r + [...r].reverse().join("")) : rows;
  const cols = lines[0].length;
  const colors = lines.flatMap((line, y) => {
    if (line.length !== cols) throw new Error(`Picture row ${y} has ${line.length} characters, expected ${cols}`);
    return [...line].map(ch => {
      if (!(ch in legend)) throw new Error(`Picture row ${y}: character "${ch}" is not in the legend`);
      return legend[ch];
    });
  });
  return {cols, rows: lines.length, colors};
}

/**
 * Pure function. A picture from a function of the pixel position.
 *
 * @param {number} cols
 * @param {number} rows
 * @param {(x: number, y: number) => number} pixel - x: column, y: row from the top; returns 0xRRGGBB or -1
 * @returns {{cols: number, rows: number, colors: number[]}}
 *
 * @example fromFunction(2, 2, (x, y) => x + 2 * y).colors // [0, 1, 2, 3]
 */
export function fromFunction(cols, rows, pixel) {
  return {cols, rows, colors: Array.from({length: cols * rows}, (_, i) => pixel(i % cols, Math.floor(i / cols)))};
}

/**
 * Pure function. Resamples RGBA image data to at most `maxCols` columns, keeping the aspect ratio. Each output pixel is
 * the average colour of the source pixels it covers (weighted by their alpha); mostly transparent pixels become -1.
 * An image narrower than `maxCols` keeps its own size.
 *
 * @param {Uint8ClampedArray|number[]} data - width * height * 4 bytes, RGBA, row-major
 * @param {number} width
 * @param {number} height
 * @param {number} maxCols
 * @returns {{cols: number, rows: number, colors: number[]}}
 *
 * @example pixelsFromRGBA([255, 0, 0, 255, 0, 0, 255, 255], 2, 1, 1) // {cols: 1, rows: 1, colors: [0x800080]}
 * @example pixelsFromRGBA([255, 0, 0, 255, 0, 255, 0, 0], 2, 1, 2).colors // [0xff0000, -1]
 */
export function pixelsFromRGBA(data, width, height, maxCols) {
  const cols = Math.max(1, Math.min(maxCols, width)), rows = Math.max(1, Math.round(height * cols / width));
  const [sx, sy] = [width / cols, height / rows];
  return fromFunction(cols, rows, (x, y) => {
    const [x0, x1] = [Math.floor(x * sx), Math.max(Math.floor(x * sx) + 1, Math.ceil((x + 1) * sx))];
    const [y0, y1] = [Math.floor(y * sy), Math.max(Math.floor(y * sy) + 1, Math.ceil((y + 1) * sy))];
    const sum = [0, 0, 0], total = {alpha: 0, count: 0};
    for (let j = y0; j < Math.min(y1, height); j++) for (let i = x0; i < Math.min(x1, width); i++) {
      const o = (j * width + i) * CHANNELS, a = data[o + 3] / 255;
      for (let c = 0; c < 3; c++) sum[c] += data[o + c] * a;
      total.alpha += a; total.count++;
    }
    if (!total.count || total.alpha / total.count < OPAQUE_ALPHA) return NO_COLOR;
    const [r, g, b] = sum.map(v => Math.round(v / total.alpha));
    return (r << 16) | (g << 8) | b;
  });
}

/** Pure function. True when [x, y] is inside the polygon (even-odd rule). @example insidePolygon([[0, 0], [4, 0], [4, 4], [0, 4]], 2, 2) // true */
export function insidePolygon(points, x, y) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [[xi, yi], [xj, yj]] = [points[i], points[j]];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// ------------------------------------------------------------------------------------------------ the penguin

const SKY = 0xa9dcf5, BLACK = 0x1c2430, FLIPPER = 0x3a4658, WHITE = 0xf4f6f8, ORANGE = 0xff9d2e, DARK_ORANGE = 0xe07b10, CHEEK = 0xff8fa3;
const ICE = 0xe8f7f8, ICE_SHADE = 0xbfe3ee;

/** The penguin: the LEFT HALF of each row (the picture is mirrored). 16 characters x 32 rows. */
const PENGUIN_HALF = [
  "................",
  "................",
  "................",
  ".............KKK",
  "...........KKKKK",
  "..........KKKKKK",
  ".........KKKKKKK",
  ".........KKKKKKK",
  "........KKKKKKKK",
  "........KKWWWKKK",
  "........KKWKWKKK",
  "........KKWWWKOO",
  "........KpKKKKOO",
  "......KKKKKKKKKo",
  ".....KKKKKKwWWWW",
  "....KKKKKKwWWWWW",
  "...KKKKKKKwWWWWW",
  "..fKKKKKKKwWWWWW",
  "..ffKKKKKKwWWWWW",
  "..ffKKKKKKwWWWWW",
  "..ffKKKKKKwWWWWW",
  "..ffKKKKKKwWWWWW",
  "...fKKKKKKwWWWWW",
  "....KKKKKKwWWWWW",
  "....KKKKKKwWWWWW",
  ".....KKKKKwWWWWW",
  "......KKKKwWWWWW",
  ".......KKKwWWWWW",
  "........OOOOOO..",
  ".......OOOOOOOO.",
  "iiiiiiiiiiiiiiii",
  "IIIIIIIIIIIIIIII",
];
const BELLY_SHADE = 0xdbe3ea;
const PENGUIN_LEGEND = {w: BELLY_SHADE, ".": SKY, K: BLACK, f: FLIPPER, W: WHITE, O: ORANGE, o: DARK_ORANGE, p: CHEEK, i: ICE, I: ICE_SHADE};

// ------------------------------------------------------------------------------------------------ drawn by formula

const HEART_SIZE = 25, HEART_BACKGROUND = 0xffe4ec, HEART_RED = 0xe5484d, HEART_SHINE = 0xff9aa2;
const HEART_SCALE = 1.25;             // the heart curve spans about +-1.25 around its centre: this fits it to the picture
/** Pure function. The heart picture (implicit curve (x^2 + y^2 - 1)^3 = x^2 y^3). @example makeHeart().cols // 25 */
export function makeHeart() {
  const half = HEART_SIZE / 2;
  return fromFunction(HEART_SIZE, HEART_SIZE, (px, py) => {
    const [x, y] = [(px + 0.5 - half) / half * HEART_SCALE, -(py + 0.5 - half) / half * HEART_SCALE + 0.15];
    if ((x * x + y * y - 1) ** 3 - x * x * y ** 3 > 0) return HEART_BACKGROUND;
    return x < -0.45 && x > -0.85 && y > 0.55 && y < 0.95 ? HEART_SHINE : HEART_RED;
  });
}

const STAR_SIZE = 27, STAR_BACKGROUND = 0x1d2a5b, STAR_YELLOW = 0xffd23f, STAR_POINTS = 5;
const STAR_INNER = 0.382;             // inner radius / outer radius of a regular five-pointed star
/** Pure function. The star picture (a regular five-pointed star polygon). @example makeStar().rows // 27 */
export function makeStar() {
  const centre = STAR_SIZE / 2, outer = STAR_SIZE * 0.5;
  const polygon = Array.from({length: STAR_POINTS * 2}, (_, i) => {
    const angle = -Math.PI / 2 + i * Math.PI / STAR_POINTS, radius = i % 2 ? outer * STAR_INNER : outer;
    return [centre + radius * Math.cos(angle), centre + radius * Math.sin(angle) + outer * 0.06];
  });
  return fromFunction(STAR_SIZE, STAR_SIZE, (x, y) => insidePolygon(polygon, x + 0.5, y + 0.5) ? STAR_YELLOW : STAR_BACKGROUND);
}

const SMILE_SIZE = 25, SMILE_BACKGROUND = 0x9bd7ff, SMILE_YELLOW = 0xffd23f, SMILE_OUTLINE = 0x1c2430, SMILE_CHEEK = 0xff9d2e;
/** Pure function. The smiling face picture: disc, outline, two eyes, a mouth arc. @example makeSmile().colors.length // 625 */
export function makeSmile() {
  const c = SMILE_SIZE / 2, radius = SMILE_SIZE * 0.45;
  return fromFunction(SMILE_SIZE, SMILE_SIZE, (px, py) => {
    const [x, y] = [px + 0.5 - c, py + 0.5 - c], r = Math.hypot(x, y);
    if (r > radius) return SMILE_BACKGROUND;
    if (r > radius - 1.2) return SMILE_OUTLINE;
    const eye = side => Math.hypot((x - side * radius * 0.38) / 1.3, (y + radius * 0.25) / 2.1) < 1.3;
    if (eye(-1) || eye(1)) return SMILE_OUTLINE;
    const mouth = Math.hypot(x, y - radius * 0.05);
    if (y > radius * 0.15 && Math.abs(mouth - radius * 0.55) < 0.9) return SMILE_OUTLINE;
    if (Math.hypot(Math.abs(x) - radius * 0.62, y - radius * 0.2) < 1.4) return SMILE_CHEEK;
    return SMILE_YELLOW;
  });
}

const RAINBOW_COLS = 32, RAINBOW_ROWS = 20, RAINBOW_BACKGROUND = 0xbfe6ff, RAINBOW_CLOUD = 0xf4f6f8;
const RAINBOW_BANDS = [0xe5484d, 0xf76b15, 0xf5c518, 0x46a758, 0x3e63dd, 0x8e4ec6], RAINBOW_INNER = 7, RAINBOW_BAND_WIDTH = 2;
/** Pure function. The rainbow picture: six arched bands over a sky, a cloud at each foot. @example makeRainbow().cols // 32 */
export function makeRainbow() {
  const [cx, cy] = [RAINBOW_COLS / 2, RAINBOW_ROWS + 1];
  return fromFunction(RAINBOW_COLS, RAINBOW_ROWS, (px, py) => {
    const r = Math.hypot(px + 0.5 - cx, py + 0.5 - cy), band = Math.floor((r - RAINBOW_INNER) / RAINBOW_BAND_WIDTH);
    if (band >= 0 && band < RAINBOW_BANDS.length) return RAINBOW_BANDS[band];
    const cloud = side => Math.hypot((px + 0.5 - (cx + side * 11.5)) / 1.5, py + 0.5 - (RAINBOW_ROWS - 2)) < 2.8;
    return cloud(-1) || cloud(1) ? RAINBOW_CLOUD : RAINBOW_BACKGROUND;
  });
}

const CHECKER_SIZE = 24, CHECKER_SQUARE = 3, CHECKER_DARK = 0x2b2b2a, CHECKER_LIGHT = 0xf2f2ee;
/** Pure function. The checkerboard picture (3x3 pixel squares). @example makeChecker().colors[0] // 0x2b2b2a */
export const makeChecker = () => fromFunction(CHECKER_SIZE, CHECKER_SIZE, (x, y) => (Math.floor(x / CHECKER_SQUARE) + Math.floor(y / CHECKER_SQUARE)) % 2 ? CHECKER_LIGHT : CHECKER_DARK);

const FRACTAL_VIEW = {x0: -2.2, x1: 0.8, y0: -1.2, y1: 1.2};  // the Mandelbrot set and a margin of its surroundings
const FRACTAL_MAX_ITERATIONS = 80, FRACTAL_ESCAPE = 4;          // iteration limit and squared escape radius
const FRACTAL_INSIDE = 0x0b1020, FRACTAL_RAMP = [0x1d2a5b, 0x3e63dd, 0x2fb1c9, 0xf5c518, 0xf76b15, 0xe5484d, 0xf4f6f8];
const FRACTAL_CYCLE = 16;                                       // iterations per trip through FRACTAL_RAMP
/**
 * Pure function. The Mandelbrot set as a picture: black inside, bands of blue, cyan, yellow, orange, red and white outside.
 * Big sizes make a good stress test for the picture wall.
 *
 * @example makeFractal(31, 25).colors[12 * 31 + 20] // 0x0b1020
 */
export function makeFractal(cols, rows) {
  const {x0, x1, y0, y1} = FRACTAL_VIEW, last = FRACTAL_RAMP.length - 1;
  return fromFunction(cols, rows, (px, py) => {
    const [cr, ci] = [x0 + (px + 0.5) / cols * (x1 - x0), y0 + (py + 0.5) / rows * (y1 - y0)];
    let [zr, zi, n] = [0, 0, 0];
    while (n < FRACTAL_MAX_ITERATIONS && zr * zr + zi * zi <= FRACTAL_ESCAPE) { [zr, zi] = [zr * zr - zi * zi + cr, 2 * zr * zi + ci]; n++; }
    if (n === FRACTAL_MAX_ITERATIONS) return FRACTAL_INSIDE;
    const t = (n % FRACTAL_CYCLE) / FRACTAL_CYCLE * last, low = Math.min(Math.floor(t), last - 1);
    return mixColor(FRACTAL_RAMP[low], FRACTAL_RAMP[low + 1], t - low);
  });
}

/** The built-in pictures, in menu order. */
export const PICTURES = [
  {id: "penguin", name: "Penguin", ...fromAscii(PENGUIN_HALF, PENGUIN_LEGEND, true)},
  {id: "heart", name: "Heart", ...makeHeart()},
  {id: "star", name: "Star", ...makeStar()},
  {id: "smile", name: "Smile", ...makeSmile()},
  {id: "rainbow", name: "Rainbow", ...makeRainbow()},
  {id: "checker", name: "Checkerboard", ...makeChecker()},
  {id: "fractal", name: "Fractal", ...makeFractal(40, 36)},
];
