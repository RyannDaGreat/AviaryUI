// The piles drawn on the square come from what the keepers' packs really hold (market5 job 2: stallsale.js shownUnits, goodsshow.js), against the REAL v9 sim and a real Actor pack, on a sim with stalls.
// P1 nobody stands at a bread stall: the pile is empty even though the town's number says bread; P2 the keeper opens: the pile is what their pack holds; P3 a sale takes bread out of the pack: the pile is smaller by the same;
// P4 the keeper leaves: the pile is empty again; P5 the drawn pile (GoodsShow) has as many models as pileSlots of the pack's units. Not covered: the window in a browser.
// Run: node tests/frontier_stallpiles.mjs
import assert from "node:assert/strict";
import "../src/game/summon/register.js";
import {Inventory} from "../src/game/inventory.js";
import {Actor} from "../src/game/actor/actor.js";
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q} from "../src/game/frontier/v9/data.js";
import {StallDesk, STALL_DOING, takeAtStall} from "../src/game/frontier/world/stallsale.js";
import {PackDesk} from "../src/game/frontier/world/packdesk.js";
import {GoodsShow, pileSlots} from "../src/game/frontier/world/goodsshow.js";

const BREAD_UNITS = 10, SOLD_UNITS = 3, TOWN_RADIUS = 40;
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

/** Command. A real v9 world: town 0's baker has a bread listing; a stall desk over a real Actor; a GoodsShow over a minimal runtime (the player stands in the town). Returns {sim, t, k, rt, entry, show, pack}. */
function scene(seed) {
  ID.v9.ledger.on = 0; ID.v9.stallSync = 1; ID.v9.packs = 1;
  const sim = iterations.v9.create(seed), w = sim.world, t = w.towns[0], k = w.living.find(p => p.town === t.id && p.alive && p.job >= 0);
  t.claims[G.bread] = t.claims[G.bread].filter(c => c[0] !== k.id); t.claims[G.bread].push([k.id, BREAD_UNITS * Q, 1]); t.stock[G.bread] += BREAD_UNITS * Q;
  const realm = {world: {getBlock: () => 0}, bodies: () => [], hooks: {handed() {}}, drops: {spawn() {}}}, view = sim.people(t.id).find(p => p.id === k.id);
  const entry = {person: {...view, job: "baker"}, town: {id: t.id}, mob: {doing: STALL_DOING, body: {x: 0.5, y: 1, z: 0.5, w: 0.6, h: 1.25}}, places: {}}, actors = new Map();
  const town = {id: t.id, cx: 0, cz: 0, reach: TOWN_RADIUS, lots: [], stock: {bread: t.stock[G.bread] / Q}}; // the plan's number: bread is "in stock" on paper
  const rt = {stallsOn: true, packsOn: true, sim, avatars: {entries: new Map([[k.id, entry]]), acts: {lightAt: () => 1}}, plan: {towns: [town]}, state: {capabilities: sim.state?.capabilities ?? [], people: {[t.id]: sim.people(t.id)}}, /* people: the views StallDesk.alive reads */
    g: {drop() {}, inventory: new Inventory(), player: {eye: [9, 2, 9], body: {x: 0, y: 1, z: 0}}, renderer: {scene: {add() {}, remove() {}}}}};
  rt.actors = {actorOfPerson: e => { if (!actors.has(e.person.id)) { const a = new Actor({realm, body: e.mob.body, inventory: new Inventory()}); a.name = "Baker"; rt.packs.watch(a, e.person.id); actors.set(e.person.id, a); } return actors.get(e.person.id); }};
  rt.packs = new PackDesk(rt); rt.stalls = new StallDesk(rt);
  return {sim, t, k, rt, entry, show: new GoodsShow(rt), pack: () => rt.actors.actorOfPerson(entry).inv};
}
const drawn = (s, units) => { s.show.t = 0; s.show.update(1); return s.show.piles.get(`${s.t.id}:bread`)?.count ?? 0; };

await test("P1 the town's number says bread but nobody stands at a bread stall: the pile is empty", () => {
  const s = scene("m5-p1");
  assert.ok(s.rt.plan.towns[0].stock.bread > 0, "on paper the town has bread");
  assert.equal(s.rt.stalls.shownUnits(s.t.id, "bread"), 0);
  assert.equal(drawn(s), 0, "no models on the plinth");
});

await test("P2 the keeper opens the stall: the pile is what their pack holds; P3 a sale shrinks it; P4 the keeper leaves: empty again", async () => {
  const s = scene("m5-p2"), {rt} = s;
  await Promise.all(rt.stalls.update());
  const crate = rt.stalls.open.get(s.entry.person.id).crate; // R2: the stall's goods lie in its crate
  assert.equal(crate.count("bread"), BREAD_UNITS, "the crate holds what the sim handed over");
  assert.equal(s.pack().count("bread"), 0, "none of it is in the keeper's pack");
  assert.equal(rt.stalls.shownUnits(s.t.id, "bread"), BREAD_UNITS);
  assert.equal(drawn(s), pileSlots("bread", BREAD_UNITS).length, "P5 the drawn pile has the models of the pack's units");
  takeAtStall(crate, "bread", SOLD_UNITS); // a sale: the crate loses it at the stall
  assert.equal(rt.stalls.shownUnits(s.t.id, "bread"), BREAD_UNITS - SOLD_UNITS, "P3 three left the pack: the pile is smaller by three");
  assert.equal(drawn(s), pileSlots("bread", BREAD_UNITS - SOLD_UNITS).length);
  s.entry.mob.doing = "is walking";
  await Promise.all(rt.stalls.update());
  assert.equal(rt.stalls.shownUnits(s.t.id, "bread"), 0, "P4 the stall is closed");
  assert.equal(drawn(s), 0, "the plinth is empty");
});

console.log(passed + " passed");
