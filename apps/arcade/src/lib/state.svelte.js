// The library state: favourites, play history and preferences. Kept in localStorage; exported and imported as a file (see backup.js).
// Edits go through `edit()`, which records an undo step.
import {snapshotSaves, restoreSaves} from "./saves.js";
import {say} from "./status.svelte.js";
import {viewport} from "./viewport.svelte.js";

const STORAGE_KEY = "penguin-arcade:library:v1";
// Memory bound: a step that touches saves copies every Flash save, up to the whole localStorage quota (about 5 MB),
// so 100 such steps can hold about 500 MB. Other steps are a few kilobytes. Storing only the changed saves would let this go.
const UNDO_DEPTH = 100;
export const FAMILIES = ["nocturne", "whiteboard", "graphite", "tide", "sandstone", "loam"];
export const DEFAULT_PREFS = {scale: "fit", volume: 0.8, muted: false, family: "nocturne", theme: null, layout: "grid", infoOpen: !viewport.narrow};  // a narrow window starts with the info panel closed

const URL_PREFS = ["layout", "scale"];  // ?layout=list&scale=integer set these for the page (links and checks reach views by URL)

/** Query. The saved library, or an empty one. A corrupt value is reported on the console and replaced, never silently used. */
function read() {
  const fresh = {favourites: [], history: {}, prefs: {...DEFAULT_PREFS}};
  let raw;
  try { raw = localStorage.getItem(STORAGE_KEY); } catch (error) { console.error("Library state: storage unavailable", error); return fresh; }
  if (!raw) return fresh;
  try {
    const saved = JSON.parse(raw);
    return {favourites: saved.favourites ?? [], history: saved.history ?? {}, prefs: {...DEFAULT_PREFS, ...saved.prefs}};
  } catch (error) { console.error("Library state: saved value is corrupt, starting empty", error); return fresh; }
}

export const library = $state(read());
for (const name of URL_PREFS) { const value = new URLSearchParams(location.search).get(name); if (value) library.prefs[name] = value; }
export const undo = $state({past: [], future: []});  // snapshots of {favourites, history} (and saves, for edits that touch them)

/** Command. Writes the library to localStorage. A full or blocked store is reported in the status line. */
export function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify($state.snapshot(library))); }
  catch (error) { console.error("Library state: could not save", error); say("Could not save the library state in this browser (storage is full or blocked). Use Saves > Save backup.", true); }
}

/** Query. The library state as a plain object (a copy, not reactive), for export. */
export const libraryState = () => structuredClone($state.snapshot(library));

/** Query. A deep copy of the parts of the library that undo covers (and the Flash saves, when asked: they can be large). */
const snapshot = withSaves => structuredClone({favourites: $state.snapshot(library.favourites), history: $state.snapshot(library.history), ...(withSaves && {saves: snapshotSaves()})});

/**
 * Command. Runs `change` on the library as one undoable edit and saves. Sets the status message.
 *
 * @param {string} message - what happened, shown in the status line ("Added Onslaught to favourites")
 * @param {() => void} change - mutates `library` (and may write Flash saves)
 * @param {boolean} [saves] - the change touches Flash saves, so undo restores them too
 */
export function edit(message, change, saves = false) {
  undo.past.push({...snapshot(saves), message});
  if (undo.past.length > UNDO_DEPTH) undo.past.shift();
  undo.future = [];
  try { change(); }
  catch (error) { undo.past.pop(); throw error; }  // a refused edit (a malformed import) leaves no undo step; the caller reports the error
  say(message);
  persist();
}

/** Command. Restores a snapshot into the library. */
function restore(step) {
  library.favourites = step.favourites;
  library.history = step.history;
  if (step.saves) restoreSaves(step.saves);
  persist();
}

/** Command. Undoes the last edit. */
export function undoEdit() {
  const step = undo.past.pop();
  if (!step) return;
  undo.future.push({...snapshot(!!step.saves), message: step.message});
  restore(step);
  say(`Undid: ${step.message}`);
}

/** Command. Redoes the last undone edit. */
export function redoEdit() {
  const step = undo.future.pop();
  if (!step) return;
  undo.past.push({...snapshot(!!step.saves), message: step.message});
  restore(step);
  say(`Redid: ${step.message}`);
}

/** Query. Whether a game is a favourite. */
export const isFavourite = id => library.favourites.includes(id);

/** Command. Adds or removes a favourite (undoable). */
export function toggleFavourite(game) {
  const on = isFavourite(game.id);
  edit(on ? `Removed ${game.title} from favourites` : `Added ${game.title} to favourites`, () => {
    library.favourites = on ? library.favourites.filter(id => id !== game.id) : [...library.favourites, game.id];
  });
}

/** Command. Records that a game was opened (play history: last played time and a count). Not an undo step: it is a log. */
export function recordPlay(game) {
  const entry = library.history[game.id] ?? {plays: 0, seconds: 0};
  library.history[game.id] = {...entry, plays: entry.plays + 1, last: Date.now()};
  persist();
}

/** Command. Adds played seconds to a game's history. */
export function addPlaytime(id, seconds) {
  const entry = library.history[id];
  if (!entry || seconds <= 0) return;
  library.history[id] = {...entry, seconds: entry.seconds + seconds};
  persist();
}

/** Command. Sets one preference and saves (preferences are not undo steps). */
export function setPref(name, value) { library.prefs[name] = value; persist(); }

/** Query. Game ids in the order last played, newest first. */
export const recentIds = () => Object.entries(library.history).sort((a, b) => b[1].last - a[1].last).map(([id]) => id);

/**
 * Command. Applies an imported backup as one undoable edit: the library state (if the file has it) and the Flash saves (if it has them).
 *
 * @param {{library?: object, saves?: object}} parts - what the file held
 * @param {(saves: object) => number} writeSaves - writes the saves, returns how many
 * @param {string} message - status text
 */
export function applyImport(parts, writeSaves, message) {
  edit(message, () => {
    if (parts.saves) writeSaves(parts.saves);  // first: it validates, and throws before anything else changes
    if (parts.library) {
      library.favourites = parts.library.favourites ?? [];
      library.history = parts.library.history ?? {};
      if (parts.library.prefs) Object.assign(library.prefs, parts.library.prefs);
    }
  }, !!parts.saves);
}
