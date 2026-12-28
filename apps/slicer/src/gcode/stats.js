/**
 * Print statistics from filament length: weight and cost. Shared by the parser and the UI.
 */

/** Density of PLA, g/cm3, used when neither the caller nor the G-code header gives one. */
export const DEFAULT_DENSITY = 1.24;
/** Filament price per kg used when nobody says otherwise. */
export const DEFAULT_COST_PER_KG = 22;
/** Filament diameter, mm, used when nobody says otherwise. */
export const DEFAULT_FILAMENT_DIAMETER = 1.75;
const MM3_PER_CM3 = 1000;
const GRAMS_PER_KG = 1000;

/**
 * Pure function. Cross-section area of the filament.
 * @param {number} diameter mm
 * @returns {number} mm2
 * @example filamentArea(1.75) // 2.405
 */
export const filamentArea = diameter => Math.PI / 4 * diameter * diameter;

/**
 * Pure function. Weight and cost of a filament length.
 * @param {number} filamentMm extruded filament length, mm
 * @param {{filamentDiameter?: number, density?: number, costPerKg?: number}} [material] defaults are PLA 1.75 mm
 * @returns {{filamentMm: number, filamentG: number, cost: number}} grams, and cost in the price unit of costPerKg
 * @example filamentStats(1000) // {filamentMm: 1000, filamentG: 2.98, cost: 0.0656}
 */
export function filamentStats(filamentMm, {filamentDiameter = DEFAULT_FILAMENT_DIAMETER, density = DEFAULT_DENSITY, costPerKg = DEFAULT_COST_PER_KG} = {}) {
  const volumeCm3 = filamentMm * filamentArea(filamentDiameter) / MM3_PER_CM3;
  const filamentG = volumeCm3 * density;
  return {filamentMm, filamentG, cost: filamentG / GRAMS_PER_KG * costPerKg};
}

/**
 * Pure function. The headline numbers of a parsed G-code (what the UI shows).
 * @param {{stats: {timeS: number, filamentMm: number, filamentG: number, cost: number}}} parsed result of parseGcode
 * @returns {{timeS: number, filamentMm: number, filamentG: number, cost: number}}
 * @example estimate(parseGcode(text)).timeS // 1234.5
 */
export function estimate(parsed) {
  const {timeS, filamentMm, filamentG, cost} = parsed.stats;
  return {timeS, filamentMm, filamentG, cost};
}

/**
 * Pure function. Human readable duration.
 * @param {number} seconds
 * @returns {string}
 * @example formatDuration(3725) // "1h 02m"
 * @example formatDuration(95) // "1m 35s"
 * @example formatDuration(12) // "12s"
 */
export function formatDuration(seconds) {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  if (m > 0) return `${m}m ${String(s % 60).padStart(2, "0")}s`;
  return `${s}s`;
}
