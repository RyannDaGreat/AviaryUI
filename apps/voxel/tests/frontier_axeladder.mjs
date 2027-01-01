// A woodcutter who starts with NOTHING (no axe in his store, nothing in his crates) gets an axe by the tool ladder (toolladder.js: own store, buy, by hand at a bench) and fells trees, in towns 0 and 4 of the v9 demo seed.
// Before: his store held no axe and the errand failed "has no Rubble Axe" for ever (529 failed errands in town 0 in one day): 0 trees felled. Fails on the old code at A1.
// Prints per town: game hours from the start of the run to the axe in his pack, to his first fell, the tier of the axe he made, trees felled in the day.
// Run: node tests/frontier_axeladder.mjs   (minutes: each town's sim is run to the demo year)   DAYS=2 for more days.
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {markNearWork, markNearEat} from "../src/game/frontier/match/nearwork.js";
import {toolNeeds, ladderPlan, usesLeft} from "../src/game/frontier/world/toolladder.js";
import {recipes, TIERS} from "../src/game/items.js";

/** Every hatchet a woodcutter may fell with (the test reads the items, not the product's list: the old code has none). */
const AXE_KEYS = TIERS.map(t => `${t.key}_hatchet`);

const TOWNS = process.env.TOWNS ? process.env.TOWNS.split(",").map(Number) : [4] /* the plan's town with a woodcutter (probe: the most populous town, 2, has none: it has sawyers) */, DAYS = Number(process.env.DAYS ?? 2), SEED = Number(process.env.SEED ?? 12345);
/** Ticks between two markings of the near workers (the same as frontier_nearwork's CHECK_EVERY_TICKS). */
const MARK_EVERY_TICKS = 50, HOURS_PER_DAY = 24;
/** A woodcutter must hold an axe and fell within this many game hours of the start (measured, see the printed hours; not approved by the owner). */
const MAX_HOURS_TO_FELL = 36;
let seed = SEED; Math.random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; // seeded: leaf drops are chance (Math.random replaced inside this test process only)

// The pure parts first.
assert.deepEqual(ladderPlan(toolNeeds(recipes, "rubble_hatchet"), {head: 0, sticks: 0, planks: 0, logs: 0, bench: false}), {headShort: 3, logsShort: 2, plankCrafts: 2, stickCrafts: 1, makeBench: true, planksNeeded: 6}, "L0 a hatchet from nothing");
assert.deepEqual(ladderPlan(toolNeeds(recipes, "wood_hatchet"), {head: 0, sticks: 0, planks: 0, logs: 0, bench: true}), {headShort: 0, logsShort: 2, plankCrafts: 2, stickCrafts: 1, makeBench: false, planksNeeded: 5}, "L1 a wood hatchet at a bench takes 3 planks and 2 for sticks: 5 planks, 2 logs");
assert.equal(usesLeft([{id: 7, n: 1, dur: 40}, null, {id: 7, n: 1, dur: 90}], 7), 90, "L2 wear");

for (const wanted of TOWNS) { // undefined = the default town (the plan's most populous: the plan changes, town ids do not stay)
  const head = await makeNearTown({townId: wanted, farming: true, errands: ["woodcutter"]});
  const townId = head.entries[0].town.id;
  console.log(`town ${townId} is the town under test`);
  assert.ok(head.entries.some(e => e.person.job === "woodcutter"), `A00 town ${townId} has a woodcutter (the plan changes: pass TOWNS=<id> if not)`);
  const clock0 = head.rt.clock, hours = () => (head.rt.clock - clock0) * HOURS_PER_DAY;
  const seen = new Map(); // person id -> {axeAt, firstFellAt, fells, lastFelled, tier}
  let ticks = 0;
  const onTick = async h => {
    if (ticks++ % MARK_EVERY_TICKS === 0) { await markNearWork(h, ["woodcutter"]); await markNearEat(h, h.entries.filter(e => e.mob).map(e => e.person.id)); }
    for (const e of h.entries) {
      if (e.person.job !== "woodcutter" || !e.mob) continue;
      const actor = h.rt.actors.byPerson.get(e.person.id);
      if (!actor) continue;
      const s = seen.get(e.person.id) ?? {axeAt: null, firstFellAt: null, fells: 0, lastFelled: null, tier: null, start: Object.fromEntries(AXE_KEYS.map(k => [k, actor.count(k)]))};
      seen.set(e.person.id, s);
      const axe = AXE_KEYS.find(k => actor.count(k) > 0);
      if (axe && s.axeAt === null) { s.axeAt = hours(); s.tier = axe; }
      if (actor.lastFelled && actor.lastFelled !== s.lastFelled) { s.lastFelled = actor.lastFelled; s.fells++; s.firstFellAt ??= hours(); }
    }
  };
  await runNearDays(head, DAYS, {onTick});
  const record = head.rt.actors.trades.record, counts = {};
  for (const r of record) counts[r.what] = (counts[r.what] ?? 0) + 1;
  console.log(`town ${townId} errand record: ${JSON.stringify(counts)}; first reasons:`, [...new Set(record.filter(r => r.why).map(r => r.why))].slice(0, 5));
  console.log(`town ${townId} shop errands: ${JSON.stringify([...head.rt.shop.errands.entries()])}; shop said: ${JSON.stringify(head.rt.shop.said.slice(-5))}`);
  { // the words of a purchase wait name the tool the caller makes (a farmer's card must not say "his axe")
    const trades = head.rt.actors.trades, e = head.entries.find(x => x.person.job === "woodcutter" && x.mob), shop = head.rt.shop;
    if (shop.activeErrand(e.person.id)) shop.cancelErrand(e.person.id);
    assert.throws(() => trades.buyWait(e, {}, "wood", 2, "logs", "hoe"), /cannot make his hoe: 2 logs short/, `W1 town ${townId}: the wait says the caller's tool`);
    assert.throws(() => trades.buyWait(e, {}, "wood", 2, "logs"), /cannot make his axe: 2 logs short/, `W2 town ${townId}: the default is the axe`);
    shop.cancelErrand(e.person.id);
  }
  const woods = [...seen.entries()];
  assert.ok(woods.length, `A0 town ${townId}: a woodcutter has a body`);
  for (const [id, s] of woods) console.log(`town ${townId} woodcutter ${id}: started with ${JSON.stringify(s.start)}; axe at ${s.axeAt?.toFixed(2)} h (${s.tier}); first fell at ${s.firstFellAt?.toFixed(2)} h; trees felled in ${DAYS} day(s): ${s.fells}`);
  assert.ok(woods.every(([, s]) => Object.values(s.start).every(n => n === 0)), `A1 town ${townId}: he starts with no axe (the store holds none)`);
  const best = woods.filter(([, s]) => s.firstFellAt !== null).sort((a, b) => a[1].firstFellAt - b[1].firstFellAt)[0];
  assert.ok(best, `A2 town ${townId}: a woodcutter who started with nothing got an axe and felled a tree`);
  assert.ok(best[1].firstFellAt <= MAX_HOURS_TO_FELL, `A3 town ${townId}: first fell within ${MAX_HOURS_TO_FELL} game hours (was ${best[1].firstFellAt.toFixed(2)})`);
}
console.log("axeladder ok");
process.exit(0);
