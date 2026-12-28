/**
 * Flooded Caves (owner msg 301: "so many lame underground areas that don't really feel special. Make each one special."): a cave-diving system in the Flooded Deep.
 * It used to be one big plain cave under still water (the clay floor and a roof of stone drips, regions.js before this file). Now it is a place you dive:
 *
 *  - rooms and passages (drowned_layout.js): a Dive Camp on a dry shore, an air-dome Gallery with the old Diving Bell, a wide Shipwreck Cavern, the Eel Gardens (a forest of pillars
 *    with moray holes in the walls), the Angler Abyss (a deep pit) and the Vault, a drowned treasure room behind a narrow squeeze;
 *  - air you can breathe: every room whose roof stands over the water keeps an air dome, there are chimneys along the long passages, the bell holds air, and so does the captain's cabin;
 *  - rope lines (guide lines) on the floor lead from the camp to the wreck and on to the vault; one is cut (drowned_props.js).
 *
 * Shape class H (per-column plan, then compares per cell), like the Silk Warren. Every decoration is a pure function of the cell and the plan (decorate.js slab independence).
 */
import {ID} from "../../blocks.js";
import {hash3, rand01} from "../../noise.js";
import {eachSpan, blobsNear} from "./field.js";
import {AREA, SIDE, PAD, FORCE_AIR, FORCE_ROCK, GROUPS, LENSES, bigPlace, biomeNoise, columnPos, spanRoom} from "./kit.js";
import {lensMiddle} from "./silk_geom.js";
import {layoutOf, columnShape, pillarAt, streamOf, ZONE, WATER_REL} from "./drowned_layout.js";
import {decorateDrowned, wallZone, piecesNear, creatureCells} from "./drowned_props.js";

/** Rock the shaper keeps over the roof and under the floor so the province's caves do not open into a room. */
const ROOF_SEAL = 3, FLOOR_SEAL = 3;
/** The scale (blocks) of the noise that lifts and lowers floors and roofs. */
const LUMP_SCALE = 9;
/** The columns tried round the camp for the standing spot: a ring of 3 and one of 6 blocks, eight each. */
const SHORE_RING = [3, 6].flatMap(r => [0, 1, 2, 3, 4, 5, 6, 7].map(k => [Math.round(r * Math.cos(k * Math.PI / 4)), Math.round(r * Math.sin(k * Math.PI / 4))]));
const ID_NAME = "drowned_galleries";

/** The plan of the biome ID_NAME, found by decorate hooks through `env.ctx.plans`. */
export const planOf = env => env.drowned ??= env.ctx.plans.find(p => p?.owner === ID_NAME);

/** The layout the last `stream` call used, and how far (blocks) from its heart a point still counts for it (the system spans about 130 blocks each way). */
let lastLayout = null;
const LAYOUT_REACH = 160;

/**
 * Query (reads the lens table; keeps the last layout). The layout of the lens that holds a point, or null when no lens of the biome is near.
 *
 * @param {number} seed @param {number} code - the biome's code @param {number} x @param {number} z
 */
function layoutAround(seed, code, x, z) {
  if (lastLayout?.seed === seed && Math.hypot(x - lastLayout.frame.cx, z - lastLayout.frame.cz) < LAYOUT_REACH) return lastLayout;
  const blob = blobsNear(seed, LENSES.groups, x, z, x, z).find(b => b.code === code);
  if (!blob) return null;
  const middle = lensMiddle(LENSES.warp(seed), blob.x, blob.z);
  return lastLayout = layoutOf(seed, {cx: Math.floor(middle.x), cz: Math.floor(middle.z)});
}

export const DROWNED_GALLERIES = {
  id: ID_NAME, name: "Flooded Caves", layer: "flooded", danger: 3,
  place: {...bigPlace(GROUPS.mo_large.id, [180, 230], 66, [-78, -92], [-26, -158]), first: true}, // a set piece needs its whole shape: it wins where another lens meets it (field.js)
  cave: 0.22, tunnel: 0.08,
  pool: {liquid: "water", top: WATER_REL},
  dry: true, // the layer's own water table is gone: over the pool's level the air stays air (the air domes)
  /**
   * Query (reads the seeded noise and the lens table). The per-column plan: the open interval of every column of the system, its zone, and its pillars and rope lines.
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   * @returns {{owner: string, mid: Int16Array, floor: Int8Array, roof: Int8Array, zone: Uint8Array, pillar: Uint8Array, rope: Uint8Array, layout: object, lens: {mid: number}}}
   */
  plan(ctx, D, code) {
    const col = ctx.bio, n = biomeNoise(D.seed, "drowned"), rect = {x0: ctx.x0 - PAD, z0: ctx.z0 - PAD, x1: ctx.x0 + SIDE - PAD - 1, z1: ctx.z0 + SIDE - PAD - 1};
    const blobs = blobsNear(D.seed, LENSES.groups, rect.x0, rect.z0, rect.x1, rect.z1).filter(b => b.code === code);
    if (!blobs.length) throw new Error("drowned: a column holds the biome but the lens table has no lens of it near");
    const here = [ctx.x0 + SIDE / 2, ctx.z0 + SIDE / 2], blob = blobs.reduce((a, b) => Math.hypot(a.x - here[0], a.z - here[1]) <= Math.hypot(b.x - here[0], b.z - here[1]) ? a : b);
    const middle = lensMiddle(LENSES.warp(D.seed), blob.x, blob.z), heart = {cx: Math.floor(middle.x), cz: Math.floor(middle.z)};
    const layout = layoutOf(D.seed, heart);
    const p = {owner: ID_NAME, mid: new Int16Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA), zone: new Uint8Array(AREA), pillar: new Uint8Array(AREA), rope: new Uint8Array(AREA), layout, lensMid: 0, pieces: [], creatures: []};
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return;
      const [x, z] = columnPos(ctx, k), shape = columnShape(layout, x, z, n.n2(x / LUMP_SCALE, z / LUMP_SCALE)), room = spanRoom(col, i);
      if (!shape) return;
      const floor = Math.max(shape.floor, -room.down + FLOOR_SEAL + 1), roof = Math.min(shape.roof, room.up - ROOF_SEAL - 1);
      if (roof <= floor + 1) return;
      p.lensMid = col.mid[i];
      p.mid[k] = col.mid[i]; p.floor[k] = floor; p.roof[k] = roof; p.zone[k] = shape.zone; p.rope[k] = shape.rope ? 1 : 0;
      p.pillar[k] = shape.zone === ZONE.gardens && pillarAt(D.seed, x, z) ? 1 : 0;
    });
    p.pieces = p.lensMid ? piecesNear(layout, p.lensMid, rect) : [];
    p.creatures = p.lensMid ? creatureCells(layout, p.lensMid).filter(c => c.x >= rect.x0 && c.x <= rect.x1 && c.z >= rect.z0 && c.z <= rect.z1) : [];
    return p;
  },
  /** Pure function. A new cave value: air from the floor to the roof, rock under and over them and in a pillar. Where the plan is empty, the province's value. */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    const f = plan.floor[k], r = plan.roof[k];
    if (col.mid[i] !== plan.mid[k] || r <= f + 1) return v;
    const rel = y - col.mid[i];
    if (rel >= f && rel <= r) return plan.pillar[k] ? FORCE_ROCK : FORCE_AIR;
    if ((rel < f && rel >= f - FLOOR_SEAL) || (rel > r && rel <= r + ROOF_SEAL)) return Math.min(v, FORCE_ROCK);
    return v;
  },
  /** Pure function. Wall block of an exposed cell (drowned_props.js wallZone): bricks in the vault, black slate in the abyss, sand and clay and gravel on the beds. */
  wall: (c, code, wx, wz, seed, plan, k) => {
    const zone = plan ? wallZone(plan, wx, wz, k) : ZONE.none;
    if (zone === ZONE.vault) return c.floor ? (c.r < 0.5 ? ID.stone_brick : ID.mossy_brick) : c.r < 0.45 ? ID.mossy_brick : c.r < 0.8 ? ID.deep_brick : ID.chalk_brick;
    if (zone === ZONE.abyss) return c.floor || c.wet ? ID.slate : 0;
    if (c.floor || c.wet) return c.r < 0.4 ? ID.sand : c.r < 0.7 ? ID.clay : c.r < 0.9 ? ID.gravel : 0;
    return 0;
  },
  /**
   * Query (reads the lens table, memoized). The current of the water at a point of the biome, for physics (game.js hooks it to `world.streamAt`): [vx, vz] blocks per second, or null.
   *
   * @param {number} seed @param {{code: number, mid: number}} hit - biomeAt's answer @param {number} x @param {number} y @param {number} z
   */
  stream(seed, hit, x, y, z) {
    const L = layoutAround(seed, hit.code, x, z);
    return L && streamOf(L, hit.mid, Math.floor(x), Math.floor(y), Math.floor(z));
  },
  /** Command. The set pieces and the rope lines (drowned_props.js). */
  decorate(env, cell) { decorateDrowned(env, cell, planOf(env)); },
  /** Query. The Places spot stands on the dry shore of the Dive Camp: the columns round the camp, nearest first (places.js tries them before the rings). */
  probes: ({blob, seed}) => {
    const m = lensMiddle(LENSES.warp(seed), blob.x, blob.z), camp = layoutOf(seed, {cx: Math.floor(m.x), cz: Math.floor(m.z)}).sets.camp;
    return [[0, 0], ...SHORE_RING].map(([dx, dz]) => [camp.x + dx, camp.z + dz]);
  },
  /** Query. The spot looks out over the pool of the camp, to where the rope line goes under. */
  lookAt: ({blob, seed}) => { const m = lensMiddle(LENSES.warp(seed), blob.x, blob.z), room = layoutOf(seed, {cx: Math.floor(m.x), cz: Math.floor(m.z)}).rooms[0]; return {x: room.x, z: room.z}; },
  fog: [0.006, 0.020, 0.030], // dark teal water light
  ambient: 1.6, // the least light is low in the dark water: a little more lets the walls read at a distance
  bed: "cenote_hum",
  spawns: [["glass_shrimp", 3, {water: true}]],
  blurb: "A cave-diving system: a dive camp on a dry shore, a gallery with an air dome and an old diving bell, a great cavern with a sunken ship, an eel garden of pillars with moray holes, a deep pit where an angler hangs its lure, and a drowned vault of treasure at the end of a narrow rope-lined squeeze. Air pockets along the way let you breathe. Take the Diving Helm.",
  inspect: [
    "A rope line, laid on the floor by a diver who meant to come back. Follow it and you will find your way out too.",
    "Still, cold water. Somewhere ahead a lantern burns under it.",
    "Silt, soft on the floor. It rises in a cloud when you swim close.",
  ],
};
