// The baker's draw (market15, main's ruling R1 of 12-31, not approved by the owner): a baker draws only what he can BAKE in the work seconds he has left and CARRY (wheat, then the loaves, with the coin slots free); never his whole pack.
// D0 the pure rules (drawFor, workSecondsLeft). D1 a real town on the page's own settings and marks (real=1, rt.nearMarks, bodies, actors): the first town (by id) with a working-age baker whose store gives him wheat
// (a town where no baker draws does not test the draw and is skipped, and said so); two game days; every draw is at most what a full work day bakes (3 wheat x floor(100.8 s / CRAFT_SECONDS)), a baker who drew keeps the
// coin slots free, and no bread or wheat lies as a drop (the old draw took the whole pack, 2304 wheat).
// Run: node tests/frontier_bakerdraw.mjs   (some minutes: makes a year-100 sim, then one near town per candidate)
import assert from "node:assert/strict";
import * as baker from "../src/game/frontier/world/bakerwork.js"; // a namespace: on the old code D1 must fail on its own numbers, not on a missing import
import {COIN_SLOTS} from "../src/game/frontier/world/stallsale.js";
import {WORK_FROM, RETIRED_AGE, LEGS} from "../src/game/frontier/world/schedule.js";
import {CRAFT_SECONDS} from "../src/game/actor/actor.js";
import {ITEM} from "../src/game/items.js";
import {makeNearTown, runNearDays, NEAR_SWITCHES} from "../src/game/frontier/match/neartown.js";
import {createDemoSim, demoSettingsOf, setBodySettings} from "../src/game/frontier/world/demosim.js";
import {ID} from "../src/game/frontier/v9/data.js";
import {nearMarksOf} from "../src/game/frontier/match/nearwork.js";
import {DEMO} from "../src/game/frontier/world/age.js";

const SEED = "frontier-6", TICK_S = 0.25, DAYS = 2, WHEAT_PER_LOAF = 3, DAY_S = 720;
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };
const PACK = {workSeconds: 100.8, secondsPerLoaf: 4, slots: 36, wheatStack: 64, loafStack: 64, coinSlots: 3, held: 0, wanted: 99 /* demand is not under test here: frontier_bakerplan */};
const MAX_WHEAT = WHEAT_PER_LOAF * Math.floor(DAY_S * LEGS.filter(l => l.name === "work").reduce((s, l) => s + l.to - l.from, 0) / CRAFT_SECONDS);

const D0 = () => {
  const {drawFor, workSecondsLeft} = baker;
  assert.deepEqual(drawFor(PACK), {wheat: 75, loaves: 25, limit: "kiln"}, "a full work day: 25 loaves from 75 wheat");
  assert.deepEqual(drawFor({...PACK, slots: 5}), {wheat: 63, loaves: 21, limit: "pack"}, "two slots to use: 63 wheat in one, 21 loaves in the other");
  assert.deepEqual(drawFor({...PACK, held: 30}), {wheat: 45, loaves: 25, limit: "kiln"}, "what he holds counts");
  assert.deepEqual(drawFor({...PACK, workSeconds: 3}), {wheat: 0, loaves: 0, limit: "kiln"}, "no time for a loaf");
  assert.deepEqual(drawFor({...PACK, slots: 3}), {wheat: 0, loaves: 0, limit: "pack"}, "no room beyond the coin slots");
  assert.ok(Math.abs(workSecondsLeft(0, DAY_S) - 100.8) < 1e-9);
  assert.ok(Math.abs(workSecondsLeft(0.4, DAY_S) - 28.8) < 1e-9);
  assert.equal(workSecondsLeft(0.9, DAY_S), 0);
};

const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", {...settings, actors: null});
Object.assign(ID.v9, NEAR_SWITCHES); ID.market.on = 1; ID.market.stores = 1;
const sim = createDemoSim("v9", SEED, undefined, settings);
Object.assign(ID.v9, NEAR_SWITCHES, {tabs: settings.tabs, tabHouse: settings.tabs, wantsHeld: settings.tabs});
sim.step(DEMO.years * sim.snapshot().daysPerYear);
const wheat = ITEM.wheat, bread = ITEM.bread, GRANT_WHEAT = 2304 /* 36 slots of 64: what the old draw took (Rolf Tanner) */;

/** Query. The ids (ascending) of the alive towns that have a baker of working age. @returns {number[]} */
const townsWithBaker = () => sim.snapshot().towns.filter(t => t.alive !== false && sim.people(t.id).some(p => p.job === "baker" && p.age >= WORK_FROM && p.age < RETIRED_AGE)).map(t => t.id);

/**
 * Command (plays DAYS game days of the town on the shared sim). Per marked baker: the most wheat and loaves in his pack, his fewest empty slots, and what the bakers' desk says he took; plus the wheat and bread lying as drops.
 * @returns {Promise<{town: string, seen: Map<number, object>, said: string[], spilled: number}>}
 */
async function playTown(townId) {
  const head = await makeNearTown({seed: SEED, townId, sim, farming: true}), {rt} = head; // farming gives the realm a drop list: a body that has no room drops items on the ground
  for (const e of rt.avatars.entries.values()) if (e.person.job === "baker") await head.sim.command({kind: "founding_grant", person: e.person.id, good: "grain", qty: GRANT_WHEAT}); // THE RIG: the sim lists a baker's wheat for sale (it is not free in his store: market14, Dunfell, 1728 wheat listed, 29 drawn), so no town of the page's seed has a baker with a pack's worth of free wheat; the grant gives every baker a full pack's worth, as the old draw took
  rt.bakers.planOf = () => ({soldDays: [0, 0, 0], household: 1, unsold: 0, wanted: 99}); // THE RIG: this test is about the kiln and pack limits of a draw; the demand plan (loaves unsold on his stall: 0 loaves today in Ashglade) is frontier_bakerplan's
  const marks = nearMarksOf(rt); // the page's runtime keeps its marks here; runNearDays({marks: true}) syncs them every tick like the page
  const seen = new Map(), bakers = () => [...rt.avatars.entries.values()].filter(e => e.person.job === "baker" && marks.work.has(e.person.id));
  const onTick = async () => {
    for (const e of bakers()) {
      const id = e.person.id, a = rt.stalls.actorOf(e), r = seen.get(id) ?? {name: e.person.name, maxWheat: 0, loaves: 0, worstFree: Infinity};
      r.maxWheat = Math.max(r.maxWheat, a.count("wheat")); r.loaves = Math.max(r.loaves, a.count("bread"));
      r.worstFree = Math.min(r.worstFree, a.inv.slots.filter(s => !s).length);
      seen.set(id, r);
    }
  };
  rt.clock = 1;
  await runNearDays(head, DAYS, {tick: TICK_S, onTick, marks: true});
  const spilled = rt.actors.realm.drops.list.filter(d => d.stack.id === wheat || d.stack.id === bread).reduce((s, d) => s + d.stack.n, 0);
  return {town: `${head.town.name} id ${townId}`, seen, said: rt.bakers.said, spilled};
}

const tooks = said => said.map(s => Number(/took (\d+) wheat/.exec(s)?.[1] ?? 0));
const played = await playTown(townsWithBaker()[0]); // the rule: the lowest town id with a working-age baker
console.log(`town ${played.town}: bakers ${played.seen.size}, draws ${JSON.stringify(tooks(played.said))}, spilled wheat+bread ${played.spilled}`);
for (const b of played.seen.values()) console.log(`  ${b.name}: most wheat in pack ${b.maxWheat}, most loaves ${b.loaves}, fewest empty slots ${b.worstFree}`);

await test("D1 the draw is what a work day bakes and the pack carries", () => {
  assert.ok(tooks(played.said).some(n => n > 0), "no baker drew any wheat: the rig's grant did not reach a store");
  for (const n of tooks(played.said)) assert.ok(n <= MAX_WHEAT, `a baker took ${n} wheat, more than a work day's ${MAX_WHEAT}`);
  assert.equal(played.spilled, 0, "bread or wheat lies as a drop");
  for (const b of played.seen.values()) if (b.maxWheat > 0) assert.ok(b.worstFree >= COIN_SLOTS, `${b.name}'s pack had only ${b.worstFree} empty slots while he baked (coin needs ${COIN_SLOTS})`);
});
await test("D0 the pure rules", D0);
console.log(`${passed} passed`);
