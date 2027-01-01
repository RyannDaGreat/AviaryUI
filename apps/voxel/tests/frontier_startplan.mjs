// The land a page start is drawn from matches the people it runs (town10, main's order). For each page start (the URL the owner or the public opens): the world seed the demo list makes (demos.js, from location.search),
// the terrain of that seed, the sim the page runs (demoSettingsOf of the same URL, year 100), the live plan of its first state (layout.js worldPlan, fresh ledgers: runtime.js take).
// T1: stale lots = 0 (planstale.js planStaleness: the count the page prints "this world's town plan is stale: N of M lots differ").
// T2: every house of the live plan has a container at its larder cell in the world painted from the BAKED plan (a household's grain goes into that crate; the cell depends on the household as well as the lot).
// T3: every house door of the baked plan has a walkable way to the town square on the painted town (a household walled in by the blocks of its own lot or its neighbours' cannot leave: "no way through the blocks").
// Run: node tests/frontier_startplan.mjs   (a year-100 sim per distinct start: some minutes)   env: STARTS="?sim=v9&real=1|?sim=v7" (| separates URLs) to run fewer
import {blocks, ID} from "../src/game/blocks.js";
import {createAgeTerrain} from "../src/game/ages/terrainAge.js";
import {FRONTIER_DEMOS} from "../src/game/frontier/world/demos.js";
import {createDemoSim, demoSettingsOf} from "../src/game/frontier/world/demosim.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {worldPlan} from "../src/game/frontier/world/layout.js";
import {ledgersOfBaked} from "../src/game/frontier/world/flatplan.js";
import {planStaleness} from "../src/game/frontier/world/planstale.js";
import {paintLot, paintTown, doorOf, GROUND_Y} from "../src/game/frontier/world/paint.js";
import {paintStores} from "../src/game/frontier/world/stores.js";
import {housePlaces} from "../src/game/frontier/world/places.js";
import {findRoute} from "../src/game/frontier/world/walk.js";
import {isMovingPart} from "../src/game/multiblock/define.js";

// The page starts: the public default (v7), the v9 plain demo, the owner's link (?real=1), and the same with a body-only switch off (emergent, actors do not change the sim: one plan).
const LAND_PREFIX = "land:";
const STARTS = (process.env.STARTS ?? `|?sim=v9|?sim=v9&real=1|?sim=v9&real=1&emergent=0&actors=0|${LAND_PREFIX}|${LAND_PREFIX}?sim=v9&real=1`).split("|"); // the varied land: the default (v7) and the owner's link
const SQUARE_GAP = 4; // blocks: a route to the town square may end this near it (the piles and the sign of the square stand on its middle cells)
let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

/**
 * Pure function. A lot's rectangle as a key.
 * @param {{x0: number, z0: number, x1: number, z1: number}} l @returns {string}
 * @example rectKey({x0: 1, z0: 2, x1: 8, z1: 9}) // "1,2,8,9"
 */
const rectKey = l => [l.x0, l.z0, l.x1, l.z1].join();

/**
 * Query. A block world of flat ground plus the houses of the given lots painted on it, as a function (x, y, z) -> block id.
 * @param {object[]} lots @returns {(x: number, y: number, z: number) => number}
 */
function paintedHouses(lots) {
  const map = new Map(), put = (x, y, z, id) => map.set(x + "," + y + "," + z, id);
  for (const lot of lots) paintLot(put, {biome: "plains", name: "T", stock: {}, lots: [lot]}, {...lot, y: undefined});
  return (x, y, z) => map.get(x + "," + y + "," + z) ?? 0;
}

/**
 * Query. The walkable world of one painted town on flat ground (every lot, the lanes, the walls and the stores of the square: what the page draws of it).
 * @param {object} town - a plan town @returns {{getBlock: (x: number, y: number, z: number) => number}}
 */
function paintedTown(town) {
  const map = new Map(), put = (x, y, z, id) => map.set(x + "," + y + "," + z, id), ground = {heightAt: () => GROUND_Y, waterAt: () => false, biomeAt: () => town.biome};
  paintTown(put, () => {}, town, ground, () => true);
  paintStores(put, town);
  return {getBlock: (x, y, z) => map.get(x + "," + y + "," + z) ?? (y <= GROUND_Y ? ID.stone : 0)};
}

/**
 * Query. The page's world for a URL: the terrain of the seed the demo list makes, and what the page's sim says of it at year 100.
 * @param {string} search - location.search @returns {{terrain: object, plan: object, live: object, settings: object}}
 */
function pageStart(search, demoId) {
  globalThis.location = {search};
  const seed = FRONTIER_DEMOS.find(d => d.id === demoId).spec.seed, terrain = createAgeTerrain(seed), plan = terrain.frontierPlan;
  const settings = demoSettingsOf(plan.sim, search), sim = createDemoSim(plan.sim, DEMO.seed, plan.simOptions, settings);
  sim.step(DEMO.years * sim.snapshot().daysPerYear);
  return {seed, terrain, plan, settings, live: worldPlan(sim.snapshot(), plan.paths, terrain.frontierSite, ledgersOfBaked(plan))}; // runtime.js: the first plan of a page load
}

for (const start of STARTS) {
  const land = start.startsWith(LAND_PREFIX), search = land ? start.slice(LAND_PREFIX.length) : start; // "land:?sim=v9&real=1" = the varied land demo (frontier-land)
  const {seed, plan, live, settings} = pageStart(search, land ? "frontier-land" : "frontier"), label = `${start || "(default)"} [${seed}]`, stale = planStaleness(plan, live);
  check(stale.differ === 0, `T1 ${label}: stale lots = ${stale.differ} of ${stale.total} (the page's "town plan is stale" count)`);
  let houses = 0, noCrate = 0, noLot = 0;
  for (const town of live.towns) {
    const bakedHouses = (plan.towns.find(t => t.id === town.id)?.lots ?? []).filter(l => l.kind === "house"), byRect = new Map(bakedHouses.map(l => [rectKey(l), l])), painted = paintedHouses(bakedHouses);
    for (const h of town.lots.filter(l => l.kind === "house")) {
      houses++;
      const f = housePlaces({...h, y: undefined}).food, cell = [Math.floor(f.x), Math.floor(f.y), Math.floor(f.z)];
      if (!byRect.has(rectKey(h))) noLot++;
      else if (!blocks[painted(...cell)]?.container) noCrate++;
    }
  }
  check(noCrate === 0 && noLot === 0, `T2 ${label}: ${houses} houses of the live plan; ${noLot} have no baked lot of their rectangle, ${noCrate} have no container at their larder cell in the baked world`);
  if (land) continue; // T3 paints the flat town; the varied land levels each lot (paint.js levelLots) and is judged by tests/frontier_land.mjs
  let doors = 0, walled = 0;
  const shut = [];
  for (const town of plan.towns) {
    const world = paintedTown(town), isDoor = (x, y, z) => isMovingPart(world.getBlock(x, y, z));
    for (const lot of town.lots.filter(l => l.kind === "house")) {
      doors++;
      const {out} = doorOf(lot), r = findRoute(world, {x: out[0] + 0.5, y: GROUND_Y + 1, z: out[1] + 0.5}, [town.cx + 0.5, town.cz + 0.5], {doorAt: isDoor, margin: town.reach}), end = r.points.at(-1) ?? [out[0], 0, out[1]];
      if (!(r.complete || Math.hypot(end[0] - town.cx, end[2] - town.cz) <= SQUARE_GAP)) { walled++; shut.push(`town ${town.id} house ${lot.x0},${lot.z0} (${lot.home?.people?.length ?? 0} people)`); }
    }
  }
  check(walled === 0, `T3 ${label}: ${doors} house doors; ${walled} have no way to the town square${walled ? ": " + shut.slice(0, 8).join("; ") : ""}`);
}
if (failed) process.exit(1);
console.log("all start-plan checks pass");
