/*
  App preferences: the look (family, mode), which panels are open and how the viewers are set. They persist in
  localStorage (per viewer; the graph itself is saved as a file) and URL parameters override them for one visit, so a
  check can open an exact view: ?family=tide&theme=light&drawer=0&tab=3d&mesh=cube&demo=bricks
*/
const STORAGE_KEY = "penguin-nodes-prefs";
export const FAMILIES = ["nocturne", "whiteboard", "graphite", "tide", "sandstone", "loam"];
export const MESHES = ["sphere", "cube", "plane"];

const DEFAULTS = {
  family: "nocturne", mode: "dark",
  drawer: true,          // the right slide-over (viewer + inspector)
  tab: "2d",             // "2d" | "3d" viewer
  minimap: true,
  tile: false,           // 2D viewer repeats the texture 3x3
  channel: 0,            // 2D viewer: 0 RGB, 1 R, 2 G, 3 B, 4 A
  mesh: "sphere",
  tiling: 1,             // 3D: texture repeats across the mesh
  heightScale: 0.025,    // 3D: parallax depth in uv units
  lightAngle: 40,        // 3D: key light direction, degrees around the model
  autoSpin: false,
};

/**
 * Query. Preferences saved earlier; {} when there are none or the storage is blocked (private window, no storage).
 * A blocked storage is reported to the console, not hidden.
 *
 * @returns {object}
 */
function savedPrefs() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
  } catch (error) {
    console.warn("Preferences cannot be read from localStorage; using defaults.", error);
    return {};
  }
}

/**
 * Pure function. Preferences from URL parameters: `theme` is the mode, `drawer=0` hides the drawer, numbers stay numbers.
 *
 * @param {URLSearchParams} search
 * @returns {object}
 *
 * @example urlPrefs(new URLSearchParams("theme=light&drawer=0&tiling=3")) // {mode: "light", drawer: false, tiling: 3}
 * @example urlPrefs(new URLSearchParams("")) // {}
 */
export function urlPrefs(search) {
  const result = {};
  for (const [key, value] of search) {
    if (key === "theme") result.mode = value;
    else if (key === "drawer" || key === "minimap" || key === "tile" || key === "autoSpin") result[key] = value !== "0";
    else if (key in DEFAULTS) result[key] = typeof DEFAULTS[key] === "number" ? Number(value) : value;
  }
  return result;
}

export const prefs = $state({...DEFAULTS, ...savedPrefs(), ...urlPrefs(new URLSearchParams(location.search))});

/** Command. Writes the preferences to localStorage; a failure is reported to the console. */
export function persistPrefs() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify($state.snapshot(prefs)));
  } catch (error) {
    console.warn("Preferences cannot be saved to localStorage.", error);
  }
}

/** Dialog and overlay flags the commands set and the app reads. */
export const overlays = $state({exportViewed: false, picker: false, pickerAt: null, pickerLink: null, help: false, exportDialog: false, palette: false});

const URL_OVERLAYS = {picker: "picker", help: "help", export: "exportDialog", palette: "palette"};  // ?overlay=<name> opens one at load, so checks can reach it
const urlOverlay = new URLSearchParams(location.search).get("overlay");
if (urlOverlay) {
  if (!(urlOverlay in URL_OVERLAYS)) throw new Error(`Unknown overlay "${urlOverlay}". Overlays: ${Object.keys(URL_OVERLAYS).join(", ")}`);
  overlays[URL_OVERLAYS[urlOverlay]] = true;
}

/** Last pointer position over the graph canvas in world units: where new nodes and pasted nodes land. */
export const cursor = {x: 0, y: 0};
