/**
 * Frontier calendar and clock helpers: sim days to a year, a season and a time of day. One Frontier day is one game day (DAY_SECONDS),
 * so the sun the player sees and the sim's day are the same. Plain data, no DOM. Every name and number is invented, not approved by owner.
 */
/** Seasons in order; a year has one stretch of SEASON_DAYS days for each (v3/data.js: 4 seasons of 3 days). */
export const SEASONS = ["Spring", "Summer", "Autumn", "Winter"];
/** Time of day at which a new world starts: the first morning. The game's day runs 0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight (ui/labels.js). */
export const START_TIME = 0.1;
/** Time of day sleeping wakes at (just after sunrise, ui/App.svelte TIMES). */
const DAWN = 0.01;
/** Speeds the panel offers (times real time); 1 is the default. */
export const SPEEDS = [1, 10, 100, 1000];

/**
 * Pure function. Calendar of a sim day number.
 *
 * @param {number} day - whole sim days since the first camp (day 0)
 * @param {number} daysPerYear - days in a year (12 in v3)
 * @returns {{year: number, dayOfYear: number, season: string}} year counts from 0; dayOfYear from 1
 * @example calendar(1205, 12) // {year: 100, dayOfYear: 6, season: "Summer"}
 * @example calendar(0, 12) // {year: 0, dayOfYear: 1, season: "Spring"}
 */
export function calendar(day, daysPerYear) {
  const d = Math.floor(day), year = Math.floor(d / daysPerYear), inYear = d - year * daysPerYear;
  return {year, dayOfYear: inYear + 1, season: SEASONS[Math.floor(inYear / (daysPerYear / SEASONS.length))]};
}

/**
 * Pure function. Time of day (0..1) for a fractional sim day clock that started at START_TIME.
 *
 * @param {number} days - sim days as a fraction since the world opened
 * @returns {number}
 * @example timeOfDay(0) // 0.1
 * @example timeOfDay(0.95) // 0.05 (the next morning)
 */
export const timeOfDay = days => (((START_TIME + days) % 1) + 1) % 1;

/**
 * Pure function. The clock after sleeping: the same day count moved on to the next dawn (time of day DAWN).
 *
 * @param {number} days - fractional days since the world opened
 * @returns {number}
 * @example nextDawn(0) // 0.91 (0.1 is past dawn, so the next dawn is 0.91 of a day on)
 */
export function nextDawn(days) {
  const tod = timeOfDay(days);
  return days + (tod < DAWN ? DAWN - tod : 1 + DAWN - tod);
}
