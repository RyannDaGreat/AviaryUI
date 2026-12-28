/**
 * Natural placement of the military places: army camps (rare, in open country), police stations, gun shops (near towns) and checkpoints (on roads).
 * Registered in ../structures/kinds.js after every other kind, so each one keeps clear of what is already there. Each kind lives on a grid of cells
 * and is planned once per cell from the seed (a pure function of seed and cell, like every structure plan). This file does not import
 * ../structures/kinds.js (that file imports this one), so it uses the vignette probes for the ground tests.
 */
import {SEA} from "../constants.js";
import {BIOME} from "../biomes.js";
import {hash3, rng} from "../noise.js";
import {nearestRoadPoint} from "../structures/roads.js";
import {surveyOf, flatPad} from "../vignettes/probe.js";
import {paletteOfBiome} from "./build.js";
import {planCamp, CAMP_GRID} from "./camp.js";
import {planStation, STATION_GRID} from "./station.js";
import {planShop, SHOP_GRID} from "./shop.js";
import {planCheckpoint, CHECKPOINT_GRID} from "./checkpoint.js";

/** Biomes a military place never stands in: high peaks and the tiny sunken or raised micro regions it would flatten. */
const AVOID = [BIOME.PEAKS, BIOME.SINKHOLE, BIOME.CRATER, BIOME.OASIS, BIOME.BAY];
/** Every kind a military place keeps clear of: the big ones listed before it. Scenes (vignettes, secrets, stories) are smaller and keep clear of the military places instead (BLOCKERS in ../vignettes/plan.js). */
const KEEP_CLEAR = ["village", "tower", "ruin", "bridge", "city", "town", "lshrine", "farm", "camp", "homestead", "wonder", "vault", "works", "landmark", "landmark_mountain", "library", "undermere", "keep", "mine", "lattice", "giantland"];
/** The military kinds in planning order: each keeps clear of the ones before it. */
const ORDER = ["army_camp", "police_station", "gun_shop", "checkpoint"];
/** Reach (rect half size) of each kind, from its plan file: the cell margin keeps a plan inside its cell. */
const REACH = {army_camp: 40, police_station: 36, gun_shop: 20, checkpoint: 17};
/** Flat ground wanted for each kind: ring radius to sample, the most the heights may differ (the pad levels the rest), and how far (blocks) from a road line the middle must stay. */
const FLAT = {army_camp: {r: 20, spread: 16, keep: 28}, police_station: {r: 18, spread: 14, keep: 26}, gun_shop: {r: 10, spread: 6, keep: 14}, checkpoint: {r: 8, spread: 6, keep: 0}};
/** Blocks from a road's centre line that a checkpoint may stand off, and the shortest road reach of a station (stations like roads: within this). */
const STATION_ROAD_REACH = 140;
/** Cells (of the town grid, 300 blocks) around a point searched for the nearest town, and that grid size. */
const TOWN_SEARCH = 1, TOWN_CELL = 300;

/**
 * Pure function. The quarter turns (0 north, 1 east, ...) that make a place's front face a random side.
 *
 * @example turnOf(() => 0.3) // 1
 */
const turnOf = rnd => Math.floor(rnd() * 4);

/**
 * Pure function. Whether two rectangles [x0, z0, x1, z1] overlap.
 *
 * @example overlaps([0, 0, 5, 5], [5, 5, 9, 9]) // true
 * @example overlaps([0, 0, 5, 5], [6, 0, 9, 5]) // false
 */
const overlaps = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/**
 * Query. Whether a plan of an earlier kind really touches a rectangle: some part of it does (a plan's bounding rect can be much bigger than what it
 * draws, like the lantern shrines of a region).
 *
 * @param {(kind: string, rect: number[]) => object[]} near @param {string} kind @param {number[]} rect
 */
const touches = (near, kind, rect) => near(kind, rect).some(plan => (plan.parts ?? [plan]).some(part => overlaps(part.rect, rect)));

/**
 * Query. Whether a place at (x, z) with plan half size `reach` is in the way of another structure, or within `keep` blocks of a road line.
 *
 * @param {Function} near @param {number} x @param {number} z @param {number} reach @param {number} keep @param {boolean} onRoad - skip the road test @param {string[]} kinds - the kinds to keep clear of
 */
function crowded(near, x, z, reach, keep, onRoad, kinds) {
  const rect = [x - reach, z - reach, x + reach, z + reach];
  if (kinds.some(kind => touches(near, kind, rect))) return true;
  const road = onRoad ? null : nearestRoadPoint(near("road", rect), x, z);
  return !!road && road.dist < keep;
}

/**
 * Query. Distance from a point to the nearest town's edge (negative inside a town), Infinity when no town is near.
 *
 * @param {(kind: string, ix: number, iz: number) => object} at @param {number} x @param {number} z
 */
function townDistance(at, x, z) {
  let best = Infinity;
  for (let dz = -TOWN_SEARCH; dz <= TOWN_SEARCH; dz++) for (let dx = -TOWN_SEARCH; dx <= TOWN_SEARCH; dx++) {
    const t = at("town", Math.floor(x / TOWN_CELL) + dx, Math.floor(z / TOWN_CELL) + dz);
    if (t) best = Math.min(best, Math.hypot(x - t.centre[0], z - t.centre[1]) - t.radius);
  }
  return best;
}

/**
 * Query. A grid-cell planner: tries anchors in the cell until one is dry, flat, outside the avoided biomes, clear of other kinds and roads.
 *
 * @param {string} kind
 * @param {{cell: number, margin: number, chance: number, tries: number, salt: number}} grid
 * @param {(site: {x: number, z: number, L: number, palette: string, rot: number}, rnd: () => number, gen: object) => object} make - the plan for a site
 * @param {{onRoad?: boolean, snap?: (x: number, z: number, ctx: object) => ({x: number, z: number, rot?: number}|null)}} [o] - snap moves or rejects an anchor (null rejects); onRoad: the place stands on a road, so the road test is skipped
 * @returns {(gen: object, ix: number, iz: number, near: Function, at: Function) => (object|null)}
 */
const cellPlanner = (kind, grid, make, {onRoad = false, snap = (x, z) => ({x, z})} = {}) => (gen, ix, iz, near, at) => {
  const rnd = rng(hash3(gen.seed, ix, iz, grid.salt));
  if (rnd() >= grid.chance) return null;
  const reach = REACH[kind], {r, spread, keep} = FLAT[kind], span = grid.cell - 2 * grid.margin;
  const bounds = [ix * grid.cell + grid.margin, iz * grid.cell + grid.margin, (ix + 1) * grid.cell - grid.margin, (iz + 1) * grid.cell - grid.margin];
  const sv = surveyOf(gen, bounds), ctx = {gen, near, at, bounds};
  for (let t = 0; t < grid.tries; t++) {
    const site = snap(bounds[0] + Math.floor(rnd() * (span + 1)), bounds[1] + Math.floor(rnd() * (span + 1)), ctx);
    if (!site) continue;
    const {x, z} = site;
    if (AVOID.includes(gen.profile(x, z).biome)) continue;
    const pad = flatPad(sv, x, z, r, spread);
    if (!pad) continue;
    if (crowded(near, x, z, reach, keep, onRoad, [...KEEP_CLEAR, ...ORDER.slice(0, ORDER.indexOf(kind))])) continue;
    return make({x, z, L: pad.L, rot: site.rot ?? turnOf(rnd), palette: paletteOfBiome(gen.profile(x, z).biome)}, rnd, gen);
  }
  return null;
};

/** Query. Anchor snapped onto the nearest road within `reach` blocks, turned so the road runs along the place's v axis; null when no road is near. */
function snapToRoad(x, z, {near, bounds}, reach) {
  const road = nearestRoadPoint(near("road", [x - reach, z - reach, x + reach, z + reach]), x, z);
  if (!road || road.dist > reach) return null;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  return {x: clamp(Math.round(road.x), bounds[0], bounds[2]), z: clamp(Math.round(road.z), bounds[1], bounds[3]), rot: Math.abs(road.dx) > Math.abs(road.dz) ? 1 : 0};
}

/** Query. Anchor kept only when it lies within the shop's distance band of a town's edge. */
const nearTown = (x, z, {at}) => {
  const d = townDistance(at, x, z);
  return d >= SHOP_GRID.nearMin && d <= SHOP_GRID.nearMax ? {x, z} : null;
};

/** Query. Anchor kept only when a road is within the station's reach. */
const nearRoad = (x, z, ctx) => {
  const road = nearestRoadPoint(ctx.near("road", [x - STATION_ROAD_REACH, z - STATION_ROAD_REACH, x + STATION_ROAD_REACH, z + STATION_ROAD_REACH]), x, z);
  return road && road.dist <= STATION_ROAD_REACH ? {x, z} : null;
};

/** Natural kinds to add to the list in ../structures/kinds.js (after every other kind). */
export const MILITARY_KINDS = [
  {name: "army_camp", cell: CAMP_GRID.cell, plan: cellPlanner("army_camp", CAMP_GRID, (site, rnd, gen) => planCamp(gen, site))},
  {name: "police_station", cell: STATION_GRID.cell, plan: cellPlanner("police_station", STATION_GRID, (site, rnd, gen) => planStation(gen, site), {snap: nearRoad})},
  {name: "gun_shop", cell: SHOP_GRID.cell, plan: cellPlanner("gun_shop", SHOP_GRID, (site, rnd, gen) => planShop(gen, site), {snap: nearTown})},
  {name: "checkpoint", cell: CHECKPOINT_GRID.cell, plan: cellPlanner("checkpoint", CHECKPOINT_GRID, (site, rnd, gen) => planCheckpoint(gen, site), {onRoad: true, snap: (x, z, ctx) => snapToRoad(x, z, ctx, CHECKPOINT_GRID.roadReach)})},
];

/** Builders of forced requests by kind (see ../structures.js): {kind, x, z, rot?, palette?}; the ground level is read at the spot. */
const FORCED = {army_camp: planCamp, police_station: planStation, gun_shop: planShop, checkpoint: planCheckpoint};

/** Query. Plan of a forced military request. @param {object} gen @param {{kind: string, x: number, z: number, rot?: number, palette?: string}} req */
export function forcedMilitary(gen, req) {
  const palette = req.palette ?? paletteOfBiome(gen.profile(req.x, req.z).biome);
  return FORCED[req.kind](gen, {x: req.x, z: req.z, L: Math.max(SEA + 1, gen.surfaceY(req.x, req.z)), rot: req.rot ?? 0, palette});
}

