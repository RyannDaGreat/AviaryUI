/**
 * Terrain object of the Frontier demo world: ages/terrainAge.js hands the seed "age:frontier:<base seed>" here. The towns and roads come
 * from plan.js, the year-100 plan of the demo sim (written by `node tests/frontier_world.mjs --write`; the test checks it still
 * matches the sim), so the world workers get it with a static import and never run the sim. Far land comes from `lodPoint` (paint.js farPoint).
 * Runs in the world workers and on the main thread: no DOM, no three.js.
 */
import {makeColumn} from "../../ages/kit.js";
import {FRONTIER_AGE, simOfSeed, modeOfSeed} from "./age.js";
import {makeGround, paintGround, paintTown, paintFishing, farPoint, SIM_BIOME, GROUND_Y, idOf} from "./paint.js";
import {paintTree} from "./woods.js";
import {paintStores} from "./stores.js";
import {makeFarTowns} from "./farland.js";
import {makeCover} from "./cover.js";
import {fishSite} from "./sites.js";
import {PLANS, MODE_PLANS} from "./plan.js";
import {createVariedFrontierTerrain, landOfBase} from "./land/terrain.js";

/** Region id of the world (the finds code uses `id & 255`; the Ages take 1000 and up, Low Tide 1100, the Cinderlands 1130, the Front 1160). */
const REGION_ID = 1190;
/** The surface of the coast lakes (paint.js WATER_Y): where the player stands over water. */
const WATER_SURFACE = GROUND_Y - 1;

/**
 * Query. Terrain of the Frontier seed.
 *
 * @param {string} seedString - "age:frontier:<sim id>": the world is that sim's own year-100 plan (plan.js PLANS), so towns, roads and sim always agree
 * @returns {object} (a seed base ending in ":land" gives the varied land's terrain, land/terrain.js) terrain API: seed, age, frontierPlan, frontierGround, generateColumn(cx, cz), surfaceY, biomeAt, regionAt, regionName, profile, region, islandAt, regions
 */
export function createFrontierTerrain(seedString) {
  const base = seedString.split(":").slice(2).join(":");
  if (landOfBase(base).land) return createVariedFrontierTerrain(seedString);
  return createFrontierTerrainOfPlan(seedString, bakedPlanOf(base));
}

/**
 * Query. The baked plan a seed base draws its world from: the plain plan of its sim (PLANS), or the plan of the start mode it names ("v9~real": MODE_PLANS). Throws for a mode with no baked plan.
 * @param {string} base - the part of "age:frontier:<base>" after the id
 * @example bakedPlanOf("v9").sim // "v9"
 * @example bakedPlanOf("v9~real").sim // "v9" (the plan of a sim run on the ?real=1 settings)
 */
export function bakedPlanOf(base) {
  const mode = modeOfSeed(base);
  if (!mode) return PLANS[simOfSeed(base)];
  if (!MODE_PLANS[base]) throw new Error(`frontier: no baked plan "${base}" (plan.js MODE_PLANS has ${Object.keys(MODE_PLANS).join(", ")}; demosettings.js PLAN_MODES is the table: run tests/frontier_world.mjs --write)`);
  return MODE_PLANS[base];
}

/**
 * Query. Terrain of the flat Frontier for a GIVEN year plan (layout.js worldPlan / flatplan.js flatPlanOf), not one of the written PLANS: how the match harness (match/neartown.js) plays a sim that has no written plan.
 * @param {string} seedString - the seed string the terrain reports @param {object} PLAN - a year plan @returns {object} terrain API, as createFrontierTerrain
 * @example createFrontierTerrainOfPlan("age:frontier:v9", flatPlanOf(sim.snapshot())).frontierPlan.towns.length // 8
 */
export function createFrontierTerrainOfPlan(seedString, PLAN) {
  const ground = makeGround(PLAN), fishing = PLAN.towns.map(t => fishSite(t, ground));
  const biomeId = (x, z) => SIM_BIOME[ground.biomeAt(x, z)];
  const surfaceY = (x, z) => Math.max(ground.heightAt(x, z), ground.waterAt(x, z) ? WATER_SURFACE : 0);
  const regionOf = (x, z) => { const t = ground.nearTown(x, z).town; return {id: REGION_ID + t.id, biome: SIM_BIOME[t.biome], size: t.reach * 2, tier: 0, town: t}; };
  const farTowns = makeFarTowns(PLAN, ground), farOut = {top: 0, ground: 0, rgb: [0, 0, 0], side: [0, 0, 0], water: false, frozen: false, cover: 0};
  const cover = makeCover(PLAN, ground, farTowns); // grass tufts, flowers, dirt and gravel patches and worn dirt (cover.js)
  return {
    seed: seedString, age: FRONTIER_AGE, frontierPlan: PLAN, frontierGround: ground, frontierSite: {blocked: ground.waterAt, wet: ground.waterAt}, // layout.js worldPlan's site: the live plan keeps its lots and lanes off the lakes
    generateColumn(cx, cz) {
      const c = makeColumn(cx, cz);
      paintGround(c, ground, cover);
      const sign = (x, y, z, lines) => { if (x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1) c.spawns.push({kind: "@prop", prop: "sign_text", x, y, z, lines}); };
      for (const t of PLAN.towns) if (c.hits(t.cx - t.reach - t.wall, t.cz - t.reach - t.wall, t.cx + t.reach + t.wall, t.cz + t.reach + t.wall)) { paintTown(c.set, sign, t, ground, c.hits); paintStores(c.set, t); }
      PLAN.towns.forEach((t, i) => { const s = fishing[i]; if (s && c.hits(s.lake.x - s.lake.r * 1.5, s.lake.z - s.lake.r * 1.5, s.lake.x + s.lake.r * 1.5, s.lake.z + s.lake.r * 1.5)) paintFishing(c.set, s, ground); });
      for (const g of ground.groves) if (c.hits(g.x - g.r - 4, g.z - g.r - 4, g.x + g.r + 4, g.z + g.r + 4)) for (const tree of g.trees) paintTree(c.set, tree, "full", ground.heightAt, idOf, false); // the woods of the town (woods.js), all standing: live.js felling follows the sim
      return c.finish();
    },
    surfaceY,
    lodPoint: (x, z, palette) => farPoint(ground, palette, x, z, farTowns, farOut), // the far land (lod/): the ground seen from above
    biomeAt: biomeId,
    regionAt: (x, z) => ({region: regionOf(x, z)}),
    regionName: (r, z) => (typeof r === "object" ? r.town : ground.nearTown(r, z).town).name, // atlas.js passes the region row, others (x, z)
    profile: (x, z) => ({h: surfaceY(x, z), biome: biomeId(x, z)}),
    region: () => 0, // cave region flags: none here
    islandAt: () => null,
    regions: {regionsIn: () => [], shapeAt: () => null}, // the structure planners ask for region anchors: none here
  };
}
