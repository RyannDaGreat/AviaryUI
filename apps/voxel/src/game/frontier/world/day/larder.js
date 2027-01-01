/**
 * Stocking the larder ahead (mind14, main's ruling 12-30, not approved by the owner): a household whose larder holds less EDIBLE food than one day of its meals does not wait for a bar to fall to 3 and then walk for bread (the unfed duty, unfed.js):
 * one adult of the household goes in daylight and buys bread until the larder lasts the time to the next shop trip. A trip is made once a sim day at most (stallbuy.js RETRY_DAYS), so the next trip is the next day and the larder must last a day.
 * Only food a body can eat counts: bread (unfed.js FOOD_GOODS). Grain is not a meal (wheat is no food, main's ruling 12-30): a household that holds 1700 grain and no bread has no food, and the sim's `wants` (which counts grain at its baked value) does not send anyone.
 * What a person eats a day is the body's own law (hunger.js, v9/data.js drainPoints), not a number of mine; the days a larder lasts is supper.js daysOfNeed.
 * Glossary: edible = the goods of FOOD_GOODS; larder days = days of one household's need that its edible food covers; stock errand = the shop errand this duty gives (errand.stock), the shop duty walks him and buys.
 */
import {daysOfNeed} from "./supper.js";

/**
 * Pure function. The goods of a larder that a body can eat as they are.
 * @param {Object<string, number>} goods - units by food good (packdesk.js houseFood) @param {string[]} edible - the food goods a body eats (unfed.js FOOD_GOODS)
 * @returns {Object<string, number>}
 * @example edibleOf({grain: 1700, bread: 3}, ["bread"]) // {bread: 3}
 * @example edibleOf({grain: 15}, ["bread"]) // {}
 */
export const edibleOf = (goods, edible) => Object.fromEntries(edible.filter(good => (goods[good] ?? 0) > 0).map(good => [good, goods[good]]));

/**
 * Pure function. Whole units of `good` to buy so the larder lasts `days` days of the household's need; 0 when it already does.
 * @param {Object<string, number>} edibleGoods - the edible larder (edibleOf) @param {Object<string, number>} pointsPerUnit - hunger + saturation points of one unit of each food good (hunger.js pointsPerUnit)
 * @param {number} persons - people who eat from the larder @param {number} dayPoints - points one person pays a day (v9/data.js drainPoints) @param {number} days - the days it must last @param {string} good - the good to buy
 * @returns {number}
 * @example unitsToStock({}, {bread: 19.2}, 4, 5.69, 1, "bread") // 2 (22.8 points of need a day, a bread is 19.2)
 * @example unitsToStock({bread: 2}, {bread: 19.2}, 4, 5.69, 1, "bread") // 0 (38.4 points held, 22.8 needed)
 * @example unitsToStock({bread: 1}, {bread: 19.2}, 4, 5.69, 2, "bread") // 2 (45.5 needed, 19.2 held, 26.3 short: 2 breads)
 */
export const unitsToStock = (edibleGoods, pointsPerUnit, persons, dayPoints, days, good) => {
  const held = daysOfNeed(edibleGoods, pointsPerUnit, persons, dayPoints);
  return Math.max(0, Math.ceil(((days - held) * persons * dayPoints) / pointsPerUnit[good] - 1e-9));
};

/**
 * Pure function. Whether a household must stock now: its edible larder lasts less than `days`.
 * @example needsStock({bread: 1}, {bread: 19.2}, 4, 5.69, 1) // true (0.84 of a day)
 * @example needsStock({bread: 2}, {bread: 19.2}, 4, 5.69, 1) // false (1.69 days)
 * @example needsStock({}, {bread: 19.2}, 4, 5.69, 1) // true
 */
export const needsStock = (edibleGoods, pointsPerUnit, persons, dayPoints, days) => daysOfNeed(edibleGoods, pointsPerUnit, persons, dayPoints) < days;
