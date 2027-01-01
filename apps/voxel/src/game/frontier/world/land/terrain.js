/**
 * Terrain object of the varied Frontier (frontier/world/terrain.js hands the seeds "age:frontier:<sim>:land" here): the game's normal generator (land.js) with, laid over each
 * generated column, the rivers' water, the roads, the clearing of trees where a town or road stands, and the towns themselves (paint.js paintTown, drawn on the flat pads).
 * Runs in the world workers and on the main thread: no DOM, no three.js.
 */
import {CS, colIndex} from "../../../constants.js";
import {FRONTIER_AGE, simOfSeed, modeOfSeed} from "../age.js";
import {makeGround, paintTown, paintRoadCell, paintFishing, levelLots, idOf, laneSetOf} from "../paint.js";
import {fishSite} from "../sites.js";
import {paintStores} from "../stores.js";
import {landLakes} from "./fishing.js";
import {createLand, siteBlocked, siteSteep, TREE_CLEAR_OUT} from "./land.js";
import {LAND_DATA} from "./data.js";
import {LAND_PLANS, LAND_MODE_PLANS} from "./plan.js";

/** Blocks above the ground cleared of trees, flowers and snow cover where a town, a road or a river bank is laid: the tallest tree (trunk and crown). */
const CLEAR_HEIGHT = 16;
/** Suffix of the seed base that picks the varied land ("age:frontier:v3:land"), and the further suffix that leaves the ground natural under the towns ("age:frontier:v3:land:nopad"). */
export const LAND_SUFFIX = ":land", NOPAD_SUFFIX = ":nopad";

/** Blocks round every lot, lane and the square in which a town has cleared the natural trees and plants (history: a town founded long ago felled its building ground; a tree crown reaches 2 blocks, the lot's own margin is 1). Invented, not approved by owner. */
export const BUILT_CLEAR = 4;

/**
 * Pure function. Which cells of a block of columns lie within `reach` blocks (square distance) of a rectangle or a cell.
 * @param {number[]} box - [x0, z0, x1, z1] inclusive, the cells asked about @param {number} reach @param {number[][]} rects - [x0, z0, x1, z1] each @param {number[][]} cells - [x, z] each
 * @returns {Uint8Array} 1 per cell, row by row along x then z (width x1 - x0 + 1)
 * @example nearAny([0, 0, 3, 0], 1, [[4, 0, 6, 0]], []).join("") // "0001"
 * @example nearAny([0, 0, 3, 0], 1, [], [[1, 2]]).join("") // "0000"
 * @example nearAny([0, 0, 3, 1], 1, [], [[1, 1]]).join("") // "11101110"
 */
export function nearAny([x0, z0, x1, z1], reach, rects, cells) {
  const w = x1 - x0 + 1, out = new Uint8Array(w * (z1 - z0 + 1));
  const mark = (ax, az, bx, bz) => { for (let z = Math.max(z0, az - reach); z <= Math.min(z1, bz + reach); z++) for (let x = Math.max(x0, ax - reach); x <= Math.min(x1, bx + reach); x++) out[(z - z0) * w + x - x0] = 1; };
  for (const r of rects) mark(r[0], r[1], r[2], r[3]);
  for (const [x, z] of cells) mark(x, z, x, z);
  return out;
}

/**
 * Pure function. Whether a Frontier seed base ("v3" or "v3:land") asks for the varied land, and which sim it runs.
 *
 * @param {string} base - the part of "age:frontier:<base>" after the id
 * @returns {{land: boolean, sim: string, pads: boolean}}
 * @example landOfBase("v6:land") // {land: true, sim: "v6", pads: true}
 * @example landOfBase("v6:land:nopad") // {land: true, sim: "v6", pads: false}
 * @example landOfBase("v6") // {land: false, sim: "v6", pads: true}
 */
export function landOfBase(base) {
  const pads = !base.endsWith(NOPAD_SUFFIX), core = pads ? base : base.slice(0, -NOPAD_SUFFIX.length), land = core.endsWith(LAND_SUFFIX);
  return {land, sim: simOfSeed(land ? core.slice(0, -LAND_SUFFIX.length) : core), pads};
}

/**
 * Query. Wraps a generated column ({blocks, surf, biomes, spawns}) in the small editor the painters use: set, get, hits and the column's corners.
 *
 * @param {{blocks: Uint16Array}} col @param {number} cx @param {number} cz - column coordinates
 * @returns {object} editor: x0, z0, x1, z1, height, set(x, y, z, id), get(x, y, z), hits(ax, az, bx, bz)
 */
export function editColumn(col, cx, cz) {
  const x0 = cx * CS, z0 = cz * CS, x1 = x0 + CS - 1, z1 = z0 + CS - 1, height = col.blocks.length / (CS * CS);
  const inside = (x, y, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1 && y >= 0 && y < height;
  return {
    x0, z0, x1, z1, height,
    set: (x, y, z, id) => { if (inside(x, y, z)) col.blocks[colIndex(x - x0, y, z - z0)] = id; },
    get: (x, y, z) => (inside(x, y, z) ? col.blocks[colIndex(x - x0, y, z - z0)] : -1),
    hits: (ax, az, bx, bz) => Math.max(ax, bx) >= x0 && Math.min(ax, bx) <= x1 && Math.max(az, bz) >= z0 && Math.min(az, bz) <= z1,
  };
}

/**
 * Query. The baked plan of the varied land a seed base draws its world from: the plain plan of its sim (LAND_PLANS), or the plan of the start mode it names ("v9~real:land": LAND_MODE_PLANS, as world/terrain.js bakedPlanOf does for the flat land). Throws for a mode with no baked plan.
 * @param {string} base - the part of "age:frontier:<base>" after the id @example landPlanOf("v9:land").sim // "v9" @example landPlanOf("v9~real:land").sim // "v9" (a sim run on the ?real=1 settings)
 */
export function landPlanOf(base) {
  const mode = modeOfSeed(base.split(":")[0]), {sim} = landOfBase(base);
  if (!mode) return LAND_PLANS[sim];
  const key = `${sim}~${mode}`;
  if (!LAND_MODE_PLANS[key]) throw new Error(`frontier: no baked land plan "${key}" (land/plan.js LAND_MODE_PLANS has ${Object.keys(LAND_MODE_PLANS).join(", ")}; demosettings.js PLAN_MODES is the table: run tests/frontier_land.mjs --write)`);
  return LAND_MODE_PLANS[key];
}

/**
 * Query. Terrain of the varied Frontier seed.
 *
 * @param {string} seedString - "age:frontier:<sim>:land" (or "...:land:nopad": the natural ground under the towns, for a planner that cuts its own terraces; paint.js still draws flat lots at y 40)
 * @returns {object} terrain API: everything the normal generator has (profile, surfaceY, biomeAt, lodSample, ...), plus frontierPlan, frontierGround, frontierLand, frontierSite ({blocked}, for layout.js worldPlan) and the column generator with towns, roads and rivers
 */
export function createVariedFrontierTerrain(seedString) {
  const seedBase = seedString.split(":").slice(2).join(":"), {pads} = landOfBase(seedBase), PLAN = landPlanOf(seedBase);
  const siteLand = createLand({rivers: LAND_DATA.rivers}), land = createLand({rivers: LAND_DATA.rivers, towns: PLAN.towns, pads}), ground = makeGround(PLAN, land), base = land.terrain;
  levelLots(PLAN, ground); // each lot and square stands at its own level on the natural ground (paint.js levelLots)
  ground.lakes.push(...landLakes(PLAN.towns, ground, LAND_DATA.rivers)); // the natural water each town's anglers go to (fishing.js); sites.js fishSite finds the shore on it
  const fishing = PLAN.towns.map(t => fishSite(t, ground)), water = idOf("water_8");

  /** Command. Fills each river column up to its water surface, and clears what grows over the river's banks. */
  const layRivers = (c) => {
    for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) {
      const r = land.riverAt(x, z);
      if (!r) continue;
      const top = land.heightAt(x, z);
      for (let y = top + 1; y <= r.level; y++) c.set(x, y, z, water);
      for (let y = r.level + 1; y <= r.level + CLEAR_HEIGHT; y++) c.set(x, y, z, 0);
    }
  };
  /** Command. Lays each road cell of the column (the path or planks over water), with the trees over it cleared. */
  const layRoads = (c) => {
    for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) {
      const cell = ground.road(x, z);
      if (!cell) continue;
      const h = ground.heightAt(x, z);
      for (let y = h + 1; y <= h + CLEAR_HEIGHT; y++) c.set(x, y, z, 0);
      paintRoadCell(c.set, ground, cell, cell.built);
    }
  };
  /** What each town has built on: the rectangles of its lots and square and the cells of its lanes (the year-100 plan), for the clearing of its building ground. */
  const builtOf = PLAN.towns.map(t => ({t, rects: [...t.lots.map(l => [l.x0, l.z0, l.x1, l.z1]), t.square], cells: [...laneSetOf(t)].map(k => k.split(",").map(Number))}));
  /** Command. Clears trees, flowers and snow over a town's flat ground and the TREE_CLEAR_OUT blocks round it, and over every lot, lane and the square with BUILT_CLEAR blocks round them (the town's building ground, felled long ago). */
  const clearTowns = (c) => {
    const box = [c.x0, c.z0, c.x1, c.z1], near = builtOf.filter(({t}) => c.hits(t.cx - t.reach - BUILT_CLEAR, t.cz - t.reach - BUILT_CLEAR, t.cx + t.reach + BUILT_CLEAR, t.cz + t.reach + BUILT_CLEAR)).map(({rects, cells}) => nearAny(box, BUILT_CLEAR, rects, cells));
    for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) {
      const i = (z - c.z0) * (c.x1 - c.x0 + 1) + x - c.x0;
      if (land.padOut(x, z) >= TREE_CLEAR_OUT && !near.some(m => m[i])) continue;
      const h = land.heightAt(x, z);
      for (let y = h + 1; y <= h + CLEAR_HEIGHT; y++) if (c.get(x, y, z) > 0) c.set(x, y, z, 0);
    }
  };
  return {
    ...base,
    seed: seedString, age: FRONTIER_AGE, frontierPlan: PLAN, frontierGround: ground, frontierLand: land,
    frontierSite: {blocked: siteBlocked(siteLand.buildBlocked, LAND_DATA.sites), wet: siteBlocked(siteLand.wetAt, LAND_DATA.sites), steep: siteSteep(siteLand.steepIn, LAND_DATA.sites)}, // layout.js worldPlan's site: the live plan bends its streets round water and cliffs of the natural ground
    generateColumn(cx, cz) {
      const col = base.generateColumn(cx, cz), c = editColumn(col, cx, cz);
      layRivers(c);
      clearTowns(c);
      layRoads(c);
      const sign = (x, y, z, lines) => { if (x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1) col.spawns.push({kind: "@prop", prop: "sign_text", x, y, z, lines}); };
      for (const t of PLAN.towns) if (c.hits(t.cx - t.reach - t.wall, t.cz - t.reach - t.wall, t.cx + t.reach + t.wall, t.cz + t.reach + t.wall)) { paintTown(c.set, sign, t, ground, c.hits); paintStores(c.set, t); }
      fishing.forEach(s => { if (s && c.hits(s.lake.x - s.lake.r * 1.5, s.lake.z - s.lake.r * 1.5, s.lake.x + s.lake.r * 1.5, s.lake.z + s.lake.r * 1.5)) paintFishing(c.set, s, ground); });
      return col;
    },
  };
}
