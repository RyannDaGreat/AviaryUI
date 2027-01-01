// A miner or quarrier short of logs for his pick (pitdig.js buyLogs) follows the woodcutter's rule (tradeerrands.js buyable / buyWait), on the PAGE's build (shopping on):
// the purchase rung is open only where somebody of his town lists enough wood, and it ends with the sim day; then, or where nobody sells wood, he breaks the logs of a tree by hand.
// Before: on the page 5 of 5 miners kept "cannot make his tools: 2 logs short, he is sent to buy them (waiting)" for 3 game days (84 refusals, 0 dig steps), whether or not anyone sold wood.
// B1 real town: where the open stalls list no 2 logs of wood, the first call is already the by-hand rung (old code: the purchase wait, for ever).
// B2 a wood seller forced open (the stub is the test's own, undone after): the first call waits for the purchase; once the sim day is over the call is the by-hand rung and the shop errand is gone (old code: waits for ever).
// Run: node tests/frontier_pitbuy.mjs   (minutes: the sim is run to the demo year)   env: TOWN=4 SEED=1
import assert from "node:assert/strict";
import {ActorRefusal} from "../src/game/actor/actor.js";
import {makeNearTown,runNearDays} from "../src/game/frontier/match/neartown.js";
import {markNearWork, markNearEat} from "../src/game/frontier/match/nearwork.js";

const JOBS = ["miner", "quarrier"], TOWN = Number(process.env.TOWN ?? 4), SEED = Number(process.env.SEED ?? 1);
/** Logs short (what a wooden pickaxe takes: 2 logs make its planks and sticks). */
const LOGS_SHORT = 2;
/** Game days run before the case looks, so the workers have bodies and actors (a fraction of a day). */
const SETUP_DAYS = 0.2, MARK_EVERY_TICKS = 50;
/** The part of the words of a purchase wait (tradeerrands.js buyWait). */
const BUY_WORDS = /he is sent to buy them/;
let seed = SEED; Math.random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

const head = await makeNearTown({townId: TOWN, farming: true, errands: JOBS}), {rt} = head;
let ticks = 0;
await runNearDays(head, SETUP_DAYS, {onTick: async h => { if (ticks++ % MARK_EVERY_TICKS === 0) { await markNearWork(h, JOBS); await markNearEat(h, h.entries.filter(e => e.mob).map(e => e.person.id)); } }});
const pits = rt.actors.pits, trades = rt.actors.trades, shop = rt.shop;
const worker = head.entries.find(e => JOBS.includes(e.person.job) && e.mob && rt.actors.byPerson.get(e.person.id) && pits.states.get(e.person.id));
assert.ok(worker, `town ${TOWN} has a miner or quarrier with a body, an actor and a state`);
const id = worker.person.id, state = pits.states.get(id);
assert.ok(rt.shoppingOn, "the page build has shopping on (this is the page's condition)");

/** Command (asks pits.buyLogs once). @returns {string} "buy" when the call refuses with the purchase wait, "hand" when it is the by-hand rung (steps, or the refusal of that rung). */
const rungOf = () => {
  try { pits.buyLogs(worker, LOGS_SHORT); return "hand"; } catch (error) {
    if (!(error instanceof ActorRefusal)) throw error;
    return BUY_WORDS.test(error.message) ? "buy" : "hand";
  }
};

const sells = trades.buyable(worker, state, "wood", LOGS_SHORT);
console.log(`town ${TOWN}: ${worker.person.job} ${worker.person.name}; the town sells ${LOGS_SHORT} logs of wood: ${sells}`);
if (!sells) {
  assert.equal(rungOf(), "hand", "B1 nobody sells the wood: the first call is the by-hand rung");
  assert.ok(!shop.activeErrand(id), "B1 no shop errand is left");
}

const realBuyable = trades.buyable;
trades.buyable = () => true; // B2: a seller of wood is forced open (the test's own stand-in for a stocked stall)
try {
  if (shop.activeErrand(id)) shop.cancelErrand(id);
  state.buyUntil = null; state.gaveUp = undefined;
  assert.equal(rungOf(), "buy", "B2 a seller lists the wood: he waits for the purchase");
  assert.ok(shop.activeErrand(id), "B2 the shop errand is open while he waits");
  assert.equal(rungOf(), "buy", "B2 still under way later the same day");
  rt.clock += (1 - rt.timeOfDay()) + 0.001; // the end of the sim day
  assert.equal(rungOf(), "hand", "B2 the sim day is over: the by-hand rung");
  assert.ok(!shop.activeErrand(id), "B2 the shop errand is given up");
} finally { trades.buyable = realBuyable; }
console.log("pitbuy ok");
process.exit(0);
