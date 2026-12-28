// Saving and loading the app's data as files: the library state (favourites, play history, preferences) and Flash saves.
// One JSON format holds either or both: {format: "penguin-arcade-backup", version, exportedAt, library?, saves?}.
import {libraryState, applyImport} from "./state.svelte.js";
import {exportSaves, importSaves} from "./saves.js";
import {saveFile, openFile} from "./files.js";

export const BACKUP_FORMAT = "penguin-arcade-backup";
export const BACKUP_VERSION = 1;
const JSON_TYPE = {description: "Penguin Arcade backup", accept: {"application/json": [".json"]}};

/** Pure function. Today's date for file names. @example stamp(new Date("2026-12-21T10:00:00Z")) // "2026-12-21" */
export const stamp = date => date.toISOString().slice(0, 10);


/**
 * Query. A backup object.
 *
 * @param {{library?: boolean, saves?: boolean|string}} what - library: include state; saves: true for every game's saves, a slug for one game
 * @returns {object}
 */
export function makeBackup({library: withLibrary = false, saves = false}) {
  const backup = {format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: new Date().toISOString()};
  if (withLibrary) backup.library = libraryState();
  if (saves) backup.saves = exportSaves(saves === true ? undefined : saves).saves;
  return backup;
}

/**
 * Command. Asks where to save, then writes a backup file. Resolves with a status sentence ("Saved backup: 4 saves, 12 favourites"), or null if cancelled.
 *
 * @param {string} fileName - e.g. "penguin-arcade-backup-2026-12-21.json"
 * @param {{library?: boolean, saves?: boolean|string}} what
 * @returns {Promise<string|null>}
 */
export async function saveBackup(fileName, what) {
  const backup = makeBackup(what);
  const done = await saveFile(fileName, new Blob([JSON.stringify(backup, null, 1)], {type: "application/json"}), JSON_TYPE);
  if (!done) return null;
  const parts = [];
  if (backup.saves) parts.push(`${backup.saves.length} Flash save${backup.saves.length === 1 ? "" : "s"}`);
  if (backup.library) parts.push(`${backup.library.favourites.length} favourites, ${Object.keys(backup.library.history).length} games in the play history`);
  return `Saved ${fileName}: ${parts.join(", ")}`;
}

/**
 * Pure function. Checks a parsed file is one of ours. Throws a sentence the user can act on.
 *
 * @example parseBackup('{"format":"penguin-arcade-backup","version":1}').version // 1
 * @example parseBackup('{"a":1}') // throws "This file is not a Penguin Arcade backup (no format field)."
 */
export function parseBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error("This file is not JSON, so it is not a Penguin Arcade backup."); }
  if (data.format !== BACKUP_FORMAT && data.format !== "penguin-arcade-saves") throw new Error("This file is not a Penguin Arcade backup (no format field).");
  if (data.version > BACKUP_VERSION) throw new Error(`This backup is version ${data.version}; this app reads up to version ${BACKUP_VERSION}.`);
  return data;
}

/**
 * Command. Asks for a backup file and applies it as one undoable edit. Resolves with a status sentence, or null if cancelled.
 * A bad file throws an Error with a readable message; nothing is changed in that case.
 *
 * @returns {Promise<string|null>}
 */
export async function loadBackup() {
  const file = await openFile([".json"], "Penguin Arcade backup");
  if (!file) return null;
  const data = parseBackup(await file.text());
  const saves = data.saves && (Array.isArray(data.saves) ? data.saves : null);
  if (data.saves && !saves) throw new Error("The saves in this file are malformed.");
  let count = 0;
  applyImport({library: data.library, saves: saves && {saves}}, ({saves: list}) => { count = importSaves({saves: list}); }, `Loaded ${file.name}`);
  const parts = [];
  if (saves) parts.push(`${count} Flash save${count === 1 ? "" : "s"}`);
  if (data.library) parts.push(`${data.library.favourites?.length ?? 0} favourites and the play history`);
  return `Loaded ${file.name}: ${parts.join(", ") || "nothing it recognised"}`;
}
