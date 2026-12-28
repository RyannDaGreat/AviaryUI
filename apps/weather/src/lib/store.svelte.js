/**
 * The app's state and commands: settings, saved places (with undo and redo), the shown forecast, its source, the cache.
 */
import {normalize, makeFile, placeKey, placeLabel, dayIndex, FILE_FORMAT, FILE_VERSION, parseLocal} from "./forecast.js";
import {UNIT_PRESETS} from "./units.js";
import {readStored, writeStored, storedKeys, removeStored} from "./storage.js";
import {fetchForecast, reverseGeocode, geolocationBlocker, currentPosition} from "./api.js";
import {saveText, openText, slug} from "./files.js";
import {toCsv, HOURLY_COLUMNS, DAILY_COLUMNS} from "./columns.js";
import {DEMOS, loadDemo} from "../demos/index.js";
import {ask} from "../aviary/javascript/ask.svelte.js";

export const FAMILIES = ["tide", "nocturne", "graphite", "whiteboard", "sandstone", "loam"];
export const TABS = [{id: "hours", label: "Hours", icon: "mdi:chart-line"}, {id: "days", label: "14 days", icon: "mdi:calendar-month-outline"},
  {id: "sun", label: "Sun and moon", icon: "mdi:weather-sunset"}, {id: "table", label: "Table", icon: "mdi:table"}];
export const DOCK_SIZES = ["peek", "half", "full"];  // the dock under the sky: the tab bar alone, about half the window, or all of it but the top clusters
export const WINDOW_OPTIONS = [24, 48];  // hours the Hours tab shows
const DAY_MS = 24 * 3600e3;
const STALE_MS = 15 * 60e3;  // Open-Meteo updates current conditions every 15 minutes; older live data is refetched

const stored = safeRead("settings") ?? {};
export const app = $state({
  units: {...UNIT_PRESETS.metric.units, ...stored.units},
  family: FAMILIES.includes(stored.family) ? stored.family : "tide",
  theme: stored.theme === "light" ? "light" : "dark",
  tab: TABS.some(tab => tab.id === stored.tab) ? stored.tab : "hours",
  dock: DOCK_SIZES.includes(stored.dock) ? stored.dock : "half",
  hours: WINDOW_OPTIONS.includes(stored.hours) ? stored.hours : 48,
  places: safeRead("places") ?? [],
  model: null,
  source: null,  // {type: "live"|"cached"|"demo"|"file", place?, demoId?, name?, error?}
  status: {tone: "idle", text: ""},
  windowStart: null,  // naive ms where the hourly charts start
  cursor: null,  // naive ms of the hovered or selected hour, shared by every chart
  day: 0,  // selected forecast day
  busy: false,
  undoCount: 0, redoCount: 0,
});

const past = [], future = [];  // undo history keeps every step of the session; each snapshot is a few KB

/**
 * Query. Reads a stored value; a storage failure becomes a status message instead of breaking startup.
 *
 * @param {string} key
 * @returns {any|null}
 *
 * @example // safeRead("places") // [] or null
 */
function safeRead(key) {
  try {
    return readStored(key);
  } catch (error) {
    queueMicrotask(() => setStatus("error", `Could not read saved ${key}: ${error.message}`));
    return null;
  }
}

/**
 * Command. Writes a stored value; a failure (storage full or blocked) shows in the status line.
 *
 * @param {string} key
 * @param {any} value
 *
 * @example // safeWrite("places", app.places)
 */
function safeWrite(key, value) {
  try {
    writeStored(key, value);
  } catch (error) {
    setStatus("error", error.message);
  }
}

const DONE_MS = 4000;  // how long a confirmation ("Saved Oslo", "Undone") shows on the plate before it goes back to where the forecast came from
let doneTimer;

/**
 * Command. Sets the status line. tone: idle | busy | ok | warn | error | done. The plate shows the text of busy, warn and
 * error; "ok" and "idle" leave the plate on the forecast's source; "done" (a confirmation) shows for DONE_MS, then that source.
 */
export function setStatus(tone, text) {
  clearTimeout(doneTimer);
  app.status = {tone, text};
  if (tone === "done") doneTimer = setTimeout(() => { app.status = {tone: "ok", text: ""}; }, DONE_MS);
}

/** Command. Saves the settings the user chose (units, look, tab, dock size, window length). */
export function saveSettings() {
  safeWrite("settings", {units: app.units, family: app.family, theme: app.theme, tab: app.tab, dock: app.dock, hours: app.hours});
}

// ---- Undo and redo: unit choices and the saved places are the user's edits ----

/** Pure function. A snapshot of the editable state. @example // snapshot() // {units: {...}, places: [...]} */
const snapshot = () => JSON.parse(JSON.stringify({units: app.units, places: app.places}));

/** Command. Restores a snapshot and saves it. */
function restore(state) {
  app.units = state.units;
  app.places = state.places;
  saveSettings();
  safeWrite("places", app.places);
}

/** Command. Runs one user edit as an undoable step, then saves. */
export function edit(change) {
  past.push(snapshot());
  future.length = 0;
  change();
  app.undoCount = past.length; app.redoCount = 0;
  saveSettings();
  safeWrite("places", app.places);
}

/** Command. Undoes the last edit. */
export function undo() {
  if (!past.length) return;
  future.push(snapshot());
  restore(past.pop());
  app.undoCount = past.length; app.redoCount = future.length;
  setStatus("done", "Undone");
}

/** Command. Redoes the last undone edit. */
export function redo() {
  if (!future.length) return;
  past.push(snapshot());
  restore(future.pop());
  app.undoCount = past.length; app.redoCount = future.length;
  setStatus("done", "Redone");
}

// ---- Places ----

/** Query. Whether a place is saved. */
export const isSaved = place => Boolean(place) && app.places.some(saved => placeKey(saved) === placeKey(place));

/** Command. Saves or unsaves the shown place. */
export function toggleSaved(place) {
  if (!place) return;
  const key = placeKey(place);
  edit(() => {
    app.places = isSaved(place) ? app.places.filter(saved => placeKey(saved) !== key)
      : [...app.places, {name: place.name, region: place.region ?? "", country: place.country ?? "", latitude: place.latitude, longitude: place.longitude}];
  });
  setStatus("done", isSaved(place) ? `Saved ${place.name}` : `Removed ${place.name}`);
}

/** Command. Removes a saved place. */
export function removePlace(place) {
  edit(() => { app.places = app.places.filter(saved => placeKey(saved) !== placeKey(place)); });
  setStatus("done", `Removed ${place.name}`);
}

/** Command. Renames a saved place. */
export function renamePlace(place, name) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("A place needs a name");
  edit(() => { app.places = app.places.map(saved => placeKey(saved) === placeKey(place) ? {...saved, name: trimmed} : saved); });
  if (app.source?.place && placeKey(app.source.place) === placeKey(place)) app.model.place.name = trimmed;
}

/** Command. Moves saved places into a new order (ids are place keys). */
export function reorderPlaces(keys) {
  edit(() => { app.places = keys.map(key => app.places.find(saved => placeKey(saved) === key)); });
}

// ---- Showing forecasts ----

/** Command. Shows a forecast file; the charts start at its "now". */
function show(file, source) {
  const model = normalize(file);
  app.model = model;
  app.source = source;
  app.windowStart = model.now;
  app.cursor = null;
  app.day = dayIndex(model.daily, model.now);
  safeWrite("last", source.type === "demo" ? {demo: source.demoId} : source.place ? {place: source.place} : null);
}

let newestRequest = 0;  // number of the newest request to show a forecast; an older one that finishes later is dropped, so a slow answer never replaces what the user opened after it

/** Query. The cached forecast file of a place, or null. */
export function cachedFile(place) {
  return safeRead(`cache/${placeKey(place)}`);
}

/**
 * Command. Shows a place: its cached forecast at once (if any), then the live forecast (unless the cache is under
 * STALE_MS old; force skips that check). Offline, the cached one stays with a warning; with no cache, the error shows.
 *
 * @param {object} place - {name, region, country, latitude, longitude}
 * @param {{force?: boolean}} [options] - force: ask the network even when the cached forecast is recent (Refresh)
 */
export async function openPlace(place, {force = false} = {}) {
  const mine = ++newestRequest;
  const cached = cachedFile(place);
  if (cached) show(cached, {type: "cached", place});
  const fresh = !force && cached && cached.fetchedAt && Date.now() - Date.parse(cached.fetchedAt) < STALE_MS;
  if (fresh) { app.source = {type: "live", place}; setStatus("ok", `Updated ${timeAgo(cached.fetchedAt)}`); return; }
  app.busy = true;
  setStatus("busy", `Loading ${place.name}…`);
  try {
    const response = await fetchForecast(place.latitude, place.longitude);
    const file = makeFile(response, {name: place.name, region: place.region ?? "", country: place.country ?? "", latitude: place.latitude, longitude: place.longitude}, new Date().toISOString());
    safeWrite(`cache/${placeKey(place)}`, file);
    if (mine !== newestRequest) return;
    show(file, {type: "live", place});
    setStatus("ok", "Live forecast");
  } catch (error) {
    if (mine !== newestRequest) return;
    if (cached) { app.source = {type: "cached", place, error: error.message}; setStatus("warn", `Offline: forecast from ${timeAgo(cached.fetchedAt)}`); }
    else setStatus("error", error.message);
  } finally {
    if (mine === newestRequest) app.busy = false;
  }
}

/** Command. Refetches the shown place's forecast (or reloads the demo). */
export async function refresh() {
  if (app.source?.place) return openPlace(app.source.place, {force: true});
  if (app.source?.type === "demo") return openDemo(app.source.demoId);
  setStatus("done", "Nothing to refresh: opened files are fixed");
}

/** Command. Finds the user's position (asks permission) and shows its forecast. */
export async function locate() {
  const blocker = geolocationBlocker();
  if (blocker) { await ask("Location unavailable", blocker, [{value: "ok", label: "OK"}]); return; }
  const mine = ++newestRequest;
  app.busy = true;
  setStatus("busy", "Finding your location…");
  let position;
  try {
    position = await currentPosition();
  } catch (error) {
    if (mine === newestRequest) app.busy = false;
    setStatus("error", error.message);
    await ask("Location unavailable", error.message, [{value: "ok", label: "OK"}]);
    return;
  }
  let name = {name: "My location", region: "", country: ""};
  try {
    name = await reverseGeocode(position.latitude, position.longitude);
  } catch (error) {
    setStatus("warn", `Place name unavailable (${error.message}); showing coordinates`);
    name.region = `${position.latitude.toFixed(2)}, ${position.longitude.toFixed(2)}`;
  }
  if (mine !== newestRequest) return;
  app.busy = false;
  await openPlace({...name, latitude: Number(position.latitude.toFixed(4)), longitude: Number(position.longitude.toFixed(4))});
}

/** Command. Shows a bundled demo. */
export async function openDemo(id) {
  const mine = ++newestRequest;
  app.busy = true;
  try {
    const file = await loadDemo(id);
    if (mine !== newestRequest) return;
    show(file, {type: "demo", demoId: id});
    setStatus("ok", `Demo: recorded ${file.now.slice(0, 10)}`);
  } finally {
    if (mine === newestRequest) app.busy = false;
  }
}

/**
 * Pure function. The place a ?place=<latitude>,<longitude>,<name> value names, or null when it is not in that form.
 *
 * @param {string} value - e.g. "59.91,10.75,Oslo"
 * @returns {{name: string, region: string, country: string, latitude: number, longitude: number}|null}
 *
 * @example placeFromParam("59.91,10.75,Oslo")  // {name: "Oslo", region: "", country: "", latitude: 59.91, longitude: 10.75}
 * @example placeFromParam("59.91,10.75")       // {name: "Place", ...}
 * @example placeFromParam("oslo")              // null
 */
export function placeFromParam(value) {
  const [latitude, longitude, ...name] = value.split(",");
  const isNumber = text => text != null && text.trim() !== "" && !Number.isNaN(Number(text));
  if (!isNumber(latitude) || !isNumber(longitude)) return null;
  return {name: name.join(",") || "Place", region: "", country: "", latitude: Number(latitude), longitude: Number(longitude)};
}

/**
 * Command. Shows what the URL names (?demo=<id>, ?place=<lat>,<lon>,<name>), else the last place or demo, else the first
 * demo (impressive without permission or network). ?day=<index> then selects a day. A bad link opens that usual start
 * and then throws what was wrong with the link, for the caller to show.
 */
export async function startUp(search = "") {
  const params = new URLSearchParams(search);
  const last = safeRead("last");
  const demoId = params.get("demo");
  const place = params.has("place") ? placeFromParam(params.get("place")) : null;
  const day = params.has("day") ? Number(params.get("day")) : null;
  const demoIds = DEMOS.map(demo => demo.id);
  const problems = [
    demoId != null && !demoIds.includes(demoId) && `?demo=${demoId} is not one of ${demoIds.join(", ")}`,
    params.has("place") && !place && "?place must be <latitude>,<longitude>,<name>",
    day != null && !Number.isInteger(day) && "?day must be a whole number",
  ].filter(Boolean);
  if (demoIds.includes(demoId)) await openDemo(demoId);
  else if (place) await openPlace(place);
  else if (last?.place) await openPlace(last.place);
  else if (last?.demo && demoIds.includes(last.demo)) await openDemo(last.demo);
  else await openDemo(DEMOS[0].id);
  if (Number.isInteger(day)) selectDay(day);
  if (problems.length) throw new Error(problems.join("; "));
}

// ---- The Hours window, the selected day, tabs and the dock ----

/** Command. Shows a tab and saves the choice. */
export function setTab(id) {
  app.tab = id;
  saveSettings();
}

/** Command. Sets the dock size (peek, half or full) and saves it. */
export function setDock(size) {
  app.dock = size;
  saveSettings();
}

/** Command. Sets how many hours the Hours tab shows. */
export function setHours(hours) {
  app.hours = hours;
  saveSettings();
}

/** Command. Moves the hourly charts by whole days (negative: back), within the forecast. */
export function shiftWindow(days) {
  if (!app.model) return;
  const {time} = app.model.hourly;
  const target = (app.windowStart ?? app.model.now) + days * DAY_MS;
  app.windowStart = Math.min(time.at(-1), Math.max(time[0], target));
  app.day = dayIndex(app.model.daily, app.windowStart);
}

/** Command. Brings the hourly charts back to the present hour. */
export function windowToNow() {
  if (!app.model) return;
  app.windowStart = app.model.now;
  app.day = dayIndex(app.model.daily, app.model.now);
}

/** Command. Selects a forecast day: the Sun and moon tab shows it and the Hours tab starts at it (today starts at now). */
export function selectDay(index) {
  if (!app.model) return;
  const {daily, now} = app.model;
  const today = dayIndex(daily, now);
  app.day = Math.min(daily.time.length - 1, Math.max(0, index));
  app.windowStart = app.day === today ? now : daily.time[app.day];
}

/**
 * Command. Applies URL parameters, so a link opens a specific view: ?tab=hours|days|sun|table, ?dock=peek|half|full,
 * ?theme=light|dark, ?family=<family>, ?units=<preset>, ?day=<index>. ?demo=<id> and ?place=<lat>,<lon>,<name> are
 * handled by startUp, which runs after these; ?dialog=<name> is handled by the app shell.
 */
export function applyUrlParams(search) {
  const params = new URLSearchParams(search);
  const pick = (name, allowed) => { const value = params.get(name); if (value == null) return null; if (!allowed.includes(value)) throw new Error(`?${name}=${value} is not one of ${allowed.join(", ")}`); return value; };
  app.tab = pick("tab", TABS.map(tab => tab.id)) ?? app.tab;
  app.dock = pick("dock", DOCK_SIZES) ?? app.dock;
  app.theme = pick("theme", ["light", "dark"]) ?? app.theme;
  app.family = pick("family", FAMILIES) ?? app.family;
  const preset = pick("units", Object.keys(UNIT_PRESETS));
  if (preset) app.units = {...UNIT_PRESETS[preset].units};
}

// ---- Files ----

/** Command. Saves the shown forecast as JSON (re-openable with Open). */
export async function exportJson() {
  if (!app.model) return;
  const file = {...app.model.file, kind: app.model.file.kind === "demo" ? "demo" : "file"};
  const name = `${slug(app.model.place.name)}-${app.model.file.now?.slice(0, 10) ?? "forecast"}.json`;
  if (await saveText(JSON.stringify(file, null, 1), name, "application/json", ".json")) setStatus("done", `Saved ${name}`);
}

/** Command. Saves the hourly or daily data as CSV in the user's units. */
export async function exportCsv(block) {
  if (!app.model) return;
  const text = toCsv(app.model[block], block === "hourly" ? HOURLY_COLUMNS : DAILY_COLUMNS, app.units);
  const name = `${slug(app.model.place.name)}-${block}.csv`;
  if (await saveText(text, name, "text/csv", ".csv")) setStatus("done", `Saved ${name}`);
}

/**
 * Pure function. Turns opened JSON into a forecast file: a Penguin Weather file, or a raw Open-Meteo forecast response.
 *
 * @param {any} json - Parsed file
 * @param {string} fileName - For the place name of a raw response
 * @returns {object} File in FILE_FORMAT
 *
 * @example // asForecastFile({latitude: 1, longitude: 2, hourly: {...}, daily: {...}}, "x.json").place.name // "x"
 */
export function asForecastFile(json, fileName) {
  if (json?.format === FILE_FORMAT) return json;
  if (json?.hourly?.time && json?.daily?.time && json.latitude != null) {
    const now = json.current?.time ?? json.hourly.time[0];
    return {format: FILE_FORMAT, version: FILE_VERSION, kind: "file", place: {name: fileName.replace(/\.json$/i, ""), region: "", country: "", latitude: json.latitude, longitude: json.longitude},
      now, fetchedAt: null, source: "Open-Meteo response", notes: ["Opened from a raw Open-Meteo response."], response: json};
  }
  throw new Error("This file is not a Penguin Weather forecast or an Open-Meteo forecast response");
}

/** Command. Opens a saved forecast file from the user's computer. */
export async function importFile() {
  const opened = await openText(".json");
  if (!opened) return;
  let file;
  try {
    file = asForecastFile(JSON.parse(opened.text), opened.name);
    parseLocal(file.now);
    newestRequest++;  // a forecast still loading from the network must not replace the file just opened
    app.busy = false;
    show(file, {type: "file", name: opened.name});
  } catch (error) {
    setStatus("error", `${opened.name}: ${error.message}`);
    await ask("Cannot open file", `${opened.name}: ${error.message}`, [{value: "ok", label: "OK"}]);
    return;
  }
  setStatus("ok", `Opened ${opened.name}`);
}

/** Command. Removes cached forecasts of places that are no longer saved and not shown. */
export function pruneCache() {
  const keep = new Set([...app.places.map(placeKey), app.source?.place ? placeKey(app.source.place) : null].map(key => `cache/${key}`));
  for (const key of storedKeys("cache/")) if (!keep.has(key)) removeStored(key);
}

/**
 * Near-pure function (reads the clock). "5 min ago" style age of an ISO instant.
 *
 * @param {string|null} iso
 * @returns {string}
 *
 * @example // timeAgo(new Date(Date.now() - 300e3).toISOString()) // "5 min ago"
 */
export function timeAgo(iso) {
  if (!iso) return "unknown time";
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60e3);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
}

export {placeLabel};
