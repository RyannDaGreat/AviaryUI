/**
 * Painters for trees: trunk cells (six styles: straight, left branch, right branch, both, base, top), cactus cells, the five canopies and the glowing mushroom tree.
 * A tree is a column of trunk cells with a 5 x 4 canopy whose bottom-centre cell sits right above the top trunk cell (world/trees.js), so the canopy
 * painters keep leaves at the bottom centre and the trunk painters keep the trunk body in columns 4 to 11 so cells join into one trunk.
 */
import {pal, finish, ball, leafClump, rimShade, paintWithin, clearRect, dots, shade, mix, rnd} from "./obj_kit.js";
import {hash2, hashString} from "../rng.js";
import {TILES} from "../data/tiles.js";

const BODY_X0 = 4, BODY_X1 = 11;  // trunk body columns in a cell (inclusive)
const CANOPY_W = 80, CANOPY_H = 64;  // px of the 5 x 4 canopy
const CELL = 16;
const CACTUS_CAP = 3;  // rows of the rounded top of a cactus
const SNOW = "#f4f8ff";
const FLOWER_PINK = "#e8608a", FLOWER_CENTER = "#ffd23a", SPINE = "#e8f0c8";

/** Pure function. Style names in the trunk tables of data/tiles.js, in cell order. @example TRUNK_STYLES.indexOf("both") // 3 */
export const TRUNK_STYLES = ["straight", "left", "right", "both", "base", "top"];

/** Query. The leaf palette of a trunk tile: the colours of the canopy tile of the same wood. @example leafPaletteFor({key: "trunk_hazel"}).m // "#3f9a3a" */
export function leafPaletteFor(def) {
  const canopy = TILES.find(t => t.key === def.key.replace("trunk_", "canopy_"));
  return canopy ? pal(...canopy.c) : pal("#3f9a3a", "#2a6a2a", "#6cc45a");
}

/** Command. One row of bark from x0 to x1: light left edge, dark right edge, furrows and a few light flecks, deterministic from the row. */
function barkRow(a, y, x0, x1, P, seed) {
  for (let x = x0; x <= x1; x++) {
    const rel = x - x0, w = x1 - x0;
    let c = P.m;
    if (rel === 0) c = P.l; else if (rel >= w - 1) c = P.d;
    else if (hash2(x, y >> 1, seed) % 5 === 0) c = P.d; else if (hash2(x, y, seed + 1) % 7 === 0) c = P.l;
    a.px(x, y, c);
  }
}

/** Command. A trunk body: rows y0..y1 where `extra(y)` widens the body by that many px on each side. */
function trunkBody(a, y0, y1, P, seed, extra = () => 0) {
  for (let y = y0; y <= y1; y++) barkRow(a, y, BODY_X0 - extra(y), BODY_X1 + extra(y), P, seed);
}

/** Command. A knot on the bark: a dark ring with a darker centre. */
function knot(a, x, y, P) {
  a.rect(x, y, 3, 2, P.d).px(x + 1, y, P.x).px(x + 1, y + 1, P.x).px(x, y, P.l);
}

/** Command. A branch from the trunk side going up and out with a leaf clump at its end. `side` is -1 (left) or 1 (right). */
function branch(a, side, P, L, seed) {
  const x0 = side < 0 ? BODY_X0 : BODY_X1, tip = side < 0 ? 2 : CELL - 3;
  for (const [dy, c] of [[1, P.d], [0, P.m], [-1, P.l]]) a.line(x0, 11 + dy, tip, 6 + dy, c);
  leafClump(a, [[tip, 4, 3], [tip + (side < 0 ? 3 : -3), 3, 2.6], [tip, 7, 2.4]], L, seed);
}

/** Command. Trunk cell of a tree (style 0 straight, 1 left, 2 right, 3 both branches, 4 base, 5 top), with a leaf tuft on each branch. */
function trunk(cell, def, style) {
  const P = pal(def.c[0], def.c[1], def.c[2]), L = leafPaletteFor(def), seed = hashString(def.key);
  trunkBody(cell, 0, CELL - 1, P, seed, y => (style === 4 && y >= 11 ? Math.ceil((y - 10) / 2) : style === 5 && y <= 2 ? 1 : 0));
  if (style === 4) { cell.px(2, 15, P.d).px(1, 15, P.d).px(13, 15, P.d).px(14, 15, P.d); }
  if (style === 0 || style === 3) knot(cell, 6, 5, P);
  finish(cell, P);
  if (style === 1 || style === 3) branch(cell, -1, P, L, seed);
  if (style === 2 || style === 3) branch(cell, 1, P, L, seed + 1);
  if (style === 1 || style === 2 || style === 3) finish(cell, P);
}

/** Command. One cactus column: ribs (light, mid, dark stripes) with spines. */
function ribbed(a, x0, x1, y0, y1, P) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const rel = (x - x0) % 4;
    a.px(x, y, rel === 0 ? P.l : rel === 3 ? P.d : P.m);
  }
  for (let y = y0 + 1; y <= y1; y += 3) for (let x = x0 + 1; x <= x1; x += 4) a.px(x, y + ((x - x0) % 8 ? 0 : 1), SPINE);
}

/** Command. Cactus cell: styles as for trees; arms for left and right, a bulged base, a rounded top with a pink flower. */
function cactus(cell, def, style) {
  const P = pal(def.c[0], def.c[1], def.c[2]);
  ribbed(cell, BODY_X0, BODY_X1, style === 5 ? CACTUS_CAP : 0, CELL - 1, P);
  if (style === 1 || style === 3) { ribbed(cell, 0, 3, 2, 11, P); ribbed(cell, 3, 4, 8, 11, P); cell.rect(0, 1, 4, 1, P.l); }
  if (style === 2 || style === 3) { ribbed(cell, 12, 15, 2, 11, P); ribbed(cell, 11, 12, 8, 11, P); cell.rect(12, 1, 4, 1, P.l); }
  if (style === 4) { ribbed(cell, 2, 13, 11, 15, P); }
  if (style === 5) for (let y = 0; y < CACTUS_CAP; y++) cell.rect(8 - (y + 1), y, (y + 1) * 2, 1, y === 0 ? P.l : P.m);
  finish(cell, P);
  if (style === 5) cell.rect(7, 0, 2, 2, FLOWER_PINK).px(7, 0, FLOWER_CENTER);
}

/** Pure function. Seed for a canopy tile. @example canopySeed({key: "canopy_hazel"}) === canopySeed({key: "canopy_hazel"}) // true */
export const canopySeed = def => hashString(def.key);

/** Pure function. Ring of leaf balls [x, y, r] for a round canopy: the main mass, a rim of lumps, and a round lump at the bottom centre that meets the trunk. */
export function roundCanopyBalls(seed) {
  const balls = [[40, 26, 19], [22, 31, 14], [58, 31, 14], [40, 40, 15], [12, 40, 9], [68, 40, 9], [30, 49, 10], [50, 49, 10], [40, 53, 10]];
  for (let i = 0; i < 9; i++) {
    const t = (i / 9) * Math.PI * 2 + rnd(i, 1, seed) * 0.4, r = 4 + Math.floor(rnd(i, 2, seed) * 3);
    balls.push([Math.round(40 + Math.cos(t) * 32), Math.round(33 + Math.sin(t) * 20), r]);
  }
  return balls.map(([x, y, r]) => [x, Math.min(y, CANOPY_H - 1 - r + 1), r]).sort((p, q) => p[1] - q[1]);
}

/** Command. Round leafy canopy (hazel, sky): overlapping shaded leaf balls with specks. */
function canopyRound(a, def) {
  const P = pal(def.c[0], def.c[1], def.c[2]), seed = canopySeed(def);
  leafClump(a, roundCanopyBalls(seed), P, seed);
  dots(a, 6, 10, 68, 40, P.x, 22, seed + 5, true);
  finish(a, P);
}

const FIR_TIERS = [[1, 20, 14], [12, 32, 21], [24, 46, 28], [36, 60, 37]];  // [apex y, base y, half width] of the four fir tiers, top to bottom
const SNOW_PATCHES = 3;  // snow clumps on the lower edge of each fir tier

/** Command. Fir canopy: four layered tiers with ragged lower edges, shaded left to right, with snow on the left slope and on the lower edges. */
function canopyFir(a, def) {
  const P = pal(def.c[0], def.c[1], def.c[2]), seed = canopySeed(def), cx = CANOPY_W / 2, snow = def.c[2] ?? SNOW;
  FIR_TIERS.forEach(([top, base, hw], t) => {
    a.poly([[cx, top], [cx + hw, base], [cx - hw, base]], P.m);
    a.poly([[cx, top], [cx, base], [cx - hw, base]], P.l === snow ? P.m : shade(P.m, 0.08));
    a.poly([[cx + 1, top + 3], [cx + hw, base], [cx + 2, base]], P.d);
    for (let x = cx - hw; x < cx + hw; x += 5) if (Math.abs(x - cx) > 8 || t < FIR_TIERS.length - 1) a.poly([[x, base], [x + 5, base], [x + 2, base + 3 + (hash2(x, t, seed) % 2)]], P.d);
    for (let k = 0; k < SNOW_PATCHES; k++) {
      const sx = cx - hw + 4 + Math.floor(rnd(k, t, seed) * (hw * 2 - 8)), sy = base - 1 - Math.floor(rnd(k, t, seed + 1) * 3);
      a.ellipse(sx, sy, 3, 1.5, snow);
    }
    a.line(cx, top, cx - Math.round(hw * 0.55), top + Math.round((base - top) * 0.55), snow).line(cx + 1, top + 1, cx - Math.round(hw * 0.5) + 1, top + Math.round((base - top) * 0.55), snow);
  });
  a.rect(cx - 5, 56, 10, 8, P.d).rect(cx - 5, 56, 4, 8, P.m);
  finish(a, P);
}

/** Command. Willow canopy (mire): a flat leafy crown with long hanging strands that sway, longest in the middle where the trunk joins. */
function canopyMire(a, def) {
  const P = pal(def.c[0], def.c[1], def.c[2]), seed = canopySeed(def), balls = [[40, 14, 14], [20, 18, 11], [60, 18, 11], [8, 22, 7], [72, 22, 7], [30, 21, 10], [50, 21, 10]];
  leafClump(a, balls, P, seed);
  for (let x = 3; x < CANOPY_W - 2; x += 3) {
    let y0 = 0;
    for (let y = 0; y < CANOPY_H; y++) if (a.solid(x, y)) y0 = y;
    const mid = 1 - Math.abs(x - 40) / 40, len = Math.round(8 + mid * 30 + rnd(x, 1, seed) * 12);
    for (let k = 1; k <= len && y0 + k < CANOPY_H; k++) {
      const c = k > len - 3 ? P.l : (k + x) % 5 === 0 ? P.d : P.m;
      a.px(x, y0 + k, c).px(x + 1, y0 + k, k % 2 ? P.d : P.m);
    }
  }
  a.rect(34, 40, 12, 24, P.m).rect(34, 40, 3, 24, P.l).rect(43, 40, 3, 24, P.d);
  finish(a, P);
}

/** Command. A dead branch: a line that forks `depth` times with slightly random angles, thinner each time; tufts of sparse leaves at the ends. */
function deadBranch(a, x, y, angle, len, depth, P, L, seed) {
  const x1 = x + Math.cos(angle) * len, y1 = y + Math.sin(angle) * len;
  const w = depth;
  for (let k = 0; k < w; k++) a.line(Math.round(x) + k, Math.round(y), Math.round(x1) + k, Math.round(y1), k === 0 ? P.l : P.d);
  if (depth <= 1) {
    ball(a, Math.round(x1), Math.round(y1), 3, 3, L);
    return;
  }
  const spread = 0.5 + rnd(depth, Math.round(x), seed) * 0.4;
  deadBranch(a, x1, y1, angle - spread, len * 0.72, depth - 1, P, L, seed + 1);
  deadBranch(a, x1, y1, angle + spread, len * 0.72, depth - 1, P, L, seed + 2);
  if (depth === 3) deadBranch(a, x + (x1 - x) * 0.5, y + (y1 - y) * 0.5, angle + (hash2(depth, Math.round(y), seed) % 2 ? 1 : -1) * 1.1, len * 0.45, 2, P, L, seed + 3);
}

/** Command. Ash canopy: bare dark branches that fork upward and outward from the bottom centre, with a few grey leaf tufts. */
function canopyAsh(a, def) {
  const P = pal(def.c[1], shade(def.c[1], -0.3), shade(def.c[1], 0.4)), L = pal(def.c[2], def.c[0], shade(def.c[2], 0.4)), seed = canopySeed(def);
  a.rect(39, 40, 3, 24, P.m).rect(39, 40, 1, 24, P.l);
  deadBranch(a, 40, 42, -Math.PI / 2 - 0.9, 17, 4, P, L, seed);
  deadBranch(a, 40, 42, -Math.PI / 2 + 0.9, 17, 4, P, L, seed + 7);
  deadBranch(a, 40, 40, -Math.PI / 2, 18, 3, P, L, seed + 13);
  for (let i = 0; i < 6; i++) a.px(8 + Math.floor(rnd(i, 3, seed) * 64), 8 + Math.floor(rnd(i, 4, seed) * 40), L.l);
  finish(a, P);
}

/** Command. Glowing mushroom stem, 1 x 1: a pale stem with rings, a wider foot and a few bright dots. Stacks into a tall stem. */
function glowStem(a, def) {
  const P = pal(def.c[0], def.c[1], mix(def.c[0], "#ffffff", 0.5));
  for (let y = 0; y < CELL; y++) {
    const flare = y >= 13 ? 1 : 0, x0 = 6 - flare, x1 = 9 + flare;
    for (let x = x0; x <= x1; x++) a.px(x, y, x === x0 ? P.l : x >= x1 - 1 ? P.d : P.m);
  }
  a.rect(6, 4, 4, 1, P.d).rect(6, 10, 4, 1, P.d);
  a.px(7, 7, "#ffffff").px(8, 13, "#ffffff").px(7, 2, "#d8f4ff");
  finish(a, P);
}

/** Command. Glowing mushroom cap, 5 x 3: a big dome with glowing spots, a gilled underside and a short stem top where it meets the stem below. */
function glowCap(a, def) {
  const P = pal(def.c[0], def.c[1], def.c[2]), stem = pal("#cfd8ff", "#8e9ad0", "#f0f4ff"), seed = canopySeed(def);
  a.rect(34, 38, 12, 10, stem.m).rect(34, 38, 3, 10, stem.l).rect(43, 38, 3, 10, stem.d);
  a.ellipse(40, 36, 36, 11, P.x);
  a.ellipse(40, 30, 38, 27, P.m);
  clearRect(a, 0, 34, CANOPY_W, CANOPY_H - 34);
  a.ellipse(40, 36, 36, 9, P.x);
  a.rect(34, 38, 12, 10, stem.m).rect(34, 38, 3, 10, stem.l).rect(43, 38, 3, 10, stem.d);
  for (let x = 4; x < 76; x += 3) a.line(x, 34, x + Math.round((40 - x) * 0.04), 37 + Math.round(4 * (1 - Math.abs(x - 40) / 40)), x % 2 ? P.d : P.x);
  paintWithin(a, t => { t.ellipse(30, 22, 30, 17, P.l).ellipse(33, 25, 27, 14, P.m); t.rect(0, 30, CANOPY_W, 4, P.d); });
  for (let i = 0; i < 9; i++) {
    const x = 8 + Math.floor(rnd(i, 1, seed) * 64), y = 6 + Math.floor(rnd(i, 2, seed) * 20), r = 2 + Math.floor(rnd(i, 3, seed) * 3);
    if (a.solid(x, y)) a.circle(x, y, r, P.l).circle(x, y, r * 0.5, "#ffffff");
  }
  finish(a, P);
  rimShade(a, P, 1);
}

export const TREE_STYLE_PAINTERS = {trunk, cactus};
export const TREE_PAINTERS = {canopy: canopyRound, canopy_fir: canopyFir, canopy_mire: canopyMire, canopy_ash: canopyAsh, glowstem: glowStem, glowcap_big: glowCap};
