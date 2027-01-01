/** Small text helpers for the UI. */

/** Hours in a day, and the clock hour at time of day 0 (sunrise: 06:00, as game/frontier/world/calendar.js hourText). */
const HOURS = 24, SUNRISE_HOUR = 6;
/** Pure function. Time of day (0..1) of a clock hour. @example hourToTime(6) // 0 @example hourToTime(12) // 0.25 @example hourToTime(3) // 0.875 */
const hourToTime = hour => ((((hour - SUNRISE_HOUR) % HOURS) + HOURS) % HOURS) / HOURS;
/**
 * The clock hour each part of the day starts at (the word of the clock readout; 06:00 is time of day 0, 12:00 is 0.25, 00:00 is 0.75). Hours past 24 are the next morning. INVENTED, not approved by owner:
 * a part of the day lasts until the next one starts; midnight is the hour either side of 00:00 (23:00 to 01:00), so "Midnight" is never read at 22:29.
 */
const PART_STARTS = {sunrise: 6, morning: 7, noon: 11, afternoon: 14, sunset: 17.5, dusk: 18.5, evening: 19.5, midnight: 23, night: 25, beforeDawn: 28};
const DAY_PARTS = [[PART_STARTS.sunrise, "Sunrise"], [PART_STARTS.morning, "Morning"], [PART_STARTS.noon, "Noon"], [PART_STARTS.afternoon, "Afternoon"], [PART_STARTS.sunset, "Sunset"], [PART_STARTS.dusk, "Dusk"], [PART_STARTS.evening, "Evening"], [PART_STARTS.midnight, "Midnight"], [PART_STARTS.night, "Night"], [PART_STARTS.beforeDawn, "Before dawn"]].map(([hour, name]) => [hourToTime(hour), name]);

/**
 * Pure function. Name of the part of the day.
 *
 * @param {number} t - time of day, 0..1
 * @returns {string}
 *
 * @example skyLabel(0.25) // "Noon"
 * @example skyLabel(0.72) // "Midnight"
 */
export function skyLabel(t) {
  let name = DAY_PARTS[0][1];
  for (const [from, label] of DAY_PARTS) if (t >= from) name = label;
  return name;
}
