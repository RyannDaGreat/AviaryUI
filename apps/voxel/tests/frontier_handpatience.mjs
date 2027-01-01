// A miner or woodcutter short of logs for his tool waits for a log purchase only as long as breaking the logs by hand would take (tradeerrands.js handPatience, as the farmer's fieldwork.js handPatience), then breaks them by hand within the same day.
// Before: both waited until the end of the sim day (buyWait with no patience): on the page miners and woodcutters kept "cannot make his axe / his tools: 2 logs short, he is sent to buy them (waiting)" while trees stood next to them.
// P1 a miner 2 logs short, a seller forced open, a tree in reach: the first call waits for the purchase; once his patience is over (still the same day) the call is the by-hand rung and the shop errand is gone.
// P2 the same for a woodcutter (axeLogs).
// Run: node tests/frontier_handpatience.mjs   env: TOWN=4 SEED=1
import assert from "node:assert/strict";
import {ActorRefusal} from "../src/game/actor/actor.js";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {markNearWork, markNearEat} from "../src/game/frontier/match/nearwork.js";

const TOWN = Number(process.env.TOWN ?? 4), SEED = Number(process.env.SEED ?? 1);
const JOBS = ["miner", "woodcutter"];
/** Logs short (what a wooden tool takes: 2 logs make its planks and sticks). */
const LOGS_SHORT = 2;
/** Game days run before the case looks, so the workers have bodies and actors (a fraction of a day). */
const SETUP_DAYS = 0.2, MARK_EVERY_TICKS = 50;
/** Sim-day fraction added past the patience: a little, so the case still is the same day. */
const PAST_PATIENCE_SECONDS = 1;
/** The part of the words of a purchase wait (tradeerrands.js buyWait). */
const BUY_WORDS = /he is sent to buy them/;
let seed = SEED; Math.random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

const head = await makeNearTown({townId: TOWN, farming: true, errands: JOBS}), {rt} = head;
let ticks = 0;
await runNearDays(head, SETUP_DAYS, {onTick: async h => { if (ticks++ % MARK_EVERY_TICKS === 0) { await markNearWork(h, JOBS); await markNearEat(h, h.entries.filter(e => e.mob).map(e => e.person.id)); } }});
const pits = rt.actors.pits, trades = rt.actors.trades, shop = rt.shop;
assert.ok(rt.shoppingOn, "the page build has shopping on (this is the page's condition)");

/**
 * Command (asks `ask` once). @param {Function} ask @returns {string} "buy" when the call refuses with the purchase wait, "hand" when it is the by-hand rung (steps, or the refusal of that rung).
 */
const rungOf = ask => {
  try { ask(); return "hand"; } catch (error) {
    if (!(error instanceof ActorRefusal)) throw error;
    return BUY_WORDS.test(error.message) ? "buy" : "hand";
  }
};

/** Command. Runs one case for a worker of `job`: `ask(worker, state)` is the call under test, `stateOf` where his state lives. */
const caseOf = (label, job, stateOf, ask) => {
  const worker = head.entries.find(e => e.person.job === job && e.mob && rt.actors.byPerson.get(e.person.id) && stateOf(e.person.id));
  assert.ok(worker, `${label}: town ${TOWN} has a ${job} with a body, an actor and a state`);
  const id = worker.person.id, state = stateOf(id), call = () => ask(worker, state);
  const patience = trades.handPatience(worker, LOGS_SHORT), left = (1 - rt.timeOfDay()) * rt.g.ages.daySeconds;
  assert.ok(patience !== null, `${label}: a tree stands in reach of ${worker.person.name}`);
  assert.ok(patience + PAST_PATIENCE_SECONDS < left, `${label}: the patience (${patience.toFixed(1)} s) ends before the sim day (${left.toFixed(0)} s left)`);
  const realBuyable = trades.buyable;
  trades.buyable = () => true; // a seller of wood is forced open (the test's own stand-in for a stocked stall)
  try {
    if (shop.activeErrand(id)) shop.cancelErrand(id);
    state.buyUntil = null; state.gaveUp = undefined;
    assert.equal(rungOf(call), "buy", `${label}: a seller lists the wood: he waits for the purchase`);
    assert.ok(shop.activeErrand(id), `${label}: the shop errand is open while he waits`);
    rt.clock += (patience + PAST_PATIENCE_SECONDS) / rt.g.ages.daySeconds;
    assert.equal(rungOf(call), "hand", `${label}: his patience is over (same sim day): the by-hand rung`);
    assert.ok(!shop.activeErrand(id), `${label}: the shop errand is given up`);
  } finally { trades.buyable = realBuyable; }
  console.log(`${label}: ${worker.person.name} waited ${patience.toFixed(1)} s, then broke logs by hand`);
};

caseOf("P1 miner", "miner", id => pits.states.get(id), (e, s) => pits.buyLogs(e, LOGS_SHORT));
caseOf("P2 woodcutter", "woodcutter", id => trades.states.get(id), (e, s) => trades.axeLogs(e, s, LOGS_SHORT));
console.log("handpatience ok");
process.exit(0);
