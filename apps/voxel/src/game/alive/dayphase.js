/**
 * The world's clock as everyone reads it (living-world plan B1, agents/plans/alive.md): which part of the day it is, and the hours people
 * keep. The time of day t runs 0..1: the sun rises at 0, stands highest at 0.25, sets at 0.5 and is lowest at 0.75 (render.js skyState).
 * This is the one place those thresholds live; animals, people, sound and music read them from here.
 */

/** Phase starts (time of day): dawn from DAWN until DAY, day until DUSK, dusk until NIGHT, night until DAWN (wrapping past 1). */
export const DAWN = 0.96, DAY = 0.04, DUSK = 0.45, NIGHT = 0.53;
/** Farmers work in the fields from WORK_START to WORK_END, then walk home and go in. */
export const WORK_START = 0.03, WORK_END = 0.44;
/** Lamplighters walk their road twice: from EVENING_ROUND (lighting the lamps) and from MORNING_ROUND (putting them out). */
export const EVENING_ROUND = 0.47, MORNING_ROUND = 0.95;

/**
 * Pure function. The part of the day at a time of day.
 *
 * @param {number} t - time of day 0..1
 * @returns {"dawn"|"day"|"dusk"|"night"}
 *
 * @example dayPhase(0.25) // "day"
 * @example dayPhase(0.48) // "dusk"
 * @example dayPhase(0.75) // "night"
 * @example dayPhase(0.99) // "dawn"
 * @example dayPhase(0.01) // "dawn" (wraps past midnight's 1 -> 0)
 */
export function dayPhase(t) {
  if (t >= DAY && t < DUSK) return "day";
  if (t >= DUSK && t < NIGHT) return "dusk";
  if (t >= NIGHT && t < DAWN) return "night";
  return "dawn";
}

/**
 * Pure function. Seconds since a daily start time, or null when it is before that start today (or after `length` seconds).
 * Wraps past midnight, so a start of 0.95 is still running at 0.02.
 *
 * @param {number} t - time of day 0..1
 * @param {number} start - time of day the span begins
 * @param {number} length - span length in seconds
 * @param {number} daySeconds - seconds of one whole day
 * @returns {number|null}
 *
 * @example sinceDaily(0.375, 0.25, 200, 1000) // 125
 * @example sinceDaily(0.125, 0.25, 200, 1000) // null (not started today)
 * @example sinceDaily(0.5, 0.25, 200, 1000) // null (over: 250 s > 200 s)
 * @example Math.round(sinceDaily(0.01, 0.95, 100, 1000)) // 60 (started before midnight)
 */
export function sinceDaily(t, start, length, daySeconds) {
  const s = (((t - start) % 1) + 1) % 1 * daySeconds;
  return s <= length ? s : null;
}
