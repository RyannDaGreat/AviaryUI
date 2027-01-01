// A snapshot's town is found by its id, never by its position (frontier/world/townof.js). The near head's snapshot lists only the plan's towns (match/headtown.js readSim), so once a town with a
// lower id has died, snap.towns[id] is undefined or ANOTHER town: a villager must read his own town's price, and a missing town must be said loudly.
// Run: node tests/frontier_townof.mjs
import assert from "node:assert/strict";
import {townOf} from "../src/game/frontier/world/townof.js";
import {stallDuty} from "../src/game/frontier/world/stallduty.js";
import {STALL_DOING} from "../src/game/frontier/world/stallsale.js";
import {lifeSentence} from "../src/game/frontier/world/storyview.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const DAY = 720, MORNING = 0.22 * DAY, STAND_UNITS = 7543, DAYVALUE = 24;
const DEAR_TOWN = 1, CHEAP_TOWN = 2, DEAR_PRICE = 2, CHEAP_PRICE = 0, DEAD_TOWN = 0;
// town 0 has died: the snapshot lists towns 1 and 2 at positions 0 and 1 (position 1 holds town 2, position 2 holds nothing)
const snap = {towns: [{id: DEAR_TOWN, name: "Dear", price: {stone: DEAR_PRICE}}, {id: CHEAP_TOWN, name: "Cheap", price: {stone: CHEAP_PRICE}}]};

test("townOf finds the town by its id and throws, naming the ids it has, for an id the snapshot lacks", () => {
  assert.equal(townOf(snap, CHEAP_TOWN).name, "Cheap");
  assert.equal(townOf(snap, DEAR_TOWN).name, "Dear");
  assert.throws(() => townOf(snap, DEAD_TOWN), /town 0 is not in the snapshot \(it lists towns 1, 2\)/);
});

/** A keeper of `town` who lists stone, a buyer of the same town who wants it, and the stall duty over the dead-town snapshot. */
const rigOf = town => {
  const stall = {spot: [3.5, 4.5], target: [3.5, 5.5]}, lot = {};
  const keeper = {person: {id: 1, age: 40, dayValue: DAYVALUE, forSale: {good: "stone", units: STAND_UNITS}}, town: {id: town}, mob: {}, places: {stall, homeLot: lot}};
  const buyer = {person: {id: 99, wants: {meals: 3}, wantsGoods: [{good: "stone", units: 2}]}, town: {id: town}, places: {homeLot: "other"}};
  const rt = {g: {ages: {daySeconds: DAY}}, avatars: {entries: new Map([[1, keeper], [99, buyer]]), emergent: {hasPackMeal: () => false}}, stalls: {open: new Map(), actorOf: () => ({inv: {count: () => STAND_UNITS}}), onStall: () => STAND_UNITS, standsFor: new Map()}, state: {snap}};
  return {keeper, duty: stallDuty(rt)};
};

test("stall duty: a keeper reads HIS town's price (the dear town stands, the cheap town, whose stone is worth nothing, does not) though an earlier town has died", () => {
  const dear = rigOf(DEAR_TOWN), cheap = rigOf(CHEAP_TOWN);
  assert.equal(dear.duty.wants(dear.keeper, {now: MORNING})?.doing, STALL_DOING, "price 2: standing pays; position 1 would have given town 2's price 0");
  assert.equal(cheap.duty.wants(cheap.keeper, {now: MORNING}), null, "price 0: standing does not pay; position 2 would have crashed");
});

test("stall duty: a keeper of a town the snapshot lacks is an error, not a guess", () => {
  const gone = rigOf(DEAD_TOWN);
  assert.throws(() => gone.duty.wants(gone.keeper, {now: MORNING}), /town 0 is not in the snapshot/);
});

test("a life story names the town of the event by its id, and an event of a town the snapshot lacks throws", () => {
  const job = town => ({kind: "job_change", actors: [1], town, text: "x", data: {from: "idle", to: "smith"}});
  assert.equal(lifeSentence(job(CHEAP_TOWN), 1, {}, snap, {}), "Took up work as a smith in Cheap.");
  assert.throws(() => lifeSentence(job(DEAD_TOWN), 1, {}, snap, {}), /town 0 is not in the snapshot/);
});

console.log(`frontier_townof: ${passed} passed`);
