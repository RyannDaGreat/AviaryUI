// Natural ground cover of the flat Frontier (src/game/frontier/world/cover.js): plants and dirt on open ground only, never on what the town draws, a pure function of the
// plan and the fixed seed, worn dirt on the routes people walk, and a bounded cost. No browser.
// Run: node tests/frontier_cover.mjs     Exit code 1 when a check fails.
import {PLANS} from "../src/game/frontier/world/plan.js";
import {makeGround, GROUND_Y, SIM_BIOME, doorOf} from "../src/game/frontier/world/paint.js";
import {makeFarTowns} from "../src/game/frontier/world/farland.js";
import {makeCover, cellsAlong, routesOf, wearOfTown} from "../src/game/frontier/world/cover.js";
import {createAgeTerrain} from "../src/game/ages/terrainAge.js";
import {ageSeed} from "../src/game/ages/catalog.js";
import {ID, blocks} from "../src/game/blocks.js";
import {CS, colIndex} from "../src/game/constants.js";

let failed = 0;
const check = (ok, label, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label, info); };
const GRASSY = ["plains", "forest", "hills"]; // sim biomes whose top block is grass
const MS_PER_COLUMN_LIMIT = 200; // a generous guard against a cost blow-up on a loaded machine (measured: a few ms per column)
const SAMPLE = 60; // cells per side of the probe window

const PLAN = PLANS.v7, ground = makeGround(PLAN), built = makeFarTowns(PLAN, ground), cover = makeCover(PLAN, ground, built), again = makeCover(PLAN, ground, built);
const town = PLAN.towns.reduce((a, b) => (b.pop > a.pop ? b : a)), FLATS = 1;

check(JSON.stringify(cellsAlong([0.5, 0.5], [3.5, 0.5])) === JSON.stringify(["0,0", "1,0", "2,0", "3,0"]), "cellsAlong example");
check(routesOf(town).length >= town.lots.filter(l => l.kind !== "plot").length, "every lot but the plots has a route to the square");

let plants = 0, dirt = 0, differ = 0, onBuilt = 0, solidPlants = 0, tally = new Set();
for (let z = town.cz - SAMPLE; z < town.cz + SAMPLE; z++) for (let x = town.cx - SAMPLE; x < town.cx + SAMPLE; x++) {
  const a = cover.at(x, z, FLATS, ID.grass), b = again.at(x, z, FLATS, ID.grass);
  if (a.top !== b.top || a.plant !== b.plant) differ++;
  if (built.at(x, z) && (a.plant || a.top !== ID.grass)) onBuilt++;
  if (a.plant) { plants++; tally.add(blocks[a.plant].key); if (blocks[a.plant].solid) solidPlants++; }
  if (a.top === ID.dirt) dirt++;
}
check(differ === 0, "two covers of the same plan agree on every cell (a pure function: no flicker)");
check(onBuilt === 0, "nothing grows on a cell the town painter draws on");
check(plants > 100 && tally.size >= 6, `open ground has plants of several kinds (${plants} plants, ${tally.size} kinds)`);
check(solidPlants === 0, "no solid plant (bush, stone) stands inside a town's reach: people walk through");
check(dirt > 0, `dirt shows (${dirt} cells)`);

const wear = wearOfTown(town, (x, z) => !!ground.road(x, z)), routes = routesOf(town);
check(wear.size > 100 && Math.max(...wear.values()) >= 4, `the routes wear cells (${wear.size} cells, busiest on ${Math.max(...wear.values())} routes)`);
const [dx, dz] = doorOf(town.lots.find(l => l.kind === "house")).out, doorWear = [...wear.keys()].some(k => { const [x, z] = k.split(",").map(Number); return Math.abs(x - dx) <= 2 && Math.abs(z - dz) <= 2; });
check(doorWear, "the cells outside a house door are walked");
check(routes.some(r => r.to[0] === town.cx + 0.5 && r.to[1] === town.cz + 0.5), "routes end at the square");

// the generated columns carry exactly what the cover says, and the cost
const terrain = createAgeTerrain(ageSeed("frontier", "v7"));
const t0 = performance.now(); let columns = 0, wrong = 0, checked = 0;
for (let cz = (town.cz - 40) >> 4; cz <= (town.cz + 40) >> 4; cz++) for (let cx = (town.cx - 40) >> 4; cx <= (town.cx + 40) >> 4; cx++) {
  const col = terrain.generateColumn(cx, cz); columns++;
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = cx * CS + x, wz = cz * CS + z;
    if (built.at(wx, wz) || ground.road(wx, wz) || ground.waterAt(wx, wz) || ground.heightAt(wx, wz) !== GROUND_Y || !GRASSY.includes(ground.biomeAt(wx, wz))) continue;
    const want = cover.at(wx, wz, SIM_BIOME[ground.biomeAt(wx, wz)], ID.grass);
    checked++;
    if (col.blocks[colIndex(x, GROUND_Y + 1, z)] !== want.plant || col.blocks[colIndex(x, GROUND_Y, z)] !== want.top) wrong++;
  }
}
const perColumn = (performance.now() - t0) / columns;
check(checked > 1000 && wrong === 0, `the generated columns hold the cover's ground block and plant on ${checked} open cells`, `(${wrong} differ)`);
check(perColumn < MS_PER_COLUMN_LIMIT, `columns around the town generate in ${perColumn.toFixed(1)} ms each`);

console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);

