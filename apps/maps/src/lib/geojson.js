/*
  Builds the GeoJSON the map layers draw (see style.js for the layers): the user's items, routes, drag handles, the drawing in progress
  and pins. All pure functions of the project and the transient state.
*/
import {cumulative, formatArea, formatDistance, ringArea} from "./geo.js";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Pure function. A GeoJSON FeatureCollection. @example collection([]).type // "FeatureCollection" */
export const collection = features => ({type: "FeatureCollection", features});

/** Pure function. A GeoJSON Point feature. @example pointFeature([1, 2], {a: 1}).geometry.coordinates // [1, 2] */
export const pointFeature = (position, properties = {}) => ({type: "Feature", properties, geometry: {type: "Point", coordinates: position}});

/** Pure function. A GeoJSON LineString feature. @example lineFeature([[0, 0], [1, 1]]).geometry.type // "LineString" */
export const lineFeature = (coords, properties = {}) => ({type: "Feature", properties, geometry: {type: "LineString", coordinates: coords}});

/** Pure function. A GeoJSON Polygon feature from an unclosed ring. @example polygonFeature([[0, 0], [1, 0], [1, 1]]).geometry.coordinates[0].length // 4 */
export const polygonFeature = (ring, properties = {}) => ({type: "Feature", properties, geometry: {type: "Polygon", coordinates: [[...ring, ring[0]]]}});

/**
 * Pure function. The project's features with a preview (a drag in progress) applied.
 * @param {object[]} features project features
 * @param {{kind: string, id: string, coords?: number[][]}|null} preview
 * @returns {object[]}
 * @example applyFeaturePreview([{id: "f1", coords: [[0, 0]]}], {kind: "feature", id: "f1", coords: [[5, 5]]})[0].coords // [[5, 5]]
 */
export function applyFeaturePreview(features, preview) {
  return preview?.kind === "feature" ? features.map(feature => (feature.id === preview.id ? {...feature, coords: preview.coords} : feature)) : features;
}

/**
 * Pure function. The route's waypoints with a preview applied.
 * @param {object[]} routes
 * @param {{kind: string, id: string, waypoints?: object[]}|null} preview
 * @returns {object[]}
 */
export function applyRoutePreview(routes, preview) {
  return preview?.kind === "route" ? routes.map(route => (route.id === preview.id ? {...route, waypoints: preview.waypoints} : route)) : routes;
}

/**
 * Pure function. The drawings as GeoJSON for the "items" source.
 * @param {object[]} features project features (preview already applied)
 * @param {{kind: string, id: string}|null} selection
 * @returns {object}
 * @example itemsCollection([{id: "f1", kind: "point", name: "A", mark: "1", color: "red", coords: [[1, 2]]}], null).features[0].properties.mark // "1"
 */
export function itemsCollection(features, selection) {
  return collection(features.map(feature => {
    const properties = {id: feature.id, kind: feature.kind, color: feature.color, name: feature.name, mark: feature.mark, track: feature.track ? 1 : 0, selected: selection?.kind === "feature" && selection.id === feature.id ? 1 : 0};
    if (feature.kind === "point" || feature.kind === "label") return pointFeature(feature.coords[0], properties);
    return feature.kind === "line" ? lineFeature(feature.coords, properties) : polygonFeature(feature.coords, properties);
  }));
}

/**
 * Pure function. The routes as GeoJSON for the "routes" source. A route being fetched again shows its previous line, dashed.
 * @param {object[]} routes project routes
 * @param {{kind: string, id: string}|null} selection
 * @param {Object<string, {status: string, geometry?: number[][]}>} routeState
 * @returns {object}
 */
export function routesCollection(routes, selection, routeState) {
  return collection(routes.flatMap(route => {
    const loading = routeState[route.id];
    const geometry = route.result?.geometry ?? loading?.geometry;
    if (!geometry || geometry.length < 2) return [];
    return [lineFeature(geometry, {id: route.id, color: route.color, selected: selection?.kind === "route" && selection.id === route.id ? 1 : 0, pending: route.result ? 0 : 1})];
  }));
}

/**
 * Pure function. The drag handles of the selected route or drawing, as GeoJSON for the "handles" source.
 * Route: one lettered handle per waypoint. Line or polygon (not a recorded track): a handle on every vertex and a small one on the middle of every side (drag it to add a vertex).
 * @param {object[]} features project features (preview applied)
 * @param {object[]} routes project routes (preview applied)
 * @param {{kind: string, id: string}|null} selection
 * @returns {object}
 * @example handlesCollection([{id: "f1", kind: "line", coords: [[0, 0], [2, 0]]}], [], {kind: "feature", id: "f1"}).features.length // 3
 */
export function handlesCollection(features, routes, selection) {
  if (selection?.kind === "route") {
    const route = routes.find(({id}) => id === selection.id);
    return collection((route?.waypoints ?? []).map((waypoint, index) => pointFeature([waypoint.lng, waypoint.lat], {role: "waypoint", index, letter: LETTERS[index % LETTERS.length]})));
  }
  const feature = selection?.kind === "feature" && features.find(({id}) => id === selection.id);
  if (!feature || feature.kind === "point" || feature.kind === "label" || feature.track) return collection([]);  // a recorded track is data, not a drawing: no handles on its hundreds of points
  const ring = feature.kind === "polygon";
  const vertices = feature.coords.map((position, index) => pointFeature(position, {role: "vertex", index}));
  const sides = feature.coords.flatMap((position, index) => {
    const next = feature.coords[index + 1] ?? (ring ? feature.coords[0] : null);
    return next ? [pointFeature([(position[0] + next[0]) / 2, (position[1] + next[1]) / 2], {role: "mid", index})] : [];
  });
  return collection([...sides, ...vertices]);
}

/**
 * Pure function. The drawing or measurement in progress, as GeoJSON for the "draft" source: its line or ring, a dashed band to the pointer,
 * a dot on each vertex, and (when measuring) distance labels.
 * @param {{purpose: string, kind: string, coords: number[][], cursor: number[]|null, done: boolean}|null} draft
 * @param {"metric"|"imperial"} units
 * @returns {object}
 * @example draftCollection({purpose: "draw", kind: "line", coords: [[0, 0], [0, 1]], cursor: null, done: false}, "metric").features.length // 3
 */
export function draftCollection(draft, units) {
  if (!draft || !draft.coords.length) return collection([]);
  const {coords, cursor, kind, purpose, done} = draft;
  const live = !done && cursor ? [...coords, cursor] : coords;
  const measuring = purpose === "measure";
  const features = [];
  if (kind === "polygon" && live.length >= 3) features.push(polygonFeature(live, {rubber: 0}));
  else if (live.length >= 2) features.push(lineFeature(live, {rubber: 0}));
  if (!done && cursor && coords.length) features.push(lineFeature([coords.at(-1), cursor], {rubber: 1}));
  const distances = cumulative(live);
  coords.forEach((position, index) => features.push(pointFeature(position, measuring && index && kind === "line" ? {label: formatDistance(distances[index], units)} : {})));
  if (measuring && !done && cursor && kind === "line" && coords.length) features.push(pointFeature(cursor, {label: formatDistance(distances.at(-1), units)}));
  if (measuring && kind === "polygon" && live.length >= 3) features.push(pointFeature(live[0], {label: formatArea(ringArea(live), units)}));
  return collection(features);
}

/**
 * Pure function. The pins source: the dropped pin or chosen search result, and the marker that follows the elevation chart's pointer.
 * @param {{position: number[], name?: string}|null} pin
 * @param {{distances: number[], positions: number[][]}|null} profile
 * @param {number|null} hoverDistance metres along the profile
 * @returns {object}
 */
export function pinsCollection(pin, profile, hoverDistance) {
  const features = [];
  if (pin) features.push(pointFeature(pin.position, {role: "pin", ...(pin.name ? {name: pin.name} : {})}));
  if (profile && hoverDistance !== null) features.push(pointFeature(positionOnProfile(profile, hoverDistance), {role: "hover"}));
  return collection(features);
}

/**
 * Pure function. The position a distance along a profile (interpolated between its samples).
 * @param {{distances: number[], positions: number[][]}} profile
 * @param {number} metres
 * @returns {number[]} [lng, lat]
 * @example positionOnProfile({distances: [0, 10], positions: [[0, 0], [10, 0]]}, 5) // [5, 0]
 */
export function positionOnProfile({distances, positions}, metres) {
  const last = distances.length - 1;
  if (metres <= 0) return positions[0];
  if (metres >= distances[last]) return positions[last];
  let low = 0, high = last;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (distances[middle] <= metres) low = middle; else high = middle;
  }
  const span = distances[high] - distances[low] || 1;
  const t = (metres - distances[low]) / span;
  return positions[low].map((value, axis) => value + (positions[high][axis] - value) * t);
}

