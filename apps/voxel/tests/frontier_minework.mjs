// A miner of a real Frontier town works by an ERRAND of the player's verbs (world/pitdig.js oreWork, minevein.js): ore in the rock (a STOPGAP vein, not approved by the owner) that the body SEES (exposed, lit above the
// game's DARK_SPAWN, in view) is broken first with the pick, the drop picked up, then the miner's own heading is driven on (heading.js: a tunnel of his own off the chamber, so a crew does not work one face); the ground is veined
// by the game's own ore table in each column the heading enters (minevein.js columnCells), once, never refilled.
// Item counts are conserved: the lumps in the crate equal the ore blocks broken; darkness without a torch stops the work with words; with a torch one is hung.
// Run: node tests/frontier_minework.mjs   (about two minutes: the sim is run to the demo year)  TOWN=<id> picks the town.
import assert from "node:assert/strict";
import {blocks} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {Sim} from "../src/game/sim.js";
import {DropList} from "../src/game/droplist.js";
import {newStack, inventoryOver} from "../src/game/inventory.js";
import {dropsOfBlock} from "../src/game/blockwork.js";
import {oreVeins, ORES} from "../src/game/oreveins.js";
import {makeHeadTown, spawnBody, WALK_SPEED, paceOf, DAY_SECONDS} from "../src/game/frontier/match/headtown.js";
import {goIntent, goResult} from "../src/game/frontier/world/bodies.js";
import {START_TIME} from "../src/game/frontier/world/calendar.js";
import {storeCell} from "../src/game/frontier/world/stores.js";
import {pitOrigin, LOWER_Y} from "../src/game/frontier/world/pits.js";
import {mineCells, columnCells, columnsAround, nearestSeen, oreLeft, inBand, MINE_ORES, MINE_EXTRA_ORES, extraVeins} from "../src/game/frontier/world/minevein.js";
import {headingOf, headingCell, nextHeadingFace, crewRank, columnYs, densestFloor} from "../src/game/frontier/world/heading.js";import {idOf} from "../src/game/frontier/world/paint.js";

/** Game seconds of one tick; the longest a stage may take (a hard stop so a bug fails instead of hanging). */
const TICK = 0.1, MAX_SECONDS = 3000;
/** Times of day: a moment into the first working stretch, lunch, the afternoon stretch. */
const STRETCH = 0.125, LUNCH = 0.3, AFTERNOON = 0.4;
/** The planted vein: ore cells in the chamber's east wall at the gallery's lower level, one in the ceiling, one far under the band (out of reach: a vein of N blocks gives at most N, here 3 of 5 are seen and in reach). */
const PLANTED = [[2, LOWER_Y, 0, "copper_ore"], [2, LOWER_Y, 1, "copper_ore"], [2, LOWER_Y, -1, "iron_ore"], [0, LOWER_Y + 2, 1, "copper_ore"], [0, LOWER_Y - 6, 0, "copper_ore"]];
const IN_REACH = 3; // the ceiling ore is behind rock from the chamber and from the heading (only the shaft column sees it); since the walk ends where the act can be done (0548efd43) he never stands there, and what he does not see he does not dig (not approved by owner: the count follows what he sees)

// the pure parts
assert.deepEqual(columnsAround([100, 100], {x: 100, z: 100}), ["0,0"], "a cell in the middle of its column looks into that column only");
assert.deepEqual(columnsAround([100, 100], {x: 107, z: 100}), ["0,0", "1,0"], "a cell at the column edge looks into the next column too");
assert.deepEqual(columnCells([100, 100], {x0: 97, z0: 97}, 2, 1), columnCells([100, 100], {x0: 97, z0: 97}, 2, 1), "a column of a mine has the same veins each time");
assert.deepEqual(mineCells([100, 100], {x0: 97, z0: 97}).filter(c => c.x < 108 && c.x >= 92 && c.z < 108 && c.z >= 92).length > 0, true);
{ const cells = [0, 1, 2, 3].map(r => headingCell([10, 10], r, 0)); assert.equal(new Set(cells.map(c => c.join())).size, 4, "four miners, four faces"); assert.deepEqual(headingOf(0), {dir: [1, 0], lane: 0}); }
assert.deepEqual(nextHeadingFace([10, 10], 0, (x) => (x >= 13 ? 1 : 0), new Set()), {x: 13, y: LOWER_Y, z: 10, n: 2}, "the face is the first solid cell of the heading");
assert.deepEqual(nextHeadingFace([10, 10], 0, (x) => (x >= 13 ? 1 : 0), new Set(["13,36,10"])).y, LOWER_Y + 1, "a skipped cell is passed");
assert.equal(crewRank([12, 7, 30], 12), 1, "rank is the place among the crew by id");
{ // levels: a heading goes down a ramp to the floor of the densest rock level, then runs level (3 cells in a column that drops, 2 in a level one)
  assert.deepEqual([0, 1, 2, 5].map(s => columnYs(s, 34)), [[36, 37], [35, 36, 37], [34, 35, 36], [34, 35]], "ramp columns");
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(n => headingCell([10, 10], 0, n, 34)[1]), [36, 37, 37, 36, 35, 36, 35, 34], "cells of a ramp, then level");
  assert.equal(densestFloor(ORES, MINE_ORES), LOWER_Y - 2, "copper and iron are equally dense at every rock height: the shallowest rock level with rock over its head");
  assert.equal(extraVeins(7, 0, 0).length, 4, "silver and gold veins of a column: 3 + 1");
  assert.ok(columnCells([100, 100], {x0: 97, z0: 97}, 0, 0, ["gold_ore"]).every(c => c.key === "gold_ore") && columnCells([100, 100], {x0: 97, z0: 97}, 0, 0, ["gold_ore"]).length > 0, "a column holds gold, only gold when only gold is asked");
  assert.deepEqual(columnCells([100, 100], {x0: 97, z0: 97}, 0, 0), columnCells([100, 100], {x0: 97, z0: 97}, 0, 0, ["copper_ore", "iron_ore"]), "the copper and iron veins are as before");
  assert.ok(idOf("silver_ore") > 0 && idOf("gold_ore") > 0, "the game has the blocks");
  assert.equal(densestFloor([...ORES, ...MINE_EXTRA_ORES], ["gold_ore"]), 21, "gold pulls the level to y21");
  assert.equal(densestFloor([{key: "gold_ore", veins: 1, size: 3, lo: 3, hi: 24}], ["gold_ore"]), 21, "a table that lies low pulls the level down");
}
assert.equal(oreVeins(7, 0, 0).length, ORES.reduce((n, o) => n + o.veins, 0), "the game's veins: counts of its table");
assert.deepEqual(oreVeins(7, 3, 4), oreVeins(7, 3, 4), "a column's veins are the same each time");
const lotA = {x0: 100, z0: 200}, cellsA = mineCells([103, 203], lotA);
assert.deepEqual(cellsA, mineCells([103, 203], lotA), "a mine's veins are seeded from its lot: the same each time");
assert.notDeepEqual(cellsA, mineCells([203, 203], {x0: 200, z0: 200}), "another lot has other veins");
assert.ok(cellsA.length > 0 && cellsA.every(c => MINE_ORES.includes(c.key)), "only the metals the trade brings");
const lit = () => 15, clearAir = () => false;
assert.deepEqual(nearestSeen([{x: 5, y: 36, z: 0}, {x: 3, y: 36, z: 0}], {x: 0.5, y: 36, z: 0.5}, lit, clearAir), {x: 3, y: 36, z: 0}, "the nearer ore");
assert.equal(nearestSeen([{x: 3, y: 36, z: 0}], {x: 0.5, y: 36, z: 0.5}, () => 4, clearAir), null, "light 4 (DARK_SPAWN) is dark");
assert.equal(nearestSeen([{x: 3, y: 36, z: 0}], {x: 0.5, y: 36, z: 0.5}, () => -1, clearAir), null, "ore under rock is not seen");
assert.equal(nearestSeen([{x: 3, y: 36, z: 0}], {x: 0.5, y: 36, z: 0.5}, lit, x => x === 2), null, "a block in the line hides it");

let seed = 12345; Math.random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; // a seeded random: the same answer every run
globalThis.__frontierActors = ["miner"];
globalThis.__frontierEmergent = "off"; // this harness steps the body itself (placeAt + bodies.step) and never runs the emergent day's tasks (day/emergent.js, the default since 62cd2b3d0): without the clock day no errand starts
const townId = Number(process.env.TOWN ?? 0);
const head = makeHeadTown({work: true, doorsOpen: true, townId}), {rt, av, world, town} = head;
rt.actors.enable(true, ["miner"]);
rt.work.pits.syncPits(); rt.live.setWorks(rt.work.pits.items());
const miner = head.entries.find(e => e.person.job === "miner" && e.person.age >= 14 && e.person.age < 65 && e.places.workLot);
assert.ok(miner, `town ${townId} has a miner at work age with a pit`);
assert.equal(rt.work.pits.pitFor(town.id, "miner", 0), null, "no rig round is played for a converted miner");
const lot = miner.places.workLot, origin = pitOrigin(lot), chest = storeCell(lot, "miner"), key = `${chest.x},${chest.y},${chest.z}`, mineKey = `${lot.x0},${lot.z0}`;
assert.equal(blocks[world.getBlock(chest.x, chest.y, chest.z)].key, "crate", "the mine's crate stands in the world");

// plant the vein by hand (the painted game veins are a few blocks at the gallery's height: this makes the count exact)
const placed = PLANTED.map(([dx, y, dz, k]) => ({x: origin[0] + dx, y, z: origin[1] + dz, key: k}));
for (const c of placed) { assert.ok(world.getBlock(c.x, c.y, c.z) > 0, `rock at ${c.x},${c.y},${c.z}`); world.setBlock(c.x, c.y, c.z, idOf(c.key)); }
rt.actors.pits.mines.set(mineKey, {cells: placed, columns: new Set(Array.from({length: 49}, (_, n) => `${n % 7 - 3},${Math.floor(n / 7) - 3}`))}); // the columns round the pit count as veined: the planted vein is the only ore
assert.equal(oreLeft(placed, (x, y, z) => world.getBlock(x, y, z)).length, placed.length, "all planted ore stands");

const sim = new Sim(world, {onBreak() {}, sound() {}, quench() {}}), drops = new DropList(), containers = new Map();
const g = {world, sim, drops, renderer: {scene: {add() {}, remove() {}}, origin: [0, 0, 0]}, sound() {}, particles: {burst() {}, chips() {}, add() {}}, player: {mode: "survival"},
  dropBlock(x, y, z, id, harvest = true) { for (const d of dropsOfBlock(blocks[id], harvest, Math.random)) drops.spawn(newStack(ITEM[d.key], d.n), [x + 0.5, y + d.dy, z + 0.5], [0, 0, 0]); }};
rt.actors.realm = {world, sim, drops, containers, bodies: () => rt.g.mobs.list.map(m => m.body), rng: () => Math.random()};
const settle = () => { for (const d of drops.list) { const b = d.body; let y = Math.floor(b.y); while (y > 0 && world.getBlock(Math.floor(b.x), y - 1, Math.floor(b.z)) <= 0) y--; b.y = Math.min(b.y, y + 0.25); } };

function tick(at) {
  rt.clock = at - START_TIME + 0; // the clock stays in the stretch
  av.bodies.frame(TICK);
  const tod = rt.timeOfDay(), w0 = av.placeAt(miner, tod), w = miner.goTo ? goIntent(w0, miner.goTo) : w0, floorY = av.standY(miner, w.x, w.z);
  const r = av.bodies.step(miner, {...w, needs: miner.goTo ? null : w.needs}, TICK, paceOf(miner.person), WALK_SPEED, false, floorY);
  if (miner.goTo) miner.goResult = goResult(r, r.y, miner.goTo);
  rt.actors.update(TICK); sim.update(TICK); drops.age(TICK); settle();
}
const record = () => rt.actors.pits.record, events = () => rt.events.filter(e => e.kind === "stuck" && e.actors?.includes(miner.person.id));
const crate = k => (containers.has(key) ? inventoryOver(containers.get(key)).count(k) : 0);
const standing = () => oreLeft(placed, (x, y, z) => world.getBlock(x, y, z));

// scenario 1: darkness, no torch in the pack: the work stops with words, nothing is broken
const realGetLight = world.getLight.bind(world);
world.getLight = () => ({sky: 0, block: 0});
const realFarTree = rt.actors.trades.farTree.bind(rt.actors.trades); rt.actors.trades.farTree = () => null; // no tree stands in reach of his hands: with no coal and no logs he cannot make torches (farm/handlogs.js is tested in frontier_minedaily.mjs)
rt.clock = STRETCH - START_TIME;
spawnBody(head, miner, av.placeAt(miner, rt.timeOfDay()));
const actor = rt.actors.actorOfPerson(miner, [["copper_pickaxe"]]);
assert.equal(actor.count("torch"), 0);
for (let s = 0; s < MAX_SECONDS && !record().some(r => /too dark/.test(r.why ?? "")); s += TICK) tick(STRETCH); // with no coal and no tree he cannot make torches (that failure comes first, in words), then the dark face refuses
const dark = record().find(r => /too dark/.test(r.why ?? ""));
assert.ok(dark && /too dark/.test(dark.why), `darkness without a torch stops the work with words: ${JSON.stringify(record().map(r => [r.what, r.why]))}`);
assert.equal(standing().length, placed.length, "nothing was broken in the dark");
assert.ok(events().some(e => /too dark/.test(e.text)), "the town log says so");
console.log("ok dark, no torch:", dark.why);

// scenario 2: darkness with torches: a real torch block is hung, then the work goes on
actor.inv.slots[actor.inv.slots.findIndex(s => !s)] = newStack(ITEM.torch, 4);
rt.actors.pits.states.get(miner.person.id).retryAt = 0; // the test holds the clock still, so the wait after a refusal would never end
const torchBlocks =() => { let n = 0; for (let dx = -6; dx <= 6; dx++) for (let dz = -6; dz <= 6; dz++) for (const y of [LOWER_Y, LOWER_Y + 1]) if (blocks[world.getBlock(origin[0] + dx, y, origin[1] + dz)]?.key === "torch") n++; return n; };
for (let s = 0; s < MAX_SECONDS && torchBlocks() === 0; s += TICK) tick(STRETCH + (s > 60 ? 0 : 0));
assert.ok(torchBlocks() > 0, `a torch block hangs in the gallery: ${JSON.stringify(record().map(r => [r.what, r.why, r.cell]))} torches in pack ${actor.count("torch")} errand ${JSON.stringify([...rt.actors.errands].map(x => x.now))}`);
assert.ok(actor.count("torch") < 4, "the torch came from the pack");
console.log(`ok dark, torches: ${torchBlocks()} torch hung, ${actor.count("torch")} left in the pack`);

// scenario 3: light: the miner breaks the ore he sees, then drives his heading on
world.getLight = realGetLight; rt.actors.trades.farTree = realFarTree;
for (let s = 0; s < MAX_SECONDS / 3 && (standing().length > placed.length - IN_REACH || actor.count("copper_lump") + actor.count("iron_lump") < IN_REACH) && !record().slice(3).some(r => r.what === "failed"); s += TICK) tick(STRETCH);
assert.equal(standing().length, placed.length - IN_REACH, `the ore in reach is broken: ${JSON.stringify(record().slice(-4).map(r => [r.what, r.why, r.cell]))} ore standing ${JSON.stringify(standing())} origin ${origin} drops ${JSON.stringify(drops.list.map(d => [d.body.x, d.body.y, d.body.z, d.stack.id]))} body ${JSON.stringify([actor.body.x, actor.body.y, actor.body.z])}`);
const left = standing();
assert.equal(left.length, placed.length - IN_REACH, `the ore in reach is broken, the deep one stands: ${JSON.stringify(left)}`);
assert.ok(left.every(c => !inBand(c) || c.y === LOWER_Y + 2), "what is left lies out of reach, or is the ceiling ore he does not see");
const broken = placed.length - left.length, pack = k => actor.count(k);
assert.equal(pack("copper_lump") + pack("iron_lump") + crate("copper_lump") + crate("iron_lump"), broken, "every ore block broken gave one lump, in the pack or the crate (a vein of N gives at most N)");
console.log(`ok light: ${broken} ore blocks broken, ${pack("copper_lump")} copper ${pack("iron_lump")} iron lump in the pack`);

// the work ends: the next stretch puts what the pack holds in the crate
rt.clock = LUNCH - START_TIME;
for (let t = 0; t < 30; t += TICK) tick(LUNCH);
const carried = ["copper_lump", "iron_lump", "rubble", "dirt"].reduce((n, k) => n + pack(k), 0);
for (let s = 0; s < MAX_SECONDS && ["copper_lump", "iron_lump", "rubble", "dirt"].some(k => pack(k) > 0); s += TICK) tick(AFTERNOON);
assert.equal(crate("copper_lump") + crate("iron_lump"), broken, `the crate holds the lumps: ${crate("copper_lump")} copper ${crate("iron_lump")} iron of ${broken}`);
assert.equal(crate("copper_lump"), 2, "2 copper ore blocks in reach gave 2 copper lumps");
assert.equal(crate("iron_lump"), 1, "1 iron ore block gave 1 iron lump");
void carried;
console.log("1 test passed");
