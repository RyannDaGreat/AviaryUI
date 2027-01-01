// Frontier v9 stall books. The town's store (t.stock) is the stall: t.claims[g] lists who owns how much of it, one listing per owner and good: [person id, centi-units, askK] (askK: the multiplier on the owner's cost that is their ask, economy.js).
// Everything on the stall is owned by a person (what the founders held, a trader's cargo, what a maker did not keep): there is no "town's own" share, no treasury, no levy. Sales are deals between two people (economy.js runMarket).
// v8's stall paid every owner pro rata at one price; v9 keeps only the books and the small pure helpers the rest of the sim shares.
import {ID, GOODS, GOOD, Q} from "./data.js";
import {startBooks} from "./economy.js";
import {giveGoods} from "./hold.js";
import * as led from "./ledger.js";

/** Measurement books by town (goods flows: food in meals). Never saved, never read by the sim, so they cannot change a world or its digest. */
const BOOKS = new WeakMap();

/** Query. The measurement books of a town ({} if nothing was booked). @example booksOf({}) // {} */
export function booksOf(t) { return BOOKS.get(t) || {}; }

/**
 * Command (measurement only). Adds v to the town's measurement book `key`.
 * @example const t = {}; book(t, "deals", 1); book(t, "deals", 1); booksOf(t).deals // 2
 */
export function book(t, key, v) { const b = BOOKS.get(t) || BOOKS.set(t, {}).get(t); b[key] = (b[key] || 0) + v; }

/**
 * Command (measurement only). Books q centi-units of good g as meals into the town's measurement book `key` (food only; other goods and zero are ignored).
 * @example const t = {}; bookMeals(t, "kept", 2, 100); booksOf(t).kept // 2.5 (a bread loaf is 2.5 meals; GOODS[2] is bread)
 */
export function bookMeals(t, key, g, q) { const food = GOOD[GOODS[g]].food; if (food && q) book(t, key, q / Q * food); }

/** Command. Gives a new town its stall books and its market books. @example const t = {}; startMarket(t); t.claims.length === GOODS.length // true */
export function startMarket(t) {
  t.claims = GOODS.map(() => []); t.askK = GOODS.map(() => 1);
  t.flow = {}; // coin flowing between people by cause, per town, for the measurements; never read by the sim
  startBooks(t);
}

/**
 * Command. Books a coin flow of a town (measurement only, never read by the sim). Does nothing for a town with no books.
 * @example const t = {flow: {}}; bookFlow(t, "wages", -5); bookFlow(t, "wages", -2); t.flow.wages // -7
 */
export function bookFlow(t, key, coin) { if (t.flow) t.flow[key] = (t.flow[key] || 0) + coin; }

/**
 * Pure function. `amount` split into `parts` whole-number shares that differ by at most 1: everyone gets the floor, and the rounding units go one each to the parts after `start` (wrapping).
 * @example splitEqual(10, 4, 0) // [3, 3, 2, 2]
 * @example splitEqual(10, 4, 1) // [2, 3, 3, 2]
 */
export function splitEqual(amount, parts, start) {
  if (parts <= 0) throw new Error("frontier v9 market: cannot split " + amount + " among " + parts + " parts");
  const base = Math.floor(amount / parts), extra = amount - base * parts;
  return Array.from({length: parts}, (_, i) => base + ((i - (start % parts) + parts) % parts < extra ? 1 : 0));
}

/**
 * Pure function. How a founding endowment of `total` is shared among founding households of `sizes` people each: equal per person (a household gets floor(total x size / people), the rounding goes one each to the first households).
 * @example endowShares(100, [3, 1, 1]) // [60, 20, 20]
 * @example endowShares(10, [1, 1, 1]) // [4, 3, 3]
 */
export function endowShares(total, sizes) {
  const people = sizes.reduce((s, x) => s + x, 0);
  if (people <= 0) throw new Error("frontier v9 market: an endowment of " + total + " has no founders");
  const out = sizes.map(z => Math.floor(total * z / people));
  let rest = total - out.reduce((s, x) => s + x, 0);
  for (let i = 0; rest > 0; i = (i + 1) % out.length, rest--) out[i]++;
  return out;
}

/**
 * Pure function. The people of `list` in an order that starts one place further each day, so nobody always goes first when a good runs out.
 * @example rotated([1, 2, 3, 4], 1) // [2, 3, 4, 1]
 * @example rotated([1, 2, 3, 4], 6) // [3, 4, 1, 2]
 */
export function rotated(list, day) {
  if (list.length < 2) return list;
  const k = day % list.length;
  return list.slice(k).concat(list.slice(0, k));
}

/** Pure function. Centi-units of good g that people own on the stall. @example claimedOf({claims: [[[1, 30, 1], [2, 20, 1]]]}, 0) // 50 */
export function claimedOf(t, g) { let q = 0; for (const c of t.claims[g]) q += c[1]; return q; }

/**
 * Command. Person n puts q centi-units of good g, already added to the town's store, on the stall as theirs (their listing grows; a new listing asks ID.v9.askStart x their cost).
 * @example const t = {claims: [[]]}; listFor(t, {id: 7}, 0, 300); t.claims[0] // [[7, 300, 1]]
 */
export function listFor(t, n, g, q) {
  if (q <= 0) return;
  const mine = t.claims[g].find(c => c[0] === n.id);
  if (mine) mine[1] += q; else t.claims[g].push([n.id, q, ID.v9.askStart]);
}

/**
 * Command. Takes back everything person n has on the stall of town t into their own store (they die or leave town); the goods leave the town's store. With `only` (a good index) just that good's listing (leaveTakeBack: he left that trade).
 * @example const t = {claims: [[[7, 300, 1]]], stock: [500]}, n = {id: 7, hold: [0]}; withdraw(t, n); [t.stock[0], n.hold[0], t.claims[0].length] // [200, 300, 0]
 */
export function withdraw(t, n, w, only = -1) {
  for (let g = 0; g < GOODS.length; g++) {
    if (only >= 0 && g !== only) continue;
    const i = t.claims[g].findIndex(c => c[0] === n.id);
    if (i < 0) continue;
    const q = t.claims[g][i][1];
    t.claims[g].splice(i, 1);
    t.stock[g] -= q; giveGoods(w, t, n, g, q, "unlist"); led.fromListing(w, "withdraw", g, q, t, n); // ledger.js: w is optional (the books need it)
  }
}

/**
 * Pure function. How much each listing loses when q of the `before` centi-units on the stall are lost: every listing loses the same share q / before of what it holds (not floored: goods are fractional, so the cuts add up
 * to q x listed / before, and the unlisted stock loses the rest; nothing is rounded away to nobody).
 * @example exactCuts(50, 100, [60, 40]) // [30, 20]
 * @example exactCuts(10, 100, [7, 3]) // [0.7, 0.3] (the other 9 fall on the unlisted stock)
 */
export function exactCuts(q, before, amounts) {
  return amounts.map(a => a * q / before);
}

/**
 * Command. The town's store has just lost q centi-units of good g (spoiled, worn): owners lose the same share of theirs.
 * @example const t = {claims: [[[1, 60, 1], [2, 40, 1]]], stock: [100]}; t.stock[0] -= 50; lose(t, 0, 50); t.claims[0] // [[1, 30, 1], [2, 20, 1]]
 */
export function lose(t, g, q, w, sink = "spoiled") {
  if (q <= 0) return;
  const before = t.stock[g] + q;
  const cut = ID.v9.exactLoss.on ? exactCuts(q, before, t.claims[g].map(c => c[1])) : t.claims[g].map(c => { const was = c[1]; c[1] = Math.floor(c[1] * (before - q) / before); return was - c[1]; });
  if (ID.v9.exactLoss.on) t.claims[g].forEach((c, i) => { c[1] -= cut[i]; });
  led.listingsLose(w, sink, g, q, t, t.claims[g], cut); // ledger.js: each owner's share of the loss (the floor above can cut a little more than q in all: that rest leaves the listing and lies on the ground)
  t.claims[g] = t.claims[g].filter(c => c[1] > 0);
}

/**
 * Pure function. `coin` split among parts in proportion to `weights` as whole numbers that add up to `coin`: each part gets the floor of its exact share, and the coins left over go one each to the parts with the
 * biggest fractions (ties: the part nearest after `start`, wrapping). Throws when the weights are all 0.
 * @example splitCoin(10, [20, 13, 17], 0) // [4, 3, 3] (exact 4, 2.6, 3.4)
 * @example splitCoin(5, [0, 3], 0) // [0, 5]
 */
export function splitCoin(coin, weights, start) {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) throw new Error("frontier v9 market: " + coin + " coin to split among weights " + weights);
  const out = weights.map(x => Math.floor(coin * x / total));
  let rest = coin - out.reduce((a, b) => a + b, 0);
  if (rest === 0) return out;
  const n = weights.length, frac = weights.map((x, i) => coin * x / total - out[i]);
  const order = weights.map((_, i) => i).sort((a, b) => frac[b] - frac[a] || ((a - start % n + n) % n) - ((b - start % n + n) % n));
  for (const i of order) { if (rest-- <= 0) break; out[i]++; }
  return out;
}
