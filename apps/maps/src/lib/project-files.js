/*
  File commands: new, open and save the project; import GPX/KML/GeoJSON; export GeoJSON, GPX, KML and a PNG; print.
  Every failure is shown to the user in a dialog in plain words (and logged), never swallowed.
*/
import {app, commit, loadProject, patch, savableProject} from "./state.svelte.js";
import {emptyProject} from "./project.js";
import {saveFile, openFiles} from "./files.js";
import {ask} from "../aviary/javascript/ask.svelte.js";
import {currentView, fitBounds, goToView, mapApi} from "./map-api.js";
import {bounds} from "./geo.js";
import {say} from "./actions.js";
import {mapToPng, printPicture} from "./export-image.js";

const PROJECT_EXTENSION = ".penguinmap.json";
const PROJECT_MIME = "application/json";
export const CREDIT_TEXT = "© OpenStreetMap contributors · OpenFreeMap · OpenMapTiles";
let fileHandle = null;  // the file the project was opened from or last saved to (File System Access only)

/** Command. Tells the user about a failure in a dialog and logs it. */
export async function showError(title, error) {
  console.error(title, error);
  await ask(title, error.message, [{value: "ok", label: "OK"}]);
}

/** Pure function. A safe file name from the project's name. @example fileSafe("Lisbon: old town / walk") // "Lisbon- old town - walk" */
export const fileSafe = name => (name.trim() || "map").replace(/[\\/:*?"<>|]+/g, "-");

/** Command. Asks before throwing away unsaved changes. @returns {Promise<boolean>} whether to go on */
export async function confirmDiscard() {
  if (!app.dirty) return true;
  return await ask("Unsaved changes", "This map has changes that were not saved. Continue and lose them?", [{value: "cancel", label: "Keep editing"}, {value: "discard", label: "Discard changes"}]) === "discard";
}

/** Command. Starts an empty map. */
export async function newProject() {
  if (!await confirmDiscard()) return;
  fileHandle = null;
  loadProject(emptyProject());
  goToView(app.project.view, true);  // a jump: a flight with terrain on can end in a blank map
  app.tab = "search";
}

/** Command. Loads a project object (a demo, an opened file) and moves the map to its view. */
export function showProject(project, fileName = "") {
  fileHandle = null;
  loadProject(project, fileName);
  goToView(app.project.view, true);  // a jump: a flight with terrain on can end in a blank map
  const route = app.project.routes[0], track = app.project.features.find(feature => feature.track);
  if (route) { app.selection = {kind: "route", id: route.id}; app.tab = "route"; }
  else if (track) { app.selection = {kind: "feature", id: track.id}; app.tab = "items"; }
  else app.tab = "items";
}

/** Command. Opens a project file. */
export async function openProject() {
  if (!await confirmDiscard()) return;
  try {
    const [file] = await openFiles({accept: `${PROJECT_EXTENSION},.json`});
    if (!file) return;
    let data;
    try { data = JSON.parse(file.text); } catch (error) { throw new Error(`"${file.name}" is not a project file (it is not valid JSON).`, {cause: error}); }
    loadProject(data, file.name);
    fileHandle = file.handle;
    goToView(app.project.view, true);  // a jump: a flight with terrain on can end in a blank map
    say(`Opened ${file.name}.`);
  } catch (error) {
    await showError("Cannot open the file", error);
  }
}

/**
 * Command. Saves the project to a file (the same file again unless `asNew`).
 * @param {boolean} [asNew] always ask where to save
 */
export async function saveProject(asNew = false) {
  try {
    patch(draft => { draft.view = currentView(); });
    const name = fileSafe(app.project.name);
    const result = await saveFile({fileName: `${name}${PROJECT_EXTENSION}`, mime: PROJECT_MIME, extension: ".json", description: "Penguin Maps project", data: JSON.stringify(savableProject(), null, 1), handle: asNew ? null : fileHandle});
    if (!result) return;
    fileHandle = result.handle;
    app.fileName = result.name;
    app.dirty = false;
    say(`Saved ${result.name}.`);
  } catch (error) {
    await showError("Cannot save the file", error);
  }
}

/** Command. Adds the drawings of GPX, KML or GeoJSON files to the map. */
export async function importFiles() {
  try {
    const {importFile, withIds, IMPORT_ACCEPT} = await import("./formats.js");
    const files = await openFiles({accept: IMPORT_ACCEPT, multiple: true});
    for (const file of files) {
      const {features} = importFile(file.name, file.text);
      const added = withIds(features, app.project.features);
      commit(draft => { draft.features.push(...added); });
      const where = added.flatMap(({coords}) => coords);
      fitBounds(bounds(where));
      app.tab = "items";
      say(`Imported ${added.length} item${added.length === 1 ? "" : "s"} from ${file.name}.`);
    }
  } catch (error) {
    await showError("Cannot import the file", error);
  }
}

/**
 * Command. Exports the project in a file format.
 * @param {"geojson"|"gpx"|"kml"} format
 */
export async function exportAs(format) {
  try {
    const {projectToGeoJsonText, projectToGpx, projectToKml} = await import("./formats.js");
    const kinds = {
      geojson: {make: projectToGeoJsonText, mime: "application/geo+json", extension: ".geojson", description: "GeoJSON"},
      gpx: {make: projectToGpx, mime: "application/gpx+xml", extension: ".gpx", description: "GPX"},
      kml: {make: projectToKml, mime: "application/vnd.google-earth.kml+xml", extension: ".kml", description: "KML"},
    };
    const kind = kinds[format];
    const result = await saveFile({fileName: `${fileSafe(app.project.name)}${kind.extension}`, mime: kind.mime, extension: kind.extension, description: kind.description, data: kind.make(app.project)});
    if (result) say(`Exported ${result.name}.`);
  } catch (error) {
    await showError(`Cannot export ${format.toUpperCase()}`, error);
  }
}

/** Command. Saves a PNG picture of the map as it looks now. */
export async function exportPng() {
  try {
    const png = await mapToPng(mapApi.map, CREDIT_TEXT, app.project.units);
    const result = await saveFile({fileName: `${fileSafe(app.project.name)}.png`, mime: "image/png", extension: ".png", description: "PNG picture", data: png});
    if (result) say(`Saved ${result.name}.`);
  } catch (error) {
    await showError("Cannot save the picture", error);
  }
}

/** Command. Prints the map as it looks now. */
export async function printMap() {
  try {
    await printPicture(await mapToPng(mapApi.map, CREDIT_TEXT, app.project.units));
  } catch (error) {
    await showError("Cannot print the map", error);
  }
}
