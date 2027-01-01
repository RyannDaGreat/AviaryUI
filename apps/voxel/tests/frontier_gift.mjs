// Rung G of the unfed ladder, GIFT BY TIE (need4; theory18's bars; invented, not approved by the owner): a hungry villager with no coin, nobody who sells, no food at home, asks his kin and friends in order of tie,
// and the closest one with food to spare brings it to him in person (world/giftbytie.js): the donor takes it from his house crate (booked take), walks to him and hands it over (the actor's give act, booked pack_give); the hungry one eats it (booked bite).
// Case G1 (Glenrock, seed frontier-6, no stalls, no coin): his first donor of the order and a second one hold bread to spare; a STRANGER holds bread to spare too (he must not give while a tied holder is known).
// PREDICTED: a booked bite of bread within MAX_BITE_S of the hunger stop; the giver is the first donor of donorOrder; pack_give booked for every unit that left a crate; the giver keeps one day of his household's need; the card says what happens.
// WRONG: a gift from the stranger; a giver left under his own next day; a gift with no pack_give; no bite. GIFT=off runs the same case with the rung off (the BEFORE): then no pack_give happens and he gets no bread from them.
// Unit cases (pure helpers) first, no town. Run: node tests/frontier_gift.mjs   (about 5 minutes: makes a year-100 sim). Log with tee into agents/.scratchpad/logs.
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {stockHouses} from "../src/game/frontier/match/nearwork.js";
import {currentOf} from "../src/game/frontier/world/day/run.js";
import {SPRINT_BLOCKED, pointsPerUnit, hungerRate} from "../src/game/frontier/world/day/hunger.js";
import {edibleOf} from "../src/game/frontier/world/day/larder.js";
import {FOOD_GOODS} from "../src/game/frontier/world/day/unfed.js";
import {AWAKE_DAY_SHARE, WORKER_BLOCKS, WORKER_JUMPS, drainPoints} from "../src/game/frontier/v9/data.js";
import {donorOrder, giftWords, surplusUnits} from "../src/game/frontier/world/giftbytie.js";

const rel = (id, gender = "f") => ({id, alive: true, gender});
assert.equal(surplusUnits({bread: 5}, {bread: 19.2}, 4, 5.69, "bread"), 3, "5 breads, a day of need for 4 is 22.8 points: 3 breads to spare");
assert.equal(surplusUnits({bread: 1}, {bread: 19.2}, 4, 5.69, "bread"), 0, "less than a day held: nothing to spare");
assert.equal(surplusUnits({}, {bread: 19.2}, 4, 5.69, "bread"), 0, "nothing held");
const kin = {spouse: null, mother: rel(4), father: null, kids: [rel(5, "m")], sibs: [rel(9)]};
assert.deepEqual(donorOrder({kin, friends: [7, 9]}).map(d => `${d.id}${d.rel}`), ["4mother", "5son", "9sibling", "7friend"], "no weights: kin in order (spouse, parent, child, sibling), then friends");
assert.deepEqual(donorOrder({kin, friends: [7, 8], tieWith: {7: 0.9, 8: 0.4, 4: 0.5}}).map(d => d.id), [7, 4, 8, 5, 9], "weights: strongest first; kin without a weight (0) come before friends without one");
assert.equal(giftWords("ask", {rel: "sibling", name: "Agnes Stone", good: "bread"}), "asks sibling Agnes Stone for bread");
console.log("unit cases ok");

const SEED = "frontier-6", TOWN = 2, TICK_S = 0.1, MORNING = Number(process.env.START ?? 0.1) /* day share where the hunger starts: START=0.3 is late, with the dusk 0.1 of a day away (the night is the share 0.4 to 0.93) */, MORNING_END = MORNING + 0.1, SEARCH_STEP_S = 5, SEARCH_MAX_S = 900, BREAD_GRANT = 8, FED_BAR = 18, SAMPLE_S = 0.5, TRACE_EVERY_S = 10;
const MAX_BITE_S = 720; // theory18's bar: first gift bite within 720 daylight seconds of the refusal (invented, not approved by the owner)
const GIFT_ON = process.env.GIFT !== "off";
const REFUSE = process.env.REFUSE === "1"; // G2: the first donor's surplus is gone when he is asked (a stand-in on GiftDesk.spare, said so): the card says it and the second donor gives

const head = await makeNearTown({seed: SEED, townId: TOWN, farming: true}), {rt, sim} = head, w = sim.world, DS = rt.g.ages.daySeconds;
console.log(`near town ${head.town.id} ${head.town.name}: ${head.entries.length} people, day = ${DS} s, gift rung ${GIFT_ON ? "ON" : "OFF (the BEFORE)"}`);
if (!GIFT_ON) rt.unfed.gift.place = () => null;
rt.avatars.emergent.duties.delete("stall"); await Promise.all(rt.stalls.closeAll());
const play = seconds => runNearDays(head, seconds / DS, {tick: TICK_S});
const entry = id => rt.avatars.entries.get(id);
const asked = id => entry(rt.unfed.gift.requests.get(id)?.donor ?? donors[0].id); // the donor of his request now (the trace follows him)
const commands = (kind, from, pick) => head.commandLog.slice(from).filter(r => r.cmd.kind === kind && pick(r.cmd));
const atWork = e => e.mob?.body && e.day && !/asleep/.test(e.mob.doing ?? "") && currentOf(e.day)?.kind === "work" && !currentOf(e.day).duty;
const homeFood = id => rt.packs.houseFood(id).goods;
const dayPoints = drainPoints(AWAKE_DAY_SHARE * DS, WORKER_BLOCKS, WORKER_JUMPS, hungerRate());
/** Query. Whether a household's crate still holds one day of its own need (a donor must never be left under it). @param {number} id @returns {boolean} */
const keepsADay = id => Object.entries(edibleOf(homeFood(id), FOOD_GOODS)).reduce((s, [g, n]) => s + n * pointsPerUnit()[g], 0) >= rt.packs.mealShares(id).length * dayPoints - 1e-9;

/** Command. Plays until someone out at his trade has a house crate, at least one donor of his order (a body, a house, not of his household) and a stranger exists; grants bread to the first two donors and the stranger. @returns {Promise<{r: object, donors: object[], stranger: object}>} */
async function setup() {
  for (const e of rt.avatars.entries.values()) if (e.bar) e.bar = {hunger: FED_BAR, saturation: 0};
  for (let s = 0; s < SEARCH_MAX_S; s += SEARCH_STEP_S) {
    if (rt.clock % 1 >= MORNING && rt.clock % 1 <= MORNING_END) {
      for (const r of rt.avatars.entries.values()) {
        if (!atWork(r) || !r.places?.homeLot) continue;
        await stockHouses(rt, new Set([r.person.id]));
        if (!rt.packs.houseFood(r.person.id)) continue;
        const mates = rt.packs.mealShares(r.person.id), order = donorOrder(r.person), ok = d => entry(d.id)?.mob && entry(d.id).places?.homeLot && entry(d.id).places.homeLot !== r.places.homeLot && !mates.includes(d.id); // another house: a house's crate is shared by its households
        const donors = order.filter(ok).map(d => ({...d, e: entry(d.id)}));
        const tied = new Set([r.person.id, ...order.map(d => d.id)]);
        const stranger = [...rt.avatars.entries.values()].find(e => !tied.has(e.person.id) && e.mob && e.places?.homeLot && !mates.includes(e.person.id) && e.places.homeLot !== r.places.homeLot);
        if (donors.length >= 2 && donors[0].rel !== "friend" && stranger) return {r, donors: donors.slice(0, 2), stranger};
      }
    }
    await play(SEARCH_STEP_S);
  }
  throw new Error(`no person with two kin/friend donors with houses and a stranger within ${SEARCH_MAX_S} s`);
}

const {r, donors, stranger} = await setup(), id = r.person.id;
for (const e of [...donors.map(d => d.e), stranger]) { await rt.sim.command({kind: "founding_grant", person: e.person.id, good: "bread", qty: BREAD_GRANT}); await stockHouses(rt, new Set([e.person.id])); }
for (const other of rt.avatars.entries.values()) { other.person.wants = null; other.person.forSale = null; }
for (const kind of ["bread", "grain", "fish"]) r.town.stock[kind] = 0;
rt.shop.cancelErrand(id); rt.unfed.refused.delete(id);
w.npcs[id].coin = 0; r.bar = {hunger: SPRINT_BLOCKED, saturation: 0};
console.log(`  ${r.person.name} (coin 0, crate food ${JSON.stringify(homeFood(id))}) asks in order ${JSON.stringify(donorOrder(r.person).map(d => `${entry(d.id)?.person.name} ${d.rel}`))}; donors with bread: ${donors.map(d => `${d.e.person.name} (${d.rel}, crate ${JSON.stringify(homeFood(d.id))})`)}; stranger with bread: ${stranger.person.name}`);
assert.ok(!(homeFood(id).bread || homeFood(id).fish), "he has no bread or fish at home");
if (REFUSE) { const real = rt.unfed.gift.spare.bind(rt.unfed.gift); let calls = 0; rt.unfed.gift.spare = d => (d === donors[0].id && calls++ >= 1 ? null : real(d)); console.log("  STAND-IN: the first donor's surplus is gone at the ask"); } // call 0 is the pick, call 1 the ask
const cmd0 = head.commandLog.length, words = new Set();
let biteS = null;
for (let s = 0; s < DS; s += SAMPLE_S) {
  await play(SAMPLE_S);
  const task = r.day && currentOf(r.day), doing = r.mob.doing ?? "", card = [rt.avatars.emergent.destinationOf(r), task?.place?.doing, doing].find(x => /to spare|^asks |^waits for /.test(x ?? "")) ?? doing;
  for (const d of [r, ...donors.map(x => x.e), stranger]) if (/^asks |^waits for |^brings /.test(d.mob.doing ?? "")) words.add(`${d.person.name}: ${d.mob.doing}`);
  if (/to spare|^asks |^waits for /.test(card)) words.add(`${r.person.name}: ${card}`);
  if (s % TRACE_EVERY_S < SAMPLE_S) console.log(`    ${s.toFixed(1)} s: duty ${task?.duty ?? "-"}, "${card}", bar ${r.bar.hunger.toFixed(1)}, day share ${(rt.clock % 1).toFixed(2)}, task ${task?.kind}, mode ${rt.unfed.mode.get(id)}, request ${rt.unfed.gift.requests.get(id)?.state}, donor ${asked(id).person.name} task ${asked(id).day && currentOf(asked(id).day)?.kind}/${asked(id).day && currentOf(asked(id).day)?.duty} "${asked(id).mob.doing}", gifts ${rt.unfed.gift.gifts.length}`);
  if (commands("pack_down", cmd0, c => c.person === id && c.to === "eaten" && c.good === "bread").length) { biteS = +(s + SAMPLE_S).toFixed(1); break; }
}
const gifts = rt.unfed.gift.gifts.filter(g => g.receiver === id), gives = commands("pack_give", cmd0, c => c.to === id);
console.log(`  ${r.person.name}: bite after ${biteS} s; gifts ${JSON.stringify(gifts)}; pack_give ${JSON.stringify(gives.map(g => [g.cmd.person, g.cmd.good, g.cmd.qty]))}; words ${JSON.stringify([...words])}; gift log ${JSON.stringify(rt.unfed.gift.log.map(l => [l.id, l.duty, l.why]))}`);
if (GIFT_ON) {
  assert.ok(biteS !== null && biteS <= MAX_BITE_S, `G1 a booked bite of bread within ${MAX_BITE_S} s (got ${biteS})`);
  assert.ok(gifts.length >= 1, "G1 a gift was handed over");
  const giver = donors[REFUSE ? 1 : 0];
  assert.ok(gifts.every(g => g.donor === giver.id), `G1 the giver is the closest tie with surplus (${giver.e.person.name}, ${giver.rel}), not another donor or the stranger`);
  if (REFUSE) {
    assert.ok(rt.unfed.gift.refusals.some(x => x.receiver === id && x.donor === donors[0].id && x.why === "asked"), "G2 the first donor's refusal (nothing to spare when asked) is logged with its reason");
    assert.ok([...words].some(x => x.includes(`${donors[0].e.person.name} has no bread to spare`)), "G2 the asker's card says the refusal");
    console.log(`ok G2 refusal: ${JSON.stringify(rt.unfed.gift.refusals)}`);
  }
  assert.equal(gives.reduce((n, g) => n + g.cmd.qty, 0), gifts.reduce((n, g) => n + g.units, 0), "G1 every gifted unit is booked (pack_give)");
  assert.ok(gives.every(g => g.cmd.person === giver.id), "G1 every booked gift came out of the giver's pack");
  assert.ok(keepsADay(giver.id), "G1 the giver kept one day of his household's need");
  assert.ok(words.size >= 2, "G1 the cards said what happens (asks / waits / brings)");
  assert.equal(rt.shop.failed.size + rt.stalls.failed.size, 0, "G1 no desk failed");
  console.log("ok G1 kin with food to spare bring it, the closest tie first, booked");
} else {
  assert.equal(gives.length, 0, "BEFORE: with the rung off nobody gives him anything");
  console.log(`BEFORE: pack_give to him in ${DS} s: ${gives.length}; bite ${biteS}`);
}
process.exit(0);
