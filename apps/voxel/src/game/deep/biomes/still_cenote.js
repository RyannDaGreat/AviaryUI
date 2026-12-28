/**
 * Still Cenote (owner msg 301: "make each one special"): a Yucatan cenote in the Flooded Deep. A collapsed sinkhole with a shaft of sunlight down to a perfectly clear pool.
 *
 *  - The shelf: a dry limestone cave floor, 16 blocks over the water, roofed low. Three tunnels leave it. It ends at the pit, a round sinkhole with a sheer wall; a ladder goes down it.
 *  - The pit: a dome over it lifts to a chimney, and a column of sunlight falls down the chimney into the pool. Vines and roots hang from the roof, some long enough to reach the water.
 *  - The pool: round, clear, 16 blocks deep, with a sand ledge round most of it. In the middle a Maya-style stepped temple stands on the bed: urns and gold plates lie on its tiers under
 *    the water, and its top is a dry platform in the beam, with a sun altar, a hoard chest and the Stone Guardian.
 *  - The hidden chamber: opposite the ladder an underwater tunnel leaves the bowl near the bed, runs under the shelf and comes up in a small dry room (lanternweed grows thick at its mouth).
 *  - Creatures: glass shrimp, pearl clams (open at noon, snap shut when you reach in) and the glimmer pike (its false lantern draws you, and dims before the lunge). The pearl helm
 *    (3 pearls and 2 copper) lets you stay under longer.
 *
 * Shape class H (per-column plan, then compares per cell). Every decoration is a pure function of the cell and the plan (decorate.js slab independence): the hanging strands and the
 * tiers are known per column, so a slab sees the part of them that reaches it. The geometry lives in cenote_geom.js.
 */
import {ID, blocks} from "../../blocks.js";
import {colIndex} from "../../constants.js";
import {hash3, rand01} from "../../noise.js";
import {eachSpan, blobsNear} from "./field.js";
import {AIR, AREA, SIDE, PAD, WATER, ROCK, FORCE_AIR, FORCE_ROCK, GROUPS, LENSES, bigPlace, biomeNoise, columnPos, patchNoise, spanRoom} from "./kit.js";
import {put} from "./nook_props.js";
import {lensMiddle} from "./silk_geom.js";
import {PIT, PIT_WOBBLE, SHELF, HALL, TUNNELS, CUPOLA, CHIMNEY, TIERS, CHAMBER, layoutOf, localCell, fromLocal, tierAt, radiiAt, floorRel, roofRel, extrasAt, nearMouth, strandLength, beamRadius} from "./cenote_geom.js";

/** Rock the shaper keeps over the roof and under the floor, so the province's caves do not open into the pit and the shelf. */
const ROOF_SEAL = 3, BED_SEAL = 3;
/** Scales (blocks) of the noises: the pit wall's wobble, the ledge's width, the shelf's lumps, its roof's lumps. */
const WOBBLE_SCALE = 20, LEDGE_SCALE = 14, LUMP_SCALE = 9, ROOF_SCALE = 11;
/** The wall in patches of PATCH blocks (patchNoise, never a roll per cell: that was a chequer board): the lake bed is pearl sand over PATCH_PEARL, else sand over BED_SAND, else clay;
 * the ledge is sand over LEDGE_SAND, else gravel; the shelf is moss stone over SHELF_MOSS, chalk over SHELF_CHALK, else gravel; walls are moss stone over WALL_MOSS above WALL_MOSS_FROM. */
const PATCH = 10, PATCH_PEARL = 0.62, BED_SAND = -0.25, LEDGE_SAND = -0.2, SHELF_MOSS = 0.5, SHELF_CHALK = -0.3, WALL_MOSS = 0.4, WALL_MOSS_FROM = 6;
/** Over this rel, within SOIL_RADIUS blocks of the heart, the rock round the opening is soil with roots (the surface is above); the share of it that is root mat is the noise over ROOT_OVER. */
const SOIL_FROM = 30, ROOT_OVER = 0.1, SOIL_RADIUS = 14;
/** The lanternweed roll band on a bed cell (the layer's own plants take the rolls below 0.115, decorate.js BED), and the wider band at the tunnel's mouth. */
const LANTERN_BAND = [0.12, 0.135], MOUTH_BAND = [0.12, 0.2];
/** The offerings on the tiers under the water: the share of the tier's rim cells with an urn, and with a gold plate. */
const URN_SHARE = 0.2, PLATE_SHARE = 0.04;
/** The sun altar on the platform (local cells, u toward the ladder): the pedestal and idol at the middle, the chest, the guardian's spot, the corner pillars and their height. The beam starts at BEAM_FROM. */
const CHEST_AT = [-2, 0], GUARD_AT = [3, 1], PILLAR_AT = 3, PILLAR_HEIGHT = 5, BEAM_FROM = 4, PLATE_AT = 2;
/** Moss on a dry floor: the cell roll over which a cell grows a moss patch. */
const MOSS_OVER = 0.93;
/** Hash salts. */
const SALT = {strand: 8811, kind: 8812};
/** The Places spot stands on the shelf this far from the heart: [nearest, farthest] blocks (a little outside the pit wall, in sight of the beam). */
const SPOT_RING = [PIT + 5, PIT + 25];
/** The ladder: the direction out of the pit for each ladder number, and the name suffix of the ladder block that has its wall that way. */
const OUT = [[1, 0], [0, 1], [-1, 0], [0, -1]], LADDER_FACE = ["w", "n", "e", "s"];
/** The ladder stands no farther than this from the heart (the pit wall's reach plus the ledge's rim) and covers these rel heights (the ledge's air to the shelf's floor). */
const LADDER_REACH = PIT + PIT_WOBBLE + 2, LADDER_FROM = 2;

/** The Places spot of the old shore search stands on a shore: water within this many blocks (a ring) on one of the eight compass sides, and no more than SHORE_DROP blocks under the feet. */
const SHORE_NEAR = [4, 8], SHORE_DROP = 6;

/**
 * Query (reads generated blocks). Whether water lies SHORE_NEAR blocks away on some compass side of a spot (its feet at y), within SHORE_DROP blocks under the feet.
 *
 * @param {{getBlock: (x: number, y: number, z: number) => number}} w @param {number} x @param {number} y @param {number} z
 * @returns {boolean}
 * @example shoreSpot({getBlock: (x, y, z) => x === 6 && y === -3 ? ID.water_8 : 0}, 0, 0, 0) // true
 * @example shoreSpot({getBlock: () => 0}, 0, 0, 0) // false
 */
export const shoreSpot = (w, x, y, z) => {
  for (let d = SHORE_NEAR[0]; d <= SHORE_NEAR[1]; d++) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]])
    for (let drop = 1; drop <= SHORE_DROP; drop++) if (blocks[w.getBlock(x + dx * d, y - drop, z + dz * d)].liquid === "water") return true;
  return false;
};

const ID_NAME = "still_cenote";
/** The decoration plan of this biome, found by decorate hooks through `env.ctx.plans`. */
export const planOf = env => env.cenote ??= env.ctx.plans.find(p => p?.owner === ID_NAME);
/** Pure function. The index of the column of the context that holds window cell (x, z). @example columnK(0, 0) // SIDE + 1 */
const columnK = (x, z) => (z + PAD) * SIDE + x + PAD;

/**
 * Pure function. The block of an exposed cell of the temple: gold plates set in the platform's floor, sandstone paving on the tiers' tops, and the faces in sandstone brick with a
 * carved band every fourth row.
 *
 * @param {number} y - the cell's height @param {boolean} floor - air above @param {number} tier - 1..4 @param {number} rel - height over the water @param {number} u @param {number} v - local cell
 * @returns {number} block id
 * @example pyramidBlock(-4, false, 3, -5, 2, 2) === ID.dg_sand_brick // true
 * @example pyramidBlock(-6, false, 3, -7, 2, 2) === ID.dg_sand_carved // true
 * @example pyramidBlock(1, true, 4, 1, 0, PLATE_AT) === ID.gold_plate // true
 * @example pyramidBlock(1, true, 4, 1, 1, 1) === ID.dg_sand_brick // true
 */
export function pyramidBlock(y, floor, tier, rel, u, v) {
  if (floor) return tier === TIERS.length && rel === TIERS[tier - 1].top && u === 0 && Math.abs(v) === PLATE_AT ? ID.gold_plate : ID.dg_sand_brick;
  return (y & 3) === 2 ? ID.dg_sand_carved : ID.dg_sand_brick;
}

export const STILL_CENOTE = {
  id: ID_NAME, name: "Still Cenote", layer: "flooded", danger: 3,
  place: bigPlace(GROUPS.mo_large.id, [250, 520], 90, [-60, -140], [-6, -260]),
  dry: true,
  pool: {liquid: "water", top: 0},
  ambient: 1.3, // the pit is dark outside the beam: a little more of the least light lets the temple read from the ledge
  /**
   * Query (reads the seeded noise and the lens table). The per-column plan: the heart and the layout, then for each column its floor and roof (rel), the temple tier, the strand that hangs
   * from its roof, and the carved and sealed ranges of the chamber, its tunnel and the shelf's tunnels.
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   */
  plan(ctx, D, code) {
    const col = ctx.bio, n = biomeNoise(D.seed, "cenote"), rect = {x0: ctx.x0 - PAD, z0: ctx.z0 - PAD, x1: ctx.x0 + SIDE - PAD - 1, z1: ctx.z0 + SIDE - PAD - 1};
    const blobs = blobsNear(D.seed, LENSES.groups, rect.x0, rect.z0, rect.x1, rect.z1).filter(b => b.code === code);
    if (!blobs.length) throw new Error("still_cenote: a column holds the biome but the lens table has no lens of it near");
    const here = [ctx.x0 + SIDE / 2, ctx.z0 + SIDE / 2], blob = blobs.reduce((a, b) => Math.hypot(a.x - here[0], a.z - here[1]) <= Math.hypot(b.x - here[0], b.z - here[1]) ? a : b);
    const middle = lensMiddle(LENSES.warp(D.seed), blob.x, blob.z), cx = Math.floor(middle.x), cz = Math.floor(middle.z), layout = layoutOf(D.seed, cx, cz);
    const [cdx, cdz] = fromLocal(-CHAMBER.at, 0, layout.ladder); // the chamber lies opposite the ladder: local -u
    const heart = {...middle, cx, cz}, p = {owner: ID_NAME, heart, layout, chamber: {cx: Math.round(middle.x + cdx), cz: Math.round(middle.z + cdz)},
      mid: new Int16Array(AREA), d: new Float32Array(AREA), floor: new Int8Array(AREA).fill(127), roof: new Int8Array(AREA), tier: new Uint8Array(AREA), chim: new Uint8Array(AREA),
      strand: new Uint8Array(AREA), root: new Uint8Array(AREA), mouth: new Uint8Array(AREA), extra: new Uint8Array(AREA),
      c1lo: new Int8Array(AREA).fill(127), c1hi: new Int8Array(AREA).fill(-128), c2lo: new Int8Array(AREA).fill(127), c2hi: new Int8Array(AREA).fill(-128),
      slo: new Int8Array(AREA).fill(127), shi: new Int8Array(AREA).fill(-128)};
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return;
      const [x, z] = columnPos(ctx, k), dx = x + 0.5 - middle.x, dz = z + 0.5 - middle.z, d = Math.hypot(dx, dz), room = spanRoom(col, i);
      p.mid[k] = col.mid[i]; p.d[k] = d;
      const ex = extrasAt(layout, dx, dz);
      if (room.up > TUNNELS.air[1] + ROOF_SEAL) {
        ex.carve.forEach(([lo, hi], j) => { if (hi >= -room.down + BED_SEAL + 1) { p[j ? "c2lo" : "c1lo"][k] = Math.max(lo, -room.down + BED_SEAL + 1); p[j ? "c2hi" : "c1hi"][k] = Math.min(hi, room.up - ROOF_SEAL - 1); p.extra[k] = 1; } });
        if (ex.seal) { p.slo[k] = Math.max(ex.seal[0], -room.down + 1); p.shi[k] = Math.min(ex.seal[1], room.up - 1); p.extra[k] = 1; }
      }
      p.mouth[k] = nearMouth(layout, dx, dz) ? 1 : 0;
      if (d >= HALL) return;
      const radii = radiiAt(n.n2(x / WOBBLE_SCALE + 11, z / WOBBLE_SCALE), n.n2(x / LEDGE_SCALE + 3, z / LEDGE_SCALE), Math.atan2(dz, dx), layout.ladder);
      const tier = d < radii.pool ? tierAt(x - cx, z - cz) : 0;
      p.tier[k] = tier;
      p.floor[k] = Math.max(floorRel(d, radii, tier, n.n2(x / LUMP_SCALE, z / LUMP_SCALE)), -room.down + BED_SEAL + 1);
      p.roof[k] = Math.min(roofRel(d, radii.pit, n.n2(x / ROOF_SCALE + 60, z / ROOF_SCALE)), room.up - ROOF_SEAL - 1);
      p.chim[k] = d <= CHIMNEY + 1 ? 1 : 0;
      const h = hash3(D.seed + SALT.strand, x, 0, z);
      p.strand[k] = strandLength(rand01(h), rand01(hash3(D.seed + SALT.strand, z, 1, x)), d, p.roof[k]);
      p.root[k] = rand01(hash3(D.seed + SALT.kind, x, 2, z)) < 0.3 ? 1 : 0;
    });
    return p;
  },
  /**
   * Pure function. A new cave value: the chamber, its shaft and tunnel and the shelf's tunnels are air (their surroundings rock); the pit and the shelf are air from the floor to the roof,
   * rock over and under. Where the plan is empty, the province's value.
   */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    if (col.mid[i] !== plan.mid[k]) return v;
    const rel = y - col.mid[i];
    if (plan.extra[k]) {
      if ((rel >= plan.c1lo[k] && rel <= plan.c1hi[k]) || (rel >= plan.c2lo[k] && rel <= plan.c2hi[k])) return FORCE_AIR;
      if (rel >= plan.slo[k] && rel <= plan.shi[k]) return Math.min(v, FORCE_ROCK);
    }
    const f = plan.floor[k], r = plan.roof[k];
    if (r <= f + 1) return v;
    if (rel > f && rel <= r) return FORCE_AIR;
    if (rel > r && rel <= r + ROOF_SEAL) return Math.min(v, FORCE_ROCK);
    if (rel <= f && rel > f - BED_SEAL) return Math.min(v, FORCE_ROCK);
    return v;
  },
  /**
   * Pure function. Wall block of an exposed cell (paint.js), always in patches of smooth noise: the temple in sandstone, the bed pearl sand, sand or clay, the ledge sand over gravel,
   * the shelf moss stone, chalk and gravel, the walls chalk with moss higher up, the dome soil and roots over SOIL_FROM, and the chimney's cap a patch of light.
   */
  wall(c, code, wx, wz, seed, plan, k) {
    const mid = plan?.mid[k], rel = mid ? c.y - mid : 0, n = patchNoise(seed, "cenote", wx, c.y, wz, PATCH), tier = mid ? plan.tier[k] : 0;
    if (tier && rel <= TIERS[tier - 1].top) { const [u, v] = localCell(wx - plan.heart.cx, wz - plan.heart.cz, plan.layout.ladder); return pyramidBlock(c.y, c.floor, tier, rel, u, v); }
    if (c.ceiling && mid && plan.chim[k] && rel > CUPOLA) return ID.light_shaft;
    if (c.wet) return n > PATCH_PEARL ? ID.pearl_bed : n > BED_SAND ? ID.sand : ID.clay;
    if (c.floor) return rel >= SHELF - 1 ? (n > SHELF_MOSS ? ID.mossstone : n > SHELF_CHALK ? ID.chalk : ID.gravel) : n > LEDGE_SAND ? ID.sand : ID.gravel;
    if (rel > SOIL_FROM && mid && plan.d[k] < SOIL_RADIUS) return n > ROOT_OVER ? ID.root_mat : ID.dirt;
    return rel > WALL_MOSS_FROM && n > WALL_MOSS ? ID.mossstone : ID.chalk;
  },
  /** Command. Grows the cenote's cells: in water the offerings on the tiers and the lanternweed; in air the sun altar, the beam, the ladder, the hanging strands, the chamber's props and moss. */
  decorate(env, cell) {
    const plan = planOf(env), k = columnK(cell.x, cell.z), mid = plan?.mid[k];
    if (!mid) return;
    const rel = cell.y - mid;
    if (cell.c === WATER) waterCell(env, cell, plan, k, rel);
    else if (cell.c === AIR) airCell(env, cell, plan, k, rel);
  },
  /** Query. The Places spot stands on the shelf, outside the pit and in sight of the beam: SPOT_RING blocks from the heart. */
  spot(w, x, y, z, {blob, seed}) {
    const h = lensMiddle(LENSES.warp(seed), blob.x, blob.z), d = Math.hypot(x + 0.5 - h.x, z + 0.5 - h.z);
    return d >= SPOT_RING[0] && d <= SPOT_RING[1];
  },
  /** Query. The Places spot looks at the heart. */
  lookAt: ({blob, seed}) => lensMiddle(LENSES.warp(seed), blob.x, blob.z),
  /** Query. Columns the Places search tries first: a ring on the shelf round the pit. */
  probes: ({blob, seed}) => {
    const h = lensMiddle(LENSES.warp(seed), blob.x, blob.z), r = (SPOT_RING[0] + SPOT_RING[1]) / 2;
    return Array.from({length: PROBES}, (_, i) => [Math.round(h.x + r * Math.cos(2 * Math.PI * i / PROBES)), Math.round(h.z + r * Math.sin(2 * Math.PI * i / PROBES))]);
  },
  boss: "stone_guardian", // the keeper of the hoard chest on the platform (deep/biomes/lairs.js); it is also a spawn point on the platform, so it is there on the first visit (the kind's cap is 1)
  fog: [0.008, 0.034, 0.048], // clear teal
  spawns: [["glass_shrimp", 4, {water: true}], ["pearl_clam", 2, {water: true}], ["glimmer_pike", 1, {water: true}]],
  bed: "cenote_hum",
  blurb: "A Yucatan cenote: a collapsed sinkhole with a column of sunlight falling into a perfectly clear blue pool. Vines and roots hang from the opening and a ladder goes down the cliff. Under the water a stepped stone temple stands with urns and gold plates on its tiers, and an underwater tunnel leads to a hidden air chamber. Clams open at noon, and something dark waits deep down with a lantern of its own.",
  inspect: [
    "Water so clear that the temple on the bed looks an arm's length away. The sun comes down the hole and lands on its top.",
    "Roots as thick as ropes come down the shaft from the trees above. Some of them reach the water.",
    "Sandstone cut in steps, with a carved band round every tier. Somebody left gifts here, and the water kept them.",
    "A pale shore of sand and chalk. The roof fell in long ago and the lake never noticed.",
    "Pearls lie in the sand here, and the clams that make them keep their shells shut unless it is noon.",
  ],
};
/** How many columns the Places search tries round the pit. */
const PROBES = 12;

/**
 * Command. What a water cell gets: urns and gold plates on the rim of the temple's tiers (offerings), lanternweed on the bed (thicker at the tunnel's mouth, a hint for a diver).
 *
 * @param {object} env @param {object} cell @param {object} plan @param {number} k - column index @param {number} rel - height over the water
 */
function waterCell(env, {x, y, z, wx, wz, floor, r}, plan, k, rel) {
  if (!floor) return;
  const tier = plan.tier[k], at = colIndex(x, y - env.wy0, z);
  if (tier && tier < TIERS.length) {
    const T = TIERS[tier - 1];
    if (rel === T.top + 1 && Math.max(Math.abs(wx - plan.heart.cx), Math.abs(wz - plan.heart.cz)) === T.hw) { if (r < URN_SHARE) env.w[at] = ID.old_urn; else if (r < URN_SHARE + PLATE_SHARE) env.w[at] = ID.gold_plate; }
    return;
  }
  const [lo, hi] = plan.mouth[k] ? MOUTH_BAND : LANTERN_BAND;
  if (!tier && r >= lo && r < hi) env.w[at] = ID.lanternweed;
}

/**
 * Command. What an air cell gets: on the platform the sun altar (pedestal and idol, chest, corner pillars); the beam of sunlight over it; the ladder on the pit wall; a hanging strand
 * from the roof; the chamber's chest and bones; a moss patch on a dry floor.
 *
 * @param {object} env @param {object} cell @param {object} plan @param {number} k - column index @param {number} rel - height over the water
 */
function airCell(env, cell, plan, k, rel) {
  const {x, y, z, wx, wz, floor, r} = cell, {heart, layout} = plan, du = wx - heart.cx, dv = wz - heart.cz, [u, v] = localCell(du, dv, layout.ladder), roof = plan.roof[k];
  if (plan.tier[k] === TIERS.length && rel >= 2 && platformCell(env, cell, plan, rel, u, v)) return;
  if (rel >= BEAM_FROM && Math.hypot(du, dv) <= beamRadius(rel) && put(env, x, y, z, ID.light_shaft)) return;
  if (v === 0 && u > 0 && rel >= LADDER_FROM && rel <= SHELF && plan.d[k] < LADDER_REACH) {
    const [ox, oz] = OUT[layout.ladder];
    if (env.code(x + ox, y, z + oz) >= ROCK) { put(env, x, y, z, ID[`ladder_${LADDER_FACE[layout.ladder]}`]); return; }
  }
  const length = plan.strand[k];
  if (length && rel <= roof && rel > roof - length) { put(env, x, y, z, plan.root[k] ? ID.hanging_roots : ID.hangvine); return; }
  if (floor && rel === 2) {
    const [cx, cz] = [plan.chamber.cx, plan.chamber.cz];
    if (wx === cx + 2 && wz === cz) { put(env, x, y, z, ID.smuggler_cache); return; }
    if (wx === cx - 2 && wz === cz + 1) { put(env, x, y, z, ID.dg_bones); return; }
    if (wx === cx - 2 && wz === cz + 2) { put(env, x, y, z, ID.dg_skull); return; }
  }
  if (floor && rel >= 2 && r > MOSS_OVER) put(env, x, y, z, ID.moss_patch);
}

/**
 * Command. The sun altar on the platform: a carved pedestal with an idol on it at the middle (under the beam), the hoard chest, four sandstone pillars at the corners. Returns whether
 * the cell was taken. Also reports the Stone Guardian's spawn point (on the platform's floor at GUARD_AT).
 *
 * @param {object} env @param {object} cell @param {object} plan @param {number} rel @param {number} u @param {number} v - local cell
 * @returns {boolean}
 */
function platformCell(env, {x, y, z, wx, wz, floor}, plan, rel, u, v) {
  if (floor && rel === 2 && u === GUARD_AT[0] && v === GUARD_AT[1]) env.spawns.push({kind: "stone_guardian", x: wx + 0.5, y, z: wz + 0.5});
  if (u === 0 && v === 0 && rel <= 3) return put(env, x, y, z, rel === 2 ? ID.dg_sand_carved : ID.dg_sand_plinth_idol);
  if (u === CHEST_AT[0] && v === CHEST_AT[1] && rel === 2) return put(env, x, y, z, ID.hoard_chest);
  if (Math.abs(u) === PILLAR_AT && Math.abs(v) === PILLAR_AT && rel < 2 + PILLAR_HEIGHT) return put(env, x, y, z, ID.dg_sand_pillar);
  return false;
}
