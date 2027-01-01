// Death on the body and the kin's burial (mind8, job 3; main's ruling, not approved by the owner). A villager with a body and a pack dies in the sim: the body falls where it stands and lies; the estate drops lie beside it and no villager collects them;
// a working-age member of the household takes the duty "bury": gathers the things, lifts the body, carries it to the grave at the town's edge, buries it, brings the things home to the house crate. The card says each step.
// Not tested here: the sim's own rows (frontier_packs K1/K1b, frontier_nearitems M4), a death in the real page, a death with no kin (the body lies: asserted only that nobody else takes it).
// Run: node tests/frontier_deaths.mjs   (a few minutes: makes a year-100 sim)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {kill} from "../src/game/frontier/v9/sim.js";
import {fallOf, stacksOf, graveStand, FALL_SECONDS, LYING_ANGLE} from "../src/game/frontier/world/deaths.js";
import {doingOf, sameHousehold, tierOf, takesBurial, burierOf, heirsOf} from "../src/game/frontier/world/burial.js";
import {currentOf} from "../src/game/frontier/world/day/run.js";
import {ofWorkingAge} from "../src/game/frontier/world/tradeerrands.js";
import {housePlaces} from "../src/game/frontier/world/places.js";
import {estateTag, deadOfTag} from "../src/game/droplist.js";
import {ITEM} from "../src/game/items.js";
import {Inventory} from "../src/game/inventory.js";
import {ID} from "../src/game/blocks.js";
import {G, Q} from "../src/game/frontier/v9/data.js";

const SEED = "frontier-6", TOWN = 2, LOGS = 5, TICK_S = 0.5, SETTLE_S = 10, LIMIT_S = process.env.BLIND === "1" ? 1500 : 900 /* game seconds the burying may take before the test says it did not finish */, CHUNK_S = 5;
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

await test("X0 the pure helpers", () => {
  assert.equal(fallOf(0), 0); assert.equal(fallOf(FALL_SECONDS / 2), 0.5); assert.equal(fallOf(99), 1);
  assert.deepEqual(stacksOf([null, {id: 5, n: 3}, null, {id: 7, n: 1, dur: 20}]), [{id: 5, n: 3}, {id: 7, n: 1, dur: 20}]);
  assert.deepEqual(graveStand({cx: 100, cz: 200, reach: 40, wall: 0, grave: [92, 244, 107, 283]}, 0), [93.5, 245.5]);
  assert.equal(doingOf("carry", "Otto Yarrow"), "is carrying Otto Yarrow's body"); assert.ok(sameHousehold({id: 1, home: {head: 1}}, {id: 2, home: {head: 1}}) && !sameHousehold({id: 1}, {id: 2}));
  assert.equal(estateTag(12), "estate:12"); assert.equal(deadOfTag("estate:12"), 12); assert.equal(deadOfTag("field:3,4"), null); assert.equal(deadOfTag(null), null);
  assert.equal(tierOf({id: 1, home: {head: 1}}, {id: 2, home: {head: 1}}), 0); assert.equal(tierOf({id: 3, friends: [2]}, {id: 2}), 1); assert.equal(tierOf({id: 4}, {id: 2}), 2);
  assert.ok(takesBurial(0, 0, 0.99) && takesBurial(1, 0.8, 0.5) && !takesBurial(2, 0.5, 0.5) && !takesBurial(1, 0.2, 0.5), "kin always, friends by kindness, witnesses by kindness squared");
  const c = (id, tier, dist, known, takes) => ({id, tier, dist, known, takes});
  assert.equal(burierOf([c(1, 1, 3, true, true), c(2, 0, 20, true, true), c(3, 0, 5, true, true)]), 3, "nearest kin first");
  assert.equal(burierOf([c(2, 0, 20, false, true), c(1, 1, 3, true, true)]), null, "the household has not heard: wait, do not pass the offer on");
  assert.equal(burierOf([c(1, 1, 3, true, false), c(4, 2, 9, true, true)]), 4, "the friend declined: the witness");
  assert.equal(burierOf([c(1, 2, 3, true, false)]), null, "nobody takes it: the body lies");
  assert.deepEqual(heirsOf({kin: {spouse: {id: 2, alive: true}, mother: {id: 9, alive: true}, father: null, kids: [{id: 5, alive: true}, {id: 6, alive: false}]}}, true), [2, 5]);
});

const head = await makeNearTown({seed: SEED, townId: TOWN, farming: true, builders: true}), {rt, av} = head;
const g = rt.g, BLIND = process.env.BLIND === "1"; // BLIND=1: the kin is out of doors for no one (they cannot see the body: the news must come by a walk or by the next morning)
await runNearDays(head, SETTLE_S / g.ages.daySeconds, {tick: TICK_S}); // the bodies stand where the day puts them
const withBody = head.entries.filter(x => x.mob && ofWorkingAge(x.person));
const e = withBody.find(x => withBody.some(k => k !== x && sameHousehold(k.person, x.person) && k.places.homeLot)), id = e.person.id, actor = rt.actors.actorOfPerson(e);
assert.ok(e, "a villager with working-age kin who has a body");
const kinIds = new Set(withBody.filter(k => k !== e && sameHousehold(k.person, e.person)).map(k => k.person.id)), noModel = x => { x.mob.model ??= {group: {rotation: {x: 0}, position: {y: 0, set(px, py) { this.y = py; }}}}; };
g.mobs.remove ??= () => {}; av.perf.stop ??= () => {}; // a head town draws no creature: the pose is written on a stand-in group
for (const x of head.entries) if (x.mob) noModel(x);
if (BLIND) { const outdoors = rt.mender.outdoors.bind(rt.mender); rt.mender.outdoors = town => outdoors(town).filter(p => !kinIds.has(p.id)); }
const stand = (x, z) => { g.player.body = {x, y: e.mob.body.y, z}; g.player.eye = [x, e.mob.body.y + 1.6, z]; };
stand(e.mob.body.x, e.mob.body.z); // the player is near: the lying body stays in the world
actor.inv.addQuietly(ITEM.oak_log, LOGS);
{ const tool = housePlaces(e.places.homeLot).tool, inv = new Inventory(); inv.slots = g.crateSlots(Math.floor(tool.x), Math.floor(tool.y), Math.floor(tool.z)); assert.equal(inv.addQuietly(ITEM.cobble, 1), 0, "one stone in the household's house crate"); } // the kin's own crate holds the stone for the grave (the shop arm is not tested here)
for (const kid of kinIds) head.sim.world.npcs[kid].hold[G.stone] += Q; // the books agree: a stone in the household's store, so the take from the crate is a take of the household's own (a bought stone would be booked the same way)
const at = {x: e.mob.body.x, y: e.mob.body.y, z: e.mob.body.z}, logsOf = () => { let n = 0; for (const d of g.drops.list) if (d.stack.id === ITEM.oak_log) n += d.stack.n; for (const sl of g.containers.values()) for (const st of sl) if (st && st.id === ITEM.oak_log) n += st.n; return n; }, logsBefore = logsOf() + actor.inv.count("oak_log"); // before: in the dead pack

await test("X1 the sim logs the death: the body falls where it stands and its pack lies beside it as estate goods", () => {
  kill(head.sim.world, head.sim.world.npcs[id], "old age");
  rt.events.push({kind: "died", actors: [id], town: e.town.id});
  av.release(new Set(head.entries.filter(x => x !== e).map(x => x.person.id)));
  assert.ok(e.dying && e.mob, "the body is still there, dying");
  const estate = g.drops.list.filter(d => deadOfTag(d.tag) === id && d.stack.id === ITEM.oak_log);
  assert.equal(estate.reduce((n, d) => n + d.stack.n, 0), LOGS, "the logs lie as estate drops");
  assert.ok(estate.every(d => Math.hypot(d.body.x - at.x, d.body.z - at.z) < 1), "beside the body");
  assert.equal(actor.inv.count("oak_log"), 0, "the pack is empty");
  assert.ok(!rt.actors.byPerson.has(id) && !rt.packs.watched.has(actor.inv), "no actor, no watch");
  av.deaths.update(FALL_SECONDS);
  assert.ok(Math.abs(e.mob.model.group.rotation.x - LYING_ANGLE) < 1e-6, "lying on its back");
});

await test("X2 anyone may collect the goods of the dead (no skip): the pack hears the place {estate: dead}, the desk books it as pack_up from the estate", () => {
  const ghost = rt.actors.actorOfPerson(head.entries.find(x => x !== e && x.mob)), tap = ghost.inv.tap, heard = [];
  Object.assign(ghost.body, {x: at.x, z: at.z});
  for (const d of g.drops.list) d.age = 10;
  ghost.inv.tap = (key, delta, place) => heard.push({delta, place}); // not the desk: the sim is not asked in this test (frontier_estatepick tests the sim's side)
  ghost.collect(); ghost.inv.tap = null;
  assert.deepEqual(heard[0]?.place, {estate: id}, "the take names the dead person's estate");
  assert.equal(ghost.inv.count("oak_log"), LOGS);
  ghost.inv.remove("oak_log", LOGS); ghost.inv.tap = tap; // give the logs back to the ground for the kin
  g.drops.spawn({id: ITEM.oak_log, n: LOGS}, [at.x, at.y + 0.4, at.z], [0, 0, 0], estateTag(id));
});

const corpse = av.deaths.corpses.get(id), words = new Set(), seen = new Set();
await test("X3 kin bury the body: gather, lift, carry, bury, bring the things home, with the words on the card", async () => {
  for (let s = 0; s < LIMIT_S && corpse.phase !== "done"; s += CHUNK_S) {
    await runNearDays(head, CHUNK_S / g.ages.daySeconds, {tick: TICK_S, onTick: () => {
      av.deaths.update(TICK_S); if (e.mob) stand(e.mob.body.x, e.mob.body.z);
      for (const k of head.entries) { const t = k.day && currentOf(k.day); if (t?.duty === "bury") { words.add(t.place.doing); seen.add(k.person.name); } }
    }});
  }
  assert.equal(corpse.phase, "done", "the burying finished within " + LIMIT_S + " game seconds (phase " + corpse.phase + ", stuck " + corpse.stuck + ", errand at " + [...av.deaths.errands.values()].map(r => r.errand.now + "/" + r.errand.index + "/" + (r.errand.failed?.why ?? "")) + ")");
  assert.ok(kinIds.has(corpse.kin), "a member of the household did it");
  assert.equal(seen.size, 1, "one kin did the whole chain: " + [...seen]);
  for (const w of ["is gathering", "is lifting", "is carrying", "is burying", "is bringing", "is setting a stone"]) assert.ok([...words].some(x => x.startsWith(w)), "the card said '" + w + "…': " + [...words]);
  assert.ok(!av.entries.has(id) && e.mob === null, "the body is buried: out of the world");
  const t = corpse.times, DS = (a, b) => ((a - b) * g.ages.daySeconds).toFixed(0);
  console.log(`  kin ${[...seen]}; seconds from death: known ${DS(t.known, corpse.diedAt)}, claimed ${DS(t.claimed, corpse.diedAt)}, gathered ${DS(t.gathered, corpse.diedAt)}, lifted ${DS(t.lifted, corpse.diedAt)}, at the grave ${DS(t.atGrave, corpse.diedAt)}, buried ${DS(t.buried, corpse.diedAt)}, things stowed ${DS(t.stowed, corpse.diedAt)}; card words: ${[...words].join(" | ")}`);
  if (BLIND) assert.ok((t.known - corpse.diedAt) * g.ages.daySeconds > 3, "blind kin did not know at once: known after " + ((t.known - corpse.diedAt) * g.ages.daySeconds).toFixed(0) + " s");
  assert.ok(t.known <= t.claimed && t.claimed <= t.gathered && t.gathered <= t.lifted && t.lifted <= t.atGrave && t.atGrave <= t.buried && t.buried <= t.stowed, "the steps came in order");
});

await test("X4 the stone: set on the grave by the kin with placeJob (none is painted), and the things are in the house crate; no item came or went", () => {
  const cell = av.deaths.stoneCell(corpse);
  assert.equal(corpse.stone, "placed", "a stone was set"); assert.equal(g.world.getBlock(cell.x, cell.y, cell.z), ID.cobble, "the stone block stands on the grave");
  assert.equal(g.drops.list.filter(d => deadOfTag(d.tag) !== null).length, 0, "no estate drop is left lying");
  assert.ok(logsOf() >= logsBefore, "the logs of the dead are all still there (in the crate): " + logsOf() + " logs in the world, " + logsBefore + " before"); // more is fine: the other farmers of the town fell trees (field drops) while the kin bury
  const kin = head.entries.find(k => k.person.id === corpse.kin), t = housePlaces(kin.places.homeLot).tool, slots = g.crateSlots(Math.floor(t.x), Math.floor(t.y), Math.floor(t.z));
  assert.equal(slots.filter(Boolean).filter(s => s.id === ITEM.oak_log).reduce((n, s) => n + s.n, 0) >= LOGS, true, "the logs are in the kin's house crate");
});

console.log(`${passed} passed`);
