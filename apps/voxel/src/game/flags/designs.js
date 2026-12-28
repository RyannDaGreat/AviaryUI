/**
 * Flag designs (plan A11; owner msg 165: "Maybe have, like, an American flag, but also a trans flag or a gay flag or whatever, blowing in the
 * wind"): real flags drawn as pixel art, one pixel per cell of a w x h grid in the flag's true proportions. Each design is a pure painter
 * `paint(x, y)` -> "#rrggbb" (x from the hoist, y from the top). The cloth renderer (cloth.js) packs them into one texture; the item icons
 * (icon.js) shrink them onto a pole.
 *
 * `dyes` are the dyes a loom needs to make the flag (white is the fluff itself); `size` is the hoist height in blocks (the length follows the
 * proportions).
 */

/** Hoist height of a flag in blocks: one block, so a flag reads from a distance and its pole top carries it. */
export const HOIST_BLOCKS = 1;

/**
 * Pure function. A painter of equal or weighted horizontal stripes, top to bottom.
 *
 * @param {string[]} colours - stripe colours, top first
 * @param {number[]} [weights] - relative stripe heights (equal when left out)
 * @returns {(x: number, y: number, w: number, h: number) => string}
 *
 * @example stripesH(["#000000", "#ffffff"])(0, 0, 10, 4) // "#000000"
 * @example stripesH(["#000000", "#ffffff"])(0, 3, 10, 4) // "#ffffff"
 * @example stripesH(["#d60270", "#9b4f96", "#0038a8"], [2, 1, 2])(0, 9, 30, 20) // "#9b4f96" (the bisexual flag's middle band)
 */
export function stripesH(colours, weights = colours.map(() => 1)) {
  const total = weights.reduce((a, b) => a + b, 0);
  return (x, y, w, h) => {
    const at = (y + 0.5) / h * total;
    let edge = 0;
    for (let i = 0; i < colours.length; i++) { edge += weights[i]; if (at < edge) return colours[i]; }
    return colours[colours.length - 1];
  };
}

/**
 * Pure function. A painter of equal vertical stripes, hoist first.
 *
 * @example stripesV(["#002654", "#ffffff", "#ef4135"])(29, 5, 30, 20) // "#ef4135" (the fly third of the French flag)
 */
export function stripesV(colours) {
  return (x, y, w) => colours[Math.min(colours.length - 1, Math.floor((x + 0.5) / w * colours.length))];
}

/**
 * Pure function. Whether pixel (x, y) of a pixel art stencil (rows of "X" and ".") centred at (cx, cy) is set.
 *
 * @example inStencil(["X.", ".X"], 0, 0, 0, 0) // true
 * @example inStencil(["X.", ".X"], 1, 0, 0, 0) // false
 */
export function inStencil(rows, x, y, x0, y0) {
  const r = rows[y - y0];
  return !!r && x - x0 >= 0 && r[x - x0] === "X";
}

/** A maple leaf, 13 x 12 (the Canadian flag's middle). */
const MAPLE = [
  "......X......",
  ".....XXX.....",
  "..X..XXX..X..",
  "..XXXXXXXXX..",
  "X.XXXXXXXXX.X",
  "XXXXXXXXXXXXX",
  ".XXXXXXXXXXX.",
  "..XXXXXXXXX..",
  ".XXXXXXXXXXX.",
  "....XXXXX....",
  "......X......",
  "......X......",
];

const WHITE = "#ffffff";
const US_RED = "#b22234", US_BLUE = "#3c3b6e";
/** US flag: 13 stripes of 3 px; the canton covers 7 stripes and 0.4 of the length; 9 rows of stars, 6 and 5 by turns (50). */
const US_W = 74, US_H = 39, US_CANTON = [30, 21], US_STAR_ROWS = 9, US_STAR_STEP = 5;

/** Pure function. The US flag. @example usFlag(0, 0) // "#3c3b6e" (canton) */
function usFlag(x, y) {
  if (x < US_CANTON[0] && y < US_CANTON[1]) {
    const row = (y - 2) / 2;
    if (Number.isInteger(row) && row >= 0 && row < US_STAR_ROWS) {
      const first = row % 2 ? 5 : 2, k = (x - first) / US_STAR_STEP;
      if (Number.isInteger(k) && k >= 0 && k < (row % 2 ? 5 : 6)) return WHITE;
    }
    return US_BLUE;
  }
  return Math.floor(y / 3) % 2 ? WHITE : US_RED;
}

/** Pure function. The Union Flag (UK) on a 60 x 30 unit grid: white and red crosses, white saltire, red saltire counterchanged. */
function ukFlag(x, y, w, h) {
  const X = (x + 0.5) / w * 60, Y = (y + 0.5) / h * 30, dx = X - 30, dy = Y - 15;
  if (Math.abs(dx) < 3 || Math.abs(dy) < 3) return "#c8102e";
  if (Math.abs(dx) < 5 || Math.abs(dy) < 5) return WHITE;
  const s1 = (30 * X - 60 * Y) / 67.08, s2 = (30 * X + 60 * Y - 1800) / 67.08; // signed distance from each diagonal (units)
  const red1 = dx < 0 ? s1 < 0 && s1 > -2 : s1 > 0 && s1 < 2; // top left: red below the diagonal; bottom right: above
  const red2 = dx > 0 ? s2 < 0 && s2 > -2 : s2 > 0 && s2 < 2; // top right: red above; bottom left: below
  if ((red1 && Math.abs(s1) < 3) || (red2 && Math.abs(s2) < 3)) return "#c8102e";
  if (Math.abs(s1) < 3 || Math.abs(s2) < 3) return WHITE;
  return "#012169";
}

/** Pure function. A Nordic cross: field, then the cross (bars `bar` px wide, the upright `upright` px from the hoist), an optional border colour. */
const nordic = (field, cross, upright, bar, border = null, rim = 0) => (x, y, w, h) => {
  const top = (h - bar) / 2, inV = x >= upright && x < upright + bar, inH = y >= top && y < top + bar;
  if (inV || inH) return cross;
  const nearV = x >= upright - rim && x < upright + bar + rim, nearH = y >= top - rim && y < top + bar + rim;
  return border && (nearV || nearH) ? border : field;
};

/** Every design. Order is the item order; keys are block and item keys (`flag_<key>`), never change one. */
export const FLAG_DESIGNS = [
  {key: "us", name: "American Flag", w: US_W, h: US_H, paint: usFlag, dyes: ["red", "blue"]},
  {key: "rainbow", name: "Rainbow Pride Flag", w: 30, h: 18, paint: stripesH(["#e40303", "#ff8c00", "#ffed00", "#008026", "#24408e", "#732982"]), dyes: ["red", "orange", "yellow", "green", "blue", "purple"]},
  {key: "trans", name: "Trans Pride Flag", w: 30, h: 20, paint: stripesH(["#5bcefa", "#f5a9b8", WHITE, "#f5a9b8", "#5bcefa"]), dyes: ["blue", "pink"]},
  {key: "bi", name: "Bisexual Pride Flag", w: 30, h: 20, paint: stripesH(["#d60270", "#9b4f96", "#0038a8"], [2, 1, 2]), dyes: ["pink", "purple", "blue"]},
  {key: "pan", name: "Pansexual Pride Flag", w: 30, h: 21, paint: stripesH(["#ff218c", "#ffd800", "#21b1ff"]), dyes: ["pink", "yellow", "blue"]},
  {key: "nonbinary", name: "Nonbinary Pride Flag", w: 30, h: 20, paint: stripesH(["#fcf434", WHITE, "#9c59d1", "#2c2c2c"]), dyes: ["yellow", "purple", "black"]},
  {key: "lesbian", name: "Lesbian Pride Flag", w: 30, h: 20, paint: stripesH(["#d52d00", "#ff9a56", WHITE, "#d362a4", "#a30262"]), dyes: ["orange", "pink", "purple"]},
  {key: "ace", name: "Asexual Pride Flag", w: 30, h: 20, paint: stripesH(["#000000", "#a3a3a3", WHITE, "#800080"]), dyes: ["black", "purple"]},
  {key: "uk", name: "Union Flag", w: 40, h: 20, paint: ukFlag, dyes: ["red", "blue"]},
  {key: "canada", name: "Flag of Canada", w: 40, h: 20, paint: (x, y) => (x < 10 || x >= 30 || inStencil(MAPLE, x, y, 14, 4) ? "#d80621" : WHITE), dyes: ["red"]},
  {key: "japan", name: "Flag of Japan", w: 30, h: 20, paint: (x, y) => (Math.hypot(x + 0.5 - 15, y + 0.5 - 10) <= 6 ? "#bc002d" : WHITE), dyes: ["red"]},
  {key: "france", name: "Flag of France", w: 30, h: 20, paint: stripesV(["#002654", WHITE, "#ef4135"]), dyes: ["blue", "red"]},
  {key: "germany", name: "Flag of Germany", w: 30, h: 18, paint: stripesH(["#000000", "#dd0000", "#ffce00"]), dyes: ["black", "red", "yellow"]},
  {key: "italy", name: "Flag of Italy", w: 30, h: 20, paint: stripesV(["#009246", WHITE, "#ce2b37"]), dyes: ["green", "red"]},
  {key: "ukraine", name: "Flag of Ukraine", w: 30, h: 20, paint: stripesH(["#0057b7", "#ffd700"]), dyes: ["blue", "yellow"]},
  {key: "sweden", name: "Flag of Sweden", w: 32, h: 20, paint: nordic("#006aa7", "#fecc02", 10, 4), dyes: ["blue", "yellow"]},
  {key: "norway", name: "Flag of Norway", w: 44, h: 32, paint: nordic("#ba0c2f", "#00205b", 14, 4, WHITE, 2), dyes: ["red", "blue"]},
  {key: "mexico", name: "Flag of Mexico", w: 35, h: 20, paint: (x, y, w, h) => {
    const dx = x + 0.5 - w / 2, dy = y + 0.5 - h / 2;
    if (Math.hypot(dx / 3.2, dy / 3.6) <= 1) return dy > 2 ? "#4b8b3b" : "#8c5a2b"; // the eagle on its cactus, as a small emblem
    return stripesV(["#006847", WHITE, "#ce1126"])(x, y, w);
  }, dyes: ["green", "red"]},
  {key: "brazil", name: "Flag of Brazil", w: 30, h: 21, paint: (x, y, w, h) => {
    const dx = x + 0.5 - w / 2, dy = y + 0.5 - h / 2;
    if (Math.hypot(dx, dy) <= 5.2) return Math.abs(dy + dx * 0.25 - 0.5) < 0.7 ? WHITE : "#002776"; // the blue globe and its white band
    return Math.abs(dx) / 12.5 + Math.abs(dy) / 8 <= 1 ? "#ffdf00" : "#009c3b";
  }, dyes: ["green", "yellow", "blue"]},
  {key: "india", name: "Flag of India", w: 30, h: 20, paint: (x, y, w, h) => {
    const r = Math.hypot(x + 0.5 - w / 2, y + 0.5 - h / 2);
    if (r <= 0.8 || (r >= 2.4 && r <= 3.3)) return "#000080"; // the wheel: hub and rim
    return stripesH(["#ff9933", WHITE, "#138808"])(x, y, w, h);
  }, dyes: ["orange", "green", "blue"]},
];

/** Design index by key. */
export const FLAG_INDEX = Object.fromEntries(FLAG_DESIGNS.map((d, i) => [d.key, i]));

/**
 * Pure function. RGB bytes of a "#rrggbb" colour.
 *
 * @example rgbOf("#ff8000") // [255, 128, 0]
 */
export const rgbOf = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

/**
 * Pure function. The pixels of a design, row by row from the top, as RGBA bytes.
 *
 * @param {{w: number, h: number, paint: Function}} design
 * @returns {Uint8Array} w * h * 4 bytes
 *
 * @example flagPixels(FLAG_DESIGNS[FLAG_INDEX.japan]).length // 2400 (30 x 20 x 4)
 * @example [...flagPixels(FLAG_DESIGNS[FLAG_INDEX.japan]).slice(0, 4)] // [255, 255, 255, 255] (the white corner)
 */
export function flagPixels(design) {
  const {w, h, paint} = design, out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.set([...rgbOf(paint(x, y, w, h)), 255], (y * w + x) * 4);
  return out;
}

/**
 * Pure function. The size of a design's cloth in blocks: [length, hoist height].
 *
 * @example clothSize(FLAG_DESIGNS[FLAG_INDEX.us]) // [~1.897, 1]
 * @example clothSize(FLAG_DESIGNS[FLAG_INDEX.japan]) // [1.5, 1]
 */
export const clothSize = design => [HOIST_BLOCKS * design.w / design.h, HOIST_BLOCKS];
