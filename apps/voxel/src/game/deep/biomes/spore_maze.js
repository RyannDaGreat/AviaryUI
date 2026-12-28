/**
 * Spore Maze (owner msg 301: "so many lame underground areas that don't really feel special"; the first one was an open mushroom cave, not a maze): a hedge maze of fungus under a hall roof in the Glowcap Deep.
 *
 *  - The hall: a flat floor and a roof HALL_H blocks over it, a few hundred blocks across, with a clear forecourt round the maze.
 *  - The maze (maze_geom.js): 33 by 33 cells of 4 blocks, hedge walls 6 high, a randomised depth-first search, so the passages wind a long way and most turns are dead ends. One gap in the outer wall is
 *    the way in (a lintel over it). A few dead ends hold a Spore Cache.
 *  - The haze: violet spore haze lies low in the passages and in a bank over the hedges. Standing in it slows you and swims your head (spore_watch.js). It hides the way and hides the middle.
 *  - The Old Cap: in the middle, a mushroom whose hollow stalk stands above the hedges with a glowing cap over it: the landmark you see from the forecourt. Inside the stalk is a chamber with the
 *    prize (a Hoard Chest) and the Maze Keeper, a mushroom man who spits spores and slams.
 *
 * Shape class H (per-column plan, then compares per cell), like the Glowcap Forest. Every decoration is a pure function of the cell and the plan (decorate.js slab independence).
 */
import {ID} from "../../blocks.js";
import {hash3, rand01, lerp, smoothstep} from "../../noise.js";
import {eachSpan, blobsNear} from "./field.js";
import {AIR, AREA, SIDE, PAD, FORCE_AIR, FORCE_ROCK, GROUPS, LENSES, bigPlace, biomeNoise, columnPos, spanRoom} from "./kit.js";
import {CS, colIndex} from "../../constants.js";
import {lensMiddle} from "./silk_geom.js";
import {CELL, HALL_H, KEEPER_AT, SIDES, PITCH, RADIUS, buildMaze, hedgeCell, oldCapCell, cacheAt, mazeRadius} from "./maze_geom.js";

const ID_NAME = "spore_maze";
/** Heights are blocks over the lens middle. The hall opens from HALL_FROM blocks inside the rim and is whole HALL_WHOLE in; the floor is GROUND over the middle (RIM_FLOOR at the rim) and the roof is HALL_H rows above it. */
const HALL_FROM = 6, HALL_WHOLE = 36, GROUND = -6, RIM_FLOOR = -2, ROOF_TOP = GROUND + HALL_H - 1;
/** A column is part of the open hall (maze, haze) when its hall share is over OPEN. */
const OPEN = 0.5;
/** Rock the shaper keeps over the roof and under the floor so the province's caves do not open into the hall. */
const ROOF_SEAL = 3, FLOOR_SEAL = 3;
/** The Old Cap reaches this far (blocks) from the heart; the maze reaches `mazeRadius()`. A column farther from the heart than HEART_REACH takes no part of either. */
const OLD_CAP_REACH = 11, HEART_REACH = mazeRadius() + 2;
/** Ground cover shares of a floor cell (cumulative): spore grass, glow bell, glowcap. */
const COVER = {grass: 0.2, bell: 0.25, cap: 0.28};
/** The haze: noise scale (blocks); the low bank lies HAZE_LOW cells over the floor (first and last row) where the noise is over HAZE_LOW_OVER; the high bank lies over the hedges (rows HAZE_HIGH) where it is over HAZE_HIGH_OVER;
 * neither comes nearer the heart than HAZE_CLEAR blocks (the court is clear) or farther than the maze (the forecourt is clear). */
const HAZE_SCALE = 6, HAZE_LOW = [1, 2], HAZE_LOW_OVER = 0.55, HAZE_HIGH = [8, 9], HAZE_HIGH_OVER = 0.2, HAZE_CLEAR = 14;
/** Glow vines under the hall's roof: chance per roof cell, and the longest. */
const ROOF_DANGLER = 0.02, ROOF_DANGLER_LONG = 3;
/** The Places spot stands within SPOT_NEAR blocks of a point SPOT_OUT blocks outside the entrance and looks at the heart; the finder probes a grid of PROBE_OFFSETS (blocks) round that point. */
const SPOT_NEAR = 9, SPOT_OUT = 9, PROBE_OFFSETS = [-6, -3, 0, 3, 6];
/** Share of floor cells of the hall that are glow turf (the rest moon turf). */
const GLOWTURF = 0.16;
/** The hash salt of the cell rolls. */
const SALT_CELL = 9811;

/** The block of a geometry kind. The cap's colour is one per lens (see `capColour`). */
const BLOCK_OF = {
  [CELL.hedge]: () => ID.spore_hedge, [CELL.lintel]: () => ID.lumstem, [CELL.lamp]: () => ID.glowcap, [CELL.stem]: () => ID.lumstem, [CELL.gill]: () => ID.lumgill,
  [CELL.chest]: () => ID.hoard_chest, [CELL.lantern]: () => ID.lantern_paper_warm,
};
const CAP_COLOURS = [() => ID.lumcap_violet, () => ID.lumcap_pink, () => ID.lumcap_blue];

/** The lens worlds (heart, maze) by seed and lens, so a column does not rebuild them. */
const WORLDS = new Map();

/**
 * Query (reads the warp noise). The world of one lens: its heart (the middle cell), its maze and the colour of its cap.
 *
 * @param {number} seed @param {{x: number, z: number, r: number, y: number}} blob - the lens @returns {{seed: number, heart: object, maze: object, capColour: number}}
 */
export function mazeWorld(seed, blob) {
  const key = `${seed}:${blob.x}:${blob.z}`;
  if (!WORLDS.has(key)) {
    const middle = lensMiddle(LENSES.warp(seed), blob.x, blob.z), heart = {...middle, cx: Math.floor(middle.x), cz: Math.floor(middle.z), mid: Math.round(blob.y)};
    const h = hash3(seed + SALT_CELL, Math.round(blob.x), 0, Math.round(blob.z));
    WORLDS.set(key, {seed, heart, maze: buildMaze(seed, h), capColour: Math.floor(rand01(hash3(h, 1, 0, 0)) * CAP_COLOURS.length)});
  }
  return WORLDS.get(key);
}

/**
 * Pure function. How whole the hall is at a column: 0 at the lens rim to 1 from HALL_WHOLE blocks in.
 *
 * @param {number} rim - blocks to the lens rim @returns {number}
 * @example hallShare(0) // 0
 * @example hallShare(HALL_WHOLE) // 1
 */
export const hallShare = rim => smoothstep(HALL_FROM, HALL_WHOLE, rim);

/** The decoration plan of the biome ID_NAME, found by decorate hooks through `env.ctx.plans`. */
export const planOf = env => env.mazePlan ??= env.ctx.plans.find(p => p?.owner === ID_NAME);

export const SPORE_MAZE = {
  id: ID_NAME, name: "Spore Maze, Hedge Maze", layer: "glowcap", danger: 3,
  place: {...bigPlace(GROUPS.mo_mid.id, [145, 175], 40, [-300, -620], [-190, -800]), first: true}, // the cell and weight of the old Spore Caves (so no other biome of the group moves); a set piece needs its whole shape (`first`: no region bites the hall)
  cave: 0.3, tunnel: 0.08,
  dry: true, // the layer's own standing water stays out of the hall
  /**
   * Query (reads the seeded noise and the lens table). The per-column plan: the floor and roof of every column, whether it is in the open hall, the heart and the maze of its lens.
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   * @returns {{owner: string, mid: Int16Array, floor: Int8Array, roof: Int8Array, open: Uint8Array, world: object}}
   */
  plan(ctx, D, code) {
    const col = ctx.bio, rect = {x0: ctx.x0 - PAD, z0: ctx.z0 - PAD, x1: ctx.x0 + SIDE - PAD - 1, z1: ctx.z0 + SIDE - PAD - 1};
    const blobs = blobsNear(D.seed, LENSES.groups, rect.x0, rect.z0, rect.x1, rect.z1).filter(b => b.code === code);
    if (!blobs.length) throw new Error("spore_maze: a column holds the biome but the lens table has no lens of it near");
    const here = [ctx.x0 + SIDE / 2, ctx.z0 + SIDE / 2], blob = blobs.reduce((a, b) => Math.hypot(a.x - here[0], a.z - here[1]) <= Math.hypot(b.x - here[0], b.z - here[1]) ? a : b);
    const world = mazeWorld(D.seed, blob), p = {owner: ID_NAME, mid: new Int16Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA), open: new Uint8Array(AREA), world};
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return;
      const share = hallShare(col.rim[i]), room = spanRoom(col, i);
      p.mid[k] = col.mid[i];
      p.floor[k] = Math.max(Math.round(lerp(RIM_FLOOR, GROUND, share)), -room.down + FLOOR_SEAL + 1);
      p.roof[k] = Math.min(Math.round(ROOF_TOP * share ** 0.6), room.up - ROOF_SEAL - 1);
      if (share >= OPEN) p.open[k] = 1;
    });
    return p;
  },
  /** Pure function. A new cave value: air from the floor to the roof, rock under and over them. Where the plan is empty, the province's value. */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    const f = plan.floor[k], r = plan.roof[k];
    if (col.mid[i] !== plan.mid[k] || r <= f + 1) return v;
    const rel = y - col.mid[i];
    if (rel >= f && rel <= r) return FORCE_AIR;
    if ((rel < f && rel >= f - FLOOR_SEAL) || (rel > r && rel <= r + ROOF_SEAL)) return Math.min(v, FORCE_ROCK);
    return v;
  },
  /** Pure function. Wall block of an exposed cell: glow turf and moon turf on the floor, else the layer's own rock. @example SPORE_MAZE.wall({floor: true, r: 0.05}) === ID.glowturf // true */
  wall: c => c.floor ? (c.r < GLOWTURF ? ID.glowturf : ID.moonturf) : 0,
  /** Command. The maze: the Old Cap, the hedges, the caches, the haze and the ground cover, by cell. A column outside the open hall has only cover. */
  decorate(env, cell) {
    const plan = planOf(env), k = (cell.z + PAD) * SIDE + cell.x + PAD, mid = plan.mid[k];
    if (!mid || cell.c !== AIR) return;
    const rel = cell.y - mid;
    if (rel < plan.floor[k] - 1 || rel > plan.roof[k] + 1) return; // a cave of the province over or under the hall is not part of it
    if (!plan.open[k] || !mazeCell(env, cell, plan, rel)) cover(env, cell, plan, k, rel);
  },
  /** Query. The Places spot stands in the forecourt, just outside the entrance. */
  spot: (w, x, y, z, {blob, seed}) => { const [ex, ez] = gatePoint(mazeWorld(seed, blob)); return Math.hypot(x + 0.5 - ex, z + 0.5 - ez) <= SPOT_NEAR; },
  /** Query. The Places finder tries the columns round the gate first (the gate lies off the probe rings of the lens). */
  probes: ({blob, seed}) => { const [gx, gz] = gatePoint(mazeWorld(seed, blob)); return PROBE_OFFSETS.flatMap(dz => PROBE_OFFSETS.map(dx => [Math.floor(gx) + dx, Math.floor(gz) + dz])); },
  /** Query. The Places spot looks at the heart: the Old Cap. */
  lookAt: ({blob, seed}) => lensMiddle(LENSES.warp(seed), blob.x, blob.z),
  fog: [0.016, 0.012, 0.034], // violet haze
  bed: "maze_hush",
  spawns: [["sporeling", 2], ["glowmoth", 3], ["cap_jelly", 1]],
  blurb: "A hedge maze of fungus under a hall roof. One gap in the outer wall, long winding passages, dead ends with a few baskets in them, and violet spore haze that slows you and makes your head swim. In the middle stands the Old Cap: a hollow mushroom with a chest inside and the Maze Keeper, who spits spores.",
  inspect: [
    "A hedge of clipped fungus, taller than you. The passage between two of them is three blocks wide.",
    "Spore haze. It drifts a little, and it makes your head swim.",
    "The Old Cap. Its cap glows from underneath and stands above the hedges.",
  ],
};

/**
 * Pure function. The world position (x, z) of the point SPOT_OUT blocks outside the entrance gap, on the axis of the gap.
 *
 * @param {{heart: {cx: number, cz: number}, maze: {entrance: {i: number, j: number, side: number}}}} world
 * @returns {number[]} [x, z]
 * @example gatePoint({heart: {cx: 0, cz: 0}, maze: {entrance: {i: 0, j: -16, side: 2}}}) // [0.5, -76.5]
 * @example gatePoint({heart: {cx: 100, cz: 0}, maze: {entrance: {i: 16, j: 0, side: 1}}}) // [177.5, 0.5]
 */
export function gatePoint({heart, maze}) {
  const {i, j, side} = maze.entrance, [dx, dz] = SIDES[side], out = PITCH + SPOT_OUT;
  return [heart.cx + PITCH * i + dx * out + 0.5, heart.cz + PITCH * j + dz * out + 0.5];
}

/**
 * Command. Writes a block into a cell of the window that holds `code` (air, by default) and that nothing else has taken. Returns whether it did.
 *
 * @param {object} env - decorate.js env @param {number} x @param {number} y @param {number} z - window cell (y is a world height) @param {number} id
 */
function place(env, x, y, z, id) {
  if (x < 0 || z < 0 || x >= CS || z >= CS || y <= env.wy0 || y >= env.wy1 - 1 || env.code(x, y, z) !== AIR) return false;
  const i = colIndex(x, y - env.wy0, z);
  if (env.w[i] !== 0) return false;
  env.w[i] = id;
  return true;
}

/**
 * Command. What the maze puts in an air cell, in order: the Old Cap, the hedges and the gate, the caches. Returns whether the cell was taken.
 *
 * @param {object} env @param {object} cell @param {object} plan @param {number} rel - cell height over the lens middle
 * @returns {boolean}
 */
function mazeCell(env, cell, plan, rel) {
  const {x, y, z, wx, wz} = cell, {world} = plan, {heart, maze} = world, u = wx - heart.cx, v = wz - heart.cz, gy = rel - GROUND;
  if (Math.abs(u) > HEART_REACH || Math.abs(v) > HEART_REACH) return false;
  const roll = rand01(hash3(env.seed + SALT_CELL, wx, y, wz));
  if (u * u + v * v <= OLD_CAP_REACH * OLD_CAP_REACH) {
    const kind = oldCapCell(u, v, gy, roll);
    if (kind) return place(env, x, y, z, kind >= CELL.capLow && kind <= CELL.capTop ? CAP_COLOURS[world.capColour]() : BLOCK_OF[kind]());
    if (gy === 0 && u === KEEPER_AT[0] && v === KEEPER_AT[1]) env.spawns.push({kind: "maze_keeper", x: wx + 0.5, y, z: wz + 0.5});
  }
  const hedge = hedgeCell(maze, u, v, gy, roll);
  if (hedge) return place(env, x, y, z, BLOCK_OF[hedge]());
  if (gy === 0 && cacheAt(maze, u, v)) return place(env, x, y, z, ID.spore_cache);
  return false;
}

/**
 * Command. Ground cover, haze and roof vines in a cell the maze did not take: spore grass, glow bells and glowcaps on turf; the haze (two banks) in the open hall; glow vines under the roof.
 *
 * @param {object} env @param {object} cell @param {object} plan @param {number} k @param {number} rel
 */
function cover(env, {x, y, z, wx, wz, floor, ceil, r}, plan, k, rel) {
  const gy = rel - plan.floor[k];
  if (floor) {
    const under = env.w[colIndex(x, y - 1 - env.wy0, z)];
    if (under !== ID.moonturf && under !== ID.glowturf) return;
    if (r < COVER.cap) place(env, x, y, z, r < COVER.grass ? ID.sporegrass : r < COVER.bell ? ID.lumbell : ID.glowcap);
  } else if (plan.open[k] && hazy(env, plan, wx, y, wz, gy)) {
    place(env, x, y, z, ID.spore_haze);
  } else if (ceil && plan.open[k] && r < ROOF_DANGLER) {
    const n = 1 + Math.floor(r / ROOF_DANGLER * ROOF_DANGLER_LONG);
    for (let d = 0; d < n; d++) if (!place(env, x, y - d, z, ID.dangler)) break;
  }
}

/**
 * Query (reads the seeded noise). Whether a cell holds haze: in the low bank (rows HAZE_LOW) or the high one (rows HAZE_HIGH) where the noise is high enough, never within HAZE_CLEAR blocks of the heart.
 *
 * @param {object} env @param {object} plan @param {number} wx @param {number} y @param {number} wz @param {number} gy - height over the floor
 * @returns {boolean}
 */
function hazy(env, plan, wx, y, wz, gy) {
  const low = gy >= HAZE_LOW[0] && gy <= HAZE_LOW[1], high = gy >= HAZE_HIGH[0] && gy <= HAZE_HIGH[1];
  if (!low && !high) return false;
  const {heart} = plan.world;
  const d = Math.hypot(wx - heart.cx, wz - heart.cz);
  if (d < HAZE_CLEAR || d > HEART_REACH) return false;
  return biomeNoise(env.seed, ID_NAME).n3(wx / HAZE_SCALE, y / HAZE_SCALE, wz / HAZE_SCALE) > (low ? HAZE_LOW_OVER : HAZE_HIGH_OVER);
}
