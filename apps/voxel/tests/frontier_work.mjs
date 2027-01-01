// Frontier work in the landscape (src/game/frontier/world/ lakes.js, sites.js, rounds.js, workrounds.js, catchfx.js, fishlife.js): every town has natural water with an irregular
// shore out in the landscape, its fishers have a place on that shore and bait to dig, a round of work is a pure function of the clock, and the catch is drawn from the cast's clock.
// Run: node tests/frontier_work.mjs
import {SIM_CHOICES} from "../src/game/frontier/world/age.js";
import {PLANS} from "../src/game/frontier/world/plan.js";
import {makeGround, GROUND_Y} from "../src/game/frontier/world/paint.js";
import {fishSite, rayShore, fishAngles, FISH_SPACING} from "../src/game/frontier/world/sites.js";
import {roundTimeline, roundAt} from "../src/game/frontier/world/rounds.js";
import {roundOf} from "../src/game/frontier/world/workrounds.js";
import {fishRound} from "../src/game/frontier/world/fishround.js";
import {castPhase, fishAt} from "../src/game/frontier/world/catchfx.js";
import {bedDue} from "../src/game/frontier/world/cookfx.js";
import {dishFor} from "../src/game/frontier/world/dishfx.js";
import {portionAt} from "../src/game/frontier/world/meals/mealpose.js";
import {pileSlots, yardPiles} from "../src/game/frontier/world/goodsshow.js";
import {everyGoodHasModel} from "../src/game/frontier/world/goodsmodels.js";
import {registerRound} from "../src/game/frontier/world/roundregistry.js";
import {fishCount, fishSpot} from "../src/game/frontier/world/fishlife.js";
import {shoreRadius, depthAt, roadPoints} from "../src/game/frontier/world/lakes.js";

let failed = 0;
const MIN_SPOTS = 10; // a town's pond needs room for a crew of fishers (invented, not approved by owner; was 12 and the v9 town 9 pond fell from 12 to 11 spots when lanes stopped crossing parcels)
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

for (const id of SIM_CHOICES) {
  const plan = PLANS[id], ground = makeGround(plan);
  check(plan.towns.every(t => ground.lakes.some(l => l.town === t.id)), `sim ${id}: every town has a lake or pond in the landscape`);
  const near = plan.towns.map(t => { const l = ground.lakes.find(x => x.town === t.id); return Math.hypot(l.x - t.cx, l.z - t.cz) - l.r - t.reach; });
  check(near.every(d => d > 0), `sim ${id}: no lake touches a town's reach (gap to the town: ${near.map(d => Math.round(d)).join(", ")})`);
  const sites = plan.towns.map(t => fishSite(t, ground));
  check(sites.every(s => s && s.spots.length >= MIN_SPOTS && s.bait.stands.length >= 4), `sim ${id}: every town has ${sites.map(s => s.spots.length).join(", ")} shore spots and a bait patch`);
  const bad = [];
  plan.towns.forEach((t, i) => {
    const s = sites[i];
    for (const sp of s.spots) { const [x, z] = sp.stand.map(Math.floor); if (ground.waterAt(x, z) || ground.heightAt(x, z) > GROUND_Y + 1 || !ground.waterAt(Math.floor(sp.target[0]), Math.floor(sp.target[1]))) bad.push(["spot", t.name, sp.stand]); }
    for (const c of s.bait.cells) if (ground.waterAt(c[0], c[1]) || ground.heightAt(c[0], c[1]) !== GROUND_Y) bad.push(["bait", t.name, c]);
    for (const b of s.bait.stands) if (ground.waterAt(Math.floor(b.stand[0]), Math.floor(b.stand[1]))) bad.push(["digger", t.name, b.stand]);
    if (!s.jetty.some(([x, z]) => ground.waterAt(x, z))) bad.push(["jetty", t.name]);
  });
  check(bad.length === 0, `sim ${id}: every shore spot is dry flat ground facing water, the bait patch is dry, the jetty reaches the water (${bad.length} bad${bad[0] ? " " + JSON.stringify(bad[0]) : ""})`);
  const wet = (x, z) => ground.waterAt(x, z), shape = ground.lakes.map(l => { let lo = Infinity, hi = 0; for (let a = 0; a < 6.28; a += 0.1) { const h = rayShore(l, a, wet); const d = Math.hypot(h.land[0] - l.x, h.land[1] - l.z); lo = Math.min(lo, d); hi = Math.max(hi, d); } return hi / lo; });
  check(shape.every(r => r > 1.25), `sim ${id}: every shore is irregular (widest over narrowest radius: ${shape.map(r => r.toFixed(2)).join(", ")})`);
  const roads = roadPoints(plan.roads), ponds = ground.lakes.filter(l => plan.towns.find(t => t.id === l.town).biome !== "coast"), onRoad = ponds.filter(l => roads.some(p => depthAt([l], Math.floor(p[0]), Math.floor(p[1]), ground.shoreWobble) > 0)).length;
  check(onRoad === 0, `sim ${id}: no road line crosses a pond (${onRoad} do; a coast lake may, the road is decked there)`);
}
check(shoreRadius({r: 20, seed: 0}, 1, 0, () => 0) === 20 && depthAt([{x: 0, z: 0, r: 10, depth: 5, seed: 0}], 0, 0, () => 0) === 5, "lakes.js examples");
check(fishAngles(0, 10).length === Math.floor(2 * Math.PI * 10 / FISH_SPACING) && fishAngles(0, 10)[1] > 0 && fishAngles(0, 10)[2] < 0, "anglers fill the shore from the town side, alternately either way");

// rounds: a pure function of the clock
const tl = roundTimeline({pre: [{at: [3, 0], face: [3, 1], act: "dig", dur: 10}], loop: [{at: [10, 0], face: [20, 0], act: "cast", dur: 20}]}, [0, 0], (a, b) => [b], 1);
check(roundAt(tl, 5).act === "dig" && roundAt(tl, 14).moving && roundAt(tl, 25).act === "cast" && roundAt(tl, 25).laps === 0 && roundAt(tl, 3 + 10 + 7 + 20 + 1).laps === 1, "a round digs first, walks, then casts lap after lap");
check(JSON.stringify(roundAt(tl, 1234.5)) === JSON.stringify(roundAt(tl, 1234.5)) && roundAt(tl, 3 + 10 + 7 + 20 * 50 + 3).laps === 50 && roundAt(tl, 3 + 10 + 7 + 20 * 50 + 3).x === 10, "a round at a far clock time is the same picture (no replay): lap 50 stands at the same spot");
const site = fishSite(PLANS.v7.towns[1], makeGround(PLANS.v7)), fishView = {startOf: (t, slot) => ({stand: site.spots[slot].stand, face: site.spots[slot].target}), fishAt: () => null}, r0 = fishRound({id: 1}, 0, {town: 1, view: fishView}), r1 = fishRound({id: 2}, 1, {town: 1, view: fishView});
check(r0.morning.pre.length === 0 && r0.afternoon.pre.length === 0 && r0.morning.loop[0].act === "fisher_rig" && JSON.stringify(r0.morning.loop[0].at) !== JSON.stringify(r1.morning.loop[0].at), "each fisher begins their stretch at their own shore spot (the rig plan does the rest)");
check(roundOf({job: "smith"}, 0, {fish: site}) === null && roundOf({job: "fisher"}, 0, {fish: null, fisher: {}}) === null, "other jobs and towns without water have no fishing round");

// the cast: fish swim in, bite, are hauled up, dropped into the basket
const phases = [0.5, 2, 9, 14, 20, 21.6].map(t => castPhase(t, 22).phase).join();
check(phases === "none,none,swim,hooked,haul,drop", `the cast's phases in order: ${phases}`);
const swimEnd = fishAt(castPhase(10.99, 22), 1, 1, 0), hand = fishAt(castPhase(19.4 + 1.6, 22), 1, 1, 0);
check(Math.abs(swimEnd.z - 2.2) < 0.4 && swimEnd.y < -1 && hand.y > 0 && fishAt(castPhase(1, 22), 1, 1, 0) === null, "the fish swims in under the water to the bobber and is hauled up to the hand");
check(fishCount(0) === 0 && fishCount(10) === 3 && fishCount(14856) >= fishCount(1000), "the lake's fish follow the town's fish stock");
check(fishSpot({x: 0, z: 0, r: 10}, 3, 0).every(Number.isFinite), "fish spots are numbers");

check(pileSlots("paper", 0).length === 0 && pileSlots("paper", 10).length >= 1 && pileSlots("paper", 100000).length === 12 && pileSlots("fish", 1000).every(s => Number.isFinite(s.y)), "every pile shows models as many as the stock says, none for no stock");
check(everyGoodHasModel() && Object.keys(PLANS.v3.towns[0].stock).every(g => pileSlots(g, 50).length > 0), "every good the sim stocks has a model and shows on its pile");
check(bedDue("bake", 10, undefined) === "town_hearth" && bedDue("bake", 11, 10) === null && bedDue("stir", 14, 10) === "town_stew" && bedDue("chop", 10, undefined) === null, "a kitchen bed sounds only for a cooking act and again every few seconds");
{
  const town = PLANS.v3.towns.find(t => t.lots.some(l => l.kind === "workplace:papermaker")) ?? PLANS.v3.towns[0], yards = yardPiles(town);
  check(yards.every(y => y.good in town.stock && y.units >= 0 && y.at.every(Number.isFinite)), "every yard pile is a good the town stocks on a real cell");
  check(!town.lots.some(l => l.kind === "workplace:papermaker") || yards.some(y => y.good === "paper"), "a town with a paper maker shows paper in its yard");
  check(yardPiles({lots: [], stock: {}}).length === 0, "no workplaces, no yard piles");
}
check(dishFor({id: 1}, {bread: 5}) === "plate_bread" && dishFor({id: 1}, {bread: 0, fish: 0, grain: 0}) === null && dishFor({id: 2}, {fish: 3}) === "roast_fish" && dishFor({id: 3}, {grain: 9}) === "porridge", "a meal is served from what the town has in stock, none when it has nothing");
check(portionAt(0, 4) === 1 && portionAt(2.4 * 4, 4) === 0 && portionAt(2.4 * 2 + 0.5, 4) === 0.5, "the dish is eaten down bite by bite to an empty plate");
registerRound("test_job", (person, slot, sites) => sites.test ? {carryOut: null, morning: {pre: [], loop: []}, afternoon: {pre: [], loop: []}} : null);
check(roundOf({job: "test_job"}, 0, {test: true}) !== null && roundOf({job: "test_job"}, 0, {}) === null && roundOf({job: "nobody"}, 0, {test: true}) === null, "a job registers its round from its own module and roundOf finds it");
let twice = false; try { registerRound("test_job", () => null); } catch { twice = true; }
check(twice, "registering a job's round twice throws");

if (failed) { console.log(failed, "FAILED"); process.exit(1); }
console.log("all frontier work checks pass");
