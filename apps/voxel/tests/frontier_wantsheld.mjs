// Wants count the food on the stall (kernel11, main ruling, not approved by the owner; market11's node day of Ashglade): a household that LISTS thousands of grain still "wanted" 3-11 grain.
// WH1 off (default): a household with all its food on the stall wants food (the old reading); WH2 on: the listing counts (claims), the gap is 0; WH3 on: an open stall crate counts too;
// WH4 wants_of answers the same as wantsIn for one person, after a change of the household's food, and is not listed with the switch off; WH5 a small listing lowers the gap by its meals.
// Run: node tests/frontier_wantsheld.mjs
import assert from "node:assert/strict";
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q} from "../src/game/frontier/v9/data.js";
import {wantsIn, shelfMeals} from "../src/game/frontier/v9/shopsync.js";

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };
const BIG = 1e6; // centi-units: far more grain than any household needs for its cover

/** A real v9 world: one adult with no food and no coin (the holder of a household that wants food). The switch is set by the caller. */
function scene() {
  ID.v9.packs = 1;
  const sim = iterations.v9.create("t-wantsheld"), w = sim.world, t = w.towns.find(x => x.alive), n = w.living.find(p => p.alive && p.town === t.id && p.job >= 0);
  for (const m of w.living.filter(p => p.town === t.id)) m.hold.fill(0);
  return {sim, w, t, n};
}
const gap = m => wantsIn(m.w, m.t.id).get(m.n.id)?.meals ?? 0;

await test("WH1: switch off, all the food on the stall: the household still wants food", () => {
  ID.v9.wantsHeld = 0; const m = scene();
  m.t.claims[G.grain].push([m.n.id, BIG, 1]);
  assert.ok(gap(m) > 0, "it wants food");
  assert.ok(!m.sim.capabilities.includes("wants_of"), "wants_of is not listed with the switch off");
});

await test("WH2: switch on, the same listing: it counts, nothing is missing", () => {
  ID.v9.wantsHeld = 1; const m = scene();
  m.t.claims[G.grain].push([m.n.id, BIG, 1]);
  assert.equal(gap(m), 0); assert.ok(shelfMeals(m.w, m.t, [m.n]) > 0);
  assert.equal(m.sim.command({kind: "wants_of", person: m.n.id}), null);
  assert.ok(m.sim.capabilities.includes("wants_of"));
});

await test("WH3: switch on, the food in an open stall crate counts too", () => {
  ID.v9.wantsHeld = 1; const m = scene();
  (m.w.stalls ??= []).push({town: m.t.id, person: m.n.id, g: G.grain, centi: BIG, pool: -1, askK: 1});
  assert.equal(gap(m), 0);
});

await test("WH4/WH5: wants_of is wantsIn for one person and follows a change of the food; a small listing lowers the gap by its meals", () => {
  ID.v9.wantsHeld = 1; const m = scene();
  const empty = gap(m), asked = m.sim.command({kind: "wants_of", person: m.n.id});
  assert.ok(empty > 0); assert.equal(asked.meals, empty);
  m.t.claims[G.grain].push([m.n.id, 100, 1]);
  const small = gap(m); assert.ok(small < empty, "one grain listed lowers the gap");
  assert.ok(Math.abs(empty - small - shelfMeals(m.w, m.t, [m.n])) < 1e-9, "by exactly its meals");
  assert.equal(m.sim.command({kind: "wants_of", person: m.n.id}).meals, small);
});

ID.v9.wantsHeld = 0;
console.log(passed + " ok");
process.exit(0);
