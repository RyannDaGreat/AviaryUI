// A villager for whom no tree stands on LOADED land, but who knows trees stand beyond it, walks toward them instead of failing (body21; main's ruling: the far sim makes his wood once the aggregate takes him).
// B1 loadedEdgeToward: the last loaded place on the line toward a far spot; none when the first column is not loaded.
// B2 a woodcutter's hand-log search (tradeerrands.js handLogs) with every tree out of the loaded square: returns a walk toward the trees (no ActorRefusal), whose spot is on loaded land, and the town log says "the nearest trees stand beyond the land in view".
// B3 a miner's (pitdig.js handLogs): the same.
// B4 control: with the whole world unloaded (no loaded step toward anything) the old refusal stays ("the land out there is not loaded yet").
// Run: node tests/frontier_beyondview.mjs   env: TOWN=4 SEED=1
import assert from "node:assert/strict";
import {loadedEdgeToward} from "../src/game/farm/handlogs.js";
import {ActorRefusal} from "../src/game/actor/actor.js";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {markNearWork, markNearEat} from "../src/game/frontier/match/nearwork.js";
import {rulesOf} from "../src/game/nature/felling.js";
import {blocks} from "../src/game/blocks.js";

assert.deepEqual(loadedEdgeToward((x, y, z) => (x > 10 ? -1 : 0), {x: 0.5, z: 0.5}, {x: 100.5, z: 0.5}, 40), {x: 10.5, z: 0.5}, "B1 the last loaded place on the line");
assert.equal(loadedEdgeToward(() => -1, {x: 0.5, z: 0.5}, {x: 9.5, z: 0.5}, 40), null, "B1 none when the first column is not loaded");
console.log("ok   B1 loadedEdgeToward");

const TOWN = Number(process.env.TOWN ?? 4), SEED = Number(process.env.SEED ?? 1), JOBS = ["miner", "woodcutter"];
const LOGS_SHORT = 2, SETUP_DAYS = 0.2, MARK_EVERY_TICKS = 50, UNLOADED_ID = -1, COLUMN = 16, LOADED_COLUMNS = 2; // columns round the body that answer; a chunk column is 16 blocks (world.js)
let seed = SEED; Math.random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const head = await makeNearTown({townId: TOWN, farming: true, errands: JOBS}), {rt} = head;
let ticks = 0;
await runNearDays(head, SETUP_DAYS, {onTick: async h => { if (ticks++ % MARK_EVERY_TICKS === 0) { await markNearWork(h, JOBS); await markNearEat(h, h.entries.filter(e => e.mob).map(e => e.person.id)); } }});
const pits = rt.actors.pits, trades = rt.actors.trades, world = rt.g.world, rules = rulesOf(blocks);
const entryOf = (job, stateOf) => { const e = head.entries.find(x => x.person.job === job && x.mob && rt.actors.byPerson.get(x.person.id) && stateOf(x.person.id)); assert.ok(e, `town ${TOWN} has a ${job} with a body, an actor and a state`); return e; };
const woodcutter = entryOf("woodcutter", id => trades.states.get(id)), miner = entryOf("miner", id => pits.states.get(id));
const realGet = world.getBlock.bind(world);
/** Query. A world in which only the columns within LOADED_COLUMNS of the entry answer, and no tree stands in them (logs and leaves read as air): every tree there is lies beyond the land in view. @param {object} e @returns {Function} getBlock */
const streamedWithoutTrees = e => {
  const cx = Math.floor(e.mob.body.x / COLUMN), cz = Math.floor(e.mob.body.z / COLUMN);
  return (x, y, z) => { if (Math.abs((x >> 4) - cx) > LOADED_COLUMNS || Math.abs((z >> 4) - cz) > LOADED_COLUMNS) return UNLOADED_ID; const id = realGet(x, y, z); return rules.isLog(id) || rules.isLeaf(id) ? 0 : id; };
};
const isLoadedSpot = (get, step, e) => { const spot = step.walk(); return get(Math.floor(spot.x), Math.floor(e.mob.body.y), Math.floor(spot.z)) >= 0; };

world.getBlock = streamedWithoutTrees(woodcutter);
try {
  const before = rt.events.length, state = trades.states.get(woodcutter.person.id);
  trades.said.clear();
  const steps = trades.handLogs(woodcutter, state, LOGS_SHORT);
  assert.ok(Array.isArray(steps) && steps.length === 1, "B2 the woodcutter walks toward the trees instead of failing");
  assert.ok(isLoadedSpot((x, y, z) => world.getBlock(x, y, z), steps[0], woodcutter), "B2 the spot he walks to is on loaded land");
  assert.match(rt.events.slice(before).map(x => x.text).join("|"), /the nearest trees stand beyond the land in view/, "B2 the town log says so");
} finally { world.getBlock = realGet; }
world.getBlock = streamedWithoutTrees(miner);
try {
  const steps = pits.handLogs(miner, LOGS_SHORT);
  assert.ok(Array.isArray(steps) && steps.length === 1, "B3 the miner walks toward the trees instead of failing");
} finally { world.getBlock = realGet; }
console.log("ok   B2, B3 a villager walks toward trees beyond the land in view");

world.getBlock = () => UNLOADED_ID;
try {
  assert.throws(() => trades.handLogs(woodcutter, trades.states.get(woodcutter.person.id), LOGS_SHORT), error => error instanceof ActorRefusal && /the land out there is not loaded yet/.test(error.message), "B4 nothing loaded: the old refusal");
} finally { world.getBlock = realGet; }
console.log("ok   B4 control");
process.exit(0);
