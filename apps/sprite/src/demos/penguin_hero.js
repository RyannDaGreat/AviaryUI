/**
 * Demo: "Pip the Penguin Explorer", an animated 32x32 character with Idle, Walk, Run and Jump cycles.
 * Pip is built from parts authored as ASCII art (head, torso, backpack, flippers, feet, scarf tail) and posed per frame
 * with offsets, a forward lean and row/column stretching for squash and stretch, so every frame shares one drawing.
 */
import {Raster} from "./draw.js";

export const meta = {id: "penguin_hero", name: "Pip the Penguin", description: "An explorer penguin with idle, walk, run and jump cycles."};

const SIZE = 32;
const GROUND = 30;        // bottom row of the feet when standing
const TORSO_X = 7;        // torso art left column at rest
const TORSO_BOTTOM = 28;  // torso bottom row at rest (the feet stand on the rows below)
const FOOT_X = 6;         // foot art left column relative to the torso art at rest
const SHADOW_X = 9;       // shadow centre relative to the torso art
const SHADOW_RADIUS = 7;  // shadow half-width when standing; it shrinks by 1 for every 2 px of height
const SHADOW_OPACITY = 0.5;

// Legend: ASCII character -> colour. Ramps run dark -> light; shadows lean blue/purple, highlights lean warm.
const INK = {
  o: "#1b1730", k: "#272a48", K: "#363d63", m: "#4b5a85", n: "#6f80a8",   // plumage (o is the outline)
  w: "#7d7fab", v: "#b3b5d3", W: "#e2e0ec", h: "#fffaf0",                 // belly and face
  y: "#6e2a2e", O: "#c2552d", Q: "#ec8a33", Y: "#ffc85a",                 // beak and feet
  r: "#45132e", s: "#8c1f3a", S: "#c93a3f", T: "#f06a4f",                 // scarf
  b: "#3a2629", c: "#6b4433", C: "#9c6b45", D: "#c9985c",                 // backpack and goggle strap
  g: "#1f5560", G: "#3fa3a8", H: "#a8eee4",                               // goggle lens
  u: "#8f8292", U: "#d6cabf",                                             // dust
};
const PALETTE = [..."okKmnwvWhyOQYrsSTbcCDgGHuU"].map(ch => INK[ch]);
/** Far-side parts are drawn one step darker on their ramp, so they sit behind. */
const FAR_INK = {...INK, Y: INK.Q, Q: INK.O, O: INK.y, y: INK.o};

// Head with goggles pushed up, a white face patch and the scarf wrap (last two rows). Columns line up with TORSO.
const HEAD = [
  ".......ooooo........",
  ".....oomnnKKoobb....",
  "...oonnmcccccbHGb...",
  "..occcccKKKKKbGgb...",
  "..ommKKKKKKWhhbbo...",
  ".ommKKKKKKWhWoWWk...",
  ".oKKKKKKKKWWWoWQYQy.",
  ".okKKKKKKKvWWWvOOy..",
  "..okkkKKKkkvvvwk....",
  "rSTTTTSSSSSSSSSSsr..",
  "rsSSSSSSSSSSsssssr..",
];
const HEAD_EYE = {x: 13, y: 5};   // top-left of the eye stamp inside HEAD
const EYES = {
  open: ["o.", "o."],
  half: ["W.", "o."],
  shut: ["W.", "oo"],
};
const TORSO = [
  ".okKKKKKwvvvvvvvk...",
  "okKKKKKWhhWWWWWWvk..",
  "omKKKKWhhWWWWWWWvk..",
  "omKKKKWhWWWWWWWWvk..",
  "okKKKKWWWWWWWWWvvk..",
  "okkKKKvWWWWWWWWvwk..",
  "okkkKKvvWWWWWWvvwk..",
  ".okkkKwvvvvvvvwwk...",
  "...ookkkkkkkkkk.....",
];
const TORSO_MID_ROW = 4;   // row duplicated / removed to stretch / squash the torso; rows above it lean
const TORSO_MID_COL = 10;  // column duplicated / removed to widen / narrow it
const PACK = [
  ".bbbbb.",
  "bDDDDCb",
  "bCCCccb",
  ".bbbbb.",
  "bCCCccb",
  "bCYCccb",
  "bcCcccb",
  "bccccbb",
  ".bbbbb.",
];
const PACK_AT = {x: -5, y: -1};   // backpack (bedroll on top) relative to the torso top-left
const PACK_MID_ROW = 5;

// Near flipper poses, lighter than the body so they read over it; `at` is the art's offset from the torso top-left.
const FLIPPERS = {
  down: {at: {x: 4, y: 1}, rows: [
    "..oo.",
    ".onmo",
    ".onmo",
    "onmKo",
    "omKKo",
    "omKo.",
    "oKo..",
    ".o...",
  ]},
  back: {at: {x: 1, y: 1}, rows: [
    "....oo.",
    "...onmo",
    "..onmKo",
    ".onmKo.",
    "omKKo..",
    "oKo....",
    ".o.....",
  ]},
  fwd: {at: {x: 5, y: 1}, rows: [
    ".oo....",
    "onmo...",
    "omnmo..",
    ".omKmo.",
    "..omKKo",
    "...ooKo",
    ".....o.",
  ]},
  up: {at: {x: 5, y: -4}, rows: [   // raised forward, flailing
    "...oo.",
    "..onmo",
    "..onmo",
    ".onmKo",
    ".omKo.",
    "omKKo.",
    "oKKo..",
    ".oo...",
  ]},
  out: {at: {x: -2, y: 1}, rows: [
    "....ooo.",
    "..oonmmo",
    ".onmmKo.",
    "oKKoo...",
    ".oo.....",
  ]},
};

const FOOT_LEG_ROWS = 2;   // top rows of each FEET drawing that are leg, not foot
// Feet: 5 wide, bottom row on the ground. The top rows are the leg, hidden behind the torso unless the body rises.
const FEET = {
  flat: [
    ".O...",
    ".O...",
    "OYQQ.",
    "yOOOy",
  ],
  heel: [   // heel lifted, pushing off the toes
    ".O...",
    ".OQ..",
    "..OQy",
    "..yOy",
  ],
  tip: [    // hanging in the air, toes pointing down
    ".O...",
    ".OQ..",
    ".OQQ.",
    "..yOy",
  ],
};

// Scarf tails; `at` places the right end of the first row relative to the head top-left (the knot sits at the back of the neck).
const TAILS = {
  hang: {at: {x: 2, y: 9}, rows: [
    ".rrrr",
    "rTSsr",
    "rSsr.",
    "rSr..",
    "rsr..",
    ".r...",
  ]},
  sway: {at: {x: 2, y: 9}, rows: [
    "..rrrr",
    ".rTSsr",
    "rSSsr.",
    "rSsr..",
    ".rr...",
  ]},
  flutter: {at: {x: 2, y: 9}, rows: [
    "....rrrr",
    ".rrrTSsr",
    "rSSSssr.",
    ".rssrr..",
    "..rr....",
  ]},
  stream: {at: {x: 2, y: 6}, rows: [   // blown back and up by the wind
    "rr.........",
    "rTSrr......",
    ".rsSSrrrr..",
    "..rrsSTTSsr",
    "....rrssssr",
    "......rrrr.",
  ]},
  wave: {at: {x: 2, y: 6}, rows: [
    "...........",
    "rrr........",
    "rTSrrrr....",
    ".rssSSTrrrr",
    "..rrrsssTsr",
    ".....rrrssr",
  ]},
  lift: {at: {x: 3, y: 2}, rows: [   // floating upward while falling
    ".rrr.....",
    "rTSSr....",
    ".rrsSr...",
    "...rSsr..",
    "..rSsr...",
    "..rsSr...",
    "...rsSrrr",
    "....rrssr",
    "......rr.",
  ]},
};

const PUFFS = {
  small: [".UU.", "UUUu", ".uu."],
  big: ["..UU.", ".UUUu", "UUuuu", ".uuu."],
  fade: [".U", "uu"],   // a puff thinning out
};

/**
 * Pure function. Rows of ASCII art with row `at` duplicated (extra > 0) or removed (extra < 0) |extra| times.
 *
 * @example resizeRows(["a", "b", "c"], 1, 1) // ["a", "b", "b", "c"]
 * @example resizeRows(["a", "b", "c", "d"], -2, 1) // ["a", "d"]
 */
export function resizeRows(rows, extra, at) {
  return extra >= 0 ? [...rows.slice(0, at), ...Array(extra).fill(rows[at]), ...rows.slice(at)] : [...rows.slice(0, at), ...rows.slice(at - extra)];
}

/**
 * Pure function. Rows of ASCII art with column `at` duplicated (extra > 0) or removed (extra < 0) |extra| times.
 *
 * @example resizeCols(["abc", "def"], 1, 1) // ["abbc", "deef"]
 * @example resizeCols(["abcd"], -1, 1) // ["acd"]
 */
export function resizeCols(rows, extra, at) {
  return rows.map(row => extra >= 0 ? row.slice(0, at) + row[at].repeat(extra) + row.slice(at) : row.slice(0, at) + row.slice(at - extra));
}

/**
 * Pure function. Lean ASCII art forward: rows above `split` shift right by `shift` columns (rows stay the same length).
 *
 * @example shearTop(["ab", "cd"], 1, 1) // [".ab", "cd."]
 */
export function shearTop(rows, shift, split) {
  const pad = ".".repeat(shift);
  return rows.map((row, i) => i < split ? pad + row : row + pad);
}

/**
 * Pure function. A part reference as {pose, x, y}: a pose name alone means no offset.
 *
 * @example partRef("sway") // {pose: "sway", x: 0, y: 0}
 * @example partRef({pose: "up", y: -1}) // {pose: "up", x: 0, y: -1}
 */
export function partRef(ref) {
  return typeof ref === "string" ? {pose: ref, x: 0, y: 0} : {x: 0, y: 0, ...ref};
}

/**
 * Pure function. Fill in a partial pose with the rest pose's values.
 *
 * @example withDefaults({eye: "shut"}).eye // "shut"
 * @example withDefaults({tail: "sway"}).tail // {pose: "sway", x: 0, y: 0}
 */
export function withDefaults(pose) {
  const p = {
    x: 0, y: 0, stretch: 0, widen: 0, lean: 0, head: {x: 0, y: 0}, eye: "open", flipper: "down", tail: "hang",
    near: {pose: "flat", x: 0, lift: 0}, far: {pose: "flat", x: -3, lift: 0}, air: 0, fx: [], duration: 100, ...pose,
  };
  return {...p, flipper: partRef(p.flipper), tail: partRef(p.tail)};
}

/**
 * Command. Draw a soft ground shadow on a raster: a wide row at the feet and a narrower row under it.
 *
 * @example groundShadow(new Raster(32, 32), 16, 7).get(16, 31) !== 0 // true
 */
export function groundShadow(raster, cx, radius) {
  raster.rect(cx - radius, GROUND, 2 * radius + 1, 1, INK.o);
  const inset = Math.ceil(radius / 3);
  if (radius > 2) raster.rect(cx - radius + inset, GROUND + 1, 2 * (radius - inset) + 1, 1, INK.o);
  return raster;
}

/**
 * Pure function (returns new rasters). Draw one pose of Pip.
 *
 * @param {object} p - a full pose (see withDefaults): torso offset/stretch/lean, head offset, eye, flipper, feet, tail, air height, fx
 * @returns {{body: Raster, shadow: Raster, fx: Raster|null}} 32x32 rasters for the Body, Shadow and FX layers
 *
 * @example drawPose(withDefaults({})).body.get(20, 25) !== 0 // true (the belly)
 */
export function drawPose(p) {
  const body = new Raster(SIZE, SIZE);
  const torso = shearTop(resizeCols(resizeRows(TORSO, p.stretch, TORSO_MID_ROW), p.widen, TORSO_MID_COL), p.lean, TORSO_MID_ROW);
  const tx = TORSO_X + p.x - Math.floor(p.widen / 2), bottom = TORSO_BOTTOM + p.y, ty = bottom - torso.length + 1;
  const hx = TORSO_X + p.x + p.lean + p.head.x, hy = ty - HEAD.length + p.head.y;
  const foot = (f, ink, fromRow = 0) => {
    const rows = FEET[f.pose];
    const footBottom = p.air ? bottom + rows.length - 1 - f.lift : GROUND - f.lift;
    body.art(TORSO_X + p.x + FOOT_X + f.x, footBottom - rows.length + 1 + fromRow, rows.slice(fromRow), ink);
  };
  const tail = TAILS[p.tail.pose], flipper = FLIPPERS[p.flipper.pose];

  body.art(tx + p.lean + PACK_AT.x, ty + PACK_AT.y, resizeRows(PACK, Math.trunc(p.stretch / 2), PACK_MID_ROW), INK);
  foot(p.far, FAR_INK);
  foot(p.near, INK);
  body.art(tx, ty, torso, INK);
  foot(p.near, INK, FOOT_LEG_ROWS);
  body.art(hx, hy, HEAD, INK);
  body.art(hx + HEAD_EYE.x, hy + HEAD_EYE.y, EYES[p.eye], INK);
  body.art(hx + tail.at.x - tail.rows[0].length + 1 + p.tail.x, hy + tail.at.y + p.tail.y, tail.rows, INK);
  body.art(tx + p.lean + flipper.at.x + p.flipper.x, ty + flipper.at.y + p.flipper.y, flipper.rows, INK);

  // At least radius 1: higher jumps would give a negative width and the shadow would vanish.
  const shadow = groundShadow(new Raster(SIZE, SIZE), TORSO_X + SHADOW_X + p.x, Math.max(1, SHADOW_RADIUS - Math.round(p.air / 2)));
  const fx = p.fx.length ? new Raster(SIZE, SIZE) : null;
  p.fx.forEach(e => fx.art(e.x, e.y, PUFFS[e.kind], INK));
  return {body, shadow, fx};
}

// ---- Animation cycles: lists of partial poses (see withDefaults) ----

const IDLE = [
  {duration: 240},
  {duration: 180, stretch: 1, tail: "sway"},
  {duration: 240, stretch: 1, tail: "sway", flipper: {pose: "down", y: -1}},
  {duration: 80, stretch: 1, eye: "shut", flipper: {pose: "down", y: -1}},
  {duration: 160, eye: "half"},
  {duration: 220, widen: 1, tail: "sway"},
];

/**
 * Pure function. One foot's path through a cycle, read from a table of [pose, x, lift] keys, started `phase` frames late.
 *
 * @example footPath([["flat", 2, 0], ["heel", -2, 0]], 1, -1) // [{pose: "heel", x: -3, lift: 0}, {pose: "flat", x: 1, lift: 0}]
 */
export function footPath(keys, phase, dx) {
  return keys.map((_, i) => {
    const [pose, x, lift] = keys[(i + phase) % keys.length];
    return {pose, x: x + dx, lift};
  });
}

const WALK_STEP = [["flat", 3, 0], ["flat", 2, 0], ["flat", 0, 0], ["heel", -2, 0], ["heel", -3, 0], ["flat", -2, 1], ["flat", 0, 2], ["flat", 2, 1]];
const WALK_NEAR = footPath(WALK_STEP, 0, 0), WALK_FAR = footPath(WALK_STEP, 4, -1);
const WALK_BOB = [0, 1, 0, -1, 0, 1, 0, -1];
const WALK_HEAD = [0, 0, 1, 1, 0, 0, -1, -1];   // waddle: the head rocks over the planted foot
const WALK_FLIPPER = ["back", "back", "down", "fwd", "fwd", "fwd", "down", "back"];
const WALK_TAIL = ["sway", "flutter", "flutter", "sway", "sway", "flutter", "flutter", "sway"];
const WALK = WALK_STEP.map((_, i) => ({
  duration: 100, y: WALK_BOB[i], near: WALK_NEAR[i], far: WALK_FAR[i], head: {x: WALK_HEAD[i], y: 0},
  flipper: WALK_FLIPPER[i], tail: WALK_TAIL[i],
}));

const RUN_STEP = [["flat", 4, 0], ["flat", 1, 0], ["heel", -3, 1], ["tip", -6, 2], ["tip", -4, 3], ["flat", 0, 4], ["flat", 3, 3], ["flat", 5, 1]];
const RUN_NEAR = footPath(RUN_STEP, 0, 0), RUN_FAR = footPath(RUN_STEP, 4, -1);
const RUN_BOB = [0, -1, -2, -1, 0, -1, -2, -1];
const RUN_FLIPPER = ["back", "back", "out", "out", "back", "back", "out", "out"];
const RUN_TAIL = ["stream", "wave", "stream", "wave", "stream", "wave", "stream", "wave"];
const RUN_DUST = {2: [{kind: "small", x: 8, y: 27}], 3: [{kind: "fade", x: 5, y: 26}], 6: [{kind: "small", x: 8, y: 27}], 7: [{kind: "fade", x: 5, y: 26}]};
const RUN = RUN_STEP.map((_, i) => ({
  duration: 70, x: 1, y: RUN_BOB[i], lean: 1, head: {x: 2, y: 1}, stretch: -1, near: RUN_NEAR[i], far: RUN_FAR[i],
  flipper: RUN_FLIPPER[i], tail: {pose: RUN_TAIL[i], y: 1}, fx: RUN_DUST[i] ?? [],
}));

const AIR_FEET = {near: {pose: "tip", x: 0, lift: 0}, far: {pose: "tip", x: -3, lift: 0}};
const JUMP = [
  {duration: 120, stretch: -2, widen: 1, flipper: "back"},
  {duration: 60, stretch: 2, widen: -1, y: -3, air: 3, ...AIR_FEET, flipper: "back", tail: {pose: "hang", y: 1},
    fx: [{kind: "small", x: 7, y: 27}, {kind: "small", x: 21, y: 27}]},
  {duration: 80, stretch: 1, y: -7, air: 7, ...AIR_FEET, flipper: "out", tail: {pose: "hang", y: 1}},
  {duration: 160, y: -8, air: 8, near: {pose: "flat", x: 0, lift: 1}, far: {pose: "flat", x: -3, lift: 0}, flipper: "out", tail: "sway"},
  {duration: 90, stretch: 1, y: -6, air: 6, near: {pose: "flat", x: 0, lift: 0}, far: {pose: "flat", x: -3, lift: 0}, flipper: "up", tail: "lift"},
  {duration: 60, stretch: 1, y: -2, air: 2, near: {pose: "flat", x: 1, lift: -1}, far: {pose: "flat", x: -3, lift: -1}, flipper: "up", tail: "lift"},
  {duration: 100, stretch: -3, widen: 2, flipper: {pose: "out", y: 1}, tail: {pose: "flutter", y: -1},
    fx: [{kind: "big", x: 5, y: 27}, {kind: "big", x: 23, y: 27}]},
  {duration: 120, stretch: -1, widen: 1, tail: "sway", fx: [{kind: "fade", x: 4, y: 26}, {kind: "fade", x: 25, y: 26}]},
];

const CYCLES = [
  {name: "Idle", color: "#5aa9e6", poses: IDLE},
  {name: "Walk", color: "#7bd389", poses: WALK},
  {name: "Run", color: "#f5a623", poses: RUN},
  {name: "Jump", color: "#e8505b", poses: JUMP},
];

/** Pure function. Build the demo project. Returns ProjectData. */
export default function build() {
  const poses = CYCLES.flatMap(c => c.poses).map(withDefaults);
  const cels = {};
  const tags = [];
  let from = 0;
  CYCLES.forEach(c => { tags.push({name: c.name, from, to: from + c.poses.length - 1, color: c.color, direction: "forward"}); from += c.poses.length; });
  poses.forEach((p, f) => {
    const {body, shadow, fx} = drawPose(p);
    cels[`0:${f}`] = shadow.data;
    cels[`1:${f}`] = body.data;
    if (fx) cels[`2:${f}`] = fx.data;
  });
  return {
    name: "Pip the Penguin", width: SIZE, height: SIZE, palette: PALETTE,
    layers: [
      {name: "Shadow", kind: "pixels", visible: true, opacity: SHADOW_OPACITY},
      {name: "Body", kind: "pixels", visible: true, opacity: 1},
      {name: "FX", kind: "pixels", visible: true, opacity: 1},
    ],
    frames: poses.map(p => ({duration: p.duration})),
    tags, cels, tileset: null,
  };
}
