/**
 * Silk Warren (owner msg 301: "I kind of expected a giant spider web with some giant spiders", not "a mediocre looking cave"): a web cavern in the Glowcap Deep.
 *
 *  - The warren: the rim of the lens is a ring of low moss tunnels hung with sheets of silk, cocoons and egg sacs. They lead inward.
 *  - The great cavern: inside the tunnels one huge dome opens, tall enough to hold a roof of web. Rock pillars hold up the roof; a cable runs between neighbouring pillars and
 *    silk hangs from it like a curtain (silk_geom.js). Cocoons hang from the roof, egg sacs sit along the walls.
 *  - The heart: in the middle the floor is flat and a low dais stands in a Great Web, a dome of silk with spokes, rings and three doorways. A shaft of pale light comes down through its top.
 *    The matron's hoard chest is on the dais and the Silk Matron lives there (a spawn point on the dais).
 *  - The spiders: giant spiders on the floor (they crawl up walls and over the roof), thread spiders hung from the roof, spiderlings from the egg sacs (bestiary/underground/spiders.js). Touching silk sends a tremor to them (silk_watch.js).
 *
 * Shape class H (per-column plan, then compares per cell), like the Still Cenote. Every decoration is a pure function of the cell and the plan (decorate.js slab independence):
 * the plan holds the heart and the pillar and edge lists of the column, all drawn from the seed and the lens.
 */
import {ID} from "../../blocks.js";
import {CS} from "../../constants.js";
import {hash3, rand01, lerp, smoothstep} from "../../noise.js";
import {eachSpan, blobsNear} from "./field.js";
import {AIR, ROCK, AREA, SIDE, PAD, FORCE_AIR, FORCE_ROCK, GROUPS, LENSES, bigPlace, biomeNoise, columnPos, spanRoom} from "./kit.js";
import {put, stackUp, NOOK_REACH} from "./nook_props.js";
import {DOME, PILLAR_RADIUS, pillarsNear, pillarDepth, pillarEdges, edgeCell, domeCell, doorway, lensMiddle} from "./silk_geom.js";

/** Heights are blocks over the lens middle. The cavern opens from CAVERN_FROM blocks inside the rim and is whole CAVERN_WHOLE blocks in; its roof reaches ROOF_MAX and its floor FLOOR_DEPTH under the middle. */
const CAVERN_FROM = 14, CAVERN_WHOLE = 66, ROOF_MAX = 42, ROOF_NOISE = 5, FLOOR_DEPTH = 14, FLOOR_NOISE = 5, LUMP_SCALE = 30;
/** The arena round the heart: its radius (the floor is flat inside), the width it eases over, the floor level, the roof level (over the dome), and the dais (radius, rise over the floor). */
const ARENA_R = 40, ARENA_EASE = 12, ARENA_FLOOR = -10, ARENA_ROOF = 40, DAIS_R = 7, DAIS_RISE = 2;
/** Rock the shaper keeps over the roof and under the floor so the province's caves do not open into the cavern. */
const ROOF_SEAL = 3, FLOOR_SEAL = 3;
/** The pillars: no pillar within KEEP_OUT blocks of the heart; a column is part of the web hall (pillars, edges) when its cavern share is over OPEN; a pillar flares by FLARE at both ends. */
const KEEP_OUT = ARENA_R + 8, OPEN = 0.55, FLARE = 2, WAIST = 1;
/** Hash salts and the noise scale (blocks) of the holes torn in a sheet, and the noise value over which a cell is a hole. */
const SALT = {egg: 9621, hang: 9622, pile: 9623, bones: 9624, curtain: 9625, dust: 9626, spawn: 9627};
const TEAR_SCALE = 3.6, TEAR_OVER = 0.42;
/** Chances per floor cell: an egg sac at a wall, away from one, a cocoon pile in the arena's ring, bones round the dais. A roof cell hangs a cocoon with ROOF_COCOON; the arena ring hangs more. */
const EGG_WALL = 0.02, EGG_OPEN = 0.0012, PILE = 0.035, BONES = 0.06, ROOF_COCOON = 0.0035, VICTIM_SHARE = 0.16;
/** Chances per cell of a spawn point of a giant spider (on a floor cell) and of a thread spider (under a roof cell), in the cavern outside the arena: the matron holds the arena. */
const GIANT_SHARE = 0.0005, THREAD_SHARE = 0.0004;
/** A thread spider is made this many cells under the roof (its thread; the creature settles at its own hang height). */
const THREAD_DROP = 1;
/** A hanging cocoon: the cable above it is [least, most] cells; a pile is 1 to PILE_HIGH cocoons. */
const HANG = [2, 8], PILE_HIGH = 2;
/** The ring (blocks from the heart) where the cocoon piles and the bones lie. */
const PILE_RING = [DAIS_R + 2, ARENA_R - 3], BONES_RING = [DAIS_R, DAIS_R + 7];
/** The tunnels of the rim: a curtain plane every CURTAIN_X blocks along x and CURTAIN_Z along z, broken into patches (CURTAIN_PATCH blocks wide, CURTAIN_BAND high) of which CURTAIN_SHARE hang. */
const CURTAIN_X = 9, CURTAIN_Z = 11, CURTAIN_PATCH = 5, CURTAIN_BAND = 7, CURTAIN_SHARE = 0.5;
/** Share of roof cells in the tunnels with a bit of web in the corner. */
const DUST = 0.1;

const ID_NAME = "silk_warren";
/** The Places spot stands this far from the heart: [nearest, farthest] blocks (outside the Great Web, inside the arena's reach so the dome fills the view). */
const SPOT_RING = [DOME.radius + 6, ARENA_R + 40];

/**
 * Pure function. The heart, the cavern and the pillars of one column are all this plan's: where the lens middle is, the floor and roof of every cell, the pillars and edges.
 * The cavern's share of a cell comes from its distance to the rim (`rimEase`), the arena's from its distance to the heart.
 *
 * @param {number} rim - blocks to the lens rim @param {number} heartDistance - blocks to the heart
 * @returns {{cavern: number, arena: number}} 0..1 each
 * @example caverShares(0, 100).cavern // 0
 * @example caverShares(66, 100).cavern // 1
 * @example caverShares(66, 5).arena // 1
 * @example caverShares(66, 100).arena // 0
 */
export const caverShares = (rim, heartDistance) => ({cavern: smoothstep(CAVERN_FROM, CAVERN_WHOLE, rim), arena: 1 - smoothstep(ARENA_R, ARENA_R + ARENA_EASE, heartDistance)});

/**
 * Pure function. The floor and roof of the cavern at a column (blocks over the lens middle), before the lens clips them.
 *
 * @param {{cavern: number, arena: number}} share @param {number} heartDistance @param {number} lumpFloor @param {number} lumpRoof - noise in [-1, 1]
 * @returns {{floor: number, roof: number}}
 * @example caveFloorRoof({cavern: 0, arena: 0}, 100, 0, 0).roof // 0
 * @example caveFloorRoof({cavern: 1, arena: 1}, 20, 1, 1) // {floor: -10, roof: 47}
 * @example caveFloorRoof({cavern: 1, arena: 1}, 0, 0, 0).floor // -8 (the dais)
 */
export function caveFloorRoof({cavern, arena}, heartDistance, lumpFloor, lumpRoof) {
  const wild = {floor: -FLOOR_DEPTH * cavern + FLOOR_NOISE * lumpFloor * cavern, roof: ROOF_MAX * Math.pow(cavern, 0.6) + ROOF_NOISE * lumpRoof * cavern};
  const dais = DAIS_RISE * (1 - smoothstep(DAIS_R - 2, DAIS_R + 2, heartDistance));
  return {floor: Math.round(lerp(wild.floor, ARENA_FLOOR + dais, arena)), roof: Math.round(lerp(wild.roof, Math.max(wild.roof, ARENA_ROOF), arena))};
}

/** The decoration plan of the biome ID_NAME, found by decorate hooks through `env.ctx.plans`. */
export const planOf = env => env.silk ??= env.ctx.plans.find(p => p?.owner === ID_NAME);

export const SILK_WARREN = {
  id: ID_NAME, name: "Silk Warren", layer: "glowcap", danger: 3,
  place: bigPlace(GROUPS.mo_nook.id, [105, 150], 56, [-250, -600], [-150, -720]),
  cave: 0.42, tunnel: 0.12,
  dry: true, // no standing water in the web hall
  ambient: 1.5, // the web is pale: a little more of the least light lets its shapes read at a distance
  /**
   * Query (reads the seeded noise and the lens table). The per-column plan.
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   * @returns {{owner: string, mid: Int16Array, floor: Int8Array, roof: Int8Array, pillar: Float32Array, open: Uint8Array, heart: {x: number, z: number, cx: number, cz: number}, edges: object[]}}
   */
  plan(ctx, D, code) {
    const col = ctx.bio, n = biomeNoise(D.seed, "silk"), rect = {x0: ctx.x0 - PAD, z0: ctx.z0 - PAD, x1: ctx.x0 + SIDE - PAD - 1, z1: ctx.z0 + SIDE - PAD - 1};
    const blobs = blobsNear(D.seed, LENSES.groups, rect.x0, rect.z0, rect.x1, rect.z1).filter(b => b.code === code);
    if (!blobs.length) throw new Error("silk_warren: a column holds the biome but the lens table has no lens of it near");
    const here = [ctx.x0 + SIDE / 2, ctx.z0 + SIDE / 2], blob = blobs.reduce((a, b) => Math.hypot(a.x - here[0], a.z - here[1]) <= Math.hypot(b.x - here[0], b.z - here[1]) ? a : b);
    const middle = lensMiddle(LENSES.warp(D.seed), blob.x, blob.z), heart = {...middle, cx: Math.floor(middle.x), cz: Math.floor(middle.z), mid: Math.round(blob.y)};
    const pillars = pillarsNear(D.seed, rect, PILLAR_RADIUS[1] + 1, heart, KEEP_OUT);
    const p = {owner: ID_NAME, mid: new Int16Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA), pillar: new Float32Array(AREA).fill(-1), open: new Uint8Array(AREA), heart,
      edges: pillarEdges(D.seed, rect, heart, KEEP_OUT)};
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return;
      const [x, z] = columnPos(ctx, k), dh = Math.hypot(x + 0.5 - heart.x, z + 0.5 - heart.z), share = caverShares(col.rim[i], dh), room = spanRoom(col, i);
      const fr = caveFloorRoof(share, dh, n.n2(x / LUMP_SCALE, z / LUMP_SCALE), n.n2(x / LUMP_SCALE + 50, z / LUMP_SCALE));
      p.mid[k] = col.mid[i];
      p.floor[k] = Math.max(fr.floor, -room.down + FLOOR_SEAL + 1);
      p.roof[k] = Math.min(fr.roof, room.up - ROOF_SEAL - 1);
      if (share.cavern >= OPEN) { p.open[k] = 1; p.pillar[k] = pillarDepth(pillars, x + 0.5, z + 0.5); }
    });
    return p;
  },
  /** Pure function. A new cave value: air from the floor to the roof, rock under and over them, and rock in a pillar (it narrows toward its middle height). Where the plan is empty, the province's value. */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    const f = plan.floor[k], r = plan.roof[k];
    if (col.mid[i] !== plan.mid[k] || r <= f + 1) return v;
    const rel = y - col.mid[i];
    if (rel >= f && rel <= r) {
      const u = (rel - f) / (r - f), flare = FLARE * (2 * u - 1) ** 2;
      return plan.pillar[k] + flare - WAIST > 0 ? FORCE_ROCK : FORCE_AIR;
    }
    if ((rel < f && rel >= f - FLOOR_SEAL) || (rel > r && rel <= r + ROOF_SEAL)) return Math.min(v, FORCE_ROCK);
    return v;
  },
  /** Pure function. Wall block of an exposed cell: dark peat and moss stone on the floor, moss stone in patches on walls and roof, else the layer's own rock. @example SILK_WARREN.wall({floor: true, r: 0.1}) === ID.peat // true */
  wall: c => c.floor ? (c.r < 0.45 ? ID.peat : c.r < 0.75 ? ID.mossstone : 0) : c.r < 0.3 ? ID.mossstone : 0,
  /** Command. The web: the Great Web over the heart, the cables and curtains between the pillars, hanging cocoons, egg sacs, and in the rim tunnels the curtains. */
  decorate(env, cell) {
    const {x, y, z, wx, wz, c} = cell;
    if (c !== AIR) return;
    const plan = planOf(env), k = (z + PAD) * SIDE + x + PAD, mid = plan.mid[k];
    if (!mid) return;
    const rel = y - mid;
    if (plan.open[k]) {
      if (rel < plan.floor[k] - 1 || rel > plan.roof[k] + 1) return; // a cave of the province over or under the hall is not part of it
      if (!heartCell(env, cell, plan, rel) && !edgeWeb(env, cell, plan, k, rel)) cavernProps(env, cell, plan, k, rel);
    } else tunnelProps(env, cell, rel);
  },
  /** Query. The Places spot stands in the cavern, outside the Great Web and in sight of it: SPOT_RING blocks from the heart. */
  spot: (w, x, y, z, {blob, seed}) => { const h = lensMiddle(LENSES.warp(seed), blob.x, blob.z); return Math.hypot(x + 0.5 - h.x, z + 0.5 - h.z) >= SPOT_RING[0] && Math.hypot(x + 0.5 - h.x, z + 0.5 - h.z) <= SPOT_RING[1]; },
  /** Query. The Places spot looks at the heart. */
  lookAt: ({blob, seed}) => lensMiddle(LENSES.warp(seed), blob.x, blob.z),
  boss: "silk_matron", // the lair keeper of the hoard chest at the heart (deep/biomes/lairs.js); she is also a spawn point on the dais, so she is there on the first visit (the kind's cap is 1)
  fog: [0.016, 0.018, 0.020], // grey silk
  bed: "web_hush",
  spawns: [["giant_spider", 3], ["spiderling", 3], ["cave_crawler", 2], ["gloombat", 2]],
  blurb: "A giant spider web cave: a huge cavern roofed with silk. Rock pillars hold up the roof, cables run between them with silk hanging like curtains, cocoons hang from the roof, and in the middle a dome of silk stands over a hoard. Giant spiders crawl on the walls and the roof, and the Silk Matron waits in the middle. A web slows you, a sword cuts it, and any web you touch tells the spiders where you are.",
  inspect: [
    "Silk, wound in sheets. Whatever spun it was bigger than a hand.",
    "A cable of silk as thick as an arm. It hums when you touch it.",
    "A cocoon, hung up to keep. It is not empty.",
    "The web shivers when you touch it. Somewhere in the dark, something turns toward you.",
  ],
};

/**
 * Command. What the heart of the web hall puts in a cell: the Great Web (a dome of silk with spokes, rings, tears and three doorways), the light shaft through its top, the hoard chest on the dais,
 * the cocoon piles and bones round it, and the matron's spawn point. Returns whether the cell was taken (the caller then skips the rest).
 *
 * @param {object} env @param {object} cell @param {object} plan @param {number} rel - cell height over the lens middle
 * @returns {boolean}
 */
function heartCell(env, {x, y, z, wx, wz, floor, r}, plan, rel) {
  const {heart} = plan, dx = wx + 0.5 - heart.x, dz = wz + 0.5 - heart.z, dh = Math.hypot(dx, dz);
  if (dh < DOME.radius + 1) {
    const dy = rel + 0.5 - ARENA_FLOOR, shape = domeCell(dx, dy, dz);
    if (shape && !doorway(env.seed, dx, dy, dz) && !torn(env, wx, y, wz)) { put(env, x, y, z, shape === "cable" ? ID.silk_cable : sheetId(shape)); return true; }
  }
  if (wx === heart.cx && wz === heart.cz) {
    if (floor) { put(env, x, y, z, ID.hoard_chest); return true; }
    if (rel < plan.roof[(z + PAD) * SIDE + x + PAD]) return put(env, x, y, z, ID.light_shaft);
  }
  if (wx === heart.cx + SPAWN_OFFSET && wz === heart.cz && floor) env.spawns.push({kind: "silk_matron", x: wx + 0.5, y, z: wz + 0.5});
  if (floor && dh >= PILE_RING[0] && dh < PILE_RING[1] && rand01(hash3(env.seed + SALT.pile, wx, y, wz)) < PILE) {
    const roll = rand01(hash3(env.seed + SALT.pile, wz, y, wx));
    stackUp(env, x, y, z, roll < VICTIM_SHARE ? ID.silk_victim : ID.silk_cocoon, 1 + Math.floor(roll * 10 % PILE_HIGH), false);
    return true;
  }
  if (floor && dh >= BONES_RING[0] && dh < BONES_RING[1] && r < BONES) { put(env, x, y, z, ID.dg_bones); return true; }
  return false;
}
/** The matron's spawn point lies this many blocks from the chest along +x (on the dais). */
const SPAWN_OFFSET = 3;

/** Pure function. The sheet block of an axis ("x", "y" or "z"). @example sheetId("y") === ID.silk_sheet_y // true */
export const sheetId = axis => axis === "y" ? ID.silk_sheet_y : axis === "x" ? ID.silk_sheet_x : ID.silk_sheet_z;

/** Query. Whether a sheet cell is a hole (a tear): smooth noise over TEAR_OVER, at scale TEAR_SCALE. */
const torn = (env, wx, y, wz) => biomeNoise(env.seed, "silk").n3(wx / TEAR_SCALE, y / TEAR_SCALE, wz / TEAR_SCALE) > TEAR_OVER;

/** Command. The cables and curtains of the pillar edges at a cell. Returns whether it put one. */
function edgeWeb(env, {x, y, z, wx, wz}, plan, k, rel) {
  for (const e of plan.edges) {
    const kind = edgeCell(e, wx + 0.5, rel + 0.5, wz + 0.5);
    if (!kind) continue;
    if (kind === "cable") return put(env, x, y, z, ID.silk_cable);
    if (torn(env, wx, y, wz)) continue;
    return put(env, x, y, z, kind === "web" ? ID.web : sheetId(kind));
  }
  return false;
}

/** Command. Egg sacs on the floor (many at a wall), cocoons hanging from the roof on a cable. */
function cavernProps(env, {x, y, z, wx, wz, floor, ceil, r}, plan, k, rel) {
  const outside = Math.hypot(wx - plan.heart.x, wz - plan.heart.z) > ARENA_R, roll = rand01(hash3(env.seed + SALT.spawn, wx, y, wz));
  if (outside && floor && roll < GIANT_SHARE) env.spawns.push({kind: "giant_spider", x: wx + 0.5, y, z: wz + 0.5});
  if (outside && ceil && roll < THREAD_SHARE && env.code(x, y - THREAD_DROP, z) === AIR) env.spawns.push({kind: "thread_spider", x: wx + 0.5, y: y - THREAD_DROP, z: wz + 0.5});
  if (floor) {
    const wall = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => env.code(x + dx, y, z + dz) >= ROCK);
    if (r < (wall ? EGG_WALL : EGG_OPEN) && outside) put(env, x, y, z, ID.egg_sac);
  } else if (ceil && rand01(hash3(env.seed + SALT.hang, wx, y, wz)) < ROOF_COCOON) hangCocoon(env, x, y, z, hash3(env.seed + SALT.hang, wz, y, wx));
}

/**
 * Command. A cocoon hung from a roof cell on a silk cable `HANG` cells long (when the air is free for all of it); one in VICTIM_SHARE holds a traveler.
 *
 * @param {object} env @param {number} x @param {number} y @param {number} z - the roof cell's air cell @param {number} h - the cell's hash
 */
function hangCocoon(env, x, y, z, h) {
  const length = HANG[0] + h % (HANG[1] - HANG[0] + 1);
  for (let k = 0; k <= length; k++) if (env.code(x, y - k, z) !== AIR) return;
  for (let k = 0; k < length; k++) put(env, x, y - k, z, ID.silk_cable);
  put(env, x, y - length, z, rand01(hash3(h, 1, 1, 1)) < VICTIM_SHARE ? ID.silk_victim : ID.silk_cocoon);
}

/**
 * Query. Whether a passage is narrow at a cell along a direction: rock within NARROW cells on both sides (inside the window). A curtain only hangs across a passage like that.
 *
 * @param {object} env @param {number} x @param {number} y @param {number} z @param {number} dx @param {number} dz - the direction across the passage (a unit step)
 */
function narrow(env, x, y, z, dx, dz) {
  const rock = sign => { for (let k = 1; k <= NARROW; k++) { const nx = x + sign * dx * k, nz = z + sign * dz * k; if (nx < -PAD || nz < -PAD || nx > CS || nz > CS) return false; if (env.code(nx, y, nz) >= ROCK) return true; } return false; };
  return rock(1) && rock(-1);
}
/** A curtain hangs where rock stands within this many blocks on both sides of the cell across the passage. */
const NARROW = 5;

/** Command. The tunnels of the rim: curtains of silk across them in patches, a bit of web in the roof corners, now and then a hanging cocoon and an egg sac. */
function tunnelProps(env, {x, y, z, wx, wz, floor, ceil, r}, rel) {
  const seed = env.seed + SALT.curtain;
  if (wx % CURTAIN_X === 0 && rand01(hash3(seed, Math.floor(y / CURTAIN_BAND), Math.floor(wz / CURTAIN_PATCH), 1)) < CURTAIN_SHARE && narrow(env, x, y, z, 0, 1)) { put(env, x, y, z, ID.silk_sheet_x); return; }
  if (wz % CURTAIN_Z === 0 && rand01(hash3(seed, Math.floor(y / CURTAIN_BAND), Math.floor(wx / CURTAIN_PATCH), 2)) < CURTAIN_SHARE && narrow(env, x, y, z, 1, 0)) { put(env, x, y, z, ID.silk_sheet_z); return; }
  if (ceil && r < DUST) put(env, x, y, z, ID.web);
  else if (ceil && rand01(hash3(env.seed + SALT.hang, wx, y, wz)) < ROOF_COCOON * 2) hangCocoon(env, x, y, z, hash3(env.seed + SALT.hang, wz, y, wx));
  else if (floor && r > 1 - EGG_OPEN) put(env, x, y, z, ID.egg_sac);
}
