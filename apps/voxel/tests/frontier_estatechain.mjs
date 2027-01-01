// econ9: the estate chain (estatechain.js, switch estateChain; not approved by the owner). Pure shares; then a person with grain and no heir dies in town 0: with the switch off the grain falls on the stall stock with no owner, with it on
// a named chain event hands it to a living person's store (nothing unowned appears) and the ledger stays clean; then a far world of WORLD_YEARS years where the chain moves the unowned units on the stalls down. Run: node tests/frontier_estatechain.mjs
import {iterations} from "../src/game/frontier/index.js";
import {ID, GOODS, G, Q, DAYS_PER_YEAR, ADULT_AGE} from "../src/game/frontier/v9/data.js";
import {claimedOf} from "../src/game/frontier/v9/market.js";
import {kill} from "../src/game/frontier/v9/sim.js";
import {ageOf} from "../src/game/frontier/v9/world.js";
import {startLedger, ledgerOf, endOfDay} from "../src/game/frontier/v9/ledger.js";
import {splitBy, chainShares, coinShares} from "../src/game/frontier/v9/estatechain.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const WORLD_YEARS = 20, GRAIN_UNITS = 40, PURSE = 100, UNOWNED_FRACTION_LEFT = 0.25;
check(same(splitBy(10, [3, 1]), [8, 2]) && same(splitBy(9, [1, 1, 1]), [3, 3, 3]), "splitBy: whole parts in proportion, the remainder to the first");
check(same(chainShares([0, 300], [[4, 3]], [8], [], [1, 2]), [{g: 1, id: 4, q: 150, step: "creditor"}, {g: 1, id: 8, q: 150, step: "kin"}]), "chainShares: the creditor takes what he is owed in goods, kin the rest");
check(same(chainShares([100], [], [], [[5, 0.6], [6, 0.4]], [1]), [{g: 0, id: 5, q: 60, step: "friend"}, {g: 0, id: 6, q: 40, step: "friend"}]), "chainShares: friends share in proportion to the tie");
check(same(chainShares([100], [], [], [], [1]), [{g: 0, id: null, q: 100, step: "found"}]), "chainShares: with nobody else the rest is for the finder");
check(same(coinShares(100, [[4, 30]], [8, 9], []), [{id: 4, coin: 30, step: "creditor"}, {id: 8, coin: 35, step: "kin"}, {id: 9, coin: 35, step: "kin"}]) && same(coinShares(10, [], [], [[5, 3], [6, 1]]), [{id: 5, coin: 8, step: "friend"}, {id: 6, coin: 2, step: "friend"}]) && same(coinShares(7, [], [], []), [{id: null, coin: 7, step: "found"}]), "coinShares: creditors, then kin, then friends by tie, then the finder");

/** Command. A fresh world with a grown person of town 0 who holds GRAIN_UNITS grain and has no kin, no friends and no debts, then kills them; returns {w, n, stockGain, othersGain, mine0}: the stall stock's rise in grain, the grain the other adults of town 0 hold afterwards minus before, the dead person's grain. */
function heirlessDeath(on, alone = false) { // alone: every other adult of the town becomes a newborn (nobody adult lives there to find the goods)
  ID.v9.ledger.on = 0; ID.v9.estateChain = on;
  const sim = iterations.v9.create("t-chain-death"), w = sim.world, t = w.towns[0];
  const adults = w.living.filter(p => p.town === t.id && p.alive && ageOf(w, p) >= ADULT_AGE), n = adults[0];
  n.spouse = -1; n.kids = []; n.mother = n.father = -1; n.iou = [];
  for (const p of adults) { p.ties = {}; if (p.spouse === n.id) p.spouse = -1; }
  n.hold[G.grain] += GRAIN_UNITS * Q; n.coin = PURSE;
  if (alone) for (const p of adults) if (p !== n) p.born = w.day;
  startLedger(w, {strict: true, keepEvents: true});
  const spoiled0 = w.ledger.spoiled[G.grain];
  const outside0 = w.outside, coin0 = adults.filter(p => p !== n).reduce((s, p) => s + p.coin, 0), stock0 = t.stock[G.grain], others0 = adults.filter(p => p !== n).reduce((s, p) => s + p.hold[G.grain], 0), mine0 = n.hold[G.grain];
  kill(w, n, "old age", -1);
  const others1 = adults.filter(p => p !== n).reduce((s, p) => s + p.hold[G.grain], 0);
  const coin1 = adults.filter(p => p !== n).reduce((s, p) => s + p.coin, 0);
  return {w, n, spoiledGain: w.ledger.spoiled[G.grain] - spoiled0, stockGain: t.stock[G.grain] - stock0, othersGain: others1 - others0, mine0, outsideGain: w.outside - outside0, coinGain: coin1 - coin0};
}
const offDeath = heirlessDeath(0), onDeath = heirlessDeath(1);
check(offDeath.stockGain >= offDeath.mine0, "off: the heirless store falls on the stall stock with no owner (+" + offDeath.stockGain / Q + " grain)");
check(onDeath.stockGain === 0 && onDeath.othersGain >= onDeath.mine0, "on: the stall stock gains nothing; a neighbour's store gains " + onDeath.othersGain / Q + " grain");
check(ledgerOf(onDeath.w).events.some(e => e.kind === "estate_found") && ledgerOf(onDeath.w).mismatches.count === 0 && ledgerOf(onDeath.w).violations.count === 0 && endOfDay(onDeath.w).length === 0, "on: the move is a booked estate_found event and the ledger is clean");
check(offDeath.outsideGain === PURSE && onDeath.outsideGain === 0 && onDeath.coinGain === PURSE, "coin: off, the " + PURSE + " coin of the heirless dead go to the outside account; on, they go to a neighbour (found) and nothing leaves");
const aloneOff = heirlessDeath(0, true), aloneOn = heirlessDeath(1, true);
check(aloneOff.stockGain >= aloneOff.mine0, "no adult in town, off: the store falls on the stall stock with no owner (+" + aloneOff.stockGain / Q + " grain)");
check(aloneOn.stockGain === 0 && aloneOn.othersGain === 0 && aloneOn.spoiledGain === aloneOn.mine0 && aloneOn.n.hold[G.grain] === 0, "no adult in town, on: nothing lands on the ground, nobody gains, the " + aloneOn.mine0 / Q + " grain are booked lost (w.ledger.spoiled)");
check(aloneOn.w.events.some(e => e.kind === "estate_lost" && e.data.goods.grain === aloneOn.mine0 / Q) && ledgerOf(aloneOn.w).events.some(e => e.kind === "lost") && ledgerOf(aloneOn.w).mismatches.count === 0 && ledgerOf(aloneOn.w).violations.count === 0 && endOfDay(aloneOn.w).length === 0, "no adult in town, on: a named estate_lost event, a booked lost sink move and a clean ledger");
check(aloneOff.w.events.every(e => e.kind !== "estate_lost"), "no adult in town, off: no estate_lost event (the switch off is the old rule)");
ID.v9.estateChain = 0;

/** Command. Runs a far world WORLD_YEARS years; returns the most unowned units (stock minus claimed) of any good except tools in one town-day. */
function run(on) {
  ID.v9.estateChain = on;
  const sim = iterations.v9.create("t-chain"), w = sim.world;
  let worst = 0;
  for (let d = 0; d < WORLD_YEARS * DAYS_PER_YEAR; d++) {
    sim.step(1);
    for (const t of w.towns) if (t.alive) for (let g = 0; g < GOODS.length; g++) if (g !== G.tools) worst = Math.max(worst, (t.stock[g] - claimedOf(t, g)) / Q);
  }
  ID.v9.estateChain = 0;
  return worst;
}
const worstOn = run(1), worstOff = run(0);
check(worstOn <= UNOWNED_FRACTION_LEFT * worstOff, "world: the most unowned units on one stall in " + WORLD_YEARS + " years fall from " + worstOff.toFixed(1) + " (off) to " + worstOn.toFixed(1) + " (on; a few units are rounding of stall rot)");
console.log(failed ? failed + " FAILED" : "all estate chain checks passed");
process.exit(failed ? 1 : 0);
