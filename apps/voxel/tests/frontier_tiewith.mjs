// people() view field tieWith (v9/index.js socialOf, kernel14 for need4): for each friend of a person, the person's OWN tie weight (0..1, 3 digits) so a giver can be chosen by tie strength; view only.
// TW1 every person's tieWith has exactly his friends as keys and each value is his own ties[friend] rounded to 3 digits and at least MIND.friendTie; TW2 the control exists (someone has friends); TW3 the view moves no sim hash.
// Run: node tests/frontier_tiewith.mjs
import assert from "node:assert/strict";
import {iterations} from "../src/game/frontier/index.js";
import {MIND} from "../src/game/frontier/v9/data.js";

const YEARS = 40, DAYS_PER_YEAR = 12, sim = iterations.v9.create("tiewith-1");
sim.step(YEARS * DAYS_PER_YEAR);
const w = sim.world, hash = sim.hash(), townId = w.towns.find(t => t.alive).id, people = sim.people(townId);
let withFriends = 0;
for (const p of people) {
  const ties = w.npcs[p.id].ties;
  assert.deepEqual(Object.keys(p.tieWith).map(Number).sort((a, b) => a - b), [...p.friends].sort((a, b) => a - b), `TW1 person ${p.id}: tieWith keys are his friends`);
  for (const id of p.friends) { assert.equal(p.tieWith[id], +ties[id].toFixed(3), `TW1 person ${p.id} friend ${id}: his own weight, 3 digits`); assert.ok(p.tieWith[id] >= MIND.friendTie - 1e-9 && p.tieWith[id] <= 1, "TW1 in friendTie..1"); }
  if (p.friends.length) withFriends++;
}
assert.ok(withFriends > 0, "TW2 someone has friends (else the check shows nothing)");
assert.equal(sim.hash(), hash, "TW3 reading the view changed nothing");
console.log(`ok TW1-3: ${people.length} people of town ${townId}, ${withFriends} with friends, tieWith carries each friend's own weight`);
