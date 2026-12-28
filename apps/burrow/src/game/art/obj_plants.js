/**
 * Painters for plants (tiles with `styles`, one 16 x 16 cell per style): sapling stages, tall grass, flowers, herbs by growth stage,
 * vines, kelp, shells and small glowing mushrooms. Plants have no outline except where a dark edge helps (they sit on ground and must stay light).
 */
import {pal, ball, leafClump, curve, shade, mix} from "./obj_kit.js";
import {hashString} from "../rng.js";

const CELL = 16, MID = 8;
const STEM_BROWN = pal("#8a5a32", "#5c3b22", "#b0804a");
const FLOWER_COLORS = {pink: "#e8608a", yellow: "#ffd23a", blue: "#6a8aff", white: "#f6f6fa"};
const GRASS_SEEDHEAD = "#d8c060";
const FLOWER_CENTER = "#ffd23a";

/** Command. One grass blade from the ground (x0, 15) curving to the tip (x1, y1): dark at the root, light at the tip. */
function blade(a, x0, x1, y1, bend, P) {
  const pts = curve([x0, CELL - 1], [x0 + bend, (CELL - 1 + y1) / 2], [x1, y1], 6);
  pts.forEach(([x, y], i) => a.px(x, y, i < 2 ? P.d : i === pts.length - 1 ? P.l : P.m));
}

/** Command. A small leaf: a 3 x 2 diamond tilted up toward `side` (-1 left, 1 right) with a light top edge. */
function leaf(a, x, y, side, P) {
  a.px(x, y, P.m).px(x + side, y, P.m).px(x + side * 2, y - 1, P.l).px(x + side, y - 1, P.l).px(x, y + 1, P.d);
}

/** Command. Sapling stages 0 sprout, 1 small, 2 medium, 3 ready (a young tree): a brown stem and a growing crown of leaves. */
function sapling(a, def, stage) {
  const P = pal(def.c[0], def.c[1], shade(def.c[0], 0.3)), S = STEM_BROWN, tall = [5, 8, 11, 13][stage];
  a.rect(8, CELL - tall, stage >= 2 ? 2 : 1, tall, S.m).rect(8, CELL - tall, 1, tall, S.l);
  if (stage === 0) { leaf(a, 8, 10, -1, P); leaf(a, 9, 9, 1, P); }
  if (stage === 1) { leaf(a, 8, 11, -1, P); leaf(a, 8, 9, 1, P); leaf(a, 8, 7, -1, P); a.px(8, 5, P.l).px(8, 6, P.m); }
  if (stage === 2) leafClump(a, [[8, 5, 3], [5, 8, 2.5], [11, 8, 2.5]], P, 11);
  if (stage === 3) { leafClump(a, [[8, 4, 4], [4, 6, 3], [12, 6, 3], [8, 7, 3]], P, 12); a.rect(7, 9, 3, 6, S.m).rect(7, 9, 1, 6, S.l).rect(9, 9, 1, 6, S.d); }
  a.px(7, 15, S.d).px(10, 15, S.d);
}

/** Pure function. Blade table for tall grass style `i`: [rootX, tipX, tipY, bend] each. @example GRASS_BLADES[0].length // 5 */
export const GRASS_BLADES = [
  [[3, 1, 8, -1], [5, 5, 5, 0], [8, 9, 3, 1], [10, 12, 7, 2], [12, 14, 10, 1]],
  [[2, 0, 9, -1], [4, 3, 4, -1], [6, 6, 2, 0], [8, 9, 5, 1], [10, 11, 3, 1], [12, 14, 7, 2], [14, 15, 11, 1]],
  [[4, 3, 9, -1], [7, 7, 6, 0], [9, 12, 8, 2], [11, 14, 12, 1]],
  [[3, 1, 6, -1], [6, 6, 3, 0], [9, 10, 4, 1], [12, 14, 8, 1], [8, 5, 9, -1]],
];

/** Command. Tall grass, four styles: tufts of curved blades of different heights; style 3 has seed heads on its two tallest blades. */
function tallgrass(a, def, i) {
  const P = pal(def.c[0], def.c[1], shade(def.c[0], 0.35));
  for (const [x0, x1, y1, bend] of GRASS_BLADES[i]) blade(a, x0, x1, y1, bend, P);
  if (i === 3) for (const [x, y] of [[6, 2], [10, 3]]) a.rect(x, y, 2, 3, GRASS_SEEDHEAD).px(x, y, "#fff0a0");
}

/** Command. A flower head at (cx, cy) by style: pink five-petal, yellow cup, blue spike, white daisy. */
function bloom(a, name, cx, cy) {
  const c = FLOWER_COLORS[name], P = pal(c, shade(c, -0.35), shade(c, 0.4));
  if (name === "pink") { for (const [dx, dy] of [[0, -2], [-2, 0], [2, 0], [0, 2]]) a.circle(cx + dx, cy + dy, 1.5, P.m); a.px(cx - 2, cy - 2, P.l).px(cx, cy - 3, P.l).circle(cx, cy, 1.2, FLOWER_CENTER); }
  if (name === "yellow") { a.poly([[cx - 3, cy - 3], [cx + 3, cy - 3], [cx + 2, cy + 2], [cx - 2, cy + 2]], P.m).poly([[cx - 3, cy - 3], [cx - 2, cy - 5], [cx - 1, cy - 3]], P.m).poly([[cx - 1, cy - 3], [cx, cy - 5], [cx + 1, cy - 3]], P.l).poly([[cx + 1, cy - 3], [cx + 2, cy - 5], [cx + 3, cy - 3]], P.m).rect(cx - 3, cy - 3, 1, 5, P.l).rect(cx + 2, cy - 3, 1, 5, P.d); }
  if (name === "blue") for (let k = 0; k < 4; k++) a.rect(cx - 1 - (k % 2), cy - 3 + k * 2, 3, 2, k % 2 ? P.m : P.l).px(cx + 1, cy - 2 + k * 2, P.d);
  if (name === "white") { for (let k = 0; k < 8; k++) { const t = k * Math.PI / 4; a.circle(cx + Math.cos(t) * 2.8, cy + Math.sin(t) * 2.8, 1.2, P.m); } a.circle(cx, cy, 1.8, FLOWER_CENTER).px(cx - 1, cy - 1, "#fff6b0"); }
}

/** Command. Flower, four styles by colour: a stem with two leaves, a short grass tuft and a bloom on top. */
function flower(a, def, i, name) {
  const P = pal(def.c[0], shade(def.c[0], -0.3), shade(def.c[0], 0.35)), top = name === "blue" ? 5 : 6;
  for (const [x0, x1, y1, bend] of GRASS_BLADES[2].slice(0, 3)) blade(a, x0 + 1, x1 > 8 ? x1 - 2 : x1 + 2, y1 + 6, bend, P);
  a.rect(8, top + 2, 1, CELL - top - 2, P.m).rect(8, top + 2, 1, 2, P.l);
  leaf(a, 8, 11, -1, P); leaf(a, 8, 9, 1, P);
  bloom(a, name, 8, top);
}

/** Pure function. Which bloom shape a herb tile draws, by tile key. @example HERB_BLOOM.herb_sunpetal // "sun" */
export const HERB_BLOOM = {herb_sunpetal: "sun", herb_moonbloom: "orb", herb_emberbud: "ember", herb_gloomshade: "bell", herb_frostbell: "bells", herb_bogcap: "cap"};

/** Command. A herb bloom at (cx, cy) by shape: sun (ray petals round a brown disc), orb (pale glowing ball), ember (flame bud), bell (hanging bell), bells (three small bells), cap (mushroom). */
function herbBloom(a, shape, cx, cy, P, seed) {
  const white = "#ffffff";
  if (shape === "sun") { for (let k = 0; k < 8; k++) { const t = k * Math.PI / 4; a.circle(cx + Math.cos(t) * 3.2, cy + Math.sin(t) * 3.2, 1.3, k % 2 ? P.m : P.l); } a.circle(cx, cy, 2, "#6a4222").px(cx - 1, cy - 1, "#a8743a"); }
  if (shape === "orb") { ball(a, cx, cy, 3.4, 3.4, P); a.circle(cx, cy, 1.2, white).px(cx - 3, cy - 3, white).px(cx + 3, cy - 2, P.l); }
  if (shape === "ember") { a.ellipse(cx, cy + 1, 2.8, 3, P.m); a.poly([[cx - 2, cy], [cx, cy - 5], [cx + 2, cy]], P.l).ellipse(cx, cy + 1, 1.5, 2, "#ffd070").px(cx, cy, white).px(cx + 3, cy - 4, P.l); }
  if (shape === "bell") { a.poly([[cx - 4, cy + 3], [cx - 2, cy - 2], [cx + 2, cy - 2], [cx + 4, cy + 3]], P.m).rect(cx - 4, cy + 3, 9, 1, P.d).rect(cx - 2, cy - 2, 2, 5, P.l).px(cx, cy + 5, P.l); }
  if (shape === "bells") for (const [dx, dy] of [[-3, 1], [1, -1], [4, 2]]) { a.rect(cx + dx - 1, cy + dy, 3, 3, P.m).px(cx + dx - 1, cy + dy, P.l).px(cx + dx + 1, cy + dy + 2, P.d).px(cx + dx, cy + dy + 3, white); }
  if (shape === "cap") { a.ellipse(cx, cy, 4.4, 2.8, P.m).rect(cx - 5, cy, 11, 2, P.d); a.ellipse(cx - 1, cy - 1, 2.6, 1.2, P.l).px(cx + 2, cy - 1, white).px(cx - 3, cy, white); }
}

/** Command. Herb, three stages (0 sprout, 1 grown with a closed bud, 2 in bloom): green leaves from `def.c[0]` and a bloom in `def.c[1]`. */
function herb(a, def, stage) {
  const G = pal(def.c[0], shade(def.c[0], -0.35), shade(def.c[0], 0.35)), B = pal(def.c[1], shade(def.c[1], -0.4), shade(def.c[1], 0.45)), shape = HERB_BLOOM[def.key], seed = hashString(def.key);
  const top = [11, 7, 6][stage];
  a.rect(8, top + 2, 1, CELL - top - 2, G.m);
  leaf(a, 8, 13, -1, G); leaf(a, 8, 12, 1, G);
  if (stage >= 1) { leaf(a, 8, 10, -1, G); leaf(a, 8, 9, 1, G); leaf(a, 6, 14, -1, G); leaf(a, 10, 14, 1, G); }
  if (stage === 0) { a.px(8, top + 1, G.l).px(8, top, G.l); }
  if (stage === 1) { a.ellipse(8, top + 0.5, 1.8, 2.4, shade(def.c[1], -0.25)).px(7, top - 1, B.l); }
  if (stage === 2) herbBloom(a, shape, 8, top, B, seed);
}

/** Command. Hanging vine cell (a, b, tip): a wavy strand that starts and ends at the middle of the cell edge so cells join, with leaves; the tip ends in a curl. */
function vine(a, def, i, name) {
  const P = pal(def.c[0], def.c[1], shade(def.c[0], 0.35)), wave = name === "b" ? 4 : 2, lastY = name === "tip" ? 10 : CELL - 1;
  for (let y = 0; y <= lastY; y++) {
    const x = MID + Math.round(1.6 * Math.sin((Math.PI * 2 * wave * y) / (CELL - 1)) * (name === "tip" ? 1 - y / 14 : 1));
    a.px(x, y, P.m).px(x + 1, y, P.d).px(x, y, y % 4 === 0 ? P.l : P.m);
  }
  const leaves = name === "b" ? [[7, 1], [13, -1]] : name === "a" ? [[4, -1], [10, 1]] : [[3, 1]];
  for (const [y, side] of leaves) { leaf(a, MID + (side < 0 ? 0 : 1), y, side, P); leaf(a, MID + (side < 0 ? 0 : 1) + side * 2, y + 1, side, P); }
  if (name === "tip") a.px(8, 11, P.m).px(8, 12, P.m).px(9, 12, P.l).px(10, 11, P.m).px(10, 10, P.l);
}

/** Command. Kelp cell (a, b, tip): a wavy three-pixel strand with leaf fronds on alternating sides; the tip thins to a point. */
function kelp(a, def, i, name) {
  const P = pal(def.c[0], def.c[1], shade(def.c[0], 0.4)), last = name === "tip" ? 9 : CELL - 1, phase = name === "b" ? 2 : 0;
  for (let y = 0; y <= last; y++) {
    const x = MID - 1 + Math.round(1.5 * Math.sin((Math.PI * 2 * (y + phase)) / (CELL - 1) * (phase ? -1 : 1)));
    const w = name === "tip" && y > 5 ? 1 : 3;
    for (let k = 0; k < w; k++) a.px(x + k, y, k === 0 ? P.l : k === w - 1 ? P.d : P.m);
  }
  const fronds = name === "tip" ? [[4, 1]] : name === "b" ? [[3, -1], [10, 1]] : [[6, 1], [12, -1]];
  for (const [y, side] of fronds) { a.ellipse(MID + side * 4, y, 3, 1.4, P.m).ellipse(MID + side * 4 - 1, y - 1, 1.6, 0.8, P.l).px(MID + side * 2, y, P.d); }
  if (name === "tip") a.px(8, 10, P.l).px(8, 11, P.m);
}

/** Command. Shell cell: a ribbed scallop fan (a), a spiral conch (b), a clam with a gap (c), a starfish (d). */
function shell(a, def, i) {
  const P = pal(def.c[0], def.c[1], mix(def.c[0], "#ffffff", 0.5));
  if (i === 0) {
    a.poly([[8, 15], [1, 9], [3, 6], [8, 4], [13, 6], [15, 9]], P.m);
    for (let k = -3; k <= 3; k++) a.line(8, 15, 8 + k * 2, 5 + Math.abs(k), k % 2 ? P.d : P.l);
    a.rect(6, 14, 5, 2, P.d).px(7, 14, P.l);
  }
  if (i === 1) { ball(a, 7, 11, 4.5, 3.8, P); a.poly([[10, 9], [15, 12], [10, 14]], P.m).poly([[2, 11], [0, 14], [4, 14]], P.d); a.line(5, 9, 9, 9, P.d).line(5, 11, 10, 11, P.d).px(6, 12, P.l).px(9, 13, P.d); }
  if (i === 2) { a.ellipse(8, 11, 6, 3.6, P.d).ellipse(8, 10, 6, 3, P.m).ellipse(7, 9, 3.5, 1.4, P.l); a.line(8, 8, 8, 12, P.d).line(5, 8, 4, 12, P.d).line(11, 8, 12, 12, P.d); a.rect(3, 13, 10, 1, P.x ?? P.d); }
  if (i === 3) {
    const star = pal("#e8906a", "#a8502e", "#ffc8a0");
    a.poly([[8, 7], [9.6, 11], [14, 11.5], [10.6, 14], [12, 15], [8, 13.2], [4, 15], [5.4, 14], [2, 11.5], [6.4, 11]], star.m);
    a.px(8, 9, star.l).px(7, 11, star.l).px(5, 12, star.l).px(8, 12, star.d).px(11, 12, star.d);
    return;
  }
}

/** Command. Small glowing mushrooms, four clusters: one, two, three, a tiny group of four. Bright caps with white spots, pale stems. */
function glowcapSmall(a, def, i) {
  const P = pal(def.c[0], def.c[1], mix(def.c[0], "#ffffff", 0.55)), stem = pal("#e4ecff", "#8e9ad0", "#ffffff");
  const clusters = [[[8, 7, 4.2]], [[5, 8, 3.4], [11, 5, 4.6]], [[3, 10, 2.8], [8, 6, 4.4], [13, 9, 3]], [[3, 11, 2.2], [6, 9, 2.6], [10, 10, 2.8], [13, 12, 2]]][i];
  for (const [x, y, r] of clusters) {
    a.rect(x - 1, y + 1, 2, CELL - y - 1, stem.m).px(x - 1, y + 1, stem.l).rect(x, y + 1, 1, CELL - y - 1, stem.d);
    ball(a, x, y, r, r * 0.7, P);
    a.rect(Math.round(x - r), y, Math.round(r * 2), 1, P.d);
    a.px(x - 1, y - 1, "#ffffff").px(x + 1, y, P.l);
  }
}

export const PLANT_PAINTERS = {sapling, tallgrass, flower, herb, vine, kelp, shell, glowcap: glowcapSmall};
