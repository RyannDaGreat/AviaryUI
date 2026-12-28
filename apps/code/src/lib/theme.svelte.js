/*
 * The colour family and light/dark mode of the whole app. Writes data-family and data-theme on <html> (the kit's themes
 * read them) and remembers the choice in localStorage. Components that paint with JS (Monaco, the terminal) re-read the
 * tokens in an $effect on `theme.family` / `theme.mode`.
 */
export const FAMILIES = [
  {value: "nocturne", label: "Nocturne"},
  {value: "whiteboard", label: "Whiteboard"},
  {value: "graphite", label: "Graphite"},
  {value: "tide", label: "Tide"},
  {value: "sandstone", label: "Sandstone"},
  {value: "loam", label: "Loam"},
];
const STORAGE_KEY = "penguin-code-theme";

/** Query. The saved choice, or the default; a URL ?family= / ?theme= wins (the checks use it). */
function initial() {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
  const params = new URLSearchParams(location.search);
  return {family: params.get("family") ?? saved.family ?? "nocturne", mode: params.get("theme") ?? saved.mode ?? "dark"};
}

export const theme = $state(initial());

/** Command. Apply the theme to <html> and save it; call once from the root component inside an $effect. */
export function applyTheme() {
  Object.assign(document.documentElement.dataset, {family: theme.family, theme: theme.mode});
  localStorage.setItem(STORAGE_KEY, JSON.stringify({family: theme.family, mode: theme.mode}));
}

/**
 * Pure function. A CSS hex colour written in the short form (#rgb or #rgba) in its long form (#rrggbb or #rrggbbaa); any
 * other text is returned unchanged. The build's CSS minifier shortens "#eeeeee" to "#eee", and Monaco rejects the short form.
 *
 * @param {string} value
 * @returns {string}
 *
 * @example longHex("#eee")  // "#eeeeee"
 * @example longHex("#1238")  // "#11223388"
 * @example longHex("#151a23")  // "#151a23"
 */
export function longHex(value) {
  return /^#[0-9a-f]{3,4}$/i.test(value) ? "#" + [...value.slice(1)].map(digit => digit + digit).join("") : value;
}

/**
 * Query. The current value of each named CSS custom property on <html>, trimmed, with short hex colours made long.
 *
 * @param {string[]} names - e.g. ["--panel", "--text"]
 * @returns {Record<string, string>} e.g. {"--panel": "#151a23", "--text": "#e4e8f0"}
 */
export function readTokens(names) {
  const style = getComputedStyle(document.documentElement);
  return Object.fromEntries(names.map(name => [name, longHex(style.getPropertyValue(name).trim())]));
}
