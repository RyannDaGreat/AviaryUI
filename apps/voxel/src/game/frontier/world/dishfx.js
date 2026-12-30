/**
 * What a resident is served at a meal, from the sim: bread when the town has bread, fish when it has fish, porridge from grain; with none of the three in stock nothing is served (the resident goes hungry).
 * The dish is drawn and eaten by mealfx.js; there is no table that comes along with the eater any more: meals are at the table of the house (meals/).
 *
 * Glossary: dish = a DISH_MODELS key; cooked = a dish that is made at the hearth before it is served (porridge, fish); bread is baked by the baker and needs no cooking at home.
 */
import {hash01} from "./schedule.js";

/** Foods in order of preference: [sim good, dish model]. */
export const MEALS = [["bread", "plate_bread"], ["fish", "roast_fish"], ["grain", "porridge"]];
/** The dishes that are cooked at the hearth of the house before they are served. */
export const COOKED = new Set(["roast_fish", "porridge"]);

/**
 * Pure function. The dish a resident is served, from what the town has in stock; null when it has none of the foods.
 *
 * @param {{id: number}} person @param {Object<string, number>} stock - the town's sim stock by good
 * @returns {string|null} a DISH_MODELS key
 * @example dishFor({id: 1}, {bread: 5, fish: 0, grain: 0}) // "plate_bread"
 * @example dishFor({id: 1}, {bread: 0, fish: 0, grain: 0}) // null
 */
export function dishFor(person, stock) {
  const have = MEALS.filter(([good]) => (stock[good] ?? 0) > 0);
  return have.length ? have[Math.floor(hash01(person.id, 41) * have.length)][1] : null;
}
