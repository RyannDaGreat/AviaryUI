// Frontier v9 HIRE1 (switch ID.v9.hire1, off by default; far only; invented, NOT approved by the owner; theory seat's ruling, spec row T38-3).
// The owner's rule: people pay each other. No town store, no town treasury, no pot, no levy. Before this switch the NUMBER of builder posts was a town plan (sim.js allocate: backlog / BUILD_HORIZON) and only the pay was person to person
// (commons.js payService). With it on, a post exists only where a NAMED hirer's offer is at least what the hand's day is worth to him (hire.js dayValue).
//   offer = the hirer's reservation value = the cost the output saves him, from the sim's own functions: for a house, the cost of his own labour to build it (he would build it himself: hire.js diyProgress, SELF_BUILD_SHARE x dayValue).
//   h1 the offer names the hirer household, the hand, the want (house), the wage in coin and the output's owner (the hirer).
//   h2 the hand takes it iff wage >= his dayValue; the hirer offers iff his value of the hand's day >= wage. wage = the midpoint of the hand's ask and the hirer's value, in whole coin, never above the value.
//   h3 the coin goes from the hirer's household to the hand (payFromAdults, ledger row "hire1_builder"); nobody holds a pot and the town's balance is 0.
//   h4 the planner lines for builders and for spare hands to food are never reached with the switch on (counters w.h1.planner prove it).
//   h5 a hand with no offer does his own work: when his day is worth only a day's meals (dayValue = mealFloor) he grows food for his own household (sim.js handGrow); a hand whose belief is above the meal floor idles and his belief falls (settlePay), which moves him (mind.js).
// The finished house is the hirer household's home (its head's home is set to the new house; sim.js homes() keeps it).
// Slice 2 built guards (escort private, patrol public), slice 3 scribes (book value, below). NOT built (left to later seats): roads, walls, halls and the other public things: the sim gives them no effect for a household, so their value is 0 and no builder is posted for them.
// The materials of the house are still paid by the interested households (commons.js projectOrders): this file hires the LABOUR only.
import {ID, J, G, JOBS, ADULT_AGE, MIND, THREAT_DECAY, decayOf, SKILL_BASE, SKILL_SPAN, SKILL_GAIN, BOOK_MULT, BOOK_MIN_LEVEL, BOOK_DAYS, WORK_AGE, DAYS_PER_YEAR, FOODS, mealCostOf, FARM_SEASON} from "./data.js";
import {dayValue, mealFloor, diyProgress, workRate, relationOf} from "./hire.js";
import {coinOf, payFromAdults, midpoint} from "./economy.js";
import {ageOf} from "./world.js";
import {SELF_BUILD_SHARE, skillF, mealsOf, edgesOf, tripDays, handUnits, handMake, handSpeed, mainLabor, seasonOf} from "./sim.js";
import {output, richness} from "./econ.js";
import {heldMeals} from "./goods.js";
import {cheapestMeal} from "./commons.js";

/** Pure function. Whether the hire1 switch is on. @example hire1On() // false (default) */
export const hire1On = () => ID.v9.hire1 === 1;

/**
 * Command. The world's HIRE1 counters, made on first use (only worlds with the switch on have them, so the digests of off worlds stay).
 * planner: times a planner line was reached while the switch is on (must stay 0); hires and coin: builder days hired and coin paid; idle: hands the board left without a post; own: days a hand with no offer grew food for his household; homes: houses that became the hirer's home.
 * @returns {{planner: object, hires: object, coin: object, idle: number, unfilled: object, own: object, homes: number, taken: {day: number, ids: number[]}}}
 */
export function h1Of(w) {
  return w.h1 ??= {planner: {guard: 0, builder: 0, scribe: 0, food: 0}, hires: {builder: 0, guard: 0, scribe: 0}, coin: {builder: 0, guard: 0, scribe: 0}, idle: 0, unfilled: {builder: 0, guard: 0, scribe: 0}, books: 0, own: {food: 0}, homes: 0, groups: {solo: 0, shared: 0}, escort: {given: 0, denied: 0}, taken: {day: -1, ids: []}};
}

/** Command. Counts a planner line reached with the switch on (kind: guard, builder, scribe, food). Does nothing with it off. @example h1Planner(w, "builder") // w.h1.planner.builder++ when on */
export function h1Planner(w, kind) { if (hire1On()) h1Of(w).planner[kind]++; }

/**
 * Pure function. The wage in whole coin for a day: the midpoint of the hand's ask and the hirer's value of the day, rounded up, never above the value (rounded down).
 * @example wageFor(4, 10) // 7
 * @example wageFor(4, 5.5) // 5 (the value rounded down is the most the hirer pays)
 */
export const wageFor = (ask, value) => Math.min(Math.floor(value), Math.ceil(midpoint(ask, value)));

/** Pure function. h2, the hand's side: he takes the job iff the wage is at least what his day is worth to him. @example handTakes(7, 4) // true @example handTakes(3, 4) // false */
export const handTakes = (wage, ask) => wage >= ask;

/** Pure function. h2, the hirer's side: he offers iff his value of the day is at least the wage. @example hirerOffers(10, 7) // true @example hirerOffers(6, 7) // false */
export const hirerOffers = (value, wage) => value >= wage;

/**
 * Pure function. The cost of a unit of labour done by one's own hands: what the hands' time is worth (rows' value) over the labour they put on (rows' rate). null when the hands put on none (no offer can be valued).
 * @param {{value: number, rate: number}[]} rows - value: coin the hand gives up for the share of the day; rate: labour the hand adds in it
 * @example labourCost([{value: 4, rate: 0.5}, {value: 2, rate: 0.5}]) // 6 (6 coin of time for 1 labour)
 * @example labourCost([]) // null
 */
export function labourCost(rows) {
  const rate = rows.reduce((s, r) => s + r.rate, 0);
  return rate > 0 ? rows.reduce((s, r) => s + r.value, 0) / rate : null;
}

/**
 * Pure function. The household that hires for a house: the one with the most members without a bed that holds any coin; ties by more coin, then the lower head id. -1 when there is none.
 * @param {{head: number, bedless: number, coin: number}[]} rows
 * @example pickHirer([{head: 3, bedless: 1, coin: 50}, {head: 5, bedless: 2, coin: 10}, {head: 9, bedless: 3, coin: 0}]) // 5
 * @example pickHirer([{head: 3, bedless: 0, coin: 50}]) // -1
 */
export function pickHirer(rows) {
  const ok = rows.filter(r => r.bedless > 0 && r.coin > 0).sort((a, b) => b.bedless - a.bedless || b.coin - a.coin || a.head - b.head);
  return ok.length ? ok[0].head : -1;
}

/** Query. Whether a person is at home in their town (the test selfBuild uses). @example athome({away: -1}) // true */
const athome = n => n.away < 0 && n.away !== -2;

/** Query. A household's grown members at home: the hands that would build its house. */
const handsOf = (w, fam) => fam.filter(n => ageOf(w, n) >= ADULT_AGE && athome(n));

/** Query. The coin the household's grown members hold. */
const coinOfFam = (w, fam) => coinOf(fam.filter(n => ageOf(w, n) >= ADULT_AGE));

/**
 * Query. The cost to a household of a unit of house labour done with its own hands (labourCost over its hands at home, hire.js diyProgress and SELF_BUILD_SHARE x dayValue); null when it has no hands at home.
 * @param {object} t town @param {object[]} fam household members
 */
export const unitCostOf = (w, t, fam) => labourCost(handsOf(w, fam).map(n => ({value: SELF_BUILD_SHARE * dayValue(n, t), rate: diyProgress(n)})));

/**
 * Command (fixes p.h1hirer on first use, or again when the hirer is gone). The head of the household that hires for house project p: pickHirer over the town's households (`fams`, member arrays, head first), judged by the beds of the last night.
 * @returns {number} head id, -1 when no household lacks a bed and holds coin
 */
function hirerOf(w, t, p, fams) {
  const cur = p.h1hirer === undefined ? null : w.npcs[p.h1hirer];
  if (cur && cur.alive && cur.town === t.id && fams.some(f => f[0].id === p.h1hirer)) return p.h1hirer;
  p.h1hirer = pickHirer(fams.map(f => ({head: f[0].id, bedless: f.filter(n => n.bed < 0).length, coin: coinOfFam(w, f)})));
  return p.h1hirer;
}

/**
 * Command (fixes p.h1hirer). The open house offers of a town today: each ready new-house project with a hirer household that has hands to value its own labour by. One per project.
 * @param {object[][]} fams the town's households, head first @returns {{p: object, head: number, fam: object[], unit: number}[]} unit: the hirer's cost of a unit of labour
 */
export function houseOffers(w, t, fams) {
  const out = [];
  for (const p of t.projects) {
    if (p.kind !== "house" || !p.ready) continue;
    const head = hirerOf(w, t, p, fams);
    if (head < 0) continue;
    const fam = fams.find(f => f[0].id === head), unit = unitCostOf(w, t, fam);
    if (unit !== null) out.push({p, head, fam, unit});
  }
  return out;
}

/**
 * Command (fixes hirers). How many builder posts the town has today: the house offers whose value of a full labour day is at least the cheapest day a hand could ask (the meal floor) and whose hirer can pay that much.
 * Replaces the planner's backlog / BUILD_HORIZON.
 */
export function builderPosts(w, t, fams) {
  const floor = Math.ceil(mealFloor(t));
  return houseOffers(w, t, fams).filter(o => hirerOffers(o.unit, floor) && coinOfFam(w, o.fam) >= floor).length;
}

/**
 * Command. Builder n offers a day (share ts) to the house offers of the town: he takes the one that pays most whose wage he accepts (h2); the hirer household pays him (h3). Each offer takes one hand a day.
 * Returns the project he works on, or null when no offer pays him (he does not work it).
 * @param {object[]} able the ready projects he can build @param {{all: object[]}} pools the day's household pools @param {number} ts the share of the day he works
 */
export function takeBuild(w, t, n, able, pools, ts) {
  const h1 = h1Of(w);
  if (h1.taken.day !== w.day) h1.taken = {day: w.day, ids: []};
  const ask = dayValue(n, t) * ts, rate = workRate(n) * ts;
  let best = null;
  for (const o of houseOffers(w, t, pools.all.map(q => q.members))) {
    if (!able.includes(o.p) || h1.taken.ids.includes(o.p.id) || o.fam.includes(n)) continue;
    const wage = wageFor(ask, o.unit * rate);
    if (!handTakes(wage, ask) || !hirerOffers(o.unit * rate, wage) || coinOfFam(w, o.fam) < wage) continue;
    if (!best || wage > best.wage) best = {o, wage};
  }
  if (best && saleBeats(w, t, n, ts, best.wage)) return null; // farmSale: his food work for sale pays more than this offer
  if (!best) { h1.unfilled.builder++; return null; }
  const paid = payFromAdults(w, best.o.fam.filter(m => ageOf(w, m) >= ADULT_AGE), n, best.wage, "hire1_builder", t.id);
  if (paid !== best.wage) throw new Error("frontier v9 hire1: " + best.o.head + "'s household could not pay the " + best.wage + " coin it offered (paid " + paid + ")");
  h1.taken.ids.push(best.o.p.id); h1.hires.builder++; h1.coin.builder += paid;
  return best.o.p;
}

/**
 * Query. Whether a household cannot pay for tomorrow's meals: the meals its members hold plus its grown members' coin at the cheapest meal price are fewer than one day's meals for all its members (mealsOf by age).
 * @param {object[]} fam household members (the household's pool members)
 * @example householdShort(w, t, fam) // true for a household of 2 adults holding 0 meals and 0 coin
 */
export function householdShort(w, t, fam) {
  const need = fam.reduce((s, m) => s + mealsOf(ageOf(w, m)), 0);
  return heldMeals(fam) + coinOfFam(w, fam) / cheapestMeal(t) < need;
}

/**
 * Command. h5: a hand with no offer today. When his household cannot pay for tomorrow's meals (householdShort), or when his day is worth only a day's meals (dayValue = mealFloor), he grows food for his own household (sim.js handGrow, a share ts of his day), whatever he believes his day is worth: a man with nothing to eat does not wait for a wage. Otherwise he idles and his belief of his job's pay falls.
 * @param {function} grow (w, t, n, share) -> centi-units made, sim.js handGrow
 * @param {object[]} fam his household's members
 * @returns {boolean} whether he made food
 */
export function ownWork(w, t, n, ts, grow, fam) {
  const h1 = h1Of(w), sale = saleOffer(w, t, n, ts), forSale = sale !== null && handTakes(sale.worth, dayValue(n, t) * ts);
  if (dayValue(n, t) > mealFloor(t) && !householdShort(w, t, fam) && !forSale) { h1.idle++; return false; }
  if (sale?.noSite) h1.own.noField = (h1.own.noField ?? 0) + 1; // farmSale2: a hand-day whose food work for sale was worth 0 for want of a field site and a fish site
  if (forSale) { handMake(w, t, n, ts, sale.good, sale.job, sale.units); noteSaleLabor(w, t, J[sale.job], ts); h1.own.sale = (h1.own.sale ?? 0) + 1; return true; } // farmSale: he makes what he can sell, beyond his household's own need (farmSale2: sale.units = the marginal yield, and his time enters H' for the hands after him today)
  grow(w, t, n, ts); h1.own.food++;
  return true;
}

/**
 * Query (switch farmSale; invented, NOT approved by the owner; theory seat's T43-5 cause). The food work a hand n could do today for sale, as an offer beside the hire offers: his yield per day of the work (sim.js handUnits: the town farmers' average, no site or field check; farmSale2: saleYield) x the share ts of the day x the price POSTED in his own town (t.price). He knows his yield and his town's posted prices, nothing else: never town totals, the planner's need[] or openings.
 * Returns the better of grain and fish, or null with the switch off. Throws when the town posts no finite price (no silent fallback).
 * There is NO field check with farmSale alone: handUnits is the town farmers' average yield (hand switch on) or the flat base rate (off), for a hand with or without a site. With farmSale2 the yield is saleYield (marginal, 0 without a site).
 * @param {object} n person @param {number} ts share of the day @returns {{good: number, job: string, worth: number, units?: number, noSite?: boolean}|null} worth in coin for the share ts of the day; units (farmSale2 only) = units a whole day of that work gives him; noSite (farmSale2 only) = the town has neither field nor fish site
 * @example saleOffer(w, t, hand, 1) // {good: G.grain, job: "farmer", worth: 6.4} for a hand who makes 3.2 grain a day in a town that posts 2 coin a unit; null while ID.v9.farmSale is 0
 */
export function saleOffer(w, t, n, ts) {
  if (ID.v9.farmSale !== 1) return null;
  const marginal = ID.v9.farmSale2 === 1;
  let best = null;
  for (const [g, job] of [[G.grain, "farmer"], [G.fish, "fisher"]]) {
    if (!Number.isFinite(t.price[g])) throw new Error("frontier v9 hire1 farmSale: town " + t.id + " posts no price for " + g);
    const units = marginal ? saleYield(w, t, n, job, ts) : handUnits(w, t, n, job), worth = units * ts * t.price[g];
    if (!best || worth > best.worth) best = marginal ? {good: g, job, worth, units} : {good: g, job, worth};
  }
  if (marginal) best.noSite = [J.farmer, J.fisher].every(j => richness(t, j) <= 0);
  return best;
}

/**
 * Query (switch farmSale2; invented, NOT approved by the owner; theory seat's T45-10). The units a whole day of food work gives hand n at the margin: what one more hand adds to the town's output of that work, per unit of his time, times the season (farmer) and his hand speed.
 * (output(t, j, H' + ts) - output(t, j, H')) / ts x season x handSpeed, H' = the town's job holders of j (weighted by their time, sim.js mainLabor) + the for-sale hands already at it today (noteSaleLabor, weighted by ts).
 * 0 when the town has no site for it (richness 0: no fertile land for grain, no water for fish). The sim keeps no record of who may use which field or shore (t.fieldReg exists only under farmField, which no arm of the tables uses), so the strictest true check is the town's own site.
 * No seed is taken off: a hand's food work (sim.js handMake) has no seed rule (seed exists only in a farmer's sowing under farmV2).
 * @param {string} jobName "farmer" (grain) or "fisher" (fish) @param {number} ts share of his day
 * @returns {number} units a whole day gives him
 * @example saleYield(w, t, hand, "farmer", 1) // 2.1 in a town with 9 farmers on a site where output(10) - output(9) = 2.8 and a novice's speed of 0.75; 0 in a town with no fertile land
 */
export function saleYield(w, t, n, jobName, ts) {
  const j = J[jobName];
  if (richness(t, j) <= 0) return 0;
  const h = jobHands(w, t, j) + saleLabor(w, t, j);
  return (output(t, j, h + ts) - output(t, j, h)) / ts * (j === J.farmer ? FARM_SEASON[seasonOf(w.day)] : 1) * handSpeed(n, j);
}

/**
 * Query. The town's holders of job j in time: each weighted by his labour (sim.js mainLabor), as work() counts them.
 * @example jobHands(w, t, J.farmer) // 9.5 with 9 full-time farmers and one at half time
 */
export const jobHands = (w, t, j) => w.living.reduce((s, m) => s + (m.alive && m.town === t.id && m.job === j ? mainLabor(m) : 0), 0);

/**
 * Query. Time (days) the town's hands have put into food work of job j for sale so far today (farmSale2).
 * @example saleLabor(w, t, J.farmer) // 0 on a day nobody has sold farm work yet
 */
export const saleLabor = (w, t, j) => (t.sale2?.day === w.day ? t.sale2.labor[j] ?? 0 : 0);

/**
 * Command (mutates t.sale2, only with farmSale2 on). A hand has put share ts of his day into food work of job j for sale: it enters H' of every hand deciding after him today.
 * @example noteSaleLabor(w, t, J.farmer, 1) // saleLabor(w, t, J.farmer) is 1 more for the rest of the day
 */
export function noteSaleLabor(w, t, j, ts) {
  if (ID.v9.farmSale2 !== 1) return;
  if (t.sale2?.day !== w.day) t.sale2 = {day: w.day, labor: {}};
  t.sale2.labor[j] = (t.sale2.labor[j] ?? 0) + ts;
}

/**
 * Query. Whether food work for sale pays hand n more than the best hire offer he holds (wage for the share ts of his day): he then declines the offer and works for himself (ownWork). Always false with farmSale off.
 * @example saleBeats(w, t, hand, 1, 4) // true when his food work for sale is worth more than 4 coin a day
 */
export const saleBeats = (w, t, n, ts, wage) => { const s = saleOffer(w, t, n, ts); return s !== null && s.worth > wage; };

/**
 * Pure function. h6: whether a hand may take the job trader: his coin covers the trade stake AND the meals of his own round trip. The meal term has a hard reason: on the road he eats from his own purse (travelfood.js), and a man with no food on the road dies.
 * Not approved by the owner: the stake (MIND.tradeStake 30) is an unexplained limit kept as found.
 * @param {number} coin his purse @param {number} stake MIND.tradeStake @param {number} days trip days of the shortest road he knows @param {number} meal coin of the cheapest meal he sees posted in his town
 * @example mayTrade(100, 30, 4, 2) // true (needs 30 + 2 x 4 x 2 = 46)
 * @example mayTrade(40, 30, 4, 2) // false (has the stake, not the road meals)
 * @example mayTrade(500, 30, Infinity, 2) // false (a town with no road: no trip to eat on)
 */
export const mayTrade = (coin, stake, days, meal) => coin >= stake + 2 * days * meal;

/**
 * Query. h6: whether person n may take the job trader in town t: mayTrade with the shortest road out of t and the cheapest meal at t's posted prices (what he sees in his own town; never a town total).
 * @example canTrade(w, t, n) // false for a hand with 40 coin in a town whose shortest road is 4 days and whose cheapest meal is 2 coin
 */
export function canTrade(w, t, n) {
  const days = Math.min(Infinity, ...edgesOf(w, t.id).map(tripDays)), meal = Math.min(...FOODS.map(g => mealCostOf(t.price[g], g, false)));
  return mayTrade(n.coin, MIND.tradeStake, days, meal);
}

/**
 * Command. A finished house project p makes the hirer household its home: the head's home is the new house (the last one) and homes() keeps it. Nothing for a project with no hirer.
 * @param {object} t town (t.houses already counts the new house)
 */
export function houseFinished(w, t, p) {
  if (p.h1hirer === undefined || p.h1hirer < 0) return;
  const head = w.npcs[p.h1hirer];
  if (!head.alive || head.town !== t.id) return;
  head.home = t.houses - 1; head.homeTown = t.id; h1Of(w).homes++;
}

// ---------------------------------------------------------------- slice 2: guards
// A guard-day is worth to a household its raid-loss accumulator a (the value of what bandits took from its traders, decaying THREAT_DECAY a day) x (1 - decay) x (1 - MIND.escortCut): the loss it expects to avoid a day with an escort.
// A household pays a guard only when its OWN value is at least its share; households tied to each other (kin or friends) may each pay a share toward one guard: never a levy, nobody is made to pay.
// The escort is private: a trader's escort is a guard his household paid today. The patrol (pressure on the camps) is public: whoever the guard works for, the camps feel it. Expect the patrol to FALL (a free rider pays nothing): the counters print it, nothing is done about it.

/** Query. A person's raid-loss accumulator: coin of value taken from them on the road, fading; absent until the first robbery (0 then). @example lossOf({}) // 0 */
const lossOf = n => (n.h1loss === undefined ? 0 : n.h1loss);

/** Command. A trader was robbed of `value` coin: it adds to his accumulator (his household's value of a guard is the sum over its members). */
export function noteRaid(n, value) { n.h1loss = lossOf(n) + value; }

/** Command. The daily fade of every accumulator of `people` (the same THREAT_DECAY the town's threat fades by). */
export function decayLosses(people) { for (const n of people) if (n.h1loss !== undefined) n.h1loss *= decayOf(THREAT_DECAY); }

/**
 * Query (reads ID.v9.unitsFix through decayOf, MIND.escortCut). What a guard-day is worth to a household with accumulator a: a x (1 - decay) x (1 - escortCut).
 * @example guardValue(100) // 2.1 (100 x 0.03 x 0.7)
 */
export const guardValue = a => a * (1 - decayOf(THREAT_DECAY)) * (1 - MIND.escortCut);

/**
 * Pure function. How many households pay one guard: the largest m such that the m-th largest value is at least the equal share ceil(wage / m) (each pays iff his own value >= his share). 0 when no group of them can.
 * @example sharesFor(6, [3, 3, 3]) // 3 (none would pay 6 alone, each pays 2 together)
 * @example sharesFor(6, [5, 1, 1]) // 0
 * @example sharesFor(4, [9, 1]) // 1 (the rich one pays all four; the poor one's share 2 is above his value)
 */
export function sharesFor(wage, values) {
  const v = values.slice().sort((a, b) => b - a);
  for (let m = v.length; m >= 1; m--) if (v[m - 1] >= Math.ceil(wage / m)) return m;
  return 0;
}

/**
 * Pure function. A wage in whole coin split among m payers as evenly as whole coin allows, the first payers (the highest values) paying the extra coin.
 * @example splitWage(7, 3) // [3, 2, 2]
 */
export const splitWage = (wage, m) => Array.from({length: m}, (_, i) => Math.floor(wage / m) + (i < wage % m ? 1 : 0));

/**
 * Pure function. Connected groups of items under a tie relation (a tie to any member joins the group), each as the item indices in order, groups by their first index.
 * @example groupsOf(4, (a, b) => Math.abs(a - b) === 1) // [[0, 1, 2, 3]] (0-1, 1-2, 2-3 are tied)
 * @example groupsOf(3, () => false) // [[0], [1], [2]]
 */
export function groupsOf(n, tied) {
  const seen = new Array(n).fill(false), out = [];
  for (let i = 0; i < n; i++) {
    if (seen[i]) continue;
    const group = [i]; seen[i] = true;
    for (let k = 0; k < group.length; k++) for (let j = 0; j < n; j++) if (!seen[j] && tied(group[k], j)) { seen[j] = true; group.push(j); }
    out.push(group.sort((a, b) => a - b));
  }
  return out;
}

/**
 * Query. The guard offers of a town: households with a raid loss and coin, grouped by ties (kin or friends: hire.js relationOf); each group is one offer to one guard, each household's value capped by its coin.
 * @param {object[][]} fams households, head first @param {object|null} guard a guard whose own household does not pay him
 * @returns {{key: string, rows: {fam: object[], head: number, value: number}[]}[]} key "g<lowest head id>" names the offer for the day's one-hand-per-offer rule
 */
export function guardOffers(w, fams, guard) {
  const rows = fams.filter(f => !f.includes(guard)).map(f => ({fam: f, head: f[0].id, value: Math.min(guardValue(f.reduce((s, n) => s + lossOf(n), 0)), coinOfFam(w, f))})).filter(r => r.value > 0);
  const tied = (a, b) => rows[b].fam.some(m => relationOf(rows[a].fam, m) !== "stranger");
  return groupsOf(rows.length, tied).map(g => ({key: "g" + Math.min(...g.map(i => rows[i].head)), rows: g.map(i => rows[i])}));
}

/**
 * Query. How many guard posts the town has today: the offers that a hand asking only the meal floor could take (some of the group can pay the floor wage). Replaces the planner's round(threat / THREAT_PER_GUARD).
 */
export function guardPosts(w, t, fams) {
  const floor = Math.ceil(mealFloor(t));
  return guardOffers(w, fams, null).filter(o => sharesFor(wageFor(floor, o.rows.reduce((s, r) => s + r.value, 0)), o.rows.map(r => r.value)) > 0).length;
}

/**
 * Command. Guard n offers a day (share ts): he takes the group offer that pays most whose wage he accepts; each paying household gives its share (payFromAdults, ledger row hire1_guard) and the guard remembers whom he works for today (n.h1for), which is who his escort serves.
 * Returns whether he works (the patrol itself is public: sim.js applies it to the camps whoever paid).
 */
export function takeGuard(w, t, n, pools, ts) {
  const h1 = h1Of(w);
  if (h1.taken.day !== w.day) h1.taken = {day: w.day, ids: []};
  const ask = dayValue(n, t) * ts;
  let best = null;
  for (const o of guardOffers(w, pools.all.map(q => q.members), n)) {
    if (h1.taken.ids.includes(o.key)) continue;
    const rows = o.rows.map(r => ({...r, value: r.value * ts})), wage = wageFor(ask, rows.reduce((s, r) => s + r.value, 0));
    const m = sharesFor(wage, rows.map(r => r.value));
    if (m < 1 || !handTakes(wage, ask)) continue;
    if (!best || wage > best.wage) best = {o, rows, wage, m};
  }
  if (best && saleBeats(w, t, n, ts, best.wage)) return false; // farmSale: his food work for sale pays more than this offer
  if (!best) { h1.unfilled.guard++; return false; }
  const payers = best.rows.slice().sort((a, b) => b.value - a.value || a.head - b.head).slice(0, best.m), amounts = splitWage(best.wage, best.m);
  let paid = 0;
  payers.forEach((r, i) => { paid += payFromAdults(w, r.fam.filter(m => ageOf(w, m) >= ADULT_AGE), n, amounts[i], "hire1_guard", t.id); });
  if (paid !== best.wage) throw new Error("frontier v9 hire1: the households of guard offer " + best.o.key + " could not pay the " + best.wage + " coin they offered (paid " + paid + ")");
  h1.taken.ids.push(best.o.key); h1.hires.guard++; h1.coin.guard += paid; h1.groups[best.m > 1 ? "shared" : "solo"]++;
  n.h1for = {day: w.day, heads: payers.map(r => r.head)};
  return true;
}

/**
 * Command. The escort of trader n of town t: a guard at home whom the trader's household paid yesterday or today (n.h1for names the heads), or null (counted as denied). The fee MIND.escortFee is the sim's own, paid by the caller.
 * @param {object[]} list the town's people
 */
export function escortPaid(w, n, list) {
  const g = list.find(m => m.job === J.guard && m.away < 0 && m.h1for && m.h1for.day >= w.day - 1 && m.h1for.heads.includes(n.head)) || null;
  h1Of(w).escort[g ? "given" : "denied"]++;
  return g;
}

// ---------------------------------------------------------------- slice 3: scribes
// A book is worth to a household what its members' faster learning earns them: for each grown member who works the book's topic below its level, his day's output (his dayValue) x the extra output over his remaining working days when learn() runs with the book (x BOOK_MULT while his skill is below the level) rather than without.
// Output scales with skillF(skill) (sim.js), so the extra output in days of today's output = (sum skillF with the book - without) / skillF(now); both sums have a closed form (the gain rule is ds/dt = SKILL_GAIN x (1 - s/120) x mult).
// A hirer offers for a scribe's day min(value of the book, his own cost of writing it) x (the share of a book that day writes); his own cost = BOOK_DAYS days of his cheapest hand's dayValue. The book goes on the hirer HEAD's shelf (head.h1shelf, book ids); learn() reads the learner's own household shelf as well as the library.
// The library bounty is untouched (a notice nobody funds); with the switch on no scribe writes for the library. A scribe with no offer works for himself (ownWork). A book on a shelf whose head dies or whose household changes head is lost to the next household (the sim keeps no house inventory of books).

const SKILL_CEILING = 120; // the 120 in sim.js learn(): the gain is SKILL_GAIN x (1 - skill / 120)

/**
 * Pure function. Sum over `days` days of skillF(s) for a worker whose skill learns at `mult` x the plain rate (ds/dt = SKILL_GAIN x mult x (1 - s/120)), from skill s0, one full day of work each day.
 * @example skillSum(50, 0, 1) // 0
 * @example Math.abs(skillSum(50, 1, 1) - skillF(50)) < 0.01 // true (one day is about one day's skillF)
 */
export function skillSum(s0, days, mult) {
  const r = SKILL_GAIN * mult / SKILL_CEILING;
  return SKILL_BASE * days + SKILL_SPAN / 100 * (SKILL_CEILING * days - (SKILL_CEILING - s0) * (1 - Math.exp(-r * days)) / r);
}

/** Pure function. The skill after `days` days of learning at `mult` x the plain rate from s0. @example skillAt(0, 0, 3) // 0 */
const skillAt = (s0, days, mult) => SKILL_CEILING - (SKILL_CEILING - s0) * Math.exp(-SKILL_GAIN * mult / SKILL_CEILING * days);

/**
 * Pure function. The extra output, in days of today's output, a worker at skill s0 makes over `days` working days when he learns with a book of `level` (BOOK_MULT x the gain while his skill is below it) rather than without. 0 when the book is not above his skill.
 * @example bookGain(50, 40, 300) // 0 (the book is below him)
 * @example bookGain(10, 60, 0) // 0 (no days left)
 * @example bookGain(10, 60, 600) > 0 // true
 */
export function bookGain(s0, level, days) {
  if (level <= s0 || days <= 0) return 0;
  const toLevel = Math.log((SKILL_CEILING - s0) / (SKILL_CEILING - level)) * SKILL_CEILING / (SKILL_GAIN * BOOK_MULT), t1 = Math.min(days, toLevel);
  const withBook = skillSum(s0, t1, BOOK_MULT) + skillSum(skillAt(s0, t1, BOOK_MULT), days - t1, 1);
  return (withBook - skillSum(s0, days, 1)) / skillF(s0);
}

/**
 * Pure function. What a NEW book of `level` adds for a worker who can already read a book of level `have` (0 for none): the gain with the better of the two minus the gain with the old one.
 * @example bookGainOver(10, 60, 60, 600) // 0 (he already reads one that good)
 */
export const bookGainOver = (s0, level, have, days) => bookGain(s0, Math.max(level, have), days) - bookGain(s0, have, days);

/** Pure function. The craft a scribe knows best (not scribing, not idle; ties to the lower job index, farmer first): the topic of his book. @example bestCraft({skill: JOBS.map(() => 0)}) // J.farmer */
export function bestCraft(n) {
  let topic = J.farmer;
  for (let j = 0; j < JOBS.length; j++) if (j !== J.scribe && j !== J.idle && n.skill[j] > n.skill[topic]) topic = j;
  return topic;
}

/** Query. The books on a person's household shelf: the head's h1shelf (book ids), [] before any book. */
const shelfOf = (w, n) => (n.head >= 0 && w.npcs[n.head].h1shelf) || [];

/** Query. The first book on topic j above `before` that a person can read in his own household (null for none); learn() reads it as it reads the library. */
export function houseBook(w, n, j, before) {
  for (const id of shelfOf(w, n)) { const b = w.books[id]; if (b.topic === j && b.level > before) return b; }
  return null;
}

/** Query. The level of the best book on topic j a person can read now: his household's shelf and the town library (0 for none). */
function levelHeld(w, t, n, j) {
  const ids = [...shelfOf(w, n), ...(t.library ? t.shelf : [])];
  return ids.reduce((m, id) => (w.books[id].topic === j ? Math.max(m, w.books[id].level) : m), 0);
}

/** Query. What a book of `level` on topic j is worth to a household: the sum over its grown members working j below the level of dayValue x bookGainOver over the days to the end of their working age. */
export function bookValue(w, t, fam, j, level) {
  let sum = 0;
  for (const m of fam) {
    const age = ageOf(w, m);
    if (m.job !== j || age < ADULT_AGE || age >= WORK_AGE[1] || m.skill[j] >= level) continue;
    sum += dayValue(m, t) * bookGainOver(m.skill[j], level, levelHeld(w, t, m, j), (WORK_AGE[1] - age) * DAYS_PER_YEAR);
  }
  return sum;
}

/** Query. The hirer's reservation value of a whole book on topic j at `level`: min(its value, his own cost of writing it = BOOK_DAYS days of his cheapest hand at home); 0 when he has no hand at home. */
export function bookOffer(w, t, fam, j, level) {
  const hands = handsOf(w, fam);
  if (!hands.length) return 0;
  return Math.min(bookValue(w, t, fam, j, level), BOOK_DAYS * Math.min(...hands.map(n => dayValue(n, t))));
}

/** Pure function. The value to the hirer of one scribe day: the value of the whole book x the share of a book the day writes (skillF(scribe skill) x ts / BOOK_DAYS, as sim.js writes it). @example bookDayValue(100, 5, 0.5) // 100 x skillF(5) x .5 / 10 */
export const bookDayValue = (offer, skill, ts) => offer * skillF(skill) * ts / BOOK_DAYS;

/**
 * Query. The book offers a scribe n sees for his day (share ts): each household of the town (not his own) that values a book on his best craft at his level, as {key, fam, head, value} with value the hirer's value of the DAY (bookDayValue), capped by its coin. Empty when his level is below BOOK_MIN_LEVEL.
 * @param {object[][]} fams households, head first
 */
export function scribeOffers(w, t, fams, n, ts) {
  const j = bestCraft(n), level = Math.floor(n.skill[j]);
  if (level < BOOK_MIN_LEVEL) return [];
  return fams.filter(f => !f.includes(n)).map(f => ({key: "s" + f[0].id, fam: f, head: f[0].id, topic: j, value: Math.min(bookDayValue(bookOffer(w, t, f, j, level), n.skill[J.scribe], ts), coinOfFam(w, f))})).filter(o => o.value > 0);
}

/**
 * Query. How many scribe posts the town has today: the households that value a book at the best level a hand of the town (`list`) could write on some craft of theirs, whose value of a full scribe day is at least the meal floor and who can pay it. Replaces the planner's library line.
 * @param {object[]} list the town's people
 */
export function scribePosts(w, t, fams, list) {
  const floor = Math.ceil(mealFloor(t)), top = new Map(), topOf = j => { if (!top.has(j)) top.set(j, Math.floor(Math.max(...list.map(m => m.skill[j])))); return top.get(j); };
  const writing = Math.max(...list.map(m => m.skill[J.scribe])); // the best scribe's hand writes a day's share of a book
  return fams.filter(f => {
    const value = Math.max(0, ...[...new Set(f.map(m => m.job))].filter(j => j !== J.idle && j !== J.scribe).map(j => bookDayValue(bookOffer(w, t, f, j, topOf(j)), writing, 1)));
    return hirerOffers(value, floor) && coinOfFam(w, f) >= floor;
  }).length;
}

/**
 * Command. Scribe n offers a day (share ts) to the households that want a book on his best craft: he takes the one that pays most whose wage he accepts (h2), the one he writes for already first (the book goes to one household); the hirer household pays him (h3, ledger row hire1_scribe). Each household takes one scribe a day.
 * Remembers whom he writes for (n.h1book = {head, topic}); writeBook puts the finished book on that head's shelf. Returns whether he works (false: no offer, he works for himself).
 */
export function takeScribe(w, t, n, pools, ts) {
  const h1 = h1Of(w);
  if (h1.taken.day !== w.day) h1.taken = {day: w.day, ids: []};
  const ask = dayValue(n, t) * ts;
  let best = null;
  for (const o of scribeOffers(w, t, pools.all.map(q => q.members), n, ts)) {
    if (h1.taken.ids.includes(o.key)) continue;
    const wage = wageFor(ask, o.value);
    if (!handTakes(wage, ask) || !hirerOffers(o.value, wage)) continue;
    const mine = n.h1book && n.h1book.head === o.head && n.h1book.topic === o.topic;
    if (!best || (mine && !best.mine) || (mine === best.mine && wage > best.wage)) best = {o, wage, mine};
  }
  if (best && saleBeats(w, t, n, ts, best.wage)) return false; // farmSale: his food work for sale pays more than this offer
  if (!best) { h1.unfilled.scribe++; return false; }
  const paid = payFromAdults(w, best.o.fam.filter(m => ageOf(w, m) >= ADULT_AGE), n, best.wage, "hire1_scribe", t.id);
  if (paid !== best.wage) throw new Error("frontier v9 hire1: " + best.o.head + "'s household could not pay the " + best.wage + " coin it offered the scribe (paid " + paid + ")");
  h1.taken.ids.push(best.o.key); h1.hires.scribe++; h1.coin.scribe += paid;
  n.h1book = {head: best.o.head, topic: best.o.topic};
  return true;
}

/** Command. A finished book goes on the shelf of the household of the scribe's hirer (the head's h1shelf) and the scribe's draft is closed. */
export function giveBook(w, n, bookId) {
  if (!n.h1book) throw new Error("frontier v9 hire1: scribe " + n.id + " finished a book with no hirer");
  const head = w.npcs[n.h1book.head];
  (head.h1shelf ??= []).push(bookId); h1Of(w).books++;
  n.h1book = null;
}
