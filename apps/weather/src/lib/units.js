/**
 * Units. Forecasts are stored in Open-Meteo's canonical units (°C, km/h, mm, cm of snow, m of snow depth, hPa, m of
 * visibility) and converted only for display, so switching units is instant, works offline and never touches the data.
 */

/** Each quantity's display options: id -> {label, from canonical, digits}. */
export const UNIT_OPTIONS = {
  temperature: {
    c: {label: "°C", convert: c => c, digits: 0},
    f: {label: "°F", convert: c => c * 9 / 5 + 32, digits: 0},
  },
  speed: {
    kmh: {label: "km/h", convert: v => v, digits: 0},
    ms: {label: "m/s", convert: v => v / 3.6, digits: 1},
    mph: {label: "mph", convert: v => v / 1.609344, digits: 0},
    kn: {label: "kn", convert: v => v / 1.852, digits: 0},
    bft: {label: "Bft", convert: v => beaufort(v), digits: 0},
  },
  precipitation: {
    mm: {label: "mm", convert: v => v, digits: 1},
    in: {label: "in", convert: v => v / 25.4, digits: 2},
  },
  snowfall: {  // canonical: cm
    cm: {label: "cm", convert: v => v, digits: 1},
    in: {label: "in", convert: v => v / 2.54, digits: 1},
  },
  depth: {  // snow depth, canonical: m
    cm: {label: "cm", convert: v => v * 100, digits: 0},
    in: {label: "in", convert: v => v * 100 / 2.54, digits: 0},
  },
  pressure: {
    hpa: {label: "hPa", convert: v => v, digits: 0},
    inhg: {label: "inHg", convert: v => v * 0.0295299830714, digits: 2},
    mmhg: {label: "mmHg", convert: v => v * 0.750061683, digits: 0},
  },
  distance: {  // visibility, canonical: m
    km: {label: "km", convert: v => v / 1000, digits: 1},
    mi: {label: "mi", convert: v => v / 1609.344, digits: 1},
  },
};

/** Which option of each quantity follows which setting: snowfall and snow depth follow precipitation. */
const SETTING_OF = {temperature: "temperature", speed: "speed", precipitation: "precipitation", snowfall: "precipitation", depth: "precipitation", pressure: "pressure", distance: "distance"};
const SNOW_OPTION = {mm: "cm", in: "in"};  // precipitation in mm shows snow in cm; inches stay inches

/** Named unit sets the Units menu offers. */
export const UNIT_PRESETS = {
  metric: {label: "Metric", units: {temperature: "c", speed: "kmh", precipitation: "mm", pressure: "hpa", distance: "km", clock: "24"}},
  imperial: {label: "Imperial", units: {temperature: "f", speed: "mph", precipitation: "in", pressure: "inhg", distance: "mi", clock: "12"}},
  british: {label: "British", units: {temperature: "c", speed: "mph", precipitation: "mm", pressure: "hpa", distance: "mi", clock: "24"}},
  marine: {label: "Marine", units: {temperature: "c", speed: "kn", precipitation: "mm", pressure: "hpa", distance: "km", clock: "24"}},
};

/**
 * Pure function. Wind speed on the Beaufort scale (WMO limits in km/h).
 *
 * @param {number} kmh - Wind speed in km/h
 * @returns {number} Beaufort number 0..12
 *
 * @example beaufort(0.5) // 0
 * @example beaufort(30)  // 5  (fresh breeze)
 * @example beaufort(130) // 12 (hurricane force)
 */
export function beaufort(kmh) {
  const LIMITS_KMH = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118];
  const index = LIMITS_KMH.findIndex(limit => kmh < limit);
  return index === -1 ? 12 : index;
}

/**
 * Pure function. The display option of a quantity under the user's units.
 *
 * @param {string} quantity - Key of UNIT_OPTIONS
 * @param {object} units - The user's unit settings (UNIT_PRESETS[..].units shape)
 * @returns {{label: string, convert: Function, digits: number}}
 *
 * @example unitOption("snowfall", {precipitation: "mm"}).label // "cm"
 * @example unitOption("temperature", {temperature: "f"}).label // "°F"
 */
export function unitOption(quantity, units) {
  const setting = units[SETTING_OF[quantity]];
  const id = quantity === "snowfall" || quantity === "depth" ? SNOW_OPTION[setting] : setting;
  const option = UNIT_OPTIONS[quantity]?.[id];
  if (!option) throw new Error(`No unit "${setting}" for ${quantity}`);
  return option;
}

/**
 * Pure function. Converts a canonical value to the user's unit; null stays null (a missing reading).
 *
 * @param {string} quantity - Key of UNIT_OPTIONS
 * @param {number|null} value - Canonical value
 * @param {object} units - The user's unit settings
 * @returns {number|null}
 *
 * @example convert("temperature", 20, {temperature: "f"}) // 68
 * @example convert("speed", 36, {speed: "ms"})            // 10
 * @example convert("speed", null, {speed: "ms"})          // null
 */
export function convert(quantity, value, units) {
  return value == null ? null : unitOption(quantity, units).convert(value);
}

/**
 * Pure function. Formats a canonical value in the user's unit. A missing value shows an em dash.
 *
 * @param {string} quantity - Key of UNIT_OPTIONS
 * @param {number|null} value - Canonical value
 * @param {object} units - The user's unit settings
 * @param {{unit?: boolean, digits?: number}} [options] - unit: append the unit label (default true); digits: override
 * @returns {string}
 *
 * @example format("temperature", 21.4, {temperature: "c"})                 // "21°C"
 * @example format("temperature", 21.4, {temperature: "f"}, {unit: false})  // "71°"
 * @example format("pressure", 1013.2, {pressure: "inhg"})                   // "29.92 inHg"
 * @example format("precipitation", null, {precipitation: "mm"})             // "—"
 */
export function format(quantity, value, units, {unit = true, digits} = {}) {
  if (value == null || Number.isNaN(value)) return "—";
  const option = unitOption(quantity, units);
  const number = option.convert(value).toFixed(digits ?? option.digits);
  const shown = Object.is(Number(number), -0) ? number.replace("-", "") : number;  // "-0" reads as an error
  if (quantity === "temperature") return unit ? `${shown}${option.label}` : `${shown}°`;
  return unit ? `${shown} ${option.label}` : shown;
}

/**
 * Pure function. Compass point of a wind direction (where the wind comes from).
 *
 * @param {number|null} degrees - Direction in degrees, 0 = north
 * @returns {string}
 *
 * @example compass(0)   // "N"
 * @example compass(225) // "SW"
 * @example compass(350) // "N"
 */
export function compass(degrees) {
  if (degrees == null) return "—";
  const POINTS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
  return POINTS[Math.round(((degrees % 360) + 360) % 360 / 22.5) % 16];
}
