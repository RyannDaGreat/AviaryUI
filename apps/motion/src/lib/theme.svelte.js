// The colour family and mode (light or dark), shared by the app bar and the command list. One module-level $state object.
// The last choice is a per-viewer convenience kept in localStorage; ?family= and ?theme= in the URL override it.

export const FAMILIES = ["nocturne", "graphite", "whiteboard", "tide", "sandstone", "loam"].map(value => ({value, label: value[0].toUpperCase() + value.slice(1)}));
const THEME_KEY = "penguin-motion-theme";

/** Query. The saved theme choice, or an empty object (private windows and blocked storage throw). */
function readTheme() {
  try { return JSON.parse(localStorage.getItem(THEME_KEY) ?? "{}"); }
  catch (error) { console.warn("Theme not restored:", error.message); return {}; }
}

const params = new URLSearchParams(location.search);
const saved = readTheme();

export const theme = $state({family: params.get("family") ?? saved.family ?? "nocturne", mode: params.get("theme") ?? saved.mode ?? "dark"});

/** Command. Puts the theme on the page (data attributes on <html>) and remembers it. */
export function applyTheme() {
  Object.assign(document.documentElement.dataset, {family: theme.family, theme: theme.mode});
  try { localStorage.setItem(THEME_KEY, JSON.stringify({family: theme.family, mode: theme.mode})); }
  catch (error) { console.warn("Theme not saved:", error.message); }
}

/** Command. Switches between light and dark. */
export const toggleMode = () => { theme.mode = theme.mode === "dark" ? "light" : "dark"; };
