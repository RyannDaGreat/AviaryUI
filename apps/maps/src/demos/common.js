/**
 * Shared pieces of the demo projects: the default layer set and small builders for the project shape documented in
 * the Penguin Maps file format (features, routes, bookmarks, photos).
 */

export const DEFAULT_LAYERS = {base: "streets", hillshade: false, terrain: false, buildings: false, transit: false, trails: false, globe: false};

/**
 * Pure function. A map view.
 *
 * @example makeView(-9.136, 38.7105, 15.2) // {center: [-9.136, 38.7105], zoom: 15.2, bearing: 0, pitch: 0}
 */
export const makeView = (lng, lat, zoom, bearing = 0, pitch = 0) => ({center: [lng, lat], zoom, bearing, pitch});

/**
 * Pure function. Builds a complete project from the parts a demo supplies; everything else gets its default.
 *
 * @param {object} parts name, view, and optionally layers (merged over the defaults), units, features, routes, bookmarks, photos
 * @returns {object} the project
 *
 * @example makeProject({name: "A", view: makeView(0, 0, 2)}).features // []
 * @example makeProject({name: "A", view: makeView(0, 0, 2), layers: {globe: true}}).layers.globe // true
 */
export function makeProject({name, view, layers = {}, units = "metric", features = [], routes = [], bookmarks = [], photos = {}}) {
  return {app: "penguin-maps", version: 1, name, view, layers: {...DEFAULT_LAYERS, ...layers}, units, features, routes, bookmarks, photos};
}

/**
 * Pure function. A point feature. `lngLat` is [lng, lat]; `id` is the feature id.
 *
 * @example pointFeature("f1", {name: "A", note: "n", color: "red", mark: "1", lngLat: [1, 2]}).coords // [[1, 2]]
 */
export const pointFeature = (id, {name, note = "", color, mark = "", photo = null, lngLat}) =>
  ({id, kind: "point", name, note, color, mark, photo, coords: [lngLat], track: false});

/**
 * Pure function. A text label feature.
 *
 * @example labelFeature("f9", {name: "Baixa", color: "gray", lngLat: [1, 2]}).kind // "label"
 */
export const labelFeature = (id, {name, note = "", color, lngLat}) =>
  ({id, kind: "label", name, note, color, mark: "", photo: null, coords: [lngLat], track: false});

/**
 * Pure function. A polygon feature; `ring` is a list of [lng, lat] WITHOUT the first position repeated at the end.
 *
 * @example polygonFeature("f2", {name: "Park", color: "green", ring: [[0, 0], [1, 0], [1, 1]]}).coords.length // 3
 */
export const polygonFeature = (id, {name, note = "", color, ring}) =>
  ({id, kind: "polygon", name, note, color, mark: "", photo: null, coords: ring, track: false});

/**
 * Pure function. Waypoints for a route: {lng, lat, name} for each stop {name, lngLat}.
 *
 * @example stopWaypoints([{name: "A", lngLat: [1, 2]}]) // [{lng: 1, lat: 2, name: "A"}]
 */
export const stopWaypoints = (stops) => stops.map(({name, lngLat: [lng, lat]}) => ({lng, lat, name}));

/**
 * Pure function. A view that fits two [lng, lat] corners (Web Mercator, 512 px tiles) into a viewport with some padding.
 * Returns the centre and a zoom rounded to 0.1.
 *
 * @param {number[]} a one corner [lng, lat]
 * @param {number[]} b the other corner
 * @param {{width?: number, height?: number, fill?: number}} [size] viewport in pixels; `fill` is the share of it the box may use
 * @returns {object} a view with bearing 0 and pitch 0
 *
 * @example fitView([-122.4, 37.8], [-118.5, 34.0]).zoom // 6.2
 */
export function fitView(a, b, {width = 900, height = 600, fill = 0.8} = {}) {
  const TILE_SIZE = 512;
  const mercatorY = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI);
  const worldFractionX = Math.abs(a[0] - b[0]) / 360;
  const worldFractionY = Math.abs(mercatorY(a[1]) - mercatorY(b[1]));
  const zoom = Math.log2(Math.min((width * fill) / (TILE_SIZE * worldFractionX), (height * fill) / (TILE_SIZE * worldFractionY)));
  return makeView((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.round(zoom * 10) / 10);
}

/**
 * Pure function. A bookmark.
 *
 * @example makeBookmark("b1", "Old town", makeView(0, 0, 15)).name // "Old town"
 */
export const makeBookmark = (id, name, view, note = "") => ({id, name, note, view});
