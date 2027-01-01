// A villager who finds no tree because the land around is NOT LOADED (world.getBlock < 0 for the columns) says so, instead of claiming that no tree stands.
// N1 a woodcutter's hand-log search (tradeerrands.js handLogs) with the whole world unloaded: the refusal says "the land out there is not loaded yet", not "no tree stands".
// N2 a miner's (pitdig.js buyLogs -> handLogs): the same words.
// N3 the town log line of a woodcutter's failed search (saySearchFailed) says the land is not loaded.
// N4 control: with the land loaded and no tree to be had (farTree stubbed to find none and report nothing unloaded), the old words stay ("no tree stands").
// Run: node tests/frontier_notloaded.mjs   env: TOWN=4 SEED=1
import assert from "node:assert/strict";
import {ActorRefusal} from "../src/game/actor/actor.js";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {markNearWork, markNearEat} from "../src/game/frontier/match/nearwork.js";

const TOWN = Number(process.env.TOWN ?? 4), SEED = Number(process.env.SEED ?? 1), JOBS = ["miner", "woodcutter"];
const LOGS_SHORT = 2, SETUP_DAYS = 0.2, MARK_EVERY_TICKS = 50;
const NOT_LOADED = /the land out there is not loaded yet/, NO_TREE = /no tree stands within reach/, UNLOADED_ID = -1; // world.js getBlock answers -1 for a column that is not ready
let seed = SEED; Math.random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

const head = await makeNearTown({townId: TOWN, farming: true, errands: JOBS}), {rt} = head;
let ticks = 0;
await runNearDays(head, SETUP_DAYS, {onTick: async h => { if (ticks++ % MARK_EVERY_TICKS === 0) { await markNearWork(h, JOBS); await markNearEat(h, h.entries.filter(e => e.mob).map(e => e.person.id)); } }});
const pits = rt.actors.pits, trades = rt.actors.trades, world = rt.g.world;
const entryOf = (job, stateOf) => { const e = head.entries.find(x => x.person.job === job && x.mob && rt.actors.byPerson.get(x.person.id) && stateOf(x.person.id)); assert.ok(e, `town ${TOWN} has a ${job} with a body, an actor and a state`); return e; };
/** Query (calls `ask`). @param {Function} ask @returns {string} the message of the ActorRefusal it throws. */
const wordsOf = ask => { try { ask(); } catch (error) { if (error instanceof ActorRefusal) return error.message; throw error; } assert.fail("the call was to refuse"); };

const woodcutter = entryOf("woodcutter", id => trades.states.get(id)), miner = entryOf("miner", id => pits.states.get(id));
const realGet = world.getBlock;
world.getBlock = () => UNLOADED_ID; // the whole world is out of view
try {
  assert.match(wordsOf(() => trades.handLogs(woodcutter, trades.states.get(woodcutter.person.id), LOGS_SHORT)), NOT_LOADED, "N1 woodcutter: the words say the land is not loaded");
  assert.match(wordsOf(() => pits.handLogs(miner, LOGS_SHORT)), NOT_LOADED, "N2 miner: the words say the land is not loaded");
  const report = {}, chest = {x: woodcutter.mob.body.x, z: woodcutter.mob.body.z};
  trades.farTree(woodcutter, chest, (x, y, z) => world.getBlock(x, y, z), new Set(), report);
  const before = rt.events.length, state = trades.states.get(woodcutter.person.id);
  trades.said.clear(); trades.saySearchFailed(woodcutter, state, report);
  assert.match(rt.events.slice(before).map(x => x.text).join("|"), NOT_LOADED, "N3 the town log says the land is not loaded");
} finally { world.getBlock = realGet; }
const realFar = trades.farTree;
trades.farTree = () => null; // the land is loaded and no tree stands (the test's own stand-in)
try { assert.match(wordsOf(() => trades.handLogs(woodcutter, trades.states.get(woodcutter.person.id), LOGS_SHORT)), NO_TREE, "N4 loaded land, no tree: the old words"); } finally { trades.farTree = realFar; }
console.log("notloaded ok");
process.exit(0);
