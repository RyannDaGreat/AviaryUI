// The keeper packs up while buyers wait (T34-8 p6): every buyer still waiting says why and has a new target within 0.1 game hour. Then (new code only, read while the stall stood): the line has cells, and the waiters held distinct ones.
// Old code: the buyers' trips end "closed: nobody is at the stall" with no said line and no new trip the same day (tried is spent).
import assert from "node:assert/strict";
import {makeRig, play, onTrip, recordEnds} from "./stallrig.mjs";
import {customerSpot} from "../src/game/frontier/world/stallbuy.js";

const LATENCY = Number(process.env.LATENCY ?? 78), PLAYED = 0.14, REPLAN_WITHIN_H = 0.1; // the bar of T34-8 p6
const WAITERS_BEFORE_PACK = 3; // the keeper packs up when this many buyers are on their way and one has been served

const rig = await makeRig(LATENCY), {rt, keeper, keeperId} = rig, ends = recordEnds(rig);
const packed = {at: null, waiting: [], saidBefore: 0, targets: new Map(), names: new Map(), claims: [], cells: null}, served = new Set();
await play(rig, PLAYED, (buyers, hour) => {
  for (const e of buyers) if (ends.get(e.person.id)?.some(x => x.why === "bought")) served.add(e.person.id);
  const waiting = buyers.filter(e => !served.has(e.person.id) && onTrip(rig, e));
  if (packed.at === null && waiting.length >= WAITERS_BEFORE_PACK && served.size >= 1) {
    packed.at = hour; packed.waiting = waiting.map(e => e.person.id); packed.saidBefore = rt.shop.said.length;
    packed.names = new Map(waiting.map(e => [e.person.id, e.person.name]));
    packed.cells = rt.shop.line?.cellsOf(keeper, customerSpot(keeper.places.stall)); // new code only
    packed.claims = packed.waiting.map(id => rt.shop.line?.claimOf(id)?.cell);
    keeper.bar.hunger = 0; // FIXTURE: the keeper is starving with no meal in his pack, so the stall duty stops ("hungry", stallduty.js) and he leaves to eat: the stall packs up
  }
  if (packed.at !== null) for (const id of packed.waiting) if (!packed.targets.has(id) && (rt.shop.target.get(id) !== keeperId || rt.shop.said.slice(packed.saidBefore).some(s => s.startsWith(packed.names.get(id)) && /no one sells/.test(s)))) packed.targets.set(id, hour); // a new target: another seller (a door), or the said finding that no one else sells the good
});
assert.ok(packed.at !== null, `the keeper packed up with buyers waiting (served so far ${served.size})`);
const after = rt.shop.said.slice(packed.saidBefore);
const firstEnd = id => ends.get(id)?.find(x => x.hour >= packed.at), claimsHeld = packed.claims.length;
packed.waiting = packed.waiting.filter(id => firstEnd(id)?.why !== "bought"); // the one whose deal was in the sim's hands when the keeper left is served, not waiting
for (const id of packed.waiting) {
  const name = packed.names.get(id), ended = ends.get(id)?.find(x => x.hour >= packed.at), said = after.find(s => s.startsWith(name));
  console.log(`  waiter ${id} ${name}: packed at ${packed.at}h; ended ${JSON.stringify(ended ?? "no")}; new target at ${packed.targets.get(id) ?? "never"}h (${JSON.stringify(rt.shop.target.get(id))}); said ${JSON.stringify(said ?? "nothing")}; failed ${rt.shop.failed.has(id)} busy ${rt.shop.busy.has(id)} over ${rt.shop.over.get(id)} errand ${JSON.stringify(rt.shop.errandOf(id))}`);
}
for (const id of packed.waiting) {
  const name = packed.names.get(id), ended = ends.get(id)?.find(x => x.hour >= packed.at), said = after.find(s => s.startsWith(name));
  assert.ok(said, `p6: ${name} said nothing when the stall packed up`);
  assert.ok(ended && ended.hour - packed.at <= REPLAN_WITHIN_H, `p6: ${name}'s trip did not end with a reason within ${REPLAN_WITHIN_H} h (${JSON.stringify(ended)})`);
  assert.ok(packed.targets.has(id) && packed.targets.get(id) - packed.at <= REPLAN_WITHIN_H, `p6: ${name} had no new target within ${REPLAN_WITHIN_H} h (${packed.targets.get(id)})`);
}
assert.ok(packed.waiting.length >= 2, `at least two buyers were waiting when the keeper packed up (${packed.waiting.length})`);
assert.ok(packed.cells?.length, "the stall has cells from which the player's test passes");
console.log(`  ${packed.cells.length} cells at the stall; held by the ${claimsHeld} buyers on the way: ${JSON.stringify(packed.claims)}`);
const own = packed.claims.map(c => c.join());
assert.equal(new Set(own).size, own.length, "p3: two waiters held one cell");
assert.ok(packed.claims.every(c => packed.cells.some(x => x[0] === c[0] && x[1] === c[1])), "a held cell is one the line hands out");
console.log("frontier_stallpack ok");
