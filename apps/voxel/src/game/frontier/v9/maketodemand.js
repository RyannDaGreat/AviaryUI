// Frontier v9 make to demand (switch makeToDemand = switch B of the three-switch bar; theory34's T34-11 (07-bar), NOT APPROVED BY THE OWNER; far only; default 0 = off bit-for-bit).
// PROBLEM: far makers make to capacity, not to what sells (grain 98 pct put on stalls and withdrawn unsold, a baker baking 63 loaves a day into a stall holding 2,900 unsold loaves).
// RULE, per maker n, units not centi: d = his DISPOSAL a day = his own realized sales (units actually sold, a moving average at the jobPay rate JOBPAY_EMA) + his share of the units buyers asked for and were refused (their bid reached the cheapest ask; a sold-out stall hides demand above what was made, the lost-sales problem) + his household's own use (the share of each make his household kept, same average).
//   Target stock S = d x interval (interval = days until he can make again: 1 for a daily maker, DAYS_PER_YEAR for a farmer, whose next harvest is a farm year away). He makes max(0, S - held) up to capacity; held = his household's store + his stall.
//   His input want is the inputs for that make less the inputs he holds (economy.js: lack = planned x r - held), so planned = the make. The freed hours are simply not worked (idle).
// No new constant: the window is the jobPay EMA (sim.js EMA, passed in as `rate`), the interval is the day or the farm year the code already has. A maker's first day in a job starts D at his capacity (as makeToSales does).
// Not worked out here: a hunter (a hunt is a whole deer or nothing, huntPlan) and services (no output good) are left as they are.
import {ID, JOB, JOBS, J, G, mealsPerUnit} from "./data.js";

/** Pure function. Whether job index j is a maker this rule covers (has an output good, is not a hunter's whole-deer hunt). @example jobMakesToDemand(J.baker) // true; jobMakesToDemand(J.builder) // false (no output) */
export const jobMakesToDemand = j => { const spec = JOB[JOBS[j]]; return !!spec && !!spec.out && !spec.herd; };

/** Query (reads ID.v9.makeToDemand). Whether job index j makes to demand now. */
export const mtdOn = j => !!ID.v9.makeToDemand && jobMakesToDemand(j);

/**
 * Pure function. One step of a moving average: x moves a share `rate` of the way to `signal`.
 * @example avgStep(10, 0, 0.2) // 8
 * @example avgStep(0, 5, 0.2) // 1
 */
export const avgStep = (x, signal, rate) => x + rate * (signal - x);

/**
 * Pure function. Units to make: what he expects to dispose of until he can make again (sold + household use a day, times the days), less what he holds, never below 0, never above capacity.
 * @param {number} sold units sold a day @param {number} use household use a day, units @param {number} interval days until his next make @param {number} held unsold stock (store + stall), units @param {number} capacity units
 * @example unitsToMakeForDemand(10, 2, 1, 0, 100) // 12 (a maker who sold 10 a day and holds none makes about 10 plus his own 2)
 * @example unitsToMakeForDemand(0, 2, 1, 2900, 63) // 0 (a baker with 2,900 unsold loaves and no sales makes none)
 * @example unitsToMakeForDemand(10, 2, 1, 5, 100) // 7 (12 to dispose of less the 5 on hand)
 * @example unitsToMakeForDemand(1, 1, 12, 0, 5) // 5 (a farm year of 24 is wanted; capped by one day's capacity)
 */
export const unitsToMakeForDemand = (sold, use, interval, held, capacity) => Math.max(0, Math.min(capacity, targetStock(sold, use, interval) - held));

/**
 * Pure function. Target stock S: what he expects to dispose of (sold + household use, units a day) until his next make, units. Shared with switch C (askfalls.js).
 * @example targetStock(10, 2, 1) // 12
 * @example targetStock(1, 1, 12) // 24 (a farmer: a farm year)
 */
export const targetStock = (sold, use, interval) => (sold + use) * interval;

/** Query. Target stock S (units) of maker n in job j, null when he has no memory yet (no evidence). @example mtdTargetStock(baker, J.baker, 12) // 12 for a baker who sells 10 and uses 2 a day */
export const mtdTargetStock = (n, j, daysPerYear) => (n.mtd && n.mtd.job === j ? targetStock(n.mtd.sold, n.mtd.use, restockInterval(j, daysPerYear)) : null);

/** Pure function. Days until a maker of job j can make again: a farm year for a farmer (one harvest), a day for every other maker. @example restockInterval(J.baker, 12) // 1; restockInterval(J.farmer, 12) // 12 */
export const restockInterval = (j, daysPerYear) => (j === J.farmer ? daysPerYear : 1);

/**
 * Pure function. The share of capacity he plans to make, for his input order: the make tomorrow, taking his stock as today's stock plus what he makes today less the day's disposal. 1 when capacity is 0.
 * @example nextMakeRatio({sold: 10, use: 2, carry: 12}, 1, 100) // 0.12 (12 on hand after today's make, 12 disposed of by tomorrow: tomorrow's make is 12 of 100)
 * @example nextMakeRatio({sold: 0, use: 0, carry: 2900}, 1, 63) // 0 (the heap: wants no grain)
 */
export const nextMakeRatio = (s, interval, capacity) => (capacity > 0 ? unitsToMakeForDemand(s.sold, s.use, interval, Math.max(0, s.carry - s.sold - s.use), capacity) / capacity : 1);

/**
 * Command. Today's make of maker n in job j (units): starts his memory n.mtd = {job, sold, use, carry} on his first day in the job (sold = capacity) and returns the units to make. Mutates n.mtd (carry = his stock after today's make, read by his input order).
 * @param {number} capacity units he could make today @param {number} held his unsold stock, units @param {number} interval days to his next make
 */
export function mtdPlan(n, j, capacity, held, interval) {
  if (!n.mtd || n.mtd.job !== j) n.mtd = {job: j, sold: capacity, use: 0, carry: 0};
  const m = unitsToMakeForDemand(n.mtd.sold, n.mtd.use, interval, held, capacity);
  n.mtd.carry = held + m;
  return m;
}

/** Command. Learns his household's use: units of today's use (B: the share of today's make the household kept, called where the make is deposited; B2: mtdLearnUse). Mutates n.mtd. */
export function mtdKept(n, keptUnits, rate) { n.mtd.use = avgStep(n.mtd.use, keptUnits, rate); }

// ---- switch B2 (makeToDemandDrew; theory36's T36-7, NOT APPROVED BY THE OWNER): household use is what the household DREW of the good (eaten, baked at home, given away) plus the meals it LACKED, not what it KEPT of the make.
// WHY: kept <= make <= S - held, so on a short day the shortfall is never seen and B's estimate of use can only ratchet down (the lost-sales fault of the buyers, inside the house). Food goods only (a good with no meals per unit keeps B's rule).

/** Query (reads ID.v9.makeToDemandDrew). Whether job index j learns his household's use by B2 (the switch is on, B covers his job, and his output is a food: meals per unit > 0). */
export const mtdDrewOn = j => !!ID.v9.makeToDemandDrew && mtdOn(j) && mealsPerUnit(G[JOB[JOBS[j]].out]) > 0;

/**
 * Pure function. B2's household use of one day, units of his good: what the household drew (eaten, baked, given) plus the meals it lacked at the meals one unit gives.
 * @param {number} drew units of his good the household drew today (eaten + baked + given away) @param {number} lackMeals meals the household lacked today (all its members) @param {number} mealsPerUnit_ meals one unit gives (> 0)
 * @example householdUse(1.5, 3, 0.75) // 5.5 (ate 1.5 fish and lacked 3 meals = 4 more fish)
 * @example householdUse(2, 0, 1) // 2 (a full day: just what was drawn)
 */
export const householdUse = (drew, lackMeals, mealsPerUnit_) => drew + lackMeals / mealsPerUnit_;

/** Command. Adds q centi-units of good g drawn by the household today (eaten or baked) to its pool's tally. Mutates pool.drew. @example noteDrew(pool, G.fish, 150) // pool.drew[G.fish] is 150 */
export function noteDrew(pool, g, q) { (pool.drew ??= {})[g] = (pool.drew[g] ?? 0) + q; }

/** Command. Adds meals a member of the household lacked today to its pool's tally. Mutates pool.lack. @example noteLack(pool, 0.5) // pool.lack is 0.5 */
export function noteLack(pool, meals) { pool.lack = (pool.lack ?? 0) + meals; }

const GAVE = new WeakMap(); // world -> {day, byPerson: Map(person id -> {good id -> centi-units given away today})}; today's gifts, dropped when the day changes

/** Command. Person `id` gave q centi-units of good g away today (help.js moveFood, kind "gift"). Mutates the day's gift tally of the world. */
export function noteGave(w, id, g, q) {
  let day = GAVE.get(w);
  if (!day || day.day !== w.day) GAVE.set(w, day = {day: w.day, byPerson: new Map()});
  const row = day.byPerson.get(id) ?? day.byPerson.set(id, {}).get(id);
  row[g] = (row[g] ?? 0) + q;
}

/** Query. Centi-units of good g person `id` gave away today. @example gaveToday(w, 7, G.fish) // 0 when he gave nothing */
export const gaveToday = (w, id, g) => { const day = GAVE.get(w); return day && day.day === w.day ? (day.byPerson.get(id)?.[g] ?? 0) : 0; };

/**
 * Command. After the day's eating: every food maker (mtdDrewOn) learns his household's use from the pool's tally (what it drew of his good plus the gifts its members gave, and the meals it lacked). Mutates n.mtd.use.
 * @param {object} w world @param {object} pools the day's household pools (goods.js buildPools) @param {number} Q centi per unit @param {number} rate the moving-average rate
 */
export function mtdLearnUse(w, pools, Q, rate) {
  for (const p of pools.all) for (const m of p.members) {
    if (!m.mtd || m.mtd.job !== m.job || !mtdDrewOn(m.job)) continue;
    const g = G[JOB[JOBS[m.job]].out], drew = ((p.drew?.[g] ?? 0) + p.members.reduce((s, x) => s + gaveToday(w, x.id, g), 0)) / Q;
    mtdKept(m, householdUse(drew, p.lack ?? 0, mealsPerUnit(g)), rate);
  }
}

/**
 * Query (reads ID.v9.makeToDemand). The share of capacity maker n in job j plans to make tomorrow (what his input order scales by); 1 with the switch off or before his first plan.
 * @param {number} capacity units he could make in the month
 */
export const mtdRatio = (n, j, capacity, daysPerYear) => (mtdOn(j) && n.mtd && n.mtd.job === j ? nextMakeRatio(n.mtd, restockInterval(j, daysPerYear), capacity) : 1);

/**
 * Pure function. Each maker's share of the units buyers asked for and were refused today (unmet): in proportion to the units each sold (the buyers they would have turned to are the ones who bought from them), equally when nobody sold.
 * @example unmetShares([6, 2], 4) // [3, 1]
 * @example unmetShares([0, 0], 4) // [2, 2] (nobody sold: equal shares)
 * @example unmetShares([], 4) // []
 */
export const unmetShares = (sold, unmet) => { const total = sold.reduce((a, b) => a + b, 0); return sold.map(s => (total > 0 ? unmet * s / total : unmet / sold.length)); };

/**
 * Pure function (T35-7). Each maker's lost sales from the day's refused orders: a refused order's units go ONLY to the makers who were stocked out at an ask at or under its bid (stockedOut(i, bid)), split by their sales (unmetShares), equally when none sold; a maker who still held stock gets none (that buyer turned down his price: evidence for askFalls).
 * @param {number[]} sold units each maker sold today @param {{units: number, bid: number}[]} refused today's refused orders @param {function} stockedOut (makerIndex, bid) -> true when he had no stock left at an ask <= bid
 * @example refusedShares([6, 2], [{units: 4, bid: 9}], (i, bid) => true) // [3, 1]
 * @example refusedShares([6, 2], [{units: 4, bid: 9}], (i, bid) => i === 1) // [0, 4] (maker 0 still held stock)
 * @example refusedShares([6, 2], [{units: 4, bid: 9}], () => false) // [0, 0]
 */
export function refusedShares(sold, refused, stockedOut) {
  const extra = sold.map(() => 0);
  for (const r of refused) {
    const who = sold.map((s, i) => i).filter(i => stockedOut(i, r.bid));
    unmetShares(who.map(i => sold[i]), r.units).forEach((u, k) => { extra[who[k]] += u; });
  }
  return extra;
}

/**
 * Query. True when maker m of good g has no stock left after the auction (nothing held at home, nothing still listed) and had a listing at an ask at or under bid (or no listing at all today).
 * @param {object} m the maker @param {number} g good id @param {object[]} sellers the day's listings [{c: [id, centi, askK], who, ask}] @param {number} bid
 */
export function stockedOutAt(m, g, sellers, bid) {
  const mine = sellers.filter(x => x.who === m);
  return m.hold[g] + mine.reduce((s, x) => s + x.c[1], 0) === 0 && (mine.length === 0 || mine.some(x => x.ask <= bid)); // no listing today and nothing held: no ask contradicts the bid (Not approved by the owner)
}

/**
 * Command. After the day's auction of good g: every maker of g who makes to demand learns his demand: the units he actually sold plus his share (refusedShares) of the units buyers asked for and were refused. Mutates n.mtd.sold.
 * @param {object[]} list the town's people @param {number} g good id @param {function} outOf job index -> output good id (-1 none) @param {object[]} sellers the day's listings [{c: [id, centi, askK], who, ask}] @param {Map} before listing -> centi before the auction @param {number} Q centi per unit @param {number} rate the moving-average rate @param {{units: number, bid: number}[]} refused today's orders left short whose bid reached the cheapest ask
 */
export function mtdSold(list, g, outOf, sellers, before, Q, rate, refused) {
  const makers = list.filter(m => m.mtd && m.mtd.job === m.job && outOf(m.job) === g);
  const sold = makers.map(m => sellers.reduce((s, x) => (x.who === m ? s + (before.get(x) - x.c[1]) / Q : s), 0));
  const extra = refusedShares(sold, refused, (i, bid) => stockedOutAt(makers[i], g, sellers, bid));
  makers.forEach((m, i) => { m.mtd.sold = avgStep(m.mtd.sold, sold[i] + extra[i], rate); });
}
