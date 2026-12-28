/**
 * Glowworm Cave (owner msgs 262, 289 and 301: "make each one special"). It used to be one low hall hung with threads over some black pools: a recoloured cave. Now it is a river
 * cave you ride through in a boat, in silence, under a ceiling of thousands of glowing threads (the layout, in lens coordinates, is glowworm_layout.js):
 *
 *  - the reach: a low tunnel from the mouth, the river nine blocks wide, the roof close enough that the threads hang over your head and the water shows each of them twice;
 *  - the cathedral: the tunnel opens into a dome 44 blocks high over a round lake, ringed with flowstone columns. The roof is a field of threads, long curtains in the dark
 *    at the edges and a thin starfield over the middle;
 *  - the tangle: the river squeezes through a passage with a low roof, hung to the water with snare lines. They slow you and the boat, and they ring the grotto: touching
 *    them wakes the queen (glow_watch.js);
 *  - the grotto: a round chamber, an island with a hoard chest, and over it, hung from the roof on her own thread, the Glowworm Queen (bestiary/underground/glowworm.js).
 *
 * The light is the threads' alone (plain stalactites are dull since 262), so what you see is the threads, their double in the water and the pale flowstone they light.
 *
 * Shape class H plus set pieces (as Rime Hollows): the plan gives each column a floor and a roof from the layout; the shaper cuts air between them, minus the columns; every
 * decoration is a pure function of the cell and the plan (decorate.js slab independence): threads from the hash of the roof cell, the nest from the lens.
 */
import {ID} from "../../blocks.js";
import {CS, colIndex} from "../../constants.js";
import {lerp, smoothstep, hash3, rand01, rng} from "../../noise.js";
import {growCluster} from "../../formations/gen.js";
import {eachSpan, warpedOrigin} from "./field.js";
import {AREA, AIR, WATER, ROCK, SIDE, PAD, FORCE_AIR, FORCE_ROCK, GROUPS, LENSES, bigPlace, biomeNoise, columnPos, rimEase, spanRoom} from "./kit.js";
import {shoreSpot} from "./still_cenote.js";
import {ZONE, CATHEDRAL, CATHEDRAL_AT, GROTTO_AT, GROTTO, MOUTH, hallAt, columnAt, riverV} from "./glowworm_layout.js";

const ID_NAME = "glowworm_cave";
/** Bits of a column's `flags` in the plan: a flowstone column stands here. */
const COLUMN = 1;
/** Blocks over which the hall eases to nothing at the lens rim, and the scales (blocks) of the floor and roof noises. */
const RIM_EDGE = 24, FLOOR_SCALE = 22, ROOF_SCALE = 34;
/** Rock kept under the floor and over the roof, so the province's own caves do not open into the hall. */
const FLOOR_SEAL = 3, ROOF_SEAL = 3;
/** A column's pool top where the plan has no hall: so deep that only the hall holds water. */
const NO_POOL = -400;
/** Hash salts: the threads' rolls, the columns, the patch of wall, the stalactites. */
const SALT = {thread: 9307, column: 9441, patch: 9442, drip: 9443, bones: 9444};
/** Thread patches: a patch is a noise blob PATCH_SCALE blocks across where the noise is over PATCH_OVER (the share of a patch is smoothstepped between them). */
const PATCH_SCALE = 22, PATCH_OVER = [0.35, 0.75];
/**
 * Threads of each zone, by the zone code (glowworm_layout.js ZONE): the chance a roof cell hangs one at the edge of a patch and in the middle of one, and the length in blocks
 * (least, most). The longest is bounded by deep/index.js DEEP_PAD (32): a thread must fit in a slab's padding, or two slabs would grow different threads.
 */
const THREADS = [
  {chance: [0.01, 0.14], length: [1, 8]}, // reach
  {chance: [0.03, 0.22], length: [2, 26]}, // cathedral
  {chance: [0.08, 0.26], length: [1, 5]}, // tangle
  {chance: [0.08, 0.3], length: [1, 12]}, // grotto
];
/** Snare lines: the share of the tangle's roof cells that hang one all the way to the water (the boat is 1.1 wide; the passage is 6.6: gaps stay). */
const SNARE_SHARE = 0.34;
/** The wall: patches of PATCH blocks (one roll for a patch, so the stone reads in sheets) of flowstone; the share of each zone's wall that is flowstone (floors: of the clay-free part). */
const PATCH = 4, WALL_FLOWSTONE = [0.22, 0.7, 0.25, 0.65];
/** Share of dry floor cells that are clay, and of pool bed cells that are clay (the rest gravel). */
const BANK_CLAY = 0.35, BED_CLAY = 0.6;
/** Stalactites from the roof and stalagmites from the floor, by zone: the chance per cell (a roll under it) and the longest (blocks). */
const DRIPS = [{down: 0.012, up: 0.006, longest: 5}, {down: 0.03, up: 0.015, longest: 9}, {down: 0.02, up: 0.01, longest: 4}, {down: 0.03, up: 0.012, longest: 6}];
/** The nest: bones round the hoard chest, in a ring of this width (blocks) from it, with this chance per floor cell. */
const NEST_RING = [1.5, 3.5], NEST_BONES = 0.35;
/** The queen hangs this many blocks under the roof cell over the nest. */
const QUEEN_DROP = 2;
/** The longest a snare line is (blocks): it hangs from the roof to the water, and the tangle's roof is under 8 over the water. */
const SNARE_LONGEST = 12;

/**
 * Pure function. The block of an exposed solid cell: clay and gravel on the pool beds; flowstone in patches on banks, walls and roof (more of it in the cathedral and the
 * grotto), clay on part of the dry banks, a flowstone column all flowstone; else the layer's own rock (0).
 *
 * @param {{r: number, floor: boolean, ceiling: boolean, wet: boolean}} c @param {number} zone - ZONE code of the column @param {boolean} column - a flowstone column stands here
 * @param {number} q - the patch roll, in [0, 1)
 * @returns {number} block id, or 0 for the layer's own rock
 * @example glowWall({r: 0.1, floor: false, ceiling: false, wet: true}, 1, false, 0.5) === ID.clay // true (the lake bed)
 * @example glowWall({r: 0.5, floor: false, ceiling: true, wet: false}, 1, false, 0.3) === ID.flowstone // true (the dome's roof, in a patch)
 * @example glowWall({r: 0.5, floor: false, ceiling: true, wet: false}, 0, false, 0.9) // 0 (the reach's roof, outside a patch)
 * @example glowWall({r: 0.5, floor: false, ceiling: false, wet: false}, 1, true, 0.9) === ID.flowstone // true (a column)
 */
export function glowWall(c, zone, column, q) {
  if (c.wet) return c.r < BED_CLAY ? ID.clay : ID.gravel;
  if (column) return c.r < 0.97 ? ID.flowstone : 0;
  if (q < WALL_FLOWSTONE[zone]) return ID.flowstone;
  return c.floor && c.r < BANK_CLAY ? ID.clay : 0;
}

/**
 * Pure function of the seed and the cell. The roll shared by every cell of one PATCH-block patch of wall.
 *
 * @param {number} seed @param {number} x @param {number} y @param {number} z - world cell
 * @returns {number} in [0, 1)
 * @example patchRoll(1, 0, 0, 0) === patchRoll(1, 3, 3, 3) // true (one patch)
 * @example patchRoll(1, 0, 0, 0) === patchRoll(1, 4, 0, 0) // false (the next patch)
 */
export const patchRoll = (seed, x, y, z) => rand01(hash3(seed + SALT.patch, Math.floor(x / PATCH), Math.floor(y / PATCH), Math.floor(z / PATCH)));

/**
 * Pure function of the lens and the noise. The world cell over which the nest hangs: the middle of the grotto's island, as a column of the world (the lens is warped, so
 * its lens coordinates are warped back), with the lens middle's height.
 *
 * @param {{x: number, z: number, y: number}} blob - the lens (field.js blobOf) @param {{a: Function, b: Function}} warp
 * @returns {{cx: number, cz: number, mid: number}}
 * @example nestCell({x: 100, z: 200, y: -150}, {a: () => 0, b: () => 0}).mid // -150
 * @example nestCell({x: 100, z: 200, y: -150}, {a: () => 0, b: () => 0}).cx === Math.floor(100 + GROTTO_AT[0]) // true
 */
export function nestCell(blob, warp) {
  const [x, z] = warpedOrigin(warp, blob.x + GROTTO_AT[0], blob.z + GROTTO_AT[1]);
  return {cx: Math.floor(x), cz: Math.floor(z), mid: Math.round(blob.y)};
}

/**
 * Pure function. The world column [x, z] of a point of the lens in lens coordinates (the lens is warped).
 *
 * @param {{x: number, z: number}} blob @param {{a: Function, b: Function}} warp @param {number} u @param {number} v
 * @returns {number[]} [x, z]
 * @example lensColumn({x: 10, z: 20}, {a: () => 0, b: () => 0}, 5, -5) // [15, 15]
 */
export const lensColumn = (blob, warp, u, v) => warpedOrigin(warp, blob.x + u, blob.z + v).map(Math.floor);

/** Query. The plan of the Glowworm Cave in a decoration env, or null when no lens of it reaches this column (cached on the env). */
const planOf = env => (env.glowPlan === undefined ? (env.glowPlan = env.ctx.plans.find(p => p?.owner === ID_NAME) ?? null) : env.glowPlan);

/**
 * Query (generates blocks). Whether a lens of the cave still has its whole length: a larger region can claim ground over any of it (this biome loses where lenses meet, kit.js), and
 * then the nest, the lake or the mouth is gone. Looks for the nest's chest and for water at the middle of the cathedral's lake.
 *
 * @param {{getBlock: Function}} w - a block reader @param {{x: number, z: number, y: number}} blob - the lens @param {object} warp
 * @returns {boolean}
 */
export function caveWhole(w, blob, warp) {
  const nest = nestCell(blob, warp), [lx, lz] = lensColumn(blob, warp, ...CATHEDRAL_AT);
  return w.getBlock(nest.cx, nest.mid + GROTTO.islandTop, nest.cz) === ID.hoard_chest && w.getBlock(lx, nest.mid - 1, lz) === ID.water_8;
}

/** The spot to start at is on the bank at the mouth: this far (blocks) from the river's middle, and the places along the mouth's bank tried (u from the mouth). */
const DOCK_OFFSET = 7, DOCK_ALONG = [10, 14, 18, 22, 26, 30];
/** The visit looks down the river at the point this far (blocks along u) from the mouth. */
const LOOK_AHEAD = 60;

export const GLOWWORM_CAVE = {
  id: ID_NAME, name: "Glowworm Cave", layer: "flooded", danger: 1,
  place: bigPlace(GROUPS.mo_rare.id, [150, 260], 56, [-110, -230], [-30, -300]),
  dry: true, // the layer's water table is gone; the river and the lakes are the biome's own pool
  cave: 0.32, tunnel: 0.08, // fewer of the province's own caves round the river
  pool: {liquid: "water", top: (plan, k) => plan.roof[k] > plan.floor[k] ? 0 : NO_POOL},
  /** Query. The bank at the mouth, one probe column per DOCK_ALONG step, where the boat is put and the visit begins. */
  probes: ({blob, seed}) => DOCK_ALONG.flatMap(d => [-1, 1].map(side => lensColumn(blob, LENSES.warp(seed), MOUTH + d, riverV(MOUTH + d) + side * DOCK_OFFSET))),
  /** Query. Looking down the river, from the dock. */
  lookAt: ({blob, seed}) => { const [x, z] = lensColumn(blob, LENSES.warp(seed), MOUTH + LOOK_AHEAD, riverV(MOUTH + LOOK_AHEAD)); return {x: x + 0.5, z: z + 0.5}; },
  spot: (w, x, y, z, {blob, seed}) => shoreSpot(w, x, y, z) && caveWhole(w, blob, LENSES.warp(seed)),
  /**
   * Query (reads the seeded noise). The per-column plan: floor and roof (blocks relative to the lens middle), the zone, the column flag, and the lens's nest.
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   * @returns {{owner: string, mid: Int16Array, floor: Int8Array, roof: Int8Array, zone: Uint8Array, flags: Uint8Array, nest: {cx: number, cz: number, mid: number}|null}}
   */
  plan(ctx, D, code) {
    const n = biomeNoise(D.seed, "glowworm"), col = ctx.bio, p = {owner: ID_NAME, mid: new Int16Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA), zone: new Uint8Array(AREA), flags: new Uint8Array(AREA), nest: null};
    let lens = null;
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return; // two lenses over one column: the first one is the span that spanAt finds
      lens ??= col.blob[i];
      const [x, z] = columnPos(ctx, k), u = col.ox[i], v = col.oz[i], room = spanRoom(col, i);
      p.mid[k] = col.mid[i];
      const hall = hallAt(u, v, n.n2(x / FLOOR_SCALE, z / FLOOR_SCALE), n.n2(x / ROOF_SCALE + 50, z / ROOF_SCALE));
      if (!hall) return;
      const floor = Math.max(Math.round(hall.floor), -room.down + FLOOR_SEAL + 1), top = floor + Math.round((hall.roof - floor) * rimEase(col.rim[i], RIM_EDGE));
      p.floor[k] = floor; p.roof[k] = Math.min(top, room.up - ROOF_SEAL - 1); p.zone[k] = hall.zone;
      if (columnAt(u, v, (slot, kind) => rand01(hash3(col.blob[i].h + SALT.column + kind, slot, 0, 0)))) p.flags[k] = COLUMN;
    });
    if (lens) p.nest = nestCell(lens, LENSES.warp(D.seed));
    return p;
  },
  /** Pure function. A new cave value: air from the floor to the roof, minus the flowstone columns; rock under the floor and over the roof. Where the plan is empty, the province's value. */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    if (col.mid[i] !== plan.mid[k] || plan.roof[k] <= plan.floor[k]) return v;
    const rel = y - col.mid[i], floor = plan.floor[k], roof = plan.roof[k];
    if (rel >= floor && rel <= roof) return plan.flags[k] & COLUMN ? FORCE_ROCK : FORCE_AIR;
    if ((rel < floor && rel >= floor - FLOOR_SEAL) || (rel > roof && rel <= roof + ROOF_SEAL)) return Math.min(v, FORCE_ROCK);
    return v;
  },
  /** Pure function. Wall block of an exposed cell (paint.js): see `glowWall`. */
  wall: (c, code, wx, wz, seed, plan, k) => glowWall(c, plan.zone[k], !!(plan.flags[k] & COLUMN), patchRoll(seed, wx, c.y, wz)),
  /**
   * Command. Hangs the threads and the snare lines, and builds the nest. Threads: from every roof cell of this biome (air under rock) a thread of glow_thread blocks hangs down, more
   * and longer inside the noise patches, by zone (THREADS). In the tangle a share of the roof cells hang a snare line instead, all the way to the water. A thread stops at the first
   * cell that is not free air (a surface, a formation). At the nest column: the hoard chest on the island, bones round it, and the queen's spawn point under the roof.
   */
  decorateColumn(env) {
    const plan = planOf(env);
    if (!plan) return;
    const {w, wy0, wy1, seed, x0, z0} = env, n = biomeNoise(seed, "glowworm_patch");
    for (let x = 0; x < CS; x++) for (let z = 0; z < CS; z++) {
      const k = (z + PAD) * SIDE + x + PAD, zone = plan.zone[k];
      if (plan.roof[k] <= plan.floor[k]) continue;
      const cfg = THREADS[zone], patch = smoothstep(PATCH_OVER[0], PATCH_OVER[1], n.n2((x0 + x) / PATCH_SCALE, (z0 + z) / PATCH_SCALE) * 0.5 + 0.5), chance = lerp(cfg.chance[0], cfg.chance[1], patch);
      const nest = plan.nest && zone === ZONE.grotto ? {dx: x0 + x - plan.nest.cx, dz: z0 + z - plan.nest.cz, mid: plan.nest.mid} : null;
      for (let y = wy0 + 1; y < wy1 - 1; y++) {
        if (env.code(x, y, z) !== AIR || env.biome(x, y, z)?.id !== ID_NAME) continue;
        if (nest && env.code(x, y - 1, z) >= ROCK) nestFloor(env, x, y, z, nest);
        if (env.code(x, y + 1, z) < ROCK) continue;
        if (nest && nest.dx === 0 && nest.dz === 0) env.spawns.push({kind: "glowworm_queen", x: x0 + x + 0.5, y: y - QUEEN_DROP, z: z0 + z + 0.5});
        const roll = hash3(seed + SALT.thread, x0 + x, y, z0 + z), r = rand01(roll);
        if (zone === ZONE.tangle && r < SNARE_SHARE) { hangDown(env, x, y, z, SNARE_LONGEST, ID.glow_snare); continue; }
        if (r >= chance) continue;
        hangDown(env, x, y, z, cfg.length[0] + Math.floor(rand01(hash3(roll, 1, 0, 0)) * (cfg.length[1] - cfg.length[0] + 1) * (0.4 + 0.6 * patch)), ID.glow_thread);
      }
    }
  },
  /** Command. Stalactites from the roof and stalagmites from the floor (decorate.js: cell {x, y, z, wx, wz, c, floor, ceil, r}). Not over the water or on the island's chest. */
  decorate(env, cell) {
    const {x, y, z, wx, wz, c, floor, ceil, r} = cell, plan = planOf(env), k = (z + PAD) * SIDE + x + PAD;
    if (c !== AIR || !plan || plan.roof[k] <= plan.floor[k]) return;
    const d = DRIPS[plan.zone[k]], ly = y - env.wy0, rnd = () => rng(hash3(env.seed + SALT.drip, wx, y, wz));
    if (ceil && r < d.down && env.w[colIndex(x, ly, z)] === 0) growCluster(env.fctx, x, ly, z, {material: "stone", down: true, length: 1 + Math.floor(r / d.down * d.longest), rnd: rnd()});
    else if (floor && r > 1 - d.up && env.w[colIndex(x, ly, z)] === 0 && env.code(x, y - 1, z) >= ROCK && plan.floor[k] >= 0) growCluster(env.fctx, x, ly, z, {material: "stone", down: false, length: 1 + Math.floor((1 - r) / d.up * d.longest), rnd: rnd(), wet: false});
  },
  fog: [0.003, 0.009, 0.01], // near black: the dark is dark
  spawns: [["pale_frog", 4], ["glowmoth", 3], ["glass_shrimp", 2, {water: true}]],
  bed: "glow_hush",
  blurb: "A river cave: take the boat in through the dark, under thousands of glowing threads, over water as still as glass. Past the flowstone cathedral the threads hang down to the water and tangle you, and at the end, on her own line, hangs the Glowworm Queen over a hoard.",
  inspect: [
    "Threads of pale silk hang from the roof, each one beaded with cold light. Something is making them.",
    "Still water, black except where the threads show in it twice.",
    "Flowstone, pale and wet. Water laid it down a sheet at a time, over longer than anyone has counted.",
    "A snare line, studded with glue. It is sticky, and it is meant for something that flies.",
    "A bed of bones on an island, and a chest in it. Whatever hangs over it has caught things before.",
  ],
};

/**
 * Command. Hangs a line of `block` from a roof cell down for up to `length` cells while the cells under it are free air of this window (writes into the painted blocks `w`).
 *
 * @param {object} env @param {number} x @param {number} y @param {number} z - the air cell under the roof @param {number} length @param {number} block
 */
function hangDown(env, x, y, z, length, block) {
  for (let d = 0; d < length && y - d >= env.wy0 && env.code(x, y - d, z) === AIR; d++) {
    const i = colIndex(x, y - d - env.wy0, z);
    if (env.w[i] !== 0) break;
    env.w[i] = block;
  }
}

/**
 * Command. One floor cell of the grotto, by its offset from the nest column: the hoard chest on the island's top cell, bones round it (a pure function of the cell, so every slab agrees).
 *
 * @param {object} env @param {number} x @param {number} y @param {number} z - the air cell over the floor @param {{dx: number, dz: number, mid: number}} nest - the column's offset from the nest column
 */
function nestFloor(env, x, y, z, nest) {
  const d = Math.hypot(nest.dx, nest.dz), i = colIndex(x, y - env.wy0, z);
  if (d === 0 && y - nest.mid === GROTTO.islandTop) env.w[i] = ID.hoard_chest;
  else if (d >= NEST_RING[0] && d <= NEST_RING[1] && env.w[i] === 0 && rand01(hash3(env.seed + SALT.bones, env.x0 + x, y, env.z0 + z)) < NEST_BONES) env.w[i] = ID.dg_bones;
}
