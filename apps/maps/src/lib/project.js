/*
  The project: everything a map file holds (see agents/.scratchpad/maps/demo_spec.md for the shape). Plain JSON objects.
  These are pure helpers; the live, undoable project is in state.svelte.js.
*/
import {DEFAULT_COLOR} from "./palette.js";

export const APP_ID = "penguin-maps";
export const FORMAT_VERSION = 1;
export const FEATURE_KINDS = ["point", "label", "line", "polygon"];
export const PROFILES = ["foot", "bike", "car"];
export const DEFAULT_VIEW = {center: [8.5, 30], zoom: 1.6, bearing: 0, pitch: 0};  // the whole world, centred slightly north
export const DEFAULT_LAYERS = {base: "streets", hillshade: false, terrain: false, buildings: false, transit: false, trails: false, globe: false};
const MIN_POSITIONS = {point: 1, label: 1, line: 2, polygon: 3};  // GeoJSON (RFC 7946): a point is 1 position, a LineString 2, a Polygon ring 3 distinct corners

/**
 * Pure function. A new empty project.
 * @param {string} [name]
 * @returns {object}
 * @example emptyProject("Trip").features // []
 */
export function emptyProject(name = "Untitled map") {
  return {app: APP_ID, version: FORMAT_VERSION, name, view: {...DEFAULT_VIEW}, layers: {...DEFAULT_LAYERS}, units: "metric", features: [], routes: [], bookmarks: [], photos: {}};
}

/**
 * Pure function. A feature with every field present.
 * @param {object} partial at least `kind` and `coords`
 * @returns {object}
 * @example newFeature({id: "f1", kind: "point", coords: [[1, 2]]}).color // "blue"
 */
export function newFeature(partial) {
  return {name: "", note: "", color: DEFAULT_COLOR, mark: "", photo: null, ...partial};
}

/**
 * Pure function. A project read from a file, with missing fields filled in; throws a plain error for anything that is not a project.
 * @param {*} data parsed JSON
 * @returns {object}
 * @example normalizeProject({app: "penguin-maps", name: "x"}).routes // []
 * @example normalizeProject({}) // throws Error("This file is not a Penguin Maps project.")
 */
export function normalizeProject(data) {
  if (data?.app !== APP_ID) throw new Error("This file is not a Penguin Maps project.");
  if (data.version > FORMAT_VERSION) throw new Error(`This project was saved by a newer version (format ${data.version}).`);
  const base = emptyProject(data.name);
  const project = {...base, ...data, view: {...base.view, ...data.view}, layers: {...base.layers, ...data.layers}};
  for (const feature of project.features) {
    if (!FEATURE_KINDS.includes(feature.kind) || feature.coords?.length < MIN_POSITIONS[feature.kind]) throw new Error(`Feature ${feature.id} is not valid.`);
  }
  project.features = project.features.map(newFeature);
  project.routes = project.routes.map(route => ({color: "blue", result: null, ...route}));
  return project;
}

/**
 * Pure function. Photo ids that some feature uses.
 * @param {object} project
 * @returns {Set<string>}
 * @example usedPhotos({features: [{photo: "p1"}, {photo: null}]}) // Set {"p1"}
 */
export function usedPhotos(project) {
  return new Set(project.features.map(feature => feature.photo).filter(Boolean));
}

/**
 * Pure function. A copy of the project with only the photos that a feature still uses (so a saved file carries no orphans).
 * @param {object} project
 * @returns {object}
 * @example pruneUnusedPhotos({features: [{photo: "p1"}], photos: {p1: "a", p2: "b"}}).photos // {p1: "a"}
 */
export function pruneUnusedPhotos(project) {
  const used = usedPhotos(project);
  return {...project, photos: Object.fromEntries(Object.entries(project.photos).filter(([id]) => used.has(id)))};
}
