/**
 * Tile art of the test facility (16 x 16 pixel painters in the style of textures/): a white panel that takes a gate and a dark panel
 * that does not, floor and ceiling plates, glass, a grate, a button, a launch pad, a gate bar field, emitter nodes, a case, a memo and the chamber numbers.
 * Palette (PALETTE DISCIPLINE): cool white, charcoal, steel; one accent pair: signal orange (warning, buttons) and gate cyan (fields, bridges, pads).
 * `labTileRecipes()` plugs into textures/recipes.js; `LAB_CUTOUT` and `LAB_BLEND` into textures.js; `LAB_ICON_PAINTERS` into icons.js.
 */
import {hex, mix, lighten, darken} from "../textures/color.js";
import {tones} from "../textures/core.js";

const WHITE = [214, 218, 224], WHITE_SEAM = [188, 193, 202], WHITE_HI = [230, 233, 238];
const DARK = [92, 98, 112], DARK_SEAM = [66, 71, 83], DARK_HI = [120, 126, 140];
const FLOOR = [128, 134, 146], FLOOR_SEAM = [96, 101, 113];
const ORANGE = [232, 124, 44], CYAN = [86, 206, 232], CYAN_DEEP = [34, 116, 140], YELLOW = [238, 200, 48];
const SIZE = 16, LAST = SIZE - 1, HALF = SIZE / 2;

/** Tile names whose alpha is exactly 0 or 255 (textures.js CUTOUT) and tiles that may be partly clear (BLEND). */
export const LAB_CUTOUT = ["lab_grate", "lab_gate", "corn_stalk", "corn_top", "lab_weeds_top", "lab_weeds_side"];
export const LAB_BLEND = ["lab_glass", "lab_frost", "lab_field", "lab_bridge"];

/** 3 x 5 pixel digits, row strings from the top ("#" is ink). */
const DIGITS = {
  0: ["###", "#.#", "#.#", "#.#", "###"], 1: [".#.", "##.", ".#.", ".#.", "###"], 2: ["##.", "..#", ".#.", "#..", "###"], 3: ["##.", "..#", ".#.", "..#", "##."],
  4: ["#.#", "#.#", "###", "..#", "..#"], 5: ["###", "#..", "##.", "..#", "##."], 6: [".##", "#..", "###", "#.#", "###"],
  7: ["###", "..#", ".#.", ".#.", ".#."], 8: ["###", "#.#", "###", "#.#", "###"], 9: ["###", "#.#", "###", "..#", "##."],
};

/** Command. A plate of square panels: seams every `cell` pixels, a light top-left edge on every panel and a rivet in each corner. */
function plate(t, r, base, seam, hi, cell = 8, noise = 3) {
  t.each((x, y) => {
    const n = Math.floor((r() - 0.5) * 2 * noise);
    const c = (x % cell === 0 || y % cell === 0) ? seam : (x % cell === 1 || y % cell === 1) ? hi : base;
    return [c[0] + n, c[1] + n, c[2] + n];
  });
  for (let cx = 0; cx < SIZE; cx += cell) for (let cy = 0; cy < SIZE; cy += cell) t.set(cx + cell - 2, cy + cell - 2, seam);
}

/** Command. Paints a digit centred in the middle of a plate (scale 2 so it reads from a few blocks away). */
function digit(t, n, ink) {
  const glyph = (d, ox) => DIGITS[d].forEach((row, j) => [...row].forEach((ch, i) => { if (ch === "#") t.rect(ox + i * 2 - 1, DIGIT_TOP + j * 2 - 1, 2, 2, ink); }));
  if (n < 10) glyph(n, DIGIT_LEFT);
  else { glyph(Math.floor(n / 10), DIGIT_PAIR[0]); glyph(n % 10, DIGIT_PAIR[1]); } // the Old Annex's chambers 10 to 15: two digits side by side
}
/** Where a digit's top-left pixel pair sits (x of a single digit, x of each of a pair, y of all), in tile pixels. */
const DIGIT_LEFT = 5, DIGIT_PAIR = [2, 9], DIGIT_TOP = 3;

/** Command. One-pixel frame of a square on a tile. */
function frame(t, x, y, w, h, c) {
  t.rect(x, y, w, 1, c); t.rect(x, y + h - 1, w, 1, c); t.rect(x, y, 1, h, c); t.rect(x + w - 1, y, 1, h, c);
}

/**
 * Query. Painters for every tile of the lab blocks: tile name -> (tile, colour, rng, name) painter.
 * @returns {Record<string, Function>}
 */
export function labTileRecipes() {
  const out = {
    lab_panel_white: (t, c, r) => plate(t, r, WHITE, WHITE_SEAM, WHITE_HI),
    lab_panel_dark: (t, c, r) => plate(t, r, DARK, DARK_SEAM, DARK_HI),
    lab_floor: (t, c, r) => plate(t, r, FLOOR, FLOOR_SEAM, mix(FLOOR, WHITE, 0.18), 8, 4),
    lab_floor_white: (t, c, r) => plate(t, r, [196, 202, 210], WHITE_SEAM, WHITE_HI, 8, 3),
    lab_ceiling: (t, c, r) => plate(t, r, [150, 156, 168], [118, 124, 136], [172, 178, 190], 8, 2),
    lab_light: t => {
      t.fill([168, 174, 184]);
      t.rect(2, 2, 12, 12, [255, 246, 214]); t.rect(3, 3, 10, 10, [255, 252, 236]);
      frame(t, 2, 2, 12, 12, [214, 220, 228]);
    },
    lab_hazard: t => t.each((x, y) => (((x + y) >> 2) & 1 ? [30, 32, 36] : YELLOW)),
    lab_glass: t => {
      t.fill([176, 206, 226], 70);
      frame(t, 0, 0, SIZE, SIZE, [118, 130, 148]); frame(t, 1, 1, SIZE - 2, SIZE - 2, [150, 172, 192]);
      for (let i = 0; i < 5; i++) t.set(3 + i, 12 - i, [236, 246, 255], 140);
    },
    lab_frost: (t, c, r) => {
      t.each(() => { const n = Math.floor(r() * 18); return [206 + n, 220 + n, 232 + n, 196]; });
      frame(t, 0, 0, SIZE, SIZE, [118, 130, 148]);
    },
    lab_grate: t => {
      for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
        const bar = x % 4 === 0 || y % 4 === 0;
        if (bar) t.set(x, y, x % 4 === 0 && y % 4 === 0 ? DARK_HI : [76, 82, 94]); else t.set(x, y, [0, 0, 0], 0);
      }
    },
    lab_button_top: (t, c, r) => { t.fill(DARK); frame(t, 1, 1, 14, 14, DARK_SEAM); t.rect(3, 3, 10, 10, ORANGE); t.rect(4, 4, 8, 8, lighten(ORANGE, 0.25)); frame(t, 3, 3, 10, 10, darken(ORANGE, 0.3)); },
    lab_button_down_top: (t, c, r) => { t.fill(DARK); frame(t, 1, 1, 14, 14, DARK_SEAM); t.rect(3, 3, 10, 10, [66, 190, 110]); t.rect(4, 4, 8, 8, [112, 226, 150]); frame(t, 3, 3, 10, 10, [34, 110, 66]); },
    lab_pad_top: t => {
      t.fill([40, 46, 56]); frame(t, 0, 0, SIZE, SIZE, CYAN_DEEP);
      frame(t, 2, 2, SIZE - 4, SIZE - 4, CYAN_DEEP); // no arrow here: each pad draws its own, turned along its throw (padmarks.js)
    },
    lab_gate: t => { // bars of light: clear gaps between the bars (cutout, alpha 0 or 255)
      const BAR_STEP = 4, RAIL_ROWS = 2;
      for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
        const rail = y < RAIL_ROWS || y >= SIZE - RAIL_ROWS, bar = x % BAR_STEP === 1 || x % BAR_STEP === 2;
        if (rail) t.set(x, y, DARK_SEAM); else if (bar) t.set(x, y, x % BAR_STEP === 1 ? CYAN_DEEP : CYAN); else t.set(x, y, [0, 0, 0], 0);
      }
    },
    lab_node_side: t => { plate(t, () => 0.5, DARK, DARK_SEAM, DARK_HI, 16, 0); t.rect(6, 6, 4, 4, CYAN); t.rect(7, 7, 2, 2, [220, 250, 255]); },
    lab_node_top: t => { plate(t, () => 0.5, DARK, DARK_SEAM, DARK_HI, 16, 0); frame(t, 4, 4, 8, 8, CYAN_DEEP); },
    lab_hatch: t => { plate(t, () => 0.5, [150, 156, 168], [118, 124, 136], [172, 178, 190], 16, 0); t.rect(3, 3, 10, 10, [30, 33, 40]); frame(t, 3, 3, 10, 10, ORANGE); },
    lab_case_top: t => {
      t.fill([188, 214, 232]); frame(t, 0, 0, SIZE, SIZE, [118, 130, 148]);
      t.rect(3, 6, 9, 3, [70, 76, 90]); t.rect(3, 9, 3, 3, [70, 76, 90]); t.rect(10, 6, 3, 2, ORANGE); t.rect(12, 7, 2, 1, CYAN);
    },
    lab_case_side: (t, c, r) => plate(t, r, WHITE, WHITE_SEAM, WHITE_HI, 16, 2),
    lab_memo: t => { t.fill([232, 226, 206]); for (let y = 3; y < 14; y += 3) t.rect(3, y, 10, 1, [150, 144, 128]); t.rect(3, 2, 5, 1, ORANGE); },
    lab_lift: t => {
      t.fill([58, 64, 76]); frame(t, 0, 0, SIZE, SIZE, YELLOW); frame(t, 1, 1, SIZE - 2, SIZE - 2, [30, 32, 36]);
      for (let i = 3; i < 13; i += 3) { t.set(i, 8, CYAN); t.set(i + 1, 7, CYAN); t.set(i + 1, 9, CYAN); }
    },
    lab_field: t => {
      t.fill(CYAN, 38);
      for (let y = 0; y < SIZE; y += 4) t.rect(0, y, SIZE, 1, CYAN, 120);
      for (let x = 0; x < SIZE; x += 4) t.rect(x, 0, 1, SIZE, CYAN, 120);
    },
    lab_bridge: t => {
      t.fill(CYAN, 120);
      t.rect(0, 0, SIZE, 2, [214, 246, 255], 220); t.rect(0, SIZE - 2, SIZE, 2, [214, 246, 255], 220);
      for (let i = 2; i < SIZE - 2; i += 4) t.rect(i, 2, 1, SIZE - 4, [214, 246, 255], 170);
    },
    lab_cube_side: t => {
      t.fill([74, 80, 94]); frame(t, 0, 0, SIZE, SIZE, DARK_SEAM); frame(t, 1, 1, SIZE - 2, SIZE - 2, DARK_HI);
      t.rect(HALF - 1, 3, 2, SIZE - 6, DARK_SEAM); t.rect(3, HALF - 1, SIZE - 6, 2, DARK_SEAM);
      for (const [x, y] of [[2, 2], [12, 2], [2, 12], [12, 12]]) t.rect(x, y, 2, 2, ORANGE);
    },
    lab_cube_top: t => {
      t.fill([74, 80, 94]); frame(t, 0, 0, SIZE, SIZE, DARK_SEAM); frame(t, 1, 1, SIZE - 2, SIZE - 2, DARK_HI);
      t.rect(5, 5, 6, 6, ORANGE); t.rect(6, 6, 4, 4, lighten(ORANGE, 0.3));
    },
    lab_lift_side: (t, c, r) => plate(t, r, DARK, DARK_SEAM, DARK_HI, 16, 2),
    corn_stalk: cornStalk,
    corn_top: cornTop,
    lab_weeds_top: (t, c, r) => weeds(t, r, WEED_TOP_COVER),
    lab_weeds_side: (t, c, r) => weeds(t, r, WEED_SIDE_COVER),
  };
  for (let n = 1; n <= NUMBER_COUNT; n++) {
    const paint = (t, c, r) => { plate(t, r, WHITE, WHITE_SEAM, WHITE_HI, 16, 1); digit(t, n, ORANGE); };
    out[`lab_num_${n}`] = paint;
    out[`lab_num_${n}${MIRROR_SUFFIX}`] = (t, c, r) => { paint(t, c, r); t.mirrorX(); };
  }
  for (let p = 1; p <= PLAYER_SIGNS; p++) {
    const paint = (t, c, r) => { plate(t, r, WHITE, WHITE_SEAM, WHITE_HI, 16, 1); figures(t, p, ORANGE); };
    out[`lab_players_${p}`] = paint;
    out[`lab_players_${p}${MIRROR_SUFFIX}`] = (t, c, r) => { paint(t, c, r); t.mirrorX(); };
  }
  return out;
}

/** Name suffix of a digit tile drawn mirrored, for the block faces whose texture runs right to left (see blockdefs.js, Pixmap.mirrorX). */
export const MIRROR_SUFFIX = "_m";
/** Chamber signs: lab_num_1 .. lab_num_24 (nine upstairs, six in the Old Annex, nine in the co-op wing). */
export const NUMBER_COUNT = 24;

/** Icon painters: icon kind -> (pixmap, icon hint). The Gate Emitter: a white body, a dark grip and two gate-coloured lamps on the muzzle. */
export const LAB_ICON_PAINTERS = {
  /** Command. Paints the Gate Emitter icon into the pixmap `p` (16 x 16) with the lamp colours `ic.c1` and `ic.c2`. */
  lab_emitter(p, ic) {
    const a = hex(ic.c1), b = hex(ic.c2);
    p.rect(3, 5, 9, 5, WHITE); p.rect(3, 5, 9, 1, WHITE_HI); p.rect(3, 9, 9, 1, WHITE_SEAM);
    p.rect(11, 6, 3, 3, DARK); p.rect(13, 6, 1, 1, a); p.rect(13, 8, 1, 1, b);
    p.rect(5, 10, 3, 4, DARK); p.rect(5, 10, 3, 1, DARK_HI);
    p.rect(4, 6, 3, 1, a); p.rect(7, 6, 3, 1, b);
  },
};

/** Corn and weeds: leaf greens, the stalk's paler green, the tassel's straw, the cob's husk; a tone ramp darkest..light. */
const CORN_LEAF = [86, 150, 58], CORN_STALK = [128, 170, 84], TASSEL = [214, 186, 104], HUSK = [170, 196, 112], SILK = [196, 132, 70];
const WEED = [78, 140, 52], TONES = [-0.45, -0.2, 0, 0.25];
/** Share of the pixels a weed mat covers on its top and on its sides (the gaps are clear, so the mat reads as plants, not as a block). */
const WEED_TOP_COVER = 0.8, WEED_SIDE_COVER = 0.62;

/** Command. The lower half of a corn plant: a two-pixel stalk up the middle, long leaves arching out and drooping at their tips. */
function cornStalk(t) {
  const stalk = tones(CORN_STALK, TONES), leaf = tones(CORN_LEAF, TONES);
  for (let y = 0; y < SIZE; y++) { t.set(7, y, stalk[1]); t.set(8, y, y % 5 === 0 ? stalk[0] : stalk[2]); }
  // each leaf: starts at the stalk at row y0, runs out to one side, rising then drooping
  for (const [y0, side, len] of [[12, -1, 7], [9, 1, 7], [5, -1, 6], [2, 1, 6]]) {
    for (let i = 1; i <= len; i++) {
      const x = side < 0 ? 7 - i : 8 + i, y = y0 - Math.round(Math.sin(i / len * Math.PI) * 2) + (i > len - 2 ? 1 : 0);
      if (x >= 0 && x < SIZE && y >= 0 && y < SIZE) { t.set(x, y, leaf[i % 3 === 0 ? 3 : 2]); if (y + 1 < SIZE && i < len - 1) t.set(x, y + 1, leaf[1]); }
    }
  }
}

/** Command. The top of a corn plant: the stalk ends in a spray of straw tassels; a cob in a pale husk leans off the stalk with a tuft of silk. */
function cornTop(t) {
  const stalk = tones(CORN_STALK, TONES), leaf = tones(CORN_LEAF, TONES), tassel = tones(TASSEL, TONES), husk = tones(HUSK, TONES);
  const TASSEL_FROM = 5;
  for (let y = TASSEL_FROM; y < SIZE; y++) { t.set(7, y, stalk[1]); t.set(8, y, stalk[2]); }
  for (const [dx, h] of [[-3, 3], [-1, 5], [0, 6], [2, 4], [4, 3]]) for (let k = 0; k < h; k++) t.set(7 + dx + (k > 2 ? Math.sign(dx) : 0), TASSEL_FROM - k, tassel[k % 2 ? 3 : 2]);
  for (let k = 0; k < 5; k++) { t.set(9 + (k >> 1), 9 + k, husk[2]); t.set(10 + (k >> 1), 9 + k, husk[k % 2 ? 1 : 3]); } // the cob, leaning out
  t.set(11, 8, SILK); t.set(12, 7, SILK);
  for (const [y0, side, len] of [[13, -1, 6], [10, -1, 4]]) for (let i = 1; i <= len; i++) t.set(7 - i, y0 - Math.round(Math.sin(i / len * Math.PI) * 2), leaf[i % 3 === 0 ? 3 : 2]);
}

/** Command. A tangle of weed blades: short vertical strokes of four greens over `cover` of the tile, the rest left clear. */
function weeds(t, r, cover) {
  const sh = tones(WEED, TONES), BLADE_MAX = 4;
  for (let x = 0; x < SIZE; x++) for (let y = 0; y < SIZE; y++) {
    if (r() > cover) continue;
    const len = 1 + Math.floor(r() * BLADE_MAX), c = sh[Math.floor(r() * sh.length)];
    for (let k = 0; k < len && y + k < SIZE; k++) t.set(x, (y + k) % SIZE, c);
  }
}

/** Players signs: lab_players_1 .. lab_players_3 (blockdefs.js MOST_PLAYERS). */
const PLAYER_SIGNS = 3;

/** Command. Paints `count` little standing figures (a head and a body, 3 px wide) side by side in the middle of a sign. */
function figures(t, count, ink) {
  const FIG_W = 3, GAP = 1, total = count * FIG_W + (count - 1) * GAP, x0 = Math.floor((SIZE - total) / 2), HEAD_Y = 4, BODY_Y = 7, BODY_H = 5;
  for (let i = 0; i < count; i++) {
    const x = x0 + i * (FIG_W + GAP);
    t.rect(x + 1, HEAD_Y, 1, 2, ink); t.rect(x, HEAD_Y + 1, FIG_W, 1, ink); // a round-ish head
    t.rect(x, BODY_Y, FIG_W, BODY_H - 2, ink); t.rect(x, BODY_Y + BODY_H - 2, 1, 2, ink); t.rect(x + 2, BODY_Y + BODY_H - 2, 1, 2, ink); // body and legs
  }
}
