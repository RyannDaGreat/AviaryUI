// Frontier v9 pooled coin (kernel2, theory1 spec: "custody is separate from claim"). Coin that sits in a place that is not one person's own purse (an escrow for an order, a household purse, a caravan's float, a fund)
// is a NAMED POOL: it has a name, a CUSTODIAN (a living person who physically holds it) and CLAIMANTS (the people it belongs to, each for their share). No coin may sit in a town or in a holder nobody holds:
// the ledger's day-end audit counts every day on which a pool's custodian is not alive (ledger.js unheld), and a pool whose claims do not add up to its coin throws.
// A pool is a plain object in the world's list w.pools (made on first use, so a world that never pools has no such field and its hash is unchanged): {id, name, custodian (person id), coin, claims: {personId: coin}}.
// Every change goes through the functions here, which change the pool, the person's coin and the ledger together. Nothing in the sim makes a pool yet (v9 holds no pooled coin: treasury, escrow and works coin are 0).
import {giveGoods, takeGoods} from "./hold.js";
import * as led from "./ledger.js";

/** Pure function (always throws). An Error naming the offending call and record. @example fail("bad", {id: 1}) // throws "frontier v9 pools: bad {"id":1}" */
const fail = (what, extra) => { throw new Error("frontier v9 pools: " + what + " " + JSON.stringify(extra)); };

/** Query. The living person with this id, or throws. @example livingPerson(w, 7, "a depositor") // w.npcs[7] */
const livingPerson = (w, id, what) => { const n = w.npcs[id]; if (!n?.alive) fail(what + " must be a living person", {id}); return n; };

/** Pure function. Whether a coin amount is a whole number above 0. @example wholeCoin(5) // true  @example wholeCoin(2.5) // false */
const wholeCoin = a => Number.isInteger(a) && a > 0;

/**
 * Command. Opens a named pool held by a living custodian. Returns it. Mutates w.pools (made on first use).
 * @param {object} w world @param {{name: string, custodian: number}} spec name (what the pool is for, e.g. "escrow of tool order 12") and the person id who holds it
 * @example openPool(w, {name: "escrow of tool order 12", custodian: 7}) // {id: 1, name: "...", custodian: 7, coin: 0, claims: {}}
 */
export function openPool(w, {name, custodian}) {
  if (!name) fail("a pool needs a name", {custodian});
  livingPerson(w, custodian, "the custodian of pool " + name);
  const pools = (w.pools ??= []), pool = {id: pools.reduce((m, p) => Math.max(m, p.id), 0) + 1, name, custodian, coin: 0, claims: {}};
  pools.push(pool);
  return pool;
}

/**
 * Command. Person `claimant` puts `amount` coin (a whole number they have) into the pool: the pool's coin and their claim on it grow, their own coin falls. Mutates the pool, the person and the ledger.
 * @example poolDeposit(w, pool, ann, 12, "escrow") // ann.coin -= 12, pool.coin += 12, pool.claims[ann.id] += 12
 */
export function poolDeposit(w, pool, claimant, amount, why) {
  if (!wholeCoin(amount) || claimant.coin < amount) fail("a deposit is a whole number of coin the person has", {pool, claimant: claimant.id, coin: claimant.coin, amount});
  livingPerson(w, claimant.id, "a depositor");
  claimant.coin -= amount; pool.coin += amount; pool.claims[claimant.id] = (pool.claims[claimant.id] ?? 0) + amount;
  led.poolIn(w, why, pool, claimant, amount);
}

/**
 * Command. The world beyond the frontier (the player's wallet) pays `amount` whole coin into the pool for the claim of living person `claimant`: the pool's coin and their claim grow, the outside account (w.outside) falls by the same,
 * so money (moneyOf) stays constant while the coin the sim's people and pools hold grows. Mutates the pool, w.outside and the ledger.
 * @example poolFromOutside(w, pack, ann, 12) // pack.coin += 12, pack.claims[ann.id] += 12, w.outside -= 12
 */
export function poolFromOutside(w, pool, claimant, amount) {
  if (!wholeCoin(amount)) fail("coin from outside is a whole number above 0", {pool, claimant: claimant.id, amount});
  livingPerson(w, claimant.id, "the claimant of coin from outside");
  w.outside -= amount; pool.coin += amount; pool.claims[claimant.id] = (pool.claims[claimant.id] ?? 0) + amount;
  led.poolFromOutside(w, pool, claimant.id, amount);
}

/**
 * Command. `amount` whole coin of the claimant's share goes from the pool to the world beyond the frontier (the player's wallet; the player sold goods to the claimant): the pool's coin and the claim fall, the outside account (w.outside) rises by the same, so money (moneyOf) stays constant. Throws when the claim is smaller. Mutates the pool, w.outside and the ledger (the caller books the goods: ledger.js playerSold).
 * @example poolToOutside(w, purse, ann, 12) // purse.coin -= 12, purse.claims[ann.id] -= 12, w.outside += 12
 */
export function poolToOutside(w, pool, claimant, amount) {
  if (!wholeCoin(amount)) fail("coin to outside is a whole number above 0", {pool, claimant: claimant.id, amount});
  if ((pool.claims[claimant.id] ?? 0) < amount) fail("the claimant's share is smaller than that", {pool, claimant: claimant.id, amount});
  w.outside += amount; pool.coin -= amount; pool.claims[claimant.id] -= amount;
  led.poolToOutside(w, pool, claimant.id, amount);
}

/**
 * Command. `amount` coin of claimant's share goes from the pool to person `to` (a refund when `to` is the claimant; a payment when it is someone else). Throws when the claimant's share is smaller. Mutates the pool, `to` and the ledger.
 * @example poolPayOut(w, pool, ann, bo, 12, "escrow_paid") // ann's claim -12, pool.coin -12, bo.coin += 12
 */
export function poolPayOut(w, pool, claimant, to, amount, why) {
  const share = pool.claims[claimant.id] ?? 0;
  if (!wholeCoin(amount) || amount > share) fail("a pay-out is a whole number of coin within the claimant's share", {pool, claimant: claimant.id, share, amount});
  livingPerson(w, to.id, "the person paid out of a pool");
  pool.claims[claimant.id] = share - amount; pool.coin -= amount; to.coin += amount;
  led.poolOut(w, why, pool, claimant.id, to, amount);
}

/**
 * Command. The custody of a pool passes to another living person (the old custodian is dying or leaving). The coin does not move: the custody book keys the pool, not the person.
 * @example handCustody(w, pool, 9) // pool.custodian = 9
 */
export function handCustody(w, pool, newCustodian) {
  livingPerson(w, newCustodian, "the new custodian of pool " + pool.name);
  pool.custodian = newCustodian;
}

// ---------------------------------------------------------------- estate chests: a dead person's coin that no heir took stays where it physically is

/**
 * Command. Opens an ESTATE CHEST: a named pool with NO custodian, lying in house `house` (a building id, or null: no house) of town `town`. Nobody holds it until a person takes custody by a real act (handCustody). Mutates w.pools.
 * @example openChest(w, {name: "estate of Ann Reed", town: 3, house: 12}) // {id: 1, name: "...", custodian: null, chest: {town: 3, house: 12}, coin: 0, claims: {}}
 */
export function openChest(w, {name, town, house, of = null}) {
  if (!name) fail("a chest needs a name", {town, house, of});
  const pools = (w.pools ??= []), pool = {id: pools.reduce((m, p) => Math.max(m, p.id), 0) + 1, name, custodian: null, chest: {town, house, of}, coin: 0, claims: {}};
  pools.push(pool);
  return pool;
}

/** Pure function. The key of a claimant in pool.claims: the person id, or "-" for nobody. @example claimKey(7) // 7  @example claimKey(null) // "-" */
export const claimKey = id => (id === null ? "-" : id);

/**
 * Command. The dead person's whole purse goes into the chest, split by claim: `shares` is [[claimant id or null (nobody), coin]], adding up to dead.coin. Mutates the pool, the dead person's coin (to 0) and the ledger.
 * @example chestFill(w, chest, ann, [[4, 30], [null, 12]], "estate") // ann's 42 coin: 30 claimed by person 4 (a creditor), 12 by nobody
 */
export function chestFill(w, pool, dead, shares, why) {
  const total = shares.reduce((s, [, c]) => s + c, 0);
  if (!pool.chest || total !== dead.coin || shares.some(([, c]) => !wholeCoin(c))) fail("the shares of an estate are whole coin that add up to the purse", {pool, dead: dead.id, coin: dead.coin, shares});
  for (const [id, c] of shares) { dead.coin -= c; pool.coin += c; pool.claims[claimKey(id)] = (pool.claims[claimKey(id)] ?? 0) + c; led.poolFill(w, why, pool, dead, id, c); }
}

/**
 * Command. `amount` coin of the share of `claimantId` (a person id, or null: nobody's) goes from the chest to the living person `to`: their own share when `to` is the claimant; when the claimant is nobody (null) it is taking what is not
 * anyone's. Mutates the pool, `to` and the ledger.
 * @example chestPay(w, chest, 4, cy, 30, "estate_claimed") // person 4 (alive, cy) collects their 30
 */
export function chestPay(w, pool, claimantId, to, amount, why) {
  const share = pool.claims[claimKey(claimantId)] ?? 0;
  if (!pool.chest || !wholeCoin(amount) || amount > share) fail("a pay-out is a whole number of coin within the claimant's share", {pool, claimantId, share, amount});
  livingPerson(w, to.id, "the person paid out of a chest");
  pool.claims[claimKey(claimantId)] = share - amount; pool.coin -= amount; to.coin += amount;
  led.poolOut(w, why, pool, claimantId, to, amount);
}

/** Command. The claim of `fromId` on `amount` coin in the chest passes to `toId` (ids or null), the coin stays (a claimant died: their share is nobody's). @example chestMoveClaim(w, chest, 4, null, 30, "claimant_died") */
export function chestMoveClaim(w, pool, fromId, toId, amount, why) {
  const share = pool.claims[claimKey(fromId)] ?? 0;
  if (!pool.chest || !wholeCoin(amount) || amount > share) fail("a claim moves within the share", {pool, fromId, share, amount});
  pool.claims[claimKey(fromId)] = share - amount; pool.claims[claimKey(toId)] = (pool.claims[claimKey(toId)] ?? 0) + amount;
  led.poolClaim(w, why, pool, fromId, toId, amount);
}

// ---------------------------------------------------------------- goods in an estate chest (heirless goods stay in the house's store): pool.gclaims = {good index: {claimant key (person id or "-"): centi-units}}, made on first use

/** Query. The claimant keys and centi-units of good g in the chest. @example sharesOf({gclaims: {2: {7: 50, "-": 10}}}, 2) // [["7", 50], ["-", 10]] */
export const sharesOf = (pool, g) => Object.entries(pool.gclaims?.[g] ?? {}).filter(([, v]) => v > 0);

/** Query. Whether the chest holds any goods. @example holdsGoods({gclaims: {2: {7: 50}}}) // true  @example holdsGoods({}) // false */
export const holdsGoods = pool => Object.keys(pool.gclaims ?? {}).some(g => sharesOf(pool, g).length);

/** Pure function. A claimant key as a person id or null. @example keyId("7") // 7  @example keyId("-") // null */
const keyId = key => (key === "-" ? null : +key);

/**
 * Command. The dead person's store of good g goes into the chest, split by claim: `shares` is [[claimant id or null, centi-units]], adding up to dead.hold[g]. Mutates the pool, the dead person's store and the ledger.
 * @example chestFillGoods(w, chest, ann, G.bread, [[4, 300], [null, 120]], "estate") // ann's 420 centi-units of bread: 300 claimed by person 4, 120 by nobody
 */
export function chestFillGoods(w, pool, dead, g, shares, why) {
  const total = shares.reduce((s, [, q]) => s + q, 0);
  if (!pool.chest || Math.abs(total - dead.hold[g]) > led.EPS || shares.some(([, q]) => !(q > 0))) fail("the shares of an estate's goods are positive and add up to the store", {pool, dead: dead.id, good: g, hold: dead.hold[g], shares});
  const claims = ((pool.gclaims ??= {})[g] ??= {});
  for (const [id, q] of shares) { claims[claimKey(id)] = (claims[claimKey(id)] ?? 0) + q; led.apply(w, why, led.goodQty(g), q, led.P(dead), led.GCHEST(pool, id)); }
  takeGoods(w, undefined, dead, g, dead.hold[g], "estate"); // leaves 0
}
/**
 * Command. A dead person's HELD goods (custody.js: goods they held for another) go into the chest with the claim still the claimant's: custody passes from the holder to the chest, the claim does not move (the claimant collects it by the real act estatesDay has).
 * Mutates the pool, the dead holder's store and the ledger.
 * @example chestHold(w, chest, bo, G.tools, 4, 100, "estate_held") // bo's borrowed hoe lies in bo's chest, still person 4's
 */
export function chestHold(w, pool, holder, g, claimantId, qty, why) {
  if (!pool.chest || !(qty > 0) || holder.hold[g] < qty - led.EPS) fail("held goods go from the holder's store into an estate chest", {pool, holder: holder.id, good: g, claimantId, qty, hold: holder.hold[g]});
  takeGoods(w, undefined, holder, g, qty, "chest");
  const claims = ((pool.gclaims ??= {})[g] ??= {});
  claims[claimKey(claimantId)] = (claims[claimKey(claimantId)] ?? 0) + qty;
  led.apply(w, why, led.goodQty(g), qty, led.HELD(holder.id, claimantId), led.GCHEST(pool, claimantId));
}


/**
 * Command. The whole share of `claimantId` (a person id, or null: nobody's) in good g leaves the chest for the store of living person `to`: their own share when `to` is the claimant; when it is nobody's, taking what is not anyone's.
 * Returns the centi-units moved. Mutates the pool, `to` and the ledger.
 * @example chestPayGoods(w, chest, G.bread, 4, cy, "estate_claimed") // person 4 collects their bread
 */
export function chestPayGoods(w, pool, g, claimantId, to, why) {
  const q = pool.gclaims?.[g]?.[claimKey(claimantId)] ?? 0;
  if (!pool.chest || !(q > 0)) fail("no goods of this claimant in the chest", {pool, good: g, claimantId});
  livingPerson(w, to.id, "the person paid goods out of a chest");
  delete pool.gclaims[g][claimKey(claimantId)]; giveGoods(w, undefined, to, g, q, "estate");
  led.apply(w, why, led.goodQty(g), q, led.GCHEST(pool, claimantId), led.P(to));
  return q;
}

/** Command. The whole claim of `fromId` on good g in the chest passes to `toId` (ids or null), the goods stay (a claimant died: their share is nobody's). Returns the centi-units. @example chestMoveGoodsClaim(w, chest, G.bread, 4, null, "claimant_died") */
export function chestMoveGoodsClaim(w, pool, g, fromId, toId, why) {
  const q = pool.gclaims?.[g]?.[claimKey(fromId)] ?? 0;
  if (!pool.chest || !(q > 0)) fail("no goods of this claimant in the chest", {pool, good: g, fromId});
  delete pool.gclaims[g][claimKey(fromId)]; pool.gclaims[g][claimKey(toId)] = (pool.gclaims[g][claimKey(toId)] ?? 0) + q;
  led.apply(w, "claim_moved:" + why, led.goodQty(g), q, led.GCHEST(pool, fromId), led.GCHEST(pool, toId));
  return q;
}

/**
 * Command. Good g in the chest rots: each claimant's share loses floor(share x rate) centi-units to the sink "spoiled" (the rule the town's stall has: whole centi-units of the store, so a crumb under 1/rate never rots).
 * Returns the centi-units lost. Mutates the pool and the ledger.
 * @example chestSpoil(w, chest, G.bread, 0.03) // a claim of 300 loses 9
 */
export function chestSpoil(w, pool, g, rate) {
  let lost = 0;
  for (const [key, v] of sharesOf(pool, g)) {
    const q = Math.floor(v * rate);
    if (q <= 0) continue;
    pool.gclaims[g][key] -= q; lost += q;
    led.apply(w, "spoiled", led.goodQty(g), q, led.GCHEST(pool, keyId(key)), led.SNK("spoiled"));
  }
  return lost;
}

/**
 * Command. EVENT ONLY (nothing in the sim calls it; no rule says who may open a chest or when): living person `by`, who is not the custodian and holds no claim, opens the chest and takes what is NOBODY's: the coin and goods go to their purse and store, custody
 * and claim both (ownerless things become theirs by being found), booked "chest_opened". Shares that belong to a claimant stay in the chest: taking them would be a theft, which needs a rule for who owns the thing afterwards (the world has no field for a claim that follows a thief).
 * Returns {coin, goods: {good index: centi-units}}. Mutates the pool, `by` and the ledger.
 * @example chestOpen(w, chest, stranger) // {coin: 25, goods: {2: 210}}: the 25 coin and 2.1 units of bread nobody owned
 */
export function chestOpen(w, pool, by) {
  if (!pool.chest) fail("only an estate chest can be opened", pool);
  livingPerson(w, by.id, "the person who opens a chest");
  const coin = pool.claims[claimKey(null)] ?? 0, goods = {};
  if (coin > 0) chestPay(w, pool, null, by, coin, "chest_opened");
  for (const g of Object.keys(pool.gclaims ?? {})) if (sharesOf(pool, g).some(([key]) => key === "-")) goods[g] = chestPayGoods(w, pool, +g, null, by, "chest_opened_goods");
  return {coin, goods};
}

/** Command. Removes an empty pool from w.pools (throws while it holds coin, goods or claims). @example closePool(w, pool) */
export function closePool(w, pool) {
  if (pool.coin || Object.values(pool.claims).some(v => v) || holdsGoods(pool)) fail("only an empty pool can be closed", pool);
  w.pools.splice(w.pools.indexOf(pool), 1);
}
