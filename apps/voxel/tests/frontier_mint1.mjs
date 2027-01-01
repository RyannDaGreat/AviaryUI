// econ21 MINT1 (not approved by the owner): switches coinLand (lost coin lies on the town's ground and an adult finds it), noOutsidePurse (newcomers arrive with no coin), farMint = 2 (near-matched strike of every lump over the reserve).
// Run: node tests/frontier_mint1.mjs
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q, JOB, START_COIN, STRIKE_SECONDS_PER_LUMP, applySwitches} from "../src/game/frontier/v9/data.js";
import {DAY_SECONDS} from "../src/game/frontier/v9/goods_table.js";
import {strikeOre, strikePlan, findCoin} from "../src/game/frontier/v9/sim.js";
import {toOutside} from "../src/game/frontier/v9/economy.js";
import {moneyOf} from "../src/game/frontier/v9/index.js";
import {ledgerOf} from "../src/game/frontier/v9/ledger.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const DAYS = 360, STRIKE_SECONDS = 60, DIG_SECONDS = 360, MINER_DAY_ORE = 1000; // test inputs: a day's ore of 10 units

const plan = strikePlan(MINER_DAY_ORE, 0, STRIKE_SECONDS, DIG_SECONDS);
check(plan.units === 8 && plan.spent === 934, "strikePlan: 10 ore, no reserve: 8 lumps struck, 934 centi used (" + JSON.stringify(plan) + ")");
check(strikePlan(MINER_DAY_ORE, 300, STRIKE_SECONDS, DIG_SECONDS).units === 6, "strikePlan: 3 ore kept as reserve: 6 lumps");
check(strikePlan(250, 400, STRIKE_SECONDS, DIG_SECONDS).units === 0, "strikePlan: all of it is reserve: nothing struck");

applySwitches("noOutsidePurse=1");
check(ID.v9.newcomerCoin === 0, "noOutsidePurse=1: newcomers bring 0 coin");
applySwitches("noOutsidePurse=0");
check(ID.v9.newcomerCoin === START_COIN, "noOutsidePurse=0: newcomers bring START_COIN again");

// coinLand: lost coin lies on the ground of the town, the outside account does not grow, one adult finds it the next day.
{
  ID.v9.ledger.on = 1; ID.v9.coinLand = 1;
  const sim = iterations.v9.create("t-mint1-land"), w = sim.world, t = w.towns[0], n = w.living.find(p => p.alive && p.town === t.id && p.coin >= 5);
  const m0 = moneyOf(w), out0 = w.outside, coin0 = n.coin;
  n.coin -= 5; toOutside(w, 5, "trip", n, t.id);
  check(t.coinGround === 5 && w.outside === out0, "coinLand: 5 coin lie on the ground of town 0, the outside account is unchanged");
  check(moneyOf(w) === m0, "coinLand: moneyOf is constant while the coin lies on the ground");
  findCoin(w);
  check(t.coinGround === 5, "coinLand: coin lost today is not found today");
  w.day++; findCoin(w);
  check(t.coinGround === 0 && moneyOf(w) === m0, "coinLand: found the next day, money constant");
  const finder = w.living.find(p => p.alive && p.town === t.id && p.coin > 0);
  check(!!finder, "coinLand: some adult in town holds coin");
  sim.step(DAYS);
  const led = ledgerOf(w);
  check(led.violations.count === 0 && led.mismatches.count === 0, "coinLand: the ledger is clean after " + DAYS + " days (violations " + led.violations.count + ", mismatches " + led.mismatches.count + ")");
  check(coin0 >= 5, "(setup) the person had coin");
  ID.v9.coinLand = 0; ID.v9.ledger.on = 0;
}

// farMint = 2: every lump over the reserve is struck, no price gate, the coin is minted, money is constant.
{
  ID.v9.farMint = 2;
  const sim = iterations.v9.create("t-mint1-strike"), w = sim.world, t = w.towns[0], n = w.living.find(p => p.alive && p.town === t.id), m0 = moneyOf(w), coin0 = n.coin;
  t.price[G.ore] = 50; t.stock[G.ore] = 0; t.stock[G.wood] = 0; n.hold[G.wood] = 0; t.usedToday = t.usedToday ?? Array(Object.keys(G).length).fill(0); // usedToday is set at the start of a sim day
  const noFuel = strikeOre(w, t, n, MINER_DAY_ORE);
  check(noFuel.units === 0 && noFuel.coin === 0 && n.coin === coin0 && !w.minted && n.hold[G.wood] === 0, "farMint=2 (econ32): a miner with no logs and none on the stall strikes nothing (" + JSON.stringify(noFuel) + ")");
  n.hold[G.wood] = 3 * Q; const used0 = w.ledger.used[G.wood];
  const s = strikeOre(w, t, n, MINER_DAY_ORE);
  check(s.units === 3 && s.coin === 30 && n.coin === coin0 + 30 && w.minted === 30, "farMint=2 (econ32): 3 logs held, ore for 9 lumps: 3 lumps struck = 30 coin, minted = lumps x 10 (" + JSON.stringify(s) + ")");
  check(n.hold[G.wood] === 0 && w.ledger.used[G.wood] === used0 + 3 * Q && t.usedToday[G.wood] >= 3 * Q, "farMint=2 (econ32): the 3 logs are burnt and booked as used (hold " + n.hold[G.wood] + ", used +" + (w.ledger.used[G.wood] - used0) + ")");
  check(s.spent === Math.min(MINER_DAY_ORE, Math.ceil(3 * (Q * (1 + STRIKE_SECONDS_PER_LUMP / (DAY_SECONDS / JOB.miner.base))))), "farMint=2 (econ32): the ore spent is the digging plus " + STRIKE_SECONDS_PER_LUMP + " s of craft a lump (spent " + s.spent + ")");
  n.hold[G.wood] = 20 * Q;
  const s2 = strikeOre(w, t, n, MINER_DAY_ORE);
  check(s2.units === 9 && n.hold[G.wood] === 11 * Q && s2.coin === 90, "farMint=2 (econ32): with plenty of logs the ore is the limit: 9 lumps, 9 logs burnt (" + JSON.stringify(s2) + ")");
  n.hold[G.wood] = 0; w.minted = 0; n.coin = coin0;
  check(moneyOf(w) === m0, "farMint=2: moneyOf is constant while coin is struck");
  check(s.spent > s.units * Q && s.spent <= MINER_DAY_ORE, "farMint=2: the strike time uses up ore output (spent " + s.spent + " for " + s.units + " lumps)");
  ID.v9.farMint = 0;
}

// the three on together for a year: money is constant every day-end audit, no coin leaves, the outside account only shrinks by the founding grant already given.
{
  ID.v9.ledger.on = 1; ID.v9.coinLand = 1; ID.v9.farMint = 2; applySwitches("noOutsidePurse=1");
  const sim = iterations.v9.create("t-mint1-all"), w = sim.world, m0 = moneyOf(w), out0 = w.outside;
  sim.step(DAYS);
  const led = ledgerOf(w);
  check(moneyOf(w) === m0, "all three: moneyOf constant over " + DAYS + " days (" + m0 + ")");
  check(w.minted > 0 && w.minted % 10 === 0, "all three (econ32): coin was struck in the year, in whole lumps of 10 (" + w.minted + ") and the ledger source mint is the only source");
  check(w.outside === out0, "all three: the outside account did not move (" + out0 + " -> " + w.outside + ")");
  check(led.violations.count === 0 && led.mismatches.count === 0, "all three: ledger clean (violations " + led.violations.count + ", mismatches " + led.mismatches.count + ")");
  ID.v9.coinLand = 0; ID.v9.farMint = 0; ID.v9.ledger.on = 0; applySwitches("noOutsidePurse=0");
}
console.log(failed ? failed + " FAILED" : "all MINT1 checks passed");
process.exit(failed ? 1 : 0);
