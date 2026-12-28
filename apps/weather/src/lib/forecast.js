/**
 * The forecast model. One shape for live forecasts, bundled demos and imported files.
 *
 * Time: Open-Meteo (timezone=auto) returns local wall-clock strings ("2026-12-21T14:00"). They are parsed as if they were
 * UTC ("naive ms") and always formatted with timeZone "UTC", so every time shows the place's own clock, wherever the
 * viewer is. Real instants (for the sun and moon) are naive ms minus the place's UTC offset.
 *
 * Units: canonical Open-Meteo units (°C, km/h, mm, cm of snowfall, m of snow depth, hPa, m of visibility); see units.js.
 */

/** Open-Meteo variables, requested by the app and by the demo recorder. */
export const CURRENT_VARS = ["temperature_2m", "relative_humidity_2m", "apparent_temperature", "is_day", "precipitation", "rain", "showers", "snowfall",
  "weather_code", "cloud_cover", "pressure_msl", "wind_speed_10m", "wind_direction_10m", "wind_gusts_10m"];
export const HOURLY_VARS = ["temperature_2m", "apparent_temperature", "dew_point_2m", "relative_humidity_2m", "precipitation_probability", "precipitation",
  "rain", "showers", "snowfall", "snow_depth", "weather_code", "pressure_msl", "cloud_cover", "cloud_cover_low", "cloud_cover_mid", "cloud_cover_high",
  "visibility", "wind_speed_10m", "wind_direction_10m", "wind_gusts_10m", "uv_index", "is_day"];
export const DAILY_VARS = ["weather_code", "temperature_2m_max", "temperature_2m_min", "apparent_temperature_max", "apparent_temperature_min", "sunrise", "sunset",
  "daylight_duration", "sunshine_duration", "uv_index_max", "precipitation_sum", "rain_sum", "showers_sum", "snowfall_sum", "precipitation_hours",
  "precipitation_probability_max", "wind_speed_10m_max", "wind_gusts_10m_max", "wind_direction_10m_dominant"];

/** Open-Meteo name -> model name, per block. */
const HOURLY_NAMES = {temperature_2m: "temperature", apparent_temperature: "apparent", dew_point_2m: "dewPoint", relative_humidity_2m: "humidity",
  precipitation_probability: "precipProbability", precipitation: "precipitation", rain: "rain", showers: "showers", snowfall: "snowfall", snow_depth: "snowDepth",
  weather_code: "code", pressure_msl: "pressure", cloud_cover: "cloudCover", cloud_cover_low: "cloudLow", cloud_cover_mid: "cloudMid", cloud_cover_high: "cloudHigh",
  visibility: "visibility", wind_speed_10m: "windSpeed", wind_direction_10m: "windDirection", wind_gusts_10m: "windGusts", uv_index: "uv", is_day: "isDay"};
const DAILY_NAMES = {weather_code: "code", temperature_2m_max: "tempMax", temperature_2m_min: "tempMin", apparent_temperature_max: "apparentMax",
  apparent_temperature_min: "apparentMin", sunrise: "sunrise", sunset: "sunset", daylight_duration: "daylight", sunshine_duration: "sunshine", uv_index_max: "uvMax",
  precipitation_sum: "precipSum", rain_sum: "rainSum", showers_sum: "showersSum", snowfall_sum: "snowfallSum", precipitation_hours: "precipHours",
  precipitation_probability_max: "precipProbMax", wind_speed_10m_max: "windMax", wind_gusts_10m_max: "gustMax", wind_direction_10m_dominant: "windDirDominant"};
const CURRENT_FROM_HOURLY = ["temperature", "apparent", "dewPoint", "humidity", "precipitation", "rain", "showers", "snowfall", "code", "pressure", "cloudCover",
  "visibility", "windSpeed", "windDirection", "windGusts", "uv", "isDay", "precipProbability"];

export const FILE_FORMAT = "penguin-weather";
export const FILE_VERSION = 1;
export const FORECAST_DAYS = 14;
export const WINDOW_HOURS = 48;
const HOUR_MS = 3600e3;
const DAY_MS = 24 * HOUR_MS;

/**
 * Pure function. Open-Meteo forecast URL for a place, canonical units, the place's own time zone.
 *
 * @param {number} latitude
 * @param {number} longitude
 * @returns {string}
 *
 * @example forecastUrl(52.52, 13.41) // "https://api.open-meteo.com/v1/forecast?latitude=52.52&longitude=13.41&current=temperature_2m,...&forecast_days=14&timezone=auto"
 */
export function forecastUrl(latitude, longitude) {
  const params = new URLSearchParams({latitude: String(latitude), longitude: String(longitude), current: CURRENT_VARS.join(","),
    hourly: HOURLY_VARS.join(","), daily: DAILY_VARS.join(","), forecast_days: String(FORECAST_DAYS), timezone: "auto"});
  return `https://api.open-meteo.com/v1/forecast?${decodeURIComponent(params.toString())}`;
}

/**
 * Pure function. Open-Meteo geocoding search URL.
 *
 * @param {string} name - City or place name, at least 2 letters (the API returns nothing for fewer)
 * @param {number} [count] - Results to return
 * @returns {string}
 *
 * @example geocodeUrl("Reykjavik") // "https://geocoding-api.open-meteo.com/v1/search?name=Reykjavik&count=10&language=en&format=json"
 */
export function geocodeUrl(name, count = 10) {
  return `https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({name, count: String(count), language: "en", format: "json"})}`;
}

/**
 * Pure function. Parses a local wall-clock ISO string to naive ms (as if UTC). Dates without a time are midnight.
 *
 * @param {string|null} text - "YYYY-MM-DDTHH:MM" or "YYYY-MM-DD"
 * @returns {number|null}
 *
 * @example parseLocal("2022-09-28T14:00") // 1664373600000
 * @example parseLocal("2022-09-28")       // 1664323200000
 * @example parseLocal(null)               // null
 */
export function parseLocal(text) {
  if (text == null) return null;
  const ms = Date.parse(text.length === 10 ? `${text}T00:00Z` : `${text}Z`);
  if (Number.isNaN(ms)) throw new Error(`Bad time "${text}"`);
  return ms;
}

/**
 * Pure function. Formats naive ms back to a local wall-clock ISO string (minutes precision).
 *
 * @param {number} ms - Naive ms
 * @returns {string}
 *
 * @example toLocalIso(1664373600000) // "2022-09-28T14:00"
 */
export function toLocalIso(ms) {
  return new Date(ms).toISOString().slice(0, 16);
}

/**
 * Pure function. Index of the last time at or before `ms` (clamped to the first), in an ascending list.
 *
 * @param {number[]} times - Ascending naive ms
 * @param {number} ms - Naive ms
 * @returns {number}
 *
 * @example indexAt([0, 10, 20], 15) // 1
 * @example indexAt([0, 10, 20], -5) // 0
 * @example indexAt([0, 10, 20], 99) // 2
 */
export function indexAt(times, ms) {
  let index = 0;
  while (index + 1 < times.length && times[index + 1] <= ms) index++;
  return index;
}

/**
 * Pure function. Renames one Open-Meteo block's arrays to model names and parses its time columns.
 *
 * @param {object|undefined} block - Open-Meteo `hourly` or `daily`
 * @param {object} names - Open-Meteo name -> model name
 * @param {string[]} timeKeys - Model names holding times
 * @returns {object} {time: number[], [model name]: array} (absent variables are arrays of null)
 *
 * @example renameBlock({time: ["2022-09-28"], uv_index_max: [7]}, {uv_index_max: "uvMax"}, []) // {time: [1664323200000], uvMax: [7]}
 */
function renameBlock(block, names, timeKeys) {
  if (!block?.time) throw new Error("Forecast has no time column");
  const time = block.time.map(parseLocal);
  const out = {time};
  for (const [api, model] of Object.entries(names)) {
    const column = block[api] ?? time.map(() => null);
    out[model] = timeKeys.includes(model) ? column.map(parseLocal) : column;
  }
  return out;
}

/**
 * Pure function. Builds the app's forecast model from a saved file (live, demo or import). When the file has no
 * `current` block (demos recorded from the archive have none), current conditions are the hourly row at `now`, and
 * `current.derived` says so.
 *
 * @param {object} file - {format, version, kind, place, now, fetchedAt, source, notes, title, description, response}
 * @returns {object} Model: {kind, title, description, place, now, utcOffsetMs, fetchedAt, source, notes, current, hourly, daily, file}
 *
 * @example // normalize(demoFile).current.temperature // 27.3 (°C, from the hourly row at file.now)
 */
export function normalize(file) {
  if (file?.format !== FILE_FORMAT) throw new Error(`Not a ${FILE_FORMAT} file`);
  if (file.version > FILE_VERSION) throw new Error(`File version ${file.version} is newer than this app (${FILE_VERSION})`);
  const response = file.response;
  const hourly = renameBlock(response.hourly, HOURLY_NAMES, []);
  const daily = renameBlock(response.daily, DAILY_NAMES, ["sunrise", "sunset"]);
  const now = parseLocal(file.now ?? response.current?.time);
  const index = indexAt(hourly.time, now);
  const fromHourly = Object.fromEntries(CURRENT_FROM_HOURLY.map(key => [key, hourly[key][index]]));
  const current = {...fromHourly, time: now, derived: !response.current};  // the live current block (15-minute data) overrides the hour's values it has
  for (const [api, value] of Object.entries(response.current ?? {})) if (HOURLY_NAMES[api]) current[HOURLY_NAMES[api]] = value;
  return {
    kind: file.kind, title: file.title ?? null, description: file.description ?? null,
    place: {...file.place, timezone: response.timezone, timezoneAbbreviation: response.timezone_abbreviation, elevation: response.elevation},
    now, utcOffsetMs: response.utc_offset_seconds * 1000, fetchedAt: file.fetchedAt ?? null, source: file.source ?? "Open-Meteo", notes: file.notes ?? [],
    current, hourly, daily, file,
  };
}

/**
 * Pure function. Wraps an Open-Meteo response as a saved file.
 *
 * @param {object} response - Open-Meteo forecast JSON
 * @param {object} place - {name, region, country, latitude, longitude}
 * @param {string} fetchedAt - ISO instant of the fetch
 * @returns {object} File in FILE_FORMAT
 *
 * @example // makeFile(json, {name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.7}, "2026-12-21T11:45:00Z").kind // "live"
 */
export function makeFile(response, place, fetchedAt) {
  return {format: FILE_FORMAT, version: FILE_VERSION, kind: "live", place, now: response.current?.time ?? null, fetchedAt,
    source: "Open-Meteo forecast API (open-meteo.com), CC BY 4.0", notes: [], response};
}

/**
 * Pure function. The hourly rows of the window that starts at the hour holding `start` and spans `hours`.
 *
 * @param {object} hourly - Model hourly block
 * @param {number} start - Naive ms
 * @param {number} [hours] - Window length
 * @returns {{from: number, to: number}} Index range [from, to) into the hourly arrays
 *
 * @example hourWindow({time: [0, 3600e3, 7200e3]}, 3600e3, 48) // {from: 1, to: 3}
 */
export function hourWindow(hourly, start, hours = WINDOW_HOURS) {
  const from = indexAt(hourly.time, start);
  return {from, to: Math.min(hourly.time.length, from + hours)};
}

/**
 * Pure function. Index of the daily row holding naive ms `ms`.
 *
 * @param {object} daily - Model daily block
 * @param {number} ms - Naive ms
 * @returns {number}
 *
 * @example dayIndex({time: [0, 86400e3]}, 90000e3) // 1
 */
export function dayIndex(daily, ms) {
  return indexAt(daily.time, Math.floor(ms / DAY_MS) * DAY_MS);
}

/**
 * Pure function. Formats naive ms as the place's clock time.
 *
 * @param {number} ms - Naive ms
 * @param {string} clock - "24" or "12"
 * @returns {string}
 *
 * @example clockTime(1664373600000, "24") // "14:00"
 * @example clockTime(1664373600000, "12") // "2 PM"
 * @example clockTime(1664375400000, "12") // "2:30 PM"
 */
export function clockTime(ms, clock) {
  const date = new Date(ms), hours = date.getUTCHours(), minutes = date.getUTCMinutes();
  if (clock === "24") return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  const hour12 = hours % 12 || 12, suffix = hours < 12 ? "AM" : "PM";
  return minutes ? `${hour12}:${String(minutes).padStart(2, "0")} ${suffix}` : `${hour12} ${suffix}`;
}

/**
 * Pure function. Formats naive ms as a date.
 *
 * @param {number} ms - Naive ms
 * @param {object} [options] - Intl.DateTimeFormat options (timeZone is always UTC: naive ms)
 * @returns {string}
 *
 * @example localDate(1664373600000)                    // "Wed, Sep 28"
 * @example localDate(1664373600000, {weekday: "long"}) // "Wednesday"
 */
export function localDate(ms, options = {weekday: "short", month: "short", day: "numeric"}) {
  return new Intl.DateTimeFormat("en-US", {...options, timeZone: "UTC"}).format(ms);
}

/**
 * Pure function. Formats a duration in seconds as hours and minutes.
 *
 * @param {number|null} seconds
 * @returns {string}
 *
 * @example duration(37230) // "10h 21m"
 * @example duration(0)     // "0h 00m"
 */
export function duration(seconds) {
  if (seconds == null) return "—";
  const minutes = Math.round(seconds / 60);
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

/**
 * Pure function. The sun's state on a day, for days with polar night or midnight sun (Open-Meteo then reports sunrise
 * and sunset at midnight with a daylight duration of 0 or 24 hours).
 *
 * @param {number} daylightSeconds - daylight_duration of the day
 * @returns {"normal"|"polar-night"|"midnight-sun"}
 *
 * @example sunState(0)     // "polar-night"
 * @example sunState(86400) // "midnight-sun"
 * @example sunState(30000) // "normal"
 */
export function sunState(daylightSeconds) {
  if (daylightSeconds <= 0) return "polar-night";
  if (daylightSeconds >= 86400 - 60) return "midnight-sun";
  return "normal";
}

/**
 * Pure function. One-line place name: "Name, Region, Country" without repeats or blanks.
 *
 * @param {{name: string, region?: string, country?: string}} place
 * @returns {string}
 *
 * @example placeLabel({name: "Paris", region: "Île-de-France", country: "France"}) // "Paris, Île-de-France, France"
 * @example placeLabel({name: "Monaco", region: "Monaco", country: "Monaco"})       // "Monaco"
 */
export function placeLabel(place) {
  return [...new Set([place.name, place.region, place.country].filter(Boolean))].join(", ");
}

/**
 * Pure function. Stable key of a place (rounded coordinates), for saved places and the cache.
 *
 * @param {{latitude: number, longitude: number}} place
 * @returns {string}
 *
 * @example placeKey({latitude: 52.52437, longitude: 13.41053}) // "52.524,13.411"
 */
export function placeKey(place) {
  return `${place.latitude.toFixed(3)},${place.longitude.toFixed(3)}`;
}

/**
 * Pure function. The "About this forecast" text: place, position, data source, when it was fetched or recorded, and the
 * notes that came with the file. One fact per line.
 *
 * @param {object} model - normalize() result
 * @returns {string}
 *
 * @example aboutText({place: {name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.75, timezone: "Europe/Oslo", elevation: 12}, source: "Open-Meteo", fetchedAt: "2026-12-21T11:45:00Z", description: null, notes: [], file: {kind: "live"}})
 * // "Oslo, Norway\n59.90° N, 10.75° E, 12 m, Europe/Oslo\nSource: Open-Meteo\nFetched 2026-12-21 11:45 UTC"
 */
export function aboutText(model) {
  const {place} = model;
  const position = `${Math.abs(place.latitude).toFixed(2)}° ${place.latitude >= 0 ? "N" : "S"}, ${Math.abs(place.longitude).toFixed(2)}° ${place.longitude >= 0 ? "E" : "W"}`;
  return [placeLabel(place), `${position}${place.elevation != null ? `, ${Math.round(place.elevation)} m` : ""}, ${place.timezone}`, model.description, `Source: ${model.source}`,
    model.fetchedAt ? `${model.file.kind === "demo" ? "Fetched for this app" : "Fetched"} ${model.fetchedAt.slice(0, 16).replace("T", " ")} UTC` : null, ...model.notes].filter(Boolean).join("\n");
}
