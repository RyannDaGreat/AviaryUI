/*
  The map tools: select, draw (place, label, line, area), measure, and route points. One object listens to the map's pointer events and
  turns them into project changes (actions.js) or into the drawing in progress (app.draft) and the drag in progress (app.preview).
*/
import {app, commit} from "./state.svelte.js";
import {addFeature, addRoute, addWaypoint, select, updateRoute, say} from "./actions.js";
import {nearestOnPath, roundPosition} from "./geo.js";
import {legAt} from "./routing.js";

const HANDLE_LAYERS = ["handles-waypoint", "handles-vertex", "handles-mid"];
const FEATURE_LAYERS = ["items-points", "items-labels", "items-line", "items-fill", "items-outline"];
const ROUTE_LAYERS = ["routes-line"];
const HIT_RADIUS_PX = 6;  // how far from a line a click still counts as on it: a finger-friendly mouse target
const DRAG_THRESHOLD_PX = 3;  // a press that moves less than this is a click
const DUPLICATE_CLICK_PX = 4;  // the second click of a double-click lands within this of the first
const MIN_VERTICES = {line: 2, polygon: 3};  // GeoJSON (RFC 7946): a LineString needs 2 positions, a Polygon ring 3 distinct corners
const DRAW_MODES = {point: "point", label: "label", line: "line", polygon: "polygon"};
const MEASURE_MODES = {measure: "line", area: "polygon"};

/**
 * Pure function. Moves every position by the same amount.
 * @param {number[][]} coords
 * @param {number} dLng degrees
 * @param {number} dLat degrees
 * @returns {number[][]}
 * @example translate([[1, 1], [2, 2]], 1, -1) // [[2, 0], [3, 1]]
 */
export function translate(coords, dLng, dLat) {
  return coords.map(([lng, lat]) => [lng + dLng, lat + dLat]);
}

/**
 * Pure function. Whether two screen points are within a few pixels of each other.
 * @param {{x: number, y: number}} a
 * @param {{x: number, y: number}} b
 * @param {number} pixels
 * @returns {boolean}
 * @example near({x: 0, y: 0}, {x: 3, y: 0}, 4) // true
 */
export const near = (a, b, pixels) => Math.hypot(a.x - b.x, a.y - b.y) <= pixels;

/**
 * Pure function. A route waypoint at a position, rounded to the project's precision.
 * @param {string} name
 * @param {number[]} position [lng, lat]
 * @returns {{lng: number, lat: number, name: string}}
 * @example waypointAt("Start", [1.123456789, 2]) // {lng: 1.12346, lat: 2, name: "Start"}
 */
export function waypointAt(name, position) {
  const [lng, lat] = roundPosition(position);
  return {lng, lat, name};
}

/**
 * Query. Whether the selected item is a route that has fewer than two points (one that is still being started).
 * @returns {boolean}
 */
function isBuildingRoute() {
  const {selection, project} = app;
  return selection?.kind === "route" && project.routes.find(({id}) => id === selection.id)?.waypoints.length < 2;
}

export class MapTools {
  /** Command. Starts listening to a MapLibre map. @param {object} map */
  constructor(map) {
    this.map = map;
    this.drag = null;
    this.suppressClick = false;
    this.listeners = [
      ["mousedown", event => this.down(event)], ["touchstart", event => event.originalEvent.touches.length === 1 && this.down(event)],
      ["mousemove", event => this.move(event)], ["touchmove", event => this.drag && this.move(event)],
      ["mouseup", event => this.up(event)], ["touchend", event => this.up(event)],
      ["click", event => this.click(event)], ["dblclick", event => this.doubleClick(event)], ["contextmenu", event => this.contextMenu(event)],
    ];
    for (const [name, handler] of this.listeners) map.on(name, handler);
  }

  /** Command. Stops listening. */
  destroy() {
    for (const [name, handler] of this.listeners) this.map.off(name, handler);
  }

  /** Query. The map features at a screen point, among some layers, topmost first. */
  hits(point, layers) {
    const box = [[point.x - HIT_RADIUS_PX, point.y - HIT_RADIUS_PX], [point.x + HIT_RADIUS_PX, point.y + HIT_RADIUS_PX]];
    return this.map.queryRenderedFeatures(box, {layers: layers.filter(id => this.map.getLayer(id))});
  }

  /** Query. What is under a screen point: a handle, a drawing, a route. */
  pick(point) {
    return {handle: this.hits(point, HANDLE_LAYERS)[0], feature: this.hits(point, FEATURE_LAYERS)[0], route: this.hits(point, ROUTE_LAYERS)[0]};
  }

  /** Command. Applies the active tool: cursor, double-click zoom, and drops an unfinished drawing from another tool. */
  setMode(mode) {
    const drawing = mode in DRAW_MODES || mode in MEASURE_MODES || mode === "route";
    this.map.getCanvas().style.cursor = drawing ? "crosshair" : "";
    this.map.doubleClickZoom[drawing ? "disable" : "enable"]();
    const keep = app.draft?.purpose === "measure" && MEASURE_MODES[mode] === app.draft.kind;  // switching away drops an unfinished drawing and a finished measurement
    if (!keep) app.draft = null;
  }

  // ---- Pointer events ---------------------------------------------------------------------------------------------

  /** Command. Pointer pressed: may start a drag of a handle, a point, or a route line. */
  down(event) {
    if (event.originalEvent.button) return;
    if (app.mode !== "select" && app.mode !== "route") return;
    const {handle, feature, route} = this.pick(event.point);
    const start = {point: event.point, lngLat: event.lngLat, moved: false};
    if (handle) this.drag = {...start, kind: "handle", role: handle.properties.role, index: handle.properties.index, owner: app.selection};
    else if (app.mode === "select" && feature) {
      const item = app.project.features.find(({id}) => id === feature.properties.id);
      const isPoint = item.kind === "point" || item.kind === "label";
      const selected = app.selection?.kind === "feature" && app.selection.id === item.id;
      if (isPoint || selected) this.drag = {...start, kind: "body", id: item.id, coords: item.coords};
    } else if (app.mode === "select" && route && app.selection?.kind === "route" && app.selection.id === route.properties.id) {
      this.drag = {...start, kind: "via", id: route.properties.id};
    }
    if (this.drag) this.map.dragPan.disable();
  }

  /** Command. Pointer moved: updates a drag, the drawing's rubber band and the cursor shape. */
  move(event) {
    app.cursor = event.lngLat.toArray();
    if (this.drag) return this.dragTo(event);
    if (app.draft && !app.draft.done) app.draft = {...app.draft, cursor: event.lngLat.toArray()};
    if (app.mode === "select") {
      const {handle, feature, route} = this.pick(event.point);
      this.map.getCanvas().style.cursor = handle || feature || route ? "pointer" : "";
    }
  }

  /** Command. A drag moved: previews the new shape. */
  dragTo(event) {
    const drag = this.drag;
    if (!drag.moved && near(drag.point, event.point, DRAG_THRESHOLD_PX)) return;
    drag.moved = true;
    const here = event.lngLat.toArray();
    const features = app.project.features;
    if (drag.kind === "body") {
      const [dLng, dLat] = [event.lngLat.lng - drag.lngLat.lng, event.lngLat.lat - drag.lngLat.lat];
      app.preview = {kind: "feature", id: drag.id, coords: translate(drag.coords, dLng, dLat)};
    } else if (drag.kind === "handle" && drag.owner?.kind === "feature") {
      const feature = features.find(({id}) => id === drag.owner.id);
      if (drag.role === "mid" && !drag.inserted) {
        drag.inserted = true;
        drag.base = [...feature.coords.slice(0, drag.index + 1), here, ...feature.coords.slice(drag.index + 1)];
        drag.index += 1;
      }
      const base = drag.base ?? feature.coords;
      app.preview = {kind: "feature", id: feature.id, coords: base.map((position, index) => (index === drag.index ? here : position))};
    } else if (drag.kind === "handle" && drag.owner?.kind === "route") {
      const route = app.project.routes.find(({id}) => id === drag.owner.id);
      app.preview = {kind: "route", id: route.id, waypoints: route.waypoints.map((waypoint, index) => (index === drag.index ? {lng: here[0], lat: here[1], name: ""} : waypoint))};
    } else if (drag.kind === "via") {
      const route = app.project.routes.find(({id}) => id === drag.id);
      if (!drag.inserted) {
        drag.inserted = true;
        drag.index = legAt(route.result.legs, nearestOnPath(route.result.geometry, drag.lngLat.toArray()).along) + 1;
        drag.base = [...route.waypoints.slice(0, drag.index), null, ...route.waypoints.slice(drag.index)];
      }
      app.preview = {kind: "route", id: route.id, waypoints: drag.base.map((waypoint, index) => (index === drag.index ? {lng: here[0], lat: here[1], name: ""} : waypoint))};
    }
  }

  /** Command. Pointer released: commits a drag, or treats a press without movement as a click. */
  up() {
    const drag = this.drag;
    if (!drag) return;
    this.drag = null;
    this.map.dragPan.enable();
    this.suppressClick = true;
    setTimeout(() => { this.suppressClick = false; }, 0);
    const preview = app.preview;
    app.preview = null;
    if (!drag.moved || !preview) {
      if (drag.kind === "body") this.selectFeature(drag.id);
      return;
    }
    if (preview.kind === "feature") commit(draft => { draft.features.find(({id}) => id === preview.id).coords = preview.coords.map(roundPosition); });
    else updateRoute(preview.id, {waypoints: preview.waypoints.map(waypoint => waypointAt(waypoint.name, [waypoint.lng, waypoint.lat]))});
  }

  /** Command. A click: places things with a drawing tool, or selects. */
  click(event) {
    if (this.suppressClick) return;
    const at = event.lngLat.toArray();
    const {mode} = app;
    if (mode === "point" || mode === "label") { addFeature(mode, [at]); return; }
    if (mode in DRAW_MODES || mode in MEASURE_MODES) return this.addVertex(event);
    if (mode === "route") return this.addRoutePoint(at);
    const {handle, feature, route} = this.pick(event.point);
    if (handle) return;
    if (feature) return this.selectFeature(feature.properties.id);
    if (route) { select("route", route.properties.id); app.tab = "route"; return; }
    if (!isBuildingRoute()) select(null);  // a route with one point is being built: keep it selected, so From here / To here on the next pin finish the same route
    app.pin = {position: at};
    if (app.tab !== "route" && app.tab !== "measure") app.tab = "search";
  }

  /** Command. Selects a drawing and opens its details. */
  selectFeature(id) {
    select("feature", id);
    app.tab = "items";
  }

  /** Command. Adds a corner to the drawing or measurement in progress (starts one if none). */
  addVertex(event) {
    const kind = DRAW_MODES[app.mode] ?? MEASURE_MODES[app.mode];
    const purpose = app.mode in MEASURE_MODES ? "measure" : "draw";
    const at = event.lngLat.toArray();
    const draft = app.draft && !app.draft.done ? app.draft : {purpose, kind, coords: [], cursor: null, done: false};
    app.draft = {...draft, coords: [...draft.coords, at], cursor: at};
  }

  /** Command. A click while the route tool is on: adds a waypoint to the selected route, or starts a route. */
  addRoutePoint(at) {
    const waypoint = waypointAt("", at);
    const selected = app.selection?.kind === "route" ? app.selection.id : null;
    if (selected) addWaypoint(selected, waypoint);
    else addRoute("foot", [waypoint]);
    app.tab = "route";
  }

  /** Command. Double-click finishes the drawing (the second click of the pair added a duplicate corner, which goes). */
  doubleClick(event) {
    const draft = app.draft;
    if (!draft || draft.done) return;
    event.preventDefault();
    const [last, before] = [draft.coords.at(-1), draft.coords.at(-2)];
    const same = before && near(this.map.project(last), this.map.project(before), DUPLICATE_CLICK_PX);
    if (same) app.draft = {...draft, coords: draft.coords.slice(0, -1)};
    this.finish();
  }

  /** Command. Right-click on a vertex or waypoint removes it. */
  contextMenu(event) {
    const {handle} = this.pick(event.point);
    if (!handle || handle.properties.role === "mid") return;
    event.preventDefault();
    const {selection} = app;
    const {index} = handle.properties;
    if (selection.kind === "route") {
      const route = app.project.routes.find(({id}) => id === selection.id);
      updateRoute(route.id, {waypoints: route.waypoints.filter((_, at) => at !== index)});
    } else {
      const feature = app.project.features.find(({id}) => id === selection.id);
      if (feature.coords.length <= MIN_VERTICES[feature.kind]) { say(`A ${feature.kind === "line" ? "line needs at least two points" : "area needs at least three corners"}. Delete the item instead.`); return; }
      commit(draft => { draft.features.find(({id}) => id === feature.id).coords = feature.coords.filter((_, at) => at !== index); });
    }
  }

  // ---- Drawing in progress ----------------------------------------------------------------------------------------

  /** Command. Finishes the drawing or measurement; says why when it has too few corners. @returns {boolean} whether it finished */
  finish() {
    const draft = app.draft;
    if (!draft || draft.done) return false;
    if (draft.coords.length < MIN_VERTICES[draft.kind]) {
      say(draft.kind === "line" ? "A line needs at least two points." : "An area needs at least three corners.");
      return false;
    }
    if (draft.purpose === "measure") {
      app.draft = {...draft, cursor: null, done: true};
      return true;
    }
    app.draft = null;
    addFeature(draft.kind, draft.coords);
    app.mode = "select";
    return true;
  }

  /** Command. Drops the drawing or measurement in progress. @returns {boolean} whether there was one */
  cancel() {
    if (!app.draft) return false;
    app.draft = null;
    return true;
  }

  /** Command. Removes the last corner of the drawing in progress. */
  removeLastVertex() {
    const draft = app.draft;
    if (!draft || draft.done) return;
    const coords = draft.coords.slice(0, -1);
    app.draft = coords.length ? {...draft, coords} : null;
  }
}
