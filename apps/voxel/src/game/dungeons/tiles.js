/**
 * Tile art of the dungeons (16 x 16 painters in the style of textures/). Every kind's tiles are painted from its own palette (kinds.js), so
 * the same painter gives a jade-and-gold temple wall, a lapis-banded tomb wall or a verdigris crypt wall (PALETTE DISCIPLINE).
 *
 * Readability rule (agents/plans/dungeons.md section 2): the floor is a grid of four small tiles; a trap plate is ONE big tile with a raised
 * rim and a sunken sign, cracked floor shows dark cracks across, a spike trap shows nine holes. A player who looks can always tell them apart.
 * Each kind has its own sign in its carved frieze (original, stepped, no round things): a square spiral (vine), a sun over steps (sand),
 * a barred door (crypt), a gear (anvil), a stepped wave (wind), an eight-point star (frost).
 *
 * `dungeonTileRecipes()` plugs into textures/recipes.js; DUNGEON_CUTOUT and DUNGEON_BLEND into textures.js; RELIC sprites are in icons.js.
 */
import {mix, lighten, darken} from "../textures/color.js";
import {KINDS} from "./kinds.js";
import {CHESTS} from "./blockdefs.js";

const N = 16, LAST = N - 1;
const BONE = [222, 214, 190], BONE_SHADE = [168, 158, 132], BONE_DARK = [96, 88, 70];
const IRON = [92, 96, 104], IRON_DARK = [52, 54, 60], IRON_HI = [150, 154, 162], STEEL = [190, 194, 202], STEEL_EDGE = [240, 244, 250];
const GOLD = [224, 176, 64], GOLD_HI = [255, 226, 130], GOLD_DARK = [150, 106, 34];
const WOOD = [112, 80, 48], WOOD_DARK = [70, 48, 28], WOOD_HI = [140, 104, 64];
const LEAF = [74, 132, 56], LEAF_DARK = [44, 86, 36], LEAF_HI = [118, 170, 78], ROOT = [80, 62, 40], ROOT_DARK = [48, 36, 24];
const BURLAP = [168, 138, 90], BURLAP_DARK = [124, 98, 60];
const RUST = [140, 84, 52];
const ICE = [176, 214, 240], ICE_HI = [236, 248, 255], ICE_DARK = [112, 160, 204];
const CLEAR = [0, 0, 0];

/** Tiles whose alpha is exactly 0 or 255, and tiles that may be partly clear. */
export const DUNGEON_CUTOUT = ["dg_spikes", "dg_bones", "dg_bones_side", "dg_vine", "dg_case_glass", "dg_icicle"];
export const DUNGEON_BLEND = [];

/** Pure function. Adds n to each channel. @example nudge([10, 20, 30], 5) // [15, 25, 35] */
const nudge = (c, n) => [c[0] + n, c[1] + n, c[2] + n];

/** Command. Fills with a colour and per-pixel grain of +-amp. */
function grain(t, r, c, amp) { t.each(() => nudge(c, (r() - 0.5) * 2 * amp)); }

/** Command. Clears every pixel (for cutout tiles). */
const clear = t => t.fill(CLEAR, 0);

/**
 * Command. Ashlar: rows of blocks `bw` wide and `bh` high, every other row shifted by half a block; mortar lines in `mortar`, a light top-left
 * edge and a dark bottom-right edge on each block, a tone per block and grain. Moss creeps up from the bottom of some blocks when `moss` is given.
 */
function ashlar(t, r, base, mortar, {bw = 8, bh = 8, tone = 10, amp = 5, moss = null} = {}) {
  const tones = Array.from({length: 64}, () => (r() - 0.5) * 2 * tone);
  t.each((x, y) => {
    const row = Math.floor(y / bh), shift = row % 2 ? bw / 2 : 0, bx = Math.floor((x + shift) / bw), lx = (x + shift) % bw, ly = y % bh;
    if (lx === 0 || ly === 0) return mortar;
    const c = nudge(base, tones[(row * 7 + bx * 3) % 64] + (r() - 0.5) * 2 * amp);
    if (ly === 1 || lx === 1) return lighten(c, 0.12);
    if (ly === bh - 1 || lx === bw - 1) return darken(c, 0.14);
    return c;
  });
  if (moss) for (let x = 0; x < N; x++) {
    const h = Math.floor(r() * r() * 5);
    for (let k = 0; k < h; k++) { const y = (x % 2 ? 7 : LAST) - k; if (y > 0) t.set(x, y, mix(moss, darken(moss, 0.3), r() * 0.6)); }
  }
}

/** Command. A 2 x 2 grid of floor tiles: grout, a tone per tile, a worn lighter middle, grain and a few hairline cracks. */
function floorGrid(t, r, base, grout) {
  const tones = [0, 1, 2, 3].map(() => (r() - 0.5) * 16);
  t.each((x, y) => {
    const lx = x % 8, ly = y % 8;
    if (lx === 0 || ly === 0) return grout;
    const worn = (lx > 2 && lx < 6 && ly > 2 && ly < 6) ? 6 : 0;
    const c = nudge(base, tones[(y >> 3) * 2 + (x >> 3)] + worn + (r() - 0.5) * 8);
    return lx === 1 || ly === 1 ? lighten(c, 0.08) : lx === 7 || ly === 7 ? darken(c, 0.1) : c;
  });
  for (let i = 0; i < 2; i++) { let x = 1 + Math.floor(r() * 14), y = 1 + Math.floor(r() * 14); for (let k = 0; k < 4; k++) { t.set(x, y, darken(base, 0.35)); x += r() < 0.5 ? 1 : 0; y += 1; } }
}

/** Command. One big slab with a raised (or sunk, when `down`) rim: the trap plate's face. `mark` paints the sign in its middle. */
function slab(t, r, base, rim, down, mark) {
  grain(t, r, base, 5);
  const hi = lighten(rim, 0.3), lo = darken(rim, 0.45);
  for (let i = 0; i < N; i++) {
    t.set(i, 0, down ? lo : hi); t.set(0, i, down ? lo : hi); t.set(i, LAST, down ? hi : lo); t.set(LAST, i, down ? hi : lo);
    t.set(i, 1, down ? darken(base, 0.25) : lighten(base, 0.18)); t.set(1, i, down ? darken(base, 0.25) : lighten(base, 0.18));
  }
  for (let i = 3; i < 13; i++) { t.set(i, 3, darken(base, 0.12)); t.set(3, i, darken(base, 0.12)); t.set(i, 12, lighten(base, 0.1)); t.set(12, i, lighten(base, 0.1)); }
  mark(t);
}

/** Glyph rows (8 x 8, "#" ink, "+" inlay) of each kind's sign: original stepped shapes. */
const GLYPHS = {
  vine: ["########", "#......#", "#.####.#", "#.#++#.#", "#.#..#.#", "#.##.#.#", "#....#..", "######.."], // a square spiral
  sand: ["...++...", "..++++..", "...++...", "........", "...##...", "..####..", ".######.", "########"], // a sun over three steps
  crypt: ["..####..", ".#....#.", "#......#", "#.++++.#", "#......#", "#.++++.#", "#......#", "########"], // a barred door
  anvil: ["#.#..#.#", "########", ".#....#.", "##.++.##", "##.++.##", ".#....#.", "########", "#.#..#.#"], // a gear
  wind: ["........", "##......", "..##....", "....##..", "..++..##", "++......", "..##....", "....####"], // a stepped wave
  frost: ["...#....", "#..#..#.", ".#.#.#..", "..+++...", "###+###.", "..+++...", ".#.#.#..", "#..#..#."], // an eight-point star
  mine: ["..####..", ".##++##.", "##....##", "#..##..#", "...##...", "...##...", "...##...", "...##..."], // a pick: the head over its haft
  fort: ["#.#..#.#", "########", ".#....#.", ".#.++.#.", ".#.++.#.", ".#....#.", ".#.##.#.", "########"], // a gatehouse with its teeth
  sewer: ["########", "#.#.#.##", "#.#.#.##", "#.#.#.##", "########", "..+..+..", "..+..+..", "...++..."], // a grate with two drips
};

/** Command. Paints a glyph at (ox, oy): ink sunk (dark with a light lower-right lip), inlay in the accent colour. */
function glyph(t, rows, ox, oy, ink, lip, inlay) {
  rows.forEach((row, j) => [...row].forEach((ch, i) => {
    if (ch === "#") { t.set(ox + i, oy + j, ink); if (rows[j + 1]?.[i] !== "#") t.set(ox + i, oy + j + 1, lip); }
    else if (ch === "+") t.set(ox + i, oy + j, inlay);
  }));
}

/**
 * Query. The sixteen tile painters of one kind: name -> (tile, colour, rng) painter.
 *
 * @param {object} kind - a kinds.js KINDS row
 * @returns {Record<string, Function>}
 */
function kindRecipes(kind) {
  const P = kind.pal, s = kind.short, t = role => `dg_${s}_${role}`;
  const mortar = mix(P.dark, P.stone, 0.25), grout = mix(P.dark, P.floor, 0.35), ink = darken(P.stone, 0.42), lip = lighten(P.stone, 0.22);
  const sign = GLYPHS[kind.id];
  const smallSign = (tt, c) => { for (let j = 0; j < 8; j += 2) for (let i = 0; i < 8; i += 2) if (sign[j][i] !== "." || sign[j + 1][i + 1] !== ".") tt.set(6 + i / 2, 6 + j / 2, c); };
  return {
    [t("wall")]: (tt, c, r) => ashlar(tt, r, P.stone, mortar, {moss: P.green}),
    [t("brick")]: (tt, c, r) => ashlar(tt, r, P.brick, mortar, {bw: 8, bh: 4, tone: 14, amp: 4}),
    [t("carved")]: (tt, c, r) => {
      ashlar(tt, r, P.stone, mortar, {bw: 16, bh: 16, tone: 4});
      for (let x = 0; x < N; x++) { tt.set(x, 1, mix(P.metal, P.stone, 0.4)); tt.set(x, 14, mix(P.metal, P.stone, 0.4)); }
      glyph(tt, sign, 4, 4, ink, lip, P.accent);
    },
    [t("floor")]: (tt, c, r) => floorGrid(tt, r, P.floor, grout),
    [t("pillar")]: (tt, c, r) => {
      grain(tt, r, P.stone, 4);
      for (let y = 0; y < N; y++) for (const x of [2, 6, 10, 14]) { tt.set(x, y, darken(P.stone, 0.22)); tt.set(x + 1, y, lighten(P.stone, 0.14)); }
      for (let x = 0; x < N; x++) { tt.set(x, 0, P.metal); tt.set(x, 1, darken(P.metal, 0.3)); tt.set(x, LAST, P.metal); tt.set(x, 14, darken(P.metal, 0.3)); }
    },
    [t("pillar_top")]: (tt, c, r) => {
      grain(tt, r, P.stone, 4);
      for (let i = 0; i < N; i++) { tt.set(i, 0, P.metal); tt.set(0, i, P.metal); tt.set(i, LAST, darken(P.metal, 0.3)); tt.set(LAST, i, darken(P.metal, 0.3)); }
      tt.rect(5, 5, 6, 6, darken(P.stone, 0.15)); tt.rect(6, 6, 4, 4, P.accent);
    },
    [t("trim")]: (tt, c, r) => {
      grain(tt, r, P.metal, 6);
      for (let x = 0; x < N; x++) { tt.set(x, 0, darken(P.metal, 0.4)); tt.set(x, 1, lighten(P.metal, 0.3)); tt.set(x, 14, darken(P.metal, 0.25)); tt.set(x, LAST, darken(P.metal, 0.5)); }
      for (let x = 0; x < N; x += 4) { tt.rect(x + 1, 5, 2, 2, P.accent); tt.rect(x + 1, 9, 2, 2, P.accent); tt.set(x + 3, 7, darken(P.metal, 0.3)); tt.set(x + 3, 8, darken(P.metal, 0.3)); }
    },
    [t("lamp")]: (tt, c, r) => {
      ashlar(tt, r, P.stone, mortar, {bw: 16, bh: 16, tone: 2});
      const hot = lighten(P.glow, 0.5);
      for (let y = 3; y < 13; y++) for (let x = 3; x < 13; x++) {
        const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
        tt.set(x, y, (x === 3 || x === 12 || y === 3 || y === 12) ? darken(P.metal, 0.2) : (x + y) % 3 === 0 ? mix(P.glow, P.metal, 0.3) : mix(hot, P.glow, d / 4.5));
      }
    },
    [t("plate")]: (tt, c, r) => slab(tt, r, mix(P.floor, P.stone, 0.3), P.floor, false, m => { smallSign(m, darken(P.floor, 0.5)); }),
    [t("plate_down")]: (tt, c, r) => slab(tt, r, darken(mix(P.floor, P.stone, 0.3), 0.1), P.floor, true, m => { smallSign(m, P.accent); }),
    [t("crumble")]: (tt, c, r) => {
      floorGrid(tt, r, P.floor, grout);
      const crack = darken(P.floor, 0.6), dust = lighten(P.floor, 0.25);
      for (const [x0, y0, dx] of [[1, 2, 1], [9, 0, -1], [4, 9, 1]]) { let x = x0; for (let y = y0; y < Math.min(N, y0 + 9); y++) { tt.set(x, y, crack); tt.set(x + 1, y, darken(P.floor, 0.3)); x += r() < 0.55 ? dx : 0; x = Math.max(0, Math.min(14, x)); } }
      for (let k = 0; k < 7; k++) tt.set(Math.floor(r() * N), Math.floor(r() * N), dust);
      tt.rect(11, 11, 2, 2, crack); tt.rect(3, 13, 2, 1, crack);
    },
    [t("spikes")]: (tt, c, r) => {
      slab(tt, r, mix(P.floor, P.dark, 0.15), P.floor, false, () => {});
      for (const y of [3, 7, 11]) for (const x of [3, 7, 11]) { tt.rect(x, y, 2, 2, [20, 18, 16]); tt.set(x, y, IRON_HI); tt.set(x + 2, y + 2, lighten(P.floor, 0.2)); }
    },
    [t("dart")]: (tt, c, r) => {
      ashlar(tt, r, P.stone, mortar, {bw: 16, bh: 16, tone: 3, moss: P.green});
      for (let i = 2; i < 14; i++) { tt.set(i, 2, ink); tt.set(2, i, ink); tt.set(i, 13, lip); tt.set(13, i, lip); }
      for (const [x, y] of [[7, 4], [4, 9], [10, 9]]) { tt.rect(x, y, 2, 2, [16, 14, 12]); tt.set(x, y + 2, darken(P.stone, 0.3)); tt.set(x + 1, y + 3, darken(P.stone, 0.2)); tt.set(x - 1, y - 1, P.accent); }
    },
    [t("socket")]: (tt, c, r) => {
      grain(tt, r, P.stone, 4);
      for (let k = 0; k < 6; k++) { const v = darken(P.stone, 0.12 + k * 0.12); for (let i = k; i < N - k; i++) { tt.set(i, k, v); tt.set(k, i, v); tt.set(i, LAST - k, v); tt.set(LAST - k, i, v); } }
      tt.rect(6, 6, 4, 4, [18, 16, 14]);
      for (const [x, y] of [[7, 1], [1, 7], [14, 7], [7, 14]]) tt.set(x, y, P.accent);
    },
    [t("lever")]: (tt, c, r) => handprint(tt, r, P, mortar, false),
    [t("lever_in")]: (tt, c, r) => handprint(tt, r, P, mortar, true),
    [t("keydoor")]: (tt, c, r) => {
      grain(tt, r, darken(P.stone, 0.08), 4);
      for (let i = 0; i < N; i++) { tt.set(i, 0, lip); tt.set(0, i, lip); tt.set(i, LAST, ink); tt.set(LAST, i, ink); }
      tt.rect(4, 3, 8, 10, P.metal); tt.rect(5, 4, 6, 8, lighten(P.metal, 0.15));
      tt.rect(7, 5, 2, 3, [14, 12, 10]); tt.rect(7, 8, 2, 1, [14, 12, 10]); tt.set(7, 9, [14, 12, 10]); tt.set(8, 9, [14, 12, 10]); tt.rect(6, 8, 4, 1, [14, 12, 10]);
      for (const [x, y] of [[5, 4], [10, 4], [5, 11], [10, 11]]) tt.set(x, y, darken(P.metal, 0.4));
    },
  };
}

/** Command. A wall stone with a worn handprint (pushed in: darker, its edge in shadow). */
function handprint(t, r, P, mortar, pushed) {
  ashlar(t, r, P.stone, mortar, {bw: 16, bh: 16, tone: 2});
  const hand = pushed ? darken(P.stone, 0.32) : lighten(P.stone, 0.16), edge = pushed ? darken(P.stone, 0.5) : darken(P.stone, 0.2);
  const rows = ["..#.#.#..", "..#.#.#..", "#.#.#.#..", "#.#####..", "#######.#", ".#######.", ".######..", "..#####..", "..#####.."];
  rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === "#") t.set(4 + i, 3 + j, hand); else if (rows[j - 1]?.[i] === "#") t.set(4 + i, 3 + j, edge); }));
  if (pushed) for (let i = 0; i < N; i++) { t.set(i, 0, darken(P.stone, 0.55)); t.set(0, i, darken(P.stone, 0.55)); }
}

/**
 * Query. Painters for every dungeon tile: the sixteen of each kind and the shared ones.
 *
 * @returns {Record<string, Function>}
 */
export function dungeonTileRecipes() {
  const out = {};
  for (const kind of KINDS) Object.assign(out, kindRecipes(kind));
  const sand = KINDS.find(k => k.id === "sand").pal;
  Object.assign(out, {
    dg_spikes: (t, c, r) => {
      clear(t);
      for (const [x0, h] of [[1, 11], [5, 14], [9, 12], [13, 13]]) for (let k = 0; k < h; k++) {
        const y = LAST - 1 - k, w = k < h - 4 ? 2 : 1;
        for (let i = 0; i < w; i++) t.set(x0 + i, y, k > h - 3 ? IRON_HI : (i ? IRON_DARK : (k % 4 === 1 ? RUST : IRON)));
      }
      for (let x = 0; x < N; x++) t.set(x, LAST, IRON_DARK);
    },
    dg_bones: (t, c, r) => {
      clear(t);
      const bone = (x0, y0, dx, dy, n) => { for (let k = 0; k < n; k++) t.set(x0 + dx * k, y0 + dy * k, k === 0 || k === n - 1 ? BONE : mix(BONE, BONE_SHADE, 0.4)); t.set(x0 - dy, y0 + dx, BONE_SHADE); t.set(x0 + dx * (n - 1) + dy, y0 + dy * (n - 1) - dx, BONE_SHADE); };
      bone(2, 3, 1, 0, 7); bone(9, 6, 0, 1, 6); bone(3, 11, 1, -1, 5); bone(11, 12, 1, 0, 4); bone(6, 7, 1, 1, 3);
      t.rect(12, 2, 3, 3, BONE); t.set(12, 3, BONE_DARK); t.set(14, 3, BONE_DARK);
    },
    dg_bones_side: t => { clear(t); for (let x = 1; x < N; x += 3) t.set(x, LAST, BONE); },
    dg_skull_top: (t, c, r) => { grain(t, r, BONE, 5); for (let i = 0; i < N; i++) t.set(i, LAST, BONE_SHADE); t.line(4, 3, 9, 6, BONE_SHADE); },
    dg_skull_side: (t, c, r) => { grain(t, r, BONE, 5); for (let i = 0; i < N; i++) t.set(i, LAST, BONE_SHADE); t.rect(5, 9, 3, 2, BONE_SHADE); },
    dg_skull_face: (t, c, r) => {
      grain(t, r, BONE, 4);
      t.rect(2, 4, 4, 4, BONE_DARK); t.rect(10, 4, 4, 4, BONE_DARK); t.rect(3, 5, 2, 2, [20, 18, 14]); t.rect(11, 5, 2, 2, [20, 18, 14]);
      t.rect(7, 9, 2, 2, BONE_DARK);
      for (let x = 3; x < 13; x += 2) { t.set(x, 13, BONE_DARK); t.set(x, 14, BONE_DARK); }
    },
    dg_vine_knot: (t, c, r) => {
      grain(t, r, ROOT_DARK, 5);
      for (let k = 0; k < 7; k++) { let x = Math.floor(r() * N), y = 0; for (; y < N; y++) { t.set(x, y, k % 2 ? ROOT : lighten(ROOT, 0.15)); x = (x + (r() < 0.3 ? 1 : r() < 0.5 ? -1 : 0) + N) % N; } }
      for (let k = 0; k < 5; k++) t.set(Math.floor(r() * N), Math.floor(r() * N), LEAF);
    },
    dg_vine: (t, c, r) => {
      clear(t);
      let x = 7;
      for (let y = 0; y < N; y++) { t.set(x, y, LEAF_DARK); t.set(x + 1, y, LEAF); if (y % 3 === 1) { const s = y % 6 === 1 ? -1 : 2; t.set(x + s, y, LEAF_HI); t.set(x + s + Math.sign(s), y + 1, LEAF); t.set(x + s, y + 1, LEAF_DARK); } x += r() < 0.2 ? (r() < 0.5 ? -1 : 1) : 0; x = Math.max(4, Math.min(10, x)); }
    },
    dg_blade_hub: (t, c, r) => {
      grain(t, r, IRON, 5);
      for (let i = 0; i < N; i++) { t.set(i, 0, IRON_HI); t.set(0, i, IRON_HI); t.set(i, LAST, IRON_DARK); t.set(LAST, i, IRON_DARK); }
      t.rect(6, 6, 4, 4, IRON_DARK); t.rect(7, 7, 2, 2, IRON_HI);
      for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) t.set(x, y, IRON_HI);
    },
    dg_blade: (t, c, r) => {
      grain(t, r, STEEL, 4);
      for (let x = 0; x < N; x++) { t.set(x, LAST, STEEL_EDGE); t.set(x, 14, lighten(STEEL, 0.3)); t.set(x, 0, IRON); t.set(x, 1, IRON_DARK); }
      for (let x = 2; x < N; x += 5) t.set(x, 6, darken(STEEL, 0.2));
    },
    dg_blade_rod: (t, c, r) => { grain(t, r, IRON_DARK, 4); for (let y = 0; y < N; y += 4) t.rect(0, y, N, 1, IRON); },
    dg_gold: (t, c, r) => { grain(t, r, GOLD, 8); for (let i = 0; i < 5; i++) t.set(2 + i, 2, GOLD_HI); for (let i = 0; i < N; i++) t.set(i, LAST, GOLD_DARK); },
    dg_bag: (t, c, r) => { t.each((x, y) => ((x + y) % 2 ? BURLAP : nudge(BURLAP, -10 + (r() - 0.5) * 8))); for (let x = 0; x < N; x++) t.set(x, 4, BURLAP_DARK); },
    dg_case_glass: t => {
      clear(t);
      for (let i = 0; i < N; i++) { t.set(i, 0, GOLD_DARK); t.set(0, i, GOLD_DARK); t.set(i, LAST, GOLD_DARK); t.set(LAST, i, GOLD_DARK); }
      for (let k = 0; k < 4; k++) t.set(3 + k, 9 - k, [236, 246, 255]);
    },
    dg_case_base: (t, c, r) => { t.each((x, y) => nudge(y % 4 === 0 ? WOOD_DARK : WOOD, (r() - 0.5) * 10)); for (let x = 0; x < N; x++) t.set(x, 0, WOOD_HI); },
    dg_icicle: (t, c, r) => {
      clear(t);
      for (let y = 0; y < N; y++) {
        const half = Math.max(0, Math.round(4 * (1 - y / LAST))), x0 = 7 - half; // wide at the ceiling (row 0), a point at the bottom
        for (let x = x0; x <= 8 + half; x++) t.set(x, y, x === x0 ? ICE_HI : x === 8 + half ? ICE_DARK : (x + y) % 5 === 0 ? ICE_HI : ICE);
      }
    },
    dg_iron_plate: (t, c, r) => {
      grain(t, r, IRON_DARK, 4);
      for (let i = 0; i < N; i++) { t.set(i, 0, IRON); t.set(0, i, IRON); t.set(i, LAST, [36, 38, 42]); t.set(LAST, i, [36, 38, 42]); }
      for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) t.set(x, y, IRON_HI);
    },
    dg_grinder: (t, c, r) => { // a dark slot with a toothed ram face inside it
      grain(t, r, IRON_DARK, 4);
      t.rect(1, 1, 14, 14, [26, 26, 30]);
      t.rect(3, 2, 10, 12, IRON);
      for (let y = 3; y < 13; y += 3) for (let x = 3; x < 13; x += 2) t.set(x, y, STEEL_EDGE);
    },
    dg_grinder_ram: (t, c, r) => { // riveted iron with rows of bright teeth
      grain(t, r, IRON, 5);
      for (let y = 1; y < N; y += 4) for (let x = (y >> 2) % 2; x < N; x += 2) { t.set(x, y, STEEL_EDGE); t.set(x, y + 1, STEEL); }
      for (let i = 0; i < N; i++) { t.set(i, 0, IRON_HI); t.set(i, LAST, IRON_DARK); }
    },
    dg_vent: (t, c, r) => { // a square grille of pale bars over a dark shaft
      t.fill([20, 22, 28]); // opaque: the vent is a solid block tile (checkAlpha)
      for (let i = 0; i < N; i++) { t.set(i, 0, IRON_HI); t.set(0, i, IRON_HI); t.set(i, LAST, IRON_DARK); t.set(LAST, i, IRON_DARK); }
      for (let k = 3; k < N - 1; k += 3) for (let i = 1; i < LAST; i++) { t.set(k, i, STEEL); t.set(i, k, STEEL); }
    },
    dg_sand_slot: (t, c, r) => { grain(t, r, sand.stone, 5); t.rect(2, 6, 12, 4, sand.dark); t.rect(3, 7, 10, 2, [40, 30, 18]); for (let x = 4; x < 12; x += 3) t.set(x, 8, sand.floor); },
  });
  const chestLooks = {dg_chest_old: [WOOD, IRON], dg_chest_gilded: [darken(WOOD, 0.25), GOLD], dg_chest_relic: [[96, 100, 92], GOLD], dg_chest_key: [lighten(WOOD, 0.15), IRON]};
  for (const [key] of CHESTS) {
    const [wood, band] = chestLooks[key];
    out[`${key}_side`] = (t, c, r) => {
      t.each((x, y) => nudge(y % 5 === 0 ? darken(wood, 0.25) : wood, (r() - 0.5) * 8));
      for (let x = 0; x < N; x++) { t.set(x, 0, band); t.set(x, 6, band); t.set(x, LAST, darken(band, 0.3)); }
      for (const x of [2, 13]) for (let y = 0; y < N; y++) t.set(x, y, band);
      t.rect(7, 5, 2, 4, band); t.set(7, 7, [16, 14, 12]);
    };
    out[`${key}_top`] = (t, c, r) => {
      t.each((x, y) => nudge(x % 5 === 0 ? darken(wood, 0.25) : wood, (r() - 0.5) * 8));
      for (let y = 0; y < N; y++) { t.set(2, y, band); t.set(13, y, band); }
      for (let x = 0; x < N; x++) { t.set(x, 0, darken(band, 0.2)); t.set(x, LAST, darken(band, 0.2)); }
    };
  }
  return out;
}
