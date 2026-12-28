/**
 * Salt Bed (owner msg 301: "make each one special"): an underground sea dried up and left salt, and miners who cut a cathedral out of it. A salt mine, in the Crystal Depths.
 *
 *  - The nave (salt_geom.js): a long hall under a barrel vault with two rows of piers, twelve niches with statues, pews, and chandeliers of salt crystal on chains. It is the first thing you see.
 *  - The chapel: a round apse under a ribbed dome, with a dais, an altar, a hoard, and a giant saint of salt. Beside the altar stands one more statue that is not a statue: the Salt Golem
 *    (bestiary/underground/salt_golem.js), asleep until you come near. Water melts it.
 *  - The brine hall: a lake in a bowl under a dome, a causeway of salt brick across it to an island of crystals, and a chandelier over the water.
 *  - The crystal grotto: a natural cave of salt columns and clear hopper crystals; a few patches of the floor are thin crust over a pit (it holds one step: crust.js).
 *  - The galleries: the miners' tunnels, a grid of timbered drifts with rails and carts and hanging lanterns that run out to the edge of the lens. The rest is solid salt.
 * Its creatures are the lick hog (a herd that licks the salt walls) and the salt scorpion (hunts the hogs, and you).
 *
 * Shape class H (per-column plan, then a lookup per cell), like the Flooded Cathedral: the plan holds the column's place in the cathedral's frame (u along the nave, v across it, turned a quarter
 * by the lens's hash) and everything a cell shows is a pure function of that frame position (decorate.js slab independence): the shaper, the painter and the decorator all ask salt_geom.js.
 */
import {ID} from "../../blocks.js";
import {hash3, rand01} from "../../noise.js";
import {eachSpan, blobsNear} from "./field.js";
import {AIR as MASK_AIR, AREA, SIDE, PAD, FORCE_AIR, FORCE_ROCK, GROUPS, LENSES, bigPlace, biomeNoise, columnPos, spanRoom} from "./kit.js";
import {put} from "./nook_props.js";
import {lensMiddle} from "./silk_geom.js";
import {latticeNear, nearestPoint} from "./root_geom.js";
import {K, FLOOR_REL, CHAPEL, LAKE, GROTTO, GALLERY, NEAR, HOPPERS, COLUMNS, HOPPER_REACH, grottoR, grottoFloor, crystalZone, galleryLat, frameKind, hopperHit, roomAt} from "./salt_geom.js";
import {furnishing, galleryProp, isGolemCell} from "./salt_props.js";

const ID_NAME = "salt_bed";
/** Rock kept between the rooms and the edge of the lens's span so no cave of the province opens into them (blocks). */
const SEAL = 2;
/** A pit lies under the grotto's floor where its noise rises over PIT_OVER (about one floor cell in ten), PIT_DEPTH blocks deep [least, most]; its noise scale (blocks). */
const PIT_OVER = 0.45, PIT_DEPTH = [3, 5], PIT_SCALE = 9;
/** Margin (blocks) the pits keep from the grotto's wall, so no pit lies in a wall. */
const PIT_MARGIN = 3;
/** Strata of the natural walls: how fast the white bands repeat in height, the share of a band's sine that is white salt, the chance of a patch of chalk. */
const STRATA = {pitch: 0.55, white: 0.72, chalk: 0.04};
/** Hash salts: the orientation of the cathedral, the hoppers' sibling corners, the pits' depths, the props' rolls. */
const SALT = {orient: 9831, corner: 9832, pit: 9833, roll: 9834};
/** The Places spot stands at the west end of the nave (u), on the axis. */
const SPOT_U = -31;

/** Pure function. The block id of a key; throws for a key that is not a block, so a typo in the props does not place air. @example blockId("salt") === ID.salt // true */
const blockId = key => { if (ID[key] === undefined) throw new Error(`salt_bed.js: unknown block ${key}`); return ID[key]; };

/** The decoration plan of this biome, found by decorate hooks through `env.ctx.plans`. */
export const planOf = env => env.saltPlan ??= env.ctx.plans.find(p => p?.owner === ID_NAME);
/** Pure function. The index of the column of the context that holds window cell (x, z). @example columnK(0, 0) // SIDE + 1 */
const columnK = (x, z) => (z + PAD) * SIDE + x + PAD;

/**
 * Pure function. The frame position (u along the nave, v across) of an offset from the lens middle, for a quarter-turn `orient`.
 *
 * @param {number} orient - 0..3 @param {number} dx @param {number} dz
 * @returns {number[]} [u, v]
 * @example toFrame(0, 3, 4) // [3, 4]
 * @example toFrame(1, 3, 4) // [4, -3]
 * @example toFrame(2, 3, 4) // [-3, -4]
 * @example toFrame(3, 3, 4) // [-4, 3]
 */
export const toFrame = (orient, dx, dz) => [[dx, dz], [dz, -dx], [-dx, -dz], [-dz, dx]][orient];
/**
 * Pure function. The offset from the lens middle of a frame position (the inverse of toFrame).
 *
 * @param {number} orient @param {number} u @param {number} v
 * @returns {number[]} [dx, dz]
 * @example toWorldOffset(1, 4, -3) // [3, 4]
 */
export const toWorldOffset = (orient, u, v) => [[u, v], [-v, u], [-u, -v], [v, -u]][orient];

/**
 * Pure function. The pit under a thin crust of the grotto at a frame position: its depth in blocks (0 for none), from a noise reading in [-1, 1] and the position's hash.
 *
 * @param {number} noise @param {number} seed @param {number} u @param {number} v
 * @returns {number} 0 or a depth in PIT_DEPTH
 * @example pitDepth(0, 1, 0, 0) // 0
 * @example pitDepth(1, 1, 0, 0) >= 3 // true
 */
export const pitDepth = (noise, seed, u, v) => noise > PIT_OVER ? PIT_DEPTH[0] + Math.floor(rand01(hash3(seed + SALT.pit, u, 0, v)) * (PIT_DEPTH[1] - PIT_DEPTH[0] + 1)) : 0;

/**
 * Query (reads generated blocks). Whether a Places standing spot is on solid salt, not over a pit (no thin crust under the feet or beside them).
 *
 * @param {{getBlock: (x: number, y: number, z: number) => number}} w @param {number} x @param {number} y @param {number} z
 * @returns {boolean}
 * @example crustFree({getBlock: () => ID.salt}, 0, 0, 0) // true
 */
export const crustFree = (w, x, y, z) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => w.getBlock(x + dx, y - 1, z + dz) !== ID.salt_crust);

/** Query (reads the lens table). The middle cell and the quarter turn of the cathedral in a lens: `{x, z, orient}` (x, z the floored middle). */
function frameOf(seed, blob) {
  const m = lensMiddle(LENSES.warp(seed), blob.x, blob.z), x = Math.floor(m.x), z = Math.floor(m.z);
  return {x, z, orient: hash3(seed + SALT.orient, x, 0, z) & 3};
}

export const SALT_BED = {
  id: ID_NAME, name: "Salt Mine Cathedral", layer: "crystal", danger: 3,
  place: {...bigPlace(GROUPS.mo_small.id, [150, 230], 44, [-190, -380], [-100, -520]), first: true}, // first: the whole shape wins over any region that overlaps it (a built set piece is never cut)
  dry: true, // the brine of the hall is its own water (pool)
  noOres: true, // the walls of a built mine show salt, not ore
  inner: "grey_salt",
  pool: {liquid: "water", top: (plan, k) => plan.water[k]},
  ambient: 1.6, // the nave is dark between the chandeliers: a little more of the least light lets its shapes read
  /**
   * Query (reads the seeded noise and the lens table). The per-column plan: the column's place in the cathedral's frame, the room the lens leaves above and under it, the galleries near it,
   * the hopper crystal and the salt column it is in, the pit under it, and the brine's top.
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   */
  plan(ctx, D, code) {
    const col = ctx.bio, n = biomeNoise(D.seed, ID_NAME), rect = {x0: ctx.x0 - PAD, z0: ctx.z0 - PAD, x1: ctx.x0 + SIDE - PAD - 1, z1: ctx.z0 + SIDE - PAD - 1};
    const blobs = blobsNear(D.seed, LENSES.groups, rect.x0, rect.z0, rect.x1, rect.z1).filter(b => b.code === code);
    if (!blobs.length) throw new Error("salt_bed: a column holds the biome but the lens table has no lens of it near");
    const here = [ctx.x0 + SIDE / 2, ctx.z0 + SIDE / 2], blob = blobs.reduce((a, b) => Math.hypot(a.x - here[0], a.z - here[1]) <= Math.hypot(b.x - here[0], b.z - here[1]) ? a : b);
    const frame = frameOf(D.seed, blob), {orient} = frame, inFrame = p => toFrame(orient, p.x - frame.x - 0.5, p.z - frame.z - 0.5);
    const inFrameSpace = list => list.map(q => { const [x, z] = inFrame(q); return {x, z, r: q.r, h: q.h}; });
    const hoppers = inFrameSpace(latticeNear(D.seed, HOPPERS, rect, HOPPER_REACH + HOPPERS.radius[1])).filter(q => crystalZone(q.x, q.z));
    const columns = inFrameSpace(latticeNear(D.seed, COLUMNS, rect, COLUMNS.radius[1])).filter(q => inGrotto(q.x, q.z));
    const p = {owner: ID_NAME, frame, mid: new Int16Array(AREA), up: new Int16Array(AREA), down: new Int16Array(AREA), u: new Int16Array(AREA), v: new Int16Array(AREA), near: new Uint8Array(AREA),
      lat1: new Int8Array(AREA).fill(GALLERY.none), lat2: new Int8Array(AREA).fill(GALLERY.none), column: new Float32Array(AREA).fill(-1), pit: new Uint8Array(AREA), water: new Int16Array(AREA).fill(-1000),
      hn: new Uint8Array(AREA), hdu: new Float32Array(AREA), hdv: new Float32Array(AREA), hbase: new Int8Array(AREA), hsx: new Int8Array(AREA), hsz: new Int8Array(AREA)};
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return;
      const [x, z] = columnPos(ctx, k), [u, v] = toFrame(orient, x - frame.x, z - frame.z), room = spanRoom(col, i);
      p.mid[k] = col.mid[i]; p.up[k] = room.up; p.down[k] = room.down; p.u[k] = u; p.v[k] = v;
      p.near[k] = u >= NEAR.u[0] && u <= NEAR.u[1] && v >= NEAR.v[0] && v <= NEAR.v[1] ? 1 : 0;
      [p.lat1[k], p.lat2[k]] = galleryLat(D.seed, u, v);
      if (!p.near[k]) return;
      const ring = Math.hypot(u - LAKE.u, v - LAKE.v);
      if (ring < LAKE.shore + 1) p.water[k] = FLOOR_REL + LAKE.top;
      const hop = nearestPoint(hoppers, u, v);
      if (hop.p && hop.depth > -HOPPER_REACH) {
        const rounded = [Math.round(hop.p.x), Math.round(hop.p.z)];
        p.hn[k] = Math.round(2 * hop.p.r); p.hdu[k] = u - hop.p.x; p.hdv[k] = v - hop.p.z; p.hbase[k] = inGrotto(...rounded) ? grottoFloor(...rounded) : 0;
        p.hsx[k] = hop.p.h & 1 ? 1 : -1; p.hsz[k] = hop.p.h & 2 ? 1 : -1;
      }
      const post = nearestPoint(columns, u, v);
      if (post.depth > 0) p.column[k] = post.depth;
      if (inGrotto(u, v, PIT_MARGIN) && !p.hn[k] && p.column[k] < 0) p.pit[k] = pitDepth(n.n2(u / PIT_SCALE + 11, v / PIT_SCALE), D.seed, u, v);
    });
    return p;
  },
  /** Pure function. A new cave value: every cell of the lens is forced to air or rock by the frame, so no cave of the province shows; rock seals the span's ends. */
  shaper(val, x, y, z, w, col, i, D, plan, k) {
    if (col.mid[i] !== plan.mid[k]) return val;
    const rel = y - col.mid[i];
    if (rel > plan.up[k] - SEAL || rel < -plan.down[k] + SEAL) return FORCE_ROCK;
    return frameKind(plan.u[k], plan.v[k], rel - FLOOR_REL, plan.lat1[k], plan.lat2[k], plan.column[k], plan.pit[k]) === K.AIR ? FORCE_AIR : FORCE_ROCK;
  },
  /**
   * Pure function. Wall block of an exposed cell (paint.js): the carved things by their kind, brick walls and a chequer of salt brick and chalk brick on the built floors, grey strata
   * with white bands in the natural rock, a white floor of salt.
   */
  wall(c, code, wx, wz, seed, plan, k) {
    if (!plan?.mid[k]) return 0;
    const u = plan.u[k], v = plan.v[k], kind = frameKind(u, v, c.y - plan.mid[k] - FLOOR_REL, plan.lat1[k], plan.lat2[k], plan.column[k], plan.pit[k]);
    switch (kind) {
      case K.CARVED: return ID.carved_salt;
      case K.POST: return ID.oak_log;
      case K.BEAM: return ID.oak_planks;
      case K.SALT: return ID.salt;
      case K.CRUST: return ID.salt_crust;
      case K.LAMP: return ID.salt_crystal_lamp;
      case K.BRICK: return c.floor ? ((u + v) & 1 ? ID.salt_brick : ID.chalk_brick) : ID.salt_brick;
      default:
        if (c.floor) return c.r < 0.8 ? ID.salt : ID.grey_salt;
        if (c.r < STRATA.chalk) return ID.chalk;
        return Math.sin(c.y * STRATA.pitch + c.band) > STRATA.white ? ID.salt : ID.grey_salt;
    }
  },
  /**
   * Command. Furnishes the air of a window: the cathedral's props (chandeliers, statues, altar, hoard, lamps), hopper crystals, the golem's spawn point, and the galleries' rails, carts and lanterns.
   * Every write is a function of the cell's frame position, so each slab draws its own part.
   */
  decorate(env, cell) {
    const {x, y, z, wx, wz, c} = cell, plan = planOf(env), k = columnK(x, z);
    if (!plan?.mid[k] || c !== MASK_AIR) return;
    const u = plan.u[k], v = plan.v[k], h = y - plan.mid[k] - FLOOR_REL, {seed} = env;
    if ((plan.lat1[k] !== GALLERY.none || plan.lat2[k] !== GALLERY.none) && roomAt(u, v, h).d > 0) {
      const key = galleryProp(plan.frame.orient, plan.lat1[k], plan.lat2[k], u, v, h, rand01(hash3(seed + SALT.roll, wx, y, wz)));
      if (key) put(env, x, y, z, blockId(key));
      return;
    }
    if (!plan.near[k]) return;
    const key = furnishing(seed, u, v, h);
    if (key) { put(env, x, y, z, blockId(key)); return; }
    if (plan.hn[k] && hopperHit(plan.hdu[k], plan.hdv[k], h - plan.hbase[k], plan.hn[k], plan.hsx[k], plan.hsz[k])) { put(env, x, y, z, ID.halite_crystal); return; }
    if (isGolemCell(u, v, h)) env.spawns.push({kind: "salt_golem", x: wx + 0.5, y, z: wz + 0.5});
  },
  spot: crustFree,
  /** Query. The Places search tries first the west end of the nave, on its axis. */
  probes: ({blob, seed}) => { const f = frameOf(seed, blob), [dx, dz] = toWorldOffset(f.orient, SPOT_U, 0); return [[f.x + dx, f.z + dz]]; },
  /** Query. The Places spot looks along the nave at the chapel. */
  lookAt: ({blob, seed}) => { const f = frameOf(seed, blob), [dx, dz] = toWorldOffset(f.orient, CHAPEL.u, 0); return {x: f.x + dx + 0.5, z: f.z + dz + 0.5}; },
  boss: "salt_golem", // the keeper of the hoard chest on the dais (deep/biomes/lairs.js); it is also a spawn point beside the altar, so it is there on the first visit (the kind's cap is 1)
  fog: [0.030, 0.026, 0.026], // dry, pale dust
  flicker: {amp: 0.03, hz: 3.1}, // the flames of the chandeliers
  spawns: [["lick_hog", 4], ["salt_scorpion", 2], ["glass_shrimp", 2, {water: true}]],
  bed: "salt_dry",
  blurb: "A salt mine with a cathedral cut into it: a nave under a barrel vault with piers, statues in niches and chandeliers of salt crystal, a chapel with a giant saint and an altar, a brine lake with a causeway, a grotto of crystals, and miners' tunnels with rails and carts running out in every direction. A Salt Golem sleeps by the altar. Water melts it.",
  inspect: [
    "Salt, cut in panels so smooth that it shines in the lamplight. Somebody did this with a chisel, for years.",
    "A statue of a miner, his pick raised. The salt is worn smooth where people have touched his boots.",
    "A chandelier of salt crystals on a chain. The lamps in it are lit. Who lights them?",
    "Rails, and a cart with a wheel gone. The salt walls of the tunnel are grey and striped like the layers of a cake.",
    "The lake is brine: water so salty that nothing sinks in it, and the salt will not let a thing dissolve there for long.",
    "A dark patch in the crust. It is thin: a second step will break it, and there is a drop under it.",
  ],
};

/** Pure function. Whether a frame position is inside the grotto, `margin` blocks from its wall. @example inGrotto(-8, -46) // true @example inGrotto(0, 0) // false */
function inGrotto(u, v, margin = 0) {
  const du = u - GROTTO.u, dv = v - GROTTO.v;
  return Math.hypot(du, dv) < grottoR(Math.atan2(dv, du)) - margin;
}
