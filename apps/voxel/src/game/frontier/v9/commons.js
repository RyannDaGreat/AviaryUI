// Frontier v9 common work by SUBSCRIPTION ONLY: walls, roads, the hall, workshops, a library's scribes, guards, the festival and the mill's upkeep have no payer except the people who want them.
// The town may not compel anyone: no levy, no vote, no treasury. A household that wants a thing PLEDGES coin to it and pays builders, guards, scribes and the makers of the materials directly (payOut, one event per payment, a "subscribed" event the first
// time a household gives to a thing, with its reason and numbers). The policy is a decision of the automated villagers and says why:
//   interest: how much a household gains from the thing (a count of its members who gain: those who sleep outside for a house, who work in the trade for its workshop, who fear for a wall or the guard, who trade for a road...); no interest, no subscription.
//   capacity: a household keeps ID.v9.keepMonths of its cheapest meals in coin and pledges at most ID.v9.subscribeShare of the coin above that, per month, to all common work together.
//   price of a service day (builder, guard, scribe): the midpoint of what the worker asks (what else they could earn: the best other trade they believe in, at least a day's meals) and everything the subscribers would give that day; the work is done only if they give at least the ask.
// What happens to what nobody wants enough to pay for (a wall in a town with no fear, a road nobody trades on) is simply that it is not built: the free-rider outcome is the result, not a bug, and is not tuned around.
// Every number is in ID.v9 (invented, NOT approved by owner).
import {ID, G, GOODS, FOODS, GOOD, mealCostOf, J, FOOD_WORKS, COMFORT_BUFFER, SHOW_FIREWORKS, ADULT_AGE, Q, BREAD_TASTE, MIND} from "./data.js";
import {log, nameOf, handUnits, HAND_MAKER} from "./sim.js";
import {mealFloor, dayValue} from "./hire.js";
import {knows, split} from "./beliefs.js";
import {coinOf, payFromAdults, splitCapped, midpoint, believed} from "./economy.js";

const E = ID.v9;

/** Pure function. Coin per meal of the cheapest food at a town's prices. @example cheapestMeal({price: [2, 3, 6]}) // 2 */
export function cheapestMeal(t) { return Math.min(...FOODS.map(g => mealCostOf(t.price[g], g))); }

/**
 * Pure function. Coin a household has free to give to common work this month: ID.v9.subscribeShare of what its adults hold above ID.v9.keepMonths of its cheapest meals, less what it has already given this step (pool.pledged).
 * @param {{adults: object[], meals: number, pledged?: number}} pool @param {number} cheapest coin per meal
 * @example capOf({adults: [{coin: 50}], meals: 2, pledged: 0}, 3) // 11 (keeps 6; 25% of 44)
 */
export function capOf(pool, cheapest) {
  const keep = Math.ceil(E.keepMonths * pool.meals * cheapest);
  return Math.max(0, Math.floor(E.subscribeShare * Math.max(0, coinOf(pool.adults) - keep)) - (pool.pledged || 0));
}

/**
 * Pure function. How much a household gains from a common thing, as {weight (0: none), why}: a count of its members who gain. `key` says what the thing is: a project kind (house, workplace, tavern, hall, venue, library, ring, road,
 * clearing, works), "guard", "festival" or "scribe". p is the project (workplace: its job).
 * @example interestOf("house", null, {members: [{bed: -1, age: 30}, {bed: 0}]}, {isAdult: m => true}).weight // 1 (one of them sleeps outside)
 */
export function interestOf(key, p, pool, ctx) {
  const m = pool.members, count = f => m.filter(f).length, adults = m.filter(ctx.isAdult);
  const ofJob = j => count(x => x.job === j || (x.side && x.side.job === j));
  const food = count(x => [J.farmer, J.fisher, J.baker].includes(x.job)), fear = m.reduce((s, x) => s + (x.fear >= 0.05 ? x.fear : 0), 0);
  const gain = (weight, why) => ({weight, why});
  switch (key) {
    case "house": { const k = count(x => x.bed < 0); return gain(k, k + " of them have no bed"); }
    case "workplace": { const k = ofJob(p.job); return gain(k, k + " of them work in that trade"); }
    case "tavern": case "hall": case "venue": { const k = adults.filter(x => x.coin > COMFORT_BUFFER / 2).length + ofJob(J.musician); return gain(k, k + " of them would go to it or play in it"); }
    case "library": { const k = adults.filter(x => x.job !== J.idle && ctx.bookAbove(x)).length; return gain(k, k + " of them could learn from a book"); }
    case "scribe": { const k = adults.filter(x => x.job !== J.idle && ctx.bookAbove(x)).length + (E.scribeReal ? 0 : 0.1 * adults.length); return gain(k, "books would teach " + k.toFixed(1) + " of them"); }
    case "ring": case "guard": { const k = fear + count(x => x.job === J.trader); return gain(k, "their fear adds up to " + fear.toFixed(2) + " and " + count(x => x.job === J.trader) + " of them trade"); }
    case "road": { const k = count(x => x.job === J.trader); return gain(k, k + " of them trade on the road"); }
    case "clearing": case "works": { return gain(food, food + " of them make food"); }
    case "festival": return gain(adults.length, adults.length + " adults would watch");
    default: throw new Error("frontier v9: no interest rule for common work " + key);
  }
}

/** Pure function. The key of a project for interestOf: its kind, a repair's building. @example keyOf({kind: "repair", what: "ring"}) // "ring" @example keyOf({kind: "house"}) // "house" */
export function keyOf(p) { return p.kind === "repair" ? (p.what === "venue" ? "venue" : p.what) : p.kind; }

/** Query. The ctx interestOf reads for a town today: who is an adult, and whether a library book of the town is above a person's skill in their trade. */
function ctxOf(w, t) {
  const shelf = t.library ? t.shelf.map(id => w.books[id]) : [];
  return {isAdult: m => (w.day - m.born) / 12 >= ADULT_AGE, bookAbove: m => shelf.some(b => b.topic === m.job && b.level > m.skill[m.job])};
}

/**
 * Query. Who would fund a thing today: the town's households with an interest in it and coin to give, as [{pool, head, weight, why, free}]. A household with no interest or no free coin is not a funder (it may still be a free rider).
 * @param {string} key as interestOf @param {object|null} p the project
 */
export function fundersOf(w, t, pools, key, p) {
  if (p && p.owner !== undefined && !E.shop) { // (switch shop: off here, an owned workshop is funded like any workplace) a person's own workshop (projects.js payWorkshop): only they fund it, up to its price
    const pool = pools.of.get(p.owner), head = p.owner, free = pool ? Math.max(0, Math.min(coinOf(pool.adults), p.price - ((p.gave || {})[head] || 0))) : 0;
    return free > 0 && pool.adults.length ? [{pool, head, weight: 1, why: "it is their own workshop (price " + p.price + ")", free, own: true, limit: p.price}] : [];
  }
  const ctx = ctxOf(w, t), cheapest = cheapestMeal(t), out = [];
  for (const pool of pools.all) {
    if (!pool.adults.length) continue;
    const {weight, why} = interestOf(key, p, pool, ctx), free = capOf(pool, cheapest);
    if (weight > 0 && free > 0) out.push({pool, head: pool.adults[0].id, weight, why, free});
  }
  return out;
}

/** Pure function. What a funder can still give now: a household's pledge room (capOf), or for a person's own workshop what is left of its price (and of their coin). */
function capFor(f, cheapest) { return f.own ? Math.max(0, Math.min(coinOf(f.pool.adults), f.free - (f.paidNow || 0))) : capOf(f.pool, cheapest); }

/**
 * Pure function. What a group of funders is willing to pay per unit of the materials a project still needs (switch matBid): `share` of the coin they can give this month, spread over the units still missing. 0 when nothing is missing.
 * @example willingPerUnit(30, 18, 0.5) // 0.83 (30 coin to give, 18 units missing: half of it is 0.83 a unit)
 * @example willingPerUnit(30, 0, 0.5) // 0
 */
export function willingPerUnit(room, unitsMissing, share) { return unitsMissing > 0 ? share * room / unitsMissing : 0; }

/** Pure function. Mean of the funders' belief about good g, weighted by interest (the group's bid per unit: they pay up to what they believe it costs). */
function groupBelief(funders, g) {
  let s = 0, k = 0;
  for (const f of funders) { const h = f.pool.adults[0]; s += f.weight * believed(h, g); k += f.weight; }
  return k > 0 ? s / k : 0;
}

/**
 * Query (reads the funders' days and hands). The buyer's CEILING per unit of material g (theory1 spec 3.3, switch ceiling): what the funders would pay at most, the cost of doing the work themselves, a day's value of their time over the units their own hands make in a day (sim.js handUnits), weighted by interest.
 * Funders with no site to make it on (no units a day) do not count; null when none can (the caller falls back on the funders' belief). Not bounded by the last ask, so a pile that finds no buyer cannot drag the bid down.
 * @example ceilingPerUnit(w, t, funders, G.stone) // 1.5 when a funder's day is worth 3 coin and their hands dig 2 stone a day
 */
export function ceilingPerUnit(w, t, funders, g) {
  const maker = HAND_MAKER[GOODS[g]];
  if (!maker) return null;
  let s = 0, k = 0;
  for (const f of funders) {
    const h = f.pool.adults[0], units = handUnits(w, t, h, maker);
    if (units > 0) { s += f.weight * dayValue(h, t) / units; k += f.weight; }
  }
  return k > 0 ? s / k : null;
}

/** Command. A funder pays `coin` toward a thing: the household's adults pay `payee` (the richest first), the pledge counts against its month, the project (or the town's subscription books) remember who gave how much, and the first gift is an event "subscribed" with its reason. Returns coin paid. */
function giveTo(w, t, f, payee, coin, what, key, p, units = 0) {
  if (coin <= 0) return 0;
  const paid = payFromAdults(w, f.pool.adults, payee, coin, what, t.id, units);
  f.pool.pledged = (f.pool.pledged || 0) + paid; f.paidNow = (f.paidNow || 0) + paid;
  const gave = p ? (p.gave = p.gave || {}) : ((t.subs = t.subs || {})[key] = (t.subs || {})[key] || {});
  const first = !(f.head in gave);
  gave[f.head] = (gave[f.head] || 0) + paid;
  if (first) log(w, "subscribed", t.id, [f.head], -1, nameOf(w.npcs[f.head]) + "'s household gave to " + (p ? "the " + key + " project" : "the " + key) + " in " + t.name + ": " + f.why + " (" + f.free + " coin free to give this month)", {thing: p ? "project" : key, kind: key, project: p ? p.id : null, weight: f.weight, free: f.free, paid});
  return paid;
}

/**
 * Query. The lowest coin person n would take for a day of service: what else they could earn (the best pay they believe in among the other trades they know), at least a day's meals at the town's prices (hire.js mealFloor).
 * @example reserveDay({job: 11, bp: [8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3], know: []}, {price: [2, 3, 6]}) // see the body: max of 8 (farmer) and the meal floor
 */
export function reserveDay(n, t) {
  let best = mealFloor(t);
  for (const k of split(n).known) { const j = J[k.job]; if (j !== n.job && knows(n, j)) best = Math.max(best, n.bp[j]); }
  return best;
}

/**
 * Command. Person n works a day of service (builder on project p, guard, scribe) for those who want it: the subscribers pay at the midpoint of the worker's ask and what they would all give that day, and only if they would give at least the ask.
 * Returns the coin paid, or -1 when nobody would pay the ask (the worker does not work: unpaid labour is not offered).
 * With ID.v9.payService 0 this formula is off: it collects and pays nothing and returns -1 at once (no pledge, no wage row, no unfunded count).
 * @param {string} key "builder" | "guard" | "scribe" (the thing paid for) @param {string} interest the interestOf key of the funders @param {number} ts the share of a day worked
 */
export function payService(w, t, n, pools, key, interest, p, ts) {
  if (!E.payService) return -1;
  const funders = fundersOf(w, t, pools, interest, p), ask = Math.ceil(reserveDay(n, t) * ts), cheapest = cheapestMeal(t);
  const offer = funders.reduce((s, f) => s + capFor(f, cheapest), 0);
  if (offer < ask || offer <= 0) { t.mk.unfunded[key] = (t.mk.unfunded[key] || 0) + 1; return -1; }
  const price = Math.min(offer, Math.ceil(midpoint(ask, offer)));
  const shares = splitCapped(price, funders.map(f => ({weight: f.weight, cap: capFor(f, cheapest)})));
  let paid = 0;
  funders.forEach((f, i) => { paid += giveTo(w, t, f, n, shares[i], "wage_" + key, key, p); });
  t.mk.serviceCoin[key] = (t.mk.serviceCoin[key] || 0) + paid; t.mk.serviceDays[key] = (t.mk.serviceDays[key] || 0) + 1;
  return paid;
}

/**
 * Query. The buy orders of common work for good g (project materials, the mill's upkeep, the festival's fireworks), in the shape economy.js ordersFor returns, with `funders` (a group pays) and begin/budget/paid/take:
 * begin() fixes the funders' coin when the order meets the sellers, budget() what they can still give, paid(coin, payee, units) splits the bill among them (splitCapped, by interest) and each household pays its share, take(units) puts the goods into the project.
 */
export function projectOrders(w, t, pools, g) {
  const name = GOODS[g], out = [];
  const make = (key, p, q, take, what) => {
    const funders = fundersOf(w, t, pools, key, p).filter(f => E.payProjects || f.own); // payProjects 0: no coded pledge pays for materials, works upkeep or fireworks; a person buying for his own workshop (f.own) is his own act and stays
    if (!funders.length || q <= 0) return;
    const cheapest = cheapestMeal(t), caps = () => funders.map(f => capFor(f, cheapest));
    out.push({payers: [], holder: funders[0].pool.adults[0], g, q, bid: Math.max(E.ceiling && ceilingPerUnit(w, t, funders, g) !== null ? ceilingPerUnit(w, t, funders, g) : groupBelief(funders, g), E.matBid.on && p ? willingPerUnit(caps().reduce((s, c) => s + c, 0), Object.values(p.need).reduce((s, x) => s + Math.max(0, x), 0) / Q, E.matBid.share) : 0), kind: what, project: p, funders, take, begin() {}, budget: () => caps().reduce((s, c) => s + c, 0),
      paid(coin, payee, units) { const shares = splitCapped(coin, funders.map((f, i) => ({weight: f.weight, cap: caps()[i]}))); funders.forEach((f, i) => giveTo(w, t, f, payee, shares[i], what, key, p, i === 0 ? units : 0)); },
      why: {funders: funders.length, weights: +funders.reduce((s, f) => s + f.weight, 0).toFixed(1)}});
  };
  for (const p of t.projects) if (!p.ready && (p.need[name] || 0) > 0 && !p.selfBuilt) make(keyOf(p), p, p.need[name], qty => { p.need[name] -= qty; w.ledger.used[g] += qty; t.usedToday[g] += qty; }, "material");
  for (let k = 0; k < t.works; k++) { const q = (FOOD_WORKS[k].upkeep[name] || 0) * Q; if (q > 0) make("works", null, q, qty => { w.ledger.used[g] += qty; t.usedToday[g] += qty; }, "upkeep_works"); }
  if (g === G.fireworks && t.festival && t.festival.day === w.day) make("festival", null, SHOW_FIREWORKS * Q, qty => { t.festival.bought = (t.festival.bought || 0) + qty; w.ledger.used[g] += qty; t.usedToday[g] += qty; }, "festival");
  return out;
}
