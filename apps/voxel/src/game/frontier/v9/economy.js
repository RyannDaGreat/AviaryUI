// Frontier v9 economy: payments between people, prices as deals, and the daily market of a town. No central payer: nobody here is "the town".
//   PAYMENTS: every coin that moves from one person to another goes through payOut (it throws when the payer lacks the coin) and ends up as an event "paid" between two named people (payer, payee, what, coin, town, day).
//     A day's payments of one payer to one payee for one thing are one event (they are summed, deals counts them), so a month of meals is not a thousand events. flushPayments writes them at the end of the day.
//   PRICE: a deal between one buyer and one seller at the midpoint of the buyer's bid and the seller's ask. A town's price of a good is the price of its LAST deal (priceOf: null while it never had one; t.price shows the seed belief until then).
//   ASK (seller): what the good cost its maker (the inputs they bought and their own time at what else they could do with it: dayValue) x askK; askK rises when the listing sold out and falls when nothing sold, with no floor, so a good nobody bids for goes for nothing.
//   BID (buyer): food from need (how empty the larder is, how hungry its members are) and the cheapest meal they believe is on offer (the alternative); a maker's input from what the output is believed to fetch less other inputs and their own time; comforts and
//     upkeep from what they believe the good costs; never more than the coin they hold (a bid is capped by coin). Beliefs about prices move with the deals a person makes and the town's last price.
//   THE DAILY MARKET (runMarket): one auction per town per good, goods in order of price per meal for food; buyers go highest bid first and sellers lowest ask first, ties by an order that starts one place further each day (nobody wins by id).
// Switch: none (v9 always runs it). Every number is in ID.v9 (invented, NOT approved by owner).
import {ID, G, GOODS, GOOD, FOODS, J, JOB, JOBS, Q, MIND, ADULT_AGE, COMFORT_BUFFER, HOUSEHOLD_UPKEEP, HOUSEHOLD_GOODS, COMFORT_SPEND, BREAD_TASTE} from "./data.js";
import {heldOf, heldMeals} from "./goods.js";
import {rotated, bookFlow, bookMeals, book, splitCoin} from "./market.js";
import {log, nameOf, skillF} from "./sim.js";
import {output} from "./econ.js";
import {dayValue} from "./hire.js";
import {baseOf} from "./rates.js";
import {projectOrders} from "./commons.js";
import {savingGoal, comfortCoin} from "./mind.js";
import {ageOf} from "./world.js";

const E = ID.v9;

// ---------------------------------------------------------------- small pure helpers

/** Pure function. The price of a deal: halfway between what the buyer would pay and what the seller asks. @example midpoint(4, 2) // 3 @example midpoint(1.5, 0) // 0.75 */
export const midpoint = (bid, ask) => (bid + ask) / 2;

/** Pure function. Whole coin for q centi-units at `price` per unit (rounded to the nearest coin; a deal can round to nothing). @example coinFor(250, 3) // 8 (2.5 units at 3) @example coinFor(10, 2) // 0 */
export const coinFor = (q, price) => Math.round(q / Q * price);

/**
 * Pure function. `coin` shared among parts in proportion to their weights, no part paying more than its cap (whole coin; the total is min(coin, all caps)). Parts that hit their cap pay it and the rest is shared among the others.
 * @param {number} coin whole coin to raise @param {Array<{weight: number, cap: number}>} parts weight >= 0, cap >= 0 (whole coin)
 * @returns {number[]} what each part pays
 * @example splitCapped(10, [{weight: 1, cap: 100}, {weight: 1, cap: 3}]) // [7, 3]
 * @example splitCapped(10, [{weight: 2, cap: 100}, {weight: 1, cap: 100}]) // [7, 3]
 * @example splitCapped(10, [{weight: 1, cap: 2}, {weight: 1, cap: 2}]) // [2, 2] (they can raise only 4)
 */
export function splitCapped(coin, parts) {
  const out = parts.map(() => 0);
  let rest = Math.min(coin, parts.reduce((s, p) => s + (p.weight > 0 ? p.cap : 0), 0)), live = parts.map((p, i) => i).filter(i => parts[i].weight > 0 && parts[i].cap > 0);
  while (rest > 0 && live.length) {
    const share = splitCoin(rest, live.map(i => parts[i].weight), 0), over = live.filter((i, k) => share[k] > parts[i].cap - out[i]);
    if (!over.length) { live.forEach((i, k) => { out[i] += share[k]; }); break; }
    for (const i of over) { rest -= parts[i].cap - out[i]; out[i] = parts[i].cap; }
    live = live.filter(i => !over.includes(i));
  }
  return out;
}

// ---------------------------------------------------------------- payments

/** The day's payment rows by world (a payment is summed into the row of its payer, payee, thing and town). Transient: flushPayments empties it at the end of every day, so it is never saved or hashed. */
const ROWS = new WeakMap();
/** What a payment is called when it is not pay for work or goods (it does not count as the payee's income). */
const NOT_PAY = new Set(["gift", "loan", "repay", "start", "credit"]);

/**
 * Command. `payer` pays `payee` coin (a whole number, 0 or more) for `what` in town `town` (-1: on the road): the coin moves and the payment is booked (the day's event, the town's coin-flow books). Throws when the coin is not
 * a whole number, the payer is the payee, or the payer does not hold it (nobody spends coin they do not have).
 * @param {object} w world @param {object} payer person @param {object} payee person @param {string} what a short word: food, input, material, wage_builder, wage_guard, scribe, ticket, hire, gift, loan, repay, cargo, tool, comfort, upkeep, festival...
 * @param {number} units centi-units of a good that went the other way (0: a service or a gift)
 * @example payOut(w, ann, bo, 6, "food", 0, 300) // ann.coin -= 6, bo.coin += 6, and "Ann Reed paid Bo Hale 6 coin for food" is one event at the day's end
 */
export function payOut(w, payer, payee, coin, what, town, units = 0) {
  if (!Number.isInteger(coin) || coin < 0) throw new Error("frontier v9: " + nameOf(payer) + " paid " + coin + " coin for " + what + " (coin is a whole number, 0 or more)");
  if (payer === payee) throw new Error("frontier v9: " + nameOf(payer) + " paid themselves for " + what);
  if (payer.coin < coin) throw new Error("frontier v9: " + nameOf(payer) + " paid " + coin + " coin for " + what + " and holds " + payer.coin);
  payer.coin -= coin; payee.coin += coin; if (!NOT_PAY.has(what)) payee.inc = (payee.inc || 0) + coin; // earnings are what work and goods brought in, not a gift, a loan or its repayment
  const rows = ROWS.get(w) || ROWS.set(w, new Map()).get(w), key = payer.id + "|" + payee.id + "|" + what + "|" + town;
  const row = rows.get(key);
  if (row) { row.coin += coin; row.units += units; row.deals++; } else rows.set(key, {payer, payee, what, town, coin, units, deals: 1});
  if (town >= 0 && w.towns[town]) bookFlow(w.towns[town], "paid_" + what, coin);
}

/** Command. Writes the day's payments as events (kind "paid": actors [payer, payee], data {payer, payee, what, coin, units, deals, town}) and clears them. Returns how many events. */
export function flushPayments(w) {
  const rows = ROWS.get(w);
  if (!rows || !rows.size) return 0;
  let k = 0;
  for (const r of rows.values()) {
    log(w, "paid", r.town, [r.payer.id, r.payee.id], -1, nameOf(r.payer) + " paid " + nameOf(r.payee) + " " + r.coin + " coin for " + r.what + (r.deals > 1 ? " (" + r.deals + " deals)" : ""), {payer: r.payer.id, payee: r.payee.id, what: r.what, coin: r.coin, units: r.units / Q, deals: r.deals, town: r.town});
    k++;
  }
  rows.clear();
  return k;
}

/**
 * Command. `person` pays out of their household: the adults of `payers` give in order, the richest first, each only what they hold, until `coin` is paid; the goods side is the caller's. Returns the coin paid (all of it or what they hold).
 * Every adult's gift is its own payment to `payee`.
 */
export function payFromAdults(w, payers, payee, coin, what, town, units = 0) {
  let left = coin, paid = 0;
  const order = payers.filter(p => p !== payee).slice().sort((a, b) => b.coin - a.coin || a.id - b.id);
  for (const p of order) {
    const c = Math.min(left, p.coin);
    if (c <= 0 && left > 0 && paid > 0) break;
    payOut(w, p, payee, c, what, town, paid === 0 ? units : 0);
    paid += c; left -= c;
    if (left <= 0) break;
  }
  return paid;
}

/** Pure function. Coin the adults of a household hold together. @example coinOf([{coin: 4}, {coin: 9}]) // 13 */
export const coinOf = payers => payers.reduce((s, p) => s + p.coin, 0);

/** Command. Coin crosses the frontier: out (a dead person's estate nobody inherits, festival money with no host...) adds to the world's outside account, in subtracts. Money stays constant: moneyOf counts w.outside. Booked in w.ext by `why`. */
export function toOutside(w, coin, why) {
  if (!Number.isInteger(coin) || coin < 0) throw new Error("frontier v9: " + coin + " coin to the outside account for " + why);
  w.outside += coin; w.ext[why] = (w.ext[why] || 0) + coin;
}

// ---------------------------------------------------------------- prices

/** Query. The price of a good in a town: the price of its last deal, or null while the town has never had one. @example priceOf({trade: [{price: 2.5}]}, 0) // 2.5 @example priceOf({trade: [null]}, 0) // null */
export const priceOf = (t, g) => (t.trade[g] ? t.trade[g].price : null);

/** Command. After a day's deals t.price (the number the rest of the sim reads) is the last deal's price, or the good's seed belief while the town never had one. */
export function setPrices(t) { for (let g = 0; g < GOODS.length; g++) t.price[g] = priceOf(t, g) ?? GOOD[GOODS[g]].seed; }

/** Pure function. What a person believes one unit of good g fetches: their own belief (moved by their deals), seeded from the good's table row. */
export const believed = (n, g) => n.pb[g];

/** Command. A person's belief about good g moves toward a price they saw by `rate`. */
function learnPrice(n, g, price, rate) { n.pb[g] += rate * (price - n.pb[g]); }

/**
 * Command. One deal in town t: the last price, the day's volume and value (market books, never read by the sim except priceOf), and both people's price beliefs.
 * @param {number} qty centi-units @param {number} price coin per unit @param {number} coin coin paid
 */
export function recordDeal(w, t, g, price, qty, coin, buyer, seller) {
  const m = t.mk;
  t.trade[g] = {price, day: w.day};
  m.units[g] += qty; m.value[g] += coin; m.deals[g]++;
  if (m.lastDay[g] !== w.day) { m.lastDay[g] = w.day; m.tradeDays[g]++; }
  if (buyer) learnPrice(buyer, g, price, E.beliefRate);
  if (seller) learnPrice(seller, g, price, E.beliefRate);
}

// ---------------------------------------------------------------- asks (sellers)

/** Query. What one unit of good g cost person n to have: what it cost them to make (their unit cost, kept by noteMade) or to buy it for resale, else what they believe it fetches. */
export const refCost = (n, g) => (n.cost[g] === null || n.cost[g] === undefined ? n.pb[g] : n.cost[g]);

/**
 * Pure function. A listing's ask per unit: its reference cost x askK, never below 0, to the cent (a cost that has fallen under half a cent is nothing).
 * @example askPrice(2, 1) // 2 @example askPrice(2, 0.5) // 1 @example askPrice(2, 0.002) // 0
 */
export const askPrice = (cost, askK) => Math.max(0, Math.round(cost * askK * 100) / 100);

/**
 * Command. Person n has made q centi-units of good g at a cost of `cost` coin (inputs bought plus their time): their unit cost of g moves toward it by ID.v9.costRate.
 * @example const n = {cost: [null]}; noteMade(n, 0, 200, 8); n.cost[0] // 4 (2 units cost 8)
 */
export function noteMade(n, g, q, cost) {
  if (q <= 0) return;
  const unit = cost / (q / Q);
  n.cost[g] = n.cost[g] === null || n.cost[g] === undefined ? unit : n.cost[g] + E.costRate * (unit - n.cost[g]);
}

// ---------------------------------------------------------------- bids (buyers)

/** Query. The household's adults at home paying in order (an order: the person list used by payFromAdults) for pool p: its adults. */
const payersOf = pool => pool.adults;

/** Query. The household's holder: the adult who keeps what it buys (the richest, then the lowest id); null for a household with no adult. */
function holderOf(pool) { return pool.adults.reduce((a, b) => (!a || b.coin > a.coin ? b : a), null); }

/** Pure function. Meals of food a household still wants to buy: a month of its meals for one that grows or catches its own, else its cover (months of meals), less what it holds. */
function foodNeed(pool) { return Math.max(0, (pool.grows ? 1 : pool.cover) * pool.meals - heldMeals(pool.members)); }

/** Query. A buyer's pressure on their bid: 1, or what the days their household's food order went unfilled have raised it to (ID.v9.bidAdapt; off: always 1). */
export const bidKOf = n => (ID.v9.bidAdapt ? n.bidK || 1 : 1);

/**
 * Command. A household's holder learns from today's food order (ID.v9.bidAdapt): "pricedOut" (short, and listed food was there at asks above their bid) raises their bid by bidRise, "filled" lowers it by bidFall (never below 1, the belief itself), "none" (nothing listed or no coin: a higher bid would not help) leaves it. Need adjusts the bid; nothing else does.
 * @example const n = {}; learnBid(n, "pricedOut"); n.bidK // 1.25 (with bidAdapt on and bidRise 0.25)
 */
export function learnBid(n, outcome) {
  if (!ID.v9.bidAdapt || outcome === "none") return;
  n.bidK = outcome === "pricedOut" ? bidKOf(n) * (1 + E.bidRise) : Math.max(1, bidKOf(n) * (1 - E.bidFall));
}

/**
 * Pure function. A household's bid for one meal: the cheapest meal it believes is on offer (the alternative to any one food) x (1 + urgency x how empty its larder is + hungerPremium x its hungriest member's hunger).
 * @param {number} cheapest believed coin per meal of the cheapest food @param {number} emptiness 0 (a month of meals in store) .. 1 (none) @param {number} hunger 0..1
 * @example mealBid(2, 0, 0) // 2 (a full larder pays what it believes meals cost)
 * @example mealBid(2, 1, 0.5) // 6 (an empty larder and a hungry member: 2 x (1 + 1 + 2 x 0.5))
 */
export function mealBid(cheapest, emptiness, hunger) { return cheapest * (1 + E.urgency * emptiness + E.hungerPremium * hunger); }

/**
 * Pure function. What a household can pay per meal when it is short: `share` of its coin, spread over the `gap` meals it lacks, weighted by emptiness squared (a half-full larder bids a quarter of it). 0 when it lacks nothing.
 * @param {number} coin coin the adults hold @param {number} gap meals it lacks @param {number} emptiness 0 (full larder) .. 1 (none) @param {number} share part of its coin it will spend on food
 * @example needBidPerMeal(200, 4, 1, 0.5) // 25 (200 coin, 4 meals missing, empty larder: 100 coin over 4 meals)
 * @example needBidPerMeal(200, 4, 0.5, 0.5) // 6.25
 * @example needBidPerMeal(0, 4, 1, 0.5) // 0
 */
export function needBidPerMeal(coin, gap, emptiness, share) { return gap > 0 ? share * emptiness * emptiness * coin / gap : 0; }

/**
 * Query. The buy orders of a town for good g today, one list: {payers, holder, g, q (centi, most they want), bid (coin per unit), kind, consume (the goods are used up as bought: upkeep, comforts), funders (a group of subscribers pays: common work), why}.
 * Food: households short of their cover. Wood: a household's hearth store, never above what gathering it themselves costs. Inputs: makers short of what next month's output needs (side roles and scribes too). Upkeep and comforts: adults, as v8.
 * Common work (project materials, works upkeep): commons.js projectOrders.
 */
export function ordersFor(w, t, list, pools, g, ctx) {
  const out = [], food = GOOD[GOODS[g]].food;
  if (food) {
    for (const p of pools.all) {
      const holder = holderOf(p), gap = foodNeed(p);
      if (!holder || gap <= 0) continue;
      const cheapest = Math.min(...FOODS.map(k => believed(holder, k) / GOOD[GOODS[k]].food / (k === G.bread ? BREAD_TASTE : 1)));
      const emptiness = Math.max(0, Math.min(1, 1 - heldMeals(p.members) / Math.max(1e-9, p.meals))), hunger = Math.max(...p.members.map(m => m.hunger));
      const base = mealBid(cheapest, emptiness, hunger) * bidKOf(holder), taste = food * (g === G.bread ? BREAD_TASTE : 1);
      const month = E.needBid.on ? Math.min(gap, Math.max(0, p.meals - heldMeals(p.members))) : 0; // this month's meals bid at what the household can pay; stocking up beyond the month bids the believed price (no buying the stall empty)
      const need = month > 0 ? needBidPerMeal(coinOf(payersOf(p)), month, emptiness, E.needBid.share) : 0;
      const push = (meals, meal) => out.push({payers: payersOf(p), holder, g, q: Math.ceil(meals / food * Q), bid: meal * taste, kind: "food", pool: p, why: {meals: +meals.toFixed(2), emptiness: +emptiness.toFixed(2), hunger: +hunger.toFixed(2), cheapestMeal: +cheapest.toFixed(2), needBid: +need.toFixed(2)}});
      if (month > 0) push(month, Math.max(base, need));
      if (gap - month > 0) push(gap - month, base);
    }
    return out;
  }
  if (g === G.wood) for (const p of pools.all) { // the hearth store (a household gathers its own firewood: its own time is the most it will pay)
    const holder = holderOf(p);
    if (!holder) continue;
    const lack = Math.ceil(ID.goods.coverDays * ID.goods.woodUse * p.members.length * Q) - heldOf(p.members, g);
    const gather = dayValue(holder, t) / baseOf("woodcutter"), bid = Math.min(believed(holder, g), gather);
    if (lack > 0 && bid > 0) out.push({payers: payersOf(p), holder, g, q: lack, bid, kind: "hearth", pool: p, why: {believed: +believed(holder, g).toFixed(2), gatherYourself: +gather.toFixed(2)}});
  }
  for (const n of list) { // makers' inputs for next month's output
    if (ageOf(w, n) < ADULT_AGE) continue;
    const pool = pools.of.get(n.id), holder = pool && holderOf(pool);
    if (!holder) continue;
    for (const [j, share] of [[n.job, n.side ? 1 - n.side.share : 1], ...(n.side ? [[n.side.job, n.side.share]] : [])]) {
      const spec = JOB[JOBS[j]], inputs = spec ? Object.entries(spec.inputs || {}) : [];
      const line = inputs.find(([name]) => G[name] === g);
      if (!line || j === J.idle) continue;
      const r = line[1], planned = expectedQ(w, t, ctx, n, j, share), lack = Math.ceil(planned / Q * r * Q) - heldOf(pool.members, g);
      if (lack <= 0) continue;
      const time = dayValue(n, t) * share, units = Math.max(1e-9, planned / Q);
      let bid;
      if (spec.out) { // revenue per unit made less the other inputs and their time, shared over what this input is (per unit of this input)
        const others = inputs.filter(([name]) => G[name] !== g).reduce((s, [name, rr]) => s + rr * believed(holder, G[name]), 0);
        bid = (believed(holder, G[spec.out]) - others - time / units) / r;
      } else bid = E.serviceInputShare * time / (r * share); // a service (scribe): paper is bought out of a share of the day's pay
      if (bid > 0) out.push({payers: payersOf(pool), holder, g, q: lack, bid, kind: "input", pool, person: n, why: {job: JOBS[j], plannedOut: +units.toFixed(2), believedOutput: spec.out ? +believed(holder, G[spec.out]).toFixed(2) : null, time: +time.toFixed(2)}});
    }
  }
  const name = GOODS[g];
  for (const n of list) { // upkeep and comforts of an adult, from their own coin
    if (ageOf(w, n) < ADULT_AGE) continue;
    if (name in HOUSEHOLD_UPKEEP) out.push({payers: [n], holder: n, g, q: HOUSEHOLD_UPKEEP[name] * Q, bid: believed(n, g), kind: "upkeep", consume: true, why: {believed: +believed(n, g).toFixed(2)}});
    const saving = savingGoal(n) > 0 || (ageOf(w, n) < MIND.retireAge && n.coin < ID.cushion * comfortCoin(t));
    if (name in HOUSEHOLD_GOODS && n.coin > COMFORT_BUFFER / 2 && !saving) {
      const budget = (n.coin - COMFORT_BUFFER / 2) * COMFORT_SPEND * HOUSEHOLD_GOODS[name], units = Math.floor(budget / Math.max(1e-6, believed(n, g)) * Q);
      if (units > 0) out.push({payers: [n], holder: n, g, q: units, bid: believed(n, g), kind: "comfort", consume: true, why: {budget: +budget.toFixed(2), believed: +believed(n, g).toFixed(2)}});
    }
  }
  return out.concat(projectOrders(w, t, pools, g));
}

/** Pure function. Centi-units of output person n in job j expects to make next month (a share of the day): the town's output for the hands in that job at their skill. Cached per call in ctx. */
function expectedQ(w, t, ctx, n, j, share) {
  if (!ctx.count) { ctx.count = new Map(); for (const m of ctx.list) { if (m.job !== J.idle) ctx.count.set(m.job, (ctx.count.get(m.job) || 0) + 1); if (m.side) ctx.count.set(m.side.job, (ctx.count.get(m.side.job) || 0) + m.side.share); } }
  const hands = Math.max(1, ctx.count.get(j) || 1), spec = JOB[JOBS[j]];
  if (!spec.out) return Math.round((spec.inputs && spec.inputs.paper ? 1 : 1) * Q); // a service: one day's inputs are asked for in full
  return Math.floor(output(t, j, hands) / hands * skillF(n.skill[j]) * share * n.timeShare * Q);
}

// ---------------------------------------------------------------- listings (sellers)

/** Query. The town's listings of good g as sellers: {c: the claim [person id, centi, askK], who: person, ask}, cheapest ask first, ties by a rotation that moves each day. */
export function sellersOf(w, t, g) {
  const book_ = t.claims[g].filter(c => c[1] > 0);
  return rotated(book_, w.day).map(c => ({c, who: w.npcs[c[0]], ask: askPrice(refCost(w.npcs[c[0]], g), c[2])})).sort((a, b) => a.ask - b.ask);
}

// ---------------------------------------------------------------- the daily market

/** Query. Goods in the order they are auctioned: foods first, the cheapest per meal first (a household fills its larder from the cheapest meal), then the rest in table order. */
function auctionOrder(t) {
  const mealPrice = g => t.price[g] / GOOD[GOODS[g]].food / (g === G.bread ? BREAD_TASTE : 1);
  return [...FOODS].sort((a, b) => mealPrice(a) - mealPrice(b) || a - b).concat(GOODS.map((_, g) => g).filter(g => !FOODS.includes(g)));
}

/**
 * Command. One order meets the sellers: goes down the asks from the cheapest while the ask is within its bid, each deal at the midpoint, never more than the order wants, the buyer's coin pays for, or the seller holds. A seller who is part of the buyer's household is skipped.
 * Returns the centi-units bought. Mutates the claims, the town's store, the people's coin and goods, the project (common work) and the books.
 */
function fill(w, t, o, sellers, credit) {
  let left = o.q, got = 0;
  const funders = o.funders;
  for (const s of sellers) {
    if (left <= 0) break;
    if (s.ask > o.bid) break;
    if (s.c[1] <= 0 || o.payers.includes(s.who) || (o.pool && o.pool.members.includes(s.who))) continue;
    const price = midpoint(o.bid, s.ask);
    let qty = Math.min(left, s.c[1]);
    const budget = funders ? o.budget() : coinOf(o.payers); // a bid is capped by coin
    if (price > 0) qty = Math.min(qty, Math.floor(budget / price * Q));
    const carry = funders ? 0 : (o.holder.carry[s.who.id] || 0); // coin is whole: a bill of part of a coin is carried to the next deal of the same buyer and seller (a cheap good is not free)
    let due = qty / Q * price + carry, coin = Math.floor(due);
    if (coin > budget) { qty = Math.floor(qty * budget / coin); due = qty / Q * price + carry; coin = Math.floor(due); } // the bill may not exceed the coin they hold
    if (!funders) o.holder.carry[s.who.id] = due - coin;
    if (qty <= 0) { // no coin for any: credit.js (if the seller trusts the buyer) moves goods against a promise, settles the deal itself and returns the units
      const moved = credit && !funders ? credit(w, t, o, s, price, Math.min(left, s.c[1])) : 0;
      if (moved <= 0) break;
      left -= moved; got += moved; continue;
    }
    if (coin > 0) { if (funders) o.paid(coin, s.who, qty); else payFromAdults(w, o.payers, s.who, coin, o.kind, t.id, qty); }
    if (price <= 0) t.mk.free[o.g] += qty; // the price came to nothing: the goods change hands for nothing
    s.c[1] -= qty; t.stock[o.g] -= qty; deliver(w, t, o, qty); recordDeal(w, t, o.g, price, qty, coin, o.holder, s.who);
    left -= qty; got += qty;
  }
  return got;
}

/** Command. Goods bought go where the order says: used up (upkeep, comforts: the ledger and the town's use), into a project's materials, or into the holder's own store. */
export function deliver(w, t, o, qty) {
  if (o.consume) { w.ledger.used[o.g] += qty; t.usedToday[o.g] += qty; }
  else if (o.take) o.take(qty);
  else o.holder.hold[o.g] += qty;
}

/**
 * Command. The town's daily market (call once a day, after work and before eating): one auction per good, foods first. People who deal learn the price; the town's last price per good moves; every listing's askK moves (up when it sold out,
 * down when nothing sold); the books (t.mk) say which goods found no buyer. `credit` (credit.js) is called when a buyer lacks the coin for a deal a seller would do on a promise.
 */
export function runMarket(w, t, list, pools, credit = null) {
  const ctx = {list};
  t.mk.days++;
  for (const g of auctionOrder(t)) {
    const sellers = sellersOf(w, t, g), before = new Map(sellers.map(s => [s, s.c[1]]));
    const orders = ordersFor(w, t, list, pools, g, ctx);
    for (const o of orders) t.askedToday[g] += o.q;
    if (sellers.length && !orders.length) t.mk.noBidDays[g]++;
    if (!sellers.length && orders.length) t.mk.noAskDays[g]++;
    const order = rotated(orders, w.day).sort((a, b) => b.bid - a.bid);
    let bought = 0;
    for (const o of order) { if (o.funders) o.begin(); const got = fill(w, t, o, sellers, credit); bought += got; if (o.kind === "food") learnBid(o.holder, got < o.q ? (sellers.some(x => x.c[1] > 0 && x.ask > o.bid) ? "pricedOut" : "none") : "filled"); }
    if (GOOD[GOODS[g]].food) bookMeals(t, "stallTaken", g, bought);
    for (const s of sellers) { // sellers' asks move: sold out -> up, nothing sold -> down
      const was = before.get(s);
      if (s.c[1] <= 0) s.c[2] *= 1 + E.askRise; else if (s.c[1] === was) s.c[2] *= 1 - E.askFall;
    }
    t.claims[g] = t.claims[g].filter(c => c[1] > 0);
  }
  setPrices(t);
  seeMarket(w, t, list);
}

/** Command. Everyone at home sees what the town traded today: their belief about a good moves by seeRate toward its last price. */
function seeMarket(w, t, list) {
  for (const g of Array.from(GOODS.keys())) if (t.trade[g] && t.trade[g].day === w.day) for (const n of list) learnPrice(n, g, t.trade[g].price, E.seeRate);
}

/** Command. Gives a town its market books (counts of deals; never read by the sim except priceOf and the claims). Called with the town's other books at creation. */
export function startBooks(t) {
  t.trade = GOODS.map(() => null);
  t.mk = {days: 0, unfunded: {}, serviceCoin: {}, serviceDays: {}, free: GOODS.map(() => 0), tradeDays: GOODS.map(() => 0), lastDay: GOODS.map(() => -1), units: GOODS.map(() => 0), value: GOODS.map(() => 0), deals: GOODS.map(() => 0), noBidDays: GOODS.map(() => 0), noAskDays: GOODS.map(() => 0)};
}

/**
 * Command. Trader n buys up to q centi-units of good g from the stall of town t before a trip: at the midpoint of the most they will pay per unit and each ask, until their coin or the stock runs out. Returns {q, cost}.
 * @param {number} maxPrice most they pay per unit
 */
export function buyNow(w, t, n, g, q, maxPrice) {
  const o = {payers: [n], holder: n, g, q, bid: maxPrice, kind: "cargo", consume: false}, sellers = sellersOf(w, t, g), c0 = n.coin;
  const got = fill(w, t, o, sellers, null);
  t.claims[g] = t.claims[g].filter(c => c[1] > 0);
  setPrices(t);
  return {q: got, cost: c0 - n.coin};
}

/**
 * Command. A traveller (the player, whose wallet is outside the sim) buys up to q centi-units of good g at the sellers' asks, cheapest first. Each seller is paid the coin by the frontier's outside account (w.outside goes down, w.ext.player books it).
 * Returns {q, coin}. Mutates the claims, the store, the sellers' coin and the books.
 */
export function buyForTraveller(w, t, g, q) {
  let left = q, coin = 0;
  for (const s of sellersOf(w, t, g)) {
    if (left <= 0) break;
    const qty = Math.min(left, s.c[1]), c = coinFor(qty, s.ask);
    s.c[1] -= qty; t.stock[g] -= qty; left -= qty; coin += c;
    s.who.coin += c; w.outside -= c; w.ext.player = (w.ext.player || 0) - c;
    recordDeal(w, t, g, s.ask, qty, c, null, s.who);
  }
  t.claims[g] = t.claims[g].filter(c => c[1] > 0);
  setPrices(t);
  return {q: q - left, coin};
}
