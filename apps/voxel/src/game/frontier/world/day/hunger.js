/**
 * The hunger of a villager's body: the PLAYER'S rule, nothing of its own (player.js survival/exhaust/feed, saturation.js). A bar of HUNGER_MAX points and a hidden saturation buffer behind it; the body
 * pays EXHAUSTION.idle per awake second (walking, standing and working all cost the idle rate; the player's mined blocks, swings and jumps cost extra); food restores what it restores for the player
 * (items.js hunger points); eating is refused unless the whole item fits in the bar, so nothing is wasted (the player's own "Not hungry" refusal sits at 19.5). A sleeper in a bed pays nothing (the player's cot skips the
 * night at no hunger cost). No clock sends anyone to eat: the bar does. Which item a person eats comes from what the household has (a person the bodies feed: the real items in his house larder, packdesk.js houseFood; a person the sim feeds: the town's stock; bread and cooked fish: v9/meals.js EAT_AS; wheat grain is no food: it is baked into bread first).
 * Every function here is pure; the state is a plain {hunger, saturation}. Starvation (an empty bar costing health) is not applied to villagers yet.
 * Glossary: bar = {hunger, saturation}; sprint-blocked = the bar at which the player cannot sprint (player.js: hunger <= 3), the level at which a body with no food at hand goes home.
 */
import {EXHAUSTION, START_SATURATION, drainedHunger, drainedSaturation, fedHunger, fedSaturation, saturationOf} from "../../../saturation.js";
import {HUNGER_MAX} from "../../../actor/actor.js";
import {EAT_AS, pointsOf} from "../../v9/meals.js";

/** The bar at and under which the player cannot sprint (player.js: `this.hunger > 3` is needed to sprint): a body that has no food and reaches it goes home. */
export const SPRINT_BLOCKED = 3;

/**
 * Query (reads a global). The Frontier hunger rate: ONE multiplier on every drain, for villagers and (when wired) the player alike, 1 = the player's own rule. Set `globalThis.__frontierHungerRate` before the world is
 * made to run another value (main's decision, the owner approves the value; not chosen here). @example hungerRate() // 1
 */
export const hungerRate = () => globalThis.__frontierHungerRate ?? 1;

/** Pure function. A new body's bar: full, with the saturation a new game gives. @example newBar() // {hunger: 20, saturation: 5} */
export const newBar = () => ({hunger: HUNGER_MAX, saturation: START_SATURATION});

/**
 * Pure function. The bar after `seconds` of being awake (the player's idle drain; saturation pays first). A sleeper (asleep false) pays nothing.
 * @param {{hunger: number, saturation: number}} bar @param {number} seconds @param {boolean} awake @returns {{hunger: number, saturation: number}}
 * @example burn({hunger: 20, saturation: 5}, 110, true) // {hunger: 20, saturation: 4}
 * @example burn({hunger: 20, saturation: 0}, 110, true) // {hunger: 19, saturation: 0}
 * @example burn({hunger: 20, saturation: 0}, 110, false) // {hunger: 20, saturation: 0}
 */
export const burn = (bar, seconds, awake, rate = hungerRate()) => {
  const cost = awake ? seconds * EXHAUSTION.idle * rate : 0;
  return {hunger: drainedHunger(bar.hunger, bar.saturation, cost), saturation: drainedSaturation(bar.saturation, cost)};
};

/**
 * Pure function. Whether the body eats an item of `points` now: the whole item fits in the bar (nothing wasted).
 * @example canEat({hunger: 12, saturation: 0}, 8) // true
 * @example canEat({hunger: 13, saturation: 0}, 8) // false
 */
export const canEat = (bar, points) => bar.hunger <= HUNGER_MAX - points;

/**
 * Pure function. The bar after eating one item of `points` (saturation by the player's size rule).
 * @example eat({hunger: 10, saturation: 0}, 8) // {hunger: 18, saturation: 11.2}
 */
export const eat = (bar, points) => { const hunger = fedHunger(bar.hunger, points, HUNGER_MAX); return {hunger, saturation: fedSaturation(bar.saturation, saturationOf(points), hunger)}; };

/**
 * Pure function. The kind of sim food (`grain`, `fish`, `bread`: v9/meals.js EAT_AS) that a dish of the world is (the dish the household serves this person: dishfx.js dishFor), or null.
 * @example kindOfDish("plate_bread") // "bread"
 * @example kindOfDish("roast_fish") // "fish"
 * @example kindOfDish(null) // null
 */
export const kindOfDish = dish => Object.keys(EAT_AS).find(kind => EAT_AS[kind].dish === dish) ?? null;

/** Units of wheat the game's own recipe bakes into one bread (gaps/larder/items.js R("bread", 1, [["wheat", 3]])). Wheat is no food: this only prices a wheat (`wheatPoints`). Not a number of mine. */
export const WHEAT_PER_BREAD = 3;

/**
 * Pure function. One serving of a food a body eats: the hunger points it restores and the units of the sim's stock it uses. Bread and cooked fish are real items (the item's own points, one unit). Wheat grain has no item and is no food: asking for it throws.
 * @param {string} kind - EAT_AS key @returns {{points: number, units: number}}
 * @example serving("bread") // {points: 8, units: 1}
 * @example serving("fish") // {points: 6, units: 1}
 * @example serving("grain") // throws: wheat is baked into bread first
 */
export const serving = kind => {
  if (EAT_AS[kind].item === null) throw new Error(`hunger.js serving: ${kind} is not a food a body eats (wheat is baked into bread first)`);
  return {points: pointsOf(kind), units: 1};
};

/** Pure function. The points (hunger plus saturation, the player's rule) one item of `points` gives. @example pointsWithSaturation(8) // 19.2 (a loaf: 8 hunger and 11.2 saturation) */
const pointsWithSaturation = points => points + saturationOf(points);

/**
 * Pure function. The points one wheat is worth: a third of the loaf it bakes into (WHEAT_PER_BREAD). It prices a farmer's wheat need (farm/land.js); nobody eats a wheat.
 * @returns {number}
 * @example wheatPoints().toFixed(1) // "6.4"
 */
export const wheatPoints = () => pointsWithSaturation(pointsOf("bread")) / WHEAT_PER_BREAD;

/**
 * Pure function. The points (hunger plus saturation, the player's rule) that ONE unit of each sim food kind is worth: a bread or a cooked fish is one item (`serving`), a unit of grain is priced as a third of a loaf (`wheatPoints`; it is not eaten).
 * @returns {Object<string, number>}
 * @example pointsPerUnit().bread // 19.2
 * @example pointsPerUnit().grain.toFixed(1) // "6.4"
 */
export const pointsPerUnit = () => Object.fromEntries(Object.keys(EAT_AS).map(kind => [kind, EAT_AS[kind].item === null ? wheatPoints() : pointsWithSaturation(serving(kind).points)]));

/**
 * Pure function. The stock a person can be served from: only a food that is a real item (bread, cooked fish: wheat is not edible, so grain is never served) and only one that holds a whole serving; any other good reads 0.
 * Main's ruling 12-30 (wheat grain is no food), not approved by the owner. Without it a person drew a food at random from every good above 0 (bread 0.97 counted) and then found less than a serving: "no food" beside 100 grain.
 * @param {Object<string, number>} stock - the town's stock by good @returns {Object<string, number>} a count for each food kind
 * @example servable({bread: 0.97, fish: 3, grain: 100}) // {grain: 0, fish: 3, bread: 0}
 * @example servable({bread: 5, fish: 0}) // {grain: 0, fish: 0, bread: 5}
 */
export const servable = stock => Object.fromEntries(Object.keys(EAT_AS).map(kind => [kind, EAT_AS[kind].item !== null && (stock?.[kind] ?? 0) >= serving(kind).units ? stock[kind] : 0]));
