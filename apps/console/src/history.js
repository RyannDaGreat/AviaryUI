// One undo timeline for every cart edit outside the code editor (CodeMirror keeps its own history for typing).
// An editor calls checkpoint(domain) once before an edit (a whole brush stroke is one edit), then mutates the cart and touch()es.
import {getCart, touch, app} from "./state.svelte.js";

const UNDO_DEPTH = 500;  // snapshots kept: a full music snapshot is ~1 MB of objects, so 500 bounds memory to a few hundred MB at worst

let undoStack = [], redoStack = [];

/** Query. A copy of one domain of the current cart. */
function snapshot(domain) {
  const cart = getCart();
  if (domain === "gfx") return {gfx: cart.gfx.slice(), flags: cart.flags.slice()};
  if (domain === "map") return {map: cart.map.slice()};
  if (domain === "sfx") return {sfx: structuredClone(cart.sfx)};
  if (domain === "music") return {instruments: structuredClone(cart.instruments), patterns: structuredClone(cart.patterns), songs: structuredClone(cart.songs)};
  if (domain === "meta") return {meta: {...cart.meta}};
  if (domain === "code") return {code: cart.code};
  throw new Error(`Unknown undo domain "${domain}"`);
}

/** Command. Writes a snapshot back into the cart. */
function restore(domain, state) {
  Object.assign(getCart(), domain === "gfx" || domain === "map" ? Object.fromEntries(Object.entries(state).map(([k, v]) => [k, v.slice()])) : structuredClone(state));
  touch(domain);
}

/** Command. Records the state of a domain before an edit. Clears redo. */
export function checkpoint(domain, label = "") {
  undoStack.push({domain, label, state: snapshot(domain)});
  if (undoStack.length > UNDO_DEPTH) undoStack.shift();
  redoStack = [];
  app.historyRev++;
}

/** Command. Undoes the last edit; returns its domain (so the shell can show that editor), or null. */
export function undo() {
  const entry = undoStack.pop();
  if (!entry) return null;
  redoStack.push({...entry, state: snapshot(entry.domain)});
  restore(entry.domain, entry.state);
  app.historyRev++;
  return entry.domain;
}

/** Command. Redoes the last undone edit; returns its domain, or null. */
export function redo() {
  const entry = redoStack.pop();
  if (!entry) return null;
  undoStack.push({...entry, state: snapshot(entry.domain)});
  restore(entry.domain, entry.state);
  app.historyRev++;
  return entry.domain;
}

/** Query. Can undo / redo. */
export const canUndo = () => undoStack.length > 0;
export const canRedo = () => redoStack.length > 0;

/** Command. Forgets all history (a new cart was loaded); the undo and redo buttons disable from the revision bump. */
export function clearHistory() { undoStack = []; redoStack = []; app.historyRev++; }
