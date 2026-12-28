/*
  Place search (Photon, by Komoot: built for type-ahead) and "what is here" (Nominatim reverse lookup, one request per click on a button).
  Both are free public services with usage policies: callers debounce, answers are cached for the session, nothing is looped.
*/

export const PHOTON_URL = "https://photon.komoot.io/api/";
export const NOMINATIM_REVERSE_URL = "https://nominatim.openstreetmap.org/reverse";
const PLACE_ICONS = {city: "mdi:city", town: "mdi:city-variant-outline", village: "mdi:home-group", suburb: "mdi:home-city-outline", country: "mdi:flag-outline", state: "mdi:map-outline", peak: "mdi:summit",
  station: "mdi:train", bus_stop: "mdi:bus-stop", aerodrome: "mdi:airplane", restaurant: "mdi:silverware-fork-knife", cafe: "mdi:coffee-outline", park: "mdi:tree-outline", water: "mdi:waves", museum: "mdi:bank-outline",
  hotel: "mdi:bed-outline", attraction: "mdi:camera-outline", viewpoint: "mdi:binoculars", street: "mdi:road-variant", residential: "mdi:road-variant", house: "mdi:home-outline"};
const DEFAULT_PLACE_ICON = "mdi:map-marker-outline";

const cache = new Map();  // request URL -> Promise of the parsed answer

/**
 * Pure function. A result row's second line: the parts of an address that differ from the name.
 * @param {object} properties Photon feature properties
 * @returns {string}
 * @example addressLine({name: "Alfama", city: "Lisboa", country: "Portugal"}) // "Lisboa, Portugal"
 * @example addressLine({name: "Casa", street: "Rua X", housenumber: "4", city: "Porto"}) // "4 Rua X, Porto"
 */
export function addressLine(properties) {
  const street = properties.street && properties.street !== properties.name ? [properties.housenumber, properties.street].filter(Boolean).join(" ") : "";
  const parts = [street, properties.district, properties.city !== properties.name ? properties.city : "", properties.state !== properties.name ? properties.state : "", properties.country !== properties.name ? properties.country : ""];
  return [...new Set(parts.filter(Boolean))].join(", ");
}

/**
 * Pure function. The icon for a kind of place.
 * @param {string} kind OSM value such as "city" or "cafe"
 * @returns {string} mdi icon name
 * @example placeIcon("cafe") // "mdi:coffee-outline"
 * @example placeIcon("unknown-thing") // "mdi:map-marker-outline"
 */
export function placeIcon(kind) {
  return PLACE_ICONS[kind] ?? DEFAULT_PLACE_ICON;
}

/**
 * Pure function. Search results from a Photon answer.
 * @param {object} data Photon FeatureCollection
 * @returns {{id: string, name: string, detail: string, position: number[], bounds: number[]|null, kind: string}[]} bounds is [west, south, east, north] when the place is an area
 * @example parsePhoton({features: [{geometry: {type: "Point", coordinates: [1, 2]}, properties: {name: "X", osm_id: 5, osm_type: "N", osm_value: "city"}}]})[0].name // "X"
 */
export function parsePhoton(data) {
  return data.features.filter(feature => feature.geometry?.type === "Point").map(({geometry, properties}) => {
    const extent = properties.extent;  // [west, north, east, south]
    return {
      id: `${properties.osm_type}${properties.osm_id}`, name: properties.name ?? addressLine(properties).split(",")[0] ?? "Unnamed place",
      detail: addressLine(properties), position: geometry.coordinates, kind: properties.osm_value ?? "",
      bounds: extent ? [extent[0], extent[3], extent[2], extent[1]] : null,
    };
  });
}

/** Query. Fetches JSON once per URL for the session; a failure is not kept, so a retry asks again. */
function cachedJson(url, signal) {
  if (!cache.has(url)) {
    const request = fetch(url, {signal}).then(response => {
      if (!response.ok) throw new Error(`The search service answered ${response.status}. Try again in a moment.`);
      return response.json();
    }).catch(error => { cache.delete(url); throw error.name === "AbortError" || error.message.startsWith("The search") ? error : new Error("Cannot reach the search service. Check your connection."); });
    cache.set(url, request);
  }
  return cache.get(url);
}

/**
 * Query. Finds places and addresses by name, ranked near a position.
 * @param {string} text
 * @param {number[]} near [lng, lat] the map's centre
 * @param {AbortSignal} [signal]
 * @returns {Promise<object[]>} see parsePhoton
 */
export async function searchPlaces(text, near, signal) {
  const query = new URLSearchParams({q: text, lang: "en", lon: near[0].toFixed(2), lat: near[1].toFixed(2)});  // two decimals: the bias needs no more, and the cache hits more often
  return parsePhoton(await cachedJson(`${PHOTON_URL}?${query}`, signal));
}

/**
 * Query. The address of a position.
 * @param {number[]} position [lng, lat]
 * @param {AbortSignal} [signal]
 * @returns {Promise<{name: string, address: string}>}
 */
export async function reverseLookup([lng, lat], signal) {
  const query = new URLSearchParams({format: "jsonv2", lat: lat.toFixed(5), lon: lng.toFixed(5), zoom: "18"});
  const data = await cachedJson(`${NOMINATIM_REVERSE_URL}?${query}`, signal);
  if (data.error) return {name: "", address: "Nothing mapped here."};
  return {name: data.name ?? "", address: data.display_name};
}
