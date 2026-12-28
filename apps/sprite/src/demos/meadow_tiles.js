/**
 * Demo: "Frostmere Village" - an original 16x16 top-down (3/4 view) tileset and a small scene built from it in tilemap
 * mode. A meadow with a cottage, a stream, a bridge and a pond meets a snowfield with an igloo.
 *
 * Terrain is a corner-based autotile ("dual grid"): the map is authored as a grid of CORNERS, each one terrain letter,
 * and every cell takes the tile for its 4 corner values. Grass and snow edges are overlay tiles on the "Details" layer
 * (transparent where the lower terrain shows), so one set of 14 grass edges works over both the dirt path and the
 * animated water on the "Ground" layer.
 */
import {Raster, rng} from "./draw.js";

export const meta = {id: "meadow_tiles", name: "Frostmere Village", description: "A 16x16 autotile set and a village where a meadow meets the snow."};

const TILE = 16;
const COLS = 20, ROWS = 12;
const WIDTH = COLS * TILE, HEIGHT = ROWS * TILE;
const FRAME_COUNT = 4;    // water shimmer, smoke and waddle loops are all 4 frames long
const FRAME_MS = 180;
const EDGE_REACH = 3;     // px outside a tile that edge shading looks at (bank depth 2 + its outline)
const NOISE_CELL = 8;     // px between lattice points of the periodic noise that wiggles terrain edges
const EDGE_WIGGLE = 0.3;  // noise amplitude, in units of the 0..1 corner field

// Palette as ramps, dark -> light. The key is the one-character code used by the ASCII art below.
const RAMPS = [
  ["k", "#1a1626"],                                                                                     // ink
  ["a", "#1d3b3f"], ["b", "#23574a"], ["c", "#2f7a4e"], ["d", "#4f9e4f"], ["e", "#82c25a"], ["f", "#c4e07a"],  // grass, leaves
  ["1", "#3a2433"], ["2", "#5c3439"], ["3", "#8a4f3f"], ["4", "#b87850"], ["5", "#dca878"],                  // earth, wood
  ["Q", "#2e3150"], ["R", "#4b5378"], ["T", "#7480a6"], ["Y", "#a8b6d4"], ["U", "#dce6f5"], ["W", "#ffffff"],  // stone, snow
  ["h", "#1c2a5e"], ["i", "#22488e"], ["j", "#2d70b8"], ["l", "#4fa0dc"], ["n", "#8cd2f0"],                  // water
  ["v", "#4d1f36"], ["x", "#7e2a3c"], ["z", "#b4413f"], ["Z", "#e0714a"],                                    // roof red
  ["o", "#f2a640"], ["O", "#ffe08a"],                                                                     // warm light
  ["p", "#c2477a"], ["P", "#f08cb4"],                                                                     // pink petals
  ["u", "#6a4fb3"], ["V", "#a88ee8"],                                                                     // violet petals
];
const HEX = Object.fromEntries(RAMPS);
/** Pixel value of each palette code, so art and drawing calls use numbers (fast) instead of parsing hex. */
const P = Object.fromEntries(RAMPS.map(([code]) => [code, new Raster(1, 1).set(0, 0, HEX[code]).data[0]]));

/** Pure function. x modulo m, always in 0..m-1. @example mod(-1, 16) // 15 */
const mod = (x, m) => ((x % m) + m) % m;


/** Command. Set a pixel on a tile-sized raster with wrap-around, so textures tile with no visible join. */
function wrapSet(r, x, y, code) {
  r.set(mod(x, r.w), mod(y, r.h), P[code]);
}

/** Command. Stamp ASCII art with wrap-around (see Raster.art; " " and "." are transparent). */
function wrapArt(r, x, y, rows) {
  rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== " " && ch !== ".") wrapSet(r, x + i, y + j, ch); }));
}

/** Command. Stamp ASCII art in palette codes (clipped, no wrap). */
function art(r, x, y, rows, options) {
  return r.art(x, y, rows, P, options);
}

/**
 * Near-pure function (builds its table from a seeded rng). Smooth value noise that repeats every TILE px in x and y.
 *
 * @param {number} seed
 * @returns {(x:number, y:number) => number} value in -1..1
 *
 * @example const n = periodicNoise(3); n(2, 5) === n(2 + 16, 5 - 32) // true
 */
function periodicNoise(seed) {
  const random = rng(seed), size = TILE / NOISE_CELL;
  const lattice = Array.from({length: size * size}, () => random() * 2 - 1);
  const at = (i, j) => lattice[mod(j, size) * size + mod(i, size)];
  const smooth = t => t * t * (3 - 2 * t);
  return (x, y) => {
    const gx = (x + 0.5) / NOISE_CELL, gy = (y + 0.5) / NOISE_CELL;
    const i = Math.floor(gx), j = Math.floor(gy), u = smooth(gx - i), v = smooth(gy - j);
    const top = at(i, j) * (1 - u) + at(i + 1, j) * u, bottom = at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u;
    return top * (1 - v) + bottom * v;
  };
}

/**
 * Pure function. Which pixels of a corner-autotile cell belong to the upper terrain: bilinear blend of the corner
 * values (a lone corner gives a rounded quarter, two give a band, three a rounded bite), wiggled by periodic noise.
 * Within EDGE_REACH px of a tile edge the blend is held at that edge's value, so it only depends on the edge's two
 * corners; that makes pixels up to EDGE_REACH px outside the tile come out exactly as the neighbour tile draws them
 * (the noise repeats every tile), which keeps the rim, bank and outline tileable.
 *
 * @param {number[]} corners - [topLeft, topRight, bottomLeft, bottomRight], 1 = upper terrain
 * @param {(x:number, y:number) => number} noise - periodic noise in -1..1
 * @returns {(x:number, y:number) => boolean}
 *
 * @example cornerMask([1, 1, 1, 1], () => 0)(3, 3) // true
 * @example cornerMask([1, 1, 0, 0], () => 0)(8, 1) // true (top half is upper terrain)
 * @example cornerMask([1, 1, 0, 0], () => 0)(8, 14) // false
 * @example cornerMask([1, 0, 0, 0], () => 0)(4, 4) // true (a rounded quarter in the top-left corner)
 */
function cornerMask([tl, tr, bl, br], noise) {
  const ramp = p => Math.min(1, Math.max(0, (p + 0.5 - EDGE_REACH) / (TILE - 2 * EDGE_REACH)));
  return (x, y) => {
    const u = ramp(x), v = ramp(y);
    const field = (tl * (1 - u) + tr * u) * (1 - v) + (bl * (1 - u) + br * u) * v;
    return field + EDGE_WIGGLE * noise(x, y) > 0.5;
  };
}

/**
 * Pure function. An overlay tile for a raised terrain over whatever lies below: lit top/left rim, shaded bottom/right
 * rim, an earth bank under south-facing edges and a soft outline. Transparent where the lower terrain shows.
 *
 * @param {number[]} corners - [tl, tr, bl, br], 1 = this terrain
 * @param {{texture: Raster, noise: Function, light: string, shade: string, bank: string[], outline: string}} style
 * @returns {Raster} TILE x TILE
 */
function overlayTile(corners, style) {
  const inside = cornerMask(corners, style.noise);
  // Bank code under a south-facing edge: bank[k] where the terrain is k+1 px above, or null.
  const bankCode = (x, y) => {
    if (inside(x, y)) return null;
    const k = style.bank.findIndex((_, depth) => inside(x, y - 1 - depth));
    return k < 0 ? null : style.bank[k];
  };
  const isBank = (x, y) => bankCode(x, y) !== null;
  const r = new Raster(TILE, TILE);
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    let code = null;
    if (inside(x, y)) {
      if (!inside(x, y - 1) || !inside(x - 1, y)) code = style.light;
      else if (!inside(x + 1, y) || !inside(x, y + 1)) code = style.shade;
      else { r.set(x, y, style.texture.get(x, y)); continue; }
    } else if (isBank(x, y)) code = bankCode(x, y);
    else if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inside(x + dx, y + dy) || isBank(x + dx, y + dy))) code = style.outline;
    if (code) r.set(x, y, P[code]);
  }
  return r;
}

/**
 * Near-pure function (seeded rng). Tileable grass: mid green with tufts of blades and darker hollows.
 *
 * @param {number} seed @param {number} tufts - how many blade tufts @param {boolean} clover - add tiny clover specks
 * @returns {Raster} TILE x TILE
 */
function grassTexture(seed, tufts, clover) {
  const r = new Raster(TILE, TILE).rect(0, 0, TILE, TILE, P.d), random = rng(seed);
  const pick = () => Math.floor(random() * TILE);
  for (let k = 0; k < 4; k++) { const x = pick(), y = pick(); wrapSet(r, x, y, "c"); wrapSet(r, x + 1, y, "c"); }
  const TUFTS = [["e.e", "cec"], [".e.", "ece"], ["e..", "ce."]];
  // Tufts on a jittered grid, so they never clump or leave big bare patches.
  for (let k = 0; k < tufts; k++) {
    const cellX = (k * 7) % TILE, cellY = Math.floor((k * TILE) / tufts);
    wrapArt(r, cellX + Math.floor(random() * 4), cellY + Math.floor(random() * 3), TUFTS[k % TUFTS.length]);
  }
  if (clover) { const x = pick(), y = pick(); wrapArt(r, x, y, ["ef", "ce"]); }
  return r;
}

/** Near-pure function (seeded rng). Tileable packed-earth path with pebbles. @returns {Raster} TILE x TILE */
function dirtTexture(seed) {
  const r = new Raster(TILE, TILE).rect(0, 0, TILE, TILE, P["4"]), random = rng(seed);
  const pick = () => Math.floor(random() * TILE);
  for (let k = 0; k < 7; k++) { const x = pick(), y = pick(); wrapSet(r, x, y, "3"); if (k % 2) wrapSet(r, x + 1, y, "3"); }
  for (let k = 0; k < 5; k++) wrapSet(r, pick(), pick(), "5");
  for (let k = 0; k < 2; k++) wrapArt(r, pick(), pick(), ["YT", "33"]);
  return r;
}

/** Near-pure function (seeded rng). Tileable snow with soft dimples and sparkles. @returns {Raster} TILE x TILE */
function snowTexture(seed) {
  const r = new Raster(TILE, TILE).rect(0, 0, TILE, TILE, P.U), random = rng(seed);
  const pick = () => Math.floor(random() * TILE);
  for (let k = 0; k < 4; k++) wrapArt(r, pick(), pick(), ["W..W", ".YY."]);
  for (let k = 0; k < 4; k++) wrapSet(r, pick(), pick(), "W");
  return r;
}

/**
 * Pure function. One frame of tileable water: deep blue with drifting ripple highlights. Every ripple brightens and
 * fades on its own phase, so the 4 frames loop without a jump.
 *
 * @param {number} frame - 0..FRAME_COUNT-1
 * @returns {Raster} TILE x TILE
 */
function waterTexture(frame) {
  const r = new Raster(TILE, TILE).rect(0, 0, TILE, TILE, P.j);
  const DARK = [[1, 3, 5], [9, 7, 4], [4, 12, 6], [12, 14, 3]];               // [x, y, length] deep troughs
  DARK.forEach(([x, y, n]) => { for (let i = 0; i < n; i++) wrapSet(r, x + i, y, "i"); });
  const RIPPLES = [[2, 1, 4, 0], [10, 4, 3, 1], [6, 9, 5, 2], [13, 11, 3, 3], [1, 14, 3, 1], [8, 6, 2, 3]];  // [x, y, length, phase]
  const SWAY = [0, 1, 2, 1];  // px the ripples drift right over the loop
  RIPPLES.forEach(([x, y, n, phase]) => {
    const step = (frame + phase) % FRAME_COUNT;          // 0 dim, 1 bright, 2 dim, 3 hidden
    if (step === 3) return;
    const sx = x + SWAY[frame] * (y % 2 ? 1 : -1);
    for (let i = 0; i < n; i++) wrapSet(r, sx + i, y, "l");
    if (step === 1) wrapSet(r, sx + (n >> 1), y, "n");
  });
  return r;
}

/**
 * Command. Fill a disc shaded like a ball lit from the top-left, from a ramp [dark, mid, light, highlight].
 *
 * @example shadedDisc(new Raster(9, 9), 4, 4, 4, ["b", "c", "d", "e"]) // the raster, with a lit ball drawn
 */
function shadedDisc(r, cx, cy, radius, ramp) {
  for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
    const dx = x - cx, dy = y - cy;
    if (dx * dx + dy * dy > (radius + 0.4) ** 2) continue;
    const t = (dx + dy * 1.2) / (radius * 1.5);  // -1 at the lit top-left .. +1 at the bottom-right
    const level = t > 0.3 ? 0 : t > -0.3 ? 1 : t > -0.75 ? 2 : 3;
    r.set(x, y, P[ramp[Math.min(level, ramp.length - 1)]]);
  }
  return r;
}

/** Command. Draw a one-pixel outline in `code` around every opaque shape, on transparent pixels only. */
function outline(r, code) {
  const src = r.clone();
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
    if (src.get(x, y)) continue;
    if (src.get(x + 1, y) || src.get(x - 1, y) || src.get(x, y + 1) || src.get(x, y - 1)) r.set(x, y, P[code]);
  }
  return r;
}

/** Command. Draw `code` only where the raster is still transparent (for shadows behind objects). */
function under(r, draw) {
  const shadow = new Raster(r.w, r.h);
  draw(shadow);
  for (let i = 0; i < r.data.length; i++) if (!r.data[i] && shadow.data[i]) r.data[i] = shadow.data[i];
  return r;
}

/** Pure function. A round leafy tree, 2x2 tiles: clumps of leaves, a trunk and a ground shadow. @returns {Raster} 32x32 */
function roundTree() {
  const r = new Raster(32, 32);
  const CLUMPS = [[16, 10, 10], [8, 14, 7], [24, 14, 7], [11, 6, 6], [21, 7, 6], [16, 17, 7], [10, 18, 5], [22, 18, 5]];
  CLUMPS.forEach(([cx, cy, rad]) => shadedDisc(r, cx, cy, rad, ["b", "c", "d", "e"]));
  [[9, 3], [10, 3], [8, 4], [13, 9], [5, 11], [18, 4], [19, 4], [14, 14]].forEach(([x, y]) => r.set(x, y, P.f));
  art(r, 13, 23, ["a3433a", "a3432a", ".3432.", ".3422.", "334222"]);
  outline(r, "a");
  under(r, s => s.ellipse(17, 28, 10, 2.5, P.b));
  return r;
}

/** Pure function. A snow-laden pine, 1x2 tiles. @returns {Raster} 16x32 */
function snowyPine() {
  const r = new Raster(TILE, 32);
  const TIERS = [[2, 8, 4], [7, 9, 6], [13, 10, 7], [19, 9, 7]];  // [top y, height, half width at the bottom]
  TIERS.forEach(([top, height, half]) => {
    for (let y = top; y < top + height; y++) {
      const w = Math.round(((y - top) / (height - 1)) * half) + (y > top ? 1 : 0);
      for (let x = 8 - w; x < 8 + w; x++) r.set(x, y, P[x < 7 ? "c" : x < 9 ? "c" : "b"]);
      if (w > 1) { r.set(8 - w, y, P.c); r.set(7 + w, y, P.b); }
    }
    for (let y = top; y < top + 3; y++) {               // snow cap with a ragged lower edge
      const w = Math.round(((y - top) / (height - 1)) * half) + (y > top ? 1 : 0);
      for (let x = 8 - w; x < 8 + w; x++) r.set(x, y, P[x < 8 ? "W" : "U"]);
    }
    const capRow = top + 3, w = Math.round((3 / (height - 1)) * half) + 1;
    for (let x = 8 - w; x < 8 + w; x += 2) r.set(x, capRow, P.U);
  });
  r.set(7, 1, P.W); r.set(8, 1, P.U);
  art(r, 6, 28, ["3422", "3422"]);
  outline(r, "a");
  under(r, s => s.ellipse(9, 30, 6, 1.5, P.Y));
  return r;
}

/** Pure function. A round bush with pink berries. @returns {Raster} 16x16 */
function bush() {
  const r = new Raster(TILE, TILE);
  [[8, 9, 6], [4, 10, 4], [12, 10, 4], [7, 6, 4], [10, 7, 4]].forEach(([cx, cy, rad]) => shadedDisc(r, cx, cy, rad, ["b", "c", "d", "e"]));
  [[5, 8], [11, 9], [8, 12], [9, 5]].forEach(([x, y]) => { r.set(x, y, P.P); r.set(x + 1, y + 1, P.p); });
  r.set(5, 4, P.f); r.set(6, 4, P.f);
  outline(r, "a");
  under(r, s => s.ellipse(9, 14, 7, 1.5, P.b));
  return r;
}

/** Pure function. A mossy boulder. @returns {Raster} 16x16 */
function boulder() {
  const r = new Raster(TILE, TILE);
  shadedDisc(r, 8, 9, 5.5, ["R", "T", "Y", "U"]);
  shadedDisc(r, 11, 11, 3.5, ["R", "T", "Y", "U"]);
  r.rect(2, 14, 13, 2, 0);
  art(r, 4, 3, [".edd", "edc."]);
  r.set(9, 10, P.R); r.set(10, 9, P.R); r.set(6, 11, P.T);
  outline(r, "Q");
  under(r, s => s.ellipse(9, 14, 7, 1.2, P.b));
  return r;
}

/**
 * Pure function. A clump of little flowers on stems.
 *
 * @param {string} petal - petal code @param {string} petalShade - shaded petal code @param {string} centre
 * @param {number[][]} spots - [x, y] of each flower head
 * @returns {Raster} 16x16
 */
function flowers(petal, petalShade, centre, spots) {
  const r = new Raster(TILE, TILE);
  spots.forEach(([x, y]) => art(r, x - 2, y + 1, ["..e..", ".edc.", "bcdcb", ".bcb."]));   // leafy tuft under each head
  outline(r, "b");
  spots.forEach(([x, y]) => {
    art(r, x - 1, y - 2, [".X.", "XoY", ".Y."].map(row => row.replace(/X/g, petal).replace(/Y/g, petalShade).replace(/o/g, centre)));
  });
  return r;
}

/** Pure function. An old tree stump with red-capped mushrooms. @returns {Raster} 16x16 */
function mushrooms() {
  const r = new Raster(TILE, TILE);
  art(r, 1, 4, [
    "..33333..",
    ".3555553.",
    "355444553",
    "354434453",
    "355444553",
    "2.55555.2",
    "243333222",
    "243232322",
    "243232322",
    "2432323221",
  ].map(row => row.replace(/\./g, "3")));
  art(r, 0, 13, ["24.....2"]);
  art(r, 10, 8, [
    ".zzz.",
    "zWZzz",
    "zzzWx",
    "xxxxx",
    ".UY..",
    ".UY..",
  ]);
  art(r, 12, 12, ["ZZ", "UY"]);
  outline(r, "1");
  under(r, s => s.ellipse(8, 14, 7, 1.2, P.b));
  return r;
}

/** Pure function. Split logs stacked for the winter. @returns {Raster} 16x16 */
function woodpile() {
  const r = new Raster(TILE, TILE);
  const LOG = ["2332", "3545", "3453", "2332"];
  [[2, 9], [6, 9], [10, 9], [4, 5], [8, 5], [6, 1]].forEach(([x, y]) => art(r, x, y, LOG));
  outline(r, "1");
  under(r, s => s.ellipse(8, 14, 7, 1.2, P.b));
  return r;
}

/** Pure function. A wooden signpost. @returns {Raster} 16x16 */
function signpost() {
  const r = new Raster(TILE, TILE);
  art(r, 2, 2, [
    "555555555555",
    "544444444443",
    "54222.222243",
    "544444444443",
    "5422.222.243",
    "333333333333",
  ].map(row => row.replace(/\./g, "4")));
  art(r, 7, 8, ["43", "43", "42", "42", "32", "32"]);
  outline(r, "k");
  under(r, s => s.ellipse(9, 14, 4, 1, P.b));
  return r;
}

/** Pure function. A snowman with a scarf. @returns {Raster} 16x16 */
function snowman() {
  const r = new Raster(TILE, TILE);
  shadedDisc(r, 8, 10, 4.5, ["T", "Y", "U", "W"]);
  shadedDisc(r, 8, 4, 3, ["T", "Y", "U", "W"]);
  art(r, 5, 6, ["zzzzzz", "...xz."]);
  art(r, 7, 3, ["k.k"]);
  r.set(9, 4, P.o); r.set(10, 4, P.o);
  r.set(8, 9, P.k); r.set(8, 11, P.k);
  art(r, 0, 6, ["2..", ".2.", "..2"]);
  art(r, 13, 6, ["..2", ".2.", "2.."]);
  outline(r, "R");
  under(r, s => s.ellipse(9, 15, 5, 1, P.Y));
  return r;
}

/** Pure function. A lily pad with a flower, drawn to sit on water. @returns {Raster} 16x16 */
function lilyPads() {
  const r = new Raster(TILE, TILE);
  r.ellipse(6, 6, 4, 3, P.c).ellipse(6, 5, 3, 2, P.d);
  art(r, 6, 3, ["jj", "j."]);
  art(r, 3, 4, ["e"]);
  r.ellipse(12, 12, 3, 2, P.c).ellipse(12, 11, 2, 1, P.d);
  art(r, 12, 10, ["j"]);
  art(r, 4, 4, [".P.", "POP", ".p."]);
  under(r, s => { s.ellipse(6, 7, 4, 3, P.i); s.ellipse(12, 13, 3, 2, P.i); });
  return r;
}

/** Pure function. Cattails standing in shallow water. @returns {Raster} 16x16 */
function cattails() {
  const r = new Raster(TILE, TILE);
  art(r, 2, 1, [
    "..3.......3...",
    ".232.....232..",
    ".232..3..232..",
    ".222.232.222..",
    "..c..232..c...",
    "..c..222..c.d.",
    "..c...c...cd..",
    ".dc...c..dc...",
    "d.c...c.d.c...",
    "..c..dc...c...",
    "..cd..c...c...",
    "..c...c...c...",
  ]);
  art(r, 1, 13, [".llllllllllll."]);
  return r;
}

/** Pure function. A garden fence piece: a post with rails to the left, right or both. @returns {Raster} 16x16 */
function fence(left, right) {
  const r = new Raster(TILE, TILE);
  const from = left ? 0 : 7, to = right ? TILE : 9;
  for (let x = from; x < to; x++) { r.set(x, 6, P["5"]); r.set(x, 7, P["3"]); r.set(x, 11, P["5"]); r.set(x, 12, P["3"]); }
  art(r, 6, 3, ["45", "43", "43", "43", "43", "43", "43", "43", "43", "43", "32"]);
  outline(r, "2");
  under(r, s => { s.rect(from, 14, to - from, 1, P.b); });
  return r;
}

/** Pure function. The wooden bridge deck (planks run north-south), for a span of x0..x1 in one tile. @returns {Raster} 16x16 */
function bridgeDeck(x0, x1, postAt) {
  const r = new Raster(TILE, TILE);
  for (let x = x0; x < x1; x++) {
    const seam = mod(x, 4);
    for (let y = 3; y < 12; y++) r.set(x, y, P[seam === 3 ? "3" : seam === 0 ? "5" : "4"]);
    r.set(x, 12, P["2"]); r.set(x, 13, P["1"]);
    r.set(x, 1, P["4"]); r.set(x, 2, P["3"]);        // far rail
    r.set(x, 9, P["5"]); r.set(x, 10, P["3"]);       // near rail
  }
  postAt.forEach(x => {
    art(r, x, 0, ["5", "4", "3", "3"]); r.set(x + 1, 0, P["3"]); r.set(x + 1, 1, P["2"]); r.set(x + 1, 2, P["2"]); r.set(x + 1, 3, P["2"]);
    art(r, x, 7, ["5", "4", "4", "3", "3", "2", "2"]); for (let y = 7; y < 14; y++) r.set(x + 1, y, P["2"]);
  });
  return r;
}

/** Pure function. A bridge tile with the deck's shadow on the water below it (only where nothing is drawn yet). */
function deckShadow(tile) {
  return under(tile.clone(), s => s.rect(0, 14, TILE, 1, P.i).rect(0, 15, TILE, 1, P.h));
}

/** Pure function. Composite `top` over `bottom` (both rasters the same size) into a new raster. */
function stack(bottom, top) {
  const r = bottom.clone();
  r.blit(top);
  return r;
}

/** Pure function. A snow-brick igloo, 2x2 tiles. @returns {Raster} 32x32 */
function igloo() {
  const r = new Raster(32, 32);
  for (let y = 6; y < 29; y++) for (let x = 2; x < 30; x++) {
    const dx = (x - 16) / 14, dy = (y - 28) / 22;
    if (dx * dx + dy * dy > 1) continue;
    const t = dx * 0.8 + (dy + 0.5) * 0.9;
    r.set(x, y, P[t < -0.35 ? "W" : t < 0.25 ? "U" : "Y"]);
  }
  for (const row of [11, 16, 21, 26]) for (let x = 2; x < 30; x++) if (r.get(x, row)) r.set(x, row, P[r.get(x, row) === P.Y ? "T" : "Y"]);
  [[12, 7], [19, 7], [8, 12], [16, 12], [23, 12], [5, 17], [12, 17], [20, 17], [27, 17], [8, 22], [24, 22], [4, 27], [27, 27]].forEach(([x, y]) => {
    for (let k = 0; k < 4; k++) if (r.get(x, y + k)) r.set(x, y + k, P[r.get(x, y + k) === P.Y ? "T" : "Y"]);
  });
  art(r, 9, 16, [
    "..UUUUUUUUUU..",
    ".UWWUUUUUUUYY.",
    "UWUUQQQQQQUUYY",
    "WUUQkkkkkkQUYY",
    "WUQkkkkkkkkQYT",
    "WUQkkkkkkkkQYT",
    "WUQkkkkkkkkQYT",
    "UUQkkkkkkkkQTT",
    "UYQkkkkkkkkQTT",
    "YYQhkkkkkkhQTT",
    "YYQhhhhhhhhQTT",
    "TTTTTTTTTTTTTT",
  ]);
  r.rect(2, 28, 28, 1, 0);
  outline(r, "R");
  under(r, s => s.ellipse(17, 29, 14, 1.5, P.Y));
  return r;
}

/** Pure function. A timber cottage with a snowy red roof, chimney, glowing windows and a door, 4x3 tiles. @returns {Raster} 64x48 */
function cottage() {
  const r = new Raster(64, 48);
  // Roof: rows of shingles, slightly narrower at the ridge.
  for (let y = 5; y < 31; y++) {
    const inset = Math.max(0, Math.round((12 - y) / 3));
    for (let x = 1 + inset; x < 63 - inset; x++) {
      const row = Math.floor((y - 5) / 4), within = (y - 5) % 4, seam = mod(x + row * 3, 6) === 0;
      let code = within === 0 ? "Z" : within === 3 ? "x" : "z";
      if (seam && within > 0) code = "x";
      if (x < 4 + inset && within < 3) code = within === 0 ? "Z" : "z";
      if (x > 59 - inset) code = within === 0 ? "z" : "x";
      r.set(x, y, P[code]);
    }
  }
  for (let x = 1; x < 63; x++) { r.set(x, 30, P.v); r.set(x, 31, P.v); }  // eave shadow
  // Snow along the ridge, with drips.
  for (let x = 4; x < 60; x++) {
    const depth = 3 + (mod(x * 7, 5) === 0 ? 2 : mod(x * 3, 4) === 0 ? 1 : 0);
    for (let y = 4; y < 5 + depth; y++) r.set(x, y, P[y === 4 + depth ? "Y" : x < 32 ? "W" : "U"]);
  }
  // Front gable over the door: plaster triangle, trim boards, round attic window, a cap of snow.
  const APEX = 9, BASE = 29, GABLE_HALF = 13;
  for (let y = APEX; y < BASE; y++) {
    const half = Math.round(((y - APEX) / (BASE - APEX)) * GABLE_HALF);
    for (let x = 32 - half; x < 32 + half; x++) r.set(x, y, P[y > BASE - 3 ? "Y" : "U"]);
    r.set(32 - half - 1, y, P.Z); r.set(32 - half - 2, y, P.v);
    r.set(32 + half, y, P.x); r.set(32 + half + 1, y, P.v);
  }
  art(r, 30, APEX - 2, [".WW.", "WWWU", "WUUY"]);
  r.circle(32, 19, 3, P["2"]).circle(32, 19, 2, P.O);
  art(r, 31, 18, ["WO", "Oo"]);
  r.set(32, 17, P["2"]); r.set(32, 21, P["2"]); r.set(30, 19, P["2"]); r.set(34, 19, P["2"]);
  r.set(32, 19, P["2"]);
  // Chimney (stone).
  art(r, 44, 0, [
    "QRRRRRRQ",
    "RUYYYYTR",
    "RYTTTTTR",
    "RTRTTRTR",
    "RTTTRTTR",
    "RRTRTTRR",
    "RTTTTRTR",
  ]);
  // Wall: cool plaster between dark timbers, stone footing.
  r.rect(3, 32, 58, 16, P.U);
  for (let x = 3; x < 61; x++) { r.set(x, 32, P.Y); r.set(x, 33, P.Y); }
  for (const x of [3, 21, 41, 59]) r.rect(x, 32, 2, 13, P["2"]);
  for (let x = 3; x < 61; x++) r.set(x, 34, P["2"]);
  for (let x = 3; x < 61; x++) { r.set(x, 45, P.T); r.set(x, 46, P.R); r.set(x, 47, P.R); }
  for (let x = 3; x < 61; x += 5) { r.set(x, 46, P.Q); r.set(x + 2, 47, P.Q); }
  // Windows with warm light and flower boxes.
  for (const wx of [8, 46]) {
    art(r, wx, 36, [
      "22222222222",
      "2OOOO2OOOW2",
      "2OOOO2OOOO2",
      "2oOOO2oOOO2",
      "22222222222",
      "2oooo2oooo2",
      "2oooo2oooo2",
      "22222222222",
    ]);
    art(r, wx - 1, 44, ["3PpcPpPcpPp3", "333333333333"]);
  }
  // Door, arched, with a stone step.
  art(r, 26, 34, [
    "...222222...",
    "..23444432..",
    ".2344444432.",
    ".2343434432.",
    ".2343434432.",
    ".2343434432.",
    ".234343o432.",
    ".2343434432.",
    ".2343434432.",
    ".2343434432.",
    ".2333333332.",
    "TYYYYYYYYYYT",
    "RTTTTTTTTTTR",
  ]);
  // Gable trim under the eave.
  for (let x = 1; x < 63; x++) r.set(x, 29, P[x % 2 ? "x" : "v"]);
  outline(r, "k");
  return r;
}

// ---- Tileset ----

/** Pure function. Slice a raster into TILE x TILE pieces, row-major. @returns {Raster[]} */
function slice(raster) {
  const out = [];
  for (let ty = 0; ty < raster.h / TILE; ty++) for (let tx = 0; tx < raster.w / TILE; tx++) {
    const t = new Raster(TILE, TILE);
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) t.data[y * TILE + x] = raster.get(tx * TILE + x, ty * TILE + y);
    out.push(t);
  }
  return out;
}

/** Pure function. Corner values [tl, tr, bl, br] of a 4-bit mask (bit 0 = tl, 1 = tr, 2 = bl, 3 = br). @example maskCorners(5) // [1, 0, 1, 0] */
const maskCorners = mask => [mask & 1, (mask >> 1) & 1, (mask >> 2) & 1, (mask >> 3) & 1];

/**
 * Pure function. Build every tile, named. Returns the tile rasters in tileset order and a name -> tile number map
 * (tile number = index + 1, since 0 is the empty cell).
 */
function buildTileset() {
  const named = [];
  const add = (name, raster) => named.push([name, raster]);
  const addBlock = (name, raster) => slice(raster).forEach((t, i) => add(`${name}${i}`, t));

  const grass = grassTexture(11, 6, false);
  const grassStyle = {texture: grass, noise: periodicNoise(5), light: "e", shade: "c", bank: ["3", "2"], outline: "a"};
  const snow = snowTexture(23);
  const snowStyle = {texture: snow, noise: periodicNoise(9), light: "W", shade: "Y", bank: ["Y", "T"], outline: "b"};

  add("grass", grass);
  add("grass2", grassTexture(12, 5, true));
  add("grass3", grassTexture(13, 6, false));
  add("dirt", dirtTexture(31));
  add("snow", snow);
  for (let f = 0; f < FRAME_COUNT; f++) add(`water${f}`, waterTexture(f));
  for (let m = 1; m < 15; m++) add(`grassEdge${m}`, overlayTile(maskCorners(m), grassStyle));
  for (let m = 1; m < 15; m++) add(`snowEdge${m}`, overlayTile(maskCorners(m), snowStyle));

  // Bridge, east-west: approach planks over the path's grass end, banks, and the middle span.
  const edge = m => overlayTile(maskCorners(m), grassStyle);
  const LEFT_HALF = 0b1010, RIGHT_HALF = 0b0101;   // masks with grass on the right half / the left half
  add("bridgeL", stack(edge(LEFT_HALF), bridgeDeck(6, TILE, [6])));
  add("bridgeBankL", deckShadow(stack(edge(RIGHT_HALF), bridgeDeck(0, TILE, []))));
  add("bridgeMid", deckShadow(bridgeDeck(0, TILE, [7])));
  add("bridgeBankR", deckShadow(stack(edge(LEFT_HALF), bridgeDeck(0, TILE, []))));
  add("bridgeR", stack(edge(RIGHT_HALF), bridgeDeck(0, 10, [8])));

  addBlock("cottage", cottage());
  addBlock("tree", roundTree());
  addBlock("pine", snowyPine());
  addBlock("igloo", igloo());
  add("bush", bush());
  add("boulder", boulder());
  add("daisies", flowers("W", "Y", "o", [[4, 4], [10, 3], [7, 9], [13, 10]]));
  add("pinks", flowers("P", "p", "O", [[3, 5], [9, 3], [12, 9], [5, 11]]));
  add("bells", flowers("V", "u", "O", [[5, 3], [11, 6], [3, 10], [9, 11]]));
  add("mushrooms", mushrooms());
  add("woodpile", woodpile());
  add("sign", signpost());
  add("snowman", snowman());
  add("lily", lilyPads());
  add("cattails", cattails());
  add("fenceL", fence(false, true));
  add("fenceM", fence(true, true));
  add("fenceR", fence(true, false));

  const id = Object.fromEntries(named.map(([name], i) => [name, i + 1]));
  return {tiles: named.map(([, raster]) => raster.data), id};
}

// ---- Map ----

// Terrain corners (COLS+1 x ROWS+1). G grass, D dirt path, W water, S snow.
const CORNERS = [
  "GGGGGGGGGGGGGWWGSSSSS",
  "GGGGGGGGGGGGGWWGSSSSS",
  "GGGGGGGGGGGGWWWGGSSSS",
  "GGGGGGGGGGGGWWGGGSSSS",
  "GGGGGGGGGGGWWWGGGGGSS",
  "GGGGGDGGGGGGWWGGDDGSS",
  "GGGGGDDDGDDGWWGDDGGGG",
  "GGGGGGGDDDDGWWGDGGGGG",
  "GGGGGGGGGGGGWWGGGGGGG",
  "GGGGGGGGGGGWWWWGGGGGG",
  "GGGGGGGGGGWWWWWWGGGGG",
  "GGGGGGGGGWWWWWWWWGGGG",
  "GGGGGGGGGGWWWWWWGGGGG",
];

// Objects on the Details layer: [tile block name, block width in tiles, column, row]. Must sit on cells of one terrain.
const OBJECTS = [
  ["tree", 2, 0, 0], ["tree", 2, 8, 0], ["tree", 2, 0, 6], ["tree", 2, 1, 10], ["tree", 2, 18, 9],
  ["cottage", 4, 3, 2],
  ["pine", 1, 19, 0], ["pine", 1, 19, 2],
  ["igloo", 2, 17, 1],
  ["snowman", 1, 16, 0],
  ["bush", 1, 7, 3], ["bush", 1, 2, 4], ["bush", 1, 18, 7], ["bush", 1, 10, 1],
  ["boulder", 1, 7, 10], ["boulder", 1, 17, 7],
  ["daisies", 1, 1, 5], ["pinks", 1, 2, 5], ["bells", 1, 3, 5], ["pinks", 1, 7, 8], ["daisies", 1, 4, 9],
  ["bells", 1, 6, 10], ["daisies", 1, 3, 8], ["pinks", 1, 17, 11], ["bells", 1, 19, 8],
  ["mushrooms", 1, 5, 11],
  ["sign", 1, 5, 7], ["woodpile", 1, 7, 4],
  ["fenceL", 1, 0, 4], ["fenceM", 1, 1, 4],
  ["lily", 1, 13, 10], ["cattails", 1, 10, 10],
];

/**
 * Pure function. Which grass fill a full-grass cell uses: a scrambled hash of the cell, so the variants break up the
 * 16 px repeat without forming a pattern of their own.
 *
 * @example grassVariant(0, 0) // "grass"
 */
function grassVariant(col, row) {
  const h = (Math.imul(col + 1, 73856093) ^ Math.imul(row + 1, 19349663)) >>> 0;
  return ["grass", "grass", "grass2", "grass3", "grass3"][h % 5];
}

/** Pure function. The terrain letters at the 4 corners of a cell. @returns {string[]} [tl, tr, bl, br] */
function cellCorners(col, row) {
  return [CORNERS[row][col], CORNERS[row][col + 1], CORNERS[row + 1][col], CORNERS[row + 1][col + 1]];
}

/** Pure function. 4-bit mask of which corners equal `terrain` (bit 0 = tl ... bit 3 = br). @example cornerMaskBits(["G","D","G","D"], "G") // 5 */
function cornerMaskBits(corners, terrain) {
  return corners.reduce((m, t, i) => m | (t === terrain ? 1 << i : 0), 0);
}

/**
 * Pure function. Ground and Details tile names for one cell in one frame, from its corner terrains.
 * Throws on a mix the tileset cannot draw (e.g. dirt touching water in one cell).
 */
function terrainCell(col, row, frame) {
  const corners = cellCorners(col, row), kinds = [...new Set(corners)];
  const fill = t => ({G: grassVariant(col, row), D: "dirt", S: "snow", W: `water${frame}`})[t];
  if (kinds.length === 1) return {ground: fill(kinds[0]), detail: null};
  if (kinds.length === 2 && kinds.includes("G")) {
    const other = kinds.find(t => t !== "G");
    if (other === "S") return {ground: "grass", detail: `snowEdge${cornerMaskBits(corners, "S")}`};
    return {ground: fill(other), detail: `grassEdge${cornerMaskBits(corners, "G")}`};
  }
  throw new Error(`meadow_tiles: cell ${col},${row} mixes terrains ${kinds.join("")}`);
}

// Bridge cells: [column, row, tile name]; they replace the terrain overlay of those cells.
const BRIDGE = [[10, 6, "bridgeL"], [11, 6, "bridgeBankL"], [12, 6, "bridgeMid"], [13, 6, "bridgeBankR"], [14, 6, "bridgeR"]];

/** Pure function. Ground and Details cels for one frame (tiles: tileset pixel arrays, id: name -> tile number). @returns {{ground: Int32Array, details: Int32Array}} */
function buildMap(tiles, id, frame) {
  const ground = new Int32Array(COLS * ROWS), details = new Int32Array(COLS * ROWS);
  const tileId = name => { if (!(name in id)) throw new Error(`meadow_tiles: no tile "${name}"`); return id[name]; };
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    const cell = terrainCell(col, row, frame);
    ground[row * COLS + col] = tileId(cell.ground);
    if (cell.detail) details[row * COLS + col] = tileId(cell.detail);
  }
  BRIDGE.forEach(([col, row, name]) => { details[row * COLS + col] = tileId(name); });
  // An object may only cover a terrain edge where its tile is fully opaque (so the edge cannot show through).
  const taken = new Set(BRIDGE.map(([col, row]) => row * COLS + col));
  OBJECTS.forEach(([name, blockCols, col, row]) => {
    const names = id[name] ? [name] : Array.from({length: 99}, (_, i) => `${name}${i}`).filter(n => id[n]);
    if (!names.length) throw new Error(`meadow_tiles: no tile "${name}"`);
    names.forEach((tileName, i) => {
      const c = col + (i % blockCols), r = row + Math.floor(i / blockCols), cell = r * COLS + c;
      if (c >= COLS || r >= ROWS) return;
      if (taken.has(cell)) throw new Error(`meadow_tiles: ${tileName} at ${c},${r} overlaps another object`);
      if (details[cell] && tiles[id[tileName] - 1].includes(0)) throw new Error(`meadow_tiles: ${tileName} at ${c},${r} sits on a terrain edge`);
      taken.add(cell);
      details[cell] = id[tileName];
    });
  });
  return {ground, details};
}

// ---- Sprites (pixel layer) ----

const PENGUIN_FRONT = [
  "...kkkk...",
  "..kQQQQk..",
  ".kQWWWWQk.",
  ".kWkWWkWk.",
  ".kWWooWWk.",
  ".kzZzzzzk.",
  "kQkWWWWkQk",
  "kQWWWWWWQk",
  ".kWWWWWYk.",
  ".kWWWWYYk.",
  "..kYYYYk..",
];

const PENGUIN_SIDE = [   // facing left, holding a rod
  "...kkkk...",
  "..kQQQQk..",
  ".kWkQQQQk.",
  "ooWWQQQQk.",
  ".kWWQQQQk.",
  "..kzzZzk..",
  "..kWWQQQk.",
  ".kWWWQQQQk",
  ".kWWWWQQQk",
  ".kYWWWQQk.",
  "..kYYYkk..",
];

/** Command. Draw the waddling villager penguin on the path. `frame` picks the step pose. */
function drawWalker(r, x, y, frame) {
  const bob = frame % 2;                 // up on frames 1 and 3
  r.ellipse(x + 5, y + 12, 4, 1, P.a);   // shadow
  art(r, x, y - bob, PENGUIN_FRONT);
  const feet = frame === 1 ? ["oo....kok."] : frame === 3 ? [".kok....oo"] : [".oo....oo."];
  art(r, x, y + 11, feet);
}

/** Command. Draw the fishing penguin, its rod and line, and the bobber's ripple ring (ring size follows the frame). */
function drawFisher(r, x, y, frame) {
  art(r, x, y, PENGUIN_SIDE, {flipX: true});
  art(r, x + 3, y + 11, ["oo.oo"]);
  const tipX = x + 19, tipY = y - 7, bx = x + 21, by = y + 28;
  r.line(x + 8, y + 7, tipX, tipY, P["2"]);
  r.set(tipX, tipY, P["3"]);
  r.line(tipX + 1, tipY + 1, bx, by - 2, P.Y);
  const RING = [0, 2, 3, 4];             // ripple radius per frame (0 = none)
  if (RING[frame]) r.ellipse(bx, by + 1, RING[frame] + 1, Math.ceil(RING[frame] / 2), P.n, false);
  art(r, bx - 1, by - 1, [".z.", "zZz", "WWW"]);
}

/** Command. Draw chimney smoke: puffs that rise, grow and thin out; positions advance with the frame so it loops. */
function drawSmoke(r, x, y, frame) {
  const SPACING = 7, PUFFS = 5;
  for (let k = 0; k < PUFFS; k++) {
    const h = k * SPACING + (frame * SPACING) / FRAME_COUNT;
    const rad = h < 24 ? 1 + h / 9 : 3.6 - (h - 24) / 5;
    if (rad < 0.8) continue;
    const px = x + Math.round(h * 0.35 + Math.sin(h / 4) * 1.5), py = y - Math.round(h);
    shadedDisc(r, px, py, rad, h < 16 ? ["Y", "U", "W"] : ["T", "Y", "U"]);
  }
}

/** Command. Draw penguin footprints in the snow from the path end to the igloo door. */
function drawFootprints(r) {
  const STEPS = [[265, 72], [268, 66], [264, 61], [268, 56], [266, 51], [270, 46]];
  STEPS.forEach(([x, y], i) => art(r, x + (i % 2) * 2, y, ["T.T", ".T."]));
}

/** Command. A butterfly over the flower bed; wings open and close with the frame. */
function drawButterfly(r, x, y, frame) {
  const open = frame % 2 === 0;
  const dy = [0, -1, -2, -1][frame];
  art(r, x, y + dy, open ? ["VV.VV", "VuQuV", ".u.u."] : [".V.V.", ".uQu.", "....."]);
}

/** Pure function. The Sprites layer pixels for one frame. @returns {Uint32Array} WIDTH*HEIGHT */
function buildSprites(frame) {
  const r = new Raster(WIDTH, HEIGHT);
  drawFootprints(r);
  drawSmoke(r, 96, 30, frame);
  drawWalker(r, 98, 87, frame);
  drawFisher(r, 183, 92, frame);
  drawButterfly(r, 38, 70, frame);
  return r.data;
}

/** Pure function. Build the demo project. Returns ProjectData. */
export default function build() {
  const {tiles, id} = buildTileset();
  const cels = {};
  for (let f = 0; f < FRAME_COUNT; f++) {
    const {ground, details} = buildMap(tiles, id, f);
    cels[`0:${f}`] = ground;
    cels[`1:${f}`] = details;
    cels[`2:${f}`] = buildSprites(f);
  }
  return {
    name: meta.name, width: WIDTH, height: HEIGHT,
    palette: RAMPS.map(([, hex]) => hex),
    layers: [
      {name: "Ground", kind: "tiles", visible: true, opacity: 1},
      {name: "Details", kind: "tiles", visible: true, opacity: 1},
      {name: "Sprites", kind: "pixels", visible: true, opacity: 1},
    ],
    frames: Array.from({length: FRAME_COUNT}, () => ({duration: FRAME_MS})),
    tags: [{name: "Water", from: 0, to: FRAME_COUNT - 1, color: HEX.l, direction: "forward"}],
    cels,
    tileset: {tileWidth: TILE, tileHeight: TILE, tiles},
  };
}
