/**
 * Flooded Cathedral (owner msg 301: "so many lame underground areas that don't really feel special. Make each one special."): a drowned cathedral standing in a vast flooded cavern.
 *
 *  - The lake: the lens is one great cavern, a lake as deep as the building is tall, under a roof high enough for a tower. A stone causeway runs out across the water to the west door.
 *  - The building (cathedral_geom.js): a west tower with a belfry and spire, a nave with aisles, pointed arches, clerestory and flying buttresses, a transept, a chancel and an apse.
 *    Water stands in all of it, three blocks over the pavement of the nave and knee deep on the chancel's dais. Stained glass (six hues) lights it with its own colours.
 *  - Inside (cathedral_props.js): pews under the water, chandeliers on chains, the organ in its loft over the west door (play it: deep/biomes/organ.js), bells in the tower, the high altar
 *    with its hoard, the Drowned Bishop who keeps it, and under the pavement a flooded crypt of squat piers and tombs, closed at its far end by a gate that only the hymn opens.
 *
 * Shape class H (per-column plan, then a lookup per cell), like the Silk Warren: the plan holds the cavern's floor and roof and the position of every column in the building's frame.
 * Everything a cell shows is a pure function of that frame position (decorate.js slab independence): the shaper and the painter and the decorator all ask `cathedralCell`.
 */
import {ID, blocks} from "../../blocks.js";
import {colIndex} from "../../constants.js";
import {hash3, rand01, lerp, smoothstep} from "../../noise.js";
import {eachSpan, blobsNear} from "./field.js";
import {AIR as MASK_AIR, WATER as MASK_WATER, AREA, SIDE, PAD, FORCE_AIR, FORCE_ROCK, GROUPS, LENSES, bigPlace, biomeNoise, columnPos, spanRoom} from "./kit.js";
import {lensMiddle} from "./silk_geom.js";
import {NONE, AIR, WALL, FLOOR, PIER, RIB, FOUND, STAIR, QUAY, GATE, GLASS, cathedralCell} from "./cathedral_geom.js";
import {furnishing, ALTAR} from "./cathedral_props.js";
import {HUES} from "./cathedral_blocks.js";

/** Heights are blocks over the lens middle (`rel`). The nave pavement's first air cell is rel PAVEMENT (the building's h 0). The lake surface is rel 0 (the pool). */
const PAVEMENT = -2, LAKE = 0;
/** The cavern opens from CAVERN_FROM blocks inside the rim and is whole CAVERN_WHOLE blocks in; its roof reaches ROOF_MAX and its bed BED_DEPTH under the lake's middle, with ROOF_NOISE and BED_NOISE of lumps. */
const CAVERN_FROM = 14, CAVERN_WHOLE = 70, ROOF_MAX = 60, ROOF_NOISE = 5, BED_DEPTH = 16, BED_NOISE = 3, LUMP_SCALE = 34;
/** Round the building the bed is flat (the arena): this radius, and the width it eases over. */
const ARENA_R = 80, ARENA_EASE = 30;
/** Rock the shaper keeps over the roof and under the bed so the province's caves do not open into the cavern. */
const ROOF_SEAL = 3, BED_SEAL = 3;
/** The building's frame reaches this far from the heart (blocks, u and |v|): a column farther away than this is plain cavern. */
const REACH = {u: [-142, 42], v: 31};

const ID_NAME = "flooded_cathedral";
/** The Places spot stands on the causeway this far west of the tower door (u), and looks at the tower. */
const SPOT_U = -66, SPOT_TOWER_U = -44;

/** The kinds of cell that are solid rock in the shape mask. */
const SOLID = new Set([WALL, FLOOR, PIER, RIB, FOUND, STAIR, QUAY, GATE]);

/**
 * Pure function. Where the cavern is and how tall: its share of a cell from its distance to the rim, and how flat the bed is near the building.
 *
 * @param {number} rim - blocks to the lens rim @param {number} heartDistance - blocks to the heart
 * @returns {{cavern: number, arena: number}} 0..1 each
 * @example cavernShares(0, 100).cavern // 0
 * @example cavernShares(70, 100).cavern // 1
 * @example cavernShares(70, 10).arena // 1
 * @example cavernShares(70, 200).arena // 0
 */
export const cavernShares = (rim, heartDistance) => ({cavern: smoothstep(CAVERN_FROM, CAVERN_WHOLE, rim), arena: 1 - smoothstep(ARENA_R, ARENA_R + ARENA_EASE, heartDistance)});

/**
 * Pure function. The bed and the roof of the cavern at a column (blocks over the lens middle).
 *
 * @param {{cavern: number, arena: number}} share @param {number} lumpBed @param {number} lumpRoof - noise in [-1, 1]
 * @returns {{bed: number, roof: number}}
 * @example cavernBedRoof({cavern: 0, arena: 0}, 0, 0) // {bed: 0, roof: 0}
 * @example cavernBedRoof({cavern: 1, arena: 1}, 1, 1).bed // -16 (flat round the building)
 * @example cavernBedRoof({cavern: 1, arena: 0}, 1, 1).roof // 65
 */
export function cavernBedRoof({cavern, arena}, lumpBed, lumpRoof) {
  const bed = -BED_DEPTH * cavern + BED_NOISE * lumpBed * cavern * (1 - arena), roof = ROOF_MAX * Math.pow(cavern, 0.6) + ROOF_NOISE * lumpRoof * cavern;
  return {bed: Math.round(bed) + 0, roof: Math.round(roof)};
}

/** The decoration plan of this biome, found by decorate hooks through `env.ctx.plans`. */
export const planOf = env => env.cathedral ??= env.ctx.plans.find(p => p?.owner === ID_NAME);

/** Pure function. The block id of a key; throws for a key that is not a block, so a typo in the furnishing does not paint air. @example blockId("stone_brick") === ID.stone_brick // true */
const blockId = key => { if (ID[key] === undefined) throw new Error(`cathedral.js: unknown block ${key}`); return ID[key]; };

/**
 * Pure function. The block key of a solid cell of the building (the painter): brick for walls, mossy near the water, pale chalk for piers and ribs, a chequer of two marbles for floors,
 * stairs for the crypt's flight.
 *
 * @param {number} kind - WALL, FLOOR, PIER, RIB, FOUND, STAIR, QUAY or GATE @param {number} u @param {number} v @param {number} h @param {number} roll - the cell's roll in [0, 1)
 * @returns {string}
 * @example wallKey(WALL, 0, 0, 10, 0.5) // "stone_brick"
 * @example wallKey(WALL, 0, 0, 2, 0.1) // "mossy_brick"
 * @example wallKey(FLOOR, 1, 0, -1, 0.5) // "polished"
 * @example wallKey(FLOOR, 0, 0, -1, 0.5) // "chalk_brick"
 * @example wallKey(GATE, 29, 0, -7, 0.5) // "crypt_gate"
 */
export function wallKey(kind, u, v, h, roll) {
  const WET = 4, MOSS_WET = 0.55, MOSS_DRY = 0.05;
  switch (kind) {
    case FLOOR: return (u + v) & 1 ? "polished" : "chalk_brick";
    case PIER: case RIB: return "chalk_brick";
    case STAIR: return "polished_stair_w";
    case GATE: return "crypt_gate";
    case QUAY: return h >= 3 ? "polished" : "stone_brick";
    default: return roll < (h <= WET ? MOSS_WET : MOSS_DRY) ? "mossy_brick" : "stone_brick";
  }
}

export const FLOODED_CATHEDRAL = {
  id: ID_NAME, name: "Flooded Cathedral", layer: "flooded", danger: 3,
  place: {...bigPlace(GROUPS.mo_nook2.id, [135, 175], 64, [-100, -320], [-30, -400]), first: true}, // first: the whole shape wins over any region that overlaps it (a built set piece is never cut)
  cave: 0.34, tunnel: 0.06,
  pool: {liquid: "water", top: LAKE},
  dry: true,
  ambient: 1.5, // the nave is dark between the windows: a little more of the least light lets its shapes read
  /**
   * Query (reads the seeded noise and the lens table). The per-column plan: the cavern's bed and roof and the column's place in the building's frame.
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   * @returns {{owner: string, mid: Int16Array, bed: Int8Array, roof: Int8Array, u: Int16Array, v: Int16Array, near: Uint8Array, heart: {x: number, z: number, cx: number, cz: number}}}
   */
  plan(ctx, D, code) {
    const col = ctx.bio, n = biomeNoise(D.seed, "cathedral"), rect = {x0: ctx.x0 - PAD, z0: ctx.z0 - PAD, x1: ctx.x0 + SIDE - PAD - 1, z1: ctx.z0 + SIDE - PAD - 1};
    const blobs = blobsNear(D.seed, LENSES.groups, rect.x0, rect.z0, rect.x1, rect.z1).filter(b => b.code === code);
    if (!blobs.length) throw new Error("flooded_cathedral: a column holds the biome but the lens table has no lens of it near");
    const here = [ctx.x0 + SIDE / 2, ctx.z0 + SIDE / 2], blob = blobs.reduce((a, b) => Math.hypot(a.x - here[0], a.z - here[1]) <= Math.hypot(b.x - here[0], b.z - here[1]) ? a : b);
    const middle = lensMiddle(LENSES.warp(D.seed), blob.x, blob.z), heart = {...middle, cx: Math.floor(middle.x), cz: Math.floor(middle.z)};
    const p = {owner: ID_NAME, mid: new Int16Array(AREA), bed: new Int8Array(AREA), roof: new Int8Array(AREA), u: new Int16Array(AREA), v: new Int16Array(AREA), near: new Uint8Array(AREA), heart};
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return;
      const [x, z] = columnPos(ctx, k), share = cavernShares(col.rim[i], Math.hypot(x + 0.5 - heart.x, z + 0.5 - heart.z)), room = spanRoom(col, i);
      const br = cavernBedRoof(share, n.n2(x / LUMP_SCALE, z / LUMP_SCALE), n.n2(x / LUMP_SCALE + 50, z / LUMP_SCALE));
      p.mid[k] = col.mid[i];
      p.bed[k] = Math.max(br.bed, -room.down + BED_SEAL + 1);
      p.roof[k] = Math.min(br.roof, room.up - ROOF_SEAL - 1);
      p.u[k] = x - heart.cx; p.v[k] = z - heart.cz;
      p.near[k] = share.cavern > 0 && p.u[k] >= REACH.u[0] && p.u[k] <= REACH.u[1] && Math.abs(p.v[k]) <= REACH.v ? 1 : 0;
    });
    return p;
  },
  /** Pure function. A new cave value: the building's solid and air inside the cavern (from its bed to its roof), rock sealing over and under it. Where the plan is empty, the province's value. */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    const bed = plan.bed[k], roof = plan.roof[k];
    if (col.mid[i] !== plan.mid[k] || roof <= bed + 1) return v;
    const rel = y - col.mid[i];
    if (rel >= bed && rel <= roof) return plan.near[k] && SOLID.has(cathedralCell(plan.u[k], plan.v[k], rel - PAVEMENT)) ? FORCE_ROCK : FORCE_AIR;
    if ((rel < bed && rel >= bed - BED_SEAL) || (rel > roof && rel <= roof + ROOF_SEAL)) return Math.min(v, FORCE_ROCK);
    return v;
  },
  /** Pure function. The painter of the building's solid cells; null for the bed and the cavern's own rock (the layer's clay and gravel). */
  wall: (c, code, wx, wz, seed, plan, k) => {
    if (!plan?.near[k]) return 0;
    const u = plan.u[k], v = plan.v[k], h = c.y - plan.mid[k] - PAVEMENT, kind = cathedralCell(u, v, h);
    return SOLID.has(kind) ? blockId(wallKey(kind, u, v, h, c.r)) : 0;
  },
  /** Command. Furnishes the building: its windows (stained glass) and what stands in it (cathedral_props.js). */
  decorate(env, cell) {
    const {x, y, z, wx, wz, c, r} = cell, plan = planOf(env);
    if (!plan) return;
    const k = (z + PAD) * SIDE + x + PAD;
    if (!plan.mid[k] || !plan.near[k] || (c !== MASK_AIR && c !== MASK_WATER)) return;
    const u = plan.u[k], v = plan.v[k], h = y - plan.mid[k] - PAVEMENT, kind = cathedralCell(u, v, h);
    if (kind >= GLASS) { set(env, x, y, z, c, ID[`stained_${HUES[kind - GLASS][0]}`]); return; }
    if (kind !== AIR) return;
    const key = furnishing(u, v, h, r);
    if (key) set(env, x, y, z, c, blockId(key));
    if (u === ALTAR.keeper && v === 0 && h === ALTAR.top) env.spawns.push({kind: "drowned_bishop", x: wx + 0.5, y, z: wz + 0.5});
  },
  /** Query. The column the Places search tries first (deep/places.js): the causeway, in front of the tower door. */
  probes: ({blob, seed}) => { const h = lensMiddle(LENSES.warp(seed), blob.x, blob.z); return [[Math.floor(h.x) + SPOT_U, Math.floor(h.z)]]; },
  /** Query. The Places spot looks at the tower. */
  lookAt: ({blob, seed}) => { const h = lensMiddle(LENSES.warp(seed), blob.x, blob.z); return {x: Math.floor(h.x) + SPOT_TOWER_U, z: Math.floor(h.z)}; },
  fog: [0.014, 0.030, 0.034], // deep teal haze over the water
  bed: "cathedral_drip",
  flicker: {amp: 0.04, hz: 1.9}, // candle light on water
  boss: "drowned_bishop",
  spawns: [["cavefin", 2, {water: true}], ["glass_shrimp", 2, {water: true}], ["gloombat", 2], ["bruntusk", 1]],
  blurb: "A flooded cathedral standing in a lake under a cavern roof: a tower with a bell, a nave of pointed arches with flying buttresses, stained glass that lights the water in six colours, and a crypt below. Play the organ. A bishop keeps the altar.",
  inspect: [
    "A pillar, wet to the height of your hand. The water has been this high for a long time.",
    "Stained glass, leaded in small pieces. The light that comes through is the only colour down here.",
    "A pew under the water. The wood is soft, but still holds a shape.",
    "Pale stone, cut by people who meant it to last.",
  ],
};

/**
 * Command. Writes a block into a non-solid cell of the window: into water the waterlogged twin of a shaped block (a ladder, a slab) so the water stays in it. Not into rock, and not over another block.
 *
 * @param {object} env - decorate.js env @param {number} x @param {number} y @param {number} z @param {number} c - the cell's mask code (AIR or WATER) @param {number} id
 */
function set(env, x, y, z, c, id) {
  const i = colIndex(x, y - env.wy0, z);
  if (c === MASK_AIR && env.w[i] !== 0) return;
  env.w[i] = c === MASK_WATER ? blocks[id].wetId ?? id : id;
}
