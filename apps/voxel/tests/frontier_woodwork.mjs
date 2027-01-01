// A woodcutter of a real Frontier town works by an ERRAND of the player's verbs (tradeerrands.js), headless on the real blocks, the real Avatars and the real Bodies: in the first working stretch the woodcutter walks
// from where the day has them (home, at breakfast) to a real tree of the town's woods (no position is written), cuts it with the axe in hand, the tree falls by the game's felling, they pick up every
// log and every leaf-drop, walk to the chest at the workshop and put the logs in. Run: node tests/frontier_woodwork.mjs   (about two minutes: the sim is run to the demo year)
import assert from "node:assert/strict";
import {blocks, ID} from "../src/game/blocks.js";
import {ITEM, items} from "../src/game/items.js";
import {Sim} from "../src/game/sim.js";
import {DropList} from "../src/game/droplist.js";
import {newStack, inventoryOver} from "../src/game/inventory.js";
import {dropsOfBlock} from "../src/game/blockwork.js";
import {Felling} from "../src/game/nature/fellrun.js";
import {makeHeadTown, spawnBody, WALK_SPEED, paceOf, DAY_SECONDS, attachWork} from "../src/game/frontier/match/headtown.js";
import {goIntent, goResult, RUN_MAX} from "../src/game/frontier/world/bodies.js";
import {START_TIME} from "../src/game/frontier/world/calendar.js";
import {storeCell} from "../src/game/frontier/world/stores.js";
import {nextTree, atWork, workingNow, WOODCUTTER_AXE} from "../src/game/frontier/world/tradeerrands.js";
import {ActorWork} from "../src/game/frontier/world/actorwork.js";
import {rulesOf} from "../src/game/nature/felling.js";

/** Game seconds of one tick; the longest the whole errand may take (a hard stop so a bug fails instead of hanging). */
const TICK = 0.1, MAX_SECONDS = 1500;
/** Time of day at breakfast (before the first working stretch, 0.12 to 0.2) and a moment into the stretch. */
const BREAKFAST = 0.1, STRETCH = 0.125, LUNCH = 0.3, AFTERNOON = 0.4;
/** The farthest a body may move in one tick (blocks): a walker runs at most RUN_MAX blocks a second (bodies.js, the player's sprint) on open ground, plus RUN_SLACK for the float and the arrival frame (invented, not approved); a fall may be longer, but not here. A jump bigger than this is a teleport. */
const RUN_SLACK = 1.05, MAX_STEP = RUN_MAX * TICK * RUN_SLACK;

let seed = 12345; Math.random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; // a seeded random: the drops of leaves are chance, and a test must give the same answer every run
globalThis.__frontierEmergent = "off"; // this test runs the clock day (the errand starts in the working stretch the test sets), not the emergent day (the default since 62cd2b3d0): in that one the day gives breakfast here and no errand starts
globalThis.__frontierActors = ["woodcutter"]; // the switch, on before the town is made (the rounds and the woods are read once)
const head = makeHeadTown({work: true, doorsOpen: true}), {rt, av, world, town} = head;
rt.actors.enable(true, ["woodcutter"]);
assert.ok(rt.actors.converted("woodcutter") && !rt.actors.converted("smith"));
assert.equal(rt.work.woodSite(town.id), null, "the drawn woods are not played for a converted woodcutter");
const wood = town.lots.some(l => l.kind === "workplace:woodcutter") ? head.entries.find(e => e.person.job === "woodcutter" && e.person.age >= 14 && e.person.age < 65 && e.places.workLot) : null;
assert.ok(wood, "the town has a woodcutter at work age with a workshop");

/** A realm of the game's parts on the real blocks, headless: sim, drops, chests, and the felling system without a picture. */
const sim = new Sim(world, {onBreak() {}, sound() {}, quench() {}}), drops = new DropList(), containers = new Map();
const g = {world, sim, drops, renderer: {scene: {add() {}, remove() {}}, origin: [0, 0, 0]}, sound() {}, particles: {burst() {}, chips() {}, add() {}}, player: {mode: "survival"},
  dropBlock(x, y, z, id, harvest = true) { for (const d of dropsOfBlock(blocks[id], harvest, Math.random)) drops.spawn(newStack(ITEM[d.key], d.n), [x + 0.5, y + d.dy, z + 0.5], [0, 0, 0]); }};
const felling = Object.assign(new Felling(g), {meshesOf: () => [], draw() {}, group: {add() {}, remove() {}}});
rt.actors.realm = {world, sim, drops, containers, bodies: () => rt.g.mobs.list.map(m => m.body), rng: () => Math.random(), felling};

/** A drop falls to the ground under it (the game's Drops do; the list alone does not). */
const settle = () => { for (const d of drops.list) { const b = d.body; let y = Math.floor(b.y); while (y > 0 && world.getBlock(Math.floor(b.x), y - 1, Math.floor(b.z)) <= 0) y--; b.y = Math.min(b.y, y + 0.25); } };

/** One tick of the part of life.js update that moves one body: the request is the intent, the body layer walks, the answer goes back. */
function tick() {
  rt.clock += TICK / DAY_SECONDS;
  av.bodies.frame(TICK);
  const tod = rt.timeOfDay(), w0 = av.placeAt(wood, tod), w = wood.goTo ? goIntent(w0, wood.goTo) : w0, floorY = av.standY(wood, w.x, w.z);
  const r = av.bodies.step(wood, w, TICK, paceOf(wood.person), WALK_SPEED, false, floorY);
  if (wood.goTo) wood.goResult = goResult(r, r.y, wood.goTo);
  rt.actors.update(TICK); sim.update(TICK); drops.age(TICK); felling.update(TICK); settle();
}

rt.clock = BREAKFAST - START_TIME;
spawnBody(head, wood, av.placeAt(wood, rt.timeOfDay()));
const body = wood.mob.body, chest = storeCell(wood.places.workLot, "woodcutter"), key = `${chest.x},${chest.y},${chest.z}`;
assert.equal(blocks[world.getBlock(chest.x, chest.y, chest.z)].key, "crate", "the workshop's chest stands in the world");
const rules = rulesOf(blocks), get = (x, y, z) => world.getBlock(x, y, z), grove = rt.ground.groves.find(gr => gr.town === town.id);
const want = nextTree(grove.trees, get, rules, [body.x, body.z], new Set(), t => `${t.p}`);
assert.ok(want, "a tree of the town's woods stands");
const apart = Math.hypot(want.tree.x - body.x, want.tree.z - body.z), foot = want.foot[0], logsOf = () => { let n = 0; for (let y = foot.y; y < foot.y + 12; y++) if (rules.isLog(get(foot.x, y, foot.z))) n++; return n; };
const trunk = logsOf(), chestLogs = () => (containers.has(key) ? inventoryOver(containers.get(key)).count("oak_log") : 0);
assert.ok(trunk >= 4 && apart > 15, `a tree of ${trunk} logs stands ${apart.toFixed(0)} blocks from the woodcutter`);
assert.equal(drops.list.length, 0); assert.equal(chestLogs(), 0); assert.equal(atWork(wood.person, STRETCH), true);

// before the stretch nothing starts; in the stretch the woodcutter is given the errand
for (let t = 0; t < 5; t += TICK) tick();
assert.equal(rt.actors.trades.record.length + rt.actors.errands.size, 0, "breakfast: no errand yet");
rt.clock = STRETCH - START_TIME;
if (process.env.NO_FIXTURE) { // NO ENDOWMENT: a sim without packs gives the woodcutter nothing; his first errand starts with an empty pack (before: a conjured rubble hatchet, tradeerrands.js begin)
  for (let i = 0; i < 40 && !rt.actors.byPerson.get(wood.person.id); i++) tick();
  const bare = rt.actors.byPerson.get(wood.person.id);
  assert.ok(bare, "his first look made his actor");
  assert.equal(bare.count(WOODCUTTER_AXE), 0, "ENDOW the woodcutter starts with no axe");
  console.log("ok ENDOW the woodcutter starts with nothing");
  process.exit(0);
}
rt.actors.actorOfPerson(wood, []).inv.add(ITEM[WOODCUTTER_AXE], 1); console.log(`FIXTURE woodcutter: ${WOODCUTTER_AXE} (this test is about the walk, the fell and the carry, not about where his axe comes from)`);
const start = {x: body.x, y: body.y, z: body.z};
let last = {...start}, far = 0, steps = 0, seconds = 0, walked = 0, sawCut = false, felledAt = null;
for (; seconds < MAX_SECONDS; seconds += TICK) {
  tick(); rt.clock = STRETCH - START_TIME; // the work leg stays open (the clock is held in it): the first errand takes longer than the leg
  const moved = Math.hypot(body.x - last.x, body.z - last.z); far = Math.max(far, moved); walked += moved; last = {x: body.x, y: body.y, z: body.z}; steps++;
  const errand = [...rt.actors.errands][0]; if (errand?.actor.job?.verb === "break") sawCut = true;
  if (process.env.TRACE && steps % 100 === 0) console.log(`t=${seconds.toFixed(0)} body=${body.x.toFixed(1)},${body.y.toFixed(1)},${body.z.toFixed(1)} now=${errand?.now} walking=${JSON.stringify(errand?.walking?.spot)} goTo=${JSON.stringify(wood.goTo)} res=${JSON.stringify(wood.goResult)}`);
  if (felledAt === null && logsOf() < trunk) felledAt = seconds;
  if (rt.actors.trades.record.length) break;
}
const outcome = rt.actors.trades.record[0];
assert.equal(outcome?.what, "done", `the errand finished: ${JSON.stringify(rt.actors.trades.record)} after ${seconds.toFixed(0)} s`);
assert.ok(far < MAX_STEP, `the body never jumped: the longest move in one tick was ${far.toFixed(2)} blocks`);
assert.ok(walked > apart, `it walked ${walked.toFixed(0)} blocks to a tree ${apart.toFixed(0)} blocks away and back to the chest`);
assert.ok(sawCut && felledAt !== null, "it cut the tree with the axe (a job of the verb break), and the tree came down");
assert.equal(logsOf(), 0, "no log of the tree stands");
const actor = rt.actors.byPerson.get(wood.person.id), packLogs = () => actor.count("#log");
assert.ok(packLogs() >= trunk, `the logs are in the pack (the pack has room: the cutter goes for the next tree before walking to the chest): ${packLogs()} of ${trunk}`);
assert.equal(chestLogs(), 0, "nothing is in the chest yet");
assert.ok(actor.has(WOODCUTTER_AXE), "the axe is still in the woodcutter's pack");
const LOOK_TICKS_MAX = 2000; // a bound so a look that never ends fails the test instead of hanging it
for (let more = 0; more < LOOK_TICKS_MAX && rt.actors.trades.claimed.size === 0; more++) tick(); // his look for the next tree takes some updates (tradeerrands.js look): it is not instant
assert.equal(rt.actors.trades.claimed.size, 1, "the next tree is claimed (the second errand is under way) once his look for it ends");
console.log(`ok a woodcutter walked ${walked.toFixed(0)} blocks (tree ${apart.toFixed(0)} away), felled a tree of ${trunk} logs, carried them in the pack and went for the next tree in ${seconds.toFixed(0)} s; the body never moved more than ${far.toFixed(2)} blocks in a tick`);

// the work leg ends (lunch): the second tree is finished, nothing new begins; the logs stay in the pack
rt.clock = LUNCH - START_TIME; assert.equal(atWork(wood.person, LUNCH), false, "lunch is not work for this person");
for (seconds = 0; seconds < MAX_SECONDS && rt.actors.trades.record.length < 2; seconds += TICK) tick();
assert.equal(rt.actors.errands.size, 0, "the second errand ended");
assert.equal(rt.actors.trades.record.length, 2, `no third errand at lunch: ${JSON.stringify(rt.actors.trades.record.map(r => r.what))}`);
assert.equal(chestLogs(), 0, "still nothing in the chest: the pack carries the logs home");
const carried = packLogs();
assert.ok(carried > trunk || rt.actors.trades.record[1].what === "failed", `the second tree's logs are in the pack too: ${carried}`);
// the next work leg: the day begins by putting what is carried into the chest
rt.clock = AFTERNOON - START_TIME; assert.equal(atWork(wood.person, AFTERNOON), true, "the afternoon is work");
for (seconds = 0; seconds < MAX_SECONDS && rt.actors.trades.record.length < 3; seconds += TICK) tick();
assert.equal(rt.actors.trades.record[2]?.what, "done", `the delivery errand ended: ${JSON.stringify(rt.actors.trades.record.map(r => [r.what, r.why]))}`);
assert.equal(chestLogs(), carried, `every log carried is in the workshop's chest: ${chestLogs()} of ${carried}`);
const logDrops = drops.list.filter(d => items[d.stack.id].key.endsWith("_log")); // what lies in the canopy out of reach (a seedling, a stick) is a real drop in a real place: it is not carried to the chest
assert.equal(logDrops.length, 0, `no log is left lying: ${JSON.stringify(logDrops.map(d => [d.stack.id, d.stack.n]))}`);
// the afternoon work goes on with the next tree: the body is given back to the day when the work leg ends and that errand with it
for (seconds = 0; seconds < MAX_SECONDS && rt.actors.errands.size === 0; seconds += TICK) tick(); // his look for the next tree takes some updates (tradeerrands.js look) before the fourth errand is under way
assert.equal(rt.actors.errands.size, 1, "the fourth errand is under way");
rt.clock = LUNCH - START_TIME;
for (seconds = 0; seconds < MAX_SECONDS && rt.actors.errands.size > 0; seconds += TICK) tick();
assert.equal(rt.actors.errands.size, 0, "the fourth errand ended with the work leg");
assert.equal(wood.goTo ?? null, null, "the body is given back to the day");

// the next stretch: a second tree, claimed by nobody else
const second = nextTree(grove.trees, get, rules, [body.x, body.z], new Set(), t => `${t.p}`);
assert.ok(second && second.tree.p !== want.tree.p, "another tree stands for the next errand");
// under emergent days the body's own day says whether it is working (a need ends it), not the clock
const emergentStub = {covers: () => true}, dayOf = (kind, winding = null) => ({over: false, i: 0, tasks: [{kind}], winding});
assert.equal(workingNow({person: {job: "woodcutter", age: 30}, day: dayOf("work")}, 0.3, emergentStub), true, "the day's task is work: working, though the clock says lunch");
assert.equal(workingNow({person: {job: "woodcutter", age: 30}, day: dayOf("work", "hungry")}, 0.15, emergentStub), false, "a need is winding the work up: not working, though the clock says work");
assert.equal(workingNow({person: {job: "woodcutter", age: 30}, day: dayOf("eat")}, 0.15, emergentStub), false, "the day's task is a meal");
assert.equal(workingNow({person: {job: "woodcutter", age: 30}}, 0.15, null), true, "no emergent days: the clock's legs");
void ID; void attachWork; void ActorWork;
console.log("2 tests passed");
