/**
 * The pixel art of a linking book: one 64 x 64 atlas per book, painted from two colours (cover leather and trim metal) and a small
 * emblem. One atlas texel is one sixteenth of a block, the game's texel scale. The same atlas covers the book in the hand, the dropped
 * and held item models, and the book on its pedestal (bookmodel.js maps the atlas onto the boxes). Pure code: no three.js, no DOM.
 */
import {hex, mix, lighten, darken} from "../textures/color.js";

export const ATLAS_SIZE = 64;
/** Atlas regions [x, y, width, height] in texels. Faces stretch their region over the face (nearest filtering). */
export const REGIONS = {
  cover_front: [0, 0, 9, 14], cover_back: [9, 0, 9, 14], endpaper: [18, 0, 9, 14],
  page_right: [27, 0, 8, 12], page_left: [35, 0, 8, 12], page_blank: [43, 0, 8, 12],
  spine: [0, 14, 14, 4], spine_cap: [14, 14, 14, 6], spine_top: [28, 14, 2, 14],
  edge_leather: [30, 14, 14, 2], page_edge: [44, 14, 14, 2], trim: [58, 14, 4, 4],
};
/** The gilt frame of the picture on the right page, in texels of the page (the picture sits inside it: bookmodel.js PANEL_RECT). */
export const FRAME_W = 8, FRAME_H = 9;
/** Emblem size in texels (square). */
export const EMBLEM_SIZE = 7;
/** Colours of the paper and its ink (the same for every book). */
const PAPER = [236, 226, 196], PAPER_SHADE = [214, 202, 170], PAPER_EDGE = [244, 236, 212], INK = [128, 104, 76];
/** Share of leather texels that grain lighter or darker. */
const GRAIN = 0.16;

/**
 * Emblems: 7 x 7 pictures, `#` trim colour, `o` a lighter trim, `.` leather. Each Age's own, so a shelf of them is told apart at a glance.
 * Ids without an entry get one picked from `SPARE` by the id's letters.
 */
export const EMBLEMS = {
  kettle: ["#.###.#", ".#####.", "###.###", "##...##", "###.###", ".#####.", "#.###.#"],
  bough: ["..###..", ".#####.", "#######", ".#####.", "...#...", "...#...", "..###.."],
  noonwatch: ["#..#..#", ".#.#.#.", "..###..", "#######", "..###..", ".#.#.#.", "#..#..#"],
  gloam: ["..###..", ".#o###.", "#######", "..###..", "...#...", "...#...", "...#..."],
  moor: ["...#...", "..###..", "..###..", ".#####.", ".#####.", "#######", "#######"],
  kilnglass: ["...#...", "..#o#..", ".#...#.", "#.....#", ".#...#.", "..#.#..", "...#..."],
  hushbell: ["...#...", "..###..", "..###..", ".#####.", ".#####.", "#######", "...#..."],
  ropeway: ["#######", "...#...", "...#...", "..###..", ".#####.", ".#.#.#.", ".#####."],
  mirrormere: ["..###..", ".#...#.", "#.....#", "#######", "#.....#", ".#...#.", "..###.."],
  saltcellar: ["...#...", "..#o#..", ".#ooo#.", "#######", ".#####.", "..###..", "...#..."],
  home: ["...#...", "..###..", ".#####.", "#######", ".#...#.", ".#.#.#.", ".#####."],
  moon: ["..###..", ".#.....", "#......", "#......", "#......", ".#.....", "..###.."],
  garden: ["..#.#..", ".#####.", "..#o#..", "...#...", "#..#..#", ".#####.", "...#..."],
  tide: ["#.....#", ".#...#.", "..###..", "#.....#", ".#...#.", "..###..", "#.....#"],
  ember: ["...#...", "..##...", ".####..", ".#o##..", "#####.#", "#######", ".#####."],
  frost: ["#..#..#", ".#.#.#.", "..###..", "#######", "..###..", ".#.#.#.", "#..#..#"],
  lowtide: ["#.....#", ".#...#.", "#######", "#.....#", ".#...#.", "#######", "#.....#"],
  amateria: ["...#...", "..###..", ".#####.", "..###..", ".#####.", "#######", "..#.#.."],
  undermere: ["...#...", "...#...", "..###..", "..#.#..", "..###..", "...#...", "...#..."],
  // the takeable books (tomes/): a hammer and a ring for recipes, a lit bulb for tips, a moon over a line for lore
  recipes: ["..###..", ".#####.", "..###..", "...#...", "...#...", "..###..", ".#####."],
  tips: ["..###..", ".#o#o#.", ".#ooo#.", "..###..", "..#.#..", "...#...", "..###.."],
  lore: [".###...", "##.....", "##..#..", "##.###.", "##..#..", ".###...", "#######"],
};
const SPARE = ["...#...|..###..|.#####.|#######|.#####.|..###..|...#...", "#.....#|.#...#.|..#.#..|...#...|..#.#..|.#...#.|#.....#", "..###..|.#...#.|#.###.#|#.#.#.#|#.###.#|.#...#.|..###.."];

/**
 * Pure function. The emblem rows of a book id.
 *
 * @param {string} id - Age id, "home", a cube world id
 * @returns {string[]} seven strings of seven characters
 *
 * @example emblemOf("bough")[0] // "..###.."
 * @example emblemOf("some_new_age").length // 7
 */
export function emblemOf(id) {
  if (EMBLEMS[id]) return EMBLEMS[id];
  const sum = [...id].reduce((s, c) => s + c.charCodeAt(0), 0);
  return SPARE[sum % SPARE.length].split("|");
}

/** Pure function. A small deterministic random generator (mulberry32) from a string. @example makeNoise("a")() === makeNoise("a")() // true */
export function makeNoise(text) {
  let s = [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Command. A tiny RGBA canvas over one array, clipped to its bounds. */
class Pix {
  constructor(data, w) { this.d = data; this.w = w; }
  set(x, y, c) { if (x < 0 || y < 0 || x >= this.w || y >= ATLAS_SIZE) return; const i = (y * this.w + x) * 4; this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = 255; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
}

/**
 * Pure function. The palette of a book from its two colours.
 *
 * @param {string} cover - "#rrggbb" leather
 * @param {string} trim - "#rrggbb" metal
 * @returns {{leather: number[], dark: number[], light: number[], trim: number[], trimLight: number[], trimDark: number[]}}
 *
 * @example bookPalette("#2f8a86", "#d29a46").trim // [210, 154, 70]
 */
export function bookPalette(cover, trim) {
  const leather = hex(cover), metal = hex(trim);
  return {leather, dark: darken(leather, 0.4), light: lighten(leather, 0.22), trim: metal, trimLight: lighten(metal, 0.5), trimDark: darken(metal, 0.35)};
}

/** Command. A leather panel with grain, and a one texel bevel (light top and left, dark bottom and right). */
function leather(p, [x, y, w, h], pal, noise) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const n = noise(); p.set(x + i, y + j, n < GRAIN ? pal.dark : n > 1 - GRAIN ? pal.light : pal.leather); }
  p.rect(x, y, w, 1, pal.light); p.rect(x, y, 1, h, pal.light); p.rect(x, y + h - 1, w, 1, pal.dark); p.rect(x + w - 1, y, 1, h, pal.dark);
}

/** Command. Paper with its edge shade, and `lines` ink lines at the given rows (a row is a text line of 1 to the width). */
function paper(p, [x, y, w, h], rows) {
  p.rect(x, y, w, h, PAPER);
  p.rect(x, y + h - 1, w, 1, PAPER_SHADE); p.rect(x + w - 1, y, 1, h, PAPER_SHADE);
  for (const [row, len] of rows) p.rect(x + 1, y + row, Math.min(len, w - 2), 1, INK);
}

/**
 * Pure function (near-pure: allocates). Paints the atlas of one book.
 *
 * @param {{id: string, cover: string, trim: string}} art - book id (picks the emblem and the grain), leather and metal colours
 * @returns {Uint8Array} 64 x 64 RGBA, row 0 at the top
 *
 * @example paintBookAtlas({id: "kettle", cover: "#2f8a86", trim: "#d29a46"}).length // 16384
 * @example paintBookAtlas({id: "kettle", cover: "#2f8a86", trim: "#d29a46"})[3] // 255: the first texel is opaque (cover_front)
 */
export function paintBookAtlas({id, cover, trim}) {
  const data = new Uint8Array(ATLAS_SIZE * ATLAS_SIZE * 4), p = new Pix(data, ATLAS_SIZE), pal = bookPalette(cover, trim), noise = makeNoise(`${id}:${cover}`);
  const R = REGIONS;
  // front cover: leather, bracket corners, the emblem over a title bar
  leather(p, R.cover_front, pal, noise);
  const [fx, fy, fw, fh] = R.cover_front;
  for (const [cx, cy, dx, dy] of [[1, 1, 1, 1], [fw - 2, 1, -1, 1], [1, fh - 2, 1, -1], [fw - 2, fh - 2, -1, -1]]) {
    p.set(fx + cx, fy + cy, pal.trim); p.set(fx + cx + dx, fy + cy, pal.trim); p.set(fx + cx, fy + cy + dy, pal.trim);
  }
  emblemOf(id).forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== ".") p.set(fx + 1 + i, fy + 3 + j, ch === "o" ? pal.trimLight : pal.trim); }));
  p.rect(fx + 2, fy + 11, 5, 1, pal.trim); p.rect(fx + 3, fy + 12, 3, 1, pal.trimDark);
  // back cover: plain leather with four studs
  leather(p, R.cover_back, pal, noise);
  const [bx, by, bw, bh] = R.cover_back;
  for (const [cx, cy] of [[2, 2], [bw - 3, 2], [2, bh - 3], [bw - 3, bh - 3]]) p.set(bx + cx, by + cy, pal.trimLight);
  // the inside of a cover: paper with a leather rim
  p.rect(...R.endpaper, pal.dark);
  const [ex, ey, ew, eh] = R.endpaper;
  p.rect(ex + 1, ey + 1, ew - 2, eh - 2, PAPER_SHADE);
  // pages: the right page has the gilt frame the picture sits in and a name bar under it, the left page the Age's emblem over lines of text
  paper(p, R.page_right, [[11, 5]]);
  const [rx, ry] = R.page_right;
  p.rect(rx, ry, FRAME_W, FRAME_H, pal.dark); p.rect(rx, ry, FRAME_W, 1, pal.trim); p.rect(rx, ry + FRAME_H - 1, FRAME_W, 1, pal.trimDark);
  p.rect(rx, ry, 1, FRAME_H, pal.trim); p.rect(rx + FRAME_W - 1, ry, 1, FRAME_H, pal.trimDark);
  p.rect(rx + 2, ry + FRAME_H + 1, 4, 1, pal.trim);
  paper(p, R.page_left, [[9, 6], [10, 5], [11, 4]]);
  const [lx, ly] = R.page_left;
  emblemOf(id).forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== ".") p.set(lx + 1 + i, ly + 1 + j, ch === "o" ? pal.trim : pal.trimDark); }));
  paper(p, R.page_blank, [[3, 4], [6, 5], [9, 3]]);
  // the spine: raised leather with three bands, and its dark and top strips
  const [sx, sy, sw, sh] = R.spine;
  leather(p, R.spine, pal, noise);
  for (const z of [2, 7, 11]) p.rect(sx + z, sy, 1, sh, pal.trim);
  p.rect(sx + 4, sy + 1, 2, 2, pal.trimLight);
  leather(p, R.spine_cap, pal, noise); leather(p, R.spine_top, pal, noise); leather(p, R.edge_leather, pal, noise);
  // the page edge: light, shaded, light, shaded rows read as leaves
  const [px, py, pw] = R.page_edge;
  p.rect(px, py, pw, 1, PAPER_EDGE); p.rect(px, py + 1, pw, 1, PAPER_SHADE);
  // the metal: bright top, dark bottom
  const [tx, ty, tw, th] = R.trim;
  p.rect(tx, ty, tw, th, pal.trim); p.rect(tx, ty, tw, 1, pal.trimLight); p.rect(tx, ty + th - 1, tw, 1, pal.trimDark);
  return data;
}

/** Share of the sky's height that is the far ridge's base line and the near ridge's, and how far each ridge's height wanders per column (share of the picture height). */
const FAR_RIDGE = 0.58, NEAR_RIDGE = 0.74, RIDGE_STEP = 0.06;
/** A sky whose zenith is darker than this (0..255 mean) shows stars; the disc's radius (share of the width); stars per texel. */
const DARK_SKY = 60, DISC_RADIUS = 0.11, STAR_CHANCE = 0.035;

/** Pure function. A ridge line: a random walk of `w` heights (rows), pulled back toward `base`. @example ridgeLine(makeNoise("a"), 8, 20, 0.6).length // 8 */
function ridgeLine(noise, w, h, base) {
  let y = base;
  return Array.from({length: w}, () => { y += (noise() - 0.5) * 2 * RIDGE_STEP + (base - y) * 0.15; return Math.round(y * h); });
}

/**
 * Pure function. Pixels of the small picture of an Age that glows on the right page of an open book: a sky from its zenith colour to its
 * horizon colour (with stars when it is dark), a round sun or planet in the trim colour with a halo, and a far and a near ridge of the
 * land. A `w` x `h` picture is painted for the page in the world (the live view of the Age is in the reading screen).
 *
 * @param {{cover: string, trim: string, look?: {zenith: number[], horizon: number[]}}} age - catalog entry (colours 0..1 in `look`)
 * @param {number} w
 * @param {number} h
 * @returns {Uint8Array} w * h * 4 RGBA
 *
 * @example panelPixels({cover: "#2f8a86", trim: "#d29a46"}, 8, 5).length // 160
 * @example panelPixels({cover: "#5a5a66", trim: "#e8e8f0", look: {zenith: [0, 0, 0], horizon: [0.04, 0.04, 0.06]}}, 24, 26).length // 2496
 */
export function panelPixels(age, w, h) {
  const out = new Uint8Array(w * h * 4), noise = makeNoise(age.cover), trim = hex(age.trim);
  const top = age.look?.zenith ? age.look.zenith.map(v => v * 255) : darken(hex(age.cover), 0.2), low = age.look?.horizon ? age.look.horizon.map(v => v * 255) : lighten(hex(age.cover), 0.5);
  const dark = (top[0] + top[1] + top[2]) / 3 < DARK_SKY, far = ridgeLine(noise, w, h, FAR_RIDGE), near = ridgeLine(noise, w, h, NEAR_RIDGE);
  const land = darken(mix(top, low, 0.5), 0.55), farLand = mix(land, low, 0.35), nearLand = darken(land, 0.35);
  const disc = [w * (0.25 + noise() * 0.5), h * (0.18 + noise() * 0.14)], radius = Math.max(1.2, w * DISC_RADIUS);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot(x + 0.5 - disc[0], y + 0.5 - disc[1]);
    let c = mix(top, low, y / h);
    if (dark && noise() < STAR_CHANCE) c = [235, 235, 245];
    if (d < radius * 2) c = mix(c, trim, 0.25 * (1 - d / (radius * 2)));
    if (d < radius) c = lighten(trim, 0.15 * (1 - d / radius));
    if (y >= far[x]) c = farLand;
    if (y >= near[x]) c = nearLand;
    out.set([c[0], c[1], c[2], 255], (y * w + x) * 4);
  }
  return out;
}
