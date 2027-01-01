// Bar UF1 (theory14, invented, not approved by the owner), near side: a hungry villager with no food does not sit at home; he is on a step of the ladder, and the card says which.
// Household A (coin, a seller) PREDICTED: eats within 1 game day of t0 (the bar reaching the hungry stop, 3), by a booked buy (stall_deal) and a booked meal (pack_down "eaten"), none from the town pot (decideMeal), the card says why.
// WRONG: a full daylight idle at home while a seller stood open, or a bite with no stall_deal. Cases here: UA near seller, UB seller across town, UC fish seller, UD tab and no coin, UE two hungry buyers and one serving, UF a sim-day turn in the middle.
// Setup is by booked events as far as the rig allows, and said so: the bar and the coin are set on the entry and the sim person (as frontier_hungerbuy.mjs), a seller's food is a real claim in the sim town, the sim `wants` of everybody is cleared.
// FRONTIER_UNFED=off runs the same cases without the duty (the BEFORE: the code as it was).
// UG and UH (the foraging cases) need the farming world: a run without FARMING=1 FAILS at UG unless FARMING_WORLD=off says they are left out on purpose. The ladder cases alone: FARMING_WORLD=off node tests/frontier_unfed.mjs
// Run: node tests/frontier_unfed.mjs   (a few minutes: makes a year-100 sim); step E (UG): FARMING=1 CASES=UG node tests/frontier_unfed.mjs
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {G, Q} from "../src/game/frontier/v9/data.js";
import {forSaleOf} from "../src/game/frontier/v9/stallsync.js";
import {currentOf} from "../src/game/frontier/world/day/run.js";
import {MEAL_KEYS} from "../src/game/frontier/world/day/packmeal.js";
import {SPRINT_BLOCKED} from "../src/game/frontier/world/day/hunger.js";
import {ID} from "../src/game/blocks.js";
import {pointsOfItem, dropOf} from "../src/game/frontier/world/unfedforage.js";

const SEED = "frontier-6", TOWN = 2, TICK_S = 0.1, MORNING = 0.05 /* day share: people are out at their trades */, MORNING_END = 0.15, SEARCH_STEP_S = 5, SEARCH_MAX_S = 900;
const COIN = 100, SERVINGS_LISTED = 4, TRACE_EVERY_S = 30, DAY_TURN_SHARE = 0.99 /* just before the sim day turns */, LOOP_TRIPS_MAX = 1 /* a refused offer is walked to once, never in a loop */, OBSERVE_S = 600;
const SAMPLE_S = 0.2 /* the trace looks this often: a buy next to the seller is over in a second */;
const TWO_DAYS_S = 1440 /* UF1: E eats by his own getting within 2 game days; two days of 720 s */, DAYLIGHT_S = 360 /* about half a game day: one full daylight, UF1 WRONG line (approximate: the sun, not a clock, ends the day) */;
const FED_BAR = 18 /* hunger points of a fed person: the player's bar is full at 20 (actor.js HUNGER_MAX) */, READY_TRIES = 4 /* mornings searched for a person to start the forage case with */, PATCH = [-1, 0, 1].flatMap(dx => [-1, 0, 1].map(dz => [dx, dz])) /* offsets of the bushes of one patch: 3 by 3, so that after one is cut the glance's every-second-column lattice still meets another */, ANGLES = 24 /* directions tried for the places of the bushes */, BUSHES = 3, PLANT_DISTANCE = 20 /* blocks: inside sight (sight.js SIGHT_RANGE 48): he sees them from where he stands */, FAR_DISTANCE = 75 /* blocks: beyond sight: he must walk on looking */, HOME_NEAR = 40 /* blocks: a person this close to his door starts in the morning (far from home the dusk sends him home first) */, GROUND_TOP_Y = 120, GROUND_BOTTOM_Y = 10 /* the column scan for the ground of a planted bush */;
const FOOD_DUTIES = ["shop", "stow", "unfed"];
const UNFED_ON = process.env.FRONTIER_UNFED !== "off";
let passed = 0;
const ONLY = process.env.CASES?.split(",") /* e.g. CASES=UA,UB */;
const FARMING_CASES = ["UG", "UH"] /* the foraging cases break and pick up plants: they need the actor layer's world (FARMING=1), without it the rig has no drops list */;
const test = async (name, fn) => { const key = name.split(" ")[0]; if (ONLY && !ONLY.includes(key)) return; if (!ONLY && !FARMING && FARMING_CASES.includes(key)) { if (process.env.FARMING_WORLD !== "off") throw new Error(`${key} needs the farming world: run with FARMING=1 (or set FARMING_WORLD=off to leave the foraging cases out on purpose)`); console.log(`${key} left out on purpose (FARMING_WORLD=off)`); return; } await fn(); passed++; console.log("ok", name); };

const FARMING = process.env.FARMING === "1" /* the actor layer needs drops and a world sim to break and pick up a plant (fieldhead.js addFieldWork): UG runs with FARMING=1 */, head = await makeNearTown({seed: SEED, townId: TOWN, farming: FARMING}), {rt, sim} = head, w = sim.world, DS = rt.g.ages.daySeconds;
console.log(`near town ${head.town.id} ${head.town.name}: ${head.entries.length} people, day = ${DS} s, unfed duty ${UNFED_ON ? "ON" : "OFF (the BEFORE)"}`);
if (!UNFED_ON) rt.avatars.emergent.duties.delete("unfed");

const stallDuty = rt.avatars.emergent.duties.get("stall"); rt.avatars.emergent.duties.delete("stall"); await Promise.all(rt.stalls.closeAll()); // no stalls: the only sellers are the ones the test makes (door sellers)
/** Command. Plays `seconds` of game time at tick 0.1. @param {number} seconds */
const play = seconds => runNearDays(head, seconds / DS, {tick: TICK_S});
const actorOf = e => rt.stalls.actorOf(e);
const packMeals = e => MEAL_KEYS.reduce((n, key) => n + actorOf(e).inv.count(key), 0);
const atWork = e => e.mob?.body && e.day && !/asleep/.test(e.mob.doing ?? "") && currentOf(e.day)?.kind === "work" && !currentOf(e.day).duty;
const dist = (a, b) => Math.hypot(a.mob.body.x - b.mob.body.x, a.mob.body.z - b.mob.body.z);
const at = e => `${e.mob.body.x.toFixed(0)},${e.mob.body.z.toFixed(0)}`;
const commands = (kind, person, from) => head.commandLog.slice(from).filter(r => r.cmd.kind === kind && [r.cmd.person, r.cmd.buyer, r.cmd.keeper].includes(person));
/** Command. Plays until at least `count` people not in `taken` are out at their trade with a home, no meal in the pack and no stall; returns them (more than `count` when more are out). */
async function peopleAtWork(count, taken) {
  for (const e of rt.avatars.entries.values()) if (!taken.has(e.person.id) && e.bar) e.bar = {hunger: FED_BAR, saturation: 0}; // the rest of the town is fed by the test (the same kind of setup as makeUnfed): after a few game days with no food in the town everyone is hungry on a food duty, and nobody is left out at a trade for a case to start with
  for (let s = 0; s < SEARCH_MAX_S; s += SEARCH_STEP_S) {
    if (rt.clock % 1 >= MORNING && rt.clock % 1 <= MORNING_END) {
      const found = [...rt.avatars.entries.values()].filter(e => !taken.has(e.person.id) && atWork(e) && e.places?.homeLot && !packMeals(e) && !rt.stalls.open.has(e.person.id));
      if (found.length >= count) return found;
    }
    await play(SEARCH_STEP_S);
  }
  throw new Error(`fewer than ${count} people out at their trade within ${SEARCH_MAX_S} s`);
}
/** Command. A hungry person with coin and NO `wants` (the sim's household gap is cleared for everyone: only the bar can start his trip); the town's stock of food is 0 (nothing at home by the old test). @param {object} e @param {number} [coin] */
function makeUnfed(e, coin = COIN) {
  for (const other of rt.avatars.entries.values()) { other.person.wants = null; other.person.forSale = null; }
  for (const kind of ["bread", "grain", "fish"]) e.town.stock[kind] = 0;
  rt.shop.cancelErrand(e.person.id); rt.shop.tried.delete(e.person.id); rt.shop.failed.delete(e.person.id); rt.unfed?.refused.delete(e.person.id);
  w.npcs[e.person.id].coin = coin; e.bar = {hunger: SPRINT_BLOCKED, saturation: 0};
}
/** Query. The first of `people` of a household none of `buyers` belongs to (a household member is not a seller to them: stallbuy.js doorSeller). Throws when there is none. @param {object[]} people @param {...object} buyers */
const otherHousehold = (people, ...buyers) => { const s = people.find(x => !buyers.some(b => b === x || b.places.homeLot === x.places.homeLot)); if (!s) throw new Error("no one of another household among the people out at a trade"); return s; };
/** Command. Makes a person a seller of `servings` of a food (a real claim in the sim town); every other listing of theirs goes. @param {object} e @param {string} good @param {number} servings */
function makeSeller(e, good, servings = SERVINGS_LISTED) {
  const t = w.towns[e.town.id], g = G[good];
  t.claims.forEach((claims, other) => { for (const c of claims) if (c[0] === e.person.id) t.stock[other] -= c[1]; t.claims[other] = claims.filter(c => c[0] !== e.person.id); });
  t.claims[g].push([e.person.id, servings * Q, 1]); t.stock[g] += servings * Q;
  e.person.forSale = forSaleOf(w, w.npcs[e.person.id]);
}
/** Command. Takes a seller's made-up listing out of the sim again. @param {object} e @param {string} good */
function unmakeSeller(e, good) { const t = w.towns[e.town.id], g = G[good]; t.stock[g] -= t.claims[g].filter(c => c[0] === e.person.id).reduce((n, c) => n + c[1], 0); t.claims[g] = t.claims[g].filter(c => c[0] !== e.person.id); e.person.forSale = null; }

/**
 * Command. Plays up to `bound` seconds from t0 (now) and traces one buyer: where he and the seller stood at t0, at the deal and at the bite, the distance walked, hungry-and-not-on-a-food-step seconds, the card words.
 * @returns {Promise<object>} the numbers of the run
 */
async function trace(shopper, seller, bound = DS) {
  const id = shopper.person.id, cmd0 = head.commandLog.length, pot0 = shopper.day.outcome.eatenPoints ?? 0, t0 = rt.clock, start = {...shopper.mob.body}, startAt = at(shopper), sellerAt0 = seller ? at(seller) : null, dist0 = seller ? dist(shopper, seller) : null;
  const run = {id, name: shopper.person.name, startAt, sellerAt0, dist0, said: null, idleAtHome: 0, walked: 0, dealAt: null, dealS: null, biteAt: null, biteS: null, bar0: shopper.bar.hunger};
  let last = start;
  for (let s = 0; s < bound; s += SAMPLE_S) {
    await play(SAMPLE_S);
    const doing = shopper.mob.doing ?? "", task = shopper.day ? currentOf(shopper.day) : null, card = [rt.avatars.emergent.destinationOf(shopper), task?.place?.doing, doing].find(x => /has no food at home/.test(x ?? "")) ?? doing, b = shopper.mob.body; // the card words: where the day sends him while he walks, the place of his task, else what he does
    run.walked += Math.hypot(b.x - last.x, b.z - last.z); last = {x: b.x, z: b.z};
    if (/has no food at home/.test(card)) run.said ??= card;
    if (shopper.bar.hunger <= SPRINT_BLOCKED && !/asleep/.test(doing) && !FOOD_DUTIES.includes(task?.duty)) run.idleAtHome += SAMPLE_S; // hungry (bar at the stop or below), awake, and not on a duty that goes for food: at home, at a friend, wherever: he is not looking for food
    if (run.dealS === null && commands("stall_deal", id, cmd0).length) { run.dealS = +(s + SAMPLE_S).toFixed(1); run.dealAt = `${at(shopper)} (seller ${seller ? at(seller) : "-"})`; }
    if (s % TRACE_EVERY_S < SAMPLE_S) console.log(`    ${s.toFixed(1)} s: task ${task?.id} duty ${task?.duty ?? "-"}, "${card}", bar ${shopper.bar.hunger.toFixed(1)}, at ${at(shopper)}`);
    if (commands("pack_down", id, cmd0).some(r => r.cmd.to === "eaten")) { run.biteS = +(s + SAMPLE_S).toFixed(1); run.biteAt = at(shopper); break; }
  }
  run.deals = commands("stall_deal", id, cmd0).length; run.potPoints = (shopper.day.outcome.eatenPoints ?? 0) - pot0; run.bar1 = shopper.bar.hunger; run.sinceT0 = (rt.clock - t0) * DS;
  console.log(`  ${run.name}: t0 at ${run.startAt}, seller at ${run.sellerAt0} (${run.dist0?.toFixed(0)} blocks away); deal after ${run.dealS} s at ${run.dealAt}; bite after ${run.biteS} s at ${run.biteAt}; walked ${run.walked.toFixed(0)} blocks; hungry-and-not-on-a-food-step ${run.idleAtHome} s; bar ${run.bar0} -> ${run.bar1.toFixed(1)}; pot points ${run.potPoints}; card "${run.said}"`);
  return run;
}
/** Query. The asserts every case that ends in a meal shares. */
function assertAte(run, bound = DS) {
  assert.ok(run.deals >= 1, "a booked buy: stall_deal");
  assert.ok(run.biteS !== null, "a booked meal: pack_down to eaten");
  assert.ok(run.sinceT0 <= bound, "ate within 1 game day of t0");
  assert.equal(run.potPoints, 0, "no bite from the town pot (decideMeal): every bite came from the seller");
  assert.ok(run.said, "the card said why he walked to buy");
  assert.equal(rt.shop.failed.size + rt.stalls.failed.size, 0, "no desk failed");
}
const keep = new Set();
/** Query. The y of the first free cell above the ground at a column (the top solid block's top), or null for a column with no ground. */
const standY = (x, z) => { for (let y = GROUND_TOP_Y; y > GROUND_BOTTOM_Y; y--) if (rt.g.world.getBlock(x, y, z) > 0 && rt.g.world.getBlock(x, y + 1, z) === 0) return y + 1; return null; };
/**
 * Command. FIXTURE, said so: the headless world has no wild plants at all (0 tallgrass, reed, fern, bushes within 168 blocks of Glenrock, only logs), so the bushes a forager needs are PLANTED by the test: BUSHES berry bushes round a person at PLANT_DISTANCE blocks.
 * What a page world has near a town is not measured here. Mutates the world.
 */
function plantBushes(e, distance, seen) {
  const planted = [], forage = rt.unfed.forage;
  for (let i = 0; i < ANGLES && planted.length < BUSHES * PATCH.length; i++) {
    const a = (2 * Math.PI * i) / ANGLES, x = Math.floor(e.mob.body.x + distance * Math.cos(a)), z = Math.floor(e.mob.body.z + distance * Math.sin(a)), y = standY(x, z);
    if (y !== rt.ground.heightAt(x, z) + 1) continue; // on the ground itself (a roof or a treetop is not where a bush grows)
    if (seen && !forage.book.visible(e.mob.body, [x, y, z])) continue; // a fixture of a case where he sees it must be one his eyes reach (a house in the way hides it)
    for (const [dx, dz] of PATCH) { const px = x + dx, pz = z + dz; if (standY(px, pz) === rt.ground.heightAt(px, pz) + 1) { rt.g.world.setBlock(px, y, pz, ID.berry_bush); planted.push([px, y, pz]); } } // a patch of bushes: a glance reads every second column (knownplaces.js GLANCE_STEP), so a lone plant may fall between
  }
  assert.ok(planted.length > 0, "some bush could be planted on ground");
  console.log(`  FIXTURE: planted ${planted.length} berry bushes ${distance} blocks round ${e.person.name}: ${JSON.stringify(planted)}`);
}
await test("UA seller nearest to the buyer: eats within 1 game day by a booked buy, the card says why", async () => {
  const out = await peopleAtWork(2, keep), shopper = out[0], seller = out.slice(1).sort((a, b) => dist(shopper, a) - dist(shopper, b))[0];
  assert.notEqual(shopper.places.homeLot, seller.places.homeLot, "different households");
  makeUnfed(shopper); makeSeller(seller, "bread");
  const run = await trace(shopper, seller); unmakeSeller(seller, "bread"); keep.add(shopper.person.id);
  if (UNFED_ON) assertAte(run); else console.log(`  BEFORE: ate ${run.biteS !== null} within ${run.sinceT0.toFixed(0)} s, hungry-and-not-on-a-food-step ${run.idleAtHome} s`);
});

await test("UB seller across town: the body walks there and pays at the seller, then eats", async () => {
  const out = await peopleAtWork(3, keep), shopper = out[0], seller = out.slice(1).sort((a, b) => dist(shopper, b) - dist(shopper, a))[0];
  makeUnfed(shopper); makeSeller(seller, "bread");
  const run = await trace(shopper, seller); unmakeSeller(seller, "bread"); keep.add(shopper.person.id);
  if (UNFED_ON) { assertAte(run); assert.ok(run.walked > run.dist0 / 2, `the body really walked (${run.walked.toFixed(0)} blocks for a seller ${run.dist0.toFixed(0)} away)`); } else console.log(`  BEFORE: ate ${run.biteS !== null} within ${run.sinceT0.toFixed(0)} s, hungry-and-not-on-a-food-step ${run.idleAtHome} s`);
});

await test("UC only a fish seller: he does not buy raw fish (the player cannot eat it either: it needs a kiln)", async () => {
  const out = await peopleAtWork(2, keep), shopper = out[0], seller = otherHousehold(out, shopper);
  makeUnfed(shopper); makeSeller(seller, "fish");
  const run = await trace(shopper, seller, OBSERVE_S); unmakeSeller(seller, "fish"); keep.add(shopper.person.id);
  if (UNFED_ON) { assert.equal(run.deals, 0, "no deal: raw fish is not a food he can eat"); assert.ok(!/to buy/.test(run.said ?? ""), "the card never sent him to buy fish he cannot eat"); }
});

await test("UD no coin: on a tab or refused; a refused offer is walked to once, not in a loop", async () => {
  const out = await peopleAtWork(2, keep), shopper = out[0], seller = otherHousehold(out, shopper);
  makeUnfed(shopper, 0); makeSeller(seller, "bread");
  const cmd0 = head.commandLog.length, trips0 = rt.unfed?.trips.get(shopper.person.id) ?? 0;
  for (let s = 0; s < OBSERVE_S; s++) { await play(1); if (commands("pack_down", shopper.person.id, cmd0).some(r => r.cmd.to === "eaten")) break; }
  const errands = [...Array((rt.unfed?.trips.get(shopper.person.id) ?? 0) - trips0)];
  const ate = commands("pack_down", shopper.person.id, cmd0).some(r => r.cmd.to === "eaten"), refused = rt.unfed?.refused.get(shopper.person.id);
  console.log(`  no coin: ate ${ate} (tab), errands made for him ${errands.length}, refusals remembered ${JSON.stringify([...(refused ?? [])])}, said ${JSON.stringify(rt.shop.said.slice(-2))}`);
  unmakeSeller(seller, "bread"); keep.add(shopper.person.id);
  if (UNFED_ON) assert.ok(ate || errands.length <= LOOP_TRIPS_MAX, "a refused offer is not walked to again and again");
});

await test("UE two hungry buyers, one serving: the second is refused and remembers it", async () => {
  const out = await peopleAtWork(3, keep), [a, b] = out, seller = otherHousehold(out, a, b); // a seller of a third household: a household member is not a seller to them (stallbuy.js doorSeller)
  makeUnfed(a); makeUnfed(b); makeSeller(seller, "bread", 1);
  const cmd0 = head.commandLog.length;
  let bites = 0;
  for (let s = 0; s < OBSERVE_S && bites < 2; s++) { await play(1); bites = [a, b].filter(x => commands("pack_down", x.person.id, cmd0).some(r => r.cmd.to === "eaten")).length; }
  const deals = head.commandLog.slice(cmd0).filter(r => r.cmd.kind === "stall_deal" && [a, b].some(x => x.person.id === r.cmd.buyer));
  const refusals = [a, b].map(x => [...(rt.unfed?.refused.get(x.person.id) ?? [])]);
  console.log(`  deals ${deals.length} (${deals.map(r => r.cmd.units).join("+")} units), bites ${bites}, refusals ${JSON.stringify(refusals)}; said ${JSON.stringify(rt.shop.said.slice(-2))}; their cards "${a.mob.doing}" / "${b.mob.doing}"`);
  unmakeSeller(seller, "bread"); keep.add(a.person.id); keep.add(b.person.id);
  if (UNFED_ON) assert.ok(deals.length >= 1 && deals.length <= 2, "a deal was made and no more servings were sold than were listed");
});

await test("UF a sim-day turn in the middle: hungry just before the turn, a seller opens after it; he buys and eats within 1 game day of t0", async () => {
  while (rt.clock % 1 < DAY_TURN_SHARE) await play(SEARCH_STEP_S); // to the end of the sim day
  const people = [...rt.avatars.entries.values()].filter(e => !keep.has(e.person.id) && e.mob?.body && e.places?.homeLot && !rt.stalls.open.has(e.person.id) && !packMeals(e));
  const shopper = people[0], seller = people.slice(1).filter(x => x.places.homeLot !== people[0].places.homeLot).sort((x, y) => dist(shopper, x) - dist(shopper, y))[0], day0 = rt.shop.day();
  makeUnfed(shopper);
  for (const e of rt.avatars.entries.values()) if (e !== shopper && e.bar) e.bar = {hunger: FED_BAR, saturation: 0}; // every other man is fed by the test (peopleAtWork does the same): the two buyers case UE left hungry bought the made seller's whole stock (the commands showed buyers 406 and 365, not the shopper) and he found nothing
  const t0 = rt.clock;
  while (rt.shop.day() === day0) await play(SEARCH_STEP_S); // the day turns: the people view is made again
  makeSeller(seller, "bread"); // a seller opens after the turn: what he knows changed
  const run = await trace(shopper, seller, DS - Math.round((rt.clock - t0) * DS)); unmakeSeller(seller, "bread");
  run.sinceT0 = (rt.clock - t0) * DS;
  console.log(`  day ${day0} -> ${rt.shop.day()}; hungry at t0, bite ${run.biteS === null ? "none" : run.biteS + " s after the seller opened"}, ${run.sinceT0.toFixed(0)} s after t0`);
  if (UNFED_ON) assertAte(run);
});

/** Query. Blocks from a person to his house door. @param {object} e */
const homeDistance = e => { const out = rt.avatars.homeFacts(e).site?.out; return out ? Math.hypot(out[0] - e.mob.body.x, out[1] - e.mob.body.z) : Infinity; };
/**
 * Command. One forage case: an unfed person starting near his house, no coin, nobody sells; bushes are planted `distance` blocks round him (FIXTURE); he must pick and eat his own catch with every pick and bite booked.
 * @param {number} distance @param {boolean} seen - whether the bushes are inside his sight (he sees them: he walks straight to them) or beyond it (he must search)
 */
async function forageCase(distance, seen) {
  const forage = rt.unfed.forage;
  rt.avatars.emergent.duties.set("stall", stallDuty); // the forage cases run on the real day: with the stall duty the market leg of a day is the duty's and the work stretch is one a duty may come in front of (tasks.js collapseWork)
  let awake = await peopleAtWork(1, keep);
  const ready = m => homeDistance(m) < HOME_NEAR && currentOf(m.day).until; // near his door, and his work stretch is one the day lets a duty in front of (tasks.js collapseWork: a day with a market leg keeps the clock's legs and takes no duty at work: reported to mind12)
  for (let tries = 0; !awake.some(ready); tries++) { if (tries >= READY_TRIES) throw new Error(`nobody near his door at an interruptible work stretch in ${READY_TRIES} mornings`); await play(DS); awake = await peopleAtWork(1, keep); }
  const e = awake.find(ready), id = e.person.id;
  forage.glance(e);
  console.log(`  people who know wild food before the fixture: ${[...rt.avatars.entries.values()].filter(m => m.mob && forage.known(m)).length} of ${head.entries.length} (the headless world has no wild plants: tests/frontier_unfed.mjs header)`);
  plantBushes(e, distance, seen);
  forage.glance(e);
  assert.equal(!!forage.known(e), seen, seen ? "he sees the planted bushes from where he stands" : "he cannot see bushes beyond sight");
  makeUnfed(e, 0);
  const t0 = rt.clock, bites0 = forage.biteBy.get(id) ?? 0, cmd0 = head.commandLog.length, plant = forage.known(e) ?? {kind: "berry_bush", x: NaN, z: NaN};
  const idleDoing = new Map();
  let said = null, idle = 0, idleDay1 = 0, firstBiteS = null, lowest = e.bar.hunger;
  console.log(`  ${e.person.name} at ${at(e)} (${homeDistance(e).toFixed(0)} blocks from his door), ${seen ? `sees ${dropOf(plant.kind)} at ${plant.x},${plant.z}` : "sees no wild food"}`);
  for (let s = 0; s < TWO_DAYS_S; s += SAMPLE_S) {
    await play(SAMPLE_S);
    const task = e.day ? currentOf(e.day) : null, words = [task?.place?.doing, rt.avatars.notes.get(id), e.mob.doing].find(x => /has no food at home/.test(x ?? ""));
    if (words) said ??= words;
    if (e.bar.hunger <= SPRINT_BLOCKED && !/asleep/.test(e.mob.doing ?? "") && !FOOD_DUTIES.includes(task?.duty)) { idle += SAMPLE_S; if (s < DS) idleDay1 += SAMPLE_S; const what = `${task?.id}: ${e.mob.doing}`; idleDoing.set(what, (idleDoing.get(what) ?? 0) + SAMPLE_S); }
    lowest = Math.min(lowest, e.bar.hunger);
    if (firstBiteS === null && (forage.biteBy.get(id) ?? 0) > bites0) firstBiteS = +(s + SAMPLE_S).toFixed(1);
    if (s % TRACE_EVERY_S < SAMPLE_S) console.log(`    ${s.toFixed(0)} s: task ${task?.id} duty ${task?.duty ?? "-"}, "${[task?.place?.doing, e.mob.doing].find(x => /has no food/.test(x ?? "")) ?? e.mob.doing}", bar ${e.bar.hunger.toFixed(1)}, bites ${(forage.biteBy.get(id) ?? 0) - bites0}, errand step "${forage.running.get(id)?.errand.now ?? "-"}", at ${at(e)}`);
  }
  const bites = (forage.biteBy.get(id) ?? 0) - bites0, points = bites * pointsOfItem(dropOf(plant.kind)), days = (rt.clock - t0);
  console.log(`  packsOn ${rt.packsOn}; errand ends: ${JSON.stringify(forage.log.filter(l => l.id === id).slice(0, 6))}`);
  console.log(`  ${e.person.name}: first bite after ${firstBiteS} s (bound ${2 * DS}); ${bites} wild bites = ${points} points in ${days.toFixed(2)} game days (his drain about 3-4.5 a day); hungry-and-not-on-a-food-step ${idle.toFixed(0)} s (one full daylight is ${DAYLIGHT_S} s); lowest bar ${lowest.toFixed(1)}, bar now ${e.bar.hunger.toFixed(1)}; wild bites of everyone in the town: ${forage.bites} (stall deals ${commands("stall_deal", id, cmd0).length}); card "${said}"`);
  assert.ok(firstBiteS !== null && firstBiteS <= 2 * DS, "first bite of his own getting within 2 game days of t0");
  const picks = commands("near_up", id, cmd0).filter(r => r.cmd.how === "work" && r.cmd.item === dropOf(plant.kind)), eaten = commands("near_down", id, cmd0).filter(r => r.cmd.item === dropOf(plant.kind));
  console.log(`  booked: ${picks.length} picks (near_up work, ${picks.reduce((s, r) => s + r.cmd.qty, 0)} items) and ${eaten.length} bites (near_down, ${eaten.reduce((s, r) => s + r.cmd.qty, 0)} items) against ${bites} bites counted; glances ${forage.glances}, ${(forage.glanceMs / Math.max(1, forage.glances)).toFixed(2)} ms each (${forage.glanceMs.toFixed(0)} ms in all); hungry and not on a food step: ${[...idleDoing].map(([what, s]) => `${s.toFixed(0)} s ${what}`).join("; ") || "none"}`);
  assert.equal(eaten.reduce((s, r) => s + r.cmd.qty, 0), bites, "every wild bite is a booked pack_down to eaten");
  assert.ok(picks.reduce((s, r) => s + r.cmd.qty, 0) >= bites, "every item eaten was booked as picked first");
  assert.equal(commands("stall_deal", id, cmd0).length, 0, "nothing bought");
  assert.ok(idleDay1 < DAYLIGHT_S, "no full daylight hungry and not on a food step in the first game day (day 2: the bushes are eaten out and the town stock the hunger stop sends him to is not his, see the log)");
  assert.ok(said, "the card said why he picked");
  assert.equal(e.day.outcome.eatenPoints ?? 0, 0, "no bite from the town pot");
}
await test("UG household E (FIXTURE: 3 berry bushes PLANTED by the test 20 blocks away, in his sight; the headless world has no wild plants): nobody sells, no coin: he goes to the bushes he sees, picks with his hands and eats his own catch; every pick and bite booked", () => forageCase(PLANT_DISTANCE, true));
await test("UH household E (FIXTURE: 3 berry bushes PLANTED by the test 75 blocks away, beyond his sight): he knows none, walks on looking, finds them and eats; every pick and bite booked", () => forageCase(FAR_DISTANCE, false));

console.log(`${passed} passed`);
