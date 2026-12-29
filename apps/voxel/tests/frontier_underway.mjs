// Block-by-block construction of the Frontier demo (src/game/frontier/world/underway.js): at pct percent of a project's labor exactly floor(total * pct / 100) blocks of the finished
// model stand, in laying order; scaffolding only while the exterior is laid and only as high as needed; nothing floats at any percent. Run: cd apps/voxel && node tests/frontier_underway.mjs
import {modelOf, paintUnderway, placedAt, scaffoldStage, siteOf, standCell, finishedKind, nearSupportFirst} from "../src/game/frontier/world/underway.js";
import {paintLot, GROUND_Y} from "../src/game/frontier/world/paint.js";
import {checkPainted, describe} from "../src/game/frontier/world/sanity.js";
import {percentsOf, lotKinds} from "../src/game/frontier/world/layout.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const LOT = {x0: 100, z0: 100, x1: 106, z1: 106, face: "s"}, BIOMES = ["plains", "forest", "hills", "desert", "snow", "coast"];
const NAMES = ["house", "tavern", "library", "smith", "baker", "farmer", "sawyer", "mill"];
const PERCENTS = [0, 1, 2, 5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 98, 99];
const painted = (town, name, pct) => { const map = new Map(); paintUnderway((x, y, z, id) => map.set(`${x},${y},${z}`, id), town, LOT, name, pct); return map; };

check(placedAt(400, 37) === 148 && placedAt(400, 0) === 0 && placedAt(234, 99) === 231, "placedAt: floor(total * pct / 100)");
check(finishedKind("smith") === "workplace:smith" && finishedKind("tavern") === "venue:tavern" && finishedKind("mill") === "house", "a project name finishes as a lot kind");
check(scaffoldStage(1, "walls") === 0 && scaffoldStage(3, "walls") === 1 && scaffoldStage(4, "roof") === 2 && scaffoldStage(6, "roof") === 3 && scaffoldStage(7, "fittings") === 0 && scaffoldStage(7, undefined) === 0, "scaffoldStage follows the height of the work and comes down for the fittings");
check(JSON.stringify(standCell({x0: 0, z0: 0, x1: 6, z1: 6}, 3, 6)) === "[3,7]" && JSON.stringify(standCell({x0: 0, z0: 0, x1: 6, z1: 6}, 0, 2)) === "[-1,2]", "a builder stands in the margin on the side nearest the block");
check(JSON.stringify(nearSupportFirst([[1, GROUND_Y + 4, 0, 5], [0, GROUND_Y + 4, 0, 5]], new Set([`0,${GROUND_Y + 3},0`])).map(b => b[0])) === "[0,1]", "a slab row is laid from its supported end inwards");
check(JSON.stringify(percentsOf({underway: ["house", "baker"], progress: [{kind: "house", name: "house", daysDone: 3, daysTotal: 8}, {kind: "workplace", name: "baker", daysDone: 0, daysTotal: 8}]})) === "[37,0]" && JSON.stringify(percentsOf({underway: ["house"]})) === "[0]", "percentsOf: share of labor done, 0 without work or without progress");
check(lotKinds({houses: 0, ruinedHouses: 0, workplaces: {}, ruinedWorkplaces: {}, venue: null, venueRuined: false, library: false, rings: 0, plotCap: 0, underway: ["house"], progress: [{kind: "house", name: "house", daysDone: 3, daysTotal: 8}]})[0] === "underway:house:37", "the lot kind carries the percent");

// ---------- every kind, biome and percent ----------
let sites = 0, problems = 0, notMonotone = 0, notExact = 0, scaffoldLate = 0, scaffoldWrong = 0;
for (const biome of BIOMES) for (const name of NAMES) {
  const town = {biome}, model = modelOf(town, LOT, name), total = model.blocks.length;
  let previous = null;
  for (const pct of PERCENTS) {
    sites++;
    const map = painted(town, name, pct), k = placedAt(total, pct), bad = checkPainted(put => paintUnderway(put, town, LOT, name, pct));
    if (bad.length) { problems++; if (problems <= 5) console.log("  ", biome, name, pct, bad.slice(0, 3).map(describe).join("; ")); }
    const standing = model.blocks.slice(0, k).every(([x, y, z, id]) => map.get(`${x},${y},${z}`) === id);
    if (!standing) notExact++;
    if (previous && previous.k > k) notMonotone++;
    if (previous && previous.map) for (const [x, y, z, id] of model.blocks.slice(0, previous.k)) if (map.get(`${x},${y},${z}`) !== id) notMonotone++;
    const extra = map.size - k, wants = pct > 0 && scaffoldStage(model.tops[k], model.phases[k]) > 0;
    if (pct > 0 && !wants && model.phases[k] !== undefined && ["fittings", "loose"].includes(model.phases[k]) && extra > 0) scaffoldLate++;
    if (wants && extra < 4) scaffoldWrong++;
    previous = {k, map};
  }
}
check(problems === 0, `nothing floats or overhangs at any of ${sites} stages (${BIOMES.length} biomes x ${NAMES.length} kinds x ${PERCENTS.length} percents), ${problems} problems`);
check(notExact === 0, "at every percent the first floor(total * pct / 100) blocks of the model stand, exactly");
check(notMonotone === 0, "a building only ever gains blocks as the labor done grows (what stood at 5 percent stands at 10)");
check(scaffoldLate === 0, "the scaffolding is down once only fittings are left");
check(scaffoldWrong === 0, "scaffolding stands where the work is above the builders' reach");

// ---------- a house in detail ----------
{ const town = {biome: "plains"}, model = modelOf(town, LOT, "house"), total = model.blocks.length;
  const at37 = painted(town, "house", 37), site = siteOf(town, LOT, "house", 37);
  check(site.placed === placedAt(total, 37) && Math.abs(site.placed / total - 0.37) < 1 / total + 1e-9, `37 percent of a house is ${site.placed} of ${total} blocks (${(100 * site.placed / total).toFixed(1)} percent)`);
  check(site.next !== null && JSON.stringify(site.next) === JSON.stringify(model.blocks[site.placed].slice(0, 3)), `the work face is the next block of the model: ${JSON.stringify(site.next)} (${site.phase}), a builder stands at ${JSON.stringify(site.stand)} height ${site.standY - GROUND_Y} over the floor`);
  check(painted(town, "house", 0).size > 0 && siteOf(town, LOT, "house", 0).placed === 0, "pct 0 is a staked site: stakes, rope and a plank stack, no building block");
  check(JSON.stringify([...painted(town, "house", 37)]) === JSON.stringify([...at37]), "the same percent paints the same blocks (computed from the number, not replayed)");
  const phases = [...new Set(model.phases)];
  check(phases.join() === "footing,frame,walls,roof,openings,fittings", `a house is laid in the order ${phases.join(" > ")}`);
  const full = new Map(); paintLot((x, y, z, id) => full.set(`${x},${y},${z}`, id), town, {...LOT, kind: "house"});
  const done = model.blocks.every(([x, y, z, id]) => full.get(`${x},${y},${z}`) === id);
  check(done, "every block of the model is a block of the finished house");
}
console.log(failed ? `${failed} FAILED` : "all frontier underway checks pass");
process.exit(failed ? 1 : 0);
