/*
  Geometry and formatting helpers. Positions are [lng, lat] in degrees (the GeoJSON order); elevations are metres.
  Everything here is a pure function; the doctest-style examples are the tests (run by agents/.scratchpad/maps/doctests.mjs).
*/
import {distance as turfDistance, length as turfLength, area as turfArea, lineString, polygon, bbox as turfBbox, nearestPointOnLine, along, point} from "@turf/turf";

export const METRES_PER_KM = 1000;
export const METRES_PER_MILE = 1609.344;
export const METRES_PER_FOOT = 0.3048;
export const FEET_PER_METRE = 1 / METRES_PER_FOOT;
export const SQUARE_METRES_PER_HECTARE = 10000;
export const SQUARE_METRES_PER_SQUARE_KM = 1e6;
export const SQUARE_METRES_PER_ACRE = 4046.8564224;
export const SQUARE_METRES_PER_SQUARE_MILE = 2589988.110336;
export const SECONDS_PER_MINUTE = 60;
export const MINUTES_PER_HOUR = 60;
export const COORDINATE_DECIMALS = 5;  // 1.1 m: finer than any GPS fix, and keeps files small
const SHORT_DISTANCE_M = 1000;  // below this a metric distance reads in metres
const SHORT_IMPERIAL_MILES = 0.1;  // below this an imperial distance reads in feet
const SMALL_AREA_M2 = 10000;  // below this a metric area reads in square metres
const TWO_DIGIT = 10;
const DECIMAL_LIMIT = 100;  // a value of 100 or more shows no decimals

/**
 * Pure function. Rounds a position to the project's coordinate precision.
 * @param {number[]} position [lng, lat] or [lng, lat, ele]
 * @returns {number[]}
 * @example roundPosition([13.4049999999, 52.5200066]) // [13.405, 52.52001]
 */
export function roundPosition(position) {
  const factor = 10 ** COORDINATE_DECIMALS;
  return position.map(value => Math.round(value * factor) / factor);
}

/**
 * Pure function. Great-circle distance between two positions.
 * @param {number[]} a [lng, lat]
 * @param {number[]} b [lng, lat]
 * @returns {number} metres
 * @example Math.round(haversine([0, 0], [0, 1])) // 111195
 */
export function haversine(a, b) {
  return turfDistance(point(a), point(b), {units: "meters"});
}

/**
 * Pure function. Length of a path.
 * @param {number[][]} coords [[lng, lat], ...]
 * @returns {number} metres (0 for fewer than two points)
 * @example Math.round(pathLength([[0, 0], [0, 1], [0, 2]])) // 222390
 * @example pathLength([[1, 1]]) // 0
 */
export function pathLength(coords) {
  return coords.length < 2 ? 0 : turfLength(lineString(coords), {units: "meters"});
}

/**
 * Pure function. Cumulative distance along a path.
 * @param {number[][]} coords [[lng, lat], ...]
 * @returns {number[]} metres from the start, one per position (the first is 0)
 * @example cumulative([[0, 0], [0, 1], [0, 2]]).map(Math.round) // [0, 111195, 222390]
 */
export function cumulative(coords) {
  let total = 0;
  return coords.map((position, index) => (total += index ? haversine(coords[index - 1], position) : 0));
}

/**
 * Pure function. Ground area of a polygon ring (the ring is closed here).
 * @param {number[][]} ring [[lng, lat], ...] without the repeated first position
 * @returns {number} square metres (0 for fewer than three points)
 * @example Math.round(ringArea([[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01]]) / 1e4) // 124  (1.24 km²: a 0.01 degree square at the equator)
 */
export function ringArea(ring) {
  return ring.length < 3 ? 0 : turfArea(polygon([[...ring, ring[0]]]));
}

/**
 * Pure function. Perimeter of a polygon ring.
 * @param {number[][]} ring [[lng, lat], ...] without the repeated first position
 * @returns {number} metres
 * @example Math.round(ringPerimeter([[0, 0], [0, 1], [1, 1]])) > 0 // true
 */
export function ringPerimeter(ring) {
  return ring.length < 2 ? 0 : pathLength([...ring, ring[0]]);
}

/**
 * Pure function. Bounding box of positions.
 * @param {number[][]} coords [[lng, lat], ...]
 * @returns {number[]} [west, south, east, north]
 * @example bounds([[1, 2], [3, 0]]) // [1, 0, 3, 2]
 */
export function bounds(coords) {
  return turfBbox(lineString(coords.length > 1 ? coords : [coords[0], coords[0]]));
}

/**
 * Pure function. The position a given distance along a path.
 * @param {number[][]} coords path, 2 or more positions
 * @param {number} metres distance from the start
 * @returns {number[]} [lng, lat]
 * @example positionAt([[0, 0], [0, 2]], 111195).map(value => Math.round(value * 100) / 100) // [0, 1]
 */
export function positionAt(coords, metres) {
  return along(lineString(coords), Math.max(0, metres) / METRES_PER_KM, {units: "kilometers"}).geometry.coordinates;
}

/**
 * Pure function. Where on a path a position is closest.
 * @param {number[][]} coords path
 * @param {number[]} position [lng, lat]
 * @returns {{distance: number, along: number, position: number[]}} metres from the path, metres along the path, the nearest position
 * @example nearestOnPath([[0, 0], [0, 2]], [0.5, 1]).along > 0 // true
 */
export function nearestOnPath(coords, position) {
  const found = nearestPointOnLine(lineString(coords), point(position), {units: "kilometers"});
  return {distance: found.properties.dist * METRES_PER_KM, along: found.properties.location * METRES_PER_KM, position: found.geometry.coordinates};
}

/**
 * Pure function. Formats a number with fewer decimals as it grows.
 * @param {number} value
 * @returns {string}
 * @example significant(3.14159) // "3.14"
 * @example significant(42.7) // "42.7"
 * @example significant(1234.5) // "1235"
 */
export function significant(value) {
  const digits = Math.abs(value) >= DECIMAL_LIMIT ? 0 : Math.abs(value) >= TWO_DIGIT ? 1 : 2;
  return String(Number(value.toFixed(digits)));
}

/**
 * Pure function. A distance for people, in the chosen unit system.
 * @param {number} metres
 * @param {"metric"|"imperial"} units
 * @returns {string}
 * @example formatDistance(850, "metric") // "850 m"
 * @example formatDistance(12345, "metric") // "12.3 km"
 * @example formatDistance(12345, "imperial") // "7.67 mi"
 * @example formatDistance(80, "imperial") // "262 ft"
 */
export function formatDistance(metres, units = "metric") {
  if (units === "imperial") {
    const miles = metres / METRES_PER_MILE;
    return miles < SHORT_IMPERIAL_MILES ? `${Math.round(metres * FEET_PER_METRE)} ft` : `${significant(miles)} mi`;
  }
  return metres < SHORT_DISTANCE_M ? `${Math.round(metres)} m` : `${significant(metres / METRES_PER_KM)} km`;
}

/**
 * Pure function. How many metres one unit of a long distance is, as formatDistance writes it (the unit its labels use for this span).
 * @param {number} metres the span the labels must cover
 * @param {"metric"|"imperial"} units
 * @returns {number} metres per label unit (1 for metres, 0.3048 for feet, 1000 for km, 1609.344 for miles)
 * @example distanceUnitMetres(5000, "metric") // 1000
 * @example distanceUnitMetres(300, "metric") // 1
 * @example distanceUnitMetres(8000, "imperial") // 1609.344
 */
export function distanceUnitMetres(metres, units = "metric") {
  if (units === "imperial") return metres / METRES_PER_MILE < SHORT_IMPERIAL_MILES ? METRES_PER_FOOT : METRES_PER_MILE;
  return metres < SHORT_DISTANCE_M ? 1 : METRES_PER_KM;
}

/**
 * Pure function. How many metres one unit of an elevation is, as formatElevation writes it.
 * @param {"metric"|"imperial"} units
 * @returns {number}
 * @example elevationUnitMetres("imperial") // 0.3048
 */
export function elevationUnitMetres(units = "metric") {
  return units === "imperial" ? METRES_PER_FOOT : 1;
}

/**
 * Pure function. An elevation or height, in the chosen unit system.
 * @param {number} metres
 * @param {"metric"|"imperial"} units
 * @returns {string}
 * @example formatElevation(1234.4, "metric") // "1234 m"
 * @example formatElevation(1234.4, "imperial") // "4050 ft"
 */
export function formatElevation(metres, units = "metric") {
  return units === "imperial" ? `${Math.round(metres * FEET_PER_METRE)} ft` : `${Math.round(metres)} m`;
}

/**
 * Pure function. An area for people, in the chosen unit system.
 * @param {number} squareMetres
 * @param {"metric"|"imperial"} units
 * @returns {string}
 * @example formatArea(250, "metric") // "250 m²"
 * @example formatArea(54000, "metric") // "5.4 ha"
 * @example formatArea(5.2e6, "metric") // "5.2 km²"
 * @example formatArea(54000, "imperial") // "13.3 ac"
 */
export function formatArea(squareMetres, units = "metric") {
  if (units === "imperial") {
    const acres = squareMetres / SQUARE_METRES_PER_ACRE;
    return acres < SQUARE_METRES_PER_SQUARE_MILE / SQUARE_METRES_PER_ACRE / TWO_DIGIT ? `${significant(acres)} ac` : `${significant(squareMetres / SQUARE_METRES_PER_SQUARE_MILE)} mi²`;
  }
  if (squareMetres < SMALL_AREA_M2 / TWO_DIGIT) return `${Math.round(squareMetres)} m²`;
  if (squareMetres < SQUARE_METRES_PER_SQUARE_KM / TWO_DIGIT) return `${significant(squareMetres / SQUARE_METRES_PER_HECTARE)} ha`;
  return `${significant(squareMetres / SQUARE_METRES_PER_SQUARE_KM)} km²`;
}

/**
 * Pure function. A duration for people.
 * @param {number} seconds
 * @returns {string}
 * @example formatDuration(45) // "1 min"
 * @example formatDuration(1500) // "25 min"
 * @example formatDuration(7260) // "2 h 1 min"
 * @example formatDuration(7200) // "2 h"
 */
export function formatDuration(seconds) {
  const minutes = Math.max(1, Math.round(seconds / SECONDS_PER_MINUTE));
  const hours = Math.floor(minutes / MINUTES_PER_HOUR), rest = minutes % MINUTES_PER_HOUR;
  if (!hours) return `${minutes} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

/**
 * Pure function. A position for people: signed decimal degrees, latitude first (the order people say it).
 * @param {number[]} position [lng, lat]
 * @returns {string}
 * @example formatPosition([13.40495, 52.52001]) // "52.52001, 13.40495"
 */
export function formatPosition([lng, lat]) {
  return `${lat.toFixed(COORDINATE_DECIMALS)}, ${lng.toFixed(COORDINATE_DECIMALS)}`;
}

/**
 * Pure function. The ground size of one screen pixel at a latitude and zoom (MapLibre zoom: 512 px tiles).
 * @param {number} lat degrees
 * @param {number} zoom
 * @returns {number} metres per pixel
 * @example Math.round(metresPerPixel(0, 0)) // 78272
 * @example Math.round(metresPerPixel(60, 10) * 100) / 100 // 38.22
 */
export function metresPerPixel(lat, zoom) {
  const EQUATOR_METRES_PER_TILE_PIXEL_AT_ZOOM_0 = 78271.517;
  return EQUATOR_METRES_PER_TILE_PIXEL_AT_ZOOM_0 * Math.cos(lat * Math.PI / 180) / 2 ** zoom;
}

/**
 * Pure function. The largest round distance (1, 2 or 5 times a power of ten) that fits a pixel budget, for a scale bar.
 * @param {number} metresPerPx
 * @param {number} maxPixels the widest the bar may be
 * @param {"metric"|"imperial"} units
 * @returns {{metres: number, pixels: number, label: string}}
 * @example niceScale(10, 100, "metric") // {metres: 1000, pixels: 100, label: "1 km"}
 * @example niceScale(10, 100, "imperial").label // "0.5 mi"
 */
export function niceScale(metresPerPx, maxPixels, units = "metric") {
  const unit = units === "imperial" ? METRES_PER_MILE : 1;
  const maxUnits = metresPerPx * maxPixels / unit;
  const exponent = Math.floor(Math.log10(maxUnits));
  const base = 10 ** exponent;
  const mantissa = [5, 2, 1].find(step => step * base <= maxUnits);
  const nice = mantissa * base * unit;
  const label = units === "imperial" ? `${significant(mantissa * base)} mi` : formatDistance(nice, "metric");
  return {metres: nice, pixels: Math.round(nice / metresPerPx), label};
}

/**
 * Pure function. A hex colour as [r, g, b].
 * @param {string} hex "#rrggbb" or "#rgb"
 * @returns {number[]}
 * @example hexToRgb("#ff8000") // [255, 128, 0]
 * @example hexToRgb("#fff") // [255, 255, 255]
 */
export function hexToRgb(hex) {
  const clean = hex.trim().replace("#", "");
  const full = clean.length === 3 ? [...clean].map(char => char + char).join("") : clean.slice(0, 6);
  if (!/^[0-9a-f]{6}$/i.test(full)) throw new Error(`Not a hex colour: ${hex}`);
  return [0, 2, 4].map(start => parseInt(full.slice(start, start + 2), 16));
}

/**
 * Pure function. Mixes two hex colours.
 * @param {string} a hex
 * @param {string} b hex
 * @param {number} amount 0 gives a, 1 gives b
 * @returns {string} "#rrggbb"
 * @example mix("#000000", "#ffffff", 0.5) // "#808080"
 */
export function mix(a, b, amount) {
  const [from, to] = [hexToRgb(a), hexToRgb(b)];
  return "#" + from.map((value, index) => Math.round(value + (to[index] - value) * amount).toString(16).padStart(2, "0")).join("");
}

/**
 * Pure function. A new id that is not in a list.
 * @param {string} prefix
 * @param {{id: string}[]} existing
 * @returns {string}
 * @example newId("f", [{id: "f1"}, {id: "f3"}]) // "f4"
 */
export function newId(prefix, existing) {
  const numbers = existing.map(({id}) => Number(id.slice(prefix.length))).filter(Number.isFinite);
  return `${prefix}${Math.max(0, ...numbers) + 1}`;
}
