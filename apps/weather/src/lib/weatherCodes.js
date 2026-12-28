/**
 * WMO weather interpretation codes (the `weather_code` Open-Meteo returns), with a label, a bundled mdi icon for day and
 * night, and a `kind` that the sky scene and the penguin read.
 * Kinds: clear, partly, cloudy, fog, drizzle, rain, freezing, snow, showers, snowshowers, thunder, hail.
 */
export const WEATHER_CODES = {
  0: {label: "Clear sky", kind: "clear", day: "mdi:weather-sunny", night: "mdi:weather-night"},
  1: {label: "Mainly clear", kind: "partly", day: "mdi:weather-partly-cloudy", night: "mdi:weather-night-partly-cloudy"},
  2: {label: "Partly cloudy", kind: "partly", day: "mdi:weather-partly-cloudy", night: "mdi:weather-night-partly-cloudy"},
  3: {label: "Overcast", kind: "cloudy", day: "mdi:weather-cloudy", night: "mdi:weather-cloudy"},
  45: {label: "Fog", kind: "fog", day: "mdi:weather-fog", night: "mdi:weather-fog"},
  48: {label: "Freezing fog", kind: "fog", day: "mdi:weather-fog", night: "mdi:weather-fog"},
  51: {label: "Light drizzle", kind: "drizzle", day: "mdi:weather-partly-rainy", night: "mdi:weather-rainy"},
  53: {label: "Drizzle", kind: "drizzle", day: "mdi:weather-rainy", night: "mdi:weather-rainy"},
  55: {label: "Dense drizzle", kind: "drizzle", day: "mdi:weather-rainy", night: "mdi:weather-rainy"},
  56: {label: "Freezing drizzle", kind: "freezing", day: "mdi:weather-snowy-rainy", night: "mdi:weather-snowy-rainy"},
  57: {label: "Dense freezing drizzle", kind: "freezing", day: "mdi:weather-snowy-rainy", night: "mdi:weather-snowy-rainy"},
  61: {label: "Light rain", kind: "rain", day: "mdi:weather-rainy", night: "mdi:weather-rainy"},
  63: {label: "Rain", kind: "rain", day: "mdi:weather-pouring", night: "mdi:weather-pouring"},
  65: {label: "Heavy rain", kind: "rain", day: "mdi:weather-pouring", night: "mdi:weather-pouring"},
  66: {label: "Freezing rain", kind: "freezing", day: "mdi:weather-snowy-rainy", night: "mdi:weather-snowy-rainy"},
  67: {label: "Heavy freezing rain", kind: "freezing", day: "mdi:weather-snowy-rainy", night: "mdi:weather-snowy-rainy"},
  71: {label: "Light snow", kind: "snow", day: "mdi:weather-snowy", night: "mdi:weather-snowy"},
  73: {label: "Snow", kind: "snow", day: "mdi:weather-snowy", night: "mdi:weather-snowy"},
  75: {label: "Heavy snow", kind: "snow", day: "mdi:weather-snowy-heavy", night: "mdi:weather-snowy-heavy"},
  77: {label: "Snow grains", kind: "snow", day: "mdi:weather-snowy", night: "mdi:weather-snowy"},
  80: {label: "Light showers", kind: "showers", day: "mdi:weather-partly-rainy", night: "mdi:weather-rainy"},
  81: {label: "Showers", kind: "showers", day: "mdi:weather-rainy", night: "mdi:weather-rainy"},
  82: {label: "Violent showers", kind: "showers", day: "mdi:weather-pouring", night: "mdi:weather-pouring"},
  85: {label: "Snow showers", kind: "snowshowers", day: "mdi:weather-partly-snowy", night: "mdi:weather-snowy"},
  86: {label: "Heavy snow showers", kind: "snowshowers", day: "mdi:weather-snowy-heavy", night: "mdi:weather-snowy-heavy"},
  95: {label: "Thunderstorm", kind: "thunder", day: "mdi:weather-lightning-rainy", night: "mdi:weather-lightning-rainy"},
  96: {label: "Thunderstorm, hail", kind: "hail", day: "mdi:weather-hail", night: "mdi:weather-hail"},
  99: {label: "Thunderstorm, heavy hail", kind: "hail", day: "mdi:weather-hail", night: "mdi:weather-hail"},
};

const UNKNOWN = {label: "Unknown", kind: "cloudy", day: "mdi:weather-cloudy-alert", night: "mdi:weather-cloudy-alert"};

/**
 * Pure function. Describes a WMO weather code. A code outside the WMO table (or a missing value) reads "Unknown" with an
 * alert icon, so the gap is visible on screen, never hidden.
 *
 * @param {number|null} code - WMO weather code
 * @param {boolean} [isDay] - Day or night icon
 * @returns {{label: string, kind: string, icon: string}}
 *
 * @example describeCode(63, true)  // {label: "Rain", kind: "rain", icon: "mdi:weather-pouring"}
 * @example describeCode(0, false)  // {label: "Clear sky", kind: "clear", icon: "mdi:weather-night"}
 * @example describeCode(null)      // {label: "Unknown", kind: "cloudy", icon: "mdi:weather-cloudy-alert"}
 */
export function describeCode(code, isDay = true) {
  const entry = WEATHER_CODES[code] ?? UNKNOWN;
  return {label: entry.label, kind: entry.kind, icon: isDay ? entry.day : entry.night};
}
