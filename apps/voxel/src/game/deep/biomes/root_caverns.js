/**
 * Root Caverns (owner msg 301: "make each one special"): the underside of a world tree, in the Flooded Deep. Not a cave painted brown: a place with a shape.
 *
 *  - The root tunnels: round the rim a warped grid of root tunnels, with round chambers at some crossings. A few chambers have a pit with a bridge of Rotten Root over it
 *    (it gives way under you, and the roots beside it follow), and a long way down in the pit there is only the dark.
 *  - The great hall: inside the tunnels one huge cavern opens under a roof of woven root. Colossal roots stand in it like the pillars of a cathedral, flared at both ends
 *    into fins, and a ledge winds up each one like a spiral stair, so they can be climbed. Round pools of sap lie in the floor: stand in one and your cuts close.
 *    Root fruit hangs from the roof round the tops of the roots, and glows.
 *  - The Heart: in the middle a hollow ball of heartwood stands on the floor, wrapped in ribs of root, with three arched doors and the taproot coming down into its top. Inside are a pool
 *    of sap with sap falling into it, veins of glowing sap in the wall, fruit, a hoard chest, and the Heartwood Warden (bestiary/underground/heartwood.js), which drinks the sap.
 *
 * Shape class H (per-column plan, then compares per cell), like the Silk Warren. Every decoration is a pure function of the cell and the plan (decorate.js slab independence).
 */
import {ID} from "../../blocks.js";
import {CS, colIndex} from "../../constants.js";
import {hash3, rand01, lerp, smoothstep} from "../../noise.js";
import {eachSpan, blobsNear} from "./field.js";
import {AIR, ROCK, AREA, SIDE, PAD, FORCE_AIR, FORCE_ROCK, GROUPS, LENSES, bigPlace, biomeNoise, columnPos, spanRoom} from "./kit.js";
import {put, hangDown} from "./nook_props.js";
import {lensMiddle} from "./silk_geom.js";
import {PILLARS, POOLS, FLARE, LEDGE, HEART, TUNNELS, PIT_RADIUS, BRIDGE_HALF, NO_TUNNEL, latticeNear, nearestPoint, turnAround, pillarSolid, poolDepth, heartDoors, heartShape, tunnelAt, tunnelAir} from "./root_geom.js";

/** The great hall opens from CAVERN_FROM blocks inside the rim and is whole CAVERN_WHOLE blocks in. From share OPEN of it a column holds roots and pools; the tunnels are the columns under it (a pit under the hall's floor would have no bridge). */
const CAVERN_FROM = 30, CAVERN_WHOLE = 58, OPEN = 0.4;
/** Heights are blocks over the lens middle. The hall's floor lies FLOOR_DEPTH under it (lumps of FLOOR_NOISE), its roof reaches ROOF_MAX (lumps of ROOF_NOISE); LUMP_SCALE blocks across. */
const FLOOR_DEPTH = 8, ROOF_MAX = 32, FLOOR_NOISE = 2.5, ROOF_NOISE = 3, LUMP_SCALE = 26;
/** The roof rises as the hall opens to this power: over 1, so the funnel between the tunnels and the hall stays low for a while. */
const ROOF_RISE = 1.5;
/** The arena round the Heart: its radius (the floor is flat inside), the width it eases over, the floor level and the roof level. */
const ARENA_R = 38, ARENA_EASE = 12, ARENA_FLOOR = -8, ARENA_ROOF = 36;
/** Rock the shaper keeps over the roof and under the floor so the province's caves do not open into the hall. */
const ROOF_SEAL = 3, FLOOR_SEAL = 3;
/** No great root within KEEP_OUT blocks of the Heart. A column farther than HEART_REACH blocks from the Heart's middle is not part of the Heart (the ball, its ribs and the taproot fit inside). */
const KEEP_OUT = ARENA_R + 6, HEART_REACH = 24;
/** A great root's column is searched for no deeper outside its radius than this: the fins' reach plus the ledge. */
const ROOT_REACH = FLARE + LEDGE + 1;
/** The sap pool of the Heart: its radius (blocks). */
const HEART_POOL = 6.5;
/** Chance per roof cell round a great root's top (just outside its fins) of a root fruit, per roof cell of the hall of a fruit, and per roof cell of a tunnel. */
const TOP_FRUIT = 0.1, HALL_FRUIT = 0.0012, TUNNEL_FRUIT = 0.0015;
/** Chance per Heart roof cell of a fruit, and per sap vein share of the Heart's wall. */
const HEART_FRUIT = 0.015, VEIN_SHARE = 0.07;
/** Hanging roots: chance per roof cell, the strand's length range (cells) in the hall and in the tunnels, and the share of tunnel strands that end in a green lantern. */
const STRAND = 0.05, HALL_STRAND = [2, 9], TUNNEL_STRAND = [1, 3], LAMP_SHARE = 0.04;
/** Moss on the floor: chance per floor cell. */
const MOSS = 0.06;
/** Hash salts: the wall's rolls and the fruit's. */
const SALT = {vein: 9731, fruit: 9732, strand: 9733};
/** The Heart's chest stands this far from its middle (blocks), at this many degrees round from the first door (between two doors, so against the wall). */
const CHEST_RING = 11, CHEST_TURN = 60;
/** The warden's spawn point is this many blocks from the Heart's middle along +x: past the edge of the sap pool (HEART_POOL), on the floor. */
const WARDEN_OFFSET = Math.ceil(HEART_POOL) + 2;
/** The Places spot stands in the hall: this far from the Heart's middle, [nearest, farthest] blocks (outside the Heart's ribs, in sight of it). */
const SPOT_RING = [HEART.inner + HEART.wall + 6, ARENA_R + 6];

const ID_NAME = "root_caverns";
/** The decoration plan of this biome, found by decorate hooks through `env.ctx.plans`. */
export const planOf = env => env.rootPlan ??= env.ctx.plans.find(p => p?.owner === ID_NAME);

/** Pure function. The index of the column of the context that holds window cell (x, z). @example columnK(0, 0) // SIDE + 1 */
const columnK = (x, z) => (z + PAD) * SIDE + x + PAD;

/**
 * Pure function. How open the hall is at a column (0 at the rim to 1 from CAVERN_WHOLE blocks in) and how much of the arena round the Heart (1 inside ARENA_R, 0 from ARENA_R + ARENA_EASE).
 *
 * @param {number} rim - blocks to the lens rim @param {number} heartDistance - blocks to the Heart's middle
 * @returns {{cavern: number, arena: number}} 0..1 each
 * @example hallShares(0, 100).cavern // 0
 * @example hallShares(58, 100).cavern // 1
 * @example hallShares(58, 5).arena // 1
 * @example hallShares(58, 100).arena // 0
 */
export const hallShares = (rim, heartDistance) => ({cavern: smoothstep(CAVERN_FROM, CAVERN_WHOLE, rim), arena: 1 - smoothstep(ARENA_R, ARENA_R + ARENA_EASE, heartDistance)});

/**
 * Pure function. The floor and roof of the hall at a column (blocks over the lens middle), before the lens clips them: a floor and roof that open as the hall opens, flat inside the arena.
 *
 * @param {{cavern: number, arena: number}} share @param {number} lumpFloor @param {number} lumpRoof - noise in [-1, 1]
 * @returns {{floor: number, roof: number}}
 * @example hallFloorRoof({cavern: 0, arena: 0}, 0, 0) // {floor: 0, roof: 0}
 * @example hallFloorRoof({cavern: 1, arena: 0}, 1, 1) // {floor: -5, roof: 35} (Math.round rounds -5.5 up)
 * @example hallFloorRoof({cavern: 1, arena: 1}, 1, 1) // {floor: -8, roof: 36}
 */
export function hallFloorRoof({cavern, arena}, lumpFloor, lumpRoof) {
  const wild = {floor: -FLOOR_DEPTH * cavern + FLOOR_NOISE * lumpFloor * cavern, roof: ROOF_MAX * Math.pow(cavern, ROOF_RISE) + ROOF_NOISE * lumpRoof * cavern};
  return {floor: Math.round(lerp(wild.floor, ARENA_FLOOR, arena)), roof: Math.round(lerp(wild.roof, Math.max(wild.roof, ARENA_ROOF), arena))};
}

/** Pure function. A lattice spec's reach: how far (blocks) a point of it can stand from the cell that holds it, plus `extra` blocks of its own size. @example reachOf({step: 30, jitter: 0.2, radius: [4, 8]}, 5) // 19 */
const reachOf = (spec, extra) => spec.radius[1] + extra + spec.step * spec.jitter;

export const ROOT_CAVERNS = {
  id: ID_NAME, name: "Root Caverns", layer: "flooded", danger: 2,
  place: bigPlace(GROUPS.mo_nook2.id, [120, 185], 45, [-55, -105], [-8, -155]),
  cave: 0.34, tunnel: 0.06,
  dry: true, // the sap is the only liquid: no standing water in the roots
  ambient: 1.8, // a hall this big is black past the first root; a little more of the least light lets the great roots read from a distance
  /**
   * Query (reads the seeded noise and the lens table). The per-column plan: the Heart and its doors, and at each column the hall's floor and roof, the great root it is in (depth and the
   * stair's turn), the sap pool's depth, the distance to the Heart, and the tunnel grid (line distance, middle height, chamber distance and pit).
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   */
  plan(ctx, D, code) {
    const col = ctx.bio, n = biomeNoise(D.seed, "roots"), rect = {x0: ctx.x0 - PAD, z0: ctx.z0 - PAD, x1: ctx.x0 + SIDE - PAD - 1, z1: ctx.z0 + SIDE - PAD - 1};
    const blobs = blobsNear(D.seed, LENSES.groups, rect.x0, rect.z0, rect.x1, rect.z1).filter(b => b.code === code);
    if (!blobs.length) throw new Error("root_caverns: a column holds the biome but the lens table has no lens of it near");
    const here = [ctx.x0 + SIDE / 2, ctx.z0 + SIDE / 2], blob = blobs.reduce((a, b) => Math.hypot(a.x - here[0], a.z - here[1]) <= Math.hypot(b.x - here[0], b.z - here[1]) ? a : b);
    const middle = lensMiddle(LENSES.warp(D.seed), blob.x, blob.z), cx = Math.floor(middle.x), cz = Math.floor(middle.z);
    const heart = {...middle, cx, cz, mid: Math.round(blob.y), doors: heartDoors(D.seed, cx, cz)};
    const pillars = latticeNear(D.seed, PILLARS, rect, reachOf(PILLARS, ROOT_REACH), q => Math.hypot(q.x - heart.x, q.z - heart.z) < KEEP_OUT);
    const pools = [...latticeNear(D.seed, POOLS, rect, reachOf(POOLS, 1)), {x: heart.x, z: heart.z, r: HEART_POOL}];
    const p = {owner: ID_NAME, heart, mid: new Int16Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA), open: new Uint8Array(AREA), depth: new Float32Array(AREA).fill(-NO_TUNNEL),
      turn: new Float32Array(AREA), pool: new Uint8Array(AREA), hd: new Float32Array(AREA), tun: new Float32Array(AREA).fill(NO_TUNNEL), tmid: new Int8Array(AREA), knot: new Float32Array(AREA).fill(NO_TUNNEL), pit: new Uint8Array(AREA)};
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return;
      const [x, z] = columnPos(ctx, k), px = x + 0.5, pz = z + 0.5, hd = Math.hypot(px - heart.x, pz - heart.z), share = hallShares(col.rim[i], hd), room = spanRoom(col, i);
      const fr = hallFloorRoof(share, n.n2(x / LUMP_SCALE, z / LUMP_SCALE), n.n2(x / LUMP_SCALE + 50, z / LUMP_SCALE)), least = -room.down + FLOOR_SEAL + 1;
      p.mid[k] = col.mid[i]; p.hd[k] = hd;
      p.roof[k] = Math.min(fr.roof, room.up - ROOF_SEAL - 1);
      p.floor[k] = Math.max(fr.floor, least);
      if (share.cavern >= OPEN) {
        const root = nearestPoint(pillars, px, pz);
        p.open[k] = 1; p.depth[k] = root.depth; p.turn[k] = root.p ? turnAround(root.p, root.angle) : 0;
        if (root.depth < -ROOT_REACH) { const sink = Math.max(least, p.floor[k] - poolDepth(pools, px, pz)); p.pool[k] = p.floor[k] - sink; p.floor[k] = sink; }
      }
      if (share.cavern < OPEN) { const t = tunnelAt(D.seed, px, pz); p.tun[k] = t.line; p.tmid[k] = t.mid; p.knot[k] = t.knot; p.pit[k] = t.pit ? 1 : 0; }
    });
    return p;
  },
  /**
   * Pure function. A new cave value: the hall is air from floor to roof except the Heart's wall, the great roots and the taproot (rock); the tunnel grid is air where a tunnel or chamber is; rock seals the
   * hall's floor and roof. Where the plan is empty, the province's value.
   */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    if (col.mid[i] !== plan.mid[k]) return v;
    const rel = y - col.mid[i], f = plan.floor[k], r = plan.roof[k], hall = r > f + 1;
    if (hall && rel >= f && rel <= r) {
      if (plan.hd[k] < HEART_REACH) { const h = heartShape(plan.heart.doors, x + 0.5 - plan.heart.x, rel - ARENA_FLOOR, z + 0.5 - plan.heart.z); if (h) return h === "air" ? FORCE_AIR : FORCE_ROCK; }
      return plan.depth[k] > -ROOT_REACH && pillarSolid(plan.depth[k], plan.turn[k], rel, f, r) ? FORCE_ROCK : FORCE_AIR;
    }
    if (plan.tun[k] < NO_TUNNEL && tunnelAir({line: plan.tun[k], mid: plan.tmid[k], knot: plan.knot[k], pit: plan.pit[k] === 1}, rel)) return FORCE_AIR;
    if (hall && ((rel < f && rel >= f - FLOOR_SEAL) || (rel > r && rel <= r + ROOF_SEAL))) return Math.min(v, FORCE_ROCK);
    return v;
  },
  /** Pure function. Wall block of an exposed cell: heartwood on the Heart's floor, peat in the sap pools, root mat and peat on the floor, root mat overhead, soil with roots on the sides. */
  wall(c, code, wx, wz, seed, plan, k) {
    if (plan && c.floor && plan.hd[k] < HEART.inner) return ID.heartwood;
    if (c.floor) return plan?.pool[k] ? ID.peat : c.r < 0.6 ? ID.root_mat : c.r < 0.85 ? ID.peat : ID.dirt;
    if (c.ceiling) return c.r < 0.75 ? ID.root_mat : ID.dirt;
    return c.r < 0.35 ? ID.root_mat : ID.dirt;
  },
  inner: "dirt",
  /**
   * Command. Skins the great roots with bark (Great Root) and the Heart's wall with heartwood (veins of sap in it), the ribs and the taproot with bark: the cells the shaper made rock in the hall.
   * Every write is a function of the cell and the plan, so each slab draws its own part.
   */
  decorateColumn(env) {
    const plan = planOf(env);
    if (!plan) return;
    const {w, wy0, wy1, x0, z0, seed} = env, {heart} = plan;
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const k = columnK(x, z), mid = plan.mid[k], f = plan.floor[k], r = plan.roof[k];
      if (!mid || r <= f + 1) continue;
      const root = plan.open[k] && plan.depth[k] > -ROOT_REACH, near = plan.hd[k] < HEART_REACH;
      if (!root && !near) continue;
      for (let y = wy0 + 1; y < wy1 - 1; y++) {
        const rel = y - mid;
        if (rel < f || rel > r || env.code(x, y, z) < ROCK || env.biome(x, y, z)?.id !== ID_NAME) continue; // only cells the biome shaped: another lens may own the cell, and a window that sees no root cell must draw what a window that does see one draws
        let id = root ? ID.root_log : 0;
        if (near) {
          const dx = x0 + x + 0.5 - heart.x, dz = z0 + z + 0.5 - heart.z;
          if (heartShape(heart.doors, dx, rel - ARENA_FLOOR, dz) === "rock") id = Math.hypot(dx, rel - ARENA_FLOOR - HEART.rise, dz) < HEART.inner + HEART.wall ? (rand01(hash3(seed + SALT.vein, x0 + x, y, z0 + z)) < VEIN_SHARE ? ID.sap_vein : ID.heartwood) : ID.root_log;
        }
        if (id) w[colIndex(x, y - wy0, z)] = id;
      }
    }
  },
  /** Command. The hall's, the Heart's and the tunnels' props: sap in the pools and falling in the Heart, fruit, hanging roots, moss, the chest and the warden, the pit bridges. */
  decorate(env, cell) {
    if (cell.c !== AIR) return;
    const plan = planOf(env), k = columnK(cell.x, cell.z), mid = plan?.mid[k];
    if (!mid) return;
    const rel = cell.y - mid;
    if (plan.open[k]) hallCell(env, cell, plan, k, rel);
    else tunnelCell(env, cell, plan, k, rel);
  },
  /** Query. Camps start only on the plain hall floor: not on the Heart (its dome, its floor, its chest), in a sap pool, or up on a root's ledge. */
  campCell(env, {x, y, z}) {
    const plan = planOf(env), k = columnK(x, z);
    return !!plan?.mid[k] && plan.open[k] === 1 && !plan.pool[k] && plan.hd[k] >= HEART.inner + HEART.wall && y - plan.mid[k] === plan.floor[k];
  },
  /** Query. The Places spot stands in the hall, outside the Heart's ribs and in sight of it: SPOT_RING blocks from its middle. */
  spot(w, x, y, z, {blob, seed}) {
    const h = lensMiddle(LENSES.warp(seed), blob.x, blob.z), d = Math.hypot(x + 0.5 - h.x, z + 0.5 - h.z);
    return d >= SPOT_RING[0] && d <= SPOT_RING[1];
  },
  /** Query. The Places spot looks at the Heart. */
  lookAt: ({blob, seed}) => lensMiddle(LENSES.warp(seed), blob.x, blob.z),
  boss: "heartwood_warden", // the keeper of the hoard chest in the Heart (deep/biomes/lairs.js); it is also a spawn point beside the pool, so it is there on the first visit (the kind's cap is 1)
  fog: [0.020, 0.018, 0.008], // peat brown with a warmth of sap
  flicker: {amp: 0.04, hz: 0.14}, // the light swells with the tree's heartbeat, once in about seven seconds
  bed: "heartwood_pulse",
  spawns: [["pale_frog", 3], ["litter_beetle", 3], ["glowmoth", 2], ["root_snare", 1]],
  blurb: "The underside of a world tree: a huge cavern roofed with woven roots, colossal roots standing in it like the pillars of a cathedral with a spiral ledge you can climb, pools of warm sap that heal you, glowing root fruit, and root tunnels round the rim with rotten roots that collapse. In the middle a hollow heart of the tree stands with three arched doors, and the Heartwood Warden, a giant of living wood, drinks sap in its pool.",
  inspect: [
    "A root as wide as a tower, going up into the roof. Somebody cut a stair round it, or it grew one.",
    "Sap, warm as a bath and golden. A cut on your hand closes while you watch.",
    "A fruit that glows from the inside, hung from a root. It is ripe.",
    "The wood is soft here and it flakes. Do not stand on it long.",
    "The whole cave pulses, slowly, once in a few seconds. It is not an echo.",
  ],
};

/**
 * Command. What a cell of the hall (the air between its floor and roof, one cell beyond) gets: the Heart's props if it lies in the Heart, else sap in a pool, fruit and roots from the roof, moss on the floor.
 *
 * @param {object} env @param {object} cell @param {object} plan @param {number} k - column index @param {number} rel - height over the lens middle
 */
function hallCell(env, cell, plan, k, rel) {
  const {x, y, z, wx, wz, floor, ceil, r} = cell, f = plan.floor[k];
  if (plan.pool[k] && rel >= f && rel < f + plan.pool[k]) { put(env, x, y, z, ID.sap); return; }
  if (plan.hd[k] < HEART.inner) { heartCell(env, cell, plan, rel); return; }
  if (ceil) {
    const roll = rand01(hash3(env.seed + SALT.fruit, wx, y, wz)), depth = plan.depth[k], ring = plan.open[k] && depth < -(FLARE - 0.5) && depth > -ROOT_REACH - 1;
    if (ring && roll < TOP_FRUIT) put(env, x, y, z, ID.root_fruit);
    else if (roll > 1 - HALL_FRUIT) put(env, x, y, z, ID.root_fruit);
    else if (r < STRAND) hangDown(env, x, y, z, ID.hanging_roots, HALL_STRAND[0] + Math.floor(rand01(hash3(env.seed + SALT.strand, wx, y, wz)) * (HALL_STRAND[1] - HALL_STRAND[0] + 1)));
  } else if (floor && r > 1 - MOSS) put(env, x, y, z, ID.moss_patch);
}

/**
 * Command. What a cell inside the Heart gets: sap falling from the taproot at its middle, the hoard chest against the wall, the warden's spawn point beside the pool, fruit hanging from the dome.
 *
 * @param {object} env @param {object} cell @param {object} plan @param {number} rel - height over the lens middle
 */
function heartCell(env, {x, y, z, wx, wz, floor, ceil}, plan, rel) {
  const {heart} = plan, chestAt = heart.doors[0] + CHEST_TURN * Math.PI / 180, onFloor = floor && rel === ARENA_FLOOR; // the dome of the Heart has air above it too: only the Heart's own floor gets the chest and the warden
  if (wx === heart.cx && wz === heart.cz) { put(env, x, y, z, ID.sap); return; } // a thin fall of sap from the taproot into the pool
  if (onFloor && wx === Math.floor(heart.x + CHEST_RING * Math.cos(chestAt)) && wz === Math.floor(heart.z + CHEST_RING * Math.sin(chestAt))) { put(env, x, y, z, ID.hoard_chest); return; }
  if (onFloor && wx === heart.cx + WARDEN_OFFSET && wz === heart.cz) env.spawns.push({kind: "heartwood_warden", x: wx + 0.5, y, z: wz + 0.5});
  if (ceil && rand01(hash3(env.seed + SALT.fruit, wx, y, wz)) < HEART_FRUIT) put(env, x, y, z, ID.root_fruit);
}

/**
 * Command. What a cell of a root tunnel gets: the bridge of Rotten Root across a pit, hanging roots (a few end in a green lantern), a root fruit now and then, moss.
 *
 * @param {object} env @param {object} cell @param {object} plan @param {number} k - column index @param {number} rel
 */
function tunnelCell(env, {x, y, z, wx, wz, floor, ceil, r}, plan, k, rel) {
  const dy = rel - plan.tmid[k];
  if (plan.pit[k] && plan.knot[k] < PIT_RADIUS + 1 && plan.tun[k] < BRIDGE_HALF && dy === -Math.floor(TUNNELS.half) - 1) { put(env, x, y, z, ID.rotten_root); return; }
  if (ceil) {
    const roll = rand01(hash3(env.seed + SALT.strand, wx, y, wz));
    if (r < TUNNEL_FRUIT) put(env, x, y, z, ID.root_fruit);
    else if (roll < STRAND) hangDown(env, x, y, z, ID.hanging_roots, TUNNEL_STRAND[0] + Math.floor(roll / STRAND * (TUNNEL_STRAND[1] - TUNNEL_STRAND[0] + 1)), roll < STRAND * LAMP_SHARE ? ID.lantern_paper_green : ID.hanging_roots);
  } else if (floor && r > 1 - MOSS) put(env, x, y, z, ID.moss_patch);
}
