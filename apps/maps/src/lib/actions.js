/*
  What the user can do to the project, as named commands. The UI, the keyboard and the map tools all call these, so there is one way to do each thing.
*/
import {app, commit, patch} from "./state.svelte.js";
import {newId, roundPosition} from "./geo.js";
import {newFeature} from "./project.js";

export const DEFAULT_COLORS = {point: "red", label: "blue", line: "blue", polygon: "teal"};
const KIND_NAMES = {point: "Place", label: "Label", line: "Line", polygon: "Area"};
const ROUTE_COLORS = ["blue", "purple", "orange", "green", "pink", "teal"];

/**
 * Pure function. A name for a new item that is not taken.
 * @param {string} kind point, label, line or polygon
 * @param {object[]} features existing features
 * @returns {string}
 * @example defaultName("point", [{kind: "point"}]) // "Place 2"
 * @example defaultName("label", []) // "Label"
 */
export function defaultName(kind, features) {
  const count = features.filter(feature => feature.kind === kind).length;
  return kind === "label" && !count ? "Label" : `${KIND_NAMES[kind]} ${count + 1}`;
}

/**
 * Command. Adds a drawing to the project, selects it and opens its details.
 * @param {"point"|"label"|"line"|"polygon"} kind
 * @param {number[][]} coords [[lng, lat], ...]
 * @param {object} [extra] more fields (name, note, color, ele, times, track)
 * @returns {string} the new feature's id
 */
export function addFeature(kind, coords, extra = {}) {
  const id = newId("f", app.project.features);
  commit(draft => {
    draft.features.push(newFeature({id, kind, coords: coords.map(roundPosition), color: DEFAULT_COLORS[kind], name: defaultName(kind, draft.features), ...extra}));
  });
  select("feature", id);
  app.tab = "items";
  app.focusName++;
  return id;
}

/** Command. Selects an item (or nothing, with null kind). @param {string|null} kind feature, route or bookmark */
export function select(kind, id) {
  app.selection = kind ? {kind, id} : null;
}

/**
 * Command. Changes fields of one feature. Typing into the same field keeps one undo step (coalesced by feature and field).
 * @param {string} id
 * @param {object} fields
 * @param {string|null} [coalesceKey]
 */
export function updateFeature(id, fields, coalesceKey = null) {
  commit(draft => Object.assign(draft.features.find(feature => feature.id === id), fields), coalesceKey);
}

/** Command. Changes fields of one route; a change to waypoints or profile drops the computed result so the route is fetched again. */
export function updateRoute(id, fields, coalesceKey = null) {
  const recompute = "waypoints" in fields || "profile" in fields;
  commit(draft => Object.assign(draft.routes.find(route => route.id === id), fields, recompute ? {result: null} : {}), coalesceKey);
}

/** Command. Changes fields of one bookmark. */
export function updateBookmark(id, fields, coalesceKey = null) {
  commit(draft => Object.assign(draft.bookmarks.find(bookmark => bookmark.id === id), fields), coalesceKey);
}

/** Command. Deletes whatever is selected. @returns {boolean} whether something was deleted */
export function deleteSelection() {
  const {selection} = app;
  if (!selection) return false;
  const key = {feature: "features", route: "routes", bookmark: "bookmarks"}[selection.kind];
  commit(draft => { draft[key] = draft[key].filter(item => item.id !== selection.id); });
  app.selection = null;
  return true;
}

/** Command. Duplicates the selected feature, a little to the side. */
export function duplicateSelection() {
  const {selection} = app;
  if (selection?.kind !== "feature") return;
  const source = app.project.features.find(feature => feature.id === selection.id);
  const OFFSET_DEGREES = 0.0004;  // about 40 m: enough to see the copy next to the original
  addFeature(source.kind, source.coords.map(([lng, lat]) => [lng + OFFSET_DEGREES, lat - OFFSET_DEGREES]), {name: `${source.name} copy`, note: source.note, color: source.color, mark: source.mark, photo: source.photo});
}

/**
 * Command. Starts a route (not yet computed) and selects it.
 * @param {"foot"|"bike"|"car"} profile
 * @param {object[]} [waypoints] {lng, lat, name}
 * @returns {string} route id
 */
export function addRoute(profile = "foot", waypoints = []) {
  const id = newId("r", app.project.routes);
  commit(draft => {
    draft.routes.push({id, name: `Route ${draft.routes.length + 1}`, profile, color: ROUTE_COLORS[draft.routes.length % ROUTE_COLORS.length], waypoints, result: null});
  });
  select("route", id);
  return id;
}

/** Command. Adds a waypoint to the end of a route (or at an index). */
export function addWaypoint(routeId, waypoint, index = null) {
  const route = app.project.routes.find(({id}) => id === routeId);
  const waypoints = [...route.waypoints];
  waypoints.splice(index ?? waypoints.length, 0, waypoint);
  updateRoute(routeId, {waypoints});
}

/** Command. Stores a fetched route result without an undo step; ignores a result for a route or waypoints that changed meanwhile. */
export function storeRouteResult(routeId, waypointsAtRequest, result) {
  const route = app.project.routes.find(({id}) => id === routeId);
  if (!route || route.waypoints.length !== waypointsAtRequest.length || route.waypoints.some((waypoint, index) => waypoint.lng !== waypointsAtRequest[index].lng || waypoint.lat !== waypointsAtRequest[index].lat)) return;
  patch(draft => { draft.routes.find(({id}) => id === routeId).result = result; });
}

/** Command. Saves the current map view as a bookmark and selects it. @param {object} view {center, zoom, bearing, pitch} @param {string} [name] @returns {string} id */
export function addBookmark(view, name = "") {
  const id = newId("b", app.project.bookmarks);
  commit(draft => { draft.bookmarks.push({id, name: name || `View ${draft.bookmarks.length + 1}`, note: "", view}); });
  select("bookmark", id);
  app.tab = "places";
  app.focusName++;
  return id;
}

/** Command. Adds a picture to the project's library. @param {string} dataUrl @returns {string} photo id */
export function addPhotoToLibrary(dataUrl) {
  const id = newId("p", Object.keys(app.project.photos).map(key => ({id: key})));
  app.project.photos[id] = dataUrl;  // pictures only ever grow; undo steps share this object on purpose
  return id;
}

/** Command. Shows a message in the status bar. */
export function say(message) {
  app.message = message;
}

/**
 * Pure function. A route's waypoints with a new start or end.
 * @param {object[]} waypoints current waypoints
 * @param {"from"|"to"} end which end to set
 * @param {object} waypoint {lng, lat, name}
 * @returns {object[]}
 * @example endWaypoints([], "from", {lng: 1}).length // 1
 * @example endWaypoints([{lng: 1}, {lng: 2}, {lng: 3}], "to", {lng: 9}).map(w => w.lng) // [1, 2, 9]
 * @example endWaypoints([{lng: 1}], "to", {lng: 9}).map(w => w.lng) // [1, 9]
 */
export function endWaypoints(waypoints, end, waypoint) {
  if (end === "from") return waypoints.length ? [waypoint, ...waypoints.slice(1)] : [waypoint];
  return waypoints.length <= 1 ? [...waypoints, waypoint] : [...waypoints.slice(0, -1), waypoint];
}

/** Command. Sets the start or end of the selected route (a new route if none is selected) and opens the Route tab. */
export function setRouteEnd(end, waypoint) {
  const selected = app.selection?.kind === "route" ? app.project.routes.find(({id}) => id === app.selection.id) : null;
  if (selected) updateRoute(selected.id, {waypoints: endWaypoints(selected.waypoints, end, waypoint)});
  else addRoute("foot", endWaypoints([], end, waypoint));
  app.tab = "route";
}
