/**
 * Crystal Garden (owner msg 301: "so many lame underground areas that don't really feel special"): a flat hall laid out as a tended garden. Before this it was the plain caves with agate in the walls
 * and crystal growing at random, which you could not tell from the Geode Field.
 *
 *  - The floor is cut into square plots with pale paths between them and a brick edging round each bed (garden_geom.js). Each bed holds one planting: a clipped crystal tree, rows of crystal flowers
 *    in two colours, a pond crossed by causeways with a spire on its island, a lawn of crystal buds, or bare soil with the gardener's tools.
 *  - Lamp posts stand at the corners of the paths, so the paths read from far off.
 *  - One plot in a big square of plots is the Orangery (garden_house.js): a crystal-and-glass house with a Mother Tree inside.
 *  - The crystal gardener (bestiary/underground/gardener.js) walks the beds and plants what is missing, so a crystal you break grows back.
 *
 * Shape class H (per-column plan, then compares per cell), the same plain as the Geode Field (plain_kit.js). Every decoration is a pure function of the cell and the plan
 * (decorate.js slab independence): a plant is chosen by the height of the cell over the floor, so each slab draws its own part.
 */
import {ID} from "../../blocks.js";
import {CS, colIndex} from "../../constants.js";
import {lerp} from "../../noise.js";
import {biomePoint} from "./field.js";
import {AIR, LENSES, GROUPS, bigPlace, PAD, SIDE} from "./kit.js";
import {plainPlan, plainShaper} from "./plain_kit.js";
import {PLOT, MIDDLE, HOUSE, FLOOR_REL, GAP, GAP_SCALE, RIM_EDGE, POND_DROP, POND_TOP, groundAt, plotIndex, plotMiddle, isOrangery, plantKey} from "./garden_geom.js";
import {houseCells} from "./garden_house.js";

const ID_NAME = "crystal_garden";
/** Share of exposed wall cells that are agate where the agate noise passes this level (the walls and roof round the garden). */
const AGATE_WALL = 0.38;
/** Technical limit: the tallest thing a bed holds is a tree crown, this many blocks over the floor; above it `decorate` does no work. The Orangery's spire reaches ORANGERY_TOP. */
const PLANT_TOP = 16;
/** How far (blocks) an Orangery stays from the rim of the lens: the roof eases down over RIM_EDGE there, and the house needs its full height. */
const HOUSE_RIM = RIM_EDGE + HOUSE.half + 5;
/** How far (blocks) inside the lens rim the Places spot stands: the roof has its full height there. */
const SPOT_RIM = RIM_EDGE + 40;
/** The deepest a pond hollow cuts under the walking floor, and the edge of its masonry: cells this far under the floor beside a pond are brick. */
const POND_WALL = POND_DROP + 1;

/** Query. The Crystal Garden plan of a window's column context, or undefined. */
export const gardenPlan = env => env.garden ??= env.ctx.plans.find(p => p?.owner === ID_NAME);

/** Query. The block id of a block key, loudly: a key that does not exist is a bug in garden_geom.js, not something to skip. */
const idOf = key => { const id = ID[key]; if (id === undefined) throw new Error(`crystal_garden: no block ${key}`); return id; };
const IDS = new Map();
const blockId = key => IDS.get(key) ?? (IDS.set(key, idOf(key)), IDS.get(key));

/**
 * Query (reads the lens table and the warp noise). Whether the Orangery of plot (px, pz) stands inside the garden and clear of its rim.
 *
 * @param {number} seed @param {number} code @param {number} px @param {number} pz @param {number} mid - the lens middle height
 */
function houseStands(seed, code, px, pz, mid) {
  const [x, z] = plotMiddle(px, pz), hit = biomePoint(seed, LENSES.warp(seed), LENSES.groups, x + 0.5, mid, z + 0.5);
  return hit?.code === code && hit.rim >= HOUSE_RIM;
}

/** Pure function. The ground block key of a column of the garden (garden_geom.js groundAt), given the plan's orangeries: an Orangery plot's floor is polished only where the house stands. */
function groundKey(ground, houseHere) {
  switch (ground) {
    case "path": case "causeway": return "garden_path";
    case "edge": return "stone_brick";
    case "pondbed": return "clay";
    case "floor": return houseHere ? "polished" : "garden_loam";
    default: return "garden_loam";
  }
}

export const CRYSTAL_GARDEN = {
  id: ID_NAME, name: "Crystal Garden", layer: "crystal", danger: 1, agate: true,
  place: bigPlace(GROUPS.mo_huge.id, [300, 500], 210, [-250, -480], [-90, -780]),
  cave: 0.3, tunnel: 0.08, // the rock under and over the garden stays whole
  dry: true, // the only water is the beds' ponds
  pool: {liquid: "water", top: (plan, k) => plan.pond[k]},
  /**
   * Query (reads the seeded noise and the lens table). The per-column plan: a flat floor, the roof, the ponds' hollows and surfaces, and the Orangeries that stand in the chunk.
   *
   * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - this biome's code
   */
  plan(ctx, D, code) {
    const p = plainPlan(ctx, D, code, ID_NAME, {
      noise: "crystal_garden", rimEdge: RIM_EDGE, floor: () => FLOOR_REL,
      gap: (n, x, z) => Math.round(lerp(GAP[0], GAP[1], 0.5 + 0.5 * n.n2(x / GAP_SCALE + 70, z / GAP_SCALE))),
      pond: (n, x, z, floor, seed) => groundAt(seed, x, z) === "pondbed" ? {floor: floor - POND_DROP, top: floor - POND_TOP} : null,
    });
    p.houses = new Set();
    const mid = p.mid.find(m => m !== 0);
    if (mid === undefined) return p;
    const reach = HOUSE.half + 1;
    for (let pz = plotIndex(ctx.z0 - reach); pz <= plotIndex(ctx.z0 + CS + reach); pz++) for (let px = plotIndex(ctx.x0 - reach); px <= plotIndex(ctx.x0 + CS + reach); px++) {
      if (isOrangery(D.seed, px, pz) && houseStands(D.seed, code, px, pz, mid)) p.houses.add(`${px},${pz}`);
    }
    return p;
  },
  /** Pure function. A new cave value: air from the floor to the roof, rock sealing under and over them. Elsewhere the province's value. */
  shaper(v, x, y, z, w, col, i, D, plan, k) { return plainShaper(v, y, col.mid[i], plan, k); },
  /**
   * Pure function. Wall block of an exposed cell: the ground of its bed, path or edging on the floor, brick in the sides of a pond, agate bands in the walls and roof.
   *
   * @example CRYSTAL_GARDEN.wall({y: -91, floor: true, agate: 0}, 3, 1, 1, 1, {mid: Int16Array.of(-80), floor: Int8Array.of(-10), houses: new Set()}, 0) === ID.garden_path // true (a path column)
   */
  wall(c, code, x, z, seed, plan, k) {
    const rel = plan.mid[k] ? c.y - plan.mid[k] - plan.floor[k] : 0; // 0 is the first air cell of the column
    if (plan.mid[k] && c.floor && rel === -1) return blockId(groundKey(groundAt(seed, x, z), plan.houses.has(`${plotIndex(x)},${plotIndex(z)}`)));
    if (plan.mid[k] && !c.floor && rel < 0 && rel >= -POND_WALL) return blockId("stone_brick"); // the side of a pond's hollow
    return c.agate > AGATE_WALL ? ID.geode_shell : 0;
  },
  /** Command. The Orangeries that touch this column and window: glass walls, roof, spire, the Mother Tree, the chest. */
  decorateColumn(env) {
    const plan = gardenPlan(env);
    if (!plan?.houses.size) return;
    const {w, wy0, wy1, x0, z0, seed} = env, mid = plan.mid.find(m => m !== 0), floorY = mid + FLOOR_REL;
    for (const key of plan.houses) {
      const [px, pz] = key.split(",").map(Number), [mx, mz] = plotMiddle(px, pz);
      for (const [dx, h, dz, block] of houseCells(seed, px, pz)) {
        const x = mx + dx, z = mz + dz, y = floorY + h - 1;
        if (x < x0 || x >= x0 + CS || z < z0 || z >= z0 + CS || y <= wy0 || y >= wy1 - 1) continue;
        w[colIndex(x - x0, y - wy0, z - z0)] = blockId(block);
      }
    }
  },
  /** Command. The plants of the beds: the cell takes what the bed holds at its height over the floor (garden_geom.js plantKey). */
  decorate(env, {x, y, z, wx, wz, c}) {
    if (c !== AIR) return;
    const plan = gardenPlan(env), k = (z + PAD) * SIDE + x + PAD;
    if (!plan || !plan.mid[k]) return;
    const h = y - plan.mid[k] - FLOOR_REL + 1; // blocks over the walking floor (a pond's hollow lies under it: h < 1)
    if (h < 1 || h > PLANT_TOP) return;
    const {w, wy0} = env, i = colIndex(x, y - wy0, z);
    if (w[i] !== 0) return; // something stands here already (a house)
    const key = plantKey(env.seed, wx, wz, h);
    if (key) w[i] = blockId(key);
  },
  /** Query (reads the lens table). The Places spot stands on the west path of a bed, between two lamp posts, well inside the garden: near its rim the roof comes down and the neighbours show. */
  spot: (w, x, y, z, {seed}) => {
    const lx = x - plotIndex(x) * PLOT, lz = z - plotIndex(z) * PLOT;
    if (lx !== 1 || lz < 6 || lz > MIDDLE + 6 || groundAt(seed, x, z) !== "path") return false;
    return biomePoint(seed, LENSES.warp(seed), LENSES.groups, x + 0.5, y, z + 0.5)?.rim >= SPOT_RIM;
  },
  fog: [0.016, 0.013, 0.032], // violet
  ambient: 2.5, // a hall this wide is black past the first beds: more of the least light lets the far crowns read
  bed: "garden_hush",
  spawns: [["crystal_gardener", 3], ["glowmoth", 2]],
  blurb: "A tended garden under a high roof: pale paths between square beds with brick edging, clipped crystal trees, rows of crystal flowers in two colours, ponds with causeways, lamp posts at the corners. Now and then a house of crystal and glass. A crystal gardener walks the beds and plants whatever is missing.",
  inspect: [
    "Rows of crystal flowers, two colours in a chequer, each row a block taller than the last.",
    "A crystal tree, clipped to a sphere. Its trunk is a long shaft, its crown is made of great crystals.",
    "A pond with a causeway across it and a spire on the island in the middle.",
    "A path of pale pebbles, and a lantern on a brick post at the corner.",
    "A house of crystal posts and stained glass, lit from inside. A tree grows in the middle of it.",
  ],
};
