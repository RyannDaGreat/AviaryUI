/**
 * The patch being edited: modules (type, place, parameter values) and cables, with undo/redo, selection and the link to
 * the audio host. A patch file is `{format: FORMAT, version, name, modules: [{id, type, x, y, params}], cables: [{id, from:
 * {m, p}, to: {m, p}, color}]}`; x is a column (squares), y a rack row.
 */
import {MODULES} from "../engine/registry.js";
import {nearestFreeColumn} from "./geometry.js";

export const FORMAT = "penguin-modular";
export const VERSION = 1;
export const CABLE_COLORS = 6;  // --cable-0 … --cable-5 in app.css

export const patch = $state({name: "Untitled", modules: [], cables: [], selected: null, selectedCable: null, nextColor: 0});
const history = $state({past: [], future: []});
let last = "";  // the snapshot the next commit compares against
let loaded = "";  // the snapshot of the last whole patch loaded (demo, file, new): "modified" means different from it
let host = null;

/** Command. Connect the store to the audio host (host.setPatch / setParam). */
export function attachHost(h) { host = h; host.setPatch(patch); }

/** Query. Whether the patch differs from the one last loaded (a demo, a file, a new patch): replacing it would lose edits. */
export const isModified = () => snapshot() !== loaded;

/** Query. Whether there is something to undo / redo. */
export const canUndo = () => history.past.length > 0;
export const canRedo = () => history.future.length > 0;

/**
 * Pure function. Default parameter values of a module type.
 *
 * @example defaultParams({params: [{id: "level", def: 0.7}]}) // {level: 0.7}
 */
export function defaultParams(def) {
  return Object.fromEntries(def.params.map(p => [p.id, p.def]));
}

/**
 * Pure function. The next free id with a prefix, after the highest numbered one in use.
 *
 * @example nextId([{id: "m1"}, {id: "m7"}], "m") // "m8"
 * @example nextId([], "c") // "c1"
 */
export function nextId(items, prefix) {
  const top = Math.max(0, ...items.map(it => Number(it.id.slice(prefix.length)) || 0));
  return `${prefix}${top + 1}`;
}

/**
 * Pure function. Checks a patch file object and returns a clean copy; throws a readable error for anything malformed.
 *
 * Examples:
 *     >>> validatePatch({format: "penguin-modular", modules: [{id: "m1", type: "vco", x: 0, y: 0}], cables: []}).modules[0].params.oct
 *     0
 *     >>> validatePatch({modules: [{id: "m1", type: "nope", x: 0, y: 0}], cables: []})
 *     Error: Unknown module type "nope" (m1)
 */
export function validatePatch(file) {
  if (!file || !Array.isArray(file.modules) || !Array.isArray(file.cables)) throw new Error("Not a Penguin Modular patch: it needs modules and cables");
  if (file.format && file.format !== FORMAT) throw new Error(`Not a Penguin Modular patch (format "${file.format}")`);
  const modules = file.modules.map(m => {
    const def = MODULES[m.type];
    if (!def) throw new Error(`Unknown module type "${m.type}" (${m.id})`);
    return {id: String(m.id), type: m.type, x: Math.round(m.x) || 0, y: Math.round(m.y) || 0, params: {...defaultParams(def), ...m.params}};
  });
  const byId = new Map(modules.map(m => [m.id, MODULES[m.type]]));
  const cables = file.cables.map((c, i) => {
    const src = byId.get(c.from?.m), dst = byId.get(c.to?.m);
    if (!src?.outputs.some(p => p.id === c.from.p) || !dst?.inputs.some(p => p.id === c.to.p)) throw new Error(`Cable ${i + 1} joins a jack that does not exist (${c.from?.m}.${c.from?.p} → ${c.to?.m}.${c.to?.p})`);
    return {id: c.id ?? `c${i + 1}`, from: {m: c.from.m, p: c.from.p}, to: {m: c.to.m, p: c.to.p}, color: (c.color ?? i) % CABLE_COLORS};
  });
  return {name: file.name ?? "Untitled", modules, cables};
}

/** Query. The patch as a plain file object. */
export function toFile() {
  return {format: FORMAT, version: VERSION, name: patch.name, modules: $state.snapshot(patch.modules), cables: $state.snapshot(patch.cables)};
}

/** Query. JSON of the undoable part of the patch. */
function snapshot() { return JSON.stringify({name: patch.name, modules: patch.modules, cables: patch.cables}); }

/** Command. Put a snapshot or file object into the store and the engine. */
function apply(data) {
  patch.name = data.name; patch.modules = data.modules; patch.cables = data.cables;
  patch.selected = null; patch.selectedCable = null;
  patch.nextColor = data.cables.length % CABLE_COLORS;
  host?.setPatch(patch);
}

/**
 * Command. Replace the patch with a file object (validated). Throws on a malformed file (the patch stays as it was).
 * `fresh` starts a new undo history (first load); otherwise the load is one undo step, so opening a demo over your work
 * can be undone.
 */
export function loadPatch(file, fresh = false) {
  apply(validatePatch(file));
  loaded = snapshot();
  if (fresh) { history.past = []; history.future = []; last = snapshot(); }
  else commit();
}

/** Command. Record the current state as one undo step, if it changed since the last step. */
export function commit() {
  const now = snapshot();
  if (now === last) return;
  history.past.push(last); history.future = [];
  last = now;
}

/** Command. Step back one edit. */
export function undo() {
  if (!history.past.length) return;
  history.future.push(last);
  last = history.past.pop();
  apply(JSON.parse(last));
}

/** Command. Step forward one edit. */
export function redo() {
  if (!history.future.length) return;
  history.past.push(last);
  last = history.future.pop();
  apply(JSON.parse(last));
}

/** Query. The other modules as {x, y, w} boxes, for collision tests. */
export function boxes(exceptId) {
  return patch.modules.filter(m => m.id !== exceptId).map(m => ({x: m.x, y: m.y, w: MODULES[m.type].w}));
}

/** Command. Add a module at the free column nearest (x, y); returns its id. */
export function addModule(type, x, y, params = null) {
  const def = MODULES[type];
  const id = nextId(patch.modules, "m");
  const col = nearestFreeColumn(Math.max(0, Math.round(x)), Math.max(0, Math.round(y)), def.w, boxes(null));
  patch.modules.push({id, type, x: col, y: Math.max(0, Math.round(y)), params: params ? {...params} : defaultParams(def)});
  patch.selected = id;
  host?.setPatch(patch);
  commit();
  return id;
}

/** Command. Place a module at (x, y), moved to the nearest free column; commit separately when the drag ends. */
export function placeModule(id, x, y) {
  const m = patch.modules.find(mod => mod.id === id);
  const row = Math.max(0, Math.round(y));
  m.x = nearestFreeColumn(Math.max(0, Math.round(x)), row, MODULES[m.type].w, boxes(id));
  m.y = row;
}

/** Command. Remove a module and its cables. */
export function removeModule(id) {
  patch.modules = patch.modules.filter(m => m.id !== id);
  patch.cables = patch.cables.filter(c => c.from.m !== id && c.to.m !== id);
  if (patch.selected === id) patch.selected = null;
  host?.setPatch(patch);
  commit();
}

/** Command. Copy a module (same parameters) next to it; returns the new id. */
export function duplicateModule(id) {
  const m = patch.modules.find(mod => mod.id === id);
  return addModule(m.type, m.x + MODULES[m.type].w, m.y, $state.snapshot(m.params));
}

/** Command. Patch an output to an input; an input holds one cable, so this replaces any cable already there. */
export function connect(from, to, color = null) {
  patch.cables = patch.cables.filter(c => !(c.to.m === to.m && c.to.p === to.p));
  const cable = {id: nextId(patch.cables, "c"), from: {...from}, to: {...to}, color: color ?? patch.nextColor};
  if (color === null) patch.nextColor = (patch.nextColor + 1) % CABLE_COLORS;
  patch.cables.push(cable);
  patch.selectedCable = null;
  host?.setPatch(patch);
  commit();
  return cable.id;
}

/** Command. Remove one cable. */
export function removeCable(id, record = true) {
  patch.cables = patch.cables.filter(c => c.id !== id);
  if (patch.selectedCable === id) patch.selectedCable = null;
  host?.setPatch(patch);
  if (record) commit();
}

/** Command. Set a parameter (sent to the engine at once); commit separately when the gesture ends. */
export function setParam(id, key, value) {
  const m = patch.modules.find(mod => mod.id === id);
  if (!m || m.params[key] === value) return;
  m.params[key] = value;
  host?.setParam(id, key, value);
}

/** Command. Rename the patch. */
export function rename(name) { patch.name = name; commit(); }
