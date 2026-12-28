/** Theme choice: colour family and light/dark mode, remembered in this browser, overridable by ?family= and ?theme=. */
export const FAMILIES = ["nocturne", "graphite", "tide", "sandstone", "loam", "whiteboard"];
const STORAGE_KEY = "penguin-beats-theme";

const params = new URLSearchParams(location.search);
const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
export const theme = $state({
  family: params.get("family") ?? saved.family ?? "nocturne",
  mode: params.get("theme") ?? saved.mode ?? "dark",
});

/** Command. Apply the theme to <html> and remember it; call once from the root component. */
export function applyTheme() {
  $effect(() => {
    Object.assign(document.documentElement.dataset, {family: theme.family, theme: theme.mode});
    localStorage.setItem(STORAGE_KEY, JSON.stringify({family: theme.family, mode: theme.mode}));
  });
}
