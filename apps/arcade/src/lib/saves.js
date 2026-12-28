// Flash saves (SharedObjects). Ruffle keeps each one in localStorage under  <hostname>/<path>/<save name>  as base64 of the original .sol bytes.
// <path> is the swf's own path (games/<slug>/...) unless the game chose the site root with getLocal(name, "/"): then <path> is empty and the key
// carries no game at all. Those root saves are attributed to the game that was on screen when they appeared (watchSaves), remembered in OWNERS_KEY.
// Exported files store the path relative to this app's folder, so a backup made on one address restores on another.

export const SAVES_FORMAT = "penguin-arcade-saves";
export const SAVES_VERSION = 1;
const OWNERS_KEY = "penguin-arcade:save-owners:v1";  // {localStorage key: game slug} for saves that live at the site root
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const MIN_SOL_LENGTH = 8;  // base64 chars: shorter values cannot be a .sol file (its header alone is 16 bytes)
const GAME_PATH = /^games\/([^/]+)\//;
const WATCH_INTERVAL = 1000;  // ms: localStorage cannot notify its own tab, so the root saves are polled while a game is on screen

/** Query. This app's folder path without the leading slash, e.g. "penguin-suite/arcade/" (empty at a server root). */
const appBase = () => new URL(".", document.baseURI).pathname.replace(/^\//, "");

/**
 * Pure function. Splits a Ruffle save key into host, path of the swf, and the save's name.
 *
 * @example splitKey("example.org/arcade/games/gemcraft/htdocs/g.swf/gc_save") // {host: "example.org", path: "arcade/games/gemcraft/htdocs/g.swf", name: "gc_save"}
 * @example splitKey("example.org//gc_save") // {host: "example.org", path: "", name: "gc_save"}
 */
export function splitKey(key) {
  const parts = key.split("/");
  return {host: parts[0], path: parts.slice(1, -1).join("/"), name: parts.at(-1)};
}

/**
 * Pure function. The game folder name (slug) a save path belongs to, given the app's base path; null for saves that are not under games/.
 *
 * @example slugOf("arcade/games/gemcraft/htdocs/g.swf", "arcade/") // "gemcraft"
 * @example slugOf("elsewhere/x.swf", "arcade/") // null
 */
export function slugOf(path, base) {
  if (!path.startsWith(base)) return null;
  return path.slice(base.length).match(GAME_PATH)?.[1] ?? null;
}

/** Pure function. Whether a localStorage entry is a Ruffle save: a key with a path and a base64 value. */
const isSave = (key, value) => key.includes("/") && typeof value === "string" && value.length >= MIN_SOL_LENGTH && BASE64.test(value);

/** Query. The recorded owners of root saves. A corrupt record is thrown, not ignored. */
const readOwners = () => JSON.parse(localStorage.getItem(OWNERS_KEY) ?? "{}");

/** Query. Every Ruffle save in this browser as {key, game, path, name, data, bytes}; game is the slug, or null when no game is known. path is relative to this app's folder. */
export function listSaves() {
  const base = appBase(), owners = readOwners(), saves = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i), data = localStorage.getItem(key);
    if (!isSave(key, data)) continue;
    const {path, name} = splitKey(key);
    saves.push({key, game: slugOf(path, base) ?? owners[key] ?? null, path: path.startsWith(base) ? path.slice(base.length) : path, name, data, bytes: Math.floor(data.length * 3 / 4)});
  }
  return saves;
}

/** Query. The saves of one game (slug), or the saves of every game when slug is omitted (saves no game is known for are left out: they may belong to another site on this address). */
export const savesOf = slug => listSaves().filter(save => slug ? save.game === slug : save.game !== null);

/** Query. Saves as a plain object ready for JSON: {format, version, exportedAt, saves: [{game, path, name, data}]}. */
export function exportSaves(slug) {
  return {format: SAVES_FORMAT, version: SAVES_VERSION, exportedAt: new Date().toISOString(), saves: savesOf(slug).map(({game, path, name, data}) => ({game, path, name, data}))};
}

/**
 * Command. Writes imported saves into localStorage (overwriting a save with the same key). Returns how many were written.
 * Throws if an entry is malformed, so a bad file never half-applies.
 */
export function importSaves(file) {
  const entries = file.saves ?? [];
  for (const entry of entries) {
    const valid = typeof entry.path === "string" && (entry.path === "" ? !!entry.game : entry.path.startsWith("games/")) && entry.name && isSave(`x/${entry.name}`, entry.data);
    if (!valid) throw new Error(`Not a valid save entry: ${JSON.stringify(entry).slice(0, 120)}`);
  }
  const owners = readOwners();
  for (const {game, path, name, data} of entries) {
    const key = `${location.hostname}/${path ? appBase() + path : ""}/${name}`;
    localStorage.setItem(key, data);
    if (!path) owners[key] = game;
  }
  localStorage.setItem(OWNERS_KEY, JSON.stringify(owners));
  return entries.length;
}

/** Query. All saves as a {key: data} map (for undo), with the root saves' owners under the reserved key "<owners>". */
export const snapshotSaves = () => ({...Object.fromEntries(listSaves().map(({key, data}) => [key, data])), "<owners>": localStorage.getItem(OWNERS_KEY) ?? "{}"});

/** Command. Makes localStorage's saves equal to a snapshot: removes saves not in it, writes the rest. */
export function restoreSaves(map) {
  const {"<owners>": owners, ...saves} = map;
  for (const {key} of listSaves()) if (!(key in saves)) localStorage.removeItem(key);
  for (const [key, data] of Object.entries(saves)) localStorage.setItem(key, data);
  localStorage.setItem(OWNERS_KEY, owners);
}

/** Command. Deletes the saves of one game. Returns how many were removed. */
export function deleteSaves(slug) {
  const doomed = savesOf(slug);
  for (const {key} of doomed) localStorage.removeItem(key);
  return doomed.length;
}

/**
 * Command. While a game is on screen, notices root saves (getLocal(name, "/")) that appear or change and records the game as their owner.
 * Returns the function that stops watching.
 *
 * @param {string} slug - the game now playing
 * @returns {() => void}
 */
export function watchSaves(slug) {
  const root = () => Object.fromEntries(listSaves().filter(save => save.path === "").map(save => [save.key, save.data]));
  let seen = root();
  const timer = setInterval(() => {
    const now = root(), owners = readOwners();
    let changed = false;
    for (const [key, data] of Object.entries(now)) if (seen[key] !== data && owners[key] !== slug) { owners[key] = slug; changed = true; }
    if (changed) localStorage.setItem(OWNERS_KEY, JSON.stringify(owners));
    seen = now;
  }, WATCH_INTERVAL);
  return () => clearInterval(timer);
}

/** Pure function. Human size: 1536 -> "1.5 KB". @example formatBytes(1536) // "1.5 KB" @example formatBytes(12) // "12 B" */
export function formatBytes(bytes) {
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes, unit = 0;
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++; }
  return `${unit ? value.toFixed(1) : value} ${units[unit]}`;
}
