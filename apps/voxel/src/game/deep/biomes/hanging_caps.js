/**
 * Hanging Caps (agents/plans/underground_biomes.md, G2; rebuilt in wave 294 because the first one was a wallpaper of small caps on thin stems with nothing to do): an upside-down forest.
 * A tall, dark hall in the Glowcap Deep whose roof carries a canopy of giant caps (caps_geom.js), each 18 to 30 blocks across, hung by a thick stem. What you do here:
 *
 *  - The roof-walk: the top of every cap is a shallow dome you can walk on, and neighbouring caps stand at about one height, so the canopy is a rolling field of caps in the dark under the roof.
 *    Some squares have no cap: those are holes through to the floor, far below.
 *  - Glow strands: ropes of glowing fibre hang from just outside a cap's rim to the floor (the strand block: climb it, or press Sprint on it to leap off along your view and reach the next cap).
 *    At the foot of each strand lies a landing pad of spring caps, which break any fall.
 *  - The crown caps: a few caps are wider and higher than the rest and carry a hoard chest on their dome.
 *  - Under the caps: gills glow in rows under every dome, so the floor is lit from above. Sloths graze there, and cap jellies wait.
 *
 * Shape class H (per-column plan: floor and roof). The canopy is a pure function of the world position and the height over the lens middle (caps_geom.js `canopyPart`), so every slab builds
 * the same canopy (decorate.js slab independence); only air cells are written.
 */
import {ID} from "../../blocks.js";
import {lerp} from "../../noise.js";
import {eachSpan} from "./field.js";
import {AREA, SIDE, PAD, AIR, FORCE_AIR, FORCE_ROCK, GROUPS, bigPlace, biomeNoise, columnPos, rimEase, spanRoom} from "./kit.js";
import {colIndex} from "../../constants.js";
import {PART, canopyPart, padNear} from "./caps_geom.js";

/** Floor height relative to the lens middle: [lowest, highest]; the roof's height over the middle: [least, most] (the caps hang from it: caps_geom.js TOP_BASE is the height of the domes). */
const FLOOR_REL = [-16, -10], ROOF_REL = [32, 38];
/** Blocks over which the hall eases to nothing at the lens rim, and the scales (blocks) of the floor and roof noises. */
const RIM_EDGE = 24, FLOOR_SCALE = 60, ROOF_SCALE = 70;
/** Rock kept under the floor and over the roof, so the province's own caves do not open into the hall. */
const FLOOR_SEAL = 3, ROOF_SEAL = 3;
/** Chance per floor cell of spore grass on the dark floor. */
const SPORE = 0.04;
/** The Places spot stands on the floor, no higher than this over the lens middle (the finder looks from the top down and would stand on a cap). */
const SPOT_MAX_REL = -8;
/** The cap blocks, by the cap colour index of caps_geom.js. */
const CAP_COLOURS = ["lumcap_blue", "lumcap_violet", "lumcap_pink"];

/**
 * Pure function. The offsets (dx, dz) of the cells under a flat cap of a radius, as a disc, centre included.
 *
 * @param {number} radius
 * @returns {number[][]}
 * @example discCells(1).length // 5
 * @example discCells(2).length // 21 (the corners (2, 2) are out)
 */
export const discCells = radius => {
  const out = [];
  for (let dx = -radius; dx <= radius; dx++) for (let dz = -radius; dz <= radius; dz++) if (dx * dx + dz * dz <= radius * radius + radius * 0.5) out.push([dx, dz]);
  return out;
};

/** Pure function. The block of a canopy part (caps_geom.js PART). @example blockOfPart(PART.gill) === ID.lumgill // true @example blockOfPart(PART.cap + 1) === ID.lumcap_violet // true */
export const blockOfPart = part => part >= PART.cap && part < PART.gill ? ID[CAP_COLOURS[part - PART.cap]]
  : part === PART.stem ? ID.lumstem : part === PART.gill ? ID.lumgill : part === PART.strand ? ID.glow_strand : part === PART.chest ? ID.hoard_chest : 0;

/** The decoration plan of this biome, found by decorate hooks through `env.ctx.plans`. */
export const planOf = env => env.capsPlan ??= env.ctx.plans.find(p => p?.owner === "hanging_caps");

export const HANGING_CAPS = {
  id: "hanging_caps", name: "Hanging Caps", layer: "glowcap", danger: 2,
  place: bigPlace(GROUPS.mo_small.id, [100, 300], 100, [-320, -600], [-180, -780]),
  dry: true,
  /**
   * Query (reads the seeded noise). The per-column plan: floor and roof (blocks relative to the lens middle).
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   * @returns {{owner: string, mid: Int16Array, floor: Int8Array, roof: Int8Array}}
   */
  plan(ctx, D, code) {
    const n = biomeNoise(D.seed, "hanging_caps"), col = ctx.bio, p = {owner: HANGING_CAPS.id, mid: new Int16Array(AREA), floor: new Int8Array(AREA), roof: new Int8Array(AREA)};
    eachSpan(col, code, (k, i) => {
      if (p.mid[k]) return;
      const [x, z] = columnPos(ctx, k), room = spanRoom(col, i), ease = rimEase(col.rim[i], RIM_EDGE), unit = a => 0.5 + 0.5 * a;
      const floor = Math.round(lerp(FLOOR_REL[0], FLOOR_REL[1], unit(n.n2(x / FLOOR_SCALE, z / FLOOR_SCALE)))), top = lerp(ROOF_REL[0], ROOF_REL[1], unit(n.n2(x / ROOF_SCALE + 50, z / ROOF_SCALE)));
      p.mid[k] = col.mid[i];
      p.floor[k] = floor;
      p.roof[k] = Math.min(floor + Math.round((top - floor) * ease), room.up - ROOF_SEAL - 1);
    });
    return p;
  },
  /** Pure function. A new cave value: air from the floor to the roof, rock under the floor and over the roof. */
  shaper(v, x, y, z, w, col, i, D, plan, k) {
    if (col.mid[i] !== plan.mid[k] || plan.roof[k] <= plan.floor[k]) return v;
    const rel = y - col.mid[i], floor = plan.floor[k], roof = plan.roof[k];
    if (rel >= floor && rel <= roof) return FORCE_AIR;
    if ((rel < floor && rel >= floor - FLOOR_SEAL) || (rel > roof && rel <= roof + ROOF_SEAL)) return Math.min(v, FORCE_ROCK);
    return v;
  },
  /**
   * Command. One air cell of the hall: the canopy part there (a cap, stem, gill, strand or chest), else on the floor a landing pad at a strand's foot or spore grass.
   * (decorate.js: cell {x, y, z, wx, wz, c, floor, r}). Writes only into a cell nothing else has filled.
   */
  decorate(env, {x, y, z, wx, wz, c, floor, r}) {
    if (c !== AIR) return;
    const plan = planOf(env), mid = plan.mid[(z + PAD) * SIDE + x + PAD], i = colIndex(x, y - env.wy0, z);
    if (!mid || env.w[i] !== 0) return;
    const part = canopyPart(env.seed, wx, wz, y - mid, r);
    if (part) { env.w[i] = blockOfPart(part); return; }
    if (!floor) return;
    if (padNear(env.seed, wx, wz)) env.w[i] = ID.spring_cap;
    else if (r >= 1 - SPORE) env.w[i] = ID.sporegrass;
  },
  /** Query. The Places spot stands on the floor, under the canopy. */
  spot: (w, x, y, z, {blob}) => y - Math.round(blob.y) <= SPOT_MAX_REL,
  fog: [0.006, 0.020, 0.045], // deep blue
  spawns: [["hang_sloth", 3], ["cap_jelly", 2]],
  bed: "cap_chimes",
  blurb: "An upside-down forest: a tall dark hall whose roof carries giant caps, each wider than a house, hung on thick stems. Walk the tops of the caps under the roof, climb a glow strand down to the floor, or leap off one to reach the next cap. Gills glow under every cap. A few crown caps carry a chest. Sloths graze the floor and cap jellies wait in it.",
  inspect: [
    "A cap as wide as a house hangs from the roof on a stem three blocks thick. The top of it is a shallow dome, and you can walk on it.",
    "A glow strand hangs from the rim of a cap to the floor. You can climb it. Sprint on it to leap off.",
    "Gills glow in rows under the cap, and light the floor far below.",
    "A clear blob on the floor that is a little taller than it was a moment ago.",
  ],
};
