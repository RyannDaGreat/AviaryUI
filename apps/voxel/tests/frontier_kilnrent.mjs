// Rung R of the unfed ladder (need5; main's ruling 12-31, invented, not approved by the owner): a hungry villager whose household holds wheat, who finds no bread to buy and has NO kiln on his lot, rents the kiln of another
// household (world/homekiln.js rentFor): he takes the wheat of one batch plus the toll (KILN_TOLL_WHEAT, a STAND-IN) out of his crate, walks to the owner, hands the toll over (booked pack_give), bakes at the owner's kiln and eats.
// BUILD: the PAGE's (createDemoSim with the ?real=1 settings, year 100, frontier-6; as tests/frontier_grainbuy.mjs). TOWN is chosen by rule: the first town of the world with a baker (sim.people job "baker").
// R1 PREDICTED: bite of bread within 1 game day of the hunger stop; the toll left his crate and reached the owner as a pack_give of wheat; his card says "rents <owner>'s kiln"; the owner's card says he lets the kiln.
// R2 (owners refuse: every kiln owner is baking): no rent, no toll paid, the card says "<owner> is baking: no kiln to rent" and goes on to the next rung. RENT=off runs R1 with the rung off (the BEFORE): no bread from the wheat.
// Run: node tests/frontier_kilnrent.mjs  (several minutes: makes a year-100 page-build sim). Log with tee into agents/.scratchpad/logs.
import assert from "node:assert/strict";
import {makeNearTown, runNearDays, NEAR_SWITCHES} from "../src/game/frontier/match/neartown.js";
import {createDemoSim, demoSettingsOf} from "../src/game/frontier/world/demosim.js";
import {stockHouses} from "../src/game/frontier/match/nearwork.js";
import {currentOf} from "../src/game/frontier/world/day/run.js";
import {SPRINT_BLOCKED} from "../src/game/frontier/world/day/hunger.js";
import {isHungry} from "../src/game/frontier/world/day/unfed.js";
import {KILN_TOLL_WHEAT} from "../src/game/frontier/world/homekiln.js";
import {ID} from "../src/game/frontier/v9/data.js";
import {DEMO} from "../src/game/frontier/world/age.js";

const SEED = "frontier-6", TICK_S = 0.1, MORNING = 0.05, MORNING_END = 0.15, /* share of the day, 0 sunrise 0.25 noon 0.5 sunset (tasks.js SUNSET): a walk to a neighbour's kiln needs the light */ SEARCH_STEP_S = 5, SEARCH_MAX_S = 1800, COIN = 100, WHEAT_UNITS = 9, FED_BAR = 18, SAMPLE_S = 0.5, TRACE_EVERY_S = 30, REFUSE_OBSERVE_S = 60, HOURS_PER_DAY = 24, SUNSET_SHARE = 0.5;
const RENT_ON = process.env.RENT !== "off";

Object.assign(ID.v9, NEAR_SWITCHES); ID.market.on = 1; ID.market.stores = 1; // the near switches first, then the page's set on top (as frontier_grainbuy)
const sim = createDemoSim("v9", SEED, undefined, demoSettingsOf("v9", "?real=1"));
Object.assign(ID.v9, NEAR_SWITCHES); sim.step(DEMO.years * sim.snapshot().daysPerYear);
const TOWN = sim.world.towns.findIndex((_, id) => sim.people(id).some(v => v.job === "baker"));
assert.notEqual(TOWN, -1, "no town of the world has a baker (a far finding)");
const head = await makeNearTown({seed: SEED, townId: TOWN, farming: true, sim}), {rt} = head, w = sim.world, DS = rt.g.ages.daySeconds, kiln = rt.unfed.kiln;
console.log(`BUILD page (real=1, ${SEED}, year ${DEMO.years}); near town ${head.town.id} ${head.town.name}: ${head.entries.length} people, day = ${DS} s, rent rung ${RENT_ON ? "ON" : "OFF (the BEFORE)"}, toll ${KILN_TOLL_WHEAT} wheat (STAND-IN)`);
const rentOffers = kiln.rentFor.bind(kiln); // the real offers, for choosing the case in both arms
if (!RENT_ON) kiln.rentFor = () => ({best: null, refused: []});
rt.avatars.emergent.duties.delete("stall"); await Promise.all(rt.stalls.closeAll()); // no stalls: nobody sells bread
const play = seconds => runNearDays(head, seconds / DS, {tick: TICK_S, marks: true}); // marks: the page's syncNear (who has a body is marked near: the bakers draw, bodies eat from the crate)
const commands = (kind, from, f = () => true) => head.commandLog.slice(from).filter(r => r.cmd.kind === kind && f(r.cmd));
const atWork = e => e.mob?.body && e.day && !/asleep/.test(e.mob.doing ?? "") && currentOf(e.day)?.kind === "work" && !currentOf(e.day).duty;
const crateWheat = e => rt.packs.houseFood(e.person.id).goods.grain ?? 0;
const taken = new Set();

/** Command. Plays until a person out at his trade with a home, no kiln of his own, and (when `agreed`) a kiln owner who agrees now is found; his household gets WHEAT_UNITS of grain (a FIXTURE) and must hold no bread or fish. @param {boolean} agreed @returns {Promise<object>} the entry */
async function candidate(agreed) {
  for (const e of rt.avatars.entries.values()) if (e.bar && !taken.has(e.person.id)) e.bar = {hunger: FED_BAR, saturation: 0};
  for (let s = 0; s < SEARCH_MAX_S; s += SEARCH_STEP_S) {
    if (rt.clock % 1 >= MORNING && rt.clock % 1 <= MORNING_END) {
      for (const e of rt.avatars.entries.values()) {
        if (taken.has(e.person.id) || !atWork(e) || !e.places?.homeLot || rt.stalls.open.has(e.person.id) || kiln.kilnOf(e) || (agreed && !rentOffers(e).best)) continue;
        await rt.sim.command({kind: "founding_grant", person: e.person.id, good: "grain", qty: WHEAT_UNITS}); await stockHouses(rt, new Set([e.person.id]));
        const food = rt.packs.houseFood(e.person.id);
        if (food && !food.goods.bread && !food.goods.fish && (food.goods.grain ?? 0) >= WHEAT_UNITS) return e; // the wheat must really be in his crate (with the near marks on the household's grain can go elsewhere) // a household with bread or fish at home eats that: not this case
      }
    }
    await play(SEARCH_STEP_S);
  }
  throw new Error(`no person without a kiln${agreed ? " and with a kiln owner who agrees" : ""} out at his trade within ${SEARCH_MAX_S} s`);
}
/** Command. Makes him hungry at the stop with coin and nothing to eat at home but wheat, and nobody to buy from. @param {object} e */
function makeUnfed(e) {
  for (const other of rt.avatars.entries.values()) { other.person.wants = null; other.person.forSale = null; }
  for (const kind of ["bread", "grain", "fish"]) e.town.stock[kind] = 0;
  rt.shop.cancelErrand(e.person.id); rt.unfed.refused.delete(e.person.id); kiln.failedOn.delete(e.person.id);
  w.npcs[e.person.id].coin = COIN; e.bar = {hunger: SPRINT_BLOCKED, saturation: 0};
}

// R1
const e = await candidate(true), id = e.person.id; taken.add(id);
const owner = rentOffers(e).best.owner, ownerId = owner.person.id;
console.log(`  R1: ${e.person.name} (no kiln of his own) rents from ${owner.person.name} (${owner.person.job}); crate wheat ${crateWheat(e)}`);
makeUnfed(e);
const cmd0 = head.commandLog.length, wheat0 = crateWheat(e), words = new Set(), ownerWords = new Set(), t0 = rt.clock;
let biteS = null;
for (let s = 0; s < DS; s += SAMPLE_S) {
  await play(SAMPLE_S);
  if (!e.mob) throw new Error(`${e.person.name} has no body at ${s} s (log ${JSON.stringify(kiln.log.filter(l => l.id === id))})`);
  const task = e.day && currentOf(e.day), doing = e.mob.doing ?? "", card = [rt.avatars.emergent.destinationOf(e), task?.place?.doing, doing].find(x => /rents|has no bread to buy|has no food at home/.test(x ?? "")) ?? doing, note = rt.avatars.notes?.get(ownerId);
  if (/rents/.test(card)) words.add(card);
  if (note) ownerWords.add(note);
  if (s % TRACE_EVERY_S < SAMPLE_S) console.log(`    ${s.toFixed(1)} s: duty ${task?.duty ?? "-"} (${task?.kind}, day fraction ${(rt.clock % 1).toFixed(3)}, hungry ${isHungry(e.bar)}), "${card}", bar ${e.bar.hunger.toFixed(1)}, crate wheat ${crateWheat(e)}; owner note "${note ?? ""}"; kiln log ${JSON.stringify(kiln.log.filter(l => l.id === id).map(l => l.why))}`);
  if (commands("pack_down", cmd0, c => c.person === id && c.to === "eaten" && c.good === "bread").length) { biteS = +(s + SAMPLE_S).toFixed(1); break; }
}
const tolls = commands("pack_give", cmd0, c => c.person === id && c.to === ownerId && c.good === "grain"), wheat1 = crateWheat(e);
console.log(`  ${e.person.name}: bite of bread after ${biteS} s (${biteS === null ? "-" : (biteS / DS * HOURS_PER_DAY).toFixed(2)} game hours); wheat in the crate ${wheat0} -> ${wheat1}; toll pack_give ${JSON.stringify(tolls.map(r => r.cmd.qty))}; rents ${JSON.stringify(kiln.rents)}; card ${JSON.stringify([...words])}; owner card ${JSON.stringify([...ownerWords])}; kiln log ${JSON.stringify(kiln.log.filter(l => l.id === id).map(l => l.why))}`);
if (RENT_ON) {
  assert.ok(biteS !== null, "R1 a booked bite of bread (pack_down to eaten) within one game day");
  assert.equal(tolls.reduce((n, r) => n + r.cmd.qty, 0), KILN_TOLL_WHEAT, "R1 the toll reached the owner as a booked pack_give of wheat");
  assert.ok(wheat1 <= wheat0 - 3 - KILN_TOLL_WHEAT, "R1 the wheat of one batch and the toll left his crate (booked takes)");
  assert.ok([...words].some(x => x.includes(`${owner.person.name}'s kiln`)), "R1 his card says he rents the owner's kiln");
  assert.ok([...ownerWords].some(x => x.includes(e.person.name)), "R1 the owner's card says who uses his kiln");
  assert.equal(rt.shop.failed.size + rt.stalls.failed.size, 0, "R1 no desk failed");
  console.log("ok R1 no kiln of his own: he rents one, pays the toll, bakes and eats");
} else {
  const lateOrNone = biteS === null || biteS > DS * (SUNSET_SHARE - MORNING_END); // a bite after the sun has set is the gift rung's (kin, the next day's start), not the wheat's
  assert.ok(lateOrNone, "BEFORE: with the rung off he gets no bread from his wheat in the daylight");
  assert.equal(tolls.length + kiln.rents.length, 0, "BEFORE: no rent, no toll");
  console.log(`BEFORE: first bread after ${biteS === null ? "none" : `${biteS} s (${(biteS / DS * HOURS_PER_DAY).toFixed(2)} game hours)`} in ${DS} s, crate wheat ${wheat0} -> ${wheat1}`);
  process.exit(0);
}

// R2: every kiln owner is baking
const f = await candidate(true); // one who would rent but for the refusal (a person with no offer at all has nothing to refuse) taken.add(f.person.id);
const baking = new Set(); for (const o of rt.avatars.entries.values()) if (o !== f && o.mob?.body) baking.add(o.person.id);
for (const oid of baking) rt.bakers.busy.add(oid); // FIXTURE (said so): the owners are all baking now
makeUnfed(f);
const cmdF = head.commandLog.length, fWords = new Set(); let rented = false;
for (let s = 0; s < REFUSE_OBSERVE_S; s += SAMPLE_S) {
  await play(SAMPLE_S);
  const task = f.day && currentOf(f.day), card = [rt.avatars.emergent.destinationOf(f), task?.place?.doing, f.mob.doing].find(x => /no kiln to rent|rents/.test(x ?? "")) ?? "";
  if (card) fWords.add(card);
  if (/rents/.test(card)) rented = true;
  if (s % TRACE_EVERY_S < SAMPLE_S) console.log(`    R2 ${s.toFixed(1)} s: duty ${task?.duty ?? "-"} (${task?.kind}), "${f.mob.doing}", bar ${f.bar.hunger.toFixed(1)}, refusals ${JSON.stringify(kiln.rentFor(f).refused.map(r => `${r.owner.person.name} ${r.why}`))}`);
}
for (const oid of baking) rt.bakers.busy.delete(oid);
const paid = commands("pack_give", cmdF, c => c.person === f.person.id && c.good === "grain");
console.log(`  R2: ${f.person.name}: card ${JSON.stringify([...fWords])}; toll pack_give ${paid.length}`);
assert.ok(!rented && paid.length === 0, "R2 no rent and no toll while every owner is baking");
assert.ok([...fWords].some(x => /is baking: no kiln to rent/.test(x)), "R2 the card says the owner is baking and there is no kiln to rent");
console.log("ok R2 owners refuse: no toll paid, the card says why");
process.exit(0);
