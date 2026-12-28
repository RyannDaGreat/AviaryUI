/*
  Drawing colours. A feature stores a colour NAME, never a hex, so a project looks right in every theme and mode.
  The real colours are the CSS tokens --mark-<name> (app.css); the map style reads them from the page (style.js).
*/

export const COLOR_NAMES = ["red", "orange", "yellow", "green", "teal", "blue", "purple", "pink", "gray"];
export const DEFAULT_COLOR = "blue";

// Rough sRGB references, used only to match a colour found in an imported file to the nearest name.
const REFERENCE_HEX = {red: "#e5484d", orange: "#f08a24", yellow: "#e8c11a", green: "#3fae5a", teal: "#1fa6a0", blue: "#3b82f6", purple: "#8b5cf6", pink: "#ec5fa5", gray: "#7a8294"};

/**
 * Pure function. The palette name nearest to a hex colour from an imported file.
 * @param {string|undefined} hex "#rrggbb", "#rgb" or undefined
 * @param {string} fallback name returned when the colour is missing or not hex
 * @returns {string}
 * @example nearestColorName("#ff0000") // "red"
 * @example nearestColorName("#0000ff") // "blue"
 * @example nearestColorName(undefined, "teal") // "teal"
 */
export function nearestColorName(hex, fallback = DEFAULT_COLOR) {
  if (typeof hex !== "string" || !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex.trim())) return fallback;
  const rgb = parse(hex);
  let best = fallback, bestDistance = Infinity;
  for (const [name, reference] of Object.entries(REFERENCE_HEX)) {
    const target = parse(reference);
    const distance = rgb.reduce((sum, value, index) => sum + (value - target[index]) ** 2, 0);
    if (distance < bestDistance) [best, bestDistance] = [name, distance];
  }
  return best;
}

/** Pure function. "#rgb" or "#rrggbb" as [r, g, b]. @example parse("#fff") // [255, 255, 255] */
export function parse(hex) {
  const clean = hex.trim().slice(1);
  const full = clean.length === 3 ? [...clean].map(char => char + char).join("") : clean;
  return [0, 2, 4].map(start => parseInt(full.slice(start, start + 2), 16));
}

/**
 * Pure function. The reference hex of a palette name, for files that need a colour value (KML and GeoJSON export).
 * @param {string} name
 * @returns {string}
 * @example referenceHex("red") // "#e5484d"
 */
export function referenceHex(name) {
  return REFERENCE_HEX[name] ?? REFERENCE_HEX[DEFAULT_COLOR];
}
