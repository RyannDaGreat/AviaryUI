/**
 * Terrain object of the varied Frontier (frontier/world/terrain.js hands the seeds "age:frontier:<sim>:land" here): the game's normal generator (land.js) with, laid over each
 * generated column, the rivers' water, the roads, the clearing of trees where a town or road stands, and the towns themselves (paint.js paintTown, drawn on the flat pads).
 * Runs in the world workers and on the main thread: no DOM, no three.js.
 */
import {CS, colIndex} from "../../../constants.js";
import {FRONTIER_AGE, simOfSeed} from "../age.js";
import {makeGround, paintTown, paintRoadCell, paintFishing, levelLots, idOf} from "../paint.js";
import {fishSite} from "../sites.js";
import {landLakes} from "./fishing.js";
import {createLand, siteBlocked, siteSteep, TREE_CLEAR_OUT} from "./land.js";
import {LAND_DATA} from "./data.js";
import {LAND_PLANS} from "./plan.js";

/** Blocks above the ground cleared of trees, flowers and snow cover where a town, a road or a river bank is laid: the tallest tree (trunk and crown). */
const CLEAR_HEIGHT = 16;
/** Suffix of the seed base that picks the varied land ("age:frontier:v3:land"), and the further suffix that leaves the ground natural under the towns ("age:frontier:v3:land:nopad"). */
export const LAND_SUFFIX = ":land", NOPAD_SUFFIX = ":nopad";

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
 * Query. Terrain of the varied Frontier seed.
 *
 * @param {string} seedString - "age:frontier:<sim>:land" (or "...:land:nopad": the natural ground under the towns, for a planner that cuts its own terraces; paint.js still draws flat lots at y 40)
 * @returns {object} terrain API: everything the normal generator has (profile, surfaceY, biomeAt, lodSample, ...), plus frontierPlan, frontierGround, frontierLand, frontierSite ({blocked}, for layout.js worldPlan) and the column generator with towns, roads and rivers
 */
export function createVariedFrontierTerrain(seedString) {
  const {sim, pads} = landOfBase(seedString.split(":").slice(2).join(":")), PLAN = LAND_PLANS[sim];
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
  /** Command. Clears trees, flowers and snow over a town's flat ground and the TREE_CLEAR_OUT blocks round it. */
  const clearTowns = (c) => {
    for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) {
      if (land.padOut(x, z) >= TREE_CLEAR_OUT) continue;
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
      for (const t of PLAN.towns) if (c.hits(t.cx - t.reach - t.wall, t.cz - t.reach - t.wall, t.cx + t.reach + t.wall, t.cz + t.reach + t.wall)) paintTown(c.set, sign, t, ground, c.hits);
      fishing.forEach(s => { if (s && c.hits(s.lake.x - s.lake.r * 1.5, s.lake.z - s.lake.r * 1.5, s.lake.x + s.lake.r * 1.5, s.lake.z + s.lake.r * 1.5)) paintFishing(c.set, s, ground); });
      return col;
    },
  };
}
