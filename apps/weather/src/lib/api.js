/**
 * Network queries: Open-Meteo forecast and geocoding (free, no key, CORS), BigDataCloud's client reverse geocoder (free,
 * no key, CORS) for naming a located position, and the browser's geolocation.
 */
import {forecastUrl, geocodeUrl} from "./forecast.js";

/**
 * Query. Fetches JSON; throws a readable error for network failures and non-OK replies.
 *
 * @param {string} url
 * @param {AbortSignal} [signal]
 * @returns {Promise<any>}
 *
 * @example // await getJson("https://api.open-meteo.com/v1/forecast?...") // {latitude: ..., hourly: {...}}
 */
async function getJson(url, signal) {
  let response;
  try {
    response = await fetch(url, {signal});
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error(`No connection to ${new URL(url).hostname}`);
  }
  const body = await response.json().catch(() => null);  // an error page may not be JSON; the status below still reports it
  if (!response.ok) throw new Error(body?.reason ?? `${new URL(url).hostname} replied ${response.status}`);
  return body;
}

/**
 * Query. The forecast for a position (Open-Meteo JSON, canonical units, local time zone).
 *
 * @param {number} latitude
 * @param {number} longitude
 * @returns {Promise<object>}
 *
 * @example // (await fetchForecast(59.91, 10.75)).hourly.time.length // 336
 */
export function fetchForecast(latitude, longitude) {
  return getJson(forecastUrl(latitude, longitude));
}

/**
 * Query. Places matching a name, as app places.
 *
 * @param {string} name - At least two letters
 * @param {AbortSignal} [signal] - Cancels a search the user has typed past
 * @returns {Promise<Array<{name: string, region: string, country: string, latitude: number, longitude: number, population: number|null}>>}
 *
 * @example // (await searchPlaces("Bergen"))[0] // {name: "Bergen", region: "Vestland", country: "Norway", latitude: 60.39, longitude: 5.32, ...}
 */
export async function searchPlaces(name, signal) {
  const body = await getJson(geocodeUrl(name), signal);
  return (body.results ?? []).map(result => ({name: result.name, region: result.admin1 ?? "", country: result.country ?? "",
    latitude: result.latitude, longitude: result.longitude, population: result.population ?? null}));
}

/**
 * Query. A name for a position (city, region, country).
 *
 * @param {number} latitude
 * @param {number} longitude
 * @returns {Promise<{name: string, region: string, country: string}>}
 *
 * @example // await reverseGeocode(59.91, 10.75) // {name: "Oslo", region: "Oslo", country: "Norway"}
 */
export async function reverseGeocode(latitude, longitude) {
  const params = new URLSearchParams({latitude: String(latitude), longitude: String(longitude), localityLanguage: "en"});
  const body = await getJson(`https://api.bigdatacloud.net/data/reverse-geocode-client?${params}`);
  return {name: body.city || body.locality || "My location", region: body.principalSubdivision ?? "", country: body.countryName ?? ""};
}

/**
 * Query. Why the browser cannot give a position here, or null when it can try.
 *
 * @returns {string|null}
 *
 * @example // geolocationBlocker() // "Location needs a secure page (https or localhost). Search for a city instead."
 */
export function geolocationBlocker() {
  if (!window.isSecureContext) return "Location needs a secure page (https or localhost). Search for a city instead.";
  if (!navigator.geolocation) return "This browser cannot give a location. Search for a city instead.";
  return null;
}

/**
 * Query. The user's position (asks the user's permission). Rejects with a readable reason.
 *
 * @returns {Promise<{latitude: number, longitude: number}>}
 *
 * @example // await currentPosition() // {latitude: 59.9139, longitude: 10.7522}
 */
export function currentPosition() {
  const TIMEOUT_MS = 20000;  // a cold GPS fix can take several seconds; past this the user should search instead
  const MAX_AGE_MS = 600000;  // a fix from the last ten minutes is close enough for a forecast
  const REASONS = {1: "Location permission was denied. Allow it in the browser, or search for a city.", 2: "The position is unavailable. Search for a city instead.", 3: "Finding the position took too long. Try again or search for a city."};
  return new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(
    position => resolve({latitude: position.coords.latitude, longitude: position.coords.longitude}),
    error => reject(new Error(REASONS[error.code] ?? error.message)),
    {timeout: TIMEOUT_MS, maximumAge: MAX_AGE_MS}));
}
