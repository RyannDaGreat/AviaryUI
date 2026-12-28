/**
 * Root Mat (agents/plans/underground_biomes.md, F2): surface tree roots reach down to the water table and weave a thick roof over a low, dry hall.
 * Peat floors with leaf litter and a few puddles, soil walls, columns of roots, and long roots hanging from a roof of woven root 6 to 14 blocks thick.
 * Its creatures are the litter beetle (a small herd that grazes the litter) and the root snare (a knot of roots on the floor that twitches, then snaps shut).
 * The counter to the snare is any lamp: the twitch and the soil puffs show before it closes.
 *
 * Shape class H: the plan gives each column a floor, a roof, columns and puddles; the shaper forces air between floor and roof and rock round them.
 * The woven roof is written by `decorateColumn` (the cells over each ceiling), so the rock under the roof is plain soil.
 */
import {ID} from "../../blocks.js";
import {CS, colIndex} from "../../constants.js";
import {lerp, hash3, rand01} from "../../noise.js";
import {eachSpan} from "./field.js";
import {AREA, SIDE, PAD, AIR, ROCK, FORCE_AIR, FORCE_ROCK, GROUPS, bigPlace, biomeNoise, columnPos, rimEase, spanRoom} from "./kit.js";

/** Floor height relative to the lens middle: [lowest, highest] (blocks); the hall's height (roof over floor): [least, most]; the woven roof's thickness: [least, most]. */
const FLOOR_REL = [-3, 3], HALL_HEIGHT = [6, 10], ROOF_THICK = [6, 14];
/** Blocks over which the hall eases to nothing at the lens rim, and the scales (blocks) of the floor, hall height, root column and puddle noises. */
const RIM_EDGE = 20, FLOOR_SCALE = 70, HALL_SCALE = 45, COLUMN_SCALE = 11, PUDDLE_SCALE = 14;
/** A column of roots stands where its noise falls under this (about one column in five); a puddle lies where its noise rises over this (about one floor cell in six). */
const COLUMN_UNDER = -0.42, PUDDLE_OVER = 0.45;
/** Rock kept under the floor so the province's caves do not open into it. */
const FLOOR_SEAL = 3;
/** The plan's value for "no puddle here": a surface far under any floor. */
const NO_PUDDLE = -100;
/** Shares (cumulative thresholds on one roll) of the wall blocks. Ceiling: root mat else dirt. Floor: peat, then mud, else dirt (under a puddle: mud). Side: root mat, else dirt. */
const CEIL_ROOT = 0.75, FLOOR_PEAT = 0.55, FLOOR_MUD = 0.7, SIDE_ROOT = 0.35;
/** Chances (cumulative on one roll) per floor cell of leaf litter, then a brown mushroom, then a puffball. */
const LITTER = 0.3, MUSHROOM = 0.315, PUFFBALL = 0.325;
/** Per ceiling cell: the chance that a hanging root starts here, its length [least, most], and the chance that a mat root hangs 1 to 3 blocks first. */
const HANG_CHANCE = 0.16, HANG_LENGTH = [3, 14], STUB_CHANCE = 0.3, STUB_LENGTH = 3;
/** Share of the roof cells that are root mat (the rest is soil), so the weave has gaps of dirt. */
const WEAVE = 0.82;
/** Hash salt of the roots' rolls. */
const SALT_ROOTS = 7311;

export const ROOT_MAT = {
  id: "root_mat", name: "Root Mat", layer: "flooded", danger: 2,
  place: bigPlace(GROUPS.mo_mid.id, [140, 440], 70, [-25, -70], [-4, -150], 1.6),
  dry: true,
  inner: "dirt",
  pool: {liquid: "water", top: (plan, k) => plan.puddle[k]},
  /**
   * Query (reads the seeded noise). The per-column plan: floor, roof and roof thickness (blocks relative to the lens middle), whether a root column
   * stands here, and the puddle surface (NO_PUDDLE when dry).
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   * @returns {{owner: string, mid: Int16Array, floor: Int8Array, roof: Int8Array, thick: Uint8Array, column: Uint8Array, puddle: Int8Array}}
   */
  plan(ctx, D, code) {
    const n = biomeNoise(D.seed, "root_mat"), col = ctx.bio;
    const p = {owner: ROOT_MAT.id, mid: new Int16Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA), thick: new Uint8Array(AREA), column: new Uint8Array(AREA), puddle: new Int8Array(AREA).fill(NO_PUDDLE)};
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return;
      const [x, z] = columnPos(ctx, k), room = spanRoom(col, i), ease = rimEase(col.rim[i], RIM_EDGE), unit = a => 0.5 + 0.5 * a;
      const floor = Math.round(lerp(FLOOR_REL[0], FLOOR_REL[1], unit(n.n2(x / FLOOR_SCALE, z / FLOOR_SCALE)))), gap = lerp(HALL_HEIGHT[0], HALL_HEIGHT[1], unit(n.n2(x / HALL_SCALE + 90, z / HALL_SCALE)));
      p.mid[k] = col.mid[i];
      p.floor[k] = floor;
      p.roof[k] = Math.min(floor + Math.round(gap * ease), room.up - 1); // an eased hall: 0 high at the rim, so the lens closes
      p.thick[k] = Math.round(lerp(ROOF_THICK[0], ROOF_THICK[1], unit(n.n2(x / HALL_SCALE, z / HALL_SCALE + 50))));
      p.column[k] = n.n2(x / COLUMN_SCALE + 20, z / COLUMN_SCALE) < COLUMN_UNDER ? 1 : 0;
      if (n.n2(x / PUDDLE_SCALE, z / PUDDLE_SCALE + 70) > PUDDLE_OVER) p.puddle[k] = floor;
    });
    return p;
  },
  /** Pure function. A new cave value: air between floor and roof (not in a root column), rock under the floor and over the roof for the weave. */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    if (col.mid[i] !== plan.mid[k] || plan.roof[k] <= plan.floor[k]) return v;
    const rel = y - col.mid[i], floor = plan.floor[k], roof = plan.roof[k];
    if (rel >= floor && rel <= roof) return plan.column[k] ? Math.min(v, FORCE_ROCK) : FORCE_AIR;
    if ((rel < floor && rel >= floor - FLOOR_SEAL) || (rel > roof && rel <= roof + plan.thick[k])) return Math.min(v, FORCE_ROCK);
    return v;
  },
  /** Pure function. Wall block of an exposed cell (paint.js): root mat overhead, peat and mud underfoot, soil and roots on the sides. */
  wall: c => {
    if (c.ceiling) return c.r < CEIL_ROOT ? ID.root_mat : ID.dirt;
    if (c.floor) return c.wet ? ID.mud : c.r < FLOOR_PEAT ? ID.peat : c.r < FLOOR_MUD ? ID.mud : ID.dirt;
    return c.r < SIDE_ROOT ? ID.root_mat : ID.dirt;
  },
  /**
   * Command. Leaf litter, mushrooms and puffballs on the dry floor, and the hanging roots under the roof (decorate.js: cell {x, y, z, c, floor, ceil, r}).
   */
  decorate(env, {x, y, z, wx, wz, c, floor, ceil, r}) {
    if (c !== AIR) return;
    const {w, wy0} = env, i = colIndex(x, y - wy0, z);
    if (w[i] !== 0) return;
    if (floor) { w[i] = r < LITTER ? ID.litter_oak : r < MUSHROOM ? ID.mushroom_brown : r < PUFFBALL ? ID.puffball : 0; return; }
    if (!ceil) return;
    const h = hash3(env.seed + SALT_ROOTS, wx, y, wz), roll = rand01(h);
    const hang = roll < HANG_CHANCE, stub = !hang && roll < HANG_CHANCE + STUB_CHANCE;
    const length = hang ? HANG_LENGTH[0] + Math.floor(rand01(hash3(h, 1, 0, 0)) * (HANG_LENGTH[1] - HANG_LENGTH[0] + 1)) : stub ? 1 + Math.floor(rand01(hash3(h, 2, 0, 0)) * STUB_LENGTH) : 0;
    for (let d = 0; d < length && env.code(x, y - d, z) === AIR && w[colIndex(x, y - d - wy0, z)] === 0; d++) w[colIndex(x, y - d - wy0, z)] = hang ? ID.hangvine : ID.root_mat;
  },
  /** Command. Weaves the roof: every rock cell over a ceiling of the hall, up to the column's roof thickness, becomes root mat (most of it) or soil. */
  decorateColumn(env) {
    const {ctx, w, wy0, wy1, x0, z0} = env, plan = ctx.plans.find(p => p?.owner === ROOT_MAT.id);
    if (!plan) return;
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const k = (z + PAD) * SIDE + x + PAD, thick = plan.thick[k];
      if (!plan.mid[k]) continue;
      for (let y = wy0 + 1; y < wy1 - 1; y++) {
        if (env.code(x, y, z) !== AIR || env.code(x, y + 1, z) < ROCK || env.biome(x, y, z) !== ROOT_MAT) continue;
        for (let t = 1; t <= thick; t++) {
          const yy = y + t, i = colIndex(x, yy - wy0, z);
          if (yy >= wy1 - 1 || env.code(x, yy, z) < ROCK) break;
          w[i] = rand01(hash3(env.seed + SALT_ROOTS, x0 + x, yy, z0 + z)) < WEAVE ? ID.root_mat : ID.dirt;
        }
      }
    }
  },
  fog: [0.018, 0.016, 0.008], // peat brown
  spawns: [["litter_beetle", 4], ["root_snare", 2]],
  bed: "root_creak",
  blurb: "A low hall under a roof of woven tree roots, peat underfoot, long roots hanging down. Beetles graze the litter, and some of the knots of root on the floor are not just roots.",
  inspect: [
    "Roots as thick as your arm, woven into a roof. They came down from trees you cannot see to drink from the water below.",
    "Peat underfoot, black and soft. It holds the shape of every step for a while.",
    "Some of the root knots on the floor twitch when you stand close.",
  ],
};
