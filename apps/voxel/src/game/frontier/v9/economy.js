// Frontier v9 economy: payments between people, prices as deals, and the daily market of a town. No central payer: nobody here is "the town".
//   PAYMENTS: every coin that moves from one person to another goes through payOut (it throws when the payer lacks the coin) and ends up as an event "paid" between two named people (payer, payee, what, coin, town, day).
//     A day's payments of one payer to one payee for one thing are one event (they are summed, deals counts them), so a month of meals is not a thousand events. flushPayments writes them at the end of the day.
//   PRICE: a deal between one buyer and one seller at the midpoint of the buyer's bid and the seller's ask. A town's price of a good is the price of its LAST deal (priceOf: null while it never had one; t.price shows the seed belief until then).
//   ASK (seller): what the good cost its maker (the inputs they bought and their own time at what else they could do with it: dayValue) x askK; askK rises when the listing sold out and falls when nothing sold, with no floor, so a good nobody bids for goes for nothing.
//   BID (buyer): food from need (how empty the larder is, how hungry its members are) and the cheapest meal they believe is on offer (the alternative); a maker's input from what the output is believed to fetch less other inputs and their own time; comforts and
//     upkeep from what they believe the good costs; never more than the coin they hold (a bid is capped by coin). Beliefs about prices move with the deals a person makes and the town's last price.
//   THE DAILY MARKET (runMarket): one auction per town per good, goods in order of price per meal for food; buyers go highest bid first and sellers lowest ask first, ties by an order that starts one place further each day (nobody wins by id).
// Switch: none (v9 always runs it). Every number is in ID.v9 (invented, NOT approved by owner).
import {JOBPAY_EMA, DAYS_PER_YEAR, ID, G, GOODS, GOOD, FOODS, mealCostOf, mealsPerUnit, J, JOB, JOBS, Q, MIND, ADULT_AGE, COMFORT_BUFFER, HOUSEHOLD_UPKEEP, upkeepOf, HOUSEHOLD_GOODS, COMFORT_SPEND, BREAD_TASTE} from "./data.js";
import {heldOf, heldMeals} from "./goods.js";
import {giveGoods} from "./hold.js";
import {eatenNear} from "./packs.js";
import {HUNT} from "./hunt.js";
import {noteSold} from "./realpay.js";
import {rotated, bookFlow, bookMeals, book, splitCoin} from "./market.js";
import {log, nameOf, skillF} from "./sim.js";
import {output} from "./econ.js";
import {dayValue} from "./hire.js";
import {baseOf} from "./rates.js";
import {projectOrders} from "./commons.js";
import {savingGoal, comfortCoin} from "./mind.js";
import {ageOf} from "./world.js";
import * as led from "./ledger.js";
import {mtsLevel, mtsRatio, mtsDemand} from "./maketosales.js";
import {mtdRatio, mtdSold} from "./maketodemand.js";
import {noteStall} from "./ask.js";
import {roomTake, roomOn} from "./room.js";
import {poolOfPerson} from "./roomplace.js";
import {askWithMemo, askFallsDay} from "./askfalls.js";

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
  payer.coin -= coin; payee.coin += coin; led.pay(w, what, coin, payer, payee); if (!NOT_PAY.has(what)) payee.inc = (payee.inc || 0) + coin; // earnings are what work and goods brought in, not a gift, a loan or its repayment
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
export function toOutside(w, coin, why, from, place = from.town) {
  if (!Number.isInteger(coin) || coin < 0) throw new Error("frontier v9: " + coin + " coin to the outside account for " + why);
  if (ID.v9.coinLand) { // coinLand (econ21): the coin lies on the ground of the town where it was lost; each day one adult there finds it (sim.js findCoin)
    const t = w.towns[place];
    if (!t) throw new Error("frontier v9: coinLand: no town " + place + " for " + coin + " coin lost for " + why);
    t.coinGround = (t.coinGround || 0) + coin; t.coinGroundDay = w.day;
    led.coinLost(w, why, coin, from, t);
    return;
  }
  w.outside += coin; w.ext[why] = (w.ext[why] || 0) + coin;
  led.coinOut(w, why, coin, from); // ledger.js: `from` is the person whose coin it was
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

/** Command. A person's long-run belief of the price of g (slow: it takes years of deals to move) follows a deal's price. Not approved by owner: the rate. */
const LONG_RUN_RATE = 0.02;
function learnLongRun(n, g, price) { n.lr[g] += LONG_RUN_RATE * (price - n.lr[g]); }

/**
 * Command (switch keepValue; switch lrDealsOnly, econ14, theory19's GF1, not approved by the owner). A seller's pile did not sell today at his ask: with keepValue his long-run belief n.lr[g] follows that ask. With lrDealsOnly 1 it does not:
 * the belief learns from deals only (learnLongRun in `deal`), never from an ask that found no buyer, so the keep-value floor stops following a price nobody paid. Mutates n.lr[g] (only when keepValue is on and lrDealsOnly is off).
 * @example const n = {lr: [10]}; learnFromUnsold(n, 0, 0) // keepValue 1, lrDealsOnly 0: n.lr[0] 9.8 (0.02 of the way to the ask); with lrDealsOnly 1: stays 10
 */
export function learnFromUnsold(n, g, ask) { if (ID.v9.keepValue && !ID.v9.lrDealsOnly) learnLongRun(n, g, ask); }

/**
 * Pure function. The least a holder of already-made goods asks: what keeping a unit is worth to them, their long-run belief of its price less what spoils before the next harvest (a year of spoilage in store). Replaces an ask that fell by a quarter each day of no sale to nothing:
 * 0.75^16 = 0.01, so a month of poor sales priced a year's grain at a hundredth. v9 keepValue switch.
 * @example keepValue(2, 0.005) // 1.88 (grain keeps: 2 x 0.995^12)
 * @example keepValue(3, 0.04) // 1.85 (fish: 3 x 0.96^12, it spoils)
 */
export const keepValue = (longRun, spoilPerMonth) => longRun * (1 - spoilPerMonth) ** DAYS_PER_YEAR;

/**
 * Pure function. The salvage value of a surplus unit of good g to its holder (theory1 spec 3.3, split holdings): what they get from keeping it if it does not sell. Food: its keep value after a year of spoilage (keepValue). Wood and planks: firewood, worth at most
 * what cutting a log themselves costs (`gather`, coin per unit) and at most their long-run belief. Anything else (stone, ore, tools, paper, fireworks, bread's by-products): nothing, so an unsold pile falls to what someone will pay. v9 salvage switch.
 * @param {number} g good id @param {number} longRun the holder's long-run price belief @param {number} gather coin to cut one log by hand
 * @example salvageValue(G.grain, 2, 0.005, 1) // 1.88 (grain keeps)
 * @example salvageValue(G.stone, 3, 0, 1) // 0 (nobody burns stone)
 * @example salvageValue(G.plank, 5, 0, 1.2) // 1.2 (firewood: no more than cutting a log costs)
 */
export function salvageValue(g, longRun, spoilPerDay, gather) {
  if (mealsPerUnit(g) > 0) return keepValue(longRun, spoilPerDay); // wheat keeps like food even when the kiln is enforced
  if (g === G.wood || g === G.plank) return Math.min(longRun, gather);
  return 0;
}

/**
 * Command. One deal in town t: the last price, the day's volume and value (market books, never read by the sim except priceOf), and both people's price beliefs.
 * @param {number} qty centi-units @param {number} price coin per unit @param {number} coin coin paid
 */
export function recordDeal(w, t, g, price, qty, coin, buyer, seller) {
  const m = t.mk;
  t.trade[g] = {price, day: w.day};
  m.units[g] += qty; m.value[g] += coin; m.deals[g]++;
  if (m.lastDay[g] !== w.day) { m.lastDay[g] = w.day; m.tradeDays[g]++; }
  if (buyer) { learnPrice(buyer, g, price, E.beliefRate); learnLongRun(buyer, g, price); }
  if (seller) { learnPrice(seller, g, price, E.beliefRate); learnLongRun(seller, g, price); }
  if (ID.v9.realPay && seller) noteSold(seller, w.day, g, qty); // realPay: the seller's units sold today (his books, realpay.js)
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

/**
 * Command (switch farmRF1; econ10, main's ruling, not approved by the owner). A farmer's day adds to the cost of the crop he is growing: `cost` coin (inputs and his own time) and q centi-units picked up (0 on a day with no pick-up).
 * A crop's cost belongs to the crop, not to a day: bookCrop turns the sums into the unit cost when the crop year ends. (noteMade divided a day's cost by that day's pick-up: .01 of a unit on a spring day gave 464 coin a unit.) Mutates n.crop.
 * @example const n = {}; noteCrop(n, 0, 0, 5); noteCrop(n, 0, 300, 5); n.crop[0] // {cost: 10, q: 300}
 */
export function noteCrop(n, g, q, cost) {
  n.crop ??= {};
  const c = n.crop[g] ??= {cost: 0, q: 0};
  c.cost += cost; c.q += q;
}

/**
 * Command (switch farmRF1). Ends person n's crop of good g: their unit cost of g becomes the finished crop's cost / what it gave (n.cost[g], used by the ask until the next crop is booked); the sums start again. A crop that gave nothing books nothing (the last finished crop's cost stays).
 * @example const n = {cost: [null], crop: [{cost: 10, q: 300}]}; bookCrop(n, 0); [n.cost[0], n.crop[0].q] // [3.33, 0]
 */
export function bookCrop(n, g) {
  const c = n.crop?.[g];
  if (!c) return;
  if (c.q > 0) n.cost[g] = c.cost / (c.q / Q);
  c.cost = 0; c.q = 0;
}

// ---------------------------------------------------------------- bids (buyers)

/** Query. The household's adults at home paying in order (an order: the person list used by payFromAdults) for pool p: its adults. */
const payersOf = pool => pool.adults;

/** Query. The household's holder: the adult who keeps what it buys (the richest, then the lowest id); null for a household with no adult. */
export function holderOf(pool) { return pool.adults.reduce((a, b) => (!a || b.coin > a.coin ? b : a), null); }

/**
 * Query (switch kidsBuy; econ9, not approved by the owner). Who pays a household's FOOD order: its adults (the old rule), or with kidsBuy every member who holds coin plus the adults, so the coin a working minor earns buys the household's food (a 17-year-old with 89 coin sat beside seven hungry kin whose adults held 0: econ9 trace, Mosscrag).
 * @example foodPayersOf({adults: [a], members: [a, kid]}) // [a, kid] when kid holds coin and kidsBuy is on; [a] when it is off
 */
export const foodPayersOf = pool => (ID.v9.kidsBuy ? pool.members.filter(m => pool.adults.includes(m) || m.coin > 0) : pool.adults);

/**
 * Query (switch kidsBuy). The holder of a household's food order: the adult with most coin (holderOf), or with kidsBuy, when the household has no adult, its member with most coin (then the lowest id); null when it has no member. Without kidsBuy a household with no adult makes no food order at all.
 * @example foodHolderOf({adults: [], members: [{id: 3, coin: 5}, {id: 4, coin: 9}]}) // {id: 4, coin: 9} with kidsBuy on; null with it off
 */
export function foodHolderOf(pool) {
  const adult = holderOf(pool);
  if (adult || !ID.v9.kidsBuy) return adult;
  return pool.members.reduce((a, b) => (!a || b.coin > a.coin ? b : a), null);
}

/** Pure function. Meals of food a household still wants to buy: a month of its meals for one that grows or catches its own, else its cover (months of meals), less what it holds. */
export function foodNeed(pool) { return Math.max(0, (pool.grows ? 1 : pool.cover) * pool.meals - heldMeals(pool.members, pool.packs)); }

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
 * Query (hunt.js). What it costs `holder`, the person n, to make one unit of good g himself with an `exact` craft (bowyer, fletcher): the craft's inputs at the prices he believes, plus a craft's time at what his day is worth (dayValue over the craft's units a day),
 * as a household gathers its own wood rather than pay more (ordersFor). Infinity when no exact craft makes g. A hunter's bid for a bow was the income of the 375 deer it lasts for (about 2000 coin) and the first deal set the price there (huntecon E2).
 * @example ownMakeCost(holder, ann, t, G.bow) // 14.2 (the plank and fiber of a bow at his prices, plus an eighth of a day)
 * @example ownMakeCost(holder, ann, t, G.grain) // Infinity (no exact craft makes grain)
 */
function ownMakeCost(holder, n, t, g) {
  const maker = Object.keys(JOB).find(k => JOB[k].exact && !JOB[k].herd && JOB[k].out === GOODS[g]); // a hunter's chop comes from the herd, not from a craft
  if (!maker) return Infinity;
  const inputsCost = Object.entries(JOB[maker].inputs).reduce((s, [name, r]) => s + r * believed(holder, G[name]), 0);
  return inputsCost + dayValue(n, t) / baseOf(maker);
}

/**
 * Query. The buy orders of a town for good g today, one list: {payers, holder, g, q (centi, most they want), bid (coin per unit), kind, consume (the goods are used up as bought: upkeep, comforts), funders (a group of subscribers pays: common work), why}.
 * Food: households short of their cover. Wood: a household's hearth store, never above what gathering it themselves costs. Inputs: makers short of what next month's output needs (side roles and scribes too). Upkeep and comforts: adults, as v8.
 * Common work (project materials, works upkeep): commons.js projectOrders.
 */
export function ordersFor(w, t, list, pools, g, ctx) {
  const out = [], food = ID.v9.homeBake ? mealsPerUnit(g) : GOOD[GOODS[g]].food; // homeBake: a household's wheat is meals in waiting (goods.js heldMeals counts it at its baked value and bakeHome bakes it), so it bids for wheat per meal like for any food (before: food 0 for wheat, bid 0, nobody bid for grain; market11, main's ruling, not approved by the owner)
  if (food) {
    for (const p of pools.all) {
      const holder = foodHolderOf(p), payers = foodPayersOf(p), gap = foodNeed(p);
      if (!holder || gap <= 0) continue;
      if (ID.v9.wheatKiln && g === G.grain && !p.members.some(m => m.kiln)) continue; // wheatKiln: wheat is no meal in a household that does not bake at home, so it bids no meal price for it
      const cheapest = Math.min(...FOODS.map(k => mealCostOf(believed(holder, k), k)));
      const emptiness = Math.max(0, Math.min(1, 1 - heldMeals(p.members, p.packs) / Math.max(1e-9, p.meals))), hunger = Math.max(...p.members.map(m => m.hunger));
      const base = mealBid(cheapest, emptiness, hunger) * bidKOf(holder), taste = food * (g === G.bread ? BREAD_TASTE : 1);
      const month = E.needBid.on ? Math.min(gap, Math.max(0, p.meals - heldMeals(p.members, p.packs))) : 0; // this month's meals bid at what the household can pay; stocking up beyond the month bids the believed price (no buying the stall empty)
      const need = month > 0 ? needBidPerMeal(coinOf(payers), month, emptiness, E.needBid.share) : 0;
      const push = (meals, meal) => out.push({payers, holder, g, q: Math.ceil(meals / food * Q), bid: meal * taste, kind: "food", pool: p, why: {meals: +meals.toFixed(2), emptiness: +emptiness.toFixed(2), hunger: +hunger.toFixed(2), cheapestMeal: +cheapest.toFixed(2), needBid: +need.toFixed(2)}});
      if (month > 0) push(month, Math.max(base, need));
      if (gap - month > 0) push(gap - month, base);
    }
    if (!E.bake) return out; // bake: grain is a food and a baker's input; the old early return gave bakers no grain order at all (found by econ2: bakers held no grain 274 days of 278)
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
      const r = line[1], planned = expectedQ(w, t, ctx, n, j, share), lack = Math.ceil(planned / Q * r * Q) - heldOf(pool.members, g);      if (lack <= 0) continue;
      const time = dayValue(n, t) * share, units = Math.max(1e-9, planned / Q);
      let bid;
      if (spec.out) { // revenue per unit made less the other inputs and their time, shared over what this input is (per unit of this input)
        const others = inputs.filter(([name]) => G[name] !== g).reduce((s, [name, rr]) => s + rr * believed(holder, G[name]), 0);
        const byValue = spec.by ? spec.by.per * believed(holder, G[spec.by.good]) : 0; // hunt.js: a kill also gives hide, which the hunter will sell (a joint product: the input is worth what both are)
        bid = (believed(holder, G[spec.out]) + byValue - others - time / units) / r;
        if (spec.exact) bid = Math.min(bid, ownMakeCost(holder, n, t, g)); // hunt.js: nobody pays more for a bow than making one himself costs
      } else bid = E.serviceInputShare * time / (r * share); // a service (scribe): paper is bought out of a share of the day's pay
      if (bid > 0) out.push({payers: payersOf(pool), holder, g, q: lack, bid, kind: "input", pool, person: n, why: {job: JOBS[j], plannedOut: +units.toFixed(2), believedOutput: spec.out ? +believed(holder, G[spec.out]).toFixed(2) : null, time: +time.toFixed(2)}});
    }
  }
  const name = GOODS[g];
  for (const n of list) { // upkeep and comforts of an adult, from their own coin
    if (ageOf(w, n) < ADULT_AGE) continue;
    if (upkeepOf(name) > 0) out.push({payers: [n], holder: n, g, q: upkeepOf(name) * Q, bid: believed(n, g), kind: "upkeep", consume: true, why: {believed: +believed(n, g).toFixed(2)}});
    const saving = savingGoal(n) > 0 || (ageOf(w, n) < MIND.retireAge && n.coin < ID.cushion * comfortCoin(t));
    if ((!E.mendUpkeep || E.comfortBuy) && name in HOUSEHOLD_GOODS && n.coin > COMFORT_BUFFER / 2 && !saving && !(E.roofFirst && g === G.plank && wantsPlanks(t))) {
      const budget = (n.coin - COMFORT_BUFFER / 2) * COMFORT_SPEND * HOUSEHOLD_GOODS[name], units = Math.floor(budget / Math.max(1e-6, believed(n, g)) * Q);
      if (units > 0) out.push({payers: [n], holder: n, g, q: units, bid: believed(n, g), kind: "comfort", consume: true, why: {budget: +budget.toFixed(2), believed: +believed(n, g).toFixed(2)}});
    }
  }
  if (E.needFirst) for (const o of out) { if (o.kind === "food" || (E.needInputsFree && o.kind === "input")) continue; o.needPool = o.pool ?? pools.of.get(o.holder.id); o.reserve = o.needPool ? reserveOf(o.needPool, o.kind === "hearth" ? 1 : 2) : 0; } // needFirst: coin for the more urgent needs is held back from this order
  return out.concat(projectOrders(w, t, pools, g));
}

/** Pure function. Centi-units of output person n in job j expects to make next month (a share of the day): the town's output for the hands in that job at their skill. Cached per call in ctx. */
function expectedQ(w, t, ctx, n, j, share) {
  if (!ctx.count) { ctx.count = new Map(); for (const m of ctx.list) { if (m.job !== J.idle) ctx.count.set(m.job, (ctx.count.get(m.job) || 0) + 1); if (m.side) ctx.count.set(m.side.job, (ctx.count.get(m.side.job) || 0) + m.side.share); } }
  const hands = Math.max(1, ctx.count.get(j) || 1), spec = JOB[JOBS[j]];
  if (!spec.out) return Math.round((spec.inputs && spec.inputs.paper ? 1 : 1) * Q); // a service: one day's inputs are asked for in full
  if (spec.herd) return Math.round(HUNT.chopPerDeer * Q); // hunt.js: a hunter's day is one whole deer or nothing (huntPlan), whatever his skill: his inputs are asked for in full
  const month = output(t, j, hands) / hands * skillF(n.skill[j]) * share * n.timeShare; // units
  return Math.floor(month * Q * mtsRatio(n, j) * mtdRatio(n, j, month, DAYS_PER_YEAR)); // makeToSales: a maker who plans to make less than his capacity orders inputs for that (ratio 1 with the switch off)
}

// ---------------------------------------------------------------- listings (sellers)

/** Query. The least person n asks for a listed unit of g: nothing without keepValue; their keep value (keepValue) with it; with salvage their salvage value (salvageValue: no belief floor on goods nobody uses). */
export function floorOf(w, t, n, g) {
  const longRun = E.floorSeen ? Math.min(n.lr[g], n.pb[g]) : n.lr[g]; // floorSeen: never above the price he saw (pb), only below it after days of no sale (lr)
  if (E.salvage) return salvageValue(g, longRun, GOOD[GOODS[g]].spoil, dayValue(n, t) / baseOf("woodcutter"));
  return E.keepValue ? keepValue(longRun, GOOD[GOODS[g]].spoil) : 0;
}

/** Query. The town's listings of good g as sellers: {c: the claim [person id, centi, askK], who: person, ask}, cheapest ask first, ties by a rotation that moves each day. */
export function sellersOf(w, t, g) {
  const book_ = t.claims[g].filter(c => c[1] > 0);
  return rotated(book_, w.day).map(c => { const base = Math.max(askPrice(refCost(w.npcs[c[0]], g), c[2]), E.askFloor ? timeFloor(w.npcs[c[0]], g) : 0, floorOf(w, t, w.npcs[c[0]], g)); return {c, who: w.npcs[c[0]], base, ask: E.askFalls ? askWithMemo(w, t, w.npcs[c[0]], g, base) : base}; }).sort((a, b) => a.ask - b.ask); // askFalls: his remembered fallen ask (askfalls.js) replaces the base ask when lower
}

/**
 * Query (reads the person's pay beliefs). The least a maker asks for a unit of g that their own trade makes: what their day could earn in the best other trade they believe in, spread over the units their trade makes in a day. Nobody sells a day of work for less than that day could earn elsewhere.
 * 0 for goods their job does not make (a trader's resale, a household's leftovers). v9 askFloor switch (econ1); the pay beliefs are theirs, learnt from their own days and what they were told.
 * @example timeFloor({job: J.farmer, bp: payBeliefs}, G.grain) // 1.5 when a quarrier's day is believed to pay 9 and a farmer makes 6 grain a day
 */
export function timeFloor(n, g) {
  const own = JOB[JOBS[n.job]];
  if (!own || own.out !== GOODS[g]) return 0;
  let alt = 0;
  for (const name of Object.keys(JOB)) if (J[name] !== n.job && JOB[name].out) alt = Math.max(alt, n.bp[J[name]]);
  return alt / baseOf(JOBS[n.job]);
}

// ---------------------------------------------------------------- the daily market

/** Query. Goods in the order they are auctioned: foods first, the cheapest per meal first (a household fills its larder from the cheapest meal), then the rest in table order. */
function auctionOrder(t) {
  const mealPrice = g => mealCostOf(t.price[g], g);
  return [...FOODS].sort((a, b) => (mealPrice(a) < mealPrice(b) ? -1 : mealPrice(a) > mealPrice(b) ? 1 : 0) || a - b).concat(GOODS.map((_, g) => g).filter(g => !FOODS.includes(g)));
}

/**
 * Query (switch needFirst; econ9, main's ruling, not approved by the owner). Coin the household of `pool` holds back from an order on a need LESS urgent than its food and fuel, so that it buys what it cannot do without first (the same order for every good; urgency is the cover the body holds, in meals and logs).
 * Tier 0 (food) holds nothing back; tier 1 (hearth wood) keeps this month's meals' worth of coin, at the cheapest meal the holder believes in; tier 2 (inputs, comforts, upkeep: all else) keeps that and the wood the hearth lacks, at the holder's belief.
 * @param {object} pool a household pool @param {number} tier 0 food, 1 hearth wood, 2 everything else
 * @example reserveOf(pool, 0) // 0
 * @example reserveOf(pool, 1) // 3 for a household of 2 meals a month short of its food, cheapest meal believed at 1.5
 */
export function reserveOf(pool, tier) {
  const holder = foodHolderOf(pool);
  if (!holder || tier < 1) return 0;
  const cheapest = Math.min(...FOODS.map(k => mealCostOf(believed(holder, k), k))), month = Math.max(0, pool.meals - heldMeals(pool.members, pool.packs)), food = Math.ceil(month * cheapest);
  if (tier < 2) return food;
  const lack = Math.max(0, Math.ceil(ID.goods.coverDays * ID.goods.woodUse * pool.members.length * Q) - heldOf(pool.members, G.wood));
  return food + Math.ceil(lack / Q * believed(holder, G.wood));
}

/**
 * Query. Coin an order may spend: what its payers hold, and with needFirst (the order carries needPool and reserve) no more than what the whole household holds above the coin kept for needs more urgent than the order.
 * @example spendable({payers: [{coin: 9}]}) // 9
 * @example spendable({payers: [{coin: 9}], needPool: {members: [{coin: 9}, {coin: 1}]}, reserve: 6}) // 4 (10 coin held, 6 kept back)
 */
export function spendable(o) {
  const coin = coinOf(o.payers);
  return o.needPool ? Math.min(coin, Math.max(0, coinOf(o.needPool.members) - o.reserve)) : coin;
}

/**
 * Pure function (switch roundDeal; econ20, not approved by the owner). The whole coin a deal's total comes to. Off: the part of a coin below one is dropped (floor), so 10 stone at 0.3 a unit comes to 3 but one stone comes to 0 and is booked at coin 0.
 * On: the total is ROUNDED to the nearest whole coin, a half rounds up; the remainder (due minus the coin, in [-0.5, 0.5)) is the signed carry of the same buyer and seller, so no worth is lost or made (billsAudit holds).
 * @param {number} due the deal's total in coin, with the buyer's carry for this seller added @param {number} round 1 = nearest whole coin, 0 = floor
 * @example wholeCoin(3.4, 0) // 3
 * @example wholeCoin(0.6, 1) // 1 (carry -0.4 to the next deal)
 * @example wholeCoin(0.3, 1) // 0 (carry 0.3)
 * @example wholeCoin(-1.3, 1) // 0 (the seller owes the buyer 1.3 coin, which carryAtDeath can make; a payment is never negative, the whole carry stays)
 */
export function wholeCoin(due, round) { return Math.max(0, Math.floor(round ? due + ROUND_HALF : due)); } // the clamp at 0: a payment is never negative (coin moves only buyer -> seller). The part not charged stays on the tab whole (fill sets carry = due - coin), so coin and debt are neither lost nor made (tests/frontier_carrydeath.mjs). Reached when an heir holds a tab the seller owes of more than half a coin
const ROUND_HALF = 0.5; // half a coin: a total at or above it rounds up

/**
 * Command. One order meets the sellers: goes down the asks from the cheapest while the ask is within its bid, each deal at the midpoint, never more than the order wants, the buyer's coin pays for, or the seller holds. A seller who is part of the buyer's household is skipped.
 * Returns the centi-units bought. Mutates the claims, the town's store, the people's coin and goods, the project (common work) and the books.
 */
function fill(w, t, o, sellers, credit) {
  let left = o.q, got = 0;
  const funders = o.funders, roomPool = roomOn() && o.room !== false && !o.consume && !o.take ? poolOfPerson(w, o.holder) : null, roomTown = roomPool && w.towns[o.holder.town]; // room (room.js): the household whose places the goods bought go into (the one the day-end count uses), and its own town: its listings are there, whatever town the deal is in
  for (const s of sellers) {
    if (left <= 0) break;
    if (s.ask > o.bid) break;
    if (s.c[1] <= 0 || o.payers.includes(s.who) || (o.pool && o.pool.members.includes(s.who))) continue;
    const price = midpoint(o.bid, s.ask);
    if (E.lot) { // switch lot: n whole units for k >= 1 whole copper; no carry, no credit
      const room = roomPool ? roomTake(roomTown, roomPool, o.g, Math.min(left, s.c[1])) : Infinity;
      if (room <= 0) break; // a full household takes no more (as without lot)
      const units = Math.floor(Math.min(left, s.c[1], room) / Q), spend = funders ? o.budget() : spendable(o), deal = lotDeal(price, units, spend);
      if (!deal) { if (spend < 1) break; continue; } // a buyer who cannot pay 1 whole copper buys nothing; a seller with less than one lot is passed over
      billDeal(w, deal.coin, deal.coin);
      closeDeal(w, t, o, s, deal.n * Q, deal.coin, price);
      left -= deal.n * Q; got += deal.n * Q;
      continue;
    }
    let qty = Math.min(left, s.c[1]), fits = qty; // fits: what the buyer's household has places for; the goods moved on credit are capped by it too
    if (roomPool) { qty = fits = roomTake(roomTown, roomPool, o.g, qty); if (qty <= 0) break; } // room (room.js): goods bought into a household's store only while it has places for them; a full household takes no more (no_room, took)
    const budget = funders ? o.budget() : spendable(o); // a bid is capped by coin
    if (price > 0) qty = Math.min(qty, Math.floor(budget / price * Q));
    const carryOn = !funders || E.partCoin || E.roundDeal, carry = carryOn ? (o.holder.carry[s.who.id] || 0) : 0; // roundDeal: every order carries its remainder, a funded one too; coin is whole: a bill of part of a coin is carried to the next deal of the same buyer and seller (a cheap good is not free); partCoin: a funded order (common work) carries it too (it dropped the part-coin, a cheap good came free)
    let due = qty / Q * price + carry, coin = wholeCoin(due, E.roundDeal);
    if (coin > budget) { qty = Math.floor(qty * budget / coin); due = qty / Q * price + carry; coin = E.roundDeal ? Math.min(wholeCoin(due, 1), budget) : Math.floor(due); } // the bill may not exceed the coin they hold
    if (carryOn && qty > 0) o.holder.carry[s.who.id] = due - coin; // qty 0: nothing moved, so the tab stays as it was (the clamp above can leave coin 1 of an old tab above 1 coin with no goods: the tab fell by 1 with no payment booked, billsAudit leak 1, found on frontier-2 day 938 with noOutsidePurse)
    if (qty > 0) billDeal(w, qty / Q * price, coin); // the books of the whole-coin rule (billsAudit)
    if (qty <= 0) { // no coin for any: credit.js (if the seller trusts the buyer) moves goods against a promise, settles the deal itself and returns the units
      const moved = credit && !funders ? credit(w, t, o, s, price, Math.min(left, s.c[1], fits)) : 0;
      if (moved <= 0) break;
      left -= moved; got += moved; continue;
    }
    closeDeal(w, t, o, s, qty, coin, price);
    left -= qty; got += qty;
  }
  return got;
}

/**
 * Command. Closes one deal of `fill`: the buyer pays `coin` whole copper (a funded order pays through o.paid), the goods leave the seller's listing and the town's stock and are delivered, and the deal is booked (ledger, the town's last price, both people's beliefs).
 * @param {number} qty centi-units @param {number} coin whole copper paid @param {number} price coin per unit (what the people learn)
 */
function closeDeal(w, t, o, s, qty, coin, price) {
  if (coin > 0) { if (o.funders) o.paid(coin, s.who, qty); else payFromAdults(w, o.payers, s.who, coin, o.kind, t.id, qty); }
  if (price <= 0) t.mk.free[o.g] += qty; // the price came to nothing: the goods change hands for nothing
  s.c[1] -= qty; t.stock[o.g] -= qty; deliver(w, t, o, qty); led.sale(w, "sale", t, o, s.who, qty); recordDeal(w, t, o.g, price, qty, coin, o.holder, s.who);
}

const LOT_EPS = 1e-9; // float noise of a price held to the cent: 1 / 0.1 is 10 and not 10.000000000000002

/**
 * Pure function (switch lot; lot1, not approved by the owner). A lot deal: n whole units for k whole copper, k >= 1. The smallest lot is the least n whole units whose value at the price is 1 copper or more. The deal takes as many whole units as the seller
 * holds (maxUnits) and the buyer's coin pays for (budget), at least one lot; its coin is the value rounded to the nearest whole copper (so k never exceeds budget). null when not even one lot is possible: no deal, no tab, no credit.
 * @param {number} price coin per unit @param {number} maxUnits whole units on offer @param {number} budget whole copper the buyer can pay
 * @returns {{n: number, coin: number}|null}
 * @example lotDeal(0.07, 100, 50) // {n: 100, coin: 7} (the smallest lot is 15 units, worth 1.05 copper)
 * @example lotDeal(0.07, 10, 50) // null (10 units are worth 0.7 copper: less than one lot)
 * @example lotDeal(7.4, 5, 3) // null (3 copper does not buy one whole unit of bread at 7.4)
 * @example lotDeal(1.1, 5, 3) // {n: 3, coin: 3} (3.3 rounds to 3 copper)
 */
export function lotDeal(price, maxUnits, budget) {
  if (!(price > 0)) return null;
  const lot = Math.ceil(1 / price - LOT_EPS), byBudget = Math.ceil((budget + 0.5) / price - LOT_EPS) - 1, n = Math.min(maxUnits, byBudget);
  return n >= lot ? {n, coin: Math.round(n * price)} : null;
}

/**
 * Command. Books one cash deal of the market: the worth of the goods that moved (centi-units over Q times the price, coin and not whole) and the whole coin paid for them. Mutates w.bills.
 * @example billDeal(w, 0.4, 0) // w.bills {worth: 0.4, paid: 0, deals: 1}: 0.4 coin of goods moved and no whole coin was due (the part-coin bill is carried by the buyer)
 */
export function billDeal(w, worth, coin) {
  const b = w.bills ??= {worth: 0, paid: 0, deals: 0};
  b.worth += worth; b.paid += coin; b.deals++;
}

/**
 * Query. The audit of the whole-coin rule: the worth of the goods that moved on the market's cash deals equals the whole coin paid plus the part-coin bills still carried (summed fresh over every person who ever lived, n.carry). leak = worth - paid - carried is the worth of goods that moved with no booked payment and no promise.
 * @example billsAudit({bills: {worth: 10.4, paid: 10, deals: 3}, npcs: [{carry: {5: 0.4}}]}) // {worth: 10.4, paid: 10, carried: 0.4, leak: 0 (to float error), deals: 3}
 */
export function billsAudit(w) {
  const b = w.bills ?? {worth: 0, paid: 0, deals: 0}, carried = w.npcs.reduce((s, n) => s + Object.values(n.carry ?? {}).reduce((x, c) => x + c, 0), 0);
  return {worth: b.worth, paid: b.paid, carried, forgiven: b.forgiven ?? 0, leak: b.worth - b.paid - carried - (b.forgiven ?? 0), deals: b.deals};
}

/**
 * Command (switch roundDeal; econ22, not approved by the owner). A person dies: the carry (the signed part-coin tab) they hold with each other person, and the carry others hold with them, is part of the estate, owed or owing. It passes to the first heir (the same rule as tabs.js tabsOnDeath):
 * the heir takes the dead's place in each pair, so the tab settles at the heir's next deal with that person (a sum is added to the heir's own tab with them). With no heir, or when the heir is the other party, the tab is written off and booked in w.bills.forgiven (billsAudit leak stays 0). Mutates n.carry, the carry of the living and w.bills.
 * Sign: carry[seller id] > 0 on a buyer = the buyer owes the seller. No-op when nobody holds a carry with the dead.
 * @param {object} w @param {object} n the dying person @param {object[]} heirs estateHeirs(w, n)
 * @example carryAtDeath(w, n, [heir]) // n.carry {7: 0.3} -> heir.carry[7] += 0.3, n.carry {}
 */
export function carryAtDeath(w, n, heirs) {
  const heir = heirs[0], b = w.bills ??= {worth: 0, paid: 0, deals: 0};
  const move = (holder, other, c) => { // a tab c of `holder` with `other` (holder's record, keyed by other) now lies with the heir in the dead's place; with no heir, or a tab of a person with themself, it is forgiven
    if (holder === n) { if (heir && heir.id !== other) heir.carry[other] = (heir.carry[other] || 0) + c; else b.forgiven = (b.forgiven ?? 0) + c; }
    else if (heir && heir !== holder) holder.carry[heir.id] = (holder.carry[heir.id] || 0) + c; else b.forgiven = (b.forgiven ?? 0) + c;
  };
  for (const key of Object.keys(n.carry)) { move(n, +key, n.carry[key]); delete n.carry[key]; } // what the dead owed or was owed by person key
  for (const p of w.npcs) if (p.alive && p.carry[n.id] !== undefined) { move(p, n.id, p.carry[n.id]); delete p.carry[n.id]; } // what the living owe the dead or are owed by them
}

/**
 * Pure function (kernel13; main's ruling, not approved by the owner: near is real). Whether an order is a NEAR person's buying: its holder or one of its payers is marked near (near_eat, or near_work with the switch nearWork). A near person buys only by a real act at a stall or a door, booked by that act (the pack desk), so the far market places no order for him: no delivery into his store, no coin taken.
 * @param {object} w the world (w.nearEaters, w.nearWorkers) @param {{holder?: object, payers?: object[]}} o an order of ordersFor @returns {boolean}
 * @example nearBuyer({nearEaters: {7: 1}}, {holder: {id: 7}, payers: [{id: 7}]}) // true (with the switch nearEat on)
 * @example nearBuyer({}, {holder: {id: 7}, payers: [{id: 7}]}) // false
 */
export const nearBuyer = (w, o) => [o.holder, ...(o.payers ?? [])].some(n => n && (eatenNear(w, n) || (!!ID.v9.nearWork && w.nearWorkers?.[n.id] !== undefined)));

/** Command. Goods bought go where the order says: used up (upkeep, comforts: the ledger and the town's use), into a project's materials, or into the holder's own store. */
export function deliver(w, t, o, qty) {
  if (o.consume) { w.ledger.used[o.g] += qty; t.usedToday[o.g] += qty; }
  else if (o.take) o.take(qty);
  else giveGoods(w, t, o.holder, o.g, qty, "buy");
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
    const orders = ordersFor(w, t, list, pools, g, ctx).filter(o => !nearBuyer(w, o)); // kernel13: a marked (near) person buys by his body's acts, never by the far market's delivery
    for (const o of orders) t.askedToday[g] += o.q;
    if (sellers.length && !orders.length) t.mk.noBidDays[g]++;
    if (!sellers.length && orders.length) t.mk.noAskDays[g]++;
    const order = rotated(orders, w.day).sort((a, b) => b.bid - a.bid);
    let bought = 0, shortQ = 0; // shortQ (makeToSales): centi-units of orders left short whose bid reached the cheapest ask (or any bid when nobody lists): demand the makers could have served
    const cheapestAsk = sellers.length ? sellers[0].ask : 0, unmet = [], refused = []; // unmet (askFalls): the bids of orders left short today; refused (makeToDemand): {units, bid} of the short orders whose bid reached the cheapest ask
    for (const o of order) { if (o.funders) o.begin(); const got = fill(w, t, o, sellers, credit); bought += got; if (got < o.q) unmet.push(o.bid); if ((mtsLevel() || ID.v9.makeToDemand) && !o.funders && got < o.q && o.bid >= cheapestAsk) { shortQ += o.q - got; refused.push({units: (o.q - got) / Q, bid: o.bid}); } if (got < o.q && !o.funders && sellers.some(x => x.c[1] > 0 && x.ask <= o.bid && coinOf(o.payers) >= Math.ceil(x.ask) && !o.payers.includes(x.who) && !(o.pool && o.pool.members.includes(x.who)))) t.mk.missed[g]++; if (o.kind === "food") learnBid(o.holder, got < o.q ? (sellers.some(x => x.c[1] > 0 && x.ask > o.bid) ? "pricedOut" : "none") : "filled"); }
    if (GOOD[GOODS[g]].food) bookMeals(t, "stallTaken", g, bought);
    for (const s of sellers) { // sellers' asks move: sold out -> up, nothing sold -> down
      const was = before.get(s);
      if (s.c[1] <= 0) s.c[2] *= 1 + E.askRise; else if (s.c[1] === was) { s.c[2] *= 1 - E.askFall; learnFromUnsold(s.who, g, askPrice(refCost(s.who, g), s.c[2])); } // keepValue: a pile that does not sell slowly lowers what keeping it is worth to its owner (over years, not 16 days)
      if (E.askFalls) askFallsDay(w, t, g, s, was, unmet);
    }
    if (ID.v9.makeToDemand) mtdSold(list, g, j => (JOB[JOBS[j]].out ? G[JOB[JOBS[j]].out] : -1), sellers, before, Q, JOBPAY_EMA, refused); // makeToDemand (maketodemand.js): the makers of g learn what they actually sold today
    if (ID.v9.askHelp) noteStall(w, g, sellers, before); // ask.js: the food each seller listed and sold today (his sigma)
    if (mtsLevel()) mtsDemand(list, g, j => (JOB[JOBS[j]].out ? G[JOB[JOBS[j]].out] : -1), sellers, before, shortQ / Q, Q); // makeToSales: the makers of g learn what buyers wanted today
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
  t.mk = {days: 0, unfunded: {}, serviceCoin: {}, serviceDays: {}, free: GOODS.map(() => 0), tradeDays: GOODS.map(() => 0), lastDay: GOODS.map(() => -1), units: GOODS.map(() => 0), value: GOODS.map(() => 0), deals: GOODS.map(() => 0), noBidDays: GOODS.map(() => 0), missed: GOODS.map(() => 0), noAskDays: GOODS.map(() => 0)};
}

/**
 * Command. Trader n buys up to q centi-units of good g from the stall of town t before a trip: at the midpoint of the most they will pay per unit and each ask, until their coin or the stock runs out. Returns {q, cost}.
 * @param {number} maxPrice most they pay per unit
 * @param {object[]} payers who pays (default: the trader alone); the goods go to the trader's store either way (switch provisionsBuy: the adults of the trader's household pay for the leg's meals)
 * @param {string} kind what the deal is booked as (default "cargo")
 */
export function buyNow(w, t, n, g, q, maxPrice, payers = [n], kind = "cargo", room = true) {
  const o = {payers, holder: n, g, q, bid: maxPrice, kind, consume: false, room},sellers = sellersOf(w, t, g), c0 = coinOf(payers);
  const got = fill(w, t, o, sellers, null);
  t.claims[g] = t.claims[g].filter(c => c[1] > 0);
  setPrices(t);
  return {q: got, cost: c0 - coinOf(payers)};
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
    led.playerBuys(w, t, g, s.who, qty, c);
    recordDeal(w, t, g, s.ask, qty, c, null, s.who);
  }
  t.claims[g] = t.claims[g].filter(c => c[1] > 0);
  setPrices(t);
  return {q: q - left, coin};
}

/**
 * Query. Whether a building project of town t still waits for planks (houses, works, walls): while one does, nobody buys planks to use up as household comfort (v9 roofFirst switch: a roof comes before comfort).
 * @example wantsPlanks({projects: [{ready: false, need: {plank: 500}}]}) // true
 * @example wantsPlanks({projects: [{ready: true, need: {plank: 0}}]}) // false
 */
export function wantsPlanks(t) { return t.projects.some(p => !p.ready && (p.need.plank || 0) > 0); }

/** Float error allowed per cash deal in the bills audit: each deal adds a few double-precision roundings of a coin-sized number (about 1e-13); 1e-9 is far above that and far below the smallest bill that matters (1e-6 of a coin). */
const BILLS_TOLERANCE_PER_DEAL = 1e-9;

/**
 * Command (switch partCoin). The daily check that goods moved equals goods paid or owed: throws when the worth of the goods moved on cash deals differs from the whole coin paid plus the part-coin bills carried by more than the float error. Called once a day after the markets.
 * @example checkBills(w) // returns the audit {worth, paid, carried, leak, deals} when it holds; throws "frontier v9 bills: goods worth 10.4 moved, 10 paid and 0.1 carried" when not
 */
export function checkBills(w) {
  const a = billsAudit(w);
  if (Math.abs(a.leak) > BILLS_TOLERANCE_PER_DEAL * Math.max(1, a.deals)) throw new Error("frontier v9 bills: goods worth " + a.worth + " moved, " + a.paid + " paid and " + a.carried + " carried (leak " + a.leak + ")");
  return a;
}
