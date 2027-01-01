// Frontier v9 stall sync (kernel3, request of market1; switch ID.v9.stallSync, on by default on the order of main; Not approved by the owner). A town NEAR the player has a keeper who stands at the market stall and sells real items for real coin. While the stall is
// open the keeper's goods and coin are not in the sim's numbers: the goods are in the stall's CRATE (an entry of w.stalls, held by the crate, owned by the keeper) and the coin is in the keeper's PACK (a named pool, custodian and claimant the keeper).
// stall_close brings back what is left, books the sale (the player's coin is new to the sim: it enters from the world beyond the frontier by the named event "player_buys", so money stays constant) and the books balance.
// w.stalls is made on first use (a world with no open stall has no such field and its hash is unchanged). One open stall per person, for one good.
// A keeper who dies with a stall open: kill (sim.js) first closes the stall at what the sim recorded (no sale: the pack's real items are the near side's), then the usual estate rule runs on the person's coin and goods.
import {ID, G, GOODS, JOB, JOBS, Q} from "./data.js";
import {EPS, stallMove, stallSold, stallPut as stallPutBooked, stallTake as stallTakeBooked} from "./ledger.js";
import {takeBackListed} from "./help.js";
import {sellersOf, recordDeal, setPrices} from "./economy.js";
import {openPool, poolDeposit, poolPayOut, poolFromOutside, closePool} from "./pools.js";
import {playerLedger} from "./player.js";
import {log, nameOf, poolsOf} from "./sim.js";

/** Pure function (always throws). An Error naming the offending call and record. @example fail("bad", {person: 1}) // throws "frontier v9 stallsync: bad {"person":1}" */
const fail = (what, extra) => { throw new Error("frontier v9 stallsync: " + what + " " + JSON.stringify(extra)); };

/** Pure function. Whether x is a whole number of 0 or more. @example whole(0) // true  @example whole(1.5) // false */
const whole = x => Number.isInteger(x) && x >= 0;

/** Query. The open stall of a person, or undefined. @example stallOf(w, 7) // {town: 3, person: 7, g: 2, centi: 400, pool: 1, askK: 1.1} */
export const stallOf = (w, person) => (w.stalls ?? []).find(s => s.person === person);

/**
 * Query. What a person has for sale at a stall: whole units of the good of their listing plus what their open stall holds, as `{good, units}`; null when they have neither (nothing to sell: the
 * world layer does not send them to a stall). Read-only (the people() view, `forSale`).
 * @param {object} w @param {{id: number}} n - the person
 * @returns {{good: string, units: number}|null}
 * With claims on several goods, the good their own trade makes comes first (a baker stands with bread, not with the grain he buys to bake it; market11, main's ruling 12-30, not approved by the owner), else the first in GOODS order.
 * @example forSaleOf(w, n) // {good: "stone", units: 10} with 10 stone listed; still {good: "stone", units: 10} after stall_open
 * @example forSaleOf(w, baker) // {good: "bread", units: 4} though the baker also has 900 grain listed (grain is GOODS index 0, bread index 2)
 */
export function forSaleOf(w, n) {
  const s = stallOf(w, n.id);
  if (s) return {good: GOODS[s.g], units: Math.floor((s.centi + EPS) / Q) + listed(w, n, s.g)};
  const own = G[JOB[JOBS[n.job]]?.out], order = GOODS.map((_, g) => g).sort((a, b) => (b === own) - (a === own)); // own trade good first; a stable sort keeps the GOODS order of the rest
  for (const g of order) { const units = listed(w, n, g); if (units > 0) return {good: GOODS[g], units}; }
  return null;
}

/**
 * Query. EVERY good a person has for sale, as `{good, units}`: the good of an open stall first, then the good of their own trade, then each other listed good in GOODS order; empty when they sell nothing. A stall sells every good that lies on it (main's ruling 12-30, not approved
 * by the owner): `forSale` is only the headline (the first of these), and a woodcutter who lists grain AND wood had no wood seller for anyone who wanted wood. Read-only (the people() view, `lists`); changes no sim state.
 * @param {object} w @param {{id: number, job: number}} n - the person
 * @returns {{good: string, units: number}[]}
 * @example listsOf(w, woodcutter) // [{good: "wood", units: 63}, {good: "grain", units: 12}] with both listed
 */
export function listsOf(w, n) {
  const s = stallOf(w, n.id), own = G[JOB[JOBS[n.job]]?.out], rank = g => (g === s?.g ? 0 : g === own ? 1 : 2);
  return GOODS.map((good, g) => ({good, g, units: g === s?.g ? forSaleOf(w, n).units : listed(w, n, g)})).filter(x => x.units > 0).sort((a, b) => rank(a.g) - rank(b.g)).map(({good, units}) => ({good, units})); // a stable sort keeps the GOODS order of the rest
}

/** Query. Whole units of good `g` the person has listed in their town. */
const listed = (w, n, g) => Math.floor(w.towns[n.town].claims[g].filter(c => c[0] === n.id).reduce((sum, c) => sum + c[1], 0) / Q + EPS);

/** Query. The pack of a stall (its pool in w.pools). */
const packOf = (w, s) => w.pools.find(p => p.id === s.pool);

/** Query. The living town and the living person of a command, or throws. The person must be in the town. */
function actors(w, cmd) {
  const t = w.towns[cmd.town], n = w.npcs[cmd.person];
  if (!t?.alive) fail("no living town", cmd);
  if (!n?.alive || n.town !== t.id) fail("the person is not alive in the town", cmd);
  return [t, n];
}

/**
 * Query. Who stands at the stall of listing owner `n`: the member of their household named by cmd.stander, else the owner. Throws when the stander is not alive in the town or not of the owner's household.
 * @example standerOf(w, t, ann, {stander: bob.id}) // bob, when bob and ann are one household
 */
function standerOf(w, t, n, cmd) {
  if (cmd.stander === undefined || cmd.stander === n.id) return n;
  const who = w.npcs[cmd.stander];
  if (!who?.alive || who.town !== t.id) fail("the stander is not alive in the town", cmd);
  if (!poolsOf(w, w.living.filter(m => m.alive && m.town === t.id)).of.get(n.id)?.members.includes(who)) fail("the stander is not of the household of the listing", cmd);
  return who;
}

/**
 * Command. stall_open: the keeper's whole units of `good` on the stall (their claim, minus the sub-unit remainder) leave the town's stock and claims into the stall crate, and all their coin into their pack. Mutates the town (claims, stock),
 * the person (coin), w.stalls, w.pools and the ledger. Opening again for the same good adds to the stall.
 * @param {object} cmd {kind: "stall_open", town, person, good}
 * @returns {{units: number, coin: number, ask: number}} whole units now in the crate (this call), whole coin now in the pack (this call), the keeper's ask for one unit
 * @example stallOpen(w, {kind: "stall_open", town: 0, person: 7, good: "stone"}) // {units: 4, coin: 12, ask: 1.2}
 */
export function stallOpen(w, cmd) {
  if (!ID.v9.stallSync) fail("switch stallSync is off", cmd);
  const [t, n] = actors(w, cmd), g = G[cmd.good];
  if (g === undefined) fail("unknown good", cmd);
  const stander = standerOf(w, t, n, cmd);
  let s = stallOf(w, n.id);
  if (s && (s.g !== g || s.town !== t.id)) fail("the person already has a stall open for another good or town", {cmd, stall: s});
  if (s && (s.stander ?? n.id) !== stander.id) fail("the stall is already stood at by someone else", {cmd, stall: s});
  const claim = t.claims[g].find(c => c[0] === n.id && c[1] > 0);
  if (!claim) fail("the person has no listing of this good on the stall", cmd);
  const ask = +sellersOf(w, t, g).find(x => x.c === claim).ask.toFixed(2), units = Math.floor((claim[1] + EPS) / Q), centi = units * Q; // the ask is the cent, as the buyer's bid is (shopsync.js goodsWantedIn): a bid and an ask that print alike compare alike
  if (!s) { s = {town: t.id, person: n.id, g, centi: 0, pool: openPool(w, {name: "pack of " + nameOf(stander) + " at the stall of " + (stander === n ? t.name : nameOf(n) + " in " + t.name), custodian: stander.id}).id, askK: claim[2]}; if (stander !== n) s.stander = stander.id; (w.stalls ??= []).push(s); } // a stander other than the lister: the crate and pack are the stander's hands, the goods and coin stay the lister's claim
  claim[1] = Math.max(0, claim[1] - centi); t.stock[g] -= centi; s.centi += centi;
  t.claims[g] = t.claims[g].filter(c => c[1] > 0);
  stallMove(w, g, centi, t, n.id, true);
  const coin = n.coin;
  if (coin > 0) poolDeposit(w, packOf(w, s), n, coin, "stall_open");
  return {units, coin, ask};
}

/**
 * Command (kernel17; design approved by kernel16, not approved by the owner). stall_put: `qty` whole units of `good` the keeper carries in his PACK (packs.js) go into the crate of his open stall for that good, so the sim's stall crate holds what the near stall crate holds (a baker's loaves baked in his house, carried to the stall). The pack loses them, the crate gains them (event stall_put, pack custody -> crate custody): nothing made or lost, and a later stall_close counts them as gone out. Throws when the person has no open stall for the good, or his pack holds less. Needs stallSync and packs. Mutates w.packs, w.stalls and the ledger.
 * @param {object} cmd {kind: "stall_put", person, good, qty (whole units)}
 * @returns {{units: number}} whole units now in the stall crate
 * @example stallPut(w, {kind: "stall_put", person: 7, good: "bread", qty: 3}) // {units: 5}: 3 loaves left his pack, the crate holds 5
 */
export function stallPut(w, cmd) {
  if (!ID.v9.stallSync) fail("switch stallSync is off", cmd);
  if (!ID.v9.packs) fail("switch packs is off", cmd);
  const n = w.npcs[cmd.person], g = G[cmd.good], q = cmd.qty * Q;
  if (!n?.alive) fail("the person is not alive", cmd);
  if (g === undefined) fail("unknown good", cmd);
  if (!whole(cmd.qty) || cmd.qty < 1) fail("qty is a whole number of units, 1 or more", cmd);
  const s = stallOf(w, n.id);
  if (!s || s.g !== g) fail("the person has no open stall for this good", cmd);
  const pack = w.packs?.[n.id];
  if ((pack?.[g] ?? 0) < q - EPS) fail("the pack holds less than that", {cmd, pack: (pack?.[g] ?? 0) / Q});
  pack[g] -= q; if (pack[g] < EPS) delete pack[g]; if (!Object.keys(pack).length) delete w.packs[n.id];
  s.centi += q;
  stallPutBooked(w, g, q, w.towns[s.town], n.id, n);
  return {units: s.centi / Q};
}

/**
 * Command (kernel18; main's ruling, not approved by the owner; bread1). stall_take: the inverse of stall_put. `qty` whole units of `good` leave the crate of the keeper's open stall into his PACK (event stall_take, crate custody -> pack custody): a baker eats or carries one of HIS OWN loaves from his own stall crate instead of buying bread elsewhere. Nothing made or lost. The stall stays open. Throws with no open stall for the good, a crate that holds less, a bad qty, or a switch off. Needs stallSync and packs. Mutates w.packs, w.stalls and the ledger.
 * @param {object} cmd {kind: "stall_take", person, good, qty (whole units)}
 * @returns {{units: number}} whole units now in the stall crate
 * @example stallTake(w, {kind: "stall_take", person: 7, good: "bread", qty: 1}) // {units: 4}: 1 loaf left the crate into his pack, the crate holds 4
 */
export function stallTake(w, cmd) {
  if (!ID.v9.stallSync) fail("switch stallSync is off", cmd);
  if (!ID.v9.packs) fail("switch packs is off", cmd);
  const n = w.npcs[cmd.person], g = G[cmd.good], q = cmd.qty * Q;
  if (!n?.alive) fail("the person is not alive", cmd);
  if (g === undefined) fail("unknown good", cmd);
  if (!whole(cmd.qty) || cmd.qty < 1) fail("qty is a whole number of units, 1 or more", cmd);
  const s = stallOf(w, n.id);
  if (!s || s.g !== g) fail("the person has no open stall for this good", cmd);
  if (s.centi < q - EPS) fail("the stall crate holds less than that", {cmd, crate: s.centi / Q});
  s.centi -= q;
  const pack = ((w.packs ??= {})[n.id] ??= {});
  pack[g] = (pack[g] ?? 0) + q;
  stallTakeBooked(w, g, q, w.towns[s.town], n.id, n);
  return {units: s.centi / Q};
}

/**
 * Command (kernel18; main's ruling, not approved by the owner; bread1). take_back: `qty` whole units of the person's OWN listing of `good` (his claim on the town's stall, not an open stall's crate) go back into his store (the near form of the far rule helpTakeBack, help.js takeBackListed): a baker who lists his wheat can then pick it up from his store. Nothing made or lost (event withdraw, listing -> store). Throws when his listing holds less than that, or on a bad qty. Needs packs. Mutates the town's claims and stock, his store and the ledger.
 * @param {object} cmd {kind: "take_back", person, good, qty (whole units)}
 * @returns {{units: number}} whole units his store holds now
 * @example takeBack(w, {kind: "take_back", person: 465, good: "grain", qty: 6}) // {units: 6.02}: 6 wheat left his listing for his store
 */
export function takeBack(w, cmd) {
  if (!ID.v9.packs) fail("switch packs is off", cmd);
  const n = w.npcs[cmd.person], g = G[cmd.good], q = cmd.qty * Q;
  if (!n?.alive || n.town < 0 || !w.towns[n.town]?.alive) fail("the person is not alive in a living town", cmd);
  if (g === undefined) fail("unknown good", cmd);
  if (!whole(cmd.qty) || cmd.qty < 1) fail("qty is a whole number of units, 1 or more", cmd);
  const t = w.towns[n.town], listed = t.claims[g].find(c => c[0] === n.id)?.[1] ?? 0;
  if (listed < q - EPS) fail("the person's listing of this good holds less than that", {cmd, listed: listed / Q});
  takeBackListed(w, t, [n], g, q);
  return {units: n.hold[g] / Q};
}

/**
 * Command. Closes (all or part of) a stall: `from` (what went into the pack) leaves the crate and pack; `units` and `coin` (what the pack holds now) come back to the sim. sold = from.units - units goes to the player's traveller; earned = coin - from.coin
 * is the player's coin, new to the sim (comes from outside; w.outside and w.ext.player fall by it). The stall is removed when its crate and pack are empty. Mutates the town, the person, w.stalls, w.pools, w.outside, w.ext, the trade books and the ledger.
 */
function closeStall(w, t, n, s, {units, coin, from, price}) { // price (centi-copper, optional): the WHOLE price of the sale when part of it stayed on a tab (tabs.js tabStallClose): the market learns it, as shopsync stall_deal does
  const g = s.g, pack = packOf(w, s);
  if (![units, coin, from?.units, from?.coin].every(whole)) fail("units and coin are whole numbers of 0 or more, with from: {units, coin}", {units, coin, from});
  if (from.units * Q > s.centi + EPS || from.coin > pack.coin) fail("from is more than the stall holds", {from, crate: s.centi / Q, pack: pack.coin});
  if (units > from.units) fail("more goods came back than went out: a stall cannot make goods", {units, from});
  const sold = from.units - units, earned = coin - from.coin;
  if (earned < 0) fail("the pack lost coin: a keeper cannot pay from the stall to nobody", {coin, from});
  if (sold > 0) stallSold(w, g, sold * Q, t, n.id);
  if (units > 0) {
    stallMove(w, g, units * Q, t, n.id, false);
    const claim = t.claims[g].find(c => c[0] === n.id);
    if (claim) claim[1] += units * Q; else t.claims[g].push([n.id, units * Q, s.askK]);
    t.stock[g] += units * Q;
  }
  s.centi -= from.units * Q;
  if (earned > 0) { poolFromOutside(w, pack, n, earned); w.ext.player = (w.ext.player || 0) - earned; }
  if (coin > 0) poolPayOut(w, pack, n, n, coin, "stall_close");
  if (sold > 0) playerLedger(w).out[g] += sold * Q;
  if (sold > 0 && (earned > 0 || price > 0)) recordDeal(w, t, g, (price ?? earned * 100) / 100 / sold, sold * Q, price === undefined ? earned : price / 100, null, n); // 100 = centi-copper in one copper (tabs.js CENTI_PER_COPPER, not imported: tabs.js imports this file)
  if (s.centi < EPS && pack.coin === 0) { w.stalls.splice(w.stalls.indexOf(s), 1); closePool(w, pack); }
  if (sold > 0) log(w, "stall_sale", t.id, [n.id], -1, nameOf(n) + " sold " + sold + " " + GOODS[g] + " at the stall of " + t.name + " to a traveller for " + earned + " coin", {good: g, qty: sold, coin: earned});
  setPrices(t);
  return {sold, earned};
}

/**
 * Command. stall_close: what is left comes back and the net sale is booked (see closeStall). For a keeper whose stall the sim already closed because they died it returns {closedByDeath: true} (the real items are the near side's); for a living
 * person with no open stall it throws.
 * @param {object} cmd {kind: "stall_close", town, person, good, units, coin, from: {units, coin}}
 * @returns {{sold: number, earned: number}|{closedByDeath: true}}
 * @example stallClose(w, {kind: "stall_close", town: 0, person: 7, good: "stone", units: 1, coin: 15, from: {units: 4, coin: 12}}) // {sold: 3, earned: 3}
 */
export function stallClose(w, cmd) {
  if (!ID.v9.stallSync) fail("switch stallSync is off", cmd);
  const s = stallOf(w, cmd.person);
  if (!s && w.npcs[cmd.person] && !w.npcs[cmd.person].alive) {
    // The sim closed the stall at its record when the keeper died. Only a close with NO sale (the pack holds what the stall opened with) can follow: a sale made before the death cannot be booked any more (the goods and the coin went to the estate at the record), so it throws.
    if (cmd.units !== cmd.from?.units || cmd.coin !== cmd.from?.coin) fail("a sale at a stall closed by its keeper's death cannot be booked: send stall_close BEFORE the death is applied", cmd);
    return {closedByDeath: true};
  }
  const [t, n] = actors(w, cmd);
  if (!s || s.town !== t.id || s.g !== G[cmd.good]) fail("no such stall is open", cmd);
  return closeStall(w, t, n, s, cmd);
}

/** The near side's settle step (see setStallSettle), or null. */
let settleHook = null;

/**
 * Command. Registers the near side's settle step: a function (person, {units, coin, town, good}) -> {units, coin} that the sim calls SYNCHRONOUSLY, before a keeper's death is applied, with what the sim recorded for the open stall; it returns what the keeper's pack really holds
 * (the near side counts the pack). The stall is then closed on those numbers, so a sale made before the death is booked exactly once. Without one, the stall closes at the sim's record (no sale). Pass null to remove it.
 * @example setStallSettle((person, rec) => ({units: rec.units - 3, coin: rec.coin + 9})) // the pack sold 3 for 9 coin
 */
export function setStallSettle(fn) { settleHook = fn; }

/**
 * Command. Called by sim.js kill before the person dies: closes their open stall (all goods back to their listing, all coin back to their purse) on what the near side's settle step says the pack holds, else at what the sim recorded (no sale), so the estate rule then runs on both.
 * Throws when the settle step returns more goods than went out or less coin than went in. No-op without an open stall.
 * @example closeStallOf(w, keeper) // keeper.coin += what was in the pack; the claim on the stall is whole again
 */
export function closeStallOf(w, n) {
  for (const s of (w.stalls ?? []).filter(x => x.person === n.id || x.stander === n.id)) { // the stall they list, and any stall they stand at for a household member
    const lister = w.npcs[s.person], rec = {units: s.centi / Q, coin: packOf(w, s).coin}, real = settleHook ? settleHook(n, {...rec, town: s.town, good: GOODS[s.g]}) : rec;
    closeStall(w, w.towns[s.town], lister, s, {units: real.units, coin: real.coin, from: rec}); // the sale coin and the unsold goods go to the lister, whoever stood there
  }
}
