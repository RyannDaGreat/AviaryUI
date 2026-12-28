/** Small text helpers for the UI. */

/** Names of the parts of the day and where each starts (time of day 0..1; 0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight). */
const DAY_PARTS = [[0, "Sunrise"], [0.05, "Morning"], [0.18, "Noon"], [0.34, "Afternoon"], [0.45, "Sunset"], [0.52, "Dusk"], [0.58, "Evening"], [0.68, "Midnight"], [0.9, "Before dawn"]];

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
