// Frontier v8 market (stage (a) of the owner-approved market programme, 2026-12-29). World fact only: a producer owns what they make (it goes to their household's store, goods.js) and
// puts what the household does not need on their town's stall; whoever takes goods from the stall pays the owners, coin going from buyer to seller. The town's store (t.stock) is the stall:
// t.claims[g] lists who owns how much of it ([person id, centi-units]); what no person claims is the town's own (caravan cargo brought in, the founding gift) and its coin goes to the treasury.
// A buyer takes from all owners pro rata, so a short supply is shared and nobody sells first because of their id. The asking price is the town's price times t.askK[g], which rises when buyers
// asked for more than was sold and falls when the store holds more than the town wants. The responses (haggling, shops, hoarding, selling elsewhere) are not here.
// The treasury still pays for the common projects and keeps its other flows (stages (b) to (g) of the plan change that). Switch: ID.market.on (off worlds have none of these fields, so their digest is the old one).
// Every number is in ID.market (invented, not approved by owner).
import {ID, GOODS, JOBS, Q} from "./data.js";
import {heldOf, drawHeld} from "./goods.js";

const M = ID.market;

/** Command. Gives a town its stall books when the switch is on (OFF: nothing is added). @example const t = {}; startMarket(t); t.askK.length === GOODS.length // true (switch on) */
export function startMarket(t) {
  if (!M.on) return;
  t.claims = GOODS.map(() => []); t.askK = GOODS.map(() => 1); t.soldToday = GOODS.map(() => 0); t.carry = GOODS.map(() => 0);
  t.sales = {coin: 0, byJob: JOBS.map(() => 0)}; // coin paid by buyers to sellers (all, and by the seller's trade), for the measurements; never read by the sim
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

/**
 * Pure function. The share of what buyers ask for that a short supply can give: 1 when there is enough, else supply over demand (every buyer gets the same share of what they asked).
 * @example fairShare(40, 100) // 0.4
 * @example fairShare(300, 100) // 1
 * @example fairShare(5, 0) // 1
 */
export function fairShare(supply, demand) { return demand <= 0 ? 1 : Math.max(0, Math.min(1, supply / demand)); }

/** Pure function. Centi-units of good g that people own on the stall (the rest of the store is the town's). @example claimedOf({claims: [[[1, 30], [2, 20]]]}, 0) // 50 */
export function claimedOf(t, g) { let q = 0; for (const c of t.claims[g]) q += c[1]; return q; }

/**
 * Command. Person n puts q centi-units of good g, already added to the town's store, on the stall as theirs (their claim grows).
 * @example const t = {claims: [[]]}; listFor(t, {id: 7}, 0, 300); t.claims[0] // [[7, 300]]
 */
export function listFor(t, n, g, q) {
  if (q <= 0) return;
  const mine = t.claims[g].find(c => c[0] === n.id);
  if (mine) mine[1] += q; else t.claims[g].push([n.id, q]);
}

/**
 * Command. Takes back everything person n has on the stall of town t into their own store (they die or leave town); the goods leave the town's store.
 * @example const t = {claims: [[[7, 300]]], stock: [500]}, n = {id: 7, hold: [0]}; withdraw(t, n); [t.stock[0], n.hold[0], t.claims[0].length] // [200, 300, 0]
 */
export function withdraw(t, n) {
  for (let g = 0; g < GOODS.length; g++) {
    const i = t.claims[g].findIndex(c => c[0] === n.id);
    if (i < 0) continue;
    const q = t.claims[g][i][1];
    t.claims[g].splice(i, 1);
    t.stock[g] -= q; n.hold[g] += q;
  }
}

/**
 * Command. The town's store has just lost q centi-units of good g (spoiled, blighted, given away): owners lose the same share of theirs, so what the town had of its own loses its share too.
 * @example const t = {claims: [[[1, 60], [2, 40]]], stock: [100]}; t.stock[0] -= 50; lose(t, 0, 50); t.claims[0] // [[1, 30], [2, 20]]
 */
export function lose(t, g, q) {
  if (q <= 0) return;
  const before = t.stock[g] + q;
  for (const c of t.claims[g]) c[1] = Math.floor(c[1] * (before - q) / before);
  t.claims[g] = t.claims[g].filter(c => c[1] > 0);
}

/**
 * Command. A sale: `got` centi-units of good g have just left the town's store (t.stock already lowered) and the buyer paid `coin` (already taken from them). Owners sold pro rata to what they
 * had on the stall (the rounding units go one each from a starting place that moves with the day), the town's own share sold its part. Coin is split by units sold: owners get theirs, the
 * treasury the town's part and the rounding. Throws when the stall books say more is owned than the store held (a missed site in sim.js) or an owner is dead.
 * @param {object} w - world (the day, the people) @param {object} t - town @param {number} g - good index @param {number} got - centi-units sold @param {number} coin - coin paid, a whole number
 * @example // stall: Ann 60, Bo 40 of 150 in store (50 are the town's); a buyer takes 50 for 10 coin: Ann sold 20 and gets 4, Bo sold 13 and gets 2 (rounded down), the town's 17 units and the rest get 4
 */
export function settle(w, t, g, got, coin) {
  if (coin < 0) throw new Error("frontier v8 market: a sale in " + t.name + " paid " + coin + " coin (a buyer spent coin they did not have)");
  if (got <= 0) { t.treasury += coin; return; }
  const book = t.claims[g], S = t.stock[g] + got, C = claimedOf(t, g);
  if (C > S) throw new Error("frontier v8 market: " + t.name + " has " + C + " of " + GOODS[g] + " on the stall and only " + S + " in the store");
  const sold = book.map(c => Math.floor(got * c[1] / S));
  let rest = got - Math.floor(got * (S - C) / S) - sold.reduce((a, b) => a + b, 0); // rounding units the owners sell too, one each
  for (let k = 0; k < book.length && rest > 0; k++) { const i = (k + w.day) % book.length; if (book[i][1] > sold[i]) { sold[i]++; rest--; } }
  let paid = 0;
  book.forEach((c, i) => {
    if (!sold[i]) return;
    const p = w.npcs[c[0]], share = Math.floor(coin * sold[i] / got);
    if (!p.alive) throw new Error("frontier v8 market: the dead person " + p.id + " still has " + GOODS[g] + " on the stall of " + t.name);
    p.coin += share; paid += share; c[1] -= sold[i];
    t.sales.coin += share; t.sales.byJob[p.job] += share;
  });
  t.treasury += coin - paid;
  t.soldToday[g] += got;
  if (book.some(c => c[1] <= 0)) t.claims[g] = book.filter(c => c[1] > 0);
}

/**
 * Command. A town's sale to a buyer who already paid: with the market on the owners are paid (settle), with it off the coin goes to the treasury as before.
 * @example payTown(w, t, G.grain, 200, 4) // off: t.treasury += 4
 */
export function payTown(w, t, g, got, coin) {
  if (M.on) settle(w, t, g, got, coin); else t.treasury += coin;
}

/**
 * Command. A basket of goods the buyer took (got[g] centi-units each, at price[g]) is paid with `coin` in all: the coin is split by value, the rounding to the largest part, and each
 * good settles on its own. Used when one purchase (a month's meals) took several goods and the buyer could pay only part.
 * @example payBasket(w, t, [200, 100, 0], [2, 4, 3], 5) // grain worth 4, fish worth 4: 2 coin each, and the rounding coin to the first largest (grain gets 3, fish 2)
 */
export function payBasket(w, t, got, price, coin) {
  const value = got.map((q, g) => (q > 0 ? q / Q * price[g] : 0)), worth = value.reduce((a, b) => a + b, 0), weight = worth > 0 ? value : got, total = weight.reduce((a, b) => a + b, 0);
  if (total <= 0) { if (coin !== 0) throw new Error("frontier v8 market: " + coin + " coin paid for nothing in " + t.name); return; }
  const part = weight.map(v => Math.floor(coin * v / total));
  part[weight.indexOf(Math.max(...weight))] += coin - part.reduce((a, b) => a + b, 0);
  part.forEach((c, g) => { if (got[g] > 0) settle(w, t, g, got[g], c); });
}

/**
 * Command. The treasury buys up to q centi-units of good g for the town's common use (project materials, tools worn, paper, fireworks): it buys only what it can pay for and pays the price
 * (a coin carry keeps tiny buys from costing a whole coin each). Returns the centi-units bought. `take(w, t, g, q)` is sim.js's: it lowers the store and books the ledger and today's use.
 */
export function buyCommon(w, t, g, q, take) {
  const afford = Math.floor(t.treasury / Math.max(1e-6, t.price[g]) * Q);
  const got = take(w, t, g, Math.min(q, afford));
  if (got <= 0) return 0;
  const owed = got / Q * t.price[g] + t.carry[g], coin = Math.min(t.treasury, Math.floor(owed));
  t.carry[g] = owed - coin; t.treasury -= coin;
  settle(w, t, g, got, coin);
  return got;
}

/**
 * Command. A maker gets the inputs for up to q centi-units of output (inputs: [good, units per unit of output] pairs): from their household's store first, then from the stall at the town's
 * price with their own coin, never more than short[g] of what they asked of the stall (fairShare: a short good is shared) and never more than their coin buys. The inputs for what can be made
 * are taken and paid for. Returns the centi-units of output made possible (0: some input cannot be had). `take(w, t, g, q)` is sim.js's.
 * @param {object[]} members the maker's household (goods.js pool members) @param {number[]} short per good: the share of their stall request a buyer gets today
 */
export function gather(w, t, n, members, inputs, q, short, take) {
  const lines = qq => inputs.map(([g, r]) => { const need = qq * r, home = Math.min(heldOf(members, g), need); return {g, home, stall: Math.min(need - home, t.stock[g])}; });
  let fit = q;
  for (const [g, r] of inputs) { // what the household and the stall's share of the request can give
    const home = heldOf(members, g), ask = Math.max(0, q * r - home), allowed = Math.min(Math.ceil(ask * short[g]), t.stock[g]);
    fit = Math.min(fit, Math.floor((Math.min(home, q * r) + allowed) / r));
  }
  const cost = qq => lines(qq).reduce((s, p) => s + p.stall / Q * t.price[p.g], 0);
  if (fit > 0 && cost(fit) > n.coin) { // the most the coin they have buys (the cost only grows with the output: bisect)
    let lo = 0, hi = fit;
    while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (cost(mid) <= n.coin) lo = mid; else hi = mid - 1; }
    fit = lo;
  }
  if (fit <= 0) return 0;
  for (const p of lines(fit)) {
    const own = drawHeld(members, p.g, p.home); w.ledger.used[p.g] += own; t.usedToday[p.g] += own; // the household's own inputs are used up like any other
    const got = take(w, t, p.g, p.stall), coin = Math.min(n.coin, Math.ceil(got / Q * t.price[p.g]));
    n.coin -= coin; settle(w, t, p.g, got, coin);
  }
  return fit;
}

/**
 * Command. One day's move of the asking price of good g in town t: up by ID.market.askStep when the store is sold out and buyers asked for more than was sold, down by it when the store holds more than `cover` (what
 * the town wants in store, units); then it gives back askRevert of its distance from 1.
 * @example const t = {askK: [1], askedToday: [200], soldToday: [100], stock: [0]}; askMove(t, 0, 10); t.askK[0] // 1.0196 (sold out, asked 2, sold 1: up 2%, then 2% of the gap back)
 */
export function askMove(t, g, cover) {
  const k = t.askK[g];
  const next = t.stock[g] <= 0 && t.askedToday[g] > t.soldToday[g] ? k * (1 + M.askStep) : t.stock[g] / Q > cover ? k / (1 + M.askStep) : k;
  t.askK[g] = next + M.askRevert * (1 - next);
}
