// Frontier v9 work for food (econ9, WF1; switch ID.v9.workFood, default 0; main's order, NOT approved by the owner; far farm law not near-matched). The owner's words: someone with no coin has "work for food,
// credit, or charity as a person's choice". Charity is help.js feedHungry and credit is credit.js; this is the third: a hungry adult whose household cannot buy its lack gives one sim-day (a month) of work
// to a household in the same town that holds grain, and is paid in grain after the work.
// Rule (every number is the sim's own): the household lacks at least F.shortShare of a month of its meals (feedHungry also asks that a member is F.hungerMin hungry; econ9 debug: after feedHungry no household in the census world is that hungry, the ones that go on to starve are still below it that day, so work does not ask it) and its coin
// is below the price of its lack in grain (the price a meal of grain costs at the town's price). The worker is its adult with the highest day value (hire.js dayValue: what a day of his time earns him, at
// least a day's meals). The holders are the town's other households that hold grain over F.keepMonths of their own meals (stored or listed); the nearest tie first (kin, then the closest tie, as feedHungry orders donors).
// A holder accepts iff the worker's day value is at least his FLOOR value of the grain he pays (economy.js floorOf per unit of grain, over the meals the unit bakes). He pays min(the household's lack, the grain
// the day value buys at the town's price, F.share of his grain over cover), in grain, to the worker's household holder, AFTER the work. Every trade is an event "work_for_grain" (worker, holder, task = the holder's
// job, meals paid, day value, the holder's floor, the grain's price). NOT modelled (so the effect below is an upper bound): the worker's own output that day is not given up, and the holder's household gets no
// output from the labour (it is booked as an event, it does not add goods): the sim has no task a day of hands can be put on at a household's stall.
import {ID, G, JOBS, ADULT_AGE, Q, mealsPerUnit} from "./data.js";
import {ageOf} from "./world.js";
import {heldMeals, heldOf} from "./goods.js";
import {dayValue} from "./hire.js";
import {floorOf, coinOf} from "./economy.js";
import {isKin} from "./credit.js";
import {log, nameOf} from "./sim.js";
import {lackMeals, giveableMeals, moveFood} from "./help.js";

const F = () => ID.v9.feed;

/**
 * Pure function. Whether a holder accepts a day of work for grain: the worker's day value in coin is at least the holder's floor value of the meals he would pay.
 * @param {number} dayValueCoin coin a day of the worker's time is worth @param {number} floorPerMeal the holder's floor value of a meal of grain, in coin @param {number} meals meals of grain offered
 * @example accepts(8, 0.5, 10) // true (the grain is worth 5 to him, the day 8)
 * @example accepts(4, 0.5, 10) // false
 */
export const accepts = (dayValueCoin, floorPerMeal, meals) => dayValueCoin >= floorPerMeal * meals;

/**
 * Pure function. Meals of grain a day of work buys at the town's price, capped at the household's lack.
 * @example mealsForDay(8, 2, 3) // 3 (a day worth 8 buys 4 meals at 2 coin; the household lacks only 3)
 * @example mealsForDay(8, 2, 30) // 4
 */
export const mealsForDay = (dayValueCoin, pricePerMeal, lack) => Math.min(lack, pricePerMeal > 0 ? dayValueCoin / pricePerMeal : lack);

/**
 * Command (switch workFood). Once a day in a town, after feedHungry: every hungry household that cannot buy its lack sends its best worker to the first holder who accepts; the holder pays in grain after the work
 * (help.js moveFood, ledger book "work_pay") and an event "work_for_grain" names both. Returns the meals of grain paid. Mutates the holder's and the receiving holder's stores and the town's listings.
 * @param {object} w world @param {object} t the town @param {object[]} list the town's residents @param {object} pools the day's household pools
 */
export function workForFood(w, t, list, pools) {
  let paid = 0;
  const grainPerMeal = 1 / mealsPerUnit(G.grain), price = (t.price[G.grain] ?? Infinity) * grainPerMeal, adults = list.filter(n => n.alive && n.away < 0 && ageOf(w, n) >= ADULT_AGE);
  for (const p of pools.all) {
    const lack = lackMeals(p, heldMeals(p.members, p.packs));
    if (lack < F().shortShare * p.meals || !p.adults.length) continue;
    if (coinOf(p.members) >= lack * price) continue; // it can buy its lack: no need to work for it
    const worker = p.adults.reduce((a, b) => (dayValue(b, t) > dayValue(a, t) ? b : a)), value = dayValue(worker, t), receiver = p.adults.reduce((a, b) => (b.coin > a.coin ? b : a));
    const holders = adults.filter(n => !p.members.includes(n)).map(n => ({n, pool: pools.of.get(n.id)})).filter(h => h.pool)
      .map(h => ({...h, kin: p.members.some(m => isKin(h.n, m)), tie: Math.max(...p.members.map(m => h.n.ties[m.id] || 0))}))
      .sort((a, b) => (b.kin - a.kin) || (b.tie - a.tie) || (a.n.id - b.n.id));
    for (const h of holders) {
      const have = (heldOf(h.pool.members, G.grain) / Q + h.pool.members.reduce((s, m) => s + (t.claims[G.grain].find(c => c[0] === m.id)?.[1] ?? 0) / Q, 0)) * mealsPerUnit(G.grain);
      const may = giveableMeals(have, F().keepMonths * h.pool.meals, F().share), meals = Math.min(may, mealsForDay(value, price, lack)), floorPerMeal = floorOf(w, t, h.n, G.grain) * grainPerMeal;
      if (meals <= 0 || !accepts(value, floorPerMeal, meals)) continue;
      const got = moveFood(w, t, h.n, receiver, meals, true, [G.grain], "work_pay");
      if (got <= 0) continue;
      paid += got;
      log(w, "work_for_grain", t.id, [worker.id, h.n.id], -1, nameOf(worker) + " worked a day for " + nameOf(h.n) + " and was paid " + got.toFixed(1) + " meals of grain (his household lacked " + lack.toFixed(1) + " and had too little coin)",
        {worker: worker.id, holder: h.n.id, receiver: receiver.id, task: JOBS[h.n.job] ?? "idle", days: 1, meals: +got.toFixed(2), dayValue: +value.toFixed(2), floorPerMeal: +floorPerMeal.toFixed(3), pricePerMeal: +price.toFixed(3), kin: h.kin, tie: +h.tie.toFixed(2)});
      break;
    }
  }
  return paid;
}
