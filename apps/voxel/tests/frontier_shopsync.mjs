// Frontier v9 shop sync (shopsync.js, market3). H1 a villager's purse and a sale at an open stall: goods keeper crate -> buyer pack, coin buyer purse -> keeper pack, money constant, the ledger audit clean, the stall closes with NO sale to the player,
// the purse closes, the buyer's coin is what is left; H2 the stall's own record stays equal to the near pack (a keeper who dies after a deal: no player sale); H3 a buyer who dies with a purse open: the coin goes to the estate rule, the goods in the pack follow;
// H4 bad calls throw (no purse, no stall, too much coin, too many units, self-sale, wrong close coin, switch off); H5 wants: people() says who still wants food.
// Run: node tests/frontier_shopsync.mjs
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q} from "../src/game/frontier/v9/data.js";
import {moneyOf} from "../src/game/frontier/v9/index.js";
import {kill, poolsOf} from "../src/game/frontier/v9/sim.js";
import {holderOf} from "../src/game/frontier/v9/economy.js";
import {startLedger, endOfDay, ledgerOf} from "../src/game/frontier/v9/ledger.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const throws = f => { try { f(); } catch (e) { return e.message; } return null; };
const v9 = iterations.v9, STONE = G.stone, STOCK_UNITS = 10, KEEPER_COIN = 7, BUYER_COIN = 30, BOUGHT = 3, PRICE = 9;

/** Command. A fresh world: the keeper has STOCK_UNITS stone listed, the buyer BUYER_COIN coin; the ledger is strict. Returns {sim, w, t, keeper, buyer}. */
function scene(seed) {
  ID.v9.ledger.on = 0; ID.v9.stallSync = 1; ID.v9.packs = 1;
  const sim = v9.create(seed), w = sim.world, t = w.towns[0];
  const [keeper, buyer] = w.living.filter(p => p.town === t.id && p.alive && p.job >= 0);
  t.claims[STONE] = t.claims[STONE].filter(c => c[0] !== keeper.id);
  t.claims[STONE].push([keeper.id, STOCK_UNITS * Q, 1]); t.stock[STONE] += STOCK_UNITS * Q; keeper.coin = KEEPER_COIN; buyer.coin = BUYER_COIN;
  startLedger(w, {strict: true, keepEvents: true});
  return {sim, w, t, keeper, buyer};
}
const cmd = (sim, c) => sim.command(c);
const coinOfAll = w => w.npcs.reduce((s, p) => s + p.coin, 0) + (w.pools ?? []).reduce((s, p) => s + p.coin, 0);

// ---- H1
{
  const {sim, w, t, keeper, buyer} = scene("t-shop1"), money0 = moneyOf(w), all0 = coinOfAll(w);
  const o = cmd(sim, {kind: "stall_open", town: t.id, person: keeper.id, good: "stone"});
  const p = cmd(sim, {kind: "shop_open", town: t.id, person: buyer.id});
  check(p.coin === BUYER_COIN && buyer.coin === 0 && w.purses.length === 1, "shop_open: the buyer's " + p.coin + " coin is in the purse");
  const d = cmd(sim, {kind: "stall_deal", town: t.id, keeper: keeper.id, buyer: buyer.id, good: "stone", units: BOUGHT, coin: PRICE});
  check(d.units === BOUGHT && w.packs[buyer.id][STONE] === BOUGHT * Q && w.stalls[0].centi === (o.units - BOUGHT) * Q, "stall_deal: " + BOUGHT + " stone left the crate for the buyer's pack");
  check(moneyOf(w) === money0 && coinOfAll(w) === all0 && endOfDay(w).length === 0 && ledgerOf(w).violations.count === 0, "money constant, the ledger audit is clean after the deal; events: " + JSON.stringify([...ledgerOf(w).byKind].filter(([k]) => /deal|shop/.test(k))));
  const r = cmd(sim, {kind: "stall_close", town: t.id, person: keeper.id, good: "stone", units: o.units - BOUGHT, coin: o.coin + PRICE, from: {units: o.units - BOUGHT, coin: o.coin + PRICE}});
  check(r.sold === 0 && r.earned === 0 && keeper.coin === KEEPER_COIN + PRICE && w.outside === 0, "the stall closes with no sale to the player (sold " + r.sold + ", earned " + r.earned + "); the keeper has " + keeper.coin + " coin");
  const c = cmd(sim, {kind: "shop_close", town: t.id, person: buyer.id, coin: BUYER_COIN - PRICE});
  check(c.coin === BUYER_COIN - PRICE && buyer.coin === BUYER_COIN - PRICE && !w.purses.length && !(w.pools ?? []).length, "shop_close: the buyer has " + buyer.coin + " coin; purse and stall pools are gone");
  check(t.stock[STONE] >= (STOCK_UNITS - BOUGHT) * Q && endOfDay(w).length === 0 && moneyOf(w) === money0 && coinOfAll(w) === all0, "audit clean, money constant; the goods are in the buyer's pack: " + w.packs[buyer.id][STONE] / Q);
  const down = cmd(sim, {kind: "pack_down", person: buyer.id, good: "stone", qty: BOUGHT, to: "store"});
  check(down.units === 0 && endOfDay(w).length === 0, "the buyer puts the stone in their house crate (pack_down): the ledger takes it");
}

// ---- H2: the keeper dies after a deal, the settle step finds the pack equal to the record: no player sale
{
  const {sim, w, t, keeper, buyer} = scene("t-shop2");
  const o = cmd(sim, {kind: "stall_open", town: t.id, person: keeper.id, good: "stone"});
  cmd(sim, {kind: "shop_open", town: t.id, person: buyer.id});
  cmd(sim, {kind: "stall_deal", town: t.id, keeper: keeper.id, buyer: buyer.id, good: "stone", units: BOUGHT, coin: PRICE});
  kill(w, keeper, "test");
  check(w.outside === 0 && !(w.stalls ?? []).length && endOfDay(w).length === 0, "keeper died after a deal: no player sale, no stall, audit clean");
  check(cmd(sim, {kind: "shop_close", town: t.id, person: buyer.id, coin: BUYER_COIN - PRICE}).coin === BUYER_COIN - PRICE, "the buyer's purse is still theirs: closes with " + (BUYER_COIN - PRICE));
}

// ---- H3: the buyer dies with a purse open and goods in the pack
{
  const {sim, w, t, keeper, buyer} = scene("t-shop3"), all0 = coinOfAll(w), money0 = moneyOf(w);
  cmd(sim, {kind: "stall_open", town: t.id, person: keeper.id, good: "stone"});
  cmd(sim, {kind: "shop_open", town: t.id, person: buyer.id});
  cmd(sim, {kind: "stall_deal", town: t.id, keeper: keeper.id, buyer: buyer.id, good: "stone", units: BOUGHT, coin: PRICE});
  kill(w, buyer, "test");
  check(!w.purses.length && !w.packs?.[buyer.id] && coinOfAll(w) === all0 && moneyOf(w) === money0, "buyer died: purse closed at the record, pack goods to the estate, coin and money kept");
  check(cmd(sim, {kind: "shop_close", town: t.id, person: buyer.id, coin: BUYER_COIN - PRICE}).closedByDeath === true, "shop_close for the dead buyer says closedByDeath");
}

// ---- H4: bad calls
{
  const {sim, w, t, keeper, buyer} = scene("t-shop4"), call = c => throws(() => cmd(sim, c)), deal = (more = {}) => ({kind: "stall_deal", town: t.id, keeper: keeper.id, buyer: buyer.id, good: "stone", units: 1, coin: 1, ...more});
  check(/no such stall|no stall|has no such stall/.test(call(deal()) ?? ""), "deal with no stall open throws");
  cmd(sim, {kind: "stall_open", town: t.id, person: keeper.id, good: "stone"});
  check(/no purse/.test(call(deal()) ?? ""), "deal with no purse throws");
  cmd(sim, {kind: "shop_open", town: t.id, person: buyer.id});
  check(/already has a purse/.test(call({kind: "shop_open", town: t.id, person: buyer.id}) ?? ""), "a second purse throws");
  check(/purse holds less/.test(call(deal({coin: BUYER_COIN + 1})) ?? ""), "more coin than the purse holds throws");
  check(/stall holds less/.test(call(deal({units: STOCK_UNITS + 1})) ?? ""), "more units than the stall holds throws");
  check(/themselves/.test(call(deal({buyer: keeper.id})) ?? ""), "self-sale throws");
  check(/not what the sim holds/.test(call({kind: "shop_close", town: t.id, person: buyer.id, coin: 1}) ?? ""), "a close with the wrong coin throws");
  ID.v9.packs = 0;
  check(/packs is off/.test(call(deal()) ?? ""), "the packs switch off throws");
  ID.v9.packs = 1;
}

// ---- H5: people() says who still wants food
{
  ID.v9.ledger.on = 0; ID.v9.stallSync = 1; ID.v9.packs = 1;
  const sim = v9.create("t-shop5"), people = sim.people(0), wanting = people.filter(p => p.wants);
  check(people.every(p => p.wants === null || (p.wants.meals > 0 && Number.isFinite(p.wants.meals))), "people(): wants is null or {meals > 0}");
  console.log("     " + wanting.length + " of " + people.length + " people of town 0 keep a household that wants food; capabilities: " + sim.state?.capabilities?.filter(c => /shop|deal/.test(c)));
}

// ---- H6: household coin (main's ruling, not approved by the owner): a member sent to buy pays with the household HOLDER's coin
{
  const {sim, w, t, keeper} = scene("t-shop6"), living = w.living.filter(p => p.alive && p.town === t.id), pools = poolsOf(w, living).all;
  const pool = pools.find(p => p.members.length >= 2 && p.adults.length >= 1 && !p.members.includes(keeper)), holder = holderOf(pool), member = pool.members.find(m => m.id !== holder.id);
  pool.members.forEach(m => { m.coin = 0; }); holder.coin = BUYER_COIN; startLedger(w, {strict: true, keepEvents: true}); // coins set by hand before the books start
  const money0 = moneyOf(w), all0 = coinOfAll(w);
  const o = cmd(sim, {kind: "stall_open", town: t.id, person: keeper.id, good: "stone"});
  const p = cmd(sim, {kind: "shop_open", town: t.id, person: member.id, household: true});
  check(p.coin === BUYER_COIN && p.from === holder.id && holder.coin === 0 && member.coin === 0, "shop_open household: the member " + member.id + " carries the holder's " + p.coin + " coin (holder " + holder.id + " now " + holder.coin + ")");
  cmd(sim, {kind: "stall_deal", town: t.id, keeper: keeper.id, buyer: member.id, good: "stone", units: BOUGHT, coin: PRICE});
  cmd(sim, {kind: "stall_close", town: t.id, person: keeper.id, good: "stone", units: o.units - BOUGHT, coin: o.coin + PRICE, from: {units: o.units - BOUGHT, coin: o.coin + PRICE}});
  const c = cmd(sim, {kind: "shop_close", town: t.id, person: member.id, coin: BUYER_COIN - PRICE});
  check(c.coin === BUYER_COIN - PRICE && holder.coin === BUYER_COIN - PRICE && member.coin === 0 && !w.purses.length, "shop_close: the change goes back to the holder (" + holder.coin + " coin), not the member");
  check(moneyOf(w) === money0 && coinOfAll(w) === all0 && endOfDay(w).length === 0 && ledgerOf(w).violations.count === 0, "money constant, ledger audit clean");
  // the holder dies while the member is out with his coin
  cmd(sim, {kind: "shop_open", town: t.id, person: member.id, household: true});
  kill(w, holder, "test");
  check(!w.purses.length && endOfDay(w).length === 0, "the holder died: the purse closed at the sim's record (the estate rule sees the coin), audit clean");
  check(cmd(sim, {kind: "shop_close", town: t.id, person: member.id, coin: BUYER_COIN - PRICE}).closedByDeath === true, "the member's shop_close is told: closedByDeath (the near side drops the coin items it carries)");
}

console.log(failed ? failed + " FAILED" : "all ok");
process.exit(failed ? 1 : 0);
