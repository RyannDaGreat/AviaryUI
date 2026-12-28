/**
 * Colour scales of the weather charts that the app reads in JavaScript (gradients, the hero). The series colours of the
 * charts are CSS tokens in src/charts.css; these scales need numbers, so their stops live here, one list per theme mode.
 */
import {scaleLinear} from "d3-scale";
import {interpolateLab} from "d3-interpolate";

/**
 * Diverging temperature scale: cold blue pole, warm red pole, neutral grey midpoint at 15 °C (the temperature that
 * feels neither cold nor warm to most people). Equal step count per arm (dataviz rule). Dark mode is its own selection:
 * the midpoint is a dark grey that still reads on the dark panels, and the poles get lighter instead of darker, so the
 * extremes stay the loudest marks on both surfaces.
 */
const TEMPERATURE_STOPS_C = [-30, -10, 5, 15, 25, 32, 42];  // °C: three steps per arm around the 15 °C midpoint
const TEMPERATURE_COLORS = {
  light: ["#0e3d7e", "#2370cd", "#84b9f3", "#b4b4b4", "#f4a582", "#e3601e", "#a51d1d"],
  dark: ["#b6d5f8", "#519ced", "#2b5f9e", "#5a5a5a", "#9a4a2a", "#e76624", "#ffa08a"],
};

const temperatureScales = Object.fromEntries(Object.entries(TEMPERATURE_COLORS).map(([mode, colors]) =>
  [mode, scaleLinear().domain(TEMPERATURE_STOPS_C).range(colors).interpolate(interpolateLab).clamp(true)]));  // clamp: a colour scale has ends; past -30/42 °C stays the pole colour

/**
 * Pure function. The colour of a temperature on the diverging cold-to-warm scale.
 *
 * @param {number|null} celsius - Temperature in °C (canonical unit; convert nothing before calling)
 * @param {"light"|"dark"} theme - Theme mode the colour is drawn on
 * @returns {string|null} CSS colour (rgb()), or null for a missing reading
 *
 * @example temperatureColor(15, "light")  // "rgb(180, 180, 180)" (neutral midpoint)
 * @example temperatureColor(-10, "light") // "rgb(35, 112, 205)"  (cold)
 * @example temperatureColor(32, "dark")   // "rgb(231, 102, 36)"  (warm)
 * @example temperatureColor(null, "dark") // null
 */
export function temperatureColor(celsius, theme) {
  if (celsius == null) return null;
  const scale = temperatureScales[theme];
  if (!scale) throw new Error(`temperatureColor: unknown theme "${theme}"`);
  return scale(celsius);
}

/** WHO UV index categories (Global Solar UV Index, WHO 2002): each starts at `min` (UV rounded to a whole number). */
export const UV_CATEGORIES = [
  {id: "low", label: "Low", min: 0},
  {id: "moderate", label: "Moderate", min: 3},
  {id: "high", label: "High", min: 6},
  {id: "very-high", label: "Very high", min: 8},
  {id: "extreme", label: "Extreme", min: 11},
];

/**
 * Pure function. The WHO category of a UV index. The WHO bands apply to the index rounded to a whole number.
 *
 * @param {number|null} uv - UV index
 * @returns {{id: string, label: string, min: number, color: string}|null} Category with its colour token, or null when missing
 *
 * @example uvCategory(2.4).label // "Low"
 * @example uvCategory(2.6).label // "Moderate" (rounds to 3)
 * @example uvCategory(9).color   // "var(--chart-uv-very-high)"
 * @example uvCategory(null)      // null
 */
export function uvCategory(uv) {
  if (uv == null) return null;
  const rounded = Math.round(uv);
  const category = UV_CATEGORIES.findLast(c => rounded >= c.min);
  return {...category, color: `var(--chart-uv-${category.id})`};
}
