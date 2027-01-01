// Estate pickup (kernel11, for the villager day / burial owner; not approved by the owner): the goods that lie beside a dead person's body are already in the heirs' stores (the sim booked the estate at death).
// ES1 estate_of names the heirs and what their stores hold; ES2 a stranger's pack_up from "estate" is a booked THEFT from the heir (pack_theft, the heir's store loses it, the stranger's pack gains it); ES3 an heir takes his own (pack_up from store, no theft);
// ES4 a living "dead" person, an unknown good or more than any heir holds throws; books stay clean (strict ledger, end of day audit).
// Run: node tests/frontier_estatepick.mjs
import assert from "node:assert/strict";
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q} from "../src/game/frontier/v9/data.js";
import {kill} from "../src/game/frontier/v9/sim.js";
import {startLedger, endOfDay, ledgerOf} from "../src/game/frontier/v9/ledger.js";

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };
const WOOD_UNITS = 5;

/** A real v9 world (packs on, strict ledger): three adults of one town, a (who dies) married to b (the heir), c a stranger. a leaves WOOD_UNITS of wood in his store. */
function scene(married = true) {
  ID.v9.ledger.on = 0; ID.v9.packs = 1;
  const sim = iterations.v9.create("t-estatepick"), w = sim.world, town = w.living.find(p => p.alive && p.town >= 0).town, [a, b, c] = w.living.filter(p => p.alive && p.town === town && p.job >= 0);
  for (const n of [a, b, c]) { n.spouse = -1; n.kids = []; n.mother = n.father = -1; n.iou = []; n.coin = 0; n.hold.fill(0); }
  if (married) { a.spouse = b.id; b.spouse = a.id; }
  a.hold[G.wood] = WOOD_UNITS * Q;
  startLedger(w, {strict: true, keepEvents: true});
  kill(w, a, "test");
  return {sim, w, a, b, c};
}
const up = (m, person, qty, extra = {}) => m.sim.command({kind: "pack_up", person, good: "wood", qty, from: "estate", dead: m.a.id, ...extra});
const theftsOf = w => ledgerOf(w).events.filter(e => e.kind === "pack_theft");

await test("ES1: estate_of names the heir and the wood his store holds", () => {
  const m = scene(), est = m.sim.command({kind: "estate_of", person: m.a.id});
  assert.deepEqual(est.heirs, [m.b.id]); assert.equal(est.goods.wood, WOOD_UNITS);
});

await test("ES2: a stranger takes from the heir: a booked theft", () => {
  const m = scene(), {w} = m;
  m.sim.command({kind: "pack_up", person: m.c.id, good: "wood", qty: 2, from: "estate", dead: m.a.id});
  assert.equal(m.b.hold[G.wood], (WOOD_UNITS - 2) * Q, "the heir's store lost it"); assert.equal(w.packs[m.c.id][G.wood], 2 * Q, "the stranger's pack gained it");
  assert.equal(theftsOf(w).length, 1, "one pack_theft event"); assert.equal(endOfDay(w).length, 0); assert.equal(ledgerOf(w).violations.count, 0);
});

await test("ES3: an heir takes his own: pack_up from his store, no theft", () => {
  const m = scene(), {w} = m;
  m.sim.command({kind: "pack_up", person: m.b.id, good: "wood", qty: 3, from: "estate", dead: m.a.id});
  assert.equal(m.b.hold[G.wood], (WOOD_UNITS - 3) * Q); assert.equal(w.packs[m.b.id][G.wood], 3 * Q); assert.equal(theftsOf(w).length, 0); assert.equal(endOfDay(w).length, 0);
});

await test("ES4: a living person as the dead, an unknown good and too much throw", () => {
  const m = scene();
  assert.throws(() => m.sim.command({kind: "pack_up", person: m.c.id, good: "wood", qty: 1, from: "estate", dead: m.b.id}), /logged dead/);
  assert.throws(() => m.sim.command({kind: "pack_up", person: m.c.id, good: "mithril", qty: 1, from: "estate", dead: m.a.id}), /unknown good/);
  assert.throws(() => up(m, m.c.id, WOOD_UNITS + 1), /no heir of the dead person holds that much/);
  assert.throws(() => m.sim.command({kind: "estate_of", person: m.b.id}), /logged dead/);
});

await test("ES5: pack_up from \"other\" with a dead owner (a crate share the owner left) is the estate's: from the heir, a theft for a stranger", () => {
  const m = scene(), {w} = m;
  m.sim.command({kind: "pack_up", person: m.c.id, good: "wood", qty: 2, from: "other", owner: m.a.id, theft: false});
  assert.equal(m.b.hold[G.wood], (WOOD_UNITS - 2) * Q); assert.equal(theftsOf(w).length, 1, "a theft even though the caller said none: the owner is dead and the taker no heir"); assert.equal(endOfDay(w).length, 0);
});

await test("ES6: no heir: the sim put the estate on the ground of the town, the pickup is from the ground (booked pack_up, no theft)", () => {
  const m = scene(false), {w} = m, ground0 = w.towns[m.a.town].stock[G.wood];
  assert.deepEqual(m.sim.command({kind: "estate_of", person: m.a.id}).heirs, []);
  m.sim.command({kind: "pack_up", person: m.c.id, good: "wood", qty: 2, from: "estate", dead: m.a.id});
  assert.equal(w.packs[m.c.id][G.wood], 2 * Q); assert.equal(w.towns[m.a.town].stock[G.wood], ground0 - 2 * Q); assert.equal(theftsOf(w).length, 0); assert.equal(endOfDay(w).length, 0);
});

console.log(passed + " ok");
