// Frontier v9 round trip at a stall (market5 job 1, theory6 bar MK3). The player is OUTSIDE for goods: what the player buys at a stall leaves the frontier's books to OUTSIDE (sink "outside"), what the player sells to a villager
// enters from OUTSIDE (source "outside"): one name both ways. R1 buy N bread at a stall, sell the same N back: per-good totals of the town and coin end where they started, OUTSIDE nets to zero, audit clean; R2 a refused sale books nothing;
// R3 a sim step between the quote and the sale: the sale is judged again at the sale (the stale quote is refused, nothing booked); R4 the villager's real pack holds the units in the same step.
// Run: node tests/frontier_roundtrip.mjs
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q, FOODS, mealsPerUnit} from "../src/game/frontier/v9/data.js";
import {moneyOf} from "../src/game/frontier/v9/index.js";
import {poolsOf} from "../src/game/frontier/v9/sim.js";
import {foodNeed, holderOf} from "../src/game/frontier/v9/economy.js";
import {startLedger, endOfDay, ledgerOf, goodQty, COIN} from "../src/game/frontier/v9/ledger.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const BREAD = G.bread, MAX_BOUGHT = 3, KEEPER_STOCK_UNITS = 10, VILLAGER_COIN = 5000, PRICE_EACH = 1, SOURCE_HOLDER = "src:outside:", SINK_HOLDER = "snk:outside:";

/** Command. A fresh world: a household holder with empty larders (wants bread), a purse open for them, a keeper with a bread listing, the ledger strict. Returns {sim, w, t, n (the buyer), pool (their household), k (the keeper), units (bought and sold back)}. */
function scene(seed) {
  ID.v9.ledger.on = 0; ID.v9.stallSync = 1; ID.v9.packs = 1; ID.market.on = 1; ID.market.stores = 1;
  const sim = iterations.v9.create(seed), w = sim.world, t = w.towns[0];
  for (const p of w.living) if (p.town === t.id) for (const g of FOODS) { t.stock[g] -= p.hold[g]; p.hold[g] = 0; }
  const pool = poolsOf(w, w.living.filter(p => p.alive && p.town === t.id)).all.find(p => holderOf(p) && foodNeed(p) > 0 && p.adults.length), n = holderOf(pool);
  const k = w.living.find(p => p.town === t.id && p.alive && p.job >= 0 && p.id !== n.id);
  t.claims[BREAD] = t.claims[BREAD].filter(c => c[0] !== k.id); t.claims[BREAD].push([k.id, KEEPER_STOCK_UNITS * Q, PRICE_EACH]); t.stock[BREAD] += KEEPER_STOCK_UNITS * Q;
  n.coin = VILLAGER_COIN;
  startLedger(w, {strict: true, keepEvents: true});
  sim.command({kind: "shop_open", town: t.id, person: n.id});
  return {sim, w, t, n, k, pool};
}
/** Query. Sum of the ledger's custody of one quantity over the holders inside the frontier (not the sources or sinks). */
const inside = (w, qty) => [...(ledgerOf(w).cust.get(qty) ?? [])].filter(([h]) => !h.startsWith("src:") && !h.startsWith("snk:")).reduce((a, [, v]) => a + v, 0);
const outsideNet = (w, qty) => (ledgerOf(w).cust.get(qty)?.get(SOURCE_HOLDER) ?? 0) + (ledgerOf(w).cust.get(qty)?.get(SINK_HOLDER) ?? 0);

/** Command. The player buys `units` bread from keeper k at their stall (the near side's stall_open and stall_close, the player paying PRICE_EACH per unit). */
function playerBuys(s, units) {
  const {sim, t, k} = s, out = sim.command({kind: "stall_open", town: t.id, person: k.id, good: "bread"});
  return sim.command({kind: "stall_close", town: t.id, person: k.id, good: "bread", units: out.units - units, coin: out.coin + units * PRICE_EACH, from: {units: out.units, coin: out.coin}});
}
const sellBack = (s, units, coin) => s.sim.command({kind: "player_sell", town: s.t.id, person: s.n.id, good: "bread", units, coin});

// ---- R1 round trip
{
  const s = scene("m5-r1"), {w, pool} = s, n = s.n;
  const units = Math.min(MAX_BOUGHT, Math.ceil(foodNeed(pool) / mealsPerUnit(G.bread))), bread0 = inside(w, goodQty(BREAD)), coin0 = inside(w, COIN), money0 = moneyOf(w), out0 = w.outside, e0 = ledgerOf(w).count;
  check(units > 0, "before: the household wants bread; buying and selling back " + units + " units");
  const bought = playerBuys(s, units);
  check(bought.sold === units && inside(w, goodQty(BREAD)) === bread0 - units * Q && outsideNet(w, goodQty(BREAD)) === units * Q, "bought " + units + ": town bread fell by " + units + ", the sink 'outside' holds " + units);
  const r = sellBack(s, units, bought.earned);
  check(r.units === units && !r.refused, "sold back: " + JSON.stringify(r));
  check(inside(w, goodQty(BREAD)) === bread0, "R1 town bread total is where it started (" + bread0 / Q + " units)");
  check(inside(w, COIN) + 0 === coin0 && moneyOf(w) === money0 && w.outside === out0, "R1 coin unchanged: money constant, the player's account back at " + out0);
  check(outsideNet(w, goodQty(BREAD)) === 0, "R1 OUTSIDE nets to zero for bread (sink and source of the one name 'outside')");
  check(endOfDay(w).length === 0 && ledgerOf(w).violations.count === 0 && ledgerOf(w).count > e0, "R1 audit clean; events: " + JSON.stringify([...ledgerOf(w).byKind].filter(([k]) => /player|stall/.test(k))));
  check(w.packs[n.id][BREAD] === units * Q, "R4 the villager's real pack holds the " + units + " units in the same step");
  check(![...ledgerOf(w).sources].some(x => x.startsWith("src:player")) && ![...ledgerOf(w).sinks].some(x => x.startsWith("snk:traveller")), "the player has one name: no source 'player', no sink 'traveller'");
}

// ---- R2 a refused sale books nothing
{
  const s = scene("m5-r2"), {w} = s, e0 = ledgerOf(w).count, out0 = w.outside, bread0 = inside(w, goodQty(BREAD));
  const r = sellBack(s, 1, 100000);
  check(typeof r.refused === "string" && ledgerOf(w).count === e0 && w.outside === out0 && inside(w, goodQty(BREAD)) === bread0 && !w.packs?.[s.n.id], "R2 a refusal (\"" + r.refused + "\") books nothing and moves nothing");
}

// ---- R3 a sim step between the quote and the sale: the sale is judged at the sale
{
  const s = scene("m5-r3"), {w, n} = s;
  for (const g of FOODS) n.hold[g] = 1e6; // the household is full: the quote from before is stale
  const e0 = ledgerOf(w).count, r = sellBack(s, 1, 1);
  check(typeof r.refused === "string" && ledgerOf(w).count === e0 && !w.packs?.[n.id], "R3 stale quote refused at the sale (\"" + r.refused + "\"), no booking");
}

console.log(failed ? failed + " FAILED" : "all ok");
process.exit(failed ? 1 : 0);
