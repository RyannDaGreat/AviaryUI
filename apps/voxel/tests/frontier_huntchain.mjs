// The hunting chain of one real Frontier town, end to end, over three days (headless, real blocks, creatures, arrows; tests/frontier_huntrig.mjs): the gatherer brings fiber to a crate; the fletcher makes arrows from
// sticks and iron in its crate and the fiber it fetches from the gatherer's crate; the bowyer makes a bow from sticks, a plank and fiber; the hunter (given NO bow and NO arrow) takes the bow from the bowyer's crate and the arrows from the fletcher's crate, hunts a deer, butchers it, and brings meat and hide to its crate. Each day's
// early failure is the chain's real order (on day 1 the fletcher has no fiber yet, and the hunter no arrow: each says so in words and waits for tomorrow). Items are counted end to end.
// The sticks, the plank and the iron ingots have NO source in the town (nobody makes or brings them): they are a named endowment of the fletcher's and the bowyer's crates, not approved by the owner. Run: node tests/frontier_huntchain.mjs (about three minutes)
import assert from "node:assert/strict";
import {makeRig, TICK} from "./frontier_huntrig.mjs";
import {START_TIME} from "../src/game/frontier/world/calendar.js";
import {inventoryOver} from "../src/game/inventory.js";
import {ITEM} from "../src/game/items.js";

/** Time of day inside the first working stretch; the longest one day of the run may take in game seconds (a hard stop so a bug fails instead of hanging); fiber a trip is for; the fletcher's endowment. */
const WORK_TIME = 0.125, MAX_DAY_SECONDS = 2400, TRIP = 8, STICKS = 4, IRON = 2, BOW_STICKS = 3, BOW_FIBER = 3, HUNT_DAYS = 6, MAKE_DAYS = 6; // MAKE_DAYS: how long the test waits for the makers, a fiber is cut by hand from plants that give none at times // HUNT_DAYS: how long the test waits for a catch, not a rule of the game

const rig = makeRig({people: {hunter: 1, gatherer: 1, fletcher: 1, bowyer: 1}, deer: 6});
const {rt, drops} = rig, [hunter] = rig.people.hunter, [gatherer] = rig.people.gatherer, [fletcher] = rig.people.fletcher, [bowyer] = rig.people.bowyer, hunts = rt.actors.hunts;
hunts.tripFiber = TRIP;
assert.deepEqual(hunts.kits, {}, "nobody is given a kit");
rig.stockCrate(fletcher, [["stick", STICKS], ["iron_ingot", IRON]]);
rig.stockCrate(bowyer, [["stick", BOW_STICKS], ["oak_planks", 1]]);

/** What the world has made of an item: every stack that was spawned as new (fiber, meat and hide are made once and never spawned again). */
const spawned = {fiber: 0, chop: 0, hide: 0};
const spawn = drops.spawn.bind(drops);
drops.spawn = (stack, ...rest) => { for (const key of Object.keys(spawned)) if (stack.id === ITEM[key]) spawned[key] += stack.n; return spawn(stack, ...rest); };
/** How many of an item exist: every crate, every pack, every drop on the ground. */
const total = key => [...rig.containers.values()].reduce((n, slots) => n + inventoryOver(slots).count(key), 0) + [...rt.actors.byPerson.values()].reduce((n, a) => n + a.count(key), 0) + drops.list.filter(d => d.stack.id === ITEM[key]).reduce((n, d) => n + d.stack.n, 0);
const said = e => hunts.record.filter(r => r.person === e.person.id);
const words = r => `${r.job}:${r.what}${r.why ? ` (${r.why.slice(0, 160)})` : ""}`;

/** Runs one day: the clock is held in the first working stretch of day `n`; stops when `until()` is true. */
function day(n, until, must = true) {
  let t = 0;
  for (; t < MAX_DAY_SECONDS; t += TICK) { rt.clock = n + WORK_TIME - START_TIME; rig.tick(); if (until()) break; }
  if (must) assert.ok(until(), `day ${n}: the condition was not met in ${MAX_DAY_SECONDS} s; records: ${hunts.record.map(words).join(" | ")}`);
  console.log(`day ${n} after ${t.toFixed(0)} s: ${hunts.record.map(words).join(" | ")}`);
}

const [d0] = [Math.floor(rt.clock + START_TIME)];
day(d0 + 1, () => rig.crateOf(gatherer).count("fiber") > 0);
assert.ok(said(fletcher).every(r => r.what === "failed"), "day 1: the fletcher made nothing (no fiber was in the town yet)");
assert.match(said(fletcher)[0].why, /lacks .*fiber/, "and it said what it lacked");
assert.ok(said(hunter).some(r => r.what === "failed" && /hunting_bow|rnd_arrow/.test(r.why)), "day 1: the hunter has no bow and no arrow and says so");
const fiberDay1 = rig.crateOf(gatherer).count("fiber");

const made = () => rig.crateOf(fletcher).count("rnd_arrow") > 0 && rig.crateOf(bowyer).count("hunting_bow") + total("hunting_bow") > 0;
let n2 = d0 + 2;
for (; n2 < d0 + 2 + MAKE_DAYS && !made(); n2++) day(n2, made, false);
assert.ok(made(), `the fletcher made arrows and the bowyer a bow within ${MAKE_DAYS} days`);
const batches = rig.crateOf(fletcher).count("rnd_arrow") / 8;
assert.ok(Number.isInteger(batches) && batches >= 1 && batches <= Math.min(STICKS / 2, IRON), `whole batches of the recipe's 8 arrows: ${batches}`);

for (let n = n2; n < n2 + HUNT_DAYS && !said(hunter).some(r => r.what === "done"); n++) day(n, () => said(hunter).some(r => r.what === "done"), false); // a day on which the hunter fails (a walk that does not arrive) is a day lost: it tries again tomorrow
assert.ok(said(hunter).some(r => r.what === "done"), `the hunter brought a catch home within ${HUNT_DAYS} days`);
const arrows = ["rnd_arrow"].map(key => total(key))[0];
assert.equal(arrows, 8 * batches, "arrows: only the fletcher made any, and none is lost (crates + packs + air + ground)");
assert.equal(total("iron_ingot"), IRON - batches, "iron: one ingot per batch was used up");
assert.equal(total("stick"), STICKS - 2 * batches, "sticks: two per batch were used up");
assert.equal(total("hunting_bow"), 1, "one bow was made, and nobody was given one");
assert.equal(total("fiber"), spawned.fiber - batches - BOW_FIBER, "fiber: every plant's fiber is somewhere (crates, packs, ground) except the one per batch the fletcher used and the three of the bow");
for (const key of ["chop", "hide"]) assert.equal(total(key), spawned[key], `${key}: all of what the deer dropped exists (a crate, a pack, or the ground)`);
assert.ok(rig.crateOf(hunter).count("chop") + rig.crateOf(hunter).count("hide") > 0, "meat or hide is in the hunter's crate");
console.log(`chain ok: fiber on day 1 ${fiberDay1}; batches ${batches}; arrows ${arrows}; meat in crate ${rig.crateOf(hunter).count("chop")}, hide ${rig.crateOf(hunter).count("hide")}; spawned ${JSON.stringify(spawned)}`);
