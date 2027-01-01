// The work a woodcutter's look for a tree does in ONE frame is bounded (body24): trades.tick() takes at most the frame's budget of route search cells, however many trees stand behind a wall.
// Master's pickTree looped tree after tree in one call (a ladder of up to 22,500 cells for each side of each tree): one tick took 23 M cells over a day on the rig and one call took 107 s.
// B1 with a long wall between the woodcutter and the nearest trees and his errand cancelled, the look begins: over DAYS days no single trades.tick() takes more route search cells than BUDGET.
// B2 the look does end: a woodcutter chooses a tree (an errand begins) within the days, so the bound is not reached by doing nothing.
// Run: node tests/frontier_lookbudget.mjs   env: TOWN=4 SEED=1
import assert from "node:assert/strict";
import * as trade from "../src/game/frontier/world/tradeerrands.js";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {markNearWork, markNearEat} from "../src/game/frontier/match/nearwork.js";
import {blocks} from "../src/game/blocks.js";

const FRAME_SECONDS = 0.025, BUDGET = 300, DAYS = 0.15, // a page frame: 60 Hz at game speed 1.5 = 0.025 game s; its budget is LOOK_CELLS_PER_GAME_SECOND (12000) x that = 300 cells
 TOWN = Number(process.env.TOWN ?? 4), SEED = Number(process.env.SEED ?? 1), SETUP_DAYS = 0.2, MARK_EVERY_TICKS = 50, WALL_HEIGHT_BLOCKS = 40, WALL_DEPTH = 2, WALL_HALF = 30; // BUDGET = the frame's cells in tradeerrands.js (LOOK_CELLS_PER_FRAME), written here so master, which has none, is measured by the same number
let seed = SEED; Math.random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const head = await makeNearTown({townId: TOWN, farming: true, errands: ["woodcutter"]}), {rt} = head;
let ticks = 0;
await runNearDays(head, SETUP_DAYS, {marks: true, onTick: async h => { if (ticks++ % MARK_EVERY_TICKS === 0) { await markNearWork(h, ["woodcutter"]); await markNearEat(h, h.entries.filter(e => e.mob).map(e => e.person.id)); } }});
const trades = rt.actors.trades, world = rt.g.world, realGet = world.getBlock.bind(world), bodies = rt.avatars.bodies;
const woodcutter = head.entries.find(x => x.person.job === "woodcutter" && x.mob && trades.states.get(x.person.id));
assert.ok(woodcutter, `town ${TOWN} has a woodcutter with a body`);
const grove = rt.ground.groves.find(g => g.town === woodcutter.town.id), get = (x, y, z) => world.getBlock(x, y, z), b = woodcutter.mob.body, s = trades.states.get(woodcutter.person.id);
if (s.errand) { trades.work.cancel(s.errand); trades.finish(woodcutter, s, null, "the test starts a new look"); }
trades.claimed.clear(); trades.failedAt.clear(); trades.unreachable.clear();
const nearest = trades.pickTree(woodcutter, grove, get), tree = nearest.foot[0];
const alongX = Math.abs(tree.x - b.x) >= Math.abs(tree.z - b.z), plane = Math.floor((alongX ? b.x + tree.x : b.z + tree.z) / 2), stone = blocks.findIndex(x => x?.name === "Stone Bricks");
const home = {x: b.x, y: b.y, z: b.z};
const along = (x, z) => (alongX ? x : z), across = (x, z) => (alongX ? z : x);
world.getBlock = (x, y, z) => (along(x, z) >= plane && along(x, z) < plane + WALL_DEPTH && Math.abs(across(x, z) - across(home.x, home.z)) <= WALL_HALF && y >= Math.floor(home.y) - 2 && y < Math.floor(home.y) + WALL_HEIGHT_BLOCKS ? stone : realGet(x, y, z)); // a wall with an end: the way round it is long (a detour inside the widened windows), so the searches are big, and the look ends
trades.unreachable.clear(); trades.claimed.clear(); trades.failedAt.clear();

let cells = 0, mostCells = 0, begun = 0;
const cellsOf = {canWalkTo: bodies.canWalkTo, probeWalk: bodies.probeWalk};
bodies.canWalkTo = function (from, spot) { const r = cellsOf.canWalkTo.call(this, from, spot); cells += r.expanded; return r; }; // master: the whole ladder in one call
if (cellsOf.probeWalk) bodies.probeWalk = function* (from, spot, meter) { // the pieces: the cells taken from the meter
  const g = cellsOf.probeWalk.call(this, from, spot, meter);
  for (;;) { const before = meter.left, r = g.next(); if (Number.isFinite(before)) cells += before - meter.left; if (r.done) return r.value; yield; }
};
const tick = trades.tick.bind(trades);
trades.tick = (...args) => { cells = 0; const hadErrand = !!s.errand; tick(...args); mostCells = Math.max(mostCells, cells); if (!hadErrand && s.errand) begun++; };
try {
  await runNearDays(head, DAYS, {tick: FRAME_SECONDS, marks: true});
} finally { trades.tick = tick; bodies.canWalkTo = cellsOf.canWalkTo; if (cellsOf.probeWalk) bodies.probeWalk = cellsOf.probeWalk; world.getBlock = realGet; }
console.log(`most route search cells in one tick: ${mostCells} (budget ${BUDGET}); errands begun by the woodcutter: ${begun}`);
assert.ok(mostCells <= BUDGET, `B1 one tick took ${mostCells} cells of route search, over the budget of ${BUDGET}`);
assert.ok(begun > 0, "B2 the woodcutter never chose a tree");
console.log("ok   B1 no tick over the budget; B2 the look ends in a chosen tree");
process.exit(0);
