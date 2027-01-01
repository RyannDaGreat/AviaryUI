/**
 * v9 meals as events (econ1). The sim used to feed people as a bare number (hunger = share of meals missed, 0 for almost everyone) while a near villager spends
 * a large part of every day eating. Here a meal is an event: person, real item eaten, how many, seconds at the table, where the food came from, and the
 * hunger bar before and after. Switch ID.v9.meals.on (default 0: it adds about one event per person-day).
 *
 * Everything is read from the game, nothing is a drawn-day constant: the item's hunger points are the item's (items.js), the bar size is the actor's
 * (HUNGER_MAX), the seconds are the world's one sit-down meal (world/meals/script.js soloMealSeconds). The two invented values are named below.
 *
 * Glossary: bar = a person's hunger points 0..HUNGER_MAX (the actor's number; the sim's `hunger` stays the share of meals missed); adult-day of food = the sim's
 * unit of meals (MEALS.adult = 1 per day); sitting = one trip to the table; dish = the world's name for a meal where the sim's food has no real item.
 */
import {HUNGER_MAX} from "../../actor/actor.js";
import {items, ITEM} from "../../items.js";
import {soloMealSeconds} from "../world/meals/script.js";

/** Bar points a person loses in a day: one adult-day of food refills a full bar (invented, not approved by owner; the actor has no hunger clock yet). */
export const BAR_DRAIN_PER_DAY = HUNGER_MAX;

/** Sitting seconds of one meal (the world's), here so tests and events read one source. */
export const SITTING_SECONDS = soloMealSeconds();

/**
 * The real item a sim food is eaten as. grain has none: wheat is not edible in the game (it becomes flour then bread), so it is eaten as the world's dish
 * "porridge" with no item (item null): the sim asks the game for an edible grain. Not approved by owner.
 */
export const EAT_AS = {grain: {item: null, dish: "porridge"}, fish: {item: "cooked_fish", dish: "roast_fish"}, bread: {item: "bread", dish: "plate_bread"}};

/** Query (reads items.js). Hunger points of one real item, or of a dish with no item: the bar's worth of one meal-day split as the sim's food factor says. */
export function pointsOf(kind) {
  const {item} = EAT_AS[kind];
  return item === null ? HUNGER_MAX : items[ITEM[item]].hunger;
}

/**
 * Pure function. How many of the item make `units` adult-days of food, by hunger points.
 * @example itemsFor(1, 8) // 2.5 (adult-day of bread at 8 points: 2.5 loaves)
 */
export const itemsFor = (units, points) => units * BAR_DRAIN_PER_DAY / points;

/**
 * Pure function. The bar after one day: it loses the drain, gains what was eaten, stays within 0..HUNGER_MAX.
 * @example barAfter(20, 20, 0) // 0 (a day with nothing)
 * @example barAfter(10, 20, 20) // 10
 */
export const barAfter = (bar, drain, eaten) => Math.min(HUNGER_MAX, Math.max(0, bar - drain + eaten));

/**
 * Command (appends events). One person's day at the table: a "meal" event for each kind eaten, a "meal_missed" event when the day's food fell short, and the
 * bar moves. Mutates n.bar. `lines` is [{kind, units, source}] with source "own_store" (their household's store, filled by what they grew or bought) or "stall".
 * @param {object} log the sim's log(w, kind, town, actors, cause, text, data)
 */
export function logDay(log, w, t, n, name, lines, fullUnits, missedUnits, why, ctx = {}) {
  const before = n.bar ?? HUNGER_MAX;
  let eaten = 0;
  for (const {kind, units, source} of lines) {
    if (units <= 0) continue;
    const pts = pointsOf(kind), count = itemsFor(units, pts);
    eaten += count * pts;
    log(w, "meal", t.id, [n.id], -1, name + " ate " + count.toFixed(1) + " " + (EAT_AS[kind].item ?? EAT_AS[kind].dish) + " from " + source, {kind, item: EAT_AS[kind].item, dish: EAT_AS[kind].dish, count, seconds: SITTING_SECONDS, source, points: count * pts});
  }
  n.bar = barAfter(before, BAR_DRAIN_PER_DAY * (fullUnits ? 1 : 0), eaten);
  if (missedUnits > 0) log(w, "meal_missed", t.id, [n.id], -1, name + " went short " + missedUnits.toFixed(2) + " adult-days of food: " + why, {missed: missedUnits, why, barBefore: before, barAfter: n.bar, ...ctx});
}
