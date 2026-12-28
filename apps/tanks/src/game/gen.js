/**
 * Terrain generators. One function per theme; all take a seeded Rng and return a Terrain.
 * Heights are y values (smaller = higher on screen).
 */
import {W, H, BEDROCK_ROWS} from "./consts.js";
import {Rng, seedFrom} from "./rng.js";
import {probe, launchVelocity} from "./physics.js";
import {Terrain, AIR, DIRT, GRASS, BRICK, STONE} from "./terrain.js";

export const THEMES = [
  {id: "hills", name: "Hills", icon: "mdi:image-filter-hdr", blurb: "Rolling green hills, easy to read"},
  {id: "canyon", name: "Canyon", icon: "mdi:terrain", blurb: "Two rims, a deep gorge and a rock tower"},
  {id: "islands", name: "Islands", icon: "mdi:island", blurb: "Floating islands over an open drop"},
  {id: "caves", name: "Caves", icon: "mdi:mountain", blurb: "Chambers and tunnels inside a mountain"},
  {id: "ruins", name: "City ruins", icon: "mdi:domain", blurb: "Broken towers with holes and rubble"},
  {id: "glacier", name: "Glacier", icon: "mdi:snowflake", blurb: "Sharp ice ridges and snow"},
  {id: "plains", name: "Plains", icon: "mdi:minus", blurb: "Nearly flat ground"},
];

/**
 * Pure function. Smooth 1-D value noise from a lattice of random values.
 *
 * @param {Rng} rng
 * @param {number} cells - lattice size
 * @returns {(x:number) => number} function of x in lattice units, values in [0, 1]
 *
 * @example noise1(new Rng(3), 8)(2.5) // a value between 0 and 1, the same every time for seed 3
 */
export function noise1(rng, cells = 64) {
  const lattice = Array.from({length: cells + 2}, () => rng.next());
  return (x) => {
    const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f);
    const a = lattice[((i % cells) + cells) % cells], b = lattice[(((i + 1) % cells) + cells) % cells];
    return a + (b - a) * s;
  };
}

/** Pure function. Smooth 2-D value noise, values in [0, 1]. */
export function noise2(rng, size = 48) {
  const lattice = Array.from({length: size * size}, () => rng.next());
  /** Pure function. The lattice value at integer cell (i, j), wrapping at the edges. @example at(-1, 0) // the value of cell (size - 1, 0) */
  const at = (i, j) => lattice[(((j % size) + size) % size) * size + (((i % size) + size) % size)];
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const top = at(i, j) + (at(i + 1, j) - at(i, j)) * sx, bottom = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * sx;
    return top + (bottom - top) * sy;
  };
}

/** Pure function. Hermite step: 0 below a, 1 above b, smooth between. @example smoothstep(0, 10, 5) // 0.5 */
export const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Command. Fills columns from a height function: dirt below `top(x)`, a grass layer on top, bedrock at the bottom.
 */
function fillHeightfield(t, top, grass = 5) {
  for (let x = 0; x < t.w; x++) {
    const y0 = Math.max(0, Math.floor(top(x)));
    for (let y = y0; y < t.h; y++) t.mask[y * t.w + x] = y < y0 + grass ? GRASS : DIRT;
  }
}

/** Command. Writes the bedrock floor. */
function addBedrock(t) {
  for (let y = t.h - BEDROCK_ROWS; y < t.h; y++) for (let x = 0; x < t.w; x++) t.mask[y * t.w + x] = STONE;
}

const GENERATORS = {
  /** Command. Fills the terrain with rolling hills (writes t.mask). */
  hills(t, rng) {
    const n1 = noise1(rng, 64), n2 = noise1(rng, 64), n3 = noise1(rng, 64);
    const base = H * 0.62, amp = H * 0.2;
    fillHeightfield(t, (x) => base - amp * (0.62 * n1(x / 360) + 0.3 * n2(x / 140) + 0.08 * n3(x / 45)) + amp * 0.35);
  },
  /** Command. Fills the terrain with tall, sharp ridges (writes t.mask). */
  glacier(t, rng) {
    const n1 = noise1(rng, 64), n2 = noise1(rng, 64);
    const base = H * 0.66, amp = H * 0.3;
    fillHeightfield(t, (x) => base - amp * (0.7 * Math.abs(n1(x / 300) - 0.5) * 2 + 0.3 * n2(x / 90)) + 6, 7);
  },
  /** Command. Fills the terrain with one nearly flat field (writes t.mask). */
  plains(t, rng) {
    const n = noise1(rng, 64);
    fillHeightfield(t, (x) => H * 0.7 + 8 * n(x / 120));
  },
  /** Command. Fills the terrain with two plateaus, a deep gap and a central tower (writes t.mask). */
  canyon(t, rng) {
    const n1 = noise1(rng, 64), n2 = noise1(rng, 64);
    const left = H * (0.36 + 0.06 * rng.next()), right = H * (0.36 + 0.06 * rng.next()), floor = H * 0.8;
    const wallL = W * rng.range(0.27, 0.32), wallR = W * rng.range(0.68, 0.73), slope = rng.range(70, 110);
    fillHeightfield(t, (x) => {
      const inside = smoothstep(wallL - slope, wallL + slope, x) - smoothstep(wallR - slope, wallR + slope, x);
      const rim = left + (right - left) * smoothstep(0, W, x);
      return rim + (floor - rim) * inside + 16 * (n1(x / 90) - 0.5) + 6 * (n2(x / 30) - 0.5);
    });
    const tower = W * rng.range(0.46, 0.54), halfWidth = rng.range(30, 44), topY = H * rng.range(0.46, 0.56);
    for (let x = Math.floor(tower - halfWidth); x < tower + halfWidth; x++) {
      const edge = 1 - Math.abs(x - tower) / halfWidth;
      for (let y = Math.floor(topY + (1 - Math.sqrt(edge)) * 14); y < H - BEDROCK_ROWS; y++) if (t.mask[y * t.w + x] === AIR) t.mask[y * t.w + x] = y < topY + 8 ? GRASS : DIRT;
    }
  },
  /** Command. Fills the terrain with floating islands and no floor (writes t.mask, sets t.floorSolid). */
  islands(t, rng) {
    t.floorSolid = false;
    const count = rng.int(6, 8), n = noise1(rng, 64);
    for (let k = 0; k < count; k++) {
      const cx = (k + 0.5) / count * W + rng.range(-40, 40), cy = H * rng.range(0.34, 0.6);
      const half = rng.range(75, 135), depth = rng.range(70, 130), seed = rng.range(0, 60);
      for (let x = Math.max(0, Math.floor(cx - half)); x < Math.min(W, cx + half); x++) {
        const u = (x - cx) / half, shape = Math.pow(1 - u * u, 0.7);
        const top = cy - 14 * shape * (n(seed + x / 60)) , bottom = cy + depth * shape * (0.7 + 0.5 * n(seed + 9 + x / 40));
        for (let y = Math.floor(top); y < bottom; y++) if (y >= 0 && y < H && t.mask[y * t.w + x] === AIR) t.mask[y * t.w + x] = y < top + 5 ? GRASS : DIRT;
      }
    }
  },
  /** Command. Fills the terrain with a thick crust and flat-floored chambers inside (writes t.mask). */
  caves(t, rng) {
    const n = noise1(rng, 64), blob = noise2(rng, 48), surface = (x) => H * 0.2 + 60 * n(x / 300) + 14 * n(x / 70);
    fillHeightfield(t, surface, 5);
    const chambers = [];
    const rows = [H * 0.42, H * 0.62, H * 0.82];
    for (let k = 0; k < 8; k++) {
      const cx = (k + 0.5) / 8 * W + rng.range(-30, 30), floorY = rows[k % rows.length] + rng.range(-24, 24);
      const rx = rng.range(85, 140), ry = rng.range(70, 100);
      chambers.push({cx, floorY, rx, ry});
      for (let y = Math.floor(floorY - ry); y < floorY; y++) for (let x = Math.floor(cx - rx); x < cx + rx; x++) {
        const u = (x - cx) / rx, v = (y - floorY) / ry;
        if (u * u + v * v <= 1 && x > 0 && x < W && y > 0 && y < H - BEDROCK_ROWS - 4) t.mask[y * W + x] = AIR;
      }
    }
    chambers.sort((a, b) => a.cx - b.cx);
    for (let k = 0; k + 1 < chambers.length; k++) {  // a winding tunnel from each chamber to the next one
      const a = chambers[k], b = chambers[k + 1], steps = 24;
      for (let i = 0; i <= steps; i++) {
        const f = i / steps, wobble = Math.sin(f * Math.PI) * rng.range(-50, 50);
        t.carveCircle(a.cx + (b.cx - a.cx) * f, a.floorY - 26 + (b.floorY - a.floorY) * f + wobble, rng.range(22, 30), false);
      }
    }
    for (const index of [1, 4, 6]) {  // shafts from the surface so shells can drop in
      const c = chambers[index];
      t.carveCapsule(c.cx + rng.range(-30, 30), surface(c.cx) - 4, c.cx, c.floorY - c.ry + 20, 24);
    }
    for (let y = 0; y < H - BEDROCK_ROWS; y++) for (let x = 0; x < W; x++) {  // small side pockets from noise
      if (y > H * 0.3 && blob(x / 38, y / 30) > 0.86 && t.mask[y * W + x] !== AIR) t.mask[y * W + x] = AIR;
    }
    for (const c of chambers) {  // flat floors: refill below the floor line and re-grass it
      for (let x = Math.floor(c.cx - c.rx); x < c.cx + c.rx; x++) for (let y = Math.floor(c.floorY); y < c.floorY + 16 && y < H - BEDROCK_ROWS; y++) if (x > 0 && x < W) t.mask[y * W + x] = y < c.floorY + 4 ? GRASS : DIRT;
    }
  },
  /** Command. Fills the terrain with flat ground and broken brick towers (writes t.mask). */
  ruins(t, rng) {
    const n = noise1(rng, 64), ground = (x) => H * 0.8 + 10 * n(x / 100) + 5 * n(x / 25);
    fillHeightfield(t, ground, 3);
    let x = rng.range(20, 60);
    while (x < W - 100) {
      const width = Math.floor(rng.range(70, 130)), height = Math.floor(rng.range(130, 380));
      const x0 = Math.floor(x), x1 = Math.min(W - 1, x0 + width), jag = noise1(rng, 64), breakSide = rng.chance(0.5);
      for (let xx = x0; xx <= x1; xx++) {
        const u = (xx - x0) / width, cut = (breakSide ? 1 - u : u) * rng.range(0, 90) * jag(xx / 18) + 14 * jag(xx / 9);
        for (let y = Math.floor(ground(xx) - height + cut); y < ground(xx); y++) if (y >= 0) t.mask[y * W + xx] = BRICK;
      }
      for (let wy = ground(x0 + width / 2) - height + 48; wy < ground(x0) - 40; wy += 42) {  // window rows
        for (let wx = x0 + 14; wx + 16 < x1 - 8; wx += 30) if (rng.chance(0.65)) t.carveRect(wx, wy, wx + 14, wy + 20);
      }
      x = x1 + rng.range(40, 110);
    }
    for (let k = 0; k < 6; k++) t.addCircle(rng.range(40, W - 40), ground(W / 2) + 4, rng.range(14, 30), DIRT);
  },
};

/**
 * Command. Builds a world.
 *
 * @param {string} theme - one of THEMES' ids
 * @param {string|number} seed
 * @returns {Terrain} bedrock included when the theme has a floor
 *
 * @example generateWorld("hills", "abc").surfaceY(600) // the ground height in the middle, same for seed "abc"
 */
export function generateWorld(theme, seed) {
  const gen = GENERATORS[theme];
  if (!gen) throw new Error("Unknown terrain theme: " + theme);
  const t = new Terrain(W, H, theme !== "islands");
  gen(t, new Rng(seedFrom(seed) ^ seedFrom(theme)));
  if (t.floorSolid) addBedrock(t);
  t.sealBackdrop();
  t.dirty = {x0: 0, y0: 0, x1: W - 1, y1: H - 1}; t.changeBox = {x0: W, y0: H, x1: -1, y1: -1};
  return t;
}

/**
 * Command. Applies a list of edits (used by puzzles to shape a level). Each edit is
 * `{op: "rect"|"carveRect"|"circle"|"carveCircle", ...}` with x0,y0,x1,y1 or cx,cy,r and an optional `mat`.
 */
export function applyEdits(t, edits = []) {
  for (const e of edits) {
    if (e.op === "rect") t.addRect(e.x0, e.y0, e.x1, e.y1, e.mat ?? DIRT);
    else if (e.op === "carveRect") t.carveRect(e.x0, e.y0, e.x1, e.y1);
    else if (e.op === "circle") t.addCircle(e.cx, e.cy, e.r, e.mat ?? DIRT);
    else if (e.op === "carveCircle") t.carveCircle(e.cx, e.cy, e.r, false);
    else throw new Error("Unknown terrain edit: " + e.op);
  }
  t.changeBox = {x0: t.w, y0: t.h, x1: -1, y1: -1};
}

/**
 * Query. Candidate standing spots at column x: places where air above meets ground, with room for a tank and a flat bed.
 *
 * @returns {number[]} feet y values, top to bottom
 */
export function standingSpots(t, x) {
  const spots = [], CLEAR = 52, DEPTH = 12, FLAT = 12;
  for (let y = CLEAR; y < t.h - BEDROCK_ROWS - 2; y++) {
    if (t.get(x, y) === AIR || t.get(x, y - 1) !== AIR) continue;
    let free = true;
    for (let k = 1; k <= CLEAR && free; k++) if (t.get(x, y - k) !== AIR) free = false;
    let deep = true;
    for (let k = 0; k < DEPTH && deep; k++) if (t.get(x, y + k) === AIR) deep = false;
    const y0 = t.floorBelow(x - 11, y - FLAT), y1 = t.floorBelow(x + 11, y - FLAT);
    if (free && deep && Math.abs(y0 - y) <= FLAT && Math.abs(y1 - y) <= FLAT && t.get(x - 11, y - 12) === AIR && t.get(x + 11, y - 12) === AIR) spots.push(y);
  }
  return spots;
}

const REACH_ANGLE_STEP = 4;           // degrees between the barrel angles tried when checking that two tanks can hit each other
const REACH_POWER_STEP = 5;
const REACH_POWER_MIN = 20;
const REACH_SLACK = 60;                // a shell that ends this close to the other tank counts: a plain shell's blast reaches about this far
const REACH_MUZZLE_RISE = 14;          // the barrel is about this far above the feet
const SPAWN_TRIES = 40;                // layouts tried before giving up on mutual reach (some themes are mostly walls: play stays possible, the tanks can drive)

/**
 * Query. True if some plain shot from one spot lands within reach of the other (no wind, no moving). Spots are
 * {x, y} feet positions. Used so that no round starts with two tanks walled off from each other.
 *
 * @param {Terrain} t
 * @param {{x:number, y:number}} from
 * @param {{x:number, y:number}} to
 * @returns {boolean}
 */
export function canReach(t, from, to) {
  const g = {terrain: t, tanks: [], wind: 0}, dir = to.x >= from.x ? 1 : -1;
  for (let a = REACH_ANGLE_STEP; a < 90; a += REACH_ANGLE_STEP) {
    const angle = dir > 0 ? a : 180 - a;
    for (let power = REACH_POWER_MIN; power <= 100; power += REACH_POWER_STEP) {
      const v = launchVelocity(angle, power), r = probe(g, from.x, from.y - REACH_MUZZLE_RISE, v.vx, v.vy);
      if (Math.hypot(r.x - to.x, r.y - (to.y - REACH_MUZZLE_RISE)) < REACH_SLACK) return true;
    }
  }
  return false;
}

/**
 * Command. Picks start positions for `count` tanks, spread over equal slices of the world. Layouts where two tanks
 * cannot hit each other with any shot are redrawn (up to SPAWN_TRIES times), so a round is never unwinnable on arrival.
 *
 * @param {Terrain} t
 * @param {number} count
 * @param {Rng} rng
 * @returns {{x:number, y:number}[]} left to right; y is the feet position
 */
export function pickSpawns(t, count, rng) {
  let out;
  for (let attempt = 0; attempt < SPAWN_TRIES; attempt++) {
    out = layoutSpawns(t, count, rng);
    if (out.every((a, i) => out.every((b, j) => i === j || canReach(t, a, b)))) return out;
  }
  return out;
}

/** Command. One random layout: a standing spot in each slice of the world (advances rng). */
function layoutSpawns(t, count, rng) {
  const out = [];
  for (let k = 0; k < count; k++) {
    const x0 = Math.floor((k + 0.12) / count * t.w), x1 = Math.floor((k + 0.88) / count * t.w);
    const options = [];
    for (let x = Math.max(20, x0); x < Math.min(t.w - 20, x1); x += 5) for (const y of standingSpots(t, x)) options.push({x, y});
    if (!options.length) {  // no clean spot in this slice: take any in the world not near another tank
      for (let x = 20; x < t.w - 20; x += 5) for (const y of standingSpots(t, x)) if (out.every((s) => Math.abs(s.x - x) > 120)) options.push({x, y});
    }
    if (!options.length) throw new Error("No place to stand on this terrain");
    out.push(rng.pick(options));
  }
  return out;
}
