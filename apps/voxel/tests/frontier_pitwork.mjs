// A quarrier of a real Frontier town works by an ERRAND of the player's verbs (world/pitdig.js), headless on the real blocks, Avatars and Bodies: the body walks to the pit, goes DOWN the shaft by the ladder
// (the body layer climbs, no position is written), breaks the first solid block of the dig order with the pick at the player's break time, picks up the rubble the block drops, and, when the work begins
// again, climbs up and puts the rubble in the crate beside the pit. Item counts are conserved: what the crate holds is what the blocks dropped.
// Run: node tests/frontier_pitwork.mjs   (about two minutes: the sim is run to the demo year)
import assert from "node:assert/strict";
import {blocks} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {Sim} from "../src/game/sim.js";
import {DropList} from "../src/game/droplist.js";
import {newStack, inventoryOver} from "../src/game/inventory.js";
import {dropsOfBlock} from "../src/game/blockwork.js";
import {makeHeadTown, spawnBody, WALK_SPEED, paceOf, DAY_SECONDS} from "../src/game/frontier/match/headtown.js";
import {goIntent, goResult, CATCHUP} from "../src/game/frontier/world/bodies.js";
import {START_TIME} from "../src/game/frontier/world/calendar.js";
import {storeCell} from "../src/game/frontier/world/stores.js";
import {pitOrigin, LOWER_Y, faceCell} from "../src/game/frontier/world/pits.js";
import {nextFace} from "../src/game/frontier/world/pitdig.js";
import {giveFixture} from "./pit_fixture.mjs";

/** Game seconds of one tick; the longest a stage may take (a hard stop so a bug fails instead of hanging). */
const TICK = 0.1, MAX_SECONDS = 1500;
/** Times of day: a moment into the first working stretch (0.12 to 0.2), lunch, the afternoon stretch. */
const STRETCH = 0.125, LUNCH = 0.3, AFTERNOON = 0.4;
/** Blocks dug before the work stops for lunch. */
const DIGS = 3;

let seed = 12345; Math.random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; // a seeded random: the same answer every run
globalThis.__frontierActors = ["quarrier"];
globalThis.__frontierEmergent = "off"; // this harness steps the body itself (placeAt + bodies.step) and never runs the emergent day's tasks (day/emergent.js, the default since 62cd2b3d0): without the clock day no errand starts
const head = makeHeadTown({work: true, doorsOpen: true, townId: 1}), {rt, av, world, town} = head;
rt.actors.enable(true, ["quarrier"]);
assert.ok(rt.actors.converted("quarrier") && !rt.actors.converted("miner"));
rt.work.pits.syncPits(); rt.live.setWorks(rt.work.pits.items()); // the shaft and the chamber, drawn once, as the game's live world does
const quarrier = head.entries.find(e => e.person.job === "quarrier" && e.person.age >= 14 && e.person.age < 65 && e.places.workLot);
assert.ok(quarrier, "the town has a quarrier at work age with a pit");
assert.equal(rt.work.pits.pitFor(town.id, "quarrier", 0), null, "no rig round is played for a converted quarrier");
const lot = quarrier.places.workLot, origin = pitOrigin(lot), chest = storeCell(lot, "quarrier"), key = `${chest.x},${chest.y},${chest.z}`;
assert.equal(blocks[world.getBlock(chest.x, chest.y, chest.z)].key, "crate", "the pit's crate stands in the world");
assert.ok(blocks[world.getBlock(origin[0], LOWER_Y, origin[1])].key.startsWith("ladder"), "the shaft has its ladder");
assert.equal(world.getBlock(origin[0] + 1, LOWER_Y, origin[1]), 0, "the chamber is open");

const sim = new Sim(world, {onBreak() {}, sound() {}, quench() {}}), drops = new DropList(), containers = new Map();
const g = {world, sim, drops, renderer: {scene: {add() {}, remove() {}}, origin: [0, 0, 0]}, sound() {}, particles: {burst() {}, chips() {}, add() {}}, player: {mode: "survival"},
  dropBlock(x, y, z, id, harvest = true) { for (const d of dropsOfBlock(blocks[id], harvest, Math.random)) drops.spawn(newStack(ITEM[d.key], d.n), [x + 0.5, y + d.dy, z + 0.5], [0, 0, 0]); }};
rt.actors.realm = {world, sim, drops, containers, bodies: () => rt.g.mobs.list.map(m => m.body), rng: () => Math.random()};
const settle = () => { for (const d of drops.list) { const b = d.body; let y = Math.floor(b.y); while (y > 0 && world.getBlock(Math.floor(b.x), y - 1, Math.floor(b.z)) <= 0) y--; b.y = Math.min(b.y, y + 0.25); } };

function tick() {
  rt.clock += TICK / DAY_SECONDS;
  av.bodies.frame(TICK);
  const tod = rt.timeOfDay(), w0 = av.placeAt(quarrier, tod), w = quarrier.goTo ? goIntent(w0, quarrier.goTo) : w0, floorY = av.standY(quarrier, w.x, w.z);
  const r = av.bodies.step(quarrier, {...w, needs: quarrier.goTo ? null : w.needs}, TICK, paceOf(quarrier.person), WALK_SPEED, false, floorY);
  if (quarrier.goTo) quarrier.goResult = goResult(r, r.y, quarrier.goTo);
  rt.actors.update(TICK); sim.update(TICK); drops.age(TICK); settle();
}
const record = () => rt.actors.pits.record, crateRubble = () => (containers.has(key) ? inventoryOver(containers.get(key)).count("rubble") + inventoryOver(containers.get(key)).count("dirt") : 0);
const faceNow = () => nextFace(origin, (x, y, z) => world.getBlock(x, y, z), new Set());

rt.clock = STRETCH - START_TIME;
spawnBody(head, quarrier, av.placeAt(quarrier, rt.timeOfDay()));
if (process.env.NO_FIXTURE) { // NO ENDOWMENT: a sim without packs gives the quarrier nothing; his first errand starts with an empty pack (before: a conjured pick and 16 torches, pitdig.js begin)
  for (let i = 0; i < 40 && !rt.actors.byPerson.get(quarrier.person.id); i++) tick();
  const bare = rt.actors.byPerson.get(quarrier.person.id);
  assert.ok(bare, "his first errand made his actor");
  assert.equal(bare.count("rubble_pickaxe") + bare.count("torch"), 0, "ENDOW the quarrier starts with no pick and no torch");
  console.log("ok ENDOW the quarrier starts with nothing");
  process.exit(0);
}
giveFixture(rt.actors.actorOfPerson(quarrier, []), "quarrier", "this test is about the walk and the dig, not about where his pick comes from");
const body = quarrier.mob.body, first = faceNow();
assert.ok(first, "a block of the gallery's dig order is solid");
let lowest = body.y, seconds = 0, last = {x: body.x, y: body.y, z: body.z}, far = 0;
const dug = [];
for (; seconds < MAX_SECONDS && record().filter(r => r.what === "done").length < DIGS; seconds += TICK) {
  tick(); rt.clock = STRETCH - START_TIME;
  lowest = Math.min(lowest, body.y); far = Math.max(far, Math.hypot(body.x - last.x, body.z - last.z)); last = {x: body.x, y: body.y, z: body.z};
  if (process.env.TRACE && Math.round(seconds * 10) % 100 === 0) console.log(`t=${seconds.toFixed(0)} body=${body.x.toFixed(1)},${body.y.toFixed(1)},${body.z.toFixed(1)} now=${[...rt.actors.errands][0]?.now} rec=${record().length}`);
}
assert.equal(record().filter(r => r.what === "done").length, DIGS, `${DIGS} digs finished: ${JSON.stringify(record().map(r => [r.what, r.why]))} after ${seconds.toFixed(0)} s`);
const RUN_FASTEST = WALK_SPEED * CATCHUP * TICK * 1.05; // blocks in one tick of a body running at its catch-up pace (bodies.js CATCHUP), with a little slack: more is a jump (the bar was a fixed 0.6, written at 1.7 blocks a second)
assert.ok(far < RUN_FASTEST, `the body never jumped: the longest move in one tick was ${far.toFixed(2)} blocks (most a run allows ${RUN_FASTEST.toFixed(2)})`);
assert.ok(lowest <= LOWER_Y + 0.5, `the body went down the shaft: lowest y ${lowest.toFixed(1)} (gallery floor ${LOWER_Y})`);
if (process.env.TRACE) console.log("first", JSON.stringify(first), "now", JSON.stringify(faceNow()), JSON.stringify(record().slice(0, 4).map(r => [r.cell, r.what, r.why])), JSON.stringify(record().flatMap(r => r.log.filter(l => l.verb === "break")).map(l => l.result ?? l)).slice(0, 600));
assert.equal(world.getBlock(first.x, first.y, first.z), 0, "the first face block is dug out");
const actor = rt.actors.byPerson.get(quarrier.person.id), pack = () => actor.count("rubble") + actor.count("dirt");
assert.ok(pack() >= DIGS, `the rubble is in the pack: ${pack()}`);
assert.ok(actor.has("rubble_pickaxe") && actor.has("torch"), "the pick and the torches are still in the pack");
const dropped = pack();
console.log(`ok a quarrier went down the shaft and dug ${DIGS} blocks in ${seconds.toFixed(0)} s, ${dropped} rubble in the pack, lowest y ${lowest.toFixed(1)}`);

// lunch: the work stops; the next stretch begins by climbing out and putting the rubble in the crate
rt.clock = LUNCH - START_TIME;
for (let t = 0; t < 30; t += TICK) tick();
rt.clock = AFTERNOON - START_TIME;
const before = record().length, carried = pack();
assert.ok(carried >= dropped, `the pack still holds what was dug: ${carried} of ${dropped}`);
for (seconds = 0; seconds < MAX_SECONDS && (crateRubble() === 0 || pack() > 0); seconds += TICK) { tick(); rt.clock = AFTERNOON - START_TIME; }
if (process.env.TRACE) console.log("after", seconds, JSON.stringify(record().slice(-4).map(r => [r.what, r.why, r.cut])), "body", body.y, "errand", [...rt.actors.errands][0]?.now, "goTo", JSON.stringify(quarrier.goTo), "day", JSON.stringify(quarrier.day?.tasks?.[quarrier.day.i]));
for (let t = 0; t < 0.5; t += TICK) tick(); // the finished errand is recorded on the next frame
assert.ok(record().length > before, "a delivery errand ran");
assert.equal(crateRubble(), carried, `every piece dug is in the crate: ${crateRubble()} of ${carried} (pack ${pack()}, lying ${drops.list.length})`);
assert.equal(drops.list.filter(d => d.stack.id === ITEM.rubble || d.stack.id === ITEM.dirt).length, 0, "nothing the digging made is left lying");
void faceCell;
console.log("1 test passed");
