/**
 * Rime Hollows, the ice cave (owner msg 301: "make each one special"). It used to be a recoloured cave: ice on the floor, packed snow on the walls, icicles. Now it is a
 * glacier hall with its own shape and three things worth a trip (the layout, in lens coordinates, is rime_layout.js):
 *
 *  - a glowing blue lake with a thin ice crust (and holes in it) at the middle of a big dome;
 *  - a frozen waterfall that pours off a high shelf into the lake's far shore, with a stair of ice up the west side to the shelf;
 *  - a monolith of glacier ice on the east with a woolly mammoth frozen standing inside it: carve it out with a pick and its fur is the stuff of the Fur Parka.
 *
 * The cold is real (cold.js): in here health drains unless you wear warm clothes (the parka, a hide vest) or stand by a fire, and water is worse. Floors are ice, so
 * they are slippery. Rime lurkers lie among the spikes and the frost wisps drift over the lake (bestiary/underground/rime.js).
 *
 * Shape class H plus set pieces: the plan gives each column a floor and a roof from the layout; the shaper cuts air between them, then carves the pillars, the fall and the monolith
 * back out as rock; `decorateColumn` stamps the fall and the monolith (and the mammoth in it) from the same pure functions, so every slab draws the same cells.
 */
import {ID, blocks} from "../../blocks.js";
import {CS, colIndex} from "../../constants.js";
import {smoothstep, hash3, rand01, rng} from "../../noise.js";
import {growCluster} from "../../formations/gen.js";
import {eachSpan} from "./field.js";
import {AREA, AIR, WATER, ROCK, SIDE, PAD, FORCE_AIR, FORCE_ROCK, GROUPS, bigPlace, biomeNoise, columnPos, rimEase, spanRoom} from "./kit.js";
import {hallDistance, lakeDistance, floorAt, roofAt, inFall, nearFall, monoFootprint, monolithCell, pillarAt, pillarAllowed} from "./rime_layout.js";

/** Bits of a column's `flags` in the plan: the fall may be here, the monolith is here, a pillar stands here. */
const NEAR_FALL = 1, IN_MONO = 2, PILLAR = 4;
/** Blocks over which the hall eases to nothing at the lens rim, the share of the hall radius where it starts to close at its edge, and how far the noise bends that edge (hall radii). */
const RIM_EDGE = 24, HALL_SOFT = 0.9, HALL_WOBBLE = 0.1;
/** Scales (blocks) of the slow noises that roll the bank, lift the roof and bend the hall's edge. */
const FLOOR_SCALE = 34, ROOF_SCALE = 48, EDGE_SCALE = 14;
/** Rock kept under the floor and over the roof, so the province's own caves do not open into the hall. */
const FLOOR_SEAL = 3, ROOF_SEAL = 3;
/** The crust of ice on the lake: it covers the water from this far out of the middle (lake radii) to the shore, and this share of those surface cells (the rest are holes). */
const CRUST_FROM = 0.3, CRUST_SHARE = 0.92;
/** Hash salts of the pillars (the nooks use 9411 to 9417, decorate.js 6101 to 6107). */
const SALT_PILLAR = 9431, SALT_ICICLE = 9414, SALT_PATCH = 9432;
/** Decoration rolls: icicles on the roof, ice spikes on the floor, frost bloom on packed snow (a band of the roll). */
const ICICLE_BELOW = 0.07, SPIKE_ABOVE = 0.965, BLOOM_BAND = [0.5, 0.515], LONGEST_ICICLE = 6, LONGEST_SPIKE = 4;
/** The wall is laid in patches of PATCH blocks (one roll for a whole patch, so the ice reads as sheets, not as speckle); this share of its cells (roll `r` above it) is the layer's own rock showing through. */
const PATCH = 4, ROCK_FLECK = 0.985;
/** Cumulative thresholds of the patch roll for each surface. The lake bed (glacier ice, else the layer's own); floors (lake ice, packed snow, snow, glacier ice); roofs (glacier ice, lake ice, packed snow); walls (glacier ice, lake ice, packed snow, rock). */
const BED_GLACIER = 0.35;
const FLOOR_LAKE = 0.4, FLOOR_PACKED = 0.7, FLOOR_SNOW = 0.88;
const ROOF_GLACIER = 0.5, ROOF_LAKE = 0.85;
const SIDE_GLACIER = 0.45, SIDE_LAKE = 0.75, SIDE_PACKED = 0.95;
/** Ores of the walls: frostgem first (a glint of it in the ice), then iron. */
const WALL_ORES = [[ID.frostgem_ore, 0.7], [ID.iron_ore, 0.3]];
/** A cell's height over the lens middle at which the plan has no lake: the pool top for a column outside the hall is this deep, so only the hall holds water. */
const NO_POOL = -400;

/**
 * Pure function. The block of an exposed solid cell of Rime Hollows (paint.js), from the cell's roll `r` and the roll `q` of its patch.
 *
 * @param {{r: number, floor: boolean, ceiling: boolean, wet: boolean}} c @param {number} q - patchRoll, in [0, 1)
 * @returns {number} block id, or 0 for the layer's own rock
 * @example rimeWall({r: 0.1, floor: true, ceiling: false, wet: false}, 0.1) === ID.lake_ice // true
 * @example rimeWall({r: 0.1, floor: false, ceiling: false, wet: true}, 0.1) === ID.glacier_ice // true (the lake bed glows)
 * @example rimeWall({r: 0.99, floor: false, ceiling: false, wet: false}, 0.1) // 0 (a fleck of the layer's rock)
 * @example rimeWall({r: 0.1, floor: false, ceiling: true, wet: false}, 0.6) === ID.lake_ice // true
 */
export function rimeWall(c, q) {
  if (c.wet) return q < BED_GLACIER ? ID.glacier_ice : 0;
  if (c.r > ROCK_FLECK) return 0;
  if (c.floor) return q < FLOOR_LAKE ? ID.lake_ice : q < FLOOR_PACKED ? ID.packedsnow : q < FLOOR_SNOW ? ID.snow : ID.glacier_ice;
  if (c.ceiling) return q < ROOF_GLACIER ? ID.glacier_ice : q < ROOF_LAKE ? ID.lake_ice : ID.packedsnow;
  return q < SIDE_GLACIER ? ID.glacier_ice : q < SIDE_LAKE ? ID.lake_ice : q < SIDE_PACKED ? ID.packedsnow : 0;
}

/**
 * Pure function of the seed and the cell. The roll shared by every cell of one PATCH-block patch of wall.
 *
 * @param {number} seed @param {number} x @param {number} y @param {number} z - world cell
 * @returns {number} in [0, 1)
 * @example patchRoll(1, 0, 0, 0) === patchRoll(1, 3, 3, 3) // true (one patch)
 * @example patchRoll(1, 0, 0, 0) === patchRoll(1, 4, 0, 0) // false (the next patch)
 */
export const patchRoll = (seed, x, y, z) => rand01(hash3(seed + SALT_PATCH, Math.floor(x / PATCH), Math.floor(y / PATCH), Math.floor(z / PATCH)));

/** Pure function. The block a monolith cell code becomes (rime_layout.js monolithCell): glacier ice, fur, ivory. @example MONOLITH_BLOCKS[2] === ID.frozen_fur // true */
export const MONOLITH_BLOCKS = [0, ID.glacier_ice, ID.frozen_fur, ID.bone_block];

/** Landmark search of `hallWhole`: the square round the lens middle that is searched (the hall's reach plus the warp of the biome field, which moves a lens's cells by tens of blocks), its step, and the heights over the lens middle looked at. */
const SEARCH_REACH = 100, SEARCH_STEP = 3, SEARCH_HEIGHTS = [-4, 8, 14];

/**
 * Query (generates blocks). Whether a lens of Rime Hollows still has its whole hall: a larger region can claim the ground over any of it (the nooks lose to every older
 * group, kit.js), and then the lake, the fall or the monolith's fur is gone. The square round the lens middle is searched for a block of each (the warp of the biome field
 * moves cells by tens of blocks, so a fixed offset would miss).
 *
 * @param {{getBlock: Function}} w - a block reader @param {{x: number, y: number, z: number}} blob - the lens (field.js blob)
 * @returns {boolean}
 */
export function hallWhole(w, blob) {
  const need = {water: false, fall: false, fur: false}, mid = Math.round(blob.y);
  for (let dz = -SEARCH_REACH; dz <= SEARCH_REACH; dz += SEARCH_STEP) for (let dx = -SEARCH_REACH; dx <= SEARCH_REACH; dx += SEARCH_STEP) for (const h of SEARCH_HEIGHTS) {
    const id = w.getBlock(Math.round(blob.x) + dx, mid + h, Math.round(blob.z) + dz);
    if (id === ID.frozen_fall) need.fall = true; else if (id === ID.frozen_fur) need.fur = true; else if (h < 0 && blocks[id]?.liquid === "water") need.water = true;
    if (need.water && need.fall && need.fur) return true;
  }
  return false;
}

/**
 * Query. The plan of Rime Hollows in a decoration env, or null when no lens of it reaches this column (cached on the env).
 *
 * @param {object} env - decorate.js env
 * @returns {object|null}
 */
const planOf = env => (env.rimePlan === undefined ? (env.rimePlan = env.ctx.plans.find(p => p?.owner === "rime_hollows") ?? null) : env.rimePlan);

/**
 * Factory. Builds the Rime Hollows record. nooks.js gives it its lair grower (`maybeLair`: a hoard chest in a ring of bones, with its keeper): this file stays a leaf, so
 * nooks.js can list the record without a cycle.
 *
 * @param {Function} maybeLair - nooks.js maybeLair(env, cell)
 * @returns {object} a biome record (biomes/index.js)
 */
export function makeRimeHollows(maybeLair) {
  return {
    id: "rime_hollows", name: "Rime Hollows Ice Cave", layer: "flooded", danger: 2, dry: true, // dry: the layer's water table is gone; the lake is the biome's own pool
    place: bigPlace(GROUPS.mo_nook.id, [85, 150], 52, [-64, -146], [-12, -158]),
    cave: 0.32, tunnel: 0.08,
    spot: (w, x, y, z, {blob}) => hallWhole(w, blob), // the Places spot is in a lens with its set pieces
    cold: {rate: 0.2}, // health points lost a second, in the open and in no warm clothes (deep/biomes/cold.js)
    ores: WALL_ORES,
    pool: {liquid: "water", top: (plan, k) => plan.roof[k] > plan.floor[k] ? 0 : NO_POOL},
    /**
     * Query (reads the seeded noise). The per-column plan: floor and roof of the hall (blocks over the lens middle), the column's lens coordinates, and what stands on it (flags).
     *
     * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
     * @returns {{owner: string, mid: Int16Array, floor: Int8Array, roof: Int8Array, u: Float32Array, v: Float32Array, flags: Uint8Array}}
     */
    plan(ctx, D, code) {
      const n = biomeNoise(D.seed, "rime"), col = ctx.bio;
      const p = {owner: "rime_hollows", mid: new Int16Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA), u: new Float32Array(AREA), v: new Float32Array(AREA), flags: new Uint8Array(AREA)};
      const pillarRoll = (ix, iz, slot) => rand01(hash3(D.seed + SALT_PILLAR + slot, ix, 0, iz));
      eachSpan(col, code, (k, i) => {
        if (p.mid[k]) return; // two lenses over one column: the first one is the span that spanAt finds
        const [x, z] = columnPos(ctx, k), u = col.ox[i], v = col.oz[i], room = spanRoom(col, i);
        p.mid[k] = col.mid[i]; p.u[k] = u; p.v[k] = v;
        const edge = hallDistance(u, v) + HALL_WOBBLE * n.n2(x / EDGE_SCALE, z / EDGE_SCALE);
        if (edge >= 1) return; // outside the hall: the lens's own caves
        const floor = Math.round(floorAt(u, v, n.n2(x / FLOOR_SCALE, z / FLOOR_SCALE))), ease = rimEase(col.rim[i], RIM_EDGE) * (1 - smoothstep(HALL_SOFT, 1, edge));
        const top = roofAt(u, v, floor, n.n2(x / ROOF_SCALE + 50, z / ROOF_SCALE));
        p.floor[k] = floor;
        p.roof[k] = Math.min(floor + Math.round((top - floor) * ease), room.up - ROOF_SEAL - 1);
        p.flags[k] = (nearFall(u, v) ? NEAR_FALL : 0) | (monoFootprint(u, v) <= 1 ? IN_MONO : 0) | (pillarAllowed(u, v) && pillarAt(u, v, pillarRoll) ? PILLAR : 0);
      });
      return p;
    },
    /** Pure function. A new cave value: air from the floor to the roof, minus the pillars, the fall and the monolith; rock under and over. Where the plan is empty, the province's value. */
    shaper(v, x, y, z, w, col, i, D, plan, k) {
      if (col.mid[i] !== plan.mid[k] || plan.roof[k] <= plan.floor[k]) return v;
      const rel = y - col.mid[i], floor = plan.floor[k], roof = plan.roof[k], flags = plan.flags[k];
      if (rel >= floor && rel <= roof) {
        const solid = flags & PILLAR || (flags & IN_MONO && monolithCell(plan.u[k], plan.v[k], rel)) || (flags & NEAR_FALL && inFall(plan.u[k], plan.v[k], rel));
        return solid ? FORCE_ROCK : FORCE_AIR;
      }
      if ((rel < floor && rel >= floor - FLOOR_SEAL) || (rel > roof && rel <= roof + ROOF_SEAL)) return Math.min(v, FORCE_ROCK);
      return v;
    },
    wall: (c, code, wx, wz, seed) => rimeWall(c, patchRoll(seed, wx, c.y, wz)),
    /**
     * Command. Stamps the frozen waterfall and the monolith (with the mammoth in it) into the solid cells the shaper left for them: a pure function of the cell's lens coordinates,
     * so every slab that sees a cell writes the same block.
     */
    decorateColumn(env) {
      const plan = planOf(env);
      if (!plan) return;
      const {w, wy0, wy1} = env;
      for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
        const k = (z + PAD) * SIDE + x + PAD, flags = plan.flags[k];
        if (!(flags & (NEAR_FALL | IN_MONO)) || plan.roof[k] <= plan.floor[k]) continue;
        const mid = plan.mid[k], u = plan.u[k], v = plan.v[k];
        for (let y = Math.max(wy0 + 1, mid + plan.floor[k] - 1); y < Math.min(wy1 - 1, mid + plan.roof[k]); y++) {
          if (env.code(x, y, z) < ROCK || env.biome(x, y, z)?.id !== "rime_hollows") continue;
          const rel = y - mid, mono = flags & IN_MONO ? monolithCell(u, v, rel) : 0;
          if (mono) w[colIndex(x, y - wy0, z)] = MONOLITH_BLOCKS[mono];
          else if (flags & NEAR_FALL && inFall(u, v, rel)) w[colIndex(x, y - wy0, z)] = ID.frozen_fall;
        }
      }
    },
    /** Command. Icicles from the roof, ice spikes and frost bloom on the floor, hoard lairs, and the thin crust on the lake (decorate.js: cell {x, y, z, wx, wz, c, floor, ceil, r}). */
    decorate(env, cell) {
      const {x, y, z, wx, wz, c, floor, ceil, r} = cell, ly = y - env.wy0;
      if (c === WATER) {
        const plan = planOf(env), k = (z + PAD) * SIDE + x + PAD;
        if (!plan || env.code(x, y + 1, z) !== AIR) return;
        const d = lakeDistance(plan.u[k], plan.v[k]);
        if (d > CRUST_FROM && d < 1 && r < CRUST_SHARE) env.w[colIndex(x, ly, z)] = ID.lake_ice;
        return;
      }
      if (c !== AIR) return;
      const rnd = () => rng(hash3(env.seed + SALT_ICICLE, wx, y, wz));
      if (ceil && r < ICICLE_BELOW) growCluster(env.fctx, x, ly, z, {material: "ice", down: true, length: 1 + Math.floor(r / ICICLE_BELOW * LONGEST_ICICLE), rnd: rnd()});
      else if (floor && r > SPIKE_ABOVE) growCluster(env.fctx, x, ly, z, {material: "ice", down: false, length: 1 + Math.floor((1 - r) / (1 - SPIKE_ABOVE) * LONGEST_SPIKE), rnd: rnd()});
      else if (floor && r >= BLOOM_BAND[0] && r < BLOOM_BAND[1] && env.w[colIndex(x, ly - 1, z)] === ID.packedsnow && env.w[colIndex(x, ly, z)] === 0) env.w[colIndex(x, ly, z)] = ID.flower_frostbloom;
      else if (floor) maybeLair(env, {x, y, z, wx, wz});
    },
    boss: "frost_hulk",
    fog: [0.03, 0.055, 0.085], // glacier blue
    bed: "glacier_hum",
    spawns: [["rime_lurker", 4], ["frost_wisp", 3], ["dripfang", 1], ["gloombat", 1], ["mammoth", 0.5]],
    blurb: "An ice cave: a glowing blue glacier lake under a high dome, a frozen waterfall pouring off a shelf, and a woolly mammoth frozen standing in a block of ice. The floors are slippery and the cold takes your health unless you wear warm clothes or stand by a fire. Ice creatures lie among the spikes.",
    inspect: [
      "Ice, blue at the edges. Your lamp goes a long way into it.",
      "Icicles as thick as your arm, and all of them pointing at you.",
      "A waterfall, stopped in the middle of falling. The ice is white and streaked like running water.",
      "The lake glows from the bed. A crust of ice lies on it, with dark holes where it never closed.",
      "Brown fur, frozen in clear ice. The tusks are cream. Whatever it was, it was walking when the ice came.",
    ],
  };
}
