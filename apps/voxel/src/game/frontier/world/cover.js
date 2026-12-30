/**
 * Natural ground cover of the flat Frontier: the grass tufts, flowers, clover, bushes and stones, the lush and dry turf, and the dirt and gravel
 * patches the home world's normal ground has (nature/flora.js is the one table), and worn dirt where the town's people walk every day.
 * A pure function of the plan and the fixed seed: the same cell always gives the same answer, so nothing flickers or changes between visits.
 *
 * Glossary: cover = a plant block standing on the ground block; wear = how much a cell is walked (0 none, 1 beaten bare); desire line = the straight
 * way between two doors when nothing is in between (the way walkers go: pathfind.js straightens a route the same way); built = a cell the town painter
 * draws on (floor, wall, lane, stall, field soil: nothing grows there). Every number here is invented and not approved by owner.
 */
import {ID, blocks} from "../../blocks.js";
import {coverFor, turfFor, bloomGain} from "../../nature/flora.js";
import {makeNoise, seedToInt, hash3, rand01, clamp} from "../../noise.js";
import {findPath, nearestOpen} from "./pathfind.js";
import {townOpen} from "./schedule.js";
import {doorOf} from "./paint.js";

const SALT = seedToInt("frontier-cover");
/** Scales (blocks) of the turf tint, the flower patches (small blobs of one colour), the flower copses and the bare-ground patches. */
const TINT_SCALE = 55, PATCH_SCALE = 8, COPSE_SCALE = 70, BARE_SCALE = 14;
/** Noise value (0..1) over which a patch of the ground is bare dirt, and over which gravel (inside the dirt). */
const DIRT_FROM = 0.8, GRAVEL_FROM = 0.92;
/** Blocks around a lot (its yard) that stay free of cover: a workplace's working area reaches out of its walls. */
const YARD = 1;
/** Blocks past a town's wall or reach inside which only plants people can walk through grow (a bush or a stone is solid and would stand in a lane). */
const WALKED_MARGIN = 40;
/** A cell on this many routes or more is beaten completely bare; fewer routes beat it bare with a share of that many. */
const FULL_WEAR_ROUTES = 4;
/** A cell beside a walked cell is thinned of plants by this share of the wear next to it. */
const EDGE_THINNING = 0.6;
/** Blocks past the town's reach and wall that its cells are looked at: a field's edge and a door yard reach out of the reach circle. */
const TOWN_MARGIN = 12;
/**
 * Share of the plants the biome table would put on a cell that are kept. Each plant is a box of about ten triangles, and the whole flat Frontier is one world mesh, so the
 * count is bounded by the triangle budget the owner gave the cover (at most 5 percent more triangles at the square and the overview); the look comes from the ground colour
 * (turf, dirt and gravel patches cost no triangles). Not approved by owner.
 */
const PLANT_KEEP = 0.1;
/** Samples per block along a desire line (a quarter block: no cell is skipped). */
const LINE_STEPS_PER_BLOCK = 4;

/** Pure function. A number 0..1 from the cell, a salt and the fixed seed. @example hashCell(1, 2, 3) === hashCell(1, 2, 3) // true */
const hashCell = (x, z, k) => rand01(hash3(SALT, x, k, z));

/**
 * Pure function. The cells a straight line from a to b crosses, each once, as "x,z" keys.
 *
 * @param {number[]} a - [x, z] @param {number[]} b - [x, z]
 * @returns {string[]}
 *
 * @example cellsAlong([0.5, 0.5], [3.5, 0.5]) // ["0,0", "1,0", "2,0", "3,0"]
 */
export function cellsAlong(a, b) {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * LINE_STEPS_PER_BLOCK)), seen = new Set();
  for (let i = 0; i <= n; i++) seen.add(`${Math.floor(a[0] + (b[0] - a[0]) * i / n)},${Math.floor(a[1] + (b[1] - a[1]) * i / n)}`);
  return [...seen];
}

/**
 * Pure function. The daily routes of a town as pairs of door-out points [x, z]: every house, workplace and venue to the square; every farm's work place to
 * each field plot. (The plan holds lots, not people, so a route is lot to lot, not resident to resident.)
 *
 * @param {{cx: number, cz: number, lots: object[]}} town - a plan town
 * @returns {{from: number[], to: number[]}[]}
 *
 * @example routesOf({cx: 10, cz: 10, lots: [{kind: "house", x0: 20, z0: 20, x1: 26, z1: 26, face: "w"}]})[0].to // [10.5, 10.5]
 */
export function routesOf(town) {
  const out = lot => doorOf(lot).out.map(v => v + 0.5), square = [town.cx + 0.5, town.cz + 0.5], routes = [];
  const plots = town.lots.filter(l => l.kind === "plot");
  for (const lot of town.lots) {
    if (lot.kind === "plot") continue;
    routes.push({from: out(lot), to: square});
    if (lot.kind === "workplace:farmer") for (const plot of plots) routes.push({from: out(lot), to: [(plot.x0 + plot.x1) / 2 + 0.5, (plot.z0 + plot.z1) / 2 + 0.5]});
  }
  return routes;
}

/**
 * Query (allocates). How walked each cell of a town is: routes through it, "x,z" -> count. Routes go round buildings the way the people do (pathfind.js findPath over
 * the town's walkable cells, schedule.js townOpen).
 *
 * @param {object} town - a plan town @param {(x: number, z: number) => boolean} isRoad
 * @returns {Map<string, number>}
 */
export function wearOfTown(town, isRoad) {
  const open = townOpen(town, Object.keys(town.stock), isRoad), wear = new Map();
  for (const {from, to} of routesOf(town)) {
    const a = nearestOpen(open, from), b = nearestOpen(open, to), path = findPath(open, a, b);
    if (!path) continue;
    let at = a;
    for (const p of path) { for (const k of cellsAlong(at, p)) wear.set(k, (wear.get(k) ?? 0) + 1); at = p; }
  }
  return wear;
}

/** The four cells beside a cell. */
const BESIDE = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Query (builds and caches each town's wear on first use). The cover of the flat Frontier.
 *
 * @param {{towns: object[]}} plan
 * @param {object} ground - paint.js makeGround result
 * @param {{at: Function}} built - farland.js makeFarTowns result: `at(x, z)` is non-null where the town painter draws something solid
 * @returns {{at: (x: number, z: number, biomeRow: number, top: number) => ({top: number, plant: number})}} `at` for a dry open cell whose ground block would be `top` in the home
 *   biome row `biomeRow` (biomes.js BIOME): the ground block to use (turf, dirt, gravel; worn dirt where walked) and the plant on it (0 for none)
 */
export function makeCover(plan, ground, built) {
  const tint = makeNoise(SALT, "tint").n2, patchN = makeNoise(SALT, "patch").n2, copseN = makeNoise(SALT, "copse").n2, bareN = makeNoise(SALT, "bare").n2;
  const field01 = (n, x, z, scale) => clamp(0.5 + 0.62 * n(x / scale, z / scale), 0, 1);
  const reach = t => Math.max(t.reach, t.wall) + TOWN_MARGIN, wears = new Map();
  const townOf = (x, z) => plan.towns.find(t => Math.abs(x - t.cx) <= reach(t) && Math.abs(z - t.cz) <= reach(t));
  const wearOf = t => { if (!wears.has(t.id)) wears.set(t.id, wearOfTown(t, (x, z) => !!ground.road(x, z))); return wears.get(t.id); };
  /** Query. 0..1 how walked a cell is (0 outside every town). */
  const wearAt = (t, x, z) => (t ? Math.min(1, (wearOf(t).get(`${x},${z}`) ?? 0) / FULL_WEAR_ROUTES) : 0);
  /** Query. Whether the town draws on this cell or its lot's yard is a working area. */
  const reserved = (t, x, z) => !!built.at(x, z) || !!t?.lots.some(l => { const pad = l.kind === "plot" ? 0 : YARD; return x >= l.x0 - pad && x <= l.x1 + pad && z >= l.z0 - pad && z <= l.z1 + pad; });
  return {
    at(x, z, biomeRow, top) {
      const t = townOf(x, z);
      if (reserved(t, x, z)) return {top, plant: 0};
      const wear = wearAt(t, x, z);
      let block = top;
      if (top === ID.grass) {
        const bare = field01(bareN, x, z, BARE_SCALE);
        block = bare > GRAVEL_FROM ? ID.gravel : bare > DIRT_FROM ? ID.dirt : turfFor(biomeRow, field01(tint, x, z, TINT_SCALE), 0);
        if (hashCell(x, z, 1) < wear) return {top: ID.dirt, plant: 0}; // beaten bare by the people who walk it
      }
      const near = Math.max(wear, ...(t ? BESIDE.map(([dx, dz]) => wearAt(t, x + dx, z + dz)) : [0]));
      if (hashCell(x, z, 2) < near * EDGE_THINNING) return {top: block, plant: 0};
      const plant = coverFor(block, biomeRow, {
        r: hashCell(x, z, 21), r2: hashCell(x, z, 22), r3: hashCell(x, z, 23), patch: field01(patchN, x, z, PATCH_SCALE), autumn: 0,
        bloomGain: bloomGain(field01(copseN, x, z, COPSE_SCALE)), shore: null, tide: false,
      });
      if (plant && hashCell(x, z, 3) >= PLANT_KEEP) return {top: block, plant: 0};
      const inTheWay = plant && blocks[plant].solid && ground.nearTownWithin(x, z, WALKED_MARGIN); // a bush or a stone stands in people's way
      return {top: block, plant: inTheWay ? 0 : plant};
    },
  };
}

