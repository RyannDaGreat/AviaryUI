// The varied Frontier's map data (src/game/frontier/world/land/): sites, rivers, road paths and the year-100 plan of each sim, from the natural ground of land.js.
// Run: node tests/frontier_land.mjs          (check: the written files match what the maker makes now, and the map is sound)
//      node tests/frontier_land.mjs --write  (regenerate land/data.js and land/plan.js)
import {writeFileSync} from "node:fs";
import {createDemoSim, demoSettingsOf, PLAN_MODES} from "../src/game/frontier/world/demosim.js";
import {DEMO, SIM_CHOICES} from "../src/game/frontier/world/age.js";
import {worldPlan, MAP_SCALE} from "../src/game/frontier/world/layout.js";
import {roadLine} from "../src/game/frontier/world/travel.js";
import {ROAD_STOP} from "../src/game/frontier/world/paint.js";
import {createLand, siteBlocked, siteSteep, BUILD_RELIEF, LAND, PAD_REACH, RIVER} from "../src/game/frontier/world/land/land.js";
import {HALF_MAX, naturalLand, pickSites, makeRivers, routeRoads, footprintOf} from "../src/game/frontier/world/land/gen.js";
import {nearestLine} from "../src/game/frontier/world/land/geometry.js";

/** Radius of the land that gives a site its richness (the land the town works), the food floor of every site, and the clear margin between a town and a river. */
const SITE_R = 60, FOOD_FLOOR = 0.65;
const DATA_FILE = new URL("../src/game/frontier/world/land/data.js", import.meta.url), PLAN_FILE = new URL("../src/game/frontier/world/land/plan.js", import.meta.url);
let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const r2 = v => Math.round(v * 100) / 100;

/** Pure function. The sim's site richness from the land's: every value 0..1, and the larger of fertile and fish raised to FOOD_FLOOR (the sim's rule: every site can feed a small town). */
function simRes(res) {
  const out = Object.fromEntries(Object.entries(res).map(([k, v]) => [k, r2(v)]));
  const food = out.fertile >= out.fish ? "fertile" : "fish";
  out[food] = Math.max(out[food], FOOD_FLOOR);
  return out;
}

const t0 = performance.now();
/** Blocks kept between a town footprint and a river: the pad grading, and the river bank and half width. */
const RIVER_MARGIN_BLOCKS = PAD_REACH + RIVER.bank + HALF_MAX; // a river stays out of the pad grading (where land.js hides it) and keeps its bank clear
/**
 * The sims whose towns keep the rivers out (pass 1). Fixed at the four sims that existed when the rivers were made, so adding a sim to SIM_CHOICES (v9) does not move the rivers,
 * the sites or any older sim's plan (byte-equal). A later sim's towns stand on the land that results; the reach test and frontier_land's soundness checks judge them.
 */
const KEEP_OUT_SIMS = ["v3", "v6", "v7", "v8"];
/** Query. Runs the given sims (default: every sim of the demo) to the demo year on these sites and returns the plans (roads straight until routed). */
function plansOn(simSites, land, site = {}, ids = SIM_CHOICES) {
  const out = {};
  for (const id of ids) out[id] = planOn(id, simSites, land, site);
  return out;
}
/** Query. The year-100 plan of one sim on these sites, run on the given demo settings (default: the plain demo). */
function planOn(id, simSites, land, site, settings) {
  const sim = createDemoSim(id, DEMO.seed, {sites: simSites}, settings);
  sim.step(DEMO.years * sim.snapshot().daysPerYear);
  const snap = sim.snapshot(), paths = land ? routeRoads(land, snap.edges, worldPlan(snap).towns) : null; // the road routes run between the sites, whatever the streets do
  return {sim: id, ...JSON.parse(JSON.stringify(worldPlan(snap, paths, site))), paths, simOptions: {sites: simSites}};
}
const toSim = (sites) => sites.map(s => ({x: Math.round(s.x / MAP_SCALE), z: Math.round(s.z / MAP_SCALE), biome: s.biome, res: s.res}));
const nat = naturalLand(), picked = pickSites(nat);
const sites0 = picked.map(s => ({id: s.id, x: s.x, z: s.z, y: s.y, biome: nat.simBiomeOver(s.x, s.z, SITE_R), res: simRes(nat.resourcesAround(s.x, s.z, SITE_R))}));
// pass 1: the towns as they grow on the natural richness; their footprints are where rivers may not run
const first = plansOn(toSim(sites0), null, {blocked: siteBlocked(nat.buildBlocked, sites0), wet: siteBlocked(nat.wetAt, sites0), steep: siteSteep(nat.steepIn, sites0)}, KEEP_OUT_SIMS), keepOut = footprintOf(Object.values(first).flatMap(p => p.towns), RIVER_MARGIN_BLOCKS);
const rivers = makeRivers(nat, keepOut), land = createLand({rivers});
const sites = sites0.map(s => ({...s, biome: land.simBiomeOver(s.x, s.z, SITE_R), res: simRes(land.resourcesAround(s.x, s.z, SITE_R))}));
console.log(`sites and rivers: ${(performance.now() - t0).toFixed(0)} ms`);
const plans = plansOn(toSim(sites), land, {blocked: siteBlocked(land.buildBlocked, sites), wet: siteBlocked(land.wetAt, sites), steep: siteSteep(land.steepIn, sites)});
const landSite = {blocked: siteBlocked(land.buildBlocked, sites), wet: siteBlocked(land.wetAt, sites), steep: siteSteep(land.steepIn, sites)};
const modePlans = {}; // the start modes of demosettings.js PLAN_MODES (the one table), on the same sites and rivers: key = the seed base the page draws from ("v9~real")
for (const [id, modes] of Object.entries(PLAN_MODES)) for (const [mode, query] of Object.entries(modes)) modePlans[`${id}~${mode}`] = planOn(id, toSim(sites), land, landSite, demoSettingsOf(id, query));
console.log(`sims, roads: ${(performance.now() - t0).toFixed(0)} ms`);
const data = {seed: LAND.seed, sites, rivers};
const dataText = `// GENERATED by tests/frontier_land.mjs --write: town sites, rivers of the varied Frontier land (land/gen.js). Do not edit.\nexport const LAND_DATA = ${JSON.stringify(data)};\n`;
const planText = `// GENERATED by tests/frontier_land.mjs --write: the year-${DEMO.years} plan (layout.js worldPlan with routed road paths) of each sim on the varied land; LAND_MODE_PLANS: the plan of each start mode of demosettings.js PLAN_MODES on the same land. Do not edit.\nexport const LAND_PLANS = ${JSON.stringify(plans)};\nexport const LAND_MODE_PLANS = ${JSON.stringify(modePlans)};\n`;
if (process.argv.includes("--write")) { writeFileSync(DATA_FILE, dataText); writeFileSync(PLAN_FILE, planText); console.log("wrote", DATA_FILE.pathname, PLAN_FILE.pathname); }
else {
  const {readFileSync} = await import("node:fs");
  check(readFileSync(DATA_FILE, "utf8") === dataText, "land/data.js matches the maker (run --write after a change)");
  check(readFileSync(PLAN_FILE, "utf8") === planText, "land/plan.js matches the maker and the sims");
}

// soundness
for (const id of SIM_CHOICES) {
  const plan = plans[id], living = plan.towns.length;
  check(living >= 2, `sim ${id}: ${living} towns on the land`);
  for (const t of plan.towns) {
    const inside = footprintOf([t], 0), wet = rivers.some(r => r.pts.some(([x, z]) => inside(x, z)));
    check(!wet, `sim ${id}: ${t.name} (${t.biome}) has no river through its lots`);
    check(Math.abs(land.heightAt(t.cx, t.cz) - 40) <= 12 && !land.isWater(t.cx, t.cz), `sim ${id}: ${t.name} stands on dry ground near the town level (y ${land.heightAt(t.cx, t.cz)})`);
  }
  check(plan.roads.every(r => r.segs.length > 0), `sim ${id}: every road has segments`);
  const lone = plan.roads.filter(r => { try { roadLine(r, r.a, plan.towns, ROAD_STOP); return false; } catch { return true; } }); // travel.js throws for a road wholly inside the reach of its towns
  check(lone.length === 0, `sim ${id}: every road has a stretch outside both towns' reach (${lone.map(r => r.a + "-" + r.b).join(" ")})`);
}
check(rivers.length >= 2, `${rivers.length} rivers`);
check(rivers.every(r => r.pts.every((p, i) => i === 0 || p[2] <= r.pts[i - 1][2])), "no river runs uphill");
// the land and its columns
const {createAgeTerrain} = await import("../src/game/ages/terrainAge.js"), {ageSeed} = await import("../src/game/ages/catalog.js");
const {landOfBase} = await import("../src/game/frontier/world/land/terrain.js"), {CS, colIndex} = await import("../src/game/constants.js"), {idOf} = await import("../src/game/frontier/world/paint.js");
const {STORE_OF, STATIONS_OF} = await import("../src/game/frontier/world/stores.js"), STORE_BLOCKS = new Set([...Object.values(STORE_OF), ...Object.values(STATIONS_OF).flatMap(Object.keys)].map(idOf)); // the chest and stations of a workplace stand on the margin corner a lot probe looks at (stores.js STORE_SIDE)
const {TOWN_Y, riverHeight, padHeight} = await import("../src/game/frontier/world/land/land.js"), {landStart} = await import("../src/game/frontier/world/land/start.js");
check(JSON.stringify([landOfBase("v6:land"), landOfBase("v6:land:nopad"), landOfBase("v6")]) === JSON.stringify([{land: true, sim: "v6", pads: true}, {land: true, sim: "v6", pads: false}, {land: false, sim: "v6", pads: true}]), "landOfBase reads the seed base");
check(padHeight(55, -3).h === TOWN_Y + 0.5 && padHeight(55, PAD_REACH).h === 55, "a pad is flat inside and gone at PAD_REACH");
check(riverHeight(45, 0, 40, 3).h < 40 && riverHeight(45, 40, 40, 3).h === 45, "a river cuts its channel under its water and leaves far ground alone");
const T = createAgeTerrain(ageSeed("frontier", "v3:land")), plan = T.frontierPlan, L = T.frontierLand, colAt = (x, z) => ({col: T.generateColumn(Math.floor(x / CS), Math.floor(z / CS)), x0: Math.floor(x / CS) * CS, z0: Math.floor(z / CS) * CS});
const blockAt = (x, y, z) => { const {col, x0, z0} = colAt(x, z); return col.blocks[colIndex(x - x0, y, z - z0)]; };
check(T.frontierPlan === plan && T.age.id === "frontier" && T.frontierGround.heightAt(plan.towns[0].cx, plan.towns[0].cz) === TOWN_Y, "the varied seed gets the varied terrain, with the town on its pad");
for (const t of plan.towns) {
  const squareFlat = []; for (let z = t.square[1]; z <= t.square[3]; z++) for (let x = t.square[0]; x <= t.square[2]; x++) squareFlat.push([x, z]);
  check(squareFlat.every(([x, z]) => L.heightAt(x, z) === TOWN_Y && !L.isWater(x, z)), `${t.name}: the ground under the square is flat at y ${TOWN_Y} and dry`);
  // a lot stands at its own level: the corner of its margin is ground at lot.y with air (or its own chest or station) over it (the pad is the square only; paint.js levelLots, paintLot's footing) ; a building under way may have a scaffold standard (scaffold.js ringOf) on that corner, and a free plot is open ground with no footing (paint.js paintLot returns for a plot): on a slope its corner lies below lot.y
  check(t.lots.every(l => typeof l.y === "number" && blockAt(l.x0 - 1, l.y, l.z0 - 1) !== 0 && (blockAt(l.x0 - 1, l.y + 1, l.z0 - 1) === 0 || STORE_BLOCKS.has(blockAt(l.x0 - 1, l.y + 1, l.z0 - 1)) || l.kind.startsWith("underway:"))), `${t.name}: every lot stands on ground at its own level, ${t.lots.filter(l => l.y !== TOWN_Y).length} of ${t.lots.length} not at y ${TOWN_Y}`);
  const squareCells = []; for (let z = t.square[1]; z <= t.square[3]; z++) for (let x = t.square[0]; x <= t.square[2]; x++) squareCells.push(blockAt(x, TOWN_Y, z));
  check(squareCells.filter(b => b === idOf("flagstone")).length > squareCells.length / 2, `${t.name}: the square is paved on the pad (a lane or a road may cross a corner)`);
}
const river = rivers[0], mid = river.pts[Math.floor(river.pts.length / 2)], rx = Math.round(mid[0]), rz = Math.round(mid[1]);
check(L.waterAt(rx, rz)?.kind === "river" && blockAt(rx, L.waterAt(rx, rz).surface, rz) === idOf("water_8"), "a river column holds water up to its level");
const builtSeg = plan.roads.flatMap(r => r.segs).find(g => g.built && !!T.frontierGround.road(Math.round((g.x0 + g.x1) / 2), Math.round((g.z0 + g.z1) / 2)) /* the middle of a bent stretch can miss the road's cells by one */ && !L.isWater(Math.round((g.x0 + g.x1) / 2), Math.round((g.z0 + g.z1) / 2)) && T.frontierGround.nearTown(Math.round((g.x0 + g.x1) / 2), Math.round((g.z0 + g.z1) / 2)).out > 0), gx = Math.round((builtSeg.x0 + builtSeg.x1) / 2), gz = Math.round((builtSeg.z0 + builtSeg.z1) / 2), cell = T.frontierGround.road(gx, gz);
check(!!cell && cell.built && blockAt(gx, T.frontierGround.heightAt(gx, gz), gz) === idOf("path"), "the middle of a built road stretch is a path block on the ground");
const d1 = createAgeTerrain(ageSeed("frontier", "v3:land")), a = colAt(plan.towns[1].cx, plan.towns[1].cz).col.blocks, b = d1.generateColumn(Math.floor(plan.towns[1].cx / CS), Math.floor(plan.towns[1].cz / CS)).blocks;
check(a.length === b.length && a.every((v, i) => v === b[i]), "determinism: a second terrain makes the same column");
const nopad = createAgeTerrain(ageSeed("frontier", "v3:land:nopad")).frontierLand, lotMid = l => [(l.x0 + l.x1) >> 1, (l.z0 + l.z1) >> 1];
const unevenLots = plan.towns.flatMap(t => t.lots).filter(l => nopad.heightAt(...lotMid(l)) !== TOWN_Y), farLots = plan.towns.flatMap(t => t.lots).filter(l => L.padOut(...lotMid(l)) >= PAD_REACH);
check(unevenLots.length > 0 && farLots.length > 0 && farLots.every(l => L.heightAt(...lotMid(l)) === nopad.heightAt(...lotMid(l))), `the pad is the square only: ${farLots.length} lots lie past its grading on the natural ground (${unevenLots.length} lots are not at y ${TOWN_Y} on it)`);
// fishing at the natural water (land/fishing.js): each town's lake record, its shore spots on dry ground facing water, and the jetty painted at the water's own height
const {fishSite} = await import("../src/game/frontier/world/sites.js"), G = T.frontierGround, fishers = plan.towns.filter(t => G.lakes.some(l => l.town === t.id));
check(fishers.length >= plan.towns.length - 1, `${fishers.length} of ${plan.towns.length} towns have fishable water (${plan.towns.filter(t => !fishers.includes(t)).map(t => t.name).join(", ") || "none lack it"})`);
for (const t of fishers) {
  const s = fishSite(t, G), lake = s.lake;
  check(s.spots.every(p => !G.waterAt(Math.floor(p.stand[0]), Math.floor(p.stand[1])) && G.waterAt(Math.floor(p.target[0]), Math.floor(p.target[1]))), `${t.name}: every angler stands on dry ground and casts onto water`);
  const [jx, jz] = s.jetty[0];
  check(blockAt(jx, lake.level, jz) === idOf("oak_planks"), `${t.name}: the jetty planks lie at the shore height ${lake.level}`);
  check(!G.waterAt(...s.bait.cells[0]) && Math.abs(G.heightAt(...s.bait.cells[0]) - lake.level) <= 1, `${t.name}: the bait patch is dry and within a block of the shore height`);
}
check(landStart("v3").spawn[1] === TOWN_Y + 1 && !L.isWater(Math.floor(landStart("v3").spawn[0]), Math.floor(landStart("v3").spawn[2])), "the player arrives on a pad");
// nothing the plan builds stands in water: no building lot of any sim on the varied land has a cell under water, no lane of the flat Frontier does, and a lane of the varied land that has to run
// over water (a town hemmed in by it: the layout ends a street at water and runs on only when no other street has room) is a plank walk at the water's level, as every road over water is
{
  const {laneCells} = await import("../src/game/frontier/world/streets.js"), {makeGround} = await import("../src/game/frontier/world/paint.js"), {PLANS} = await import("../src/game/frontier/world/plan.js");
  const wetLaneCells = (plan, ground) => plan.towns.flatMap(t => (t.lanes ?? []).flatMap(ln => laneCells(ln, ln.from, ln.to).filter(([x, z]) => ground.waterAt(x, z))));
  // every lot, plots and fields too: a plot is where a house gets built, a field is crops; all eight plans have none under water today
  const {LAND_DATA} = await import("../src/game/frontier/world/land/data.js"), natural = createLand({rivers: LAND_DATA.rivers}); // the ground the layout judged (no town pads: the pads are made from the plan)
  const wetLots = (plan, ground) => plan.towns.flatMap(t => t.lots.filter(l => { for (let x = l.x0; x <= l.x1; x++) for (let z = l.z0; z <= l.z1; z++) if (ground.waterAt(x, z)) return true; return false; }));
  for (const id of SIM_CHOICES) {
    const T = createAgeTerrain(ageSeed("frontier", id + ":land")), G = T.frontierGround, plan = T.frontierPlan, wetLand = wetLots(plan, G), wetFlat = wetLots(PLANS[id], makeGround(PLANS[id]));
    check(wetLand.length === 0, `${id} Varied Land: ${wetLand.length} lots (houses, workshops, venues, ruins, buildings under way, staked plots, fields) with a cell under water`);
    const steepLots = plan.towns.flatMap(t => t.lots.filter(l => !/^ruin|^workplace:(miner|quarrier)$/.test(l.kind) /* a pit heap may stand on rough ground: streets.js heap sizes carry slope:true, a mine or a quarry is cut into a hill */ && natural.steepIn(l.x0 - 1, l.z0 - 1, l.x1 + 1, l.z1 + 1))); // a lot and its margin: the pad the house stands on is cut and filled out of this. The graded pad edge of a town can add a block or two where the layout cannot see (its pads come from the plan), so the test holds the natural ground, not the pad
    check(steepLots.length === 0, `${id} Varied Land: ${steepLots.length} lots on ground that rises and falls more than ${BUILD_RELIEF} blocks (cut into a terrace with earth walls round the house)`);
    check(wetFlat.length === 0, `${id} flat Frontier: ${wetFlat.length} lots (houses, workshops, venues, ruins, buildings under way, staked plots, fields) with a cell under water`);
    const flatLanes = wetLaneCells(PLANS[id], makeGround(PLANS[id]));
    check(flatLanes.length === 0, `${id} flat Frontier: ${flatLanes.length} lane cells under water`);
    const wet = wetLaneCells(plan, G), planks = wet.filter(([x, z]) => { const x0 = Math.floor(x / CS) * CS, z0 = Math.floor(z / CS) * CS; return T.generateColumn(Math.floor(x / CS), Math.floor(z / CS)).blocks[colIndex(x - x0, G.waterY(x, z), z - z0)] === idOf("oak_planks"); }).length;
    check(planks === wet.length, `${id} Varied Land: ${wet.length} lane cells over water, ${planks} of them plank`);
  }
}
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
