// Frontier v9 stall sync (stallsync.js, kernel3). S1 open, a sale of N goods for C coin, close: goods fell by N, the seller's coin rose by C, money (moneyOf) is constant, the coin the sim's people and pools hold rose by exactly C (the player's), nothing else moved,
// S2 open and close with no sale changes nothing, S3 a keeper who dies with a stall open: the estate rule follows (coin in the estate chest, goods back on the stall's store), S4 bad calls throw, S5 the switch off throws.
// Run: node tests/frontier_stallsync.mjs
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q} from "../src/game/frontier/v9/data.js";
import {moneyOf} from "../src/game/frontier/v9/index.js";
import {setStallSettle} from "../src/game/frontier/v9/stallsync.js";
import {kill, poolsOf} from "../src/game/frontier/v9/sim.js";
import {sellersOf} from "../src/game/frontier/v9/economy.js";
import {startLedger, endOfDay, ledgerOf} from "../src/game/frontier/v9/ledger.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const throws = f => { try { f(); } catch (e) { return e.message; } return null; };
const v9 = iterations.v9, STONE = G.stone, STOCK_UNITS = 10, SELLER_COIN = 7, SOLD = 3, PRICE_PAID = 9, GIVEN_BACK = 2;

/** Command. A fresh world whose first town has a seller with a listing of STOCK_UNITS stone and SELLER_COIN coin, the ledger started (strict). Returns {sim, w, t, n}. */
function scene(seed) {
  ID.v9.ledger.on = 0; ID.v9.stallSync = 1;
  const sim = v9.create(seed), w = sim.world, t = w.towns[0];
  const n = w.living.find(p => p.town === t.id && p.alive && p.job >= 0);
  t.claims[STONE] = t.claims[STONE].filter(c => c[0] !== n.id);
  t.claims[STONE].push([n.id, STOCK_UNITS * Q, 1]); t.stock[STONE] += STOCK_UNITS * Q; n.coin = SELLER_COIN;
  startLedger(w, {strict: true, keepEvents: true});
  return {sim, w, t, n};
}
const open = (sim, t, n) => sim.command({kind: "stall_open", town: t.id, person: n.id, good: "stone"});
const close = (sim, t, n, units, coin, from) => sim.command({kind: "stall_close", town: t.id, person: n.id, good: "stone", units, coin, from});
const coinOfPeople = w => w.npcs.reduce((s, p) => s + p.coin, 0) + (w.pools ?? []).reduce((s, p) => s + p.coin, 0);
const bodyOf = w => JSON.stringify([w.towns, w.npcs.map(p => [p.coin, p.hold])]);

// ---- S1
{
  const {sim, w, t, n} = scene("t-stall1"), stock0 = t.stock[STONE], money0 = moneyOf(w), people0 = coinOfPeople(w), other = n.coin;
  const out = open(sim, t, n);
  check(out.units === STOCK_UNITS && out.coin === SELLER_COIN && out.ask > 0 && n.coin === 0 && t.stock[STONE] === stock0 - STOCK_UNITS * Q && !t.claims[STONE].some(c => c[0] === n.id), "open: " + out.units + " units and " + out.coin + " coin left the sim's numbers, ask " + out.ask.toFixed(2));
  check(moneyOf(w) === money0 && endOfDay(w).length === 0, "open: money constant, the audit is clean (the crate and the pack are named holders)");
  const stockOther = t.stock.reduce((s, x) => s + x, 0) - t.stock[STONE];
  const r = close(sim, t, n, STOCK_UNITS - SOLD, SELLER_COIN + PRICE_PAID, {units: out.units, coin: out.coin});
  check(r.sold === SOLD && r.earned === PRICE_PAID, "close: sold " + r.sold + " earned " + r.earned);
  check(t.stock[STONE] === stock0 - SOLD * Q && n.coin === other + PRICE_PAID, "the town's stone fell by N=" + SOLD + " and the seller's coin rose by C=" + PRICE_PAID);
  check(moneyOf(w) === money0 && coinOfPeople(w) === people0 + PRICE_PAID && w.outside === -PRICE_PAID, "money (moneyOf) constant; the coin held by people and pools rose by exactly C (the player's), booked from outside");
  check(t.stock.reduce((s, x) => s + x, 0) - t.stock[STONE] === stockOther && (w.stalls ?? []).length === 0 && (w.pools ?? []).length === 0, "nothing else moved; the stall and its pack are closed");
  check(endOfDay(w).length === 0 && ledgerOf(w).violations.count === 0, "the ledger audit is clean after the sale; events: " + JSON.stringify([...ledgerOf(w).byKind].filter(([k]) => /stall|player/.test(k))));
}

// ---- S2: no sale, and a partial close (what did not fit the pack goes straight back)
{
  const {sim, w, t, n} = scene("t-stall2"), body0 = bodyOf(w), money0 = moneyOf(w);
  const out = open(sim, t, n);
  close(sim, t, n, out.units, out.coin, {units: out.units, coin: out.coin});
  check(bodyOf(w) === body0 && moneyOf(w) === money0 && w.outside === 0, "open and close with no sale change nothing in the towns, people, money");
  check(endOfDay(w).length === 0, "the audit is clean");
  const o2 = open(sim, t, n);
  close(sim, t, n, GIVEN_BACK, 0, {units: GIVEN_BACK, coin: 0});
  check(w.stalls.length === 1 && w.stalls[0].centi === (o2.units - GIVEN_BACK) * Q && t.claims[STONE].find(c => c[0] === n.id)[1] === GIVEN_BACK * Q, "a partial close returns only the part that did not fit; the stall stays open for the rest");
  close(sim, t, n, o2.units - GIVEN_BACK, o2.coin, {units: o2.units - GIVEN_BACK, coin: o2.coin});
  check(bodyOf(w) === body0 && endOfDay(w).length === 0, "then closing the rest restores the world");
}

// ---- S3: the keeper dies with the stall open
{
  ID.v9.estateChest = 1;
  const {sim, w, t, n} = scene("t-stall3"), money0 = moneyOf(w);
  n.spouse = -1; n.kids = []; n.mother = n.father = -1; n.home = 0; n.iou = [];
  open(sim, t, n);
  const stockOpen = t.stock[STONE];
  kill(w, n, "old age");
  const chest = (w.pools ?? []).find(p => p.chest);
  check(chest?.coin === SELLER_COIN && (w.stalls ?? []).length === 0 && !(w.pools ?? []).some(p => !p.chest), "a keeper who dies with a stall open: the pack's coin follows the estate rule (" + chest?.coin + " in the estate chest), the stall is closed");
  check(t.stock[STONE] >= stockOpen && moneyOf(w) === money0, "the stock came back from the crate (the estate rule for goods), money constant");
  check(endOfDay(w).length === 0 && ledgerOf(w).violations.count === 0, "the audit is clean");
  check(close(sim, t, n, 0, 0, {units: 0, coin: 0}).closedByDeath === true, "a stall_close for a keeper the sim closed by death says so (the pack's real items are the near side's)");
  check(/cannot be booked/.test(throws(() => close(sim, t, n, STOCK_UNITS - SOLD, SELLER_COIN + PRICE_PAID, {units: STOCK_UNITS, coin: SELLER_COIN}))), "a sale made before the death cannot be booked afterwards: stall_close throws (the near side must close BEFORE it applies the death)");
  ID.v9.estateChest = 0;
}

// ---- S6: the sim says it takes the commands (the world layer asks before it sends them; v7 and v8 do not list them)
{
  ID.v9.stallSync = 1;
  const on = v9.create("t-stall-caps").capabilities; ID.v9.stallSync = 0;
  const off = v9.create("t-stall-caps").capabilities; ID.v9.stallSync = 1;
  check(on.includes("stall_open") && on.includes("stall_close") && !off.includes("stall_open") && !off.includes("stall_close"), "capabilities list stall_open and stall_close with the switch on, and not with it off (" + on.join(",") + ")");
  check(!iterations.v7?.create || !(iterations.v7.create("t-stall-caps").capabilities ?? []).includes("stall_open"), "v7 does not list them");
}

// ---- S7: people() says what each person has for sale (the world layer sends only sellers with goods to a stall)
{
  const {sim, w, t, n} = scene("t-stall-forsale"), view = () => sim.people(t.id).find(p => p.id === n.id).forSale;
  check(JSON.stringify(view()) === JSON.stringify({good: "stone", units: STOCK_UNITS}), "forSale: the listing in whole units");
  open(sim, t, n);
  check(JSON.stringify(view()) === JSON.stringify({good: "stone", units: STOCK_UNITS}), "forSale: the same with the stall open (the crate counts)");
  const other = w.living.find(p => p.town === t.id && p.alive && p.id !== n.id && !t.claims.some(cs => cs.some(c => c[0] === p.id && c[1] > 0)));
  check(!other || sim.people(t.id).find(p => p.id === other.id).forSale === null, "forSale: null for a person with no listing");
}

// ---- S3b: the near side settles BEFORE the death is applied: a sale made before an old-age death is booked exactly once
{
  ID.v9.estateChest = 1;
  const {sim, w, t, n} = scene("t-stall3b"), money0 = moneyOf(w);
  n.spouse = -1; n.kids = []; n.mother = n.father = -1; n.home = 0; n.iou = [];
  const out = open(sim, t, n);
  const ownStone = n.hold[STONE];
  setStallSettle((person, rec) => ({units: rec.units - SOLD, coin: rec.coin + PRICE_PAID}));
  kill(w, n, "old age"); setStallSettle(null);
  const chest = (w.pools ?? []).find(p => p.chest);
  check(chest?.coin === SELLER_COIN + PRICE_PAID && w.outside === -PRICE_PAID && moneyOf(w) === money0 && Object.values(chest.gclaims[STONE] ?? {}).reduce((s, q) => s + q, 0) === (STOCK_UNITS - SOLD) * Q + ownStone, "settle step before the death: the sale of " + SOLD + " for " + PRICE_PAID + " is booked once (the estate chest holds " + chest?.coin + " coin and " + (STOCK_UNITS - SOLD) + " stone, outside -" + PRICE_PAID + ", money constant)");
  check(endOfDay(w).length === 0 && ledgerOf(w).violations.count === 0 && (w.stalls ?? []).length === 0, "the audit is clean and the stall is gone");
  ID.v9.estateChest = 0;
}

// ---- S3c (market9 job 1): a STANDER who dies with the stall open: the stall closes, the lister (not the dead stander) gets the sale coin and the unsold goods
{
  const {sim, w, t, n} = scene("t-stall3c"), money0 = moneyOf(w);
  const stander = poolsOf(w, w.living.filter(p => p.alive && p.town === t.id)).of.get(n.id).members.find(p => p !== n && p.alive);
  if (!stander) console.log("skip S3c: the lister has no household member in this seed");
  else {
    stander.spouse = -1; stander.kids = []; stander.mother = stander.father = -1; stander.iou = [];
    const out = sim.command({kind: "stall_open", town: t.id, person: n.id, good: "stone", stander: stander.id}), coinBefore = stander.coin;
    check(w.stalls[0].stander === stander.id && n.coin === 0, "the stall names the stander");
    setStallSettle((person, rec) => ({units: rec.units - SOLD, coin: rec.coin + PRICE_PAID}));
    kill(w, stander, "old age"); setStallSettle(null);
    check((w.stalls ?? []).length === 0 && (w.pools ?? []).every(p => p.custodian !== stander.id), "the dying stander's stall is closed and its pack is gone");
    check(n.coin === SELLER_COIN + PRICE_PAID && t.claims[STONE].find(c => c[0] === n.id)[1] === (STOCK_UNITS - SOLD) * Q, "the lister has the sale coin (" + n.coin + ") and the " + (STOCK_UNITS - SOLD) + " unsold stone again (lister claim " + t.claims[STONE].find(c => c[0] === n.id)?.[1] / Q + ", outside " + w.outside + ")");
    check(moneyOf(w) === money0 && endOfDay(w).length === 0 && ledgerOf(w).violations.count === 0, "money constant, the audit is clean");
  }
}

// ---- S3d (kernel18, stall_put): a keeper carries a stone from his pack into his open stall's crate: pack custody -> crate custody, booked once (event stall_put), the audit is clean, and a close of the whole crate counts it
{
  const packsWas = ID.v9.packs, {sim, w, t, n} = scene("t-stall3d"), money0 = moneyOf(w);
  ID.v9.packs = 1; n.hold[STONE] += Q; startLedger(w, {strict: true, keepEvents: true}); // the keeper's own stone is in the store before the books start
  sim.command({kind: "pack_up", person: n.id, good: "stone", qty: 1, from: "store"});
  const out = open(sim, t, n), put = sim.command({kind: "stall_put", person: n.id, good: "stone", qty: 1});
  check(put.units === out.units + 1 && w.stalls[0].centi === (out.units + 1) * Q && w.packs[n.id]?.[STONE] === undefined, "stall_put: the crate holds " + (out.units + 1) + " stone and the pack none");
  const found = endOfDay(w);
  check(ledgerOf(w).byKind.get("stall_put") !== undefined && found.length === 0 && ledgerOf(w).violations.count === 0, "stall_put is one booked event (stall_put) and the audit is clean; kinds " + JSON.stringify([...ledgerOf(w).byKind.keys()]) + " found " + JSON.stringify(found).slice(0, 600) + " violations " + JSON.stringify(ledgerOf(w).violations.examples).slice(0, 600));
  const took = sim.command({kind: "stall_take", person: n.id, good: "stone", qty: 1}), listed = t.claims[STONE].find(c => c[0] === n.id)?.[1] ?? 0;
  check(took.units === out.units && w.packs[n.id][STONE] === Q && w.stalls[0].centi === out.units * Q && endOfDay(w).length === 0 && ledgerOf(w).byKind.get("stall_take") !== undefined, "stall_take (kernel18): the stone is back in the pack, the crate holds " + out.units + ", one booked stall_take event, the audit is clean");
  sim.command({kind: "stall_put", person: n.id, good: "stone", qty: 1});
  n.hold[STONE] += 0; t.claims[STONE].push([n.id, 2 * Q, 1]); t.stock[STONE] += 2 * Q; startLedger(w, {strict: true, keepEvents: true}); // a fresh listing of 2 stone (the books restart so the audit sees it)
  const home = n.hold[STONE], back = sim.command({kind: "take_back", person: n.id, good: "stone", qty: 2});
  check(back.units === (home + 2 * Q) / Q && (t.claims[STONE].find(c => c[0] === n.id)?.[1] ?? 0) === listed && endOfDay(w).length === 0 && ledgerOf(w).violations.count === 0, "take_back (kernel18): 2 stone from his listing into his store, the audit is clean");
  close(sim, t, n, out.units + 1, out.coin, {units: out.units + 1, coin: out.coin});
  check((w.stalls ?? []).length === 0 && moneyOf(w) === money0 && endOfDay(w).length === 0 && ledgerOf(w).violations.count === 0, "close of the whole crate: the stall is gone, money constant, the audit is clean");
  ID.v9.packs = packsWas;
}

// ---- S6: the ask stall_open returns is the cent (a buyer's bid is: bid .78 must not lose to an ask .7843 that prints .78)
{
  const LONG_RUN = 784.3456, {sim, w, t, n} = scene("t-stall6");
  ID.v9.keepValue = 1; n.lr[STONE] = LONG_RUN; // the keep-value floor dominates the cost-based ask and is not a whole cent
  const raw = sellersOf(w, t, STONE).find(x => x.c[0] === n.id).ask, out = open(sim, t, n);
  check(raw !== +raw.toFixed(2) && out.ask === +raw.toFixed(2), "stall_open returns the ask at the cent: raw " + raw + " returned " + out.ask);
  ID.v9.keepValue = 0;
}

// ---- S4, S5
{
  const {sim, w, t, n} = scene("t-stall4");
  const bad = f => throws(f) ?? "";
  check(/no listing/.test(bad(() => open(sim, {id: 0}, w.living.find(p => p.town === 0 && p.id !== n.id && !t.claims[STONE].some(c => c[0] === p.id))))), "open without a listing throws");
  const out = open(sim, t, n);
  check(/more than the stall holds/.test(bad(() => close(sim, t, n, 0, 0, {units: out.units + 1, coin: 0}))), "close of more than went out throws");
  check(/cannot make goods/.test(bad(() => close(sim, t, n, out.units + 1, out.coin, {units: out.units, coin: out.coin}))), "more goods back than went out throws");
  check(/pack lost coin/.test(bad(() => close(sim, t, n, 0, out.coin - 1, {units: out.units, coin: out.coin}))), "less coin back than went out throws");
  check(/whole numbers/.test(bad(() => close(sim, t, n, 1.5, 0, {units: 2, coin: 0}))), "a fraction of a unit throws");
  ID.v9.stallSync = 0;
  check(/stallSync is off/.test(bad(() => open(sim, t, n))), "the switch off: stall_open throws");
}
console.log(failed ? failed + " FAILED" : "all stall sync checks passed");
process.exit(failed ? 1 : 0);
