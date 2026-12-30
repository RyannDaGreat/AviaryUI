/**
 * When an event of the sim is acted out in the world. The sim writes a day down when the day is over: the day's events come out of the worker with the step that ends the day, so an event of
 * sim day D reaches the world at clock day D - baseDay + 1 (the clock counts days since the world opened). Everything the world acts out from an event (an alarm, an occasion, a scene)
 * therefore happens on that clock day or later, at a fixed time of day, and never before the world knows of it. A function of the event and the clock alone: a jump over the scene shows
 * nothing, a jump into it shows it part way, and x1 and x1000 agree.
 *
 * Glossary: lagged base = the day number the world's clock day 0 is counted from for events, one day earlier than the day the world opened at, so an event's offset from it is the clock day
 * it arrived on; scene = an event acted out near the player (scenes/*.js); tod = time of day (0 sunrise, 0.5 sunset, 0.75 midnight), the world's clock fraction plus START_TIME.
 */
import {DEMO} from "../age.js";
import {START_TIME} from "../calendar.js";

/** Days between a sim day and the clock day its events reach the world: the sim writes a day down when it ends. Measured: tests/frontier_scenes.mjs. */
export const EVENT_LAG_DAYS = 1;

/**
 * Pure function. The day number event offsets are counted from (occasions.js, schedule.js alarmOf and the scenes all take it as `baseDay`): the day the world opened at, less the lag.
 * @param {number} daysPerYear - the sim's days in a year
 * @returns {number}
 * @example eventBaseDay(12) // 1199 (the world opens at day 1200; the events of day 1200 arrive on clock day 1)
 */
export const eventBaseDay = daysPerYear => DEMO.years * daysPerYear - EVENT_LAG_DAYS;

/** The fraction of its clock day at which a zombie night begins (the bell, and the alarm of schedule.js): 0.5 of the day is time of day 0.6, dusk. Invented, not approved by owner. */
export const ZOMBIE_NIGHT_AT = 0.5;

/**
 * Pure function. The clock fraction of a time of day: the clock (days since the world opened) reaches a day's time `tod` that fraction into the day.
 * @param {number} tod - 0..1
 * @returns {number} 0..1
 * @example clockFractionOf(0.62) // 0.52
 * @example clockFractionOf(0.05) // 0.95 (the small hours belong to the end of the clock day)
 */
export const clockFractionOf = tod => (((tod - START_TIME) % 1) + 1) % 1;

/**
 * Pure function. The clock time (days since the world opened) at which an event's scene starts, `tod` of the day it reached the world.
 * @param {{day: number}} event @param {number} baseDay - eventBaseDay @param {number} tod - time of day the scene starts (0..1)
 * @returns {number}
 * @example sceneStart({day: 1200}, 1199, 0.62) // 1.52
 */
export const sceneStart = (event, baseDay, tod) => event.day - baseDay + clockFractionOf(tod);

/**
 * Pure function. Seconds into a scene that started at `start` (clock days) when the clock reads `clock`, or null before it starts or after it ends.
 * @param {number} clock @param {number} start - clock days @param {number} seconds - how long the scene lasts @param {number} daySeconds - seconds in a game day
 * @returns {number|null}
 * @example secondsInto(1.52, 1.52, 90, 720) // 0
 * @example secondsInto(1.52 + 45 / 720, 1.52, 90, 720) // 45
 * @example secondsInto(1.7, 1.52, 90, 720) // null (over: 90 s is 0.125 of a day)
 */
export function secondsInto(clock, start, seconds, daySeconds) {
  const t = (clock - start) * daySeconds;
  return t >= 0 && t < seconds ? t : null;
}
