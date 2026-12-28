/**
 * The day of a gnome (gnomelife295, owner msgs R199 and R200): when it sleeps, when it eats, and how a gnome with nobody else spends the same day.
 * Pure rules over the time of day t (0..1: the sun rises at 0, stands highest at 0.25, sets at 0.5; alive/dayphase.js). The runtime that walks
 * gnomes to beds and fires is alive/life.js. A day is DAY_SECONDS = 720 s (game.js), so 0.01 of a day is 7.2 s.
 *
 * Overview of the states and their hours (t = time of day; "off" is a gnome's personal delay of 0 to STAGGER, so a village does not move in one block):
 *
 *   state    village gnome                              lone gnome (R200)
 *   sleep    in bed from BED_AT + off to WAKE_AT        a short nap in the bedroll, LONE_NAP_SECONDS from LONE_NAP_AT + off
 *   meals    breakfast 0.015, lunch 0.235, supper 0.445, each MEAL_WINDOW long, from the start + off
 *   rest     the rest of the day: its trade, else its wandering
 */

/** One game day in seconds (game.js DAY_SECONDS). */
export const DAY_SECONDS = 720;
/** The meals of a day: the time of day each begins. Breakfast shortly after sunrise, lunch at noon, supper before the lamps are lit (0.47). */
export const MEALS = [{name: "breakfast", at: 0.015}, {name: "lunch", at: 0.235}, {name: "supper", at: 0.445}];
/** A meal can be started during this long (a share of the day: 43 s); a gnome that has not reached food by the end eats the ration in its pocket where it stands. */
export const MEAL_WINDOW = 0.06;
/** Each gnome's own delay (a share of the day: 18 s) after a meal or bedtime begins, from its name's hash, so a village does not stand up as one. */
export const STAGGER = 0.025;
/** Bedtime (after supper, with the night phase from 0.53) and the time a village gnome wakes (just before sunrise; the delay is a third of STAGGER). */
export const BED_AT = 0.56, WAKE_AT = 0.99;
/**
 * A gnome with no village and no camp (R200: "they can spend an unnatural amount of time mining, because it is fun to see them mine more than
 * to watch them sleep"): it works all hours and sleeps only a short nap, because the player came to watch it work. The nap and the shorter
 * cooking and eating bouts are still real: a bedroll, a fire, a bowl.
 */
export const LONE_NAP_AT = 0.66, LONE_NAP_SECONDS = 30;
/** Seconds a gnome eats one meal, a lone gnome's shorter bout, and a cook's stirring before the first bowl is ready. */
export const EAT_SECONDS = 12, LONE_EAT_SECONDS = 8, COOK_SECONDS = 10;
/** A cook stands at the pot from this long before a meal begins (a share of the day: 11 s) until the window ends. */
export const COOK_PREP = 0.015;
/** Sleepers wake when the player comes this close (blocks) and stay up this long (s) after the player has gone before they lie down again. */
export const WAKE_RADIUS = 4, WOKEN_SECONDS = 25;

/**
 * Pure function. A gnome's personal delay (a share of the day, 0 to STAGGER) from a hash number.
 *
 * @param {number} h - any non-negative integer (a hash of the gnome's name)
 * @returns {number}
 *
 * @example staggerOf(0) // 0
 * @example staggerOf(1000) < STAGGER // true
 */
export const staggerOf = h => (h % 1000) / 1000 * STAGGER;

/**
 * Pure function. Whether a gnome should be asleep at a time of day.
 *
 * @param {number} tod - time of day 0..1
 * @param {number} off - the gnome's delay from staggerOf
 * @param {boolean} [lone] - a gnome with nobody else: a short nap only
 * @returns {boolean}
 *
 * @example sleepWanted(0.8, 0) // true (the middle of the night)
 * @example sleepWanted(0.3, 0) // false
 * @example sleepWanted(0.565, 0.02) // false (bedtime is 0.56 + its delay of 0.02)
 * @example sleepWanted(0.001, 0) // false (it has woken: 0.99 is before sunrise)
 * @example sleepWanted(0.7, 0, true) // false (a lone gnome works through the night)
 * @example sleepWanted(0.67, 0, true) // true (its short nap)
 */
export function sleepWanted(tod, off, lone = false) {
  const t = tod >= 0.5 ? tod : tod + 1; // one night in a row: 0.5..1.5
  if (lone) { const from = LONE_NAP_AT + off; return t >= from && t < from + LONE_NAP_SECONDS / DAY_SECONDS; }
  return t >= BED_AT + off && t < WAKE_AT + off / 2.5;
}

/**
 * Pure function. The meal a gnome may eat now, or -1: the meal whose window (from its start plus the gnome's delay to MEAL_WINDOW after the start) holds t.
 *
 * @param {number} tod - time of day 0..1
 * @param {number} off - the gnome's delay
 * @param {number} [extra] - extra window after the end (the cook eats last)
 * @returns {number} index into MEALS, or -1
 *
 * @example mealDue(0.25, 0) // 1 (lunch)
 * @example mealDue(0.3, 0) // -1 (lunch is over)
 * @example mealDue(0.235, 0.02) // -1 (its own delay has not passed)
 * @example mealDue(0.5, 0) // -1
 * @example mealDue(0.3, 0, 0.1) // 1 (a cook has longer)
 */
export const mealDue = (tod, off, extra = 0) => MEALS.findIndex(m => tod >= m.at + off && tod < m.at + MEAL_WINDOW + extra);

/**
 * Pure function. Whether a cook should be at the pot: from COOK_PREP before a meal until its window ends.
 *
 * @param {number} tod - time of day 0..1
 * @returns {boolean}
 *
 * @example cookOnDuty(0.23) // true (lunch is at 0.235)
 * @example cookOnDuty(0.4) // false
 */
export const cookOnDuty = tod => MEALS.some(m => tod >= m.at - COOK_PREP && tod < m.at + MEAL_WINDOW);

/**
 * Pure function. A running number for a meal on a day: a gnome that has eaten number n does not eat again for that meal.
 *
 * @param {number} day - whole days the world has run
 * @param {number} meal - index into MEALS
 * @returns {number}
 *
 * @example mealSerial(0, 2) // 2
 * @example mealSerial(1, 0) // 3
 */
export const mealSerial = (day, meal) => day * MEALS.length + meal;

/** What the card and the talk say a gnome is doing, by life state: first person, no capital. */
export const LIFE_WORDS = {toBed: "heading to bed", settle: "getting into bed", asleep: "asleep", rise: "getting up", toMeal: "going to eat", queue: "waiting for a bowl", serve: "ladling out a bowl", cook: "cooking", eat: "eating", camp: "setting up camp", pack: "packing up camp"};
