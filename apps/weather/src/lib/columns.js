/**
 * The data columns, shared by the Table view and the CSV export, so both always list the same values in the same units.
 * kind: "time" | "date" | "clock" (a time of day) | "code" (weather) | "percent" | "uv" | "direction" | "seconds" | a units.js quantity.
 */
import {clockTime, localDate, duration, toLocalIso} from "./forecast.js";
import {convert, format, unitOption, compass} from "./units.js";
import {describeCode} from "./weatherCodes.js";

export const HOURLY_COLUMNS = [
  {key: "time", label: "Time", kind: "time"},
  {key: "code", label: "Conditions", kind: "code"},
  {key: "temperature", label: "Temperature", kind: "temperature"},
  {key: "apparent", label: "Feels like", kind: "temperature"},
  {key: "dewPoint", label: "Dew point", kind: "temperature"},
  {key: "humidity", label: "Humidity", kind: "percent"},
  {key: "precipProbability", label: "Precip. chance", kind: "percent"},
  {key: "precipitation", label: "Precipitation", kind: "precipitation"},
  {key: "rain", label: "Rain", kind: "precipitation"},
  {key: "showers", label: "Showers", kind: "precipitation"},
  {key: "snowfall", label: "Snowfall", kind: "snowfall"},
  {key: "snowDepth", label: "Snow depth", kind: "depth"},
  {key: "windSpeed", label: "Wind", kind: "speed"},
  {key: "windGusts", label: "Gusts", kind: "speed"},
  {key: "windDirection", label: "Wind from", kind: "direction"},
  {key: "uv", label: "UV index", kind: "uv"},
  {key: "cloudCover", label: "Cloud cover", kind: "percent"},
  {key: "cloudLow", label: "Low cloud", kind: "percent"},
  {key: "cloudMid", label: "Mid cloud", kind: "percent"},
  {key: "cloudHigh", label: "High cloud", kind: "percent"},
  {key: "pressure", label: "Pressure", kind: "pressure"},
  {key: "visibility", label: "Visibility", kind: "distance"},
];

export const DAILY_COLUMNS = [
  {key: "time", label: "Date", kind: "date"},
  {key: "code", label: "Conditions", kind: "code"},
  {key: "tempMax", label: "High", kind: "temperature"},
  {key: "tempMin", label: "Low", kind: "temperature"},
  {key: "apparentMax", label: "Feels like high", kind: "temperature"},
  {key: "apparentMin", label: "Feels like low", kind: "temperature"},
  {key: "precipProbMax", label: "Precip. chance", kind: "percent"},
  {key: "precipSum", label: "Precipitation", kind: "precipitation"},
  {key: "rainSum", label: "Rain", kind: "precipitation"},
  {key: "showersSum", label: "Showers", kind: "precipitation"},
  {key: "snowfallSum", label: "Snowfall", kind: "snowfall"},
  {key: "precipHours", label: "Precip. hours", kind: "hours"},
  {key: "windMax", label: "Wind max", kind: "speed"},
  {key: "gustMax", label: "Gusts max", kind: "speed"},
  {key: "windDirDominant", label: "Wind from", kind: "direction"},
  {key: "uvMax", label: "UV max", kind: "uv"},
  {key: "sunrise", label: "Sunrise", kind: "clock"},
  {key: "sunset", label: "Sunset", kind: "clock"},
  {key: "daylight", label: "Daylight", kind: "seconds"},
  {key: "sunshine", label: "Sunshine", kind: "seconds"},
];

const QUANTITIES = new Set(["temperature", "precipitation", "snowfall", "depth", "speed", "pressure", "distance"]);

/**
 * Pure function. A column's header with its unit.
 *
 * @param {object} column - Entry of HOURLY_COLUMNS / DAILY_COLUMNS
 * @param {object} units - The user's unit settings
 * @returns {string}
 *
 * @example columnHeader({label: "Wind", kind: "speed"}, {speed: "mph"}) // "Wind (mph)"
 * @example columnHeader({label: "Humidity", kind: "percent"}, {})        // "Humidity (%)"
 * @example columnHeader({label: "Time", kind: "time"}, {})               // "Time"
 */
export function columnHeader(column, units) {
  if (QUANTITIES.has(column.kind)) return `${column.label} (${unitOption(column.kind, units).label})`;
  const SUFFIX = {percent: "%", direction: "°", hours: "h"};
  return SUFFIX[column.kind] ? `${column.label} (${SUFFIX[column.kind]})` : column.label;
}

/**
 * Pure function. A cell's text for the Table view (units in the header, so not repeated in cells).
 *
 * @param {object} column - Column entry
 * @param {any} value - Canonical value (times: naive ms)
 * @param {object} units - The user's unit settings
 * @returns {string}
 *
 * @example cellText({kind: "temperature"}, 21.6, {temperature: "c"}) // "22°"
 * @example cellText({kind: "direction"}, 230, {})                    // "230° SW"
 * @example cellText({kind: "code"}, 63, {})                          // "Rain"
 */
export function cellText(column, value, units) {
  if (value == null) return "—";
  switch (column.kind) {
    case "time": return `${localDate(value)} ${clockTime(value, units.clock)}`;
    case "date": return localDate(value);
    case "clock": return clockTime(value, units.clock);
    case "code": return describeCode(value).label;
    case "percent": return String(Math.round(value));
    case "uv": return value.toFixed(1);
    case "direction": return `${Math.round(value)}° ${compass(value)}`;
    case "seconds": return duration(value);
    case "hours": return String(value);
    default: return format(column.kind, value, units, {unit: false});
  }
}

/**
 * Pure function. A cell's value for CSV: numbers converted to the user's units at full precision, times as local ISO.
 *
 * @param {object} column - Column entry
 * @param {any} value - Canonical value
 * @param {object} units - The user's unit settings
 * @returns {string}
 *
 * @example csvValue({kind: "temperature"}, 20, {temperature: "f"})     // "68"
 * @example csvValue({kind: "time"}, 1664373600000, {})                 // "2022-09-28T14:00"
 * @example csvValue({kind: "code"}, 63, {})                            // "63 Rain"
 * @example csvValue({kind: "speed"}, null, {speed: "kmh"})             // ""
 */
export function csvValue(column, value, units) {
  if (value == null) return "";
  if (column.kind === "time" || column.kind === "clock") return toLocalIso(value);
  if (column.kind === "date") return toLocalIso(value).slice(0, 10);
  if (column.kind === "code") return `${value} ${describeCode(value).label}`;
  if (QUANTITIES.has(column.kind)) return String(Number(convert(column.kind, value, units).toFixed(4)));
  return String(value);
}

/**
 * Pure function. CSV text of one block (hourly or daily) in the user's units.
 *
 * @param {object} block - Model hourly or daily block
 * @param {object[]} columns - HOURLY_COLUMNS or DAILY_COLUMNS
 * @param {object} units - The user's unit settings
 * @returns {string}
 *
 * @example toCsv({time: [1664373600000], temperature: [20]}, [{key: "time", label: "Time", kind: "time"}, {key: "temperature", label: "Temperature", kind: "temperature"}], {temperature: "c"})
 * // "Time,Temperature (°C)\n2022-09-28T14:00,20\n"
 */
export function toCsv(block, columns, units) {
  const quote = text => /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  const lines = [columns.map(column => quote(columnHeader(column, units))).join(",")];
  for (let row = 0; row < block.time.length; row++) lines.push(columns.map(column => quote(csvValue(column, block[column.key][row], units))).join(","));
  return lines.join("\n") + "\n";
}
