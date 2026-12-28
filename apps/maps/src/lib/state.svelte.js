/*
  The live app state (Svelte runes) and its undo history.
  `app.project` is the document. It is never changed in place: `commit(mutate)` hands `mutate` a copy in which every feature, route
  and bookmark object is new (their coordinate lists and route results are shared with the old version, so replace those, never edit them),
  and the old version becomes an undo step. Undo steps therefore cost almost nothing, even for a route of 20 000 points.
  Everything else in `app` (the tool, the open tab, the selection, loading flags) is not part of the document and is not undone.
*/
import {emptyProject, normalizeProject, pruneUnusedPhotos} from "./project.js";

const PREFERENCE_KEY = "penguin-maps-preferences";
export const FAMILIES = ["tide", "nocturne", "whiteboard", "graphite", "sandstone", "loam"];
export const MODES = ["light", "dark"];
export const TABS = ["search", "route", "items", "measure", "layers", "places"];

/**
 * Query. Saved preferences (colour family and mode), or an empty object when none were saved. Reports blocked or damaged storage in the console.
 * @returns {{family?: string, theme?: string}}
 */
function loadPreferences() {
  try {
    return JSON.parse(localStorage.getItem(PREFERENCE_KEY) ?? "{}");
  } catch (error) {
    console.warn("Preferences could not be read (storage blocked or damaged):", error);
    return {};
  }
}

const params = new URLSearchParams(location.search);
const saved = loadPreferences();

class AppState {
  project = $state.raw(emptyProject());  // the document (immutable; see commit)
  family = $state(FAMILIES.includes(params.get("family")) ? params.get("family") : FAMILIES.includes(saved.family) ? saved.family : FAMILIES[0]);
  theme = $state(MODES.includes(params.get("theme")) ? params.get("theme") : MODES.includes(saved.theme) ? saved.theme : (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  mode = $state("select");         // the active map tool: select, point, line, polygon, label, measure, area
  tab = $state("search");          // the open side panel tab
  selection = $state(null);        // {kind: "feature" | "route" | "bookmark", id} or null
  fileName = $state("");           // name of the file the project was opened from or saved to
  dirty = $state(false);           // unsaved changes
  routeState = $state.raw({});     // route id -> {status: "loading" | "error", message?, geometry?}: routes being fetched (not part of the document)
  tileProblem = $state("");        // a plain-words message when the map tiles cannot load
  message = $state("");            // the status bar's latest message
  profile = $state.raw(null);      // the elevation profile under the map: {title, distances, elevations, positions, source, ...} or null
  draft = $state.raw(null);        // the shape being drawn or measured: {purpose: "draw" | "measure", kind: "line" | "polygon", coords, cursor, done}
  preview = $state.raw(null);      // a drag in progress: {kind: "feature", id, coords} or {kind: "route", id, waypoints}
  focusName = $state(0);           // counts up when a new item should get the keyboard in the inspector name field
  pin = $state.raw(null);          // a dropped pin or chosen search result: {position, name?, detail?, bounds?}
  location = $state.raw(null);     // the device's last position: {position: [lng, lat], accuracy: metres}
  cursor = $state.raw(null);       // [lng, lat] under the pointer
  view = $state.raw({center: [0, 0], zoom: 1, bearing: 0, pitch: 0});  // the map's live view
  canUndo = $state(false);
  canRedo = $state(false);
  profileClosed = $state(false);   // the user closed the profile for the current selection
  hoverDistance = $state(null);    // metres along the profile where the pointer is (chart <-> map link)
}

export const app = new AppState();

/** Command. Saves the colour family and mode for the next visit. Reports blocked storage in the console. */
export function savePreferences() {
  try {
    localStorage.setItem(PREFERENCE_KEY, JSON.stringify({family: app.family, theme: app.theme}));
  } catch (error) {
    console.warn("Preferences could not be saved (storage blocked):", error);
  }
}

// ---- Undo history -------------------------------------------------------------------------------------------------

const past = [], future = [];
let lastCoalesceKey = null;

/** Command. Refreshes the undo and redo flags the toolbar buttons read. */
function updateFlags() {
  app.canUndo = past.length > 0;
  app.canRedo = future.length > 0;
}

/**
 * Pure function. A copy of the project in which the objects a command may change are new.
 * @param {object} project
 * @returns {object}
 * @example const next = draftOf({features: [{id: "f1"}], routes: [], bookmarks: [], view: {}, layers: {}}); next.features[0].name = "x"
 */
export function draftOf(project) {
  return {
    ...project, view: {...project.view}, layers: {...project.layers},
    features: project.features.map(feature => ({...feature})),
    routes: project.routes.map(route => ({...route, waypoints: route.waypoints.map(waypoint => ({...waypoint}))})),
    bookmarks: project.bookmarks.map(bookmark => ({...bookmark, view: {...bookmark.view}})),
  };
}

/**
 * Command. Changes the project and records one undo step.
 * @param {(draft: object) => void} mutate changes the draft copy in place
 * @param {string|null} [coalesceKey] consecutive commits with the same key make one step (typing in a name field)
 */
export function commit(mutate, coalesceKey = null) {
  const draft = draftOf(app.project);
  mutate(draft);
  if (!coalesceKey || coalesceKey !== lastCoalesceKey) {
    past.push(app.project);
    future.length = 0;
  }
  lastCoalesceKey = coalesceKey;
  app.project = draft;
  app.dirty = true;
  updateFlags();
}

/**
 * Command. Changes the project without an undo step: for results that are derived from the document (a fetched route).
 * @param {(draft: object) => void} mutate
 */
export function patch(mutate) {
  const draft = draftOf(app.project);
  mutate(draft);
  app.project = draft;
}

/** Command. Ends a run of coalesced commits, so the next edit starts a new undo step. */
export function endCoalesce() {
  lastCoalesceKey = null;
}

/** Command. Makes a stored version the live project and drops a selection that no longer exists. */
function restore(project) {
  app.project = project;
  const {selection} = app;
  const collection = selection && {feature: project.features, route: project.routes, bookmark: project.bookmarks}[selection.kind];
  if (selection && !collection.some(({id}) => id === selection.id)) app.selection = null;
  app.dirty = true;
  lastCoalesceKey = null;
  updateFlags();
}

/** Command. Undoes the last step; does nothing when there is none. */
export function undo() {
  if (!past.length) return;
  future.push(app.project);
  restore(past.pop());
}

/** Command. Redoes the last undone step; does nothing when there is none. */
export function redo() {
  if (!future.length) return;
  past.push(app.project);
  restore(future.pop());
}

/** Command. Replaces the whole project (a new map, an opened file, a demo) and clears the history. */
export function loadProject(project, fileName = "") {
  past.length = 0;
  future.length = 0;
  lastCoalesceKey = null;
  app.project = normalizeProject(project);
  app.fileName = fileName;
  app.selection = null;
  app.routeState = {};
  app.profile = null;
  app.pin = null;
  app.draft = null;
  app.preview = null;
  app.dirty = false;
  updateFlags();
}

/**
 * Query. The project as it is saved: pictures nothing uses are dropped.
 * @returns {object}
 */
export function savableProject() {
  return pruneUnusedPhotos(app.project);
}
