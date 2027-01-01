// The stock duty (day/unfed.js stockDuty, day/larder.js; mind14, main's ruling 12-30, not approved by the owner): a household whose larder holds less EDIBLE food (bread: grain is no meal) than one day of its meals sends one adult to buy bread in daylight, BEFORE anyone is hungry.
// Case LA: an adult who is not hungry, a household with no bread in its larder, a bread seller out: within one game day a member of his household buys bread (a booked stall_deal) and the bread is in the house crate afterwards (stow).
// FRONTIER_LARDER=off removes the duty: the BEFORE (LA must fail: nobody buys). The door-light rule (unfed.js doorOpen) is tested in frontier_doorlight.mjs.
// Run: node tests/frontier_larder.mjs   (a few minutes: makes a year-100 sim)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {syncNearMarks} from "../src/game/frontier/match/nearwork.js";
import {G, Q} from "../src/game/frontier/v9/data.js";
import {forSaleOf} from "../src/game/frontier/v9/stallsync.js";
import {currentOf} from "../src/game/frontier/world/day/run.js";
import {stowCellOf} from "../src/game/frontier/world/stallbuy.js";
import {edibleOf, unitsToStock, needsStock} from "../src/game/frontier/world/day/larder.js";
import {FOOD_GOODS} from "../src/game/frontier/world/day/unfed.js";

const SEED = "frontier-6", TOWN = 2, TICK_S = 0.1, MORNING = 0.3, MORNING_END = 0.4, SEARCH_STEP_S = 5, SEARCH_MAX_S = 900, SERVINGS_LISTED = 60 /* enough for every household of the town: three other buyers bought the first 6 before the shopper arrived (seen, mind15) */, FED_BAR = 15 /* not hungry: well above the stop at 3 */, COIN = 100;
const BREAD_POINTS = 19.2, DAY_POINTS = 5.69 /* the doctest numbers of larder.js */;
const STOCK_ON = process.env.FRONTIER_LARDER !== "off";

// pure functions (larder.js doctests, run here)
assert.deepEqual(edibleOf({grain: 1700, bread: 3}, ["bread"]), {bread: 3});
assert.deepEqual(edibleOf({grain: 15}, ["bread"]), {});
assert.equal(unitsToStock({}, {bread: BREAD_POINTS}, 4, DAY_POINTS, 1, "bread"), 2);
assert.equal(unitsToStock({bread: 2}, {bread: BREAD_POINTS}, 4, DAY_POINTS, 1, "bread"), 0);
assert.equal(unitsToStock({bread: 1}, {bread: BREAD_POINTS}, 4, DAY_POINTS, 2, "bread"), 2);
assert.equal(needsStock({bread: 1}, {bread: BREAD_POINTS}, 4, DAY_POINTS, 1), true);
assert.equal(needsStock({bread: 2}, {bread: BREAD_POINTS}, 4, DAY_POINTS, 1), false);
const LARDER = {x: 98, y: 41, z: 471}, TOOL = {x: 94, y: 41, z: 476}; // the cells of the house where bread was lost (Glenrock, Ivo Wright): the larder is a container and is not the tool cell
assert.equal(stowCellOf("bread", {food: LARDER, tool: TOOL}), LARDER);
assert.equal(stowCellOf("wood", {food: LARDER, tool: TOOL}), TOOL);
assert.equal(stowCellOf("bread", {food: null, tool: TOOL}), TOOL);
console.log("ok larder.js pure functions, stowCellOf");

const head = await makeNearTown({seed: SEED, townId: TOWN}), {rt, sim} = head, w = sim.world, DS = rt.g.ages.daySeconds;
console.log(`near town ${head.town.id} ${head.town.name}: ${head.entries.length} people, stock duty ${STOCK_ON ? "ON" : "OFF (the BEFORE)"}`);
if (!STOCK_ON) rt.avatars.emergent.duties.delete("stock");
const stallDuty = rt.avatars.emergent.duties.get("stall"); rt.avatars.emergent.duties.delete("stall"); await Promise.all(rt.stalls.closeAll()); // no stalls: the only sellers are the ones the test makes (door sellers)
const play = seconds => runNearDays(head, seconds / DS, {tick: TICK_S});
const marks = {work: new Set(), eat: new Set(), day: -1};
const atWork = e => e.mob?.body && e.day && !/asleep/.test(e.mob.doing ?? "") && currentOf(e.day)?.kind === "work" && !currentOf(e.day).duty;
const edibleAt = e => edibleOf(rt.packs.houseFood(e.person.id)?.goods ?? {}, FOOD_GOODS);
const members = e => rt.packs.mealShares(e.person.id);
/** Command. FIXTURE, said so: makes a person a seller of `servings` of bread (a real claim in the sim town), as frontier_unfed.mjs does. */
function makeSeller(e, servings = SERVINGS_LISTED) {
  const t = w.towns[e.town.id], g = G.bread;
  t.claims.forEach((claims, other) => { for (const c of claims) if (c[0] === e.person.id) t.stock[other] -= c[1]; t.claims[other] = claims.filter(c => c[0] !== e.person.id); });
  t.claims[g].push([e.person.id, servings * Q, 1]); t.stock[g] += servings * Q;
  e.person.forSale = forSaleOf(w, w.npcs[e.person.id]);
}
await play(SEARCH_STEP_S); await syncNearMarks(rt, marks); // households with a body get a house crate (the bodies eat the larder)
let shopper = null, seller = null;
for (let s = 0; s < SEARCH_MAX_S && !shopper; s += SEARCH_STEP_S) {
  if (rt.clock % 1 >= MORNING && rt.clock % 1 <= MORNING_END) {
    for (const e of rt.avatars.entries.values()) if (e.bar) e.bar = {hunger: FED_BAR, saturation: 0};
    const out = [...rt.avatars.entries.values()].filter(e => atWork(e) && e.places?.homeLot && e.person.age >= 18 && rt.packs.houseFood(e.person.id) && !rt.stalls.open.has(e.person.id));
    shopper = out.find(e => Object.keys(edibleAt(e)).length === 0 && out.some(o => o.places.homeLot !== e.places.homeLot));
    if (shopper) seller = out.find(o => o.places.homeLot !== shopper.places.homeLot);
  }
  if (!shopper) await play(SEARCH_STEP_S);
}
assert.ok(shopper, "an adult at work with a house crate and no bread in it, and a seller of another household");
for (const e of rt.avatars.entries.values()) { e.person.wants = null; e.person.forSale = null; } // the sim's own `wants` is cleared for everybody: only the duty can start a trip
for (const id of members(shopper)) { w.npcs[id].coin = COIN; rt.shop.cancelErrand(id); rt.shop.tried.delete(id); rt.shop.failed.delete(id); }
for (const kind of ["bread", "grain", "fish"]) shopper.town.stock[kind] = 0; // as frontier_unfed.mjs makeUnfed: the town holds no food but the seller's
makeSeller(seller);
const ids = new Set(members(shopper)), cmd0 = head.commandLog.length;
console.log(`  shopper ${shopper.person.name} (household of ${ids.size}), seller ${seller.person.name}, edible larder ${JSON.stringify(edibleAt(shopper))}, bar ${shopper.bar.hunger}`);
for (let s = 0; s < DS; s += SEARCH_STEP_S) {
  await play(SEARCH_STEP_S);
  for (const e of rt.avatars.entries.values()) if (e.bar && !ids.has(e.person.id)) e.bar = {hunger: FED_BAR, saturation: 0};
  if (head.commandLog.slice(cmd0).some(r => r.cmd.kind === "stall_deal" && ids.has(r.cmd.buyer) && r.cmd.good === "bread")) break;
}
const deals = head.commandLog.slice(cmd0).filter(r => r.cmd.kind === "stall_deal" && ids.has(r.cmd.buyer) && r.cmd.good === "bread");
const trips = [...ids].reduce((n, id) => n + (rt.unfed.stockTrips.get(id) ?? 0), 0);
console.log(`  LA: deals ${deals.length}, stock errands ${trips}, bar ${shopper.bar.hunger}`);
// the same asserts run with FRONTIER_LARDER=off: they FAIL there (the BEFORE: no duty, nobody buys bread while not hungry)
assert.ok(trips >= 1, "a member of the household was sent on a stock errand");
assert.ok(deals.length >= 1, "a booked buy of bread (stall_deal) by a member of the household");
for (let s = 0; s < DS / 2 && !(edibleAt(shopper).bread > 0); s += SEARCH_STEP_S) await play(SEARCH_STEP_S); // the stow duty walks the shopping home and puts it in the crate
console.log(`  after the deal: crate ${JSON.stringify(edibleAt(shopper))}, deal by person ${deals[0].cmd.buyer} (shopper ${shopper.person.id}), pack bread of the shopper ${JSON.stringify(rt.actors?.byPerson.get(shopper.person.id)?.inv.count("bread"))}`);
assert.ok((edibleAt(shopper).bread ?? 0) >= 1, "the bread is in the house crate");
assert.ok(shopper.bar.hunger >= FED_BAR - 3, "nobody was hungry: the trip came before the bar");
console.log("LA passed");
