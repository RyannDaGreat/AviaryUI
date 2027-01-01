// A woodcutter's errand stands only where a body can stand and reach by walking (body22; the three cells of body21's table: "walk onto 975,43,303", "walk round to the side the tree falls away from ... no way through the blocks", "walk to within reach of ...").
// S1 the gather step hands the DROP to `onto` (not just its cell), and the walk it makes ends on a level a body can stand at from which the player's pick-up takes a drop lying one block up on a heap of logs.
// S2 a tree behind a wall no route passes is no candidate: pickTree takes a tree on his own side (the old code took the nearest, by straight distance, and the errand died "no way through the blocks").
// S3 when the best side of a tree cannot be stood on, another side is used (standFor): the player may fell from any side.
// S4 a rig drop falls and rests on the ground as on the page (fieldhead.js tickField), instead of hanging in the air for ever.
// Run: node tests/frontier_standcells.mjs   env: TOWN=4 SEED=1
import assert from "node:assert/strict";
import {fellSteps} from "../src/game/actor/errands.js";
import {standLevels} from "../src/game/frontier/world/walk.js";
import {pickable} from "../src/game/droplist.js";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {markNearWork, markNearEat} from "../src/game/frontier/match/nearwork.js";
import {tickField} from "../src/game/frontier/match/fieldhead.js";
import {blocks} from "../src/game/blocks.js";
import {newStack} from "../src/game/inventory.js";
import {ITEM} from "../src/game/items.js";

// S1: a heap of logs: the drop lies at y 42.5 over ground whose top is 41 (cell y 42): the body stands at 41.
const GROUND_TOP = 41, HEAP_Y = 42.5, DROP_X = 5.5, DROP_Z = 5.5, FAR = 20;
const flat = {getBlock: (x, y) => (y < GROUND_TOP ? 1 : 0)};
const drop = {body: {x: DROP_X, y: HEAP_Y, z: DROP_Z}, stack: {n: 1}, age: 10};
const asked = [];
const steps = fellSteps([{x: 0, y: GROUND_TOP, z: 0}], null, {onto: (cell, d) => { asked.push({cell, d}); return []; }});
const gather = steps.find(s => s.label === "gather what fell");
gather.steps({realm: {drops: {list: [drop]}}, body: {x: FAR, z: FAR}});
assert.equal(asked.length, 1, "S1 the gather step asks for a walk to the drop");
assert.equal(asked[0].d, drop, "S1 it hands the drop itself to `onto` (a walk to the cell's own level cannot be arrived at from the ground below a drop one block up)");
const {dropStep} = await import("../src/game/frontier/world/actorwork.js");
const step = dropStep(flat, drop, asked[0].cell)[0], spot = step.walk({feet: [FAR, GROUND_TOP, FAR]});
assert.ok(spot && standLevels(flat, Math.floor(spot.x), Math.floor(spot.z), spot.y, spot.y).length, "S1 the spot is a level a body can stand at");
assert.ok(pickable({age: Infinity, body: drop.body}, [spot.x, spot.y, spot.z]), "S1 from the spot the player's pick-up takes the drop");
console.log("ok   S1 the walk to a drop on a heap ends on standing ground");

// S2, S3, S4 need a town.
const TOWN = Number(process.env.TOWN ?? 4), SEED = Number(process.env.SEED ?? 1), SETUP_DAYS = 0.2, MARK_EVERY_TICKS = 50, MIN_TREE_DISTANCE = 6, WALL_HEIGHT = 40, WALL_DEPTH = 2;
let seed = SEED; Math.random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const head = await makeNearTown({townId: TOWN, farming: true, errands: ["woodcutter"]}), {rt} = head;
let ticks = 0;
await runNearDays(head, SETUP_DAYS, {onTick: async h => { if (ticks++ % MARK_EVERY_TICKS === 0) { await markNearWork(h, ["woodcutter"]); await markNearEat(h, h.entries.filter(e => e.mob).map(e => e.person.id)); } }});
const trades = rt.actors.trades, world = rt.g.world, realGet = world.getBlock.bind(world);
const woodcutter = head.entries.find(x => x.person.job === "woodcutter" && x.mob && trades.states.get(x.person.id));
assert.ok(woodcutter, `town ${TOWN} has a woodcutter with a body`);
const grove = rt.ground.groves.find(g => g.town === woodcutter.town.id), get = (x, y, z) => world.getBlock(x, y, z), b = woodcutter.mob.body;
let near = trades.pickTree(woodcutter, grove, get);
while (near && Math.hypot(near.foot[0].x - b.x, near.foot[0].z - b.z) < MIN_TREE_DISTANCE) { // where the woodcutter stands after the setup days depends on the whole sim: a tree at his feet is skipped, the fixture needs the nearest one that is far enough
  trades.failedAt.add(trades.keyOf(woodcutter.town.id, near.tree));
  near = trades.pickTree(woodcutter, grove, get);
}
assert.ok(near, "the grove has a tree");
const tree = near.foot[0];
assert.ok(Math.hypot(tree.x - b.x, tree.z - b.z) >= MIN_TREE_DISTANCE, `the fixture tree is ${MIN_TREE_DISTANCE} or more blocks from the body`);

// S2: a wall between the body and its nearest tree, high and long enough that no route passes.
const alongX = Math.abs(tree.x - b.x) >= Math.abs(tree.z - b.z), axis = alongX ? "x" : "z", plane = Math.floor(((alongX ? b.x + tree.x : b.z + tree.z)) / 2);
const stone = blocks.findIndex(x => x?.name === "Stone Bricks"), sideOf = c => Math.sign(c - plane - 0.5);
assert.ok(stone > 0, "the block table has stone bricks");
world.getBlock = (x, y, z) => ((alongX ? x : z) >= plane && (alongX ? x : z) < plane + WALL_DEPTH && y >= Math.floor(b.y) && y < Math.floor(b.y) + WALL_HEIGHT ? stone : realGet(x, y, z));
try {
  trades.claimed.clear(); trades.failedAt.clear(); trades.unreachable.clear();
  const found = trades.pickTree(woodcutter, grove, get);
  assert.ok(found === null || sideOf(alongX ? found.foot[0].x : found.foot[0].z) === sideOf(alongX ? b.x : b.z), `S2 the tree he takes (${found && found.foot[0].x},${found && found.foot[0].z}) is on his side of the wall at ${axis} ${plane}, not the nearest one behind it (${tree.x},${tree.z})`);
} finally { world.getBlock = realGet; }
console.log("ok   S2 a tree behind a wall no route passes is no candidate");

// S3: the best side of the tree cannot be stood on (a pillar on its cell): another side is used.
trades.claimed.clear(); trades.failedAt.clear(); trades.unreachable.clear(); trades.floods.length = 0; // S2's look (with its wall) left a finished flood; S2 patched world.getBlock back, which sends no "block" event that would drop it
const first = trades.standFor(woodcutter, near, get);
assert.ok(first, "the tree has a place to cut it from");
const cx = Math.floor(first.spot.x), cz = Math.floor(first.spot.z), PILLAR = 3;
world.getBlock = (x, y, z) => (x === cx && z === cz && y >= Math.floor(first.spot.y) && y < Math.floor(first.spot.y) + PILLAR ? stone : realGet(x, y, z));
try {
  const second = trades.standFor(woodcutter, near, get);
  assert.ok(second && (Math.floor(second.spot.x) !== cx || Math.floor(second.spot.z) !== cz), "S3 another place is used when the first side is blocked");
} finally { world.getBlock = realGet; }
console.log("ok   S3 another side is tried");

// S4: a drop hung in the air over the ground comes down in a rig tick.
const air = {x: Math.floor(b.x) + 0.5, y: Math.floor(b.y) + 3.5, z: Math.floor(b.z) + 0.5}, hung = (rt.g.drops.spawn(newStack(ITEM.stick, 1), [air.x, air.y, air.z], [0, 0, 0]), rt.g.drops.list.at(-1));
tickField(head, 0.25);
assert.ok(hung.body.y < air.y - 1, `S4 a drop hung ${air.y - Math.floor(b.y)} blocks up rests on the ground after a tick (y ${hung.body.y})`);
rt.g.drops.remove(hung);
console.log("ok   S4 rig drops fall");
process.exit(0);
