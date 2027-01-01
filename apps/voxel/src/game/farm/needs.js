/**
 * What a farm animal needs, as pure rules (no game state): its hunger bar, starving, laying, and what to call it. The numbers are in numbers.js.
 * One mechanism for every kind that has a table of needs (chickens first; a cow or a pig is a table, not new code). `farm/flock.js` applies these in the game.
 *
 * Bird state: {hunger 0..1, health, layProgress (eggs not yet laid, 0..1)}.
 */
import {CHICKEN} from "./numbers.js";

/** The bar of a well fed bird. */
export const FULL = 1;

/**
 * Pure function. The sex of a hatchling from a roll.
 *
 * @param {number} roll - 0 up to (not including) 1
 * @returns {"hen"|"rooster"}
 * @example sexFromRoll(0.1) // "hen"
 * @example sexFromRoll(0.9) // "rooster"
 */
export const sexFromRoll = roll => (roll < CHICKEN.henShare ? "hen" : "rooster");

/**
 * Pure function. The bar and health of a bird after `days` game days: the bar drains, a bird on grass pecks some back, an empty bar costs health, a fed bird heals.
 *
 * @param {{hunger: number, health: number}} bird
 * @param {number} days - game days passed (may be several after a sleep or at a fast clock)
 * @param {{forage: boolean, maxHealth: number}} env - forage: it stands on open grass
 * @returns {{hunger: number, health: number, starved: boolean}} starved: health ran out
 *
 * @example stepBird({hunger: 1, health: 4}, 2, {forage: false, maxHealth: 4}) // {hunger: 0.75, health: 4, starved: false}
 * @example stepBird({hunger: 0.1, health: 4}, 4, {forage: false, maxHealth: 4}).hunger // 0
 * @example stepBird({hunger: 0, health: 4}, 4, {forage: false, maxHealth: 4}).starved // true (four days empty: all four health gone)
 * @example stepBird({hunger: 0.5, health: 4}, 2, {forage: true, maxHealth: 4}).hunger // about 0.35 (grazing gives back 0.05 a day of the 0.125 it burns)
 */
export function stepBird(bird, days, env) {
  const net = (env.forage ? CHICKEN.foragePerDay : 0) - CHICKEN.drainPerDay;
  const hungerRaw = bird.hunger + net * days, hunger = Math.min(FULL, Math.max(0, hungerRaw));
  const emptyDays = hungerRaw < 0 ? Math.min(days, -hungerRaw / -net) : 0; // days spent at an empty bar (net < 0 whenever the bar fell)
  const heal = bird.hunger > CHICKEN.healAbove ? CHICKEN.healPerDay * days : 0;
  const health = Math.min(env.maxHealth, bird.health + heal - CHICKEN.starveHealthPerDay * (bird.hunger <= 0 ? days : emptyDays));
  return {hunger, health, starved: health <= 0};
}

/**
 * Pure function. A bird eats: the bar goes up by what the item fills (never above full).
 *
 * @param {number} hunger @param {string} itemKey
 * @returns {number|null} the new bar, or null when the item is not feed
 * @example fedBy(0.5, "wheat") // 0.75
 * @example fedBy(0.95, "wheat") // 1
 * @example fedBy(0.5, "stone") // null
 */
export function fedBy(hunger, itemKey) {
  const fill = CHICKEN.feed[itemKey];
  return fill === undefined ? null : Math.min(FULL, hunger + fill);
}

/**
 * Pure function. Eggs a hen lays over `days`: the laying progress adds up at the season's rate while she is fed enough, and each whole 1 is an egg.
 *
 * @param {number} progress - eggs not yet laid, 0..1
 * @param {number} days @param {string} season - spring, summer, fall or winter @param {number} hunger - her bar now
 * @returns {{progress: number, eggs: number}}
 * @example layStep(0.5, 1, "summer", 1) // {progress: 0.2, eggs: 1}   (0.5 + 0.7 = 1.2: one egg, 0.2 left)
 * @example layStep(0.5, 1, "winter", 1) // {progress: 0.5, eggs: 0}   (the dark months: nothing)
 * @example layStep(0.5, 1, "summer", 0.1) // {progress: 0.5, eggs: 0} (starving: nothing)
 */
export function layStep(progress, days, season, hunger) {
  if (hunger < CHICKEN.layMinHunger) return {progress, eggs: 0};
  const total = progress + (CHICKEN.eggsPerDay[season] ?? 0) * days, eggs = Math.floor(total);
  return {progress: total - eggs, eggs};
}

/**
 * Pure function. Whether an egg laid by a hen is fertile: a grown rooster within range.
 *
 * @param {number[]} roosterDistances - distances (blocks) from the hen to each grown rooster
 * @returns {boolean}
 * @example fertileEgg([12, 3]) // true
 * @example fertileEgg([12, 20]) // false
 * @example fertileEgg([]) // false
 */
export const fertileEgg = roosterDistances => roosterDistances.some(d => d <= CHICKEN.fertileRange);

/**
 * Pure function. What to call a bird in plain words.
 *
 * @param {{sex: string, young: boolean}} bird
 * @returns {string}
 * @example birdWord({sex: "hen", young: false}) // "Hen"
 * @example birdWord({sex: "rooster", young: false}) // "Rooster"
 * @example birdWord({sex: "hen", young: true}) // "Chick"
 */
export const birdWord = bird => (bird.young ? "Chick" : bird.sex === "hen" ? "Hen" : "Rooster");

/**
 * Pure function. The hunger bar in words.
 *
 * @param {number} hunger
 * @returns {string}
 * @example hungerWord(1) // "Well fed"
 * @example hungerWord(0.3) // "Hungry"
 * @example hungerWord(0) // "Starving"
 */
export const hungerWord = hunger => (hunger >= 0.7 ? "Well fed" : hunger >= CHICKEN.layMinHunger ? "Fed" : hunger > 0 ? "Hungry" : "Starving");

/** The merged definitions already made, by kind definition and sex. */
const SEXED = new WeakMap();

/**
 * Query (memoised; same input gives the same object). The definition of one sex of a kind: the kind's own fields with `def.sex[sex]` laid over them (name, size, voice, drops).
 * A kind without `sex`, or a creature without one, keeps the kind's definition.
 *
 * @param {object} def - a kind definition (mobs.js KINDS)
 * @param {string|undefined} sex
 * @returns {object}
 * @example sexedDef({name: "Chicken", sex: {rooster: {name: "Rooster"}}}, "rooster").name // "Rooster"
 * @example sexedDef({name: "Chicken", sex: {rooster: {name: "Rooster"}}}, undefined).name // "Chicken"
 * @example sexedDef({name: "Pig"}, "hen").name // "Pig"
 */
export function sexedDef(def, sex) {
  if (!def.sex || !sex) return def;
  if (!def.sex[sex]) throw new Error(`farm/needs.js: ${def.name} has no sex "${sex}" (it has ${Object.keys(def.sex).join(", ")})`);
  let bySex = SEXED.get(def);
  if (!bySex) SEXED.set(def, bySex = {});
  return bySex[sex] ??= {...def, ...def.sex[sex], snd: {...def.snd, ...def.sex[sex].snd}, kindSize: def.size}; // kindSize: the size of the kind itself: a young bird is the same size whatever its sex
}
