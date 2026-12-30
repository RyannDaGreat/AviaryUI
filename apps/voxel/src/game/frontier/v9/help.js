// Frontier v9 help (econ1, change A2; switch ID.v9.feed.on, off by default): a household that cannot feed its members this month is given food by someone who has more than they need and chooses to give it.
// Why: v8's stall quietly fed people with no coin (a give-away nobody decided); v9 removed it, and a third of the starvation deaths in a first v9 run were people whose household held coin and still had no food, or none at all. The owner's own rule for
// someone with no coin is "work for food, credit, or charity as a person's choice by the existing gift rule (kin or kindness)". So this is a person's choice: a named giver gives named food to a named household, as an event "gift". Nothing is fed silently.
// Who gives: any grown person in the town outside the hungry household, whose own household would keep its cover and more after the gift (food in their store plus what they have on the stall). They give by their kindness, the same draw as a gift to poor kin
// (curves.js give_kin, else the old rule: kindness above ID.giveKind), kin first, then those they are close to, then the rest; each gives at most ID.giveShare of what they have over their cover.
// No money moves, so money stays conserved. The numbers are ID.v9.feed (invented, not approved by owner).
import {ID, GOODS, GOOD, FOODS, Q, ADULT_AGE} from "./data.js";
import {heldMeals} from "./goods.js";
import {ageOf} from "./world.js";
import {log, nameOf} from "./sim.js";
import {isKin} from "./credit.js";
import {curved, curveYes, yearOf} from "./curves.js";

const F = () => ID.v9.feed;

/**
 * Pure function. Meals a household still lacks this month: its monthly meals less the food it holds (0 when it holds enough).
 * @example lackMeals({meals: 4}, 1.5) // 2.5
 * @example lackMeals({meals: 4}, 6) // 0
 */
export const lackMeals = (pool, heldMealsNow) => Math.max(0, pool.meals - heldMealsNow);

/**
 * Pure function. Meals a giver may give: `share` of what they have over their cover (stored plus on the stall), 0 when they have no more than their cover.
 * @example giveableMeals(10, 4, 0.5) // 3 (10 meals, cover 4: half of the 6 over)
 * @example giveableMeals(3, 4, 0.5) // 0
 */
export const giveableMeals = (have, cover, share) => Math.max(0, have - cover) * share;

/** Query. Meals of food person n has on the stall (their listings of food in town t). @example listedMeals(t, ann) // 2 (Ann lists 2 grain, 1 meal each) */
export function listedMeals(t, n) {
  let m = 0;
  for (const g of FOODS) { const c = t.claims[g].find(x => x[0] === n.id); if (c) m += c[1] / Q * GOOD[GOODS[g]].food; }
  return m;
}

/**
 * Command. Moves up to `meals` of food from giver to the household's holder: first from the giver's own store, then from their listing on the stall (the goods leave the town's store). Returns the meals moved. Mutates the giver's store and listing, the town's stock and the holder's store.
 */
function moveFood(t, giver, holder, meals) {
  let left = meals;
  for (const g of FOODS) {
    if (left <= 0) break;
    const per = GOOD[GOODS[g]].food, own = Math.min(giver.hold[g], Math.ceil(left / per * Q));
    if (own > 0) { giver.hold[g] -= own; holder.hold[g] += own; left -= own / Q * per; }
    const c = t.claims[g].find(x => x[0] === giver.id);
    if (left > 0 && c && c[1] > 0) { const q = Math.min(c[1], Math.ceil(left / per * Q)); c[1] -= q; t.stock[g] -= q; holder.hold[g] += q; left -= q / Q * per; }
    if (c && c[1] <= 0) t.claims[g] = t.claims[g].filter(x => x !== c);
  }
  return meals - Math.max(0, left);
}

/** Query. Whether giver n chooses to give to person `to` this year (their kindness: the curve of giving to kin, else the old rule). */
function kindEnough(w, n, to) { return curved("give_kin") ? curveYes(w.seed, "give_kin", n, to.id, yearOf(w)).yes : n.tr.kind > ID.giveKind; }

/**
 * Command. Once a day, after the market and before eating: every household short of food (it holds less than F.shortShare of a month of its meals and a member is hungrier than F.hungerMin) is offered food by the town's grown people who can spare it and choose to.
 * Every gift is an event "gift" (giver, receiver, meals, what bond). Returns the meals given.
 * @param {object} w world @param {object} t the town @param {object[]} list the town's residents @param {object} pools the day's household pools
 */
export function feedHungry(w, t, list, pools) {
  if (!F().on) return 0;
  let given = 0;
  const adults = list.filter(n => ageOf(w, n) >= ADULT_AGE && n.alive && n.away < 0);
  for (const p of pools.all) {
    const holder = p.adults.length ? p.adults.reduce((a, b) => (b.coin > a.coin ? b : a)) : p.members[0];
    let lack = lackMeals(p, heldMeals(p.members));
    if (lack < F().shortShare * p.meals || !p.members.some(m => m.hunger >= F().hungerMin)) continue;
    const donors = adults.filter(n => !p.members.includes(n)).map(n => ({n, pool: pools.of.get(n.id)})).filter(d => d.pool)
      .map(d => ({...d, kin: p.members.some(m => isKin(d.n, m)), tie: Math.max(...p.members.map(m => d.n.ties[m.id] || 0))}))
      .sort((a, b) => (b.kin - a.kin) || (b.tie - a.tie) || (a.n.id - b.n.id));
    for (const d of donors) {
      if (lack <= 0) break;
      const have = heldMeals(d.pool.members) + d.pool.members.reduce((s, m) => s + listedMeals(t, m), 0), may = giveableMeals(have, F().keepMonths * d.pool.meals, F().share);
      if (may <= 0 || !kindEnough(w, d.n, holder)) continue;
      const wasHeld = heldMeals(p.members), meals = moveFood(t, d.n, holder, Math.min(lack, may)), got = heldMeals(p.members) - wasHeld;
      if (got <= 0) continue;
      lack -= got; given += got;
      log(w, "gift", t.id, [d.n.id, holder.id], -1, nameOf(d.n) + " gave " + got.toFixed(1) + " meals of food to " + nameOf(holder) + "'s household, who were hungry" + (d.kin ? " (kin)" : ""), {meals: +got.toFixed(2), kin: d.kin, what: "food", giverCoin: d.n.coin});
    }
  }
  return given;
}
