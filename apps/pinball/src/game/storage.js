/*
  Browser storage: high scores per table, settings, and the autosaved working table of the editor.
  localStorage can be missing or blocked (private windows, blocked site data). Reads then return the default and the problem
  is recorded in `storageStatus.problem`, which the interface shows; nothing is hidden.
*/

const PREFIX = "penguin-pinball:";

export const storageStatus = {problem: ""};

/** Command. Reads a JSON value, or the fallback (and records why) if storage fails or holds garbage. */
export function readJson(key, fallback) {
  let raw;
  try { raw = localStorage.getItem(PREFIX + key); } catch (error) { storageStatus.problem = `Browser storage is blocked (${error.message}); scores and settings will not be kept`; return fallback; }
  if (raw === null) return fallback;
  try { return JSON.parse(raw); } catch (error) { storageStatus.problem = `Saved data "${key}" is damaged and was ignored`; console.error(error); return fallback; }
}

/** Command. Writes a JSON value; a failure is recorded in storageStatus and thrown to the caller's console. */
export function writeJson(key, value) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch (error) { storageStatus.problem = `Could not save (${error.message})`; throw error; }
}

/**
 * Pure function. Inserts a score into a list, best first.
 * @param {{name: string, score: number, date: string}[]} list
 * @param {{name: string, score: number, date: string}} entry
 * @returns {{list: object[], rank: number}} rank is the 0-based place
 * @example insertScore([{name: "AAA", score: 50}], {name: "BBB", score: 80}).rank // 0
 * @example insertScore([], {name: "BBB", score: 80}).list.length // 1
 */
export function insertScore(list, entry) {
  const next = [...list, entry].sort((a, b) => b.score - a.score);
  const rank = next.indexOf(entry);
  return {list: next, rank};
}

/**
 * Pure function. Whether a score is worth recording (every score above zero is kept).
 * @example qualifies(10) // true
 * @example qualifies(0) // false
 */
export const qualifies = score => score > 0;

/** Query. The scores of a table (best first). */
export const loadScores = tableId => readJson(`scores:${tableId}`, []);

/** Command. Adds a score for a table and saves it. @returns {number} its 0-based rank */
export function addScore(tableId, name, score) {
  const {list, rank} = insertScore(loadScores(tableId), {name: name.toUpperCase(), score, date: new Date().toISOString().slice(0, 10)});
  writeJson(`scores:${tableId}`, list);
  return rank;
}

export const DEFAULT_SETTINGS = {mode: "dark", family: "nocturne", tilt: true, layout: "auto", volume: 0.8, music: 0.5, muted: false, touch: "auto", particles: true};

/** Query. Saved settings over the defaults. */
export const loadSettings = () => ({...DEFAULT_SETTINGS, ...readJson("settings", {})});

/** Command. Saves settings. */
export const saveSettings = settings => writeJson("settings", settings);
