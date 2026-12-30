// Frontier v8 food on the road (switch ID.fix.travelFood, a world fact chosen by the lead, NOT approved by owner). Before it, a trader on a
// caravan leg was in nobody's eating list: a leg of about 4.8 months cost no meals. Now every month of a leg the trader eats like anyone: one
// month's meals from the store of the town they are nearest, at that town's price, paid from their own coin (min(coin, price), as at home: a
// broke person still eats from the store, the treasury gets what they had). No tolls, fees, insurance, carts or animals.
import {ID} from "./data.js";

/**
 * Pure function. The town id whose store feeds a trader this month of a leg: the town they left while the leg is at most ID.travelSplit of the way
 * through (food bought there and carried), the town they are going to after that (food bought on arrival).
 * @param {{from: number, to: number, left: number, arrive: number}} c the caravan (days = months; `left` is the day of departure)
 * @param {number} day today
 * @example mealTownOf({from: 3, to: 5, left: 10, arrive: 15}, 12) // 3 (2 of 5 months gone: still living off what was bought at the start)
 * @example mealTownOf({from: 3, to: 5, left: 10, arrive: 15}, 13) // 5 (3 of 5 months gone: past the half way point)
 */
export function mealTownOf(c, day) { return day - c.left <= ID.travelSplit * (c.arrive - c.left) ? c.from : c.to; }

/**
 * Command. Every living trader on a leg eats one month's meals (mutates the traders, the town stores and treasuries, c.meals and w.ledger.travelMeals,
 * which are created on first use so a world with the switch off is unchanged). Runs once a day before trade(), so an arriving leg has all its meals
 * by the time it is sold. `eat(t, n)` feeds person n from town t's store and returns the coin they paid. The meal town is the nearer end that is still
 * a town (a town is abandoned when empty); with both ends gone nobody sells them food, which throws.
 * @param {object} w the world
 * @param {(t: object, n: object) => number} eat
 */
export function travelMeals(w, eat) {
  for (const c of w.caravans) {
    const n = w.npcs[c.trader];
    if (!n.alive) continue;
    const near = mealTownOf(c, w.day), t = w.towns[near].alive ? w.towns[near] : w.towns[near === c.from ? c.to : c.from];
    if (!t.alive) throw new Error("frontier v8 travelFood: caravan " + c.id + " has no town left to buy food in (" + w.towns[c.from].name + ", " + w.towns[c.to].name + ")");
    const coin = eat(t, n);
    c.meals = (c.meals ?? 0) + coin;
    w.ledger.travelMeals = (w.ledger.travelMeals ?? 0) + coin;
  }
}
