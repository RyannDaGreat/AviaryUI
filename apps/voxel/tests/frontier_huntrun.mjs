// The hunt jobs of a real Frontier town run as errands of the player's verbs (frontier/world/huntrun.js), headless on the real blocks, Avatars, Bodies, creatures and arrows: a gatherer cuts plants and
// puts fiber in the crate; a fletcher and a bowyer craft from what their crates hold; a hunter walks to the woods, shoots a deer with the bow and brings meat and hide to the crate; a fletcher whose crate has no
// iron says so in words and is not tried again that day; the default game (switch off) starts nothing. Run: node tests/frontier_huntrun.mjs   (about three minutes: the sim is run to the demo year)
import assert from "node:assert/strict";
import {makeRig, TICK} from "./frontier_huntrig.mjs";
import {ITEM} from "../src/game/items.js";
import {affordable, doingOf, refuseStep, inTown, DEER_TOWN_MARGIN} from "../src/game/frontier/world/huntrun.js";
import {recipes} from "../src/game/items.js";
import {postOfLot, storeCell, stationCell} from "../src/game/frontier/world/stores.js";


/** Time of day inside the first working stretch (0.12 to 0.2), held there so the errands are not cut by the clock; the longest the run may take in game seconds (a hard stop so a bug fails instead of hanging). */
const WORK_TIME = 0.125, MAX_SECONDS = 2400;
/** Fiber a gatherer's trip is for in this test (a short trip: the real one fills a stack). */
const TRIP = 6;

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

test("affordable: batches a crate can pay for; at least one so a refusal names what is lacking", () => {
  const arrow = recipes.find(r => r.out === "rnd_arrow");
  assert.equal(affordable(arrow, s => ({stick: 6, iron_ingot: 3, fiber: 3})[s] ?? 0, []), 3);
  assert.equal(affordable(arrow, () => 0, []), 1);
  assert.equal(refuseStep("x", "y")[0].label, "x");
  assert.equal(doingOf("hunter", "shoot"), "is shooting a deer with a bow");
});

test("postOfLot: the town's builders set a crate at the workplace lot of each hunt trade and a bench at the makers'; a lot of another trade gives no post", () => {
  const lot = job => ({kind: "workplace:" + job, x0: 10, z0: 10, x1: 16, z1: 16, face: "s"});
  for (const job of ["hunter", "gatherer"]) assert.deepEqual(postOfLot(lot(job), job), {crate: storeCell(lot(job), job)}, job + ": a crate, no bench");
  for (const job of ["fletcher", "bowyer"]) assert.deepEqual(postOfLot(lot(job), job), {crate: storeCell(lot(job), job), bench: stationCell(lot(job), job, "workbench")}, job + ": a crate and a bench");
  assert.equal(postOfLot(lot("smith"), "hunter"), null);
  assert.equal(postOfLot(undefined, "hunter"), null);
});

const rig = makeRig({people: {hunter: 1, gatherer: 1, fletcher: 2, bowyer: 1}, deer: 6});
const {rt, people} = rig, [hunter] = people.hunter, [gatherer] = people.gatherer, [fletcher, starved] = people.fletcher, [bowyer] = people.bowyer;
rt.actors.hunts.kits.hunter = [["hunting_bow"], ["rnd_arrow", 12]]; // a TEST FIXTURE for the hunter's own errand (the chain test, frontier_huntchain.mjs, gives him nothing); the game gives nobody a kit
rt.actors.hunts.tripFiber = TRIP;
rig.stockCrate(fletcher, [["stick", 2], ["iron_ingot", 1], ["fiber", 1]]);
rig.stockCrate(bowyer, [["oak_planks", 4], ["fiber", 3]]);

/** What the hunter's arrows add up to anywhere: pack, air, ground, crate. */
const arrowsAnywhere = () => (rt.actors.byPerson.get(hunter.person.id)?.count("rnd_arrow") ?? 12) + rig.realm.arrows.flying.length + rig.drops.list.filter(d => d.stack.id === ITEM.rnd_arrow).reduce((s, d) => s + d.stack.n, 0) + rig.crateOf(hunter).count("rnd_arrow");

test("the switch off starts nothing", () => {
  rt.actors.enable(false, []);
  rig.setTime(WORK_TIME);
  for (let t = 0; t < 5; t += TICK) rig.tick();
  assert.equal(rt.actors.hunts.record.length + rt.actors.errands.size, 0);
  rt.actors.enable(true, ["hunter", "fletcher", "bowyer", "gatherer"]);
});

test("each trade runs its errand to the end, in a real town: items counted", () => {
  const all = [hunter, gatherer, fletcher, bowyer, starved];
  let seconds = 0;
  for (; seconds < MAX_SECONDS; seconds += TICK) {
    rig.setTime(WORK_TIME); rig.tick();
    if (process.env.TRACE && Math.round(seconds / TICK) % 300 === 0) { // every 30 s: where the hunter is, what it is doing, how far the nearest deer is
      const st = rt.actors.hunts.states.get(hunter.person.id), b = hunter.mob.body, near = rig.deer.filter(d => d.health > 0).map(d => Math.hypot(d.body.x - b.x, d.body.z - b.z)).sort((p, q) => p - q)[0];
      console.log(`t=${seconds.toFixed(0)} hunter at ${b.x.toFixed(0)},${b.z.toFixed(0)} step="${st?.errand?.at?.label}" deer alive ${rig.deer.filter(d => d.health > 0).length} nearest ${near?.toFixed(0)}`);
    }
    if (all.every(e => rt.actors.hunts.record.some(r => r.person === e.person.id))) break;
  }
  const said = Object.fromEntries(all.map(e => [e.person.id, rt.actors.hunts.record.filter(r => r.person === e.person.id)]));
  console.log("records:", JSON.stringify(Object.values(said).flat().map(r => `${r.job}:${r.what}${r.why ? " (" + r.why + ")" : ""}`)));
  const first = e => said[e.person.id][0];
  const grass = first(gatherer), fiber = rig.crateOf(gatherer).count("fiber"); // tall grass gives fiber 35 times in 100: a trip may cut plants and get none, and then says so in words // a done trip put fiber in the crate; the fletcher may have taken it for arrows by now, so the crate count alone is not the proof
  assert.ok(grass.what === "done" ? fiber > 0 || grass.log.some(l => l.verb === "put") : /got no fiber|found no/.test(grass.why), `the gatherer: ${JSON.stringify(grass).slice(0, 300)}`);
  assert.ok(grass.log.some(l => l.verb === "break"), "the gatherer cut plants with the player's break verb");
  assert.equal(first(fletcher)?.what, "done", `the fletcher: ${JSON.stringify(first(fletcher))}`);
  assert.equal(rig.crateOf(fletcher).count("rnd_arrow"), 8, "one batch of arrows (the recipe's 8) is in the fletcher's crate");
  assert.equal(rig.crateOf(fletcher).count("iron_ingot") + rig.crateOf(fletcher).count("stick") + rig.crateOf(fletcher).count("fiber"), 0, "every input was used up");
  assert.equal(first(bowyer)?.what, "done", `the bowyer: ${JSON.stringify(first(bowyer))}`);
  assert.equal(rig.crateOf(bowyer).count("hunting_bow"), 1, "a bow is in the bowyer's crate");
  assert.equal(first(starved)?.what, "failed");
  assert.match(first(starved).why, /lacks .*iron_ingot/, "the fletcher with an empty crate says what is missing");
  assert.equal(first(hunter)?.what, "done", `the hunter: ${JSON.stringify(first(hunter))}`);
  assert.ok(rig.crateOf(hunter).count("chop") + rig.crateOf(hunter).count("hide") > 0, "meat or hide is in the hunter's crate");
  assert.equal(arrowsAnywhere(), 12, "no arrow was made or lost by the hunt: pack + air + ground + crate");
});

test("a refusal holds the villager's errands until tomorrow", () => {
  const n = rt.actors.hunts.record.filter(r => r.person === people.fletcher[1].person.id).length;
  for (let t = 0; t < 30; t += TICK) { rig.setTime(WORK_TIME); rig.tick(); }
  assert.equal(rt.actors.hunts.record.filter(r => r.person === people.fletcher[1].person.id).length, n, "no second errand the same day");
});

test("wild deer are not put down in or beside a town: inside a wall box, a wall-less town's reach, or a graveyard: no; in the open: yes (the hook the hunt installs)", () => {
  const T = [{cx: 100, cz: 100, wall: 30, reach: 50}, {cx: 500, cz: 100, wall: 0, reach: 50, grave: [600, 100, 610, 110]}];
  assert.ok(inTown(T, 16, 140, 100) && !inTown(T, 16, 150, 100), "wall 30 + margin 16 = 46");
  assert.ok(inTown(T, 16, 560, 100) && !inTown(T, 16, 580, 100), "no wall: reach 50 + margin 16 = 66");
  assert.ok(inTown(T, 16, 605, 105) && inTown(T, 16, 620, 105) && !inTown(T, 16, 640, 105), "the graveyard and its margin");
  const hooks = rt.actors.realm.mobs.hooks, town = rt.plan.towns[0];
  assert.equal(hooks.allowAnimals("deer", town.cx, town.cz), false, "no deer in the middle of the town");
  assert.notEqual(hooks.allowAnimals("sheep", town.cx, town.cz), false, "a sheep is not touched");
  const far = rt.plan.towns.reduce((m, t) => Math.max(m, t.cx + t.reach + DEER_TOWN_MARGIN * 4), 0);
  assert.notEqual(hooks.allowAnimals("deer", far, town.cz), false, "a deer far from every town is allowed");
});

console.log(`${passed} passed`);
