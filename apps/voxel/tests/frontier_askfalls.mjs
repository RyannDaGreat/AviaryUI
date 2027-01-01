// econ28C switch askFalls (theory34 T34-11; not approved by the owner): a seller's ask falls while his listed stock goes unsold, toward what the good trades for, and rises when he sells out. Run: node apps/voxel/tests/frontier_askfalls.mjs
// Fails on the code before the switch (no askfalls.js): the behaviour checks run runMarket days with 2,900 unsold units and need the ask to fall.
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q, applySwitches} from "../src/game/frontier/v9/data.js";
import {runMarket, sellersOf} from "../src/game/frontier/v9/economy.js";
import {listFor} from "../src/game/frontier/v9/market.js";
import {poolsOf} from "../src/game/frontier/v9/sim.js";
import {evidencePrice, fallenAsk, ownUseFloor, soldOutAsk, askFallsDay} from "../src/game/frontier/v9/askfalls.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const HEAP = 2900, REALIZED_BREAD = 6.4, REALIZED_PLANK = 0.78, LISTED_FLOOR = 12, DAYS = 12;

// pure helpers (their doc examples)
check(ID.v9.askFalls === 0, "askFalls is off by default");
check(evidencePrice([5, 3.2], 9.2, 6.4) === 6.4 && evidencePrice([7.5, 3.2], 9.2, null) === 7.5 && evidencePrice([], 9.2, 9.2) === null, "evidencePrice: best price under the ask, null when none");
check(fallenAsk(9.2, 6.4, 0, 2900, 20) === 6.42 && fallenAsk(9.2, 6.4, 0, 30, 20) === 8.27 && fallenAsk(9.2, 6.4, 7, 2900, 20) === 7.02 && fallenAsk(9.2, 6.4, 0, 20, 20) === 9.2, "fallenAsk: closes the surplus share of the gap, stops at the floor, no surplus no fall");
check(ownUseFloor(false, 4, 3) === 0 && ownUseFloor(true, 9, 5) === 5 && ownUseFloor(true, 2, 5) === 2 && soldOutAsk(6.4, 0.15) === 7.36, "ownUseFloor and soldOutAsk");

/** Command. A fresh world whose seller holds HEAP units of g on the stall, a keep-value floor LISTED_FLOOR above the realized price, and the town's last deal at `price`. Returns {w, t, n, pools}. */
function heapWorld(seed, g, price, cost) {
  const sim = iterations.v9.create(seed), w = sim.world, t = w.towns[0], n = w.living.find(p => p.alive && p.town === t.id);
  n.hold[g] = 0; n.lr[g] = LISTED_FLOOR; n.pb[g] = price; n.cost[g] = cost;
  t.stock[g] += HEAP * Q; listFor(t, n, g, HEAP * Q);
  t.trade[g] = {price, day: w.day - 1};
  return {w, t, n, pools: poolsOf(w, [])};
}
const askOf = (w, t, n, g) => sellersOf(w, t, g).find(s => s.who === n).ask;
/** Command. Runs DAYS market days with nobody buying; returns the seller's ask before day 1 and after each day. */
function asksOver(world, g) {
  const {w, t, n, pools} = world, asks = [askOf(w, t, n, g)];
  for (let d = 0; d < DAYS; d++) { runMarket(w, t, [], pools, null); w.day++; asks.push(askOf(w, t, n, g)); }
  return asks;
}
const falls = asks => asks.slice(1).every((a, i) => a < asks[i] || a <= asks[asks.length - 1]);

const SWITCH_ON = process.argv.includes("--off") ? 0 : 1; // --off runs the "on" arm with the switch off: the behaviour checks must then FAIL (a test of the test)
for (const on of [0, 1]) {
  ID.v9.keepValue = 1; ID.v9.floorSeen = 0; ID.v9.salvage = 0; ID.v9.askFalls = on && SWITCH_ON;
  const tag = "askFalls " + on + ": ";
  // a good he cannot eat (plank): his keep-value floor (12) is above the realized price (.78) and does not bind
  const planks = asksOver(heapWorld("t-askfalls-plank", G.plank, REALIZED_PLANK, 1), G.plank);
  check(on ? planks[planks.length - 1] <= REALIZED_PLANK && falls(planks) : planks[planks.length - 1] > LISTED_FLOOR / 2, tag + "2,900 unsold planks, floor above the realized price: ask " + planks[0] + " -> " + planks[planks.length - 1] + (on ? " (meets .78)" : " (stays up)"));
  // a good he eats (bread): the fall stops at his input cost, which is under the realized price here
  const loaves = asksOver(heapWorld("t-askfalls-bread", G.bread, REALIZED_BREAD, 5), G.bread);
  check(on ? loaves[loaves.length - 1] <= REALIZED_BREAD && falls(loaves) : loaves[loaves.length - 1] > REALIZED_BREAD, tag + "2,900 unsold loaves: ask " + loaves[0] + " -> " + loaves[loaves.length - 1]);
  if (on) {
    const hi = asksOver(heapWorld("t-askfalls-floor", G.bread, REALIZED_BREAD, 8), G.bread), last = hi[hi.length - 1], asksOver0 = hi[0];
    check(last > REALIZED_BREAD && last < asksOver0, tag + "bread with input cost 8 above the realized price: the fall stops above it, at his floor (" + last + ")");
    // sells out: the remembered ask rises by askRise
    const {w, t, n} = heapWorld("t-askfalls-rise", G.plank, REALIZED_PLANK, 1); asksOver({w, t, n, pools: poolsOf(w, [])}, G.plank);
    const s = sellersOf(w, t, G.plank).find(x => x.who === n), was = (n.fallAsk || {})[G.plank];
    askFallsDay(w, t, G.plank, {...s, c: [n.id, 0, 1]}, s.c[1], []);
    check(n.fallAsk[G.plank] === soldOutAsk(s.ask, ID.v9.askRise) && n.fallAsk[G.plank] > was, tag + "he sells out: his ask rises by askRise (" + was + " -> " + n.fallAsk[G.plank] + ")");
  }
}
ID.v9.askFalls = 0; ID.v9.keepValue = 0;

// askFalls needs makeToDemand: without its target stock every listed unit would count as surplus (the ask would fall to the evidence price on every unsold day), so applySwitches must refuse the pair
/** Command. Runs applySwitches(spec) and returns the thrown message (null when it did not throw). Mutates ID.v9 (the caller resets it). */
const switchError = spec => { try { applySwitches(spec); } catch (e) { return e.message; } return null; };
const alone = switchError("askFalls=1");
check(alone !== null && alone.includes("askFalls") && alone.includes("makeToDemand"), "askFalls=1 with makeToDemand off throws and names both switches: " + alone);
const together = switchError("askFalls=1,makeToDemand=1");
check(together === null, "askFalls=1 with makeToDemand=1 does not throw");
applySwitches("askFalls=0,makeToDemand=0");
check(ID.v9.askFalls === 0 && ID.v9.makeToDemand === 0, "both switches reset");
if (failed) { console.log(failed, "FAILED"); process.exit(1); }
console.log("all ok");
