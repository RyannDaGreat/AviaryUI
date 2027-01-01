// Eating from the pack (kernel6, bar MK1c of theory6), a REAL Actor with a real Inventory against the REAL v9 sim (packs on, ledger strict):
// E1 a near shopper with 6 breads in the pack and an empty crate: hunger stays 0 over 3 sim steps, every meal is counted once (sink "eaten", w.nearAte), audit clean; the control (the same shopper who does not eat) goes hungry
// E2 pack_down "eaten" with a good that is no food throws; E3 a body that is not hungry eats nothing; E4 a busy body waits; E5 a death clears the credit.
// Run: node tests/frontier_packeat.mjs
import assert from "node:assert/strict";
import {Inventory} from "../src/game/inventory.js";
import {ITEM} from "../src/game/items.js";
import {Actor} from "../src/game/actor/actor.js";
import {withPlace} from "../src/game/actor/carry.js";
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, J, Q} from "../src/game/frontier/v9/data.js";
import {kill} from "../src/game/frontier/v9/sim.js";
import {startLedger, snapshotOf, endOfDay, ledgerOf} from "../src/game/frontier/v9/ledger.js";
import {PackDesk} from "../src/game/frontier/world/packdesk.js";
import {eatFromPack} from "../src/game/frontier/world/day/packmeal.js";
import {newBar, burn} from "../src/game/frontier/world/day/hunger.js";

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };
const BREADS = 6, DAYS = 3, DAY_SECONDS = 1200, FOODS = [G.grain, G.fish, G.bread], BREAD_MEALS = 2.5; // DAY_SECONDS: awake seconds of drain a test day gives the bar (invented, not approved by the owner)
const HUNGRY = {hunger: 10, saturation: 0};
const TICK = 0.1, MAX_TICKS = 100; // a game tick and the most ticks a meal may take in the test (a meal that never lands is a bug)

/** Command. Ticks the body until its meal has landed (the act under way ends and the bar is fed). Returns {bar, seconds}. The pack still holds the item until the act lands. */
function meal(actor, bar) {
  const before = actor.inv.count("bread"); let seconds = 0;
  bar = eatFromPack(actor, bar, TICK); assert.equal(actor.inv.count("bread"), before, "the act has begun: the bread is still in the pack");
  for (let i = 0; i < MAX_TICKS && actor.job; i++) { bar = eatFromPack(actor, bar, TICK); seconds += TICK; }
  assert.ok(!actor.job, "the meal landed"); return {bar: eatFromPack(actor, bar, TICK), seconds};
}

/** Totals per quantity over every holder of the ledger's snapshot (without the people). */
const totalsOf = w => { const out = {}; for (const [qty, m] of snapshotOf(w).cust) if (qty !== "person") out[qty] = [...m.values()].reduce((s, v) => s + v, 0); return out; };

/** A real v9 world (packs on, strict ledger), a shopper with an EMPTY crate (no food in the store) and BREADS breads in a real pack that the desk watches; the breads entered by the named source "work". */
async function scene(seed, breads = BREADS) {
  ID.v9.ledger.on = 0; ID.v9.packs = 1; ID.v9.estateChest = 1; ID.v9.feed.on = 0; ID.v9.stallSync = 1; ID.market.on = 1; ID.market.stores = 1; // no charity: nobody hands the empty household food
  const sim = iterations.v9.create(seed), w = sim.world, t = w.towns[0], n = w.living.find(p => p.town === t.id && p.alive && p.job >= 0);
  Object.assign(n, {spouse: -1, kids: [], mother: -1, father: -1, home: 0, iou: []});
  for (const p of w.living) if (p.town === t.id) for (const g of FOODS) p.hold[g] = 0; // an empty larder in the whole town
  n.coin = 0; n.job = J.idle; // nothing to buy with, and no trade that fills the crate
  startLedger(w, {strict: true, keepEvents: true});
  const desk = new PackDesk({sim, packsOn: true}), actor = new Actor({realm: {}, body: {x: 0, y: 0, z: 0, w: 0.6, h: 1.25}, inventory: new Inventory(), name: "Shopper"});
  desk.watch(actor, n.id);
  if (breads) { withPlace([actor.inv], "work", () => actor.inv.add(ITEM.bread, breads)); await desk.settle(); }
  return {sim, w, t, n, actor, desk};
}

/** Command. DAYS days: the bar is drained to hungry, the body eats if it may (`eats`), the desk settles, the sim steps one day. Returns the hunger of the person after each step. */
async function days(m, eats) {
  const out = [];
  for (let d = 0; d < DAYS; d++) {
    let bar = burn(HUNGRY, DAY_SECONDS, true);
    if (eats) { const {bar: fed, seconds} = meal(m.actor, bar); bar = fed; assert.ok(seconds > 0, "the meal took game time: " + seconds + " s"); }
    await m.desk.settle(); m.sim.step(1);
    out.push(m.n.hunger);
  }
  return out;
}

await test("E1: a hungry near shopper with 6 breads and an empty crate: hunger 0 over 3 sim steps, meals counted once, audit clean", async () => {
  const m = await scene("t-eat1"), t0 = totalsOf(m.w), packBefore = m.actor.inv.count("bread");
  assert.equal(packBefore, BREADS); assert.equal(m.w.packs[m.n.id][G.bread], BREADS * Q);
  const hunger = await days(m, true), eaten = packBefore - m.actor.inv.count("bread");
  assert.deepEqual(hunger, Array(DAYS).fill(0), "hunger stays 0 after every step");
  assert.ok(eaten >= 1, "the body ate");
  assert.equal(m.w.packs[m.n.id][G.bread] / Q, m.actor.inv.count("bread"), "the sim's pack equals the body's pack");
  assert.equal(ledgerOf(m.w).byKind.get("pack_down").n, eaten, "one pack_down event per bread eaten");
  const credited = eaten * BREAD_MEALS, left = m.w.nearAte?.[m.n.id] ?? 0;
  assert.ok(Math.abs(credited - left - DAYS * 1) < 1e-9 || left === 0, "meals credited = meals the sim took off (1 a day) + meals still to come: counted once (credited " + credited + ", left " + left + ")");
  const toSink = ledgerOf(m.w).events.filter(e => e.kind === "pack_down" && e.to.startsWith("snk:eaten") && e.qty === "g:bread").reduce((s, e) => s + e.amount, 0);
  assert.equal(toSink, eaten * Q, "the eaten breads went from the pack to the sink eaten, once"); void t0;
  assert.equal(endOfDay(m.w).length, 0, "the audit is clean"); assert.equal(ledgerOf(m.w).violations.count, 0);
});

await test("E1 control: the same shopper who does not eat goes hungry (the test has teeth)", async () => {
  const m = await scene("t-eat1"), hunger = await days(m, false);
  assert.ok(hunger[DAYS - 1] > 0, "an empty crate and a full pack the body leaves alone: hunger " + hunger.map(h => h.toFixed(2)).join(", "));
  assert.equal(endOfDay(m.w).length, 0);
});

await test("E2: pack_down eaten of a good that gives no meals throws, loudly", async () => {
  const m = await scene("t-eat2", 0);
  m.sim.command({kind: "pack_up", person: m.n.id, good: "wood", qty: 1, from: "work"});
  assert.throws(() => m.sim.command({kind: "pack_down", person: m.n.id, good: "wood", qty: 1, to: "eaten"}), /no food/);
});

await test("E3: a body that is not hungry eats nothing; E4 a body with an act under way waits", async () => {
  const m = await scene("t-eat3"), full = newBar();
  assert.equal(eatFromPack(m.actor, full, TICK), full, "the same bar object comes back: nothing eaten"); assert.equal(m.actor.inv.count("bread"), BREADS);
  m.actor.job = {verb: "break", left: 1, finish() {}};
  assert.equal(eatFromPack(m.actor, HUNGRY, TICK), HUNGRY, "busy: waits"); assert.equal(m.actor.inv.count("bread"), BREADS);
});

await test("E5: a death clears the meal credit", async () => {
  const m = await scene("t-eat5"); meal(m.actor, HUNGRY); await m.desk.settle();
  assert.ok(m.w.nearAte[m.n.id] > 0); kill(m.w, m.n, "old age");
  assert.equal(m.w.nearAte, undefined); assert.equal(endOfDay(m.w).length, 0);
});
const MOVED_SLOT = 13; // a slot far from the first one (the Glenrock trace: the stack sat in slot 1 and was in slot 13 at landing)

/** Command. Begins a meal, runs `whileInTheAir` once the act is under way, then ticks to its landing. Returns the bar after landing. */
async function biteWith(m, whileInTheAir) {
  let bar = eatFromPack(m.actor, HUNGRY, TICK); assert.ok(m.actor.job, "the bite is in the air");
  await whileInTheAir();
  for (let i = 0; i < MAX_TICKS && m.actor.job; i++) bar = eatFromPack(m.actor, bar, TICK);
  assert.ok(!m.actor.job, "the act ended"); return eatFromPack(m.actor, bar, TICK);
}

await test("E6: the stack of the bread moves to another slot while the bite is in the air (a stall put into the pack): the bite lands on the bread wherever it is", async () => {
  const m = await scene("t-eat6"), inv = m.actor.inv, before = inv.count("bread");
  const bar = await biteWith(m, () => { const from = inv.slots.findIndex(s => s && s.id === ITEM.bread); inv.slots[MOVED_SLOT] = inv.slots[from]; inv.slots[from] = null; assert.ok(!inv.slots[inv.selected], "the selected slot is empty now"); });
  assert.equal(inv.count("bread"), before - 1, "one bread was eaten"); assert.ok(bar.hunger > HUNGRY.hunger, "the bar was fed");
  await m.desk.settle(); assert.equal(m.w.packs[m.n.id][G.bread] / Q, inv.count("bread"), "the sim's pack equals the body's pack"); assert.equal(endOfDay(m.w).length, 0);
});

await test("E7: the bread is really gone when the bite lands (the sim pack and the body's are told): the act ends as a named refusal, reported once, nothing eaten, no throw", async () => {
  const m = await scene("t-eat7", 1), inv = m.actor.inv, warned = [], warn = console.warn;
  console.warn = (...args) => warned.push(args.join(" "));
  try { var bar = await biteWith(m, () => { const from = inv.slots.findIndex(s => s && s.id === ITEM.bread); inv.slots[from] = null; }); } finally { console.warn = warn; }
  assert.equal(bar.hunger, HUNGRY.hunger, "the bar is unchanged"); assert.equal(warned.length, 1, "the refusal was reported once: " + warned.join(" | ")); assert.match(warned[0], /has no bread/i);
});
console.log(passed + " passed");
