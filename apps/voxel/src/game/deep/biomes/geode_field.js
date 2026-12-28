/**
 * Geode Field (owner msg 301: "so many lame underground areas that don't really feel special"): a wide, open plain under a high roof, scattered with half-buried cracked geodes.
 * Before this it was the plain caves with agate in the walls and a few round hollows in the rock, which you could not tell from the Crystal Garden.
 *
 *  - The plain: rolling floor of dark stone with patches of slate and chalk, a roof 22 to 34 blocks over it that comes down to meet the floor at the rim (plain_kit.js).
 *  - The big geodes (field_geom.js): a sphere of agate with a crystal-lined hollow, sunk into the floor. Sealed domes, domes with a gash down one side that you can walk into, and halves lying open
 *    like a geode cut in two. The crystal inside is lit, so a split geode glows on the plain from far off.
 *  - The loose geodes: lumps of agate on the floor, more of them round a big geode. Tap one and listen, crack it with a pick, take what is inside (geode_crack.js). Three grades share one look:
 *    a dull one is rock, a bright one holds crystal, a rich one holds a find and hums softly when you are near.
 *  - Sealed domes hold the best lumps and need digging into. Brutes of living stone walk the plain.
 *
 * Shape class H (per-column plan, then compares per cell). Every decoration is a pure function of the cell and the plan (decorate.js slab independence): a boulder is drawn by box, so each slab draws its own part.
 */
import {ID} from "../../blocks.js";
import {CS, colIndex} from "../../constants.js";
import {HUES} from "../../biomes2/xtalmodels.js";
import {biomePoint} from "./field.js";
import {AIR, LENSES, GROUPS, bigPlace, PAD, SIDE} from "./kit.js";
import {plainPlan, plainShaper} from "./plain_kit.js";
import {ROOF, BOULDER, LUMP, floorRel, footFloor, roofGap, centreY, boulderRect, cellOf, boulderLumps, boulderFloor, lumpGrade} from "./field_geom.js";
import {lumpKey} from "./field_blocks.js";

const ID_NAME = "geode_field";
/** Share of exposed wall cells that are agate where the agate noise passes this level (the walls and roof round the plain). */
const AGATE_WALL = 0.2;
/** The floor's patches: the scale (blocks) of their noise, and the levels under and over which the floor is slate and chalk (the rest is the layer's dark stone). */
const PATCH_SCALE = 12, SLATE_UNDER = -0.3, CHALK_OVER = 0.45;
/** The lump block of each grade. */
const LUMP_OF = {dull: 0, bright: 1, rich: 2};

/** Query. The Geode Field plan of a window's column context, or undefined. */
export const fieldPlan = env => env.field ??= env.ctx.plans.find(p => p?.owner === ID_NAME);

/**
 * Query (reads the lens table and the warp noise). Whether a boulder stands inside the biome and clear of its rim, so the whole sphere has roof over it.
 *
 * @param {number} seed @param {number} code - the biome's code @param {object} b - boulderOf record @param {number} mid - the lens middle height
 */
function stands(seed, code, b, mid) {
  const hit = biomePoint(seed, LENSES.warp(seed), LENSES.groups, b.x + 0.5, mid, b.z + 0.5);
  return hit?.code === code && hit.rim >= ROOF.rimEdge + b.R;
}

/** Pure function. The block a boulder cell code stands for (field_geom.js `cellOf`): 0 for air. @example blockOfCell(-1) // 0 @example blockOfCell(1) === ID.geode_shell // true */
const blockOfCell = c => c < 0 ? 0 : c === 1 ? ID.geode_shell : ID[`giant_crystal_${HUES[c - 10]}`];

export const GEODE_FIELD = {
  id: ID_NAME, name: "Geode Field", layer: "crystal", danger: 1,
  place: bigPlace(GROUPS.mo_large.id, [250, 640], 150, [-200, -450], [-40, -650], 1.5),
  cave: 0.5, tunnel: 0.15, // few side caves: the rock under and over the plain stays whole
  dry: true, // no standing water of the layer on the plain
  /**
   * Query (reads the seeded noise and the lens table). The per-column plan: floor and roof of every column of the plain, and the boulders that touch the column (with the height of their middle).
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   */
  plan(ctx, D, code) {
    const p = plainPlan(ctx, D, code, ID_NAME, {noise: "geode_field", rimEdge: ROOF.rimEdge, floor: floorRel, gap: roofGap});
    const mid = p.mid.find(m => m !== 0), rect = {x0: ctx.x0, z0: ctx.z0, x1: ctx.x0 + CS - 1, z1: ctx.z0 + CS - 1};
    p.boulders = mid === undefined ? [] : boulderRect(D.seed, rect, BOULDER.radius[1] + LUMP.reach).filter(b => stands(D.seed, code, b, mid)).map(b => ({...b, cy: centreY(b, mid + footFloor(p.n, b))}));
    return p;
  },
  /** Pure function. A new cave value: air from the floor to the roof, rock sealing under and over them. Elsewhere the province's value. */
  shaper(v, x, y, z, w, col, i, D, plan, k) { return plainShaper(v, y, col.mid[i], plan, k); },
  /**
   * Pure function. Wall block of an exposed cell: the plain's floor in patches of slate, chalk and the layer's dark stone; agate in the walls and roof.
   *
   * @example GEODE_FIELD.wall({y: -91, floor: true, r: 0.5, agate: 0}, 3, 0, 0, 1, {mid: Int16Array.of(-80), floor: Int8Array.of(-10), n: {n2: () => -1}}, 0) === ID.slate // true (a slate patch)
   */
  wall(c, code, x, z, seed, plan, k) {
    if (c.floor && plan.mid[k] && c.y - plan.mid[k] === plan.floor[k] - 1) {
      const patch = plan.n.n2(x / PATCH_SCALE + 5, z / PATCH_SCALE);
      return patch < SLATE_UNDER ? ID.slate : patch > CHALK_OVER ? ID.chalk : 0;
    }
    return c.agate > AGATE_WALL ? ID.geode_shell : 0;
  },
  agate: true,
  /** Command. The big geodes that touch this column and window: shell, crystal lining, hollow and the lumps inside. */
  decorateColumn(env) {
    const plan = fieldPlan(env);
    if (!plan?.boulders.length) return;
    const {w, wy0, wy1, x0, z0, seed} = env;
    for (const b of plan.boulders) {
      for (let z = Math.max(b.z - b.R, z0); z <= Math.min(b.z + b.R, z0 + CS - 1); z++) for (let x = Math.max(b.x - b.R, x0); x <= Math.min(b.x + b.R, x0 + CS - 1); x++) {
        for (let y = Math.max(b.cy - b.R, wy0 + 1); y <= Math.min(b.cy + b.R, wy1 - 2); y++) {
          const c = cellOf(b, b.cy, seed, x, y, z);
          if (c) w[colIndex(x - x0, y - wy0, z - z0)] = blockOfCell(c);
        }
      }
      for (const [dx, dz, grade] of boulderLumps(b)) {
        const x = b.x + dx, z = b.z + dz, y = boulderFloor(b, b.cy, dx, dz);
        if (y === null || x < x0 || x >= x0 + CS || z < z0 || z >= z0 + CS || y <= wy0 || y >= wy1 - 1 || cellOf(b, b.cy, seed, x, y, z) !== -1) continue;
        w[colIndex(x - x0, y - wy0, z - z0)] = ID[lumpKey(LUMP_OF[grade])];
      }
    }
  },
  /** Command. Loose geodes on the floor of the plain: rare far from a big geode, many round one. */
  decorate(env, {x, y, z, wx, wz, c, floor, r}) {
    if (c !== AIR || !floor || r >= LUMP.near) return;
    const plan = fieldPlan(env), k = (z + PAD) * SIDE + x + PAD;
    if (!plan || !plan.mid[k] || y - plan.mid[k] !== plan.floor[k]) return; // a cave of the province over or under the plain is not part of it
    const {w, wy0} = env, i = colIndex(x, y - wy0, z);
    if (w[i] !== 0 || w[colIndex(x, y - 1 - wy0, z)] === 0) return; // something stands here already, or there is no ground under it (a carved hollow)
    if (r >= (plan.boulders.some(b => Math.hypot(wx - b.x, wz - b.z) < b.R + LUMP.reach) ? LUMP.near : LUMP.far)) return;
    w[i] = ID[lumpKey(LUMP_OF[lumpGrade(env.seed, wx, y, wz)])];
  },
  /** Query. The Places spot stands on the plain with a geode that is open (cracked or split) between 10 and 26 blocks away. */
  spot: (w, x, y, z, {seed}) => boulderRect(seed, {x0: x, z0: z, x1: x, z1: z}, 26).some(b => b.kind !== "sealed" && Math.hypot(b.x - x, b.z - z) >= 10 && Math.hypot(b.x - x, b.z - z) <= 26),
  fog: [0.020, 0.014, 0.030], // violet, a little warmer
  ambient: 2.5, // a plain this wide is black past the first geode: more of the least light lets the far ones read
  bed: "geode_wind",
  spawns: [["geodebrute", 3], ["shardhopper", 3], ["glintswarm", 1]],
  blurb: "A wide plain under a high roof, scattered with half-buried geodes as big as houses: domes sealed shut, domes cracked down one side with crystal glowing inside, and halves lying open like a cut geode. Loose geodes lie everywhere. Tap one and listen: a dull knock is rock, a ring is a hollow, a deep ring that goes on is a find. Crack the good ones with a pick.",
  inspect: [
    "A geode as big as a house, half sunk in the floor. The crack down its side shows crystal, lit from inside.",
    "A geode lying open like a cut one, a bowl of crystal in the floor.",
    "A lump of agate with a crack across it. Tap it: the sound tells what is inside.",
    "Plain stone, patched with slate and chalk. Wide, flat and quiet.",
  ],
};
