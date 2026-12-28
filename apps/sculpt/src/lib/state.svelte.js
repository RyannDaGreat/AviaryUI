/**
 * The app's reactive state. Three plain objects: `settings` (brush, read live by the viewport), `look` (material and
 * view options) and `ui` (everything the chrome shows). Svelte proxies make every field reactive.
 */
import {BRUSHES, brushById} from "../engine/brushes.js";

export const FAMILIES = ["nocturne", "whiteboard", "graphite", "tide", "sandstone", "loam"];
export const DEFAULT_BRUSH = "clay";
const DEFAULT_RADIUS_PX = 70;  // a comfortable brush on a model that fills the window
const DEFAULT_DETAIL = 0.14;  // longest edge (fraction of the brush radius) that dynamic topology keeps
const DEFAULT_PAINT = [0.8, 0.12, 0.1];  // linear rgb: a strong red

export const settings = $state({
  brush: DEFAULT_BRUSH,
  strength: brushById(DEFAULT_BRUSH).strength,
  falloff: brushById(DEFAULT_BRUSH).falloff,
  radius: DEFAULT_RADIUS_PX,
  dyntopo: false,
  detail: DEFAULT_DETAIL,
  symmetry: {x: false, y: false, z: false},
  invert: false,
  pressureSize: false,
  pressureStrength: true,
  color: [...DEFAULT_PAINT],
});

export const look = $state({
  kind: "matcap",
  matcap: "red-clay",
  color: [1, 1, 1],
  roughness: 0.5,
  metalness: 0,
  clearcoat: 0,
  clearcoatRoughness: 0.1,
  sheen: 0,
  vertexColors: true,
  flatShading: false,
  maskOpacity: 0.75,
  environment: "studio",
  wireframe: false,
  floor: true,
  turntable: false,
});

export const ui = $state({
  mode: "dark",
  family: "nocturne",
  fps: 0,
  tris: 0,
  verts: 0,
  canUndo: false,
  canRedo: false,
  busy: "",  // a long job's name ("Building Old Sea Captain"), shown over the viewport; "" = idle
  message: "",  // the last result or error, in the status line
  error: false,
  docName: "sculpt",
  panel: "look",  // right panel tab
  panelOpen: true,
  hover: false,
  noWebgl: false,  // the browser cannot draw 3D: the app says so over the empty viewport
});

/** Memory of each brush's strength and falloff, so switching brushes keeps what the user set. */
const brushMemory = Object.fromEntries(BRUSHES.map(b => [b.id, {strength: b.strength, falloff: b.falloff}]));

/**
 * Command. Make `id` the active brush, restoring its remembered strength and falloff (and remembering the old brush's).
 *
 * @param {string} id - A brush id from BRUSHES
 */
export function selectBrush(id) {
  brushById(id);  // throws for an unknown id
  brushMemory[settings.brush] = {strength: settings.strength, falloff: settings.falloff};
  settings.brush = id;
  settings.strength = brushMemory[id].strength;
  settings.falloff = brushMemory[id].falloff;
}

/**
 * Pure function. Linear rgb to a CSS hex string (sRGB-encoded) for colour inputs and swatches.
 *
 * @param {number[]} rgb - Linear 0..1
 * @returns {string}
 *
 * @example linearToHex([1, 1, 1]) // "#ffffff"
 * @example linearToHex([0.2140, 0.2140, 0.2140]) // "#808080"
 */
export function linearToHex(rgb) {
  const encode = c => { const s = c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055; return Math.round(Math.min(1, Math.max(0, s)) * 255); };
  return "#" + rgb.map(c => encode(c).toString(16).padStart(2, "0")).join("");
}

/**
 * Pure function. CSS hex string (sRGB) to linear rgb.
 *
 * @param {string} hex - "#rrggbb"
 * @returns {number[]}
 *
 * @example hexToLinear("#ffffff") // [1, 1, 1]
 * @example hexToLinear("#000000") // [0, 0, 0]
 */
export function hexToLinear(hex) {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!match) throw new Error(`hexToLinear: "${hex}" is not #rrggbb`);
  return match.slice(1).map(h => { const s = parseInt(h, 16) / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
}
