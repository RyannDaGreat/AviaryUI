/** Look preferences (colour family and light/dark): from the URL (?family=&theme=), else the last choice, else the defaults. */
export const FAMILIES = ["nocturne", "whiteboard", "graphite", "tide", "sandstone", "loam"];
const STORAGE_KEY = "penguin-vector-look";

/** Query. The stored look, or {} when nothing is stored yet. */
function stored() {
  const text = localStorage.getItem(STORAGE_KEY);
  return text ? JSON.parse(text) : {};
}

const params = new URLSearchParams(location.search), saved = stored();
export const prefs = $state({
  family: FAMILIES.includes(params.get("family")) ? params.get("family") : (FAMILIES.includes(saved.family) ? saved.family : "nocturne"),
  theme: ["light", "dark"].includes(params.get("theme")) ? params.get("theme") : (saved.theme ?? "dark"),
});

/** Command. Applies the look to the page and remembers it. */
export function applyLook() {
  document.documentElement.dataset.family = prefs.family;
  document.documentElement.dataset.theme = prefs.theme;
  localStorage.setItem(STORAGE_KEY, JSON.stringify({family: prefs.family, theme: prefs.theme}));
}
