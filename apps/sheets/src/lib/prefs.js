/**
 * The viewer's look settings (colour family, light or dark): kept in localStorage and applied to the page root.
 */
const STORAGE_KEY = "penguin-sheets-prefs";
export const FAMILIES = ["nocturne", "whiteboard", "graphite", "tide", "sandstone", "loam"];
const DEFAULTS = {family: "nocturne", mode: "light"};

/**
 * Query. The saved prefs, with defaults for anything missing; `?theme=dark` and `?family=tide` in the URL win (for checks and links).
 *
 * @returns {{family: string, mode: 'light'|'dark'}}
 *
 * @example readPrefs() // {family: "nocturne", mode: "light"}
 */
export function readPrefs() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}"); } catch (error) { console.warn("Saved preferences unavailable:", error.message); }  // storage can be blocked (private window): the page still works with defaults
  const params = new URLSearchParams(location.search);
  const family = params.get("family") ?? saved.family, mode = params.get("theme") ?? saved.mode;
  return {family: FAMILIES.includes(family) ? family : DEFAULTS.family, mode: mode === "dark" || mode === "light" ? mode : DEFAULTS.mode};
}

/**
 * Command. Set the family and mode on the page root and remember them.
 *
 * @param {{family?: string, mode?: string}} [next] - changes; absent keys keep the current values
 * @returns {{family: string, mode: string}}
 */
export function applyPrefs(next = {}) {
  const prefs = {...readPrefs(), ...next};
  Object.assign(document.documentElement.dataset, {family: prefs.family, theme: prefs.mode});
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs)); } catch (error) { console.warn("Preferences not saved:", error.message); }
  return prefs;
}
