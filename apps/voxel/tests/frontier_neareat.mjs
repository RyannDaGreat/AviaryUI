// near_eat (frontier/v9/packs.js, kernel9; main's ruling, not approved by the owner): the sim feeds a person whose BODY eats NOTHING; the only eating is the body's meal, booked once (pack_down "eaten").
// NE1 a marked person's store, hunger and health are untouched by a day step, an unmarked neighbour of the same household is fed as before (the control).
// NE2 the body's meal (pack_up from the store, pack_down "eaten") books ONE eating: the store loses it once, no meal credit is kept (nothing to subtract it from), a day step after it feeds nobody twice.
// NE3 "off" gives the person back to the sim's eating (the store, now the pool, is eaten by the sim again); the switch off or a dead person throws; a death clears the mark.
// Run: node tests/frontier_neareat.mjs
import assert from "node:assert/strict";
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q} from "../src/game/frontier/v9/data.js";
import {kill} from "../src/game/frontier/v9/sim.js";
import {moveFood} from "../src/game/frontier/v9/help.js";
import {hungerOfFood} from "../src/game/frontier/v9/bodyhunger.js";
import {openMembers, drawHeld} from "../src/game/frontier/v9/goods.js";
import {startLedger, endOfDay, ledgerOf} from "../src/game/frontier/v9/ledger.js";

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };
const MEAL_STORE = 40, DAY_STEPS = 1;

/** A real v9 world (packs and nearEat on, ledger strict) with two living adults of a town, both given the same grain store. */
function scene(seed) {
  ID.v9.ledger.on = 0; ID.v9.packs = 1; ID.v9.nearEat = 1; ID.v9.nearCrate = 1;
  const sim = iterations.v9.create(seed), w = sim.world, [a, b] = w.living.filter(p => p.alive && p.town >= 0 && p.job >= 0);
  for (const n of [a, b]) { n.spouse = -1; n.kids = []; n.mother = n.father = -1; n.iou = []; n.hold[G.grain] = MEAL_STORE * Q; n.hold[G.bread] = 0; n.hunger = 0; n.coin = 0; }
  startLedger(w, {strict: true, keepEvents: true});
  return {sim, w, a, b};
}
/** Query. Centi-units of person id that left to the sink eaten in the ledger events (the store or the pack). */
const ateOf = (w, id) => ledgerOf(w).events.filter(e => e.to.startsWith("snk:eaten") && e.from.endsWith("p" + id)).reduce((s, e) => s + e.amount, 0);
const eater = (m, person, on = true) => m.sim.command({kind: "near_eat", person, on});
const up = (m, n, qty) => m.sim.command({kind: "pack_up", person: n.id, good: "grain", qty, from: "store"});
const down = (m, n, qty, extra = {}) => m.sim.command({kind: "pack_down", person: n.id, good: "grain", qty, to: "eaten", ...extra});

await test("NE1: a day step leaves a marked person's store, hunger and health alone; the unmarked control is fed", () => {
  const m = scene("t-neareat1"), {w, a, b} = m;
  eater(m, a.id);
  const hunger = a.hunger, health = a.health;
  m.sim.step(DAY_STEPS);

  assert.equal(ateOf(w, a.id), 0, "the sim ate none of the marked person (the store only spoiled a little)"); assert.ok(ateOf(w, b.id) > 0, "the unmarked control was fed from its store"); assert.equal(a.hunger, hunger); assert.equal(a.health, health);

  assert.equal(ledgerOf(w).mismatches.count, 0); assert.equal(endOfDay(w).length, 0);
});

await test("NE2: the body's meal is one eating: the store loses it once, no meal credit, a day step feeds nobody twice", () => {
  const m = scene("t-neareat2"), {w, a} = m;
  eater(m, a.id);
  up(m, a, 3); down(m, a, 3);
  assert.equal(ateOf(w, a.id), 3 * Q, "the body ate 3 units");
  assert.equal(w.nearAte?.[a.id], undefined, "no meal credit for a person the sim does not feed");
  m.sim.step(DAY_STEPS);
  assert.equal(ateOf(w, a.id), 3 * Q, "one eating of 3 units in all, the day step ate nothing more");
  assert.equal(endOfDay(w).length, 0); assert.equal(ledgerOf(w).violations.count, 0);
  m.sim.command({kind: "pack_up", person: a.id, good: "grain", qty: 1, from: "store"});
  m.sim.command({kind: "pack_down", person: a.id, good: "grain", qty: 1, to: "eaten", eater: m.b.id});
  assert.ok(w.nearAte[m.b.id] > 0, "an unmarked eater of the same meal is credited as before (the old rule is unchanged)");
});

await test("NE3: off gives the person back to the sim; the switch off, a dead person and a death are handled", () => {
  const m = scene("t-neareat3"), {w, a, b} = m;
  eater(m, a.id); assert.deepEqual(Object.keys(w.nearEaters), [String(a.id)]);
  eater(m, a.id, false); assert.equal(w.nearEaters, undefined, "no mark, no field");
  eater(m, b.id); kill(w, b, "test"); assert.equal(w.nearEaters, undefined, "a death clears the mark");
  assert.throws(() => eater(m, b.id), /not alive/);
  ID.v9.nearEat = 0; assert.throws(() => eater(m, a.id), /only together/);
});


await test("NE4: with nearCrate no sim draw (eat, bake, work inputs: drawHeld, openMembers) takes from a marked person's crate; off, it does (the Dunwell crash: an unmarked family member ate the crate)", () => {
  const m = scene("t-neareat4"), {w, a, b} = m;
  b.hold[G.grain] = 0; a.hold[G.grain] = MEAL_STORE * Q; eater(m, a.id);
  ID.v9.nearCrate = 1;
  assert.deepEqual(openMembers(w, [a, b]), [b], "the marked person's store is not the household's to draw");
  assert.equal(drawHeld([a, b], G.grain, 5 * Q, w, "eaten"), 0, "nothing is drawn from the crate"); assert.equal(a.hold[G.grain], MEAL_STORE * Q);
  ID.v9.nearCrate = 0;
  assert.deepEqual(openMembers(w, [a, b]), [a, b]); assert.equal(drawHeld([a, b], G.grain, 5 * Q, w, "eaten"), 5 * Q, "off: the old draw"); assert.equal(a.hold[G.grain], (MEAL_STORE - 5) * Q);
  ID.v9.nearCrate = 1;
});

await test("NE5: the far market delivers nothing into a marked person's store and takes no coin from him (kernel13: Glenrock day 1, 11 grain deliveries into marked stores); unmarked, the same town does deliver", () => {
  const DAYS = 5, run = (seed, marked) => {
    const m = scene(seed), {w} = m, people = w.living.filter(p => p.alive && p.town >= 0);
    if (marked) for (const n of people) eater(m, n.id);
    let delivered = 0;
    for (const n of people) n.hold = new Proxy(n.hold, {set(target, key, value) { if (value > target[key] && new Error().stack.includes("at deliver")) delivered++; target[key] = value; return true; }});
    m.sim.step(DAYS);
    return delivered;
  };
  assert.ok(run("t-neareat5", false) > 0, "the control: the unmarked town's people do get market deliveries (the probe sees them)");
  assert.equal(run("t-neareat5", true), 0, "marked: no delivery into any store");
});

await test("NE6: a marked adult is not starved by the far while his body eats: the sim's food pool, hunger memory and health-1 flag stay as the body left them for 10 days with his household's store empty (mind15, Glenrock: 22 near-fed adults died of 'starvation' at the sim's day turns); the unmarked control with an empty store drains", () => {
  const was = ID.v9.bodyHunger, DAYS = 10, LOW_POOL = 3; ID.v9.bodyHunger = 1;
  try {
    const m = scene("t-neareat6"), {w, a, b} = m;
    for (const n of [a, b]) { n.hold[G.grain] = 0; n.hold[G.bread] = 0; n.hold[G.fish] = 0; n.food = LOW_POOL; n.hungry = 0; n.hp1 = false; }
    eater(m, a.id);
    m.sim.step(DAYS);
    assert.ok(a.alive, "the marked adult is alive after " + DAYS + " days"); assert.equal(a.food, LOW_POOL, "the far did not touch his food pool (the body's bar is the truth)");
    assert.equal(a.hungry, 0, "no hunger memory"); assert.ok(!a.hp1, "no health-1 flag from the far's pool");
    assert.ok(!b.alive || b.food !== LOW_POOL || b.hungry > 0, "the control (unmarked) is moved by the far's feeding rule (pool " + b.food + ", hungry " + b.hungry + "): the check sees the far's rule");
  } finally { ID.v9.bodyHunger = was; }
});

await test("NE7: the far's gift (moveFood: kin gifts, trader provisions, work pay) moves nothing out of a marked person's store (kernel14, mind15 Dunfell rate 1: person 991 'gift' of 1 bread to 1011 in the day step, the crate kept the item: 'the share holds 1 bread more than his store'); unmarked, the same giver gives", () => {
  const m = scene("t-neareat7"), {w, a, b} = m, t = w.towns[a.town], FOOD_UNITS = 3;
  for (const n of [a, b]) { n.town = a.town; n.hold[G.grain] = 0; n.hold[G.fish] = 0; n.hold[G.bread] = FOOD_UNITS * Q; }
  startLedger(w, {strict: true, keepEvents: true}); eater(m, a.id); // the books open on the stores as set here
  assert.equal(moveFood(w, t, a, b, FOOD_UNITS * 4), 0, "nothing came out of the marked giver's store"); assert.equal(a.hold[G.bread], FOOD_UNITS * Q); assert.equal(b.hold[G.bread], FOOD_UNITS * Q);
  assert.equal(w.events.filter(e => e.kind === "gift_skipped_near").length, 1, "one skipped-gift event is logged");
  assert.ok(moveFood(w, t, b, a, FOOD_UNITS * 4) > 0, "the control: the unmarked person's store does give (the check sees the rule)"); assert.ok(b.hold[G.bread] < FOOD_UNITS * Q);
});

await test("NE8: a marked person's far hunger (n.hunger, n.hungry: read by needs, plans, job choice, pushes, pay, effort) is derived from his body's pool each time it is pushed, and nothing else moves it (kernel14: since NE6 it froze); bar 20 of 20 is hunger 0, empty is 1", async () => {
  const was = ID.v9.bodyHunger, DAYS = 3; ID.v9.bodyHunger = 1;
  try {
    const m = scene("t-neareat8"), {w, a, b} = m, food = f => m.sim.command({kind: "near_food", person: a.id, food: f});
    assert.equal(hungerOfFood(25), 0); assert.equal(hungerOfFood(20), 0); assert.equal(hungerOfFood(5), 0.75); assert.equal(hungerOfFood(0), 1);
    a.food = 10; a.hunger = 0.9; a.hungry = 3; eater(m, a.id);
    assert.equal(a.hunger, 0.9, "mark on alone writes no hunger (the near sync pushes the bar right after)"); await food(10); assert.equal(a.hunger, 0.5, "pushed: derived from the pool (10 of 20)"); assert.equal(a.hungry, 0);
    await food(20); assert.equal(a.hunger, 0, "bar 20 of 20: not hungry"); await food(0); assert.equal(a.hunger, 1, "empty bar: hunger 1"); await food(15);
    m.sim.step(DAYS); assert.equal(a.hunger, 0.25, "the far's days do not move it (pool 15 of 20)");  } finally { ID.v9.bodyHunger = was; }
});

console.log(passed + " ok");
