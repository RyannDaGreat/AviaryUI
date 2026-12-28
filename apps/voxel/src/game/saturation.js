/**
 * Saturation: a hidden buffer behind the hunger bar. Food fills the bar and adds saturation (better food adds more). Every cost of
 * living (time, sprinting, jumping, mining, fighting, slow healing) drains the saturation first, then the bar. While the bar is nearly
 * full and there is saturation, health comes back fast and spends saturation. With a lower bar it comes back slowly and spends hunger.
 * An empty bar starves you, as before. Saturation never exceeds the bar.
 *
 * Everything here is plain numbers in and out (no objects, no allocation), so the player can call it every frame. The player
 * (player.js) holds the two numbers `hunger` and `saturation`; the HUD (ui/Hud.svelte) shows saturation as gold lines on the bar.
 * Tests: tests/saturation.mjs.
 */

/** Saturation a food gives per hunger point it restores, by size of the food: [most hunger points, saturation per point]. Foods can override with a `saturation` field. */
export const FOOD_TIERS = [[3, 0.5], [5, 1], [8, 1.4], [Infinity, 1.8]];
/** Saturation of a new game and after respawning (the respawn bar is lower, and saturation never exceeds the bar). */
export const START_SATURATION = 5;

/** Hunger lost per second idle and sprinting, and hunger lost per jump, mined block and sword swing. All of them come out of saturation first. */
export const EXHAUSTION = {idle: 1 / 110, sprint: 1 / 22, jump: 0.012, mine: 0.01, fight: 0.02};

/** Fast healing: the bar must be at least this full (of 20), one health point comes every FAST_PERIOD seconds and costs FAST_COST saturation. */
export const FAST_HUNGER = 18, FAST_PERIOD = 0.5, FAST_COST = 1;
/** Slow healing (no saturation, or a lower bar): the bar must be at least this full, one health point every SLOW_PERIOD seconds and costs SLOW_COST (saturation first, then hunger). */
export const SLOW_HUNGER = 16, SLOW_PERIOD = 3.5, SLOW_COST = 0.4;
/** Seconds between starvation hurts on an empty bar. */
export const STARVE_PERIOD = 3.5;
/** What the body does about health this frame. */
export const REGEN = {none: 0, slow: 1, fast: 2};

/**
 * Pure function. Saturation a food of `points` hunger gives: bigger food gives more per point.
 *
 * @param {number} points - hunger points the food restores
 * @returns {number}
 *
 * @example saturationOf(3) // 1.5 (berries)
 * @example saturationOf(7) // 9.8 (trail loaf)
 * @example saturationOf(9) // 16.2 (grilled chop)
 * @example saturationOf(0) // 0 (a potion)
 */
export const saturationOf = points => points * FOOD_TIERS.find(([most]) => points <= most)[1];

/**
 * Pure function. Saturation of a food item definition: its own `saturation` field, else the size rule.
 *
 * @param {{hunger: number, saturation?: number}} food
 * @returns {number}
 *
 * @example saturationOfFood({hunger: 4}) // 4
 * @example saturationOfFood({hunger: 6, saturation: 10}) // 10 (the Gilded Apple)
 */
export const saturationOfFood = food => food.saturation ?? saturationOf(food.hunger);

/**
 * Pure function. The bar after eating.
 *
 * @example fedHunger(12, 9, 20) // 20
 * @example fedHunger(5, 3, 20) // 8
 */
export const fedHunger = (hunger, points, max) => Math.min(max, hunger + points);

/**
 * Pure function. Saturation after eating (call with the bar AFTER eating: saturation never exceeds the bar).
 *
 * @example fedSaturation(0, 9.8, 17) // 9.8
 * @example fedSaturation(4, 16.2, 12) // 12
 */
export const fedSaturation = (saturation, gain, hunger) => Math.min(hunger, saturation + gain);

/**
 * Pure function. The bar after a cost: saturation pays first, the bar pays what is left.
 *
 * @example drainedHunger(20, 5, 0.5) // 20 (saturation paid it all)
 * @example drainedHunger(20, 0.2, 0.5) // 19.7 (0.2 from saturation, 0.3 from the bar)
 * @example drainedHunger(0.1, 0, 0.5) // 0
 */
export const drainedHunger = (hunger, saturation, cost) => Math.max(0, hunger - Math.max(0, cost - saturation));

/**
 * Pure function. Saturation after a cost (call with the saturation BEFORE the cost; `drainedHunger` needs it too).
 *
 * @example drainedSaturation(5, 0.5) // 4.5
 * @example drainedSaturation(0.2, 0.5) // 0
 */
export const drainedSaturation = (saturation, cost) => Math.max(0, saturation - cost);

/**
 * Pure function. How health comes back now: fast (a nearly full bar and some saturation), slow (a bar at least SLOW_HUNGER), or not at all.
 *
 * @example regenMode(20, 5) === REGEN.fast
 * @example regenMode(20, 0) === REGEN.slow
 * @example regenMode(17, 9) === REGEN.slow
 * @example regenMode(10, 3) === REGEN.none
 */
export const regenMode = (hunger, saturation) => hunger >= FAST_HUNGER && saturation > 0 ? REGEN.fast : hunger >= SLOW_HUNGER ? REGEN.slow : REGEN.none;

/**
 * Pure function. Seconds between ticks of the body's health check in a regen mode (an empty bar still ticks, to starve).
 *
 * @example regenPeriod(REGEN.fast) // 0.5
 * @example regenPeriod(REGEN.none) // 3.5
 */
export const regenPeriod = mode => mode === REGEN.fast ? FAST_PERIOD : mode === REGEN.slow ? SLOW_PERIOD : STARVE_PERIOD;

/**
 * Pure function. Saturation to start with when loading a save: the saved number, or none for an older save that has none (nothing earned yet). Never above the bar.
 *
 * @example savedSaturation(7, 20) // 7
 * @example savedSaturation(undefined, 20) // 0 (a save from before saturation)
 * @example savedSaturation(9, 4) // 4
 */
export const savedSaturation = (saved, hunger) => Math.min(hunger, saved ?? 0);

/**
 * Pure function. A number for a tooltip: whole numbers plain, others with one decimal.
 *
 * @example shown(9) // "9"
 * @example shown(16.2) // "16.2"
 */
const shown = n => Number.isInteger(n) ? String(n) : n.toFixed(1);

/**
 * Pure function. The tooltip line for a food ("" for anything that gives no hunger, such as a potion).
 *
 * @param {{hunger?: number, saturation?: number}} item - an item definition
 * @returns {string}
 *
 * @example foodLine({hunger: 9}) // "Food: 9 hunger, 16.2 saturation"
 * @example foodLine({hunger: 0}) // ""
 */
export const foodLine = item => item.hunger > 0 ? `Food: ${shown(item.hunger)} hunger, ${shown(saturationOfFood(item))} saturation` : "";
