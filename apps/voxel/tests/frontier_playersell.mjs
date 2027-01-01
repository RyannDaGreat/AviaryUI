// Frontier v9 player sells to a villager (shopsync.js player_sell, market4 job 2). The villager has a purse open (shop_open); the player's goods enter their pack from the world beyond the frontier
// (ledger source "player"), their coin leaves the purse for the player's account. S1 accepted sale: ledger clean, goods once, coin once (money constant); S2 refusals in words move NOTHING (no event, no coin, no goods);
// S3 bad calls throw; S4 the villager dies after the deal: pack goods to the estate, ledger clean; S5 a sim step after the sale does not buy the food again (the pack counts).
// Run: node tests/frontier_playersell.mjs
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q, FOODS, mealsPerUnit} from "../src/game/frontier/v9/data.js";
import {kill, poolsOf} from "../src/game/frontier/v9/sim.js";
import {foodNeed, holderOf, believed} from "../src/game/frontier/v9/economy.js";
import {moneyOf} from "../src/game/frontier/v9/index.js";
import {startLedger, endOfDay, ledgerOf} from "../src/game/frontier/v9/ledger.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const throws = f => { try { f(); } catch (e) { return e.message; } return null; };
const v9 = iterations.v9, FOOD = "bread", VILLAGER_COIN = 5000;

/** Command. A fresh world: a household holder with an empty larder (wants food), a purse open with VILLAGER_COIN; the ledger is strict. Returns {sim, w, t, n, units (what the household needs), price (their whole-coin price for those units)}. */
function scene(seed) {
  ID.v9.ledger.on = 0; ID.v9.stallSync = 1; ID.v9.packs = 1; ID.market.on = 1; ID.market.stores = 1; // stores: pool.cover is set, so foodNeed is a number
  const sim = v9.create(seed), w = sim.world, t = w.towns[0];
  for (const p of w.living) if (p.town === t.id) for (const g of FOODS) p.hold[g] = 0;
  const pool = poolsOf(w, w.living.filter(p => p.alive && p.town === t.id)).all.find(p => holderOf(p) && foodNeed(p) > 0 && p.adults.length), n = holderOf(pool);
  n.coin = VILLAGER_COIN;
  startLedger(w, {strict: true, keepEvents: true});
  sim.command({kind: "shop_open", town: t.id, person: n.id});
  const units = Math.ceil(foodNeed(pool) / mealsPerUnit(G[FOOD]));
  return {sim, w, t, n, units, price: Math.floor(believed(n, G[FOOD]) * units)};
}
const sell = (s, o = {}) => s.sim.command({kind: "player_sell", town: s.t.id, person: s.n.id, good: FOOD, units: s.units, coin: s.price, ...o});
const events = w => ledgerOf(w).count;
const purseCoin = w => (w.pools ?? []).reduce((a, p) => a + p.coin, 0);

// ---- S1
{
  const s = scene("t-psell1"), {w, n, units, price} = s, money0 = moneyOf(w), sum0 = purseCoin(w) + w.outside;
  check(units > 0 && price > 0, "before: the villager needs " + units + " " + FOOD + " and would pay " + price + " coin");
  const r = sell(s);
  check(r.units === units && r.coin === price && w.packs[n.id][G[FOOD]] === units * Q, "S1 accepted: " + units + " " + FOOD + " in the villager's pack for " + price + " coin");
  check(purseCoin(w) + w.outside === sum0 && moneyOf(w) === money0 && w.outside === price && w.ext.player === price, "S1 coin once: purses + outside unchanged (" + sum0 + "), the player's account holds " + w.outside + ", money constant");
  check(endOfDay(w).length === 0 && ledgerOf(w).violations.count === 0 && ledgerOf(w).byKind.get("player_sells").n === 2, "S1 ledger audit clean; event player_sells booked twice (goods and coin)");
  s.sim.step(1);
  check((w.packs?.[n.id]?.[G[FOOD]] ?? 0) === units * Q && endOfDay(w).length === 0, "S5 a sim step after the sale: the household has no gap left, the pack is as it was, the ledger clean");
}

// ---- S2 refusals in words move nothing
{
  const s = scene("t-psell2"), {w, units, price} = s, e0 = events(w), out0 = w.outside, purse0 = purseCoin(w);
  const refusals = [["too many", {units: units + 5}, /only need/], ["too dear", {coin: price + 50}, /too dear/], ["no use", {good: "ore"}, /no use/]];
  for (const [label, more, words] of refusals) {
    const r = sell(s, more);
    check(typeof r.refused === "string" && words.test(r.refused) && events(w) === e0 && w.outside === out0 && purseCoin(w) === purse0 && !w.packs?.[s.n.id], "S2 " + label + ": \"" + r.refused + "\" and nothing moved");
  }
  s.n.hold.forEach((_, g) => { s.n.hold[g] = 0; });
  const poor = scene("t-psell2b");
  const pool = (poor.w.pools ?? [])[0];
  pool.claims[poor.n.id] = 1; pool.coin = 1; // a nearly empty purse (test setup: the ledger is not asked about this world)
  const r = sell(poor, {coin: Math.min(poor.price, 2)});
  check(/only have 1 coin|too dear/.test(r.refused ?? ""), "S2 purse too small: \"" + r.refused + "\"");
}

// ---- S3 bad calls throw
{
  const s = scene("t-psell3"), call = more => throws(() => sell(s, more));
  check(/units are whole/.test(call({units: 0}) ?? ""), "S3 zero units throws");
  check(/units are whole/.test(call({coin: -1}) ?? ""), "S3 negative coin throws");
  check(/unknown good/.test(call({good: "cheese"}) ?? ""), "S3 unknown good throws");
  s.sim.command({kind: "shop_close", town: s.t.id, person: s.n.id, coin: VILLAGER_COIN});
  check(/no purse/.test(call() ?? ""), "S3 a villager with no purse open throws");
  ID.v9.packs = 0;
  check(/packs is off/.test(call() ?? ""), "S3 the packs switch off throws");
  ID.v9.packs = 1;
}

// ---- S4 the villager dies after the deal
{
  const s = scene("t-psell4"), {w, n} = s, money0 = moneyOf(w);
  sell(s);
  kill(w, n, "test");
  check(!w.packs?.[n.id] && !w.purses.length && endOfDay(w).length === 0 && ledgerOf(w).violations.count === 0 && moneyOf(w) === money0, "S4 villager died after the deal: pack goods to the estate, purse closed, ledger clean, money constant");
}

console.log(failed ? failed + " FAILED" : "all ok");
process.exit(failed ? 1 : 0);
