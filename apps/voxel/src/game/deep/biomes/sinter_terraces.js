/**
 * Sinter Terraces (owner msg 301: "make each one special"; it was a basalt cave with white floors): a hot-spring cave in the Basalt Deep, built after Pamukkale and the Grand Prismatic Spring.
 *
 *  - The Great Spring: a round pool of hot water under a high dome, its bed in rings of mineral colour: teal and green at the rim (warm, safe, they heal), then yellow, orange and rust toward the
 *    middle (hot, they scald). In the middle a small sinter cone stands with the Old Gusher on it. The rings glow a little, so the colours show from across the hall.
 *  - The terraces: nine crescents of white travertine step down from the spring, each rimmed and split into pools. A quarter of the pools are hot (a yellow or orange bed). A stair runs down one side.
 *  - The Old Gusher erupts on a timer (hot_water.js and vents.js GEYSERS): a long rumble, then a column of scalding water and steam that throws you up.
 *  - The bathhouse: a ruined Roman-style bath on the plateau behind the spring, with a warm sunken bath, pillars, benches, a chest and a keeper who trades.
 *  - Steam is the fog of the hall (fog below), never particles of white.
 *
 * Shape class H (per-column plan, then compares per cell). Every decoration is a pure function of the cell and the plan (decorate.js slab independence). The geometry lives in sinter_geom.js.
 */
import {ID} from "../../blocks.js";
import {colIndex} from "../../constants.js";
import {eachSpan, blobsNear} from "./field.js";
import {AIR, AREA, SIDE, PAD, WATER, FORCE_AIR, FORCE_ROCK, GROUPS, LENSES, bigPlace, biomeNoise, columnPos, patchNoise, spanRoom} from "./kit.js";
import {put} from "./nook_props.js";
import {lensMiddle} from "./silk_geom.js";
import {localCell} from "./cenote_geom.js";
import {siteId} from "../folk/camps.js";
import {BED, NO_WATER, TERRACES, HOUSE, PLATEAU, RING_WOBBLE, layoutOf, footprintSd, columnAt, poolBed, roofRel, groundAt, inHouse, inBath, wallHeight, pillarHeight} from "./sinter_geom.js";

/**
 * Rock the shaper keeps over the roof and under the floor, so the province's caves do not open into the hall. Under the floor it is deep because a lip drops a whole tier (TERRACES.drop) and the
 * next pool is deeper still: a rim that stood on 3 blocks of rock left a cave beside the water of the pool below it.
 */
const ROOF_SEAL = 3, BED_SEAL = 8;
/** Scales (blocks) of the noises: the ring edges' wobble, the roof's lumps. */
const WOBBLE_SCALE = 7, LUMP_SCALE = 13;
/** The wall in patches of PATCH blocks (patchNoise): white travertine, with chalk where the noise is under CHALK_BELOW and an iron stain (orange sinter) on a wall where it is over STAIN_OVER. */
const PATCH = 8, CHALK_BELOW = -0.3, STAIN_OVER = 0.62;
/** A wall is white up to this many blocks over the ground of its column; over it (and on the dome) the glow patches show. */
const WHITE_TO = 8;
/** The dome and the high walls are travertine, with patches of glowing teal crust where the patch noise is over DOME_GLOW: a calm glow in clouds, where the old dome was all orange specks. */
const DOME_GLOW = 0.3;
/** The bed of each BED code: its block key (the mats are sinter_blocks.js, white is travertine). */
const BED_BLOCKS = {[BED.teal]: "sinter_teal", [BED.green]: "sinter_green", [BED.yellow]: "sinter_yellow", [BED.orange]: "sinter_orange", [BED.rust]: "sinter_rust", [BED.white]: "travertine", [BED.mound]: "travertine"};
/** Lanternweed on a warm pool's bed: the share of bed cells that grow one (a glow that says "this water is safe"). */
const WEED_SHARE = 0.05;
/** The cone's top (rel): the Geyser Vent is the top block of the heart's column. */
const VENT_REL = 4;
/** The biome id (the key of its plan and of its camp in folk/camps.js). */
const ID_NAME = "sinter_springs";
/** The Places spot: [nearest, farthest] blocks from the heart, on the plateau (a ring seen over the spring), and the probes tried first. */
const SPOT_RING = [28, 44], PROBES = 16;

/** The decoration plan of this biome, found by decorate hooks through `env.ctx.plans`. */
export const planOf = env => env.sinter ??= env.ctx.plans.find(p => p?.owner === ID_NAME);
/** Pure function. The index of the column of the context that holds window cell (x, z). @example columnK(0, 0) // SIDE + 1 */
const columnK = (x, z) => (z + PAD) * SIDE + x + PAD;

/**
 * Query (reads the lens table). The heart of the lens nearest to a point: its middle cell and its middle height.
 *
 * @param {number} seed @param {number} code - this biome's code @param {number} x @param {number} z
 * @returns {{x: number, z: number, cx: number, cz: number}}
 */
function heartNear(seed, code, x, z) {
  const blobs = blobsNear(seed, LENSES.groups, x - 1, z - 1, x + 1, z + 1).filter(b => b.code === code);
  if (!blobs.length) throw new Error("sinter_terraces: a column holds the biome but the lens table has no lens of it near");
  const blob = blobs.reduce((a, b) => Math.hypot(a.x - x, a.z - z) <= Math.hypot(b.x - x, b.z - z) ? a : b), middle = lensMiddle(LENSES.warp(seed), blob.x, blob.z);
  return {...middle, cx: Math.floor(middle.x), cz: Math.floor(middle.z)};
}

/** Pure function. The block id of a bed colour code (0, no bed: the layer's rock). @example bedBlock(BED.teal) === ID.sinter_teal // true */
export const bedBlock = code => ID[BED_BLOCKS[code]] ?? 0;

export const SINTER_SPRINGS = {
  id: ID_NAME, name: "Sinter Terraces", layer: "basalt", danger: 1,
  place: bigPlace(GROUPS.mo_small.id, [190, 310], 130, [-680, -800], [-560, -850], 1),
  dry: true,
  pool: {liquid: "water", top: (plan, k) => plan.water[k] === NO_WATER ? -Infinity : plan.water[k]},
  /**
   * Query (reads the seeded noise and the lens table). The per-column plan: the heart and the layout, then for each column of the hall its floor, roof, water level and bed colour (rel).
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   */
  plan(ctx, D, code) {
    const col = ctx.bio, n = biomeNoise(D.seed, "sinter"), heart = heartNear(D.seed, code, ctx.x0 + SIDE / 2, ctx.z0 + SIDE / 2), layout = layoutOf(D.seed, heart.cx, heart.cz);
    const bedOf = (i, j) => poolBed(D.seed, heart.cx, heart.cz, i, j);
    const p = {owner: ID_NAME, heart, layout, mid: new Int16Array(AREA), floor: new Int8Array(AREA).fill(127), roof: new Int8Array(AREA), water: new Int8Array(AREA).fill(NO_WATER), bed: new Uint8Array(AREA)};
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return;
      p.mid[k] = col.mid[i];
      const [x, z] = columnPos(ctx, k), [u, v] = localCell(x - heart.cx, z - heart.cz, layout.dir), sd = footprintSd(u, v);
      if (sd >= 0) return;
      const room = spanRoom(col, i), d = Math.hypot(u, v), wobble = n.n2(x / WOBBLE_SCALE + 11, z / WOBBLE_SCALE), c = columnAt(u, v, d + RING_WOBBLE * wobble, bedOf, layout.side);
      const floor = Math.max(c.floor, -room.down + BED_SEAL + 1), roof = Math.min(roofRel(u, d, floor, sd, n.n2(x / LUMP_SCALE + 60, z / LUMP_SCALE)), room.up - ROOF_SEAL - 1);
      p.floor[k] = floor; p.roof[k] = roof; p.bed[k] = c.bed;
      p.water[k] = floor < c.water ? c.water : NO_WATER;
    });
    return p;
  },
  /**
   * Pure function. A new cave value: the hall is air from the floor to the roof, rock over and under; where the plan is empty, the province's value.
   */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    if (col.mid[i] !== plan.mid[k]) return v;
    const rel = y - col.mid[i], f = plan.floor[k], r = plan.roof[k];
    if (r <= f + 1) return v;
    if (rel > f && rel <= r) return FORCE_AIR;
    if (rel > r && rel <= r + ROOF_SEAL) return Math.min(v, FORCE_ROCK);
    if (rel <= f && rel > f - BED_SEAL) return Math.min(v, FORCE_ROCK);
    return v;
  },
  /**
   * Pure function. Wall block of an exposed cell (paint.js): the bed under water in its ring or pool colour, the cone's vent on its top, the bathhouse paving, travertine on floors and walls with chalk
   * patches and iron stains; high walls and the dome are travertine with teal glow patches.
   */
  wall(c, code, wx, wz, seed, plan, k) {
    const mid = plan?.mid[k];
    if (!mid || plan.floor[k] === 127) return 0;
    const rel = c.y - mid, {heart, layout} = plan, [u, v] = localCell(wx - heart.cx, wz - heart.cz, layout.dir);
    if (c.wet) return bedBlock(plan.bed[k]) || ID.travertine;
    if (c.floor && wx === heart.cx && wz === heart.cz && rel === VENT_REL) return ID.geyser_vent;
    if (c.floor && inHouse(u, v)) return ID.polished;
    const n = patchNoise(seed, "sinter", wx, c.y, wz, PATCH);
    if (c.ceiling || rel - groundAt(u) > WHITE_TO) return n > DOME_GLOW ? ID.sinter_teal : ID.travertine;
    return !c.floor && n > STAIN_OVER ? ID.sinter_orange : n < CHALK_BELOW ? ID.chalk : ID.travertine;
  },
  /** Command. Grows the hall's cells: lanternweed on the bed of warm pools, and the bathhouse (walls, pillars, furniture, the keeper) on the plateau. */
  decorate(env, cell) {
    const plan = planOf(env), k = columnK(cell.x, cell.z), mid = plan?.mid[k];
    if (!mid || plan.floor[k] === 127) return;
    if (cell.c === WATER) weedCell(env, cell, plan, k);
    else if (cell.c === AIR) houseCell(env, cell, plan, mid);
  },
  /** Query. The Places spot: the plateau, SPOT_RING blocks from the heart and outside the bathhouse, in sight of the spring. */
  spot(w, x, y, z, {blob, seed}) {
    const h = lensMiddle(LENSES.warp(seed), blob.x, blob.z), cx = Math.floor(h.x), cz = Math.floor(h.z), [u, v] = localCell(x - cx, z - cz, layoutOf(seed, cx, cz).dir), d = Math.hypot(u, v);
    return d >= SPOT_RING[0] && d <= SPOT_RING[1] && u < TERRACES.from && !inHouse(u, v) && y === Math.round(blob.y) + PLATEAU + 1;
  },
  /** Query. The Places spot looks at the heart. */
  lookAt: ({blob, seed}) => lensMiddle(LENSES.warp(seed), blob.x, blob.z),
  /** Query. Columns the Places search tries first: a ring on the plateau round the spring. */
  probes: ({blob, seed}) => {
    const h = lensMiddle(LENSES.warp(seed), blob.x, blob.z), r = (SPOT_RING[0] + SPOT_RING[1]) / 2;
    return Array.from({length: PROBES}, (_, i) => [Math.round(h.x + r * Math.cos(2 * Math.PI * i / PROBES)), Math.round(h.z + r * Math.sin(2 * Math.PI * i / PROBES))]);
  },
  fog: [0.052, 0.056, 0.058], // pale steam: the hall's mist is its fog
  bed: "spring_bubble",
  blurb: "A hot-spring cave: terraces of white travertine step down in pools, warm and hot, under a high dome. Teal and green water is safe and heals. Yellow, orange and rust water scalds. The Great Spring has rings of colour round an old geyser, and a ruined bathhouse stands behind it with a keeper.",
  inspect: [
    "White travertine, built up over ages by the water running over it. Each step holds a pool.",
    "Teal water over a teal crust. It is warm, and the ache goes out of your legs.",
    "Orange crust under the water. The water over it is far too hot to stand in.",
    "The rings of the Great Spring run from teal at the rim through green and yellow and orange to rust at the vent. The hotter the colour, the hotter the water.",
    "The Old Gusher. The ground round it shakes before it goes.",
  ],
};

/**
 * Command. Lanternweed on the bed of a warm pool (teal or green), a few of them: the pools that glow are the safe ones.
 *
 * @param {object} env @param {object} cell @param {object} plan @param {number} k - column index
 */
function weedCell(env, {x, y, z, floor, r}, plan, k) {
  if (floor && r < WEED_SHARE && (plan.bed[k] === BED.teal || plan.bed[k] === BED.green)) env.w[colIndex(x, y - env.wy0, z)] = ID.lanternweed;
}

/**
 * Command. What an air cell of the plateau gets inside the bathhouse's reach: the ruined walls, the pillars (the bath's four carry a lantern), the counter, benches and chest, and the keeper.
 *
 * @param {object} env @param {object} cell @param {object} plan @param {number} mid - the lens middle (y)
 */
function houseCell(env, {x, y, z, wx, wz}, plan, mid) {
  const {heart, layout} = plan, [u, v] = localCell(wx - heart.cx, wz - heart.cz, layout.dir), h = y - mid - PLATEAU;
  if (u < HOUSE.u[0] || u > HOUSE.u[1] || Math.abs(v) > HOUSE.v[1] || h < 1) return;
  const wall = wallHeight(env.seed, heart.cx, heart.cz, u, v), pillar = pillarHeight(u, v), at = ([pu, pv]) => pu === u && pv === v;
  if (h <= wall) { put(env, x, y, z, ID.chalk_brick); return; }
  if (h <= pillar) { put(env, x, y, z, ID.pillar); return; }
  if (HOUSE.bathPillars.some(at) && h === pillar + 1) { put(env, x, y, z, ID.lantern_paper_warm); return; }
  if (inBath(u, v) || h !== 1) return;
  if (at(HOUSE.keeper)) env.spawns.push({kind: "gnome", x: wx + 0.5, y, z: wz + 0.5, folk: {id: siteId(heart.cx, mid, heart.cz), nook: ID_NAME}, shop: "folk_bath_keeper"});
  else if (HOUSE.counter.some(at)) put(env, x, y, z, ID.crate);
  else if (at(HOUSE.chest)) put(env, x, y, z, ID.hoard_chest);
  else if (HOUSE.benches.some(at)) put(env, x, y, z, ID.stool_oak);
}
