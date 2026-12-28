/**
 * The editor chrome's look: the kit colour family and light/dark mode, remembered per browser (a convenience only).
 */
export const FAMILIES = ["nocturne", "whiteboard", "graphite", "tide", "sandstone", "loam"];
/** (agent-audit) The families as Dropdown items, named for people (the ids are lower case): [{value: "nocturne", label: "Nocturne"}, …]. */
export const FAMILY_ITEMS = FAMILIES.map(value => ({value, label: value[0].toUpperCase() + value.slice(1)}));
const KEY = "penguin-slides-chrome";

/** Query. Saved chrome settings, or the defaults (dark mode follows the system). @returns {{family: string, mode: string}} */
function saved() {
  const params = new URLSearchParams(location.search);
  let stored = {};
  try { stored = JSON.parse(localStorage.getItem(KEY) ?? "{}"); } catch (error) { console.warn("Chrome settings unreadable; using defaults", error); }
  return {family: params.get("family") ?? stored.family ?? "nocturne", mode: params.get("theme") ?? stored.mode ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")};
}

export const chrome = $state(saved());

/** Command. Keep <html> data attributes and storage in step with `chrome` (call once from a component). */
export function syncChrome() {
  $effect(() => {
    Object.assign(document.documentElement.dataset, {family: chrome.family, theme: chrome.mode});
    try { localStorage.setItem(KEY, JSON.stringify(chrome)); } catch (error) { console.warn("Chrome settings not saved", error); }
  });
}
