// Frontier v9 double buying (market4, job 1). Goods a shopper bought ride in w.packs until the house crate (pack_down). The household's held meals must count them
// (goods.js heldOf/heldMeals with pool.packs), so a sim step between the purchase and the put-down buys nothing more, nobody goes hungry beside the pack, and the ledger stays clean.
// P1 gap before the purchase, none after; P2 a step between buys no more food for that household, ledger clean; P3 pack_down moves the same meals pack -> crate;
// P4 the sim does not touch a near body's pack (the body is the authority: packdesk.js; it eats by itself, place "used"); the hunger in the window is reported; P5 buyer dies with goods in the pack: sale booked once, goods in the estate, ledger clean.
// Run: node tests/frontier_packhold.mjs
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q, FOODS, mealsPerUnit} from "../src/game/frontier/v9/data.js";
import {kill, poolsOf} from "../src/game/frontier/v9/sim.js";
import {foodNeed, holderOf} from "../src/game/frontier/v9/economy.js";
import {heldMeals} from "../src/game/frontier/v9/goods.js";
import {startLedger, endOfDay, ledgerOf, P} from "../src/game/frontier/v9/ledger.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const v9 = iterations.v9, FOOD = "bread", STALL_UNITS = 500, KEEPER_COIN = 7, BUYER_COIN = 5000, PRICE_PER_UNIT = 1;

/** Command. A fresh world: a household holder with a food gap, a keeper (other household) with a bread stall; the ledger is strict. Returns {sim, w, t, keeper, buyer, pool, units}. */
function scene(seed) {
  ID.v9.ledger.on = 0; ID.v9.stallSync = 1; ID.v9.packs = 1; ID.market.on = 1; ID.market.stores = 1; // stores: pool.cover is set (without it foodNeed is NaN and no household bids for food)
  const sim = v9.create(seed), w = sim.world, t = w.towns[0];
  for (const n of w.living) if (n.town === t.id) for (const g of FOODS) n.hold[g] = 0; // an empty larder: every household wants food
  const pools = poolsOf(w, w.living.filter(n => n.alive && n.town === t.id));
  const pool = pools.all.find(p => holderOf(p) && foodNeed(p) > 0 && p.adults.length);
  const buyer = holderOf(pool), keeper = w.living.find(n => n.alive && n.town === t.id && n.job >= 0 && !pool.members.includes(n));
  const seller = w.living.find(n => n.alive && n.town === t.id && n.job >= 0 && n !== keeper && !pool.members.includes(n)); // a second bread seller whose goods stay in the town market (the keeper's are on the stall)
  t.claims[G[FOOD]] = t.claims[G[FOOD]].filter(c => c[0] !== keeper.id && c[0] !== seller.id); t.claims[G[FOOD]].push([seller.id, STALL_UNITS * Q, 1]); t.stock[G[FOOD]] += STALL_UNITS * Q;
  t.claims[G[FOOD]].push([keeper.id, STALL_UNITS * Q, 1]); t.stock[G[FOOD]] += STALL_UNITS * Q; keeper.coin = KEEPER_COIN; buyer.coin = BUYER_COIN;
  startLedger(w, {strict: true, keepEvents: true});
  const units = Math.ceil(foodNeed(pool) / mealsPerUnit(G[FOOD]));
  return {sim, w, t, keeper, buyer, pool, units};
}
const cmd = (sim, c) => sim.command(c);
const buy = ({sim, t, keeper, buyer, units}) => {
  cmd(sim, {kind: "stall_open", town: t.id, person: keeper.id, good: FOOD});
  cmd(sim, {kind: "shop_open", town: t.id, person: buyer.id});
  cmd(sim, {kind: "stall_deal", town: t.id, keeper: keeper.id, buyer: buyer.id, good: FOOD, units, coin: units * PRICE_PER_UNIT});
};
const poolOf = (w, t, buyer) => poolsOf(w, w.living.filter(n => n.alive && n.town === t.id)).of.get(buyer.id);
const dealsOf = (w, pool) => ledgerOf(w).events.filter(e => e.kind === "sale" && pool.members.some(m => e.to === P(m).c + "/" + P(m).o)).length; // sim market sales delivered into the household stores

// ---- P0 control: with no purchase the same household does buy in a step (so "buys nothing more" below can fail)
{
  const s = scene("t-hold1"), before = dealsOf(s.w, s.pool);
  s.sim.step(1);
  check(dealsOf(s.w, s.pool) > before, "P0 control: a household with an empty larder and no purchase buys in a sim step (" + (dealsOf(s.w, s.pool) - before) + " sales)");
}

// ---- P1, P2, P3
{
  const s = scene("t-hold1"), {sim, w, t, buyer, units} = s, gap0 = foodNeed(s.pool);
  check(gap0 > 0 && units > 0, "before: the household wants " + gap0.toFixed(2) + " meals; it will buy " + units + " " + FOOD);
  buy(s);
  const pool = poolOf(w, t, buyer), held = heldMeals(pool.members, pool.packs);
  check(foodNeed(pool) === 0 && heldMeals(pool.members) < held, "P1 after the purchase the gap is 0 (pack counted), the crates alone hold " + heldMeals(pool.members).toFixed(2) + " of " + held.toFixed(2) + " meals");
  cmd(sim, {kind: "shop_close", town: t.id, person: buyer.id, coin: w.pools.find(p => p.claims[buyer.id] !== undefined).claims[buyer.id]});
  const dealsBefore = dealsOf(w, pool), packBefore = w.packs[buyer.id][G[FOOD]], hungerBefore = Math.max(...pool.members.map(m => m.hunger));
  sim.step(1);
  const after = poolOf(w, t, buyer), packAfter = w.packs?.[buyer.id]?.[G[FOOD]] ?? 0;
  console.log("     pack " + packBefore / Q + " -> " + packAfter / Q + " units; hunger " + hungerBefore.toFixed(2) + " -> " + Math.max(...after.members.map(m => m.hunger)).toFixed(2) + "; deals of the buyer in the step: " + (dealsOf(w, pool) - dealsBefore));
  check(dealsOf(w, pool) === dealsBefore, "P2 a sim step between purchase and put-down: the household buys nothing more");
  check(endOfDay(w).length === 0 && ledgerOf(w).violations.count === 0, "P2 ledger audit clean after the step (violations " + ledgerOf(w).violations.count + ")");
  check(packAfter === packBefore, "P4 the sim leaves the pack alone (" + packBefore / Q + " units before and after); hunger of the household in the step: " + hungerBefore.toFixed(2) + " -> " + Math.max(...after.members.map(m => m.hunger)).toFixed(2) + " (the body eats from its pack by itself: not built)");
  const left = w.packs?.[buyer.id]?.[G[FOOD]] ?? 0;
  if (left > 0) {
    const mealsBefore = heldMeals(after.members, after.packs);
    cmd(sim, {kind: "pack_down", person: buyer.id, good: FOOD, qty: left / Q, to: "store"});
    check(Math.abs(heldMeals(after.members, after.packs) - mealsBefore) < 1e-9 && endOfDay(w).length === 0, "P3 pack_down moves the same meals from the pack to the crate");
  } else console.log("     (the step ate the whole pack: P3 not exercised)");
}

// ---- P5: the buyer dies with goods in the pack
{
  const s = scene("t-hold5"), {sim, w, t, buyer} = s;
  buy(s);
  const deals = w.events.filter(e => e.kind === "stall_deal").length;
  kill(w, buyer, "test");
  check(deals === 1 && !w.packs?.[buyer.id] && endOfDay(w).length === 0 && ledgerOf(w).violations.count === 0, "P5 buyer died with goods in the pack: sale booked " + deals + " time, pack empty (estate), ledger clean");
}

console.log(failed ? failed + " FAILED" : "all ok");
process.exit(failed ? 1 : 0);
