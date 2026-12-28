/**
 * Built-in presets: named parameter sets over the defaults. They change how the fluid behaves and looks; the picture
 * in the tank stays. User presets have the same shape and live in the browser (a convenience) and in files.
 */

export const BUILTIN_PRESETS = [
  {name: "Default", params: {}},
  {name: "Ink in water", params: {bgTop: "#f4f1ea", bgBottom: "#dcd6c8", weight: 0.6, buoyancy: 0, vorticity: 12, velocityDissipation: 0.05, dyeDissipation: 0, density: 2.2, bloom: 0, vignette: 0.15}},
  {name: "Honey", params: {viscosity: 0.0004, vorticity: 0, velocityDissipation: 0.5, gloss: 0.8, relief: 14, bgTop: "#2a1c0c", bgBottom: "#120b04"}},
  {name: "Zero gravity", params: {gravity: 0, vorticity: 40, velocityDissipation: 0.02, dyeDissipation: 0}},
  {name: "Thin smoke", params: {vorticity: 45, turbulence: 2.5, dyeDissipation: 0.35, density: 0.9, lighting: 0.3, gloss: 0}},
  {name: "Inferno", params: {fire: 4, burnRate: 4, heatRelease: 3.5, buoyancy: 1.6, turbulence: 4, vorticity: 40, bloom: 1.4, bloomThreshold: 0.4, cooling: 1.2}},
  {name: "Neon", params: {bgTop: "#06070d", bgBottom: "#000000", glowGain: 1.5, glowDissipation: 0.15, bloom: 0.9, bloomThreshold: 0.5, vorticity: 35}},
  {name: "Watercolour", params: {bgTop: "#fbf8f1", bgBottom: "#f1ece0", density: 0.9, lighting: 0.2, gloss: 0, vorticity: 6, viscosity: 0.00005, dyeDissipation: 0, bloom: 0, vignette: 0.08}},
];

const STORAGE_KEY = "penguin-fluid.presets";

/**
 * Query. The user's saved presets from this browser. Storage can be blocked (private window, cleared site data);
 * then the list is empty and the reason is logged.
 *
 * @returns {Object[]}
 */
export function loadUserPresets() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
  } catch (error) {
    console.warn("Saved presets are unavailable:", error);
    return [];
  }
}

/**
 * Command. Store the user's presets in this browser. Returns false (and logs why) when storage is blocked.
 *
 * @param {Object[]} presets
 * @returns {boolean}
 */
export function storeUserPresets(presets) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
    return true;
  } catch (error) {
    console.warn("Cannot keep presets in this browser:", error);
    return false;
  }
}
