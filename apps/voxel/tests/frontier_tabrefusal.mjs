// Bar TR1 (need18, not approved by the owner: a tab refusal is remembered for the rest of the sim day). Near side: a debtor with no coin whom a stall keeper's tab rule turns away.
// PREDICTED: the keeper's stall stock falls by one between his trips (other buyers); with the old key (seller + good + ask + STOCK) each fall made a new offer, so the unfed duty sent him again and again (3+ errands to the same keeper in a day).
// New rule: ONE errand to that keeper that day, none more however the stock or the ask moves; the next sim day: one again. A refusal that is NOT a tab refusal ("sold out") keeps its old key: a changed stock reopens it.
// WRONG: a second errand to the same keeper for the same food in the same sim day after a tab refusal.
// Setup (said so): a real near town; the keeper's offer is made up by replacing the desk's offersFor (what the stall shows); each trip's end is written the way stallbuy.js ends it (shop.over = the word the shop gives, target = the keeper);
// the sim day is moved by the test (rt.state.snap.day) for the "tomorrow" case. The duty is the real unfed duty (wants).
// Run: node tests/frontier_tabrefusal.mjs
import assert from "node:assert/strict";
import {makeNearTown} from "../src/game/frontier/match/neartown.js";
import {SPRINT_BLOCKED} from "../src/game/frontier/world/day/hunger.js";
import * as unfedModule from "../src/game/frontier/world/day/unfed.js";

const SEED = "frontier-6", TOWN = 2, KEEPER_ID = 987654 /* a made-up seller's person id */, ASK = 5, STOCK_START = 9, TRIPS_PER_DAY = 6 /* more than the old rule's 3+ */;
const TAB_WORD = unfedModule.TAB_REFUSED ?? "could not buy" /* the word stallbuy.js ends a tab refusal with; the old code had only "could not buy" */;
const head = await makeNearTown({seed: SEED, townId: TOWN}), {rt} = head;
const duty = rt.unfed.duty(), adult = [...rt.avatars.entries.values()].find(e => e.person.age >= 18 && e.town.id === TOWN);
assert.ok(adult, "an adult");
const id = adult.person.id;
for (const kind of ["bread", "grain", "fish"]) adult.town.stock[kind] = 0;
adult.bar = {hunger: SPRINT_BLOCKED, saturation: 0};

{ // the offer of a stall names the STALL (the lister's id: a refused trip's target is that id), not the household member who stands at it: else a refusal never matches the offer and the loop goes on (need18 rig: 91 refusals of one buyer at one stall in a day)
  const LISTER = 5001, STANDER = 5002, entry = {person: {id: STANDER}, places: {stall: {}}, mob: {body: {x: 0, z: 0}}}, desk = rt.shop, stalls = rt.stalls, open0 = stalls.open, stallsIn0 = desk.stallsIn;
  stalls.open = new Map([[LISTER, {entry}]]); desk.stallsIn = () => [{id: LISTER, good: "bread", ask: ASK, stock: STOCK_START}];
  try { const offer = rt.unfed.offersFor(adult).find(o => o.at === "stall"); assert.equal(offer?.id, LISTER, "the stall offer names the lister, not the stander"); } finally { stalls.open = open0; desk.stallsIn = stallsIn0; }
}
let stock = STOCK_START;
rt.unfed.offersFor = () => (stock > 0 ? [{id: KEEPER_ID, good: "bread", ask: ASK, stock, at: "stall", seller: {}, dist: 3}] : []);
rt.unfed.kiln.applies = () => false; rt.unfed.gift.place = () => null; rt.unfed.forage.place = () => null; // no step after the shop (the made-up person has no body to walk): a refused buyer gets no other errand here
/** Command. One day of trips: the duty offers him the keeper, the trip ends refused, the stock falls by one (a sale to someone else); returns the errands the duty made. @param {string} word - the shop's ending word */
function playDay(word) {
  const before = rt.unfed.trips.get(id) ?? 0;
  for (let trip = 0; trip < TRIPS_PER_DAY; trip++) {
    duty.wants(adult); // an errand if he is offered one
    const errand = rt.shop.activeErrand(id);
    if (!errand) { stock--; continue; } // nothing offered (the keeper is remembered as refusing)
    errand.state = "waiting"; rt.shop.target.set(id, KEEPER_ID); rt.shop.over.set(id, word); // the trip ended refused
    stock--;
  }
  duty.wants(adult); // the last refusal is read
  return (rt.unfed.trips.get(id) ?? 0) - before;
}
const DAY0 = rt.state.snap.day;
const today = playDay(TAB_WORD);
console.log(`  tab refusals, day ${rt.state.snap.day}: errands to the same keeper ${today} (old rule: one per stock change)`);
assert.equal(today, 1, "a tab refusal is walked to once in a sim day, though the stock fell between trips");
rt.shop.cancelErrand(id);
rt.state.snap.day = DAY0 + 1; stock = STOCK_START;
const tomorrow = playDay(TAB_WORD);
console.log(`  next sim day ${rt.state.snap.day}: errands ${tomorrow}`);
assert.equal(tomorrow, 1, "the next sim day he tries that keeper again, once");
rt.shop.cancelErrand(id); rt.state.snap.day = DAY0; rt.unfed.refused.delete(id); stock = STOCK_START;
const soldOut = playDay("sold out");
console.log(`  a "sold out" refusal keeps the old key (the stock moves it): errands ${soldOut}`);
assert.ok(soldOut > 1, "a refusal that is not a tab refusal is reopened by a changed stock, as before");
assert.equal(unfedModule.signature({id: 7, good: "bread", ask: 5, stock: 3}), "7:bread:5:3");
console.log("ok frontier_tabrefusal");
