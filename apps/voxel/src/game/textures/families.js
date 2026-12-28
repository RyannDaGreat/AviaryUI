/**
 * The target spectrum and contrast of every material family, on purpose. A tile's luminance has an energy split over three
 * spatial bands (spectral.js: low up to 2 cycles per tile, mid up to 5, high above) and a contrast (the standard deviation of
 * luminance, 0..255). Each family states the split and the contrast it should have, and the painters build to it:
 *  - smooth materials (grass, sand, snow, dirt) are fine grain: most energy in the high band, little low-frequency blotching,
 *    low contrast;
 *  - stone sits in the middle;
 *  - cobble, brick, gravel and bark get their structure from shapes (mid and low energy), and their contrast from the shapes,
 *    not from noise;
 *  - ores keep a calm base with bright inclusions; wood planks have a direction (grain along the board).
 * A new tile joins a family by name in familyOf(). `free` tiles (cutout plants, glass, crystals, the light engine's beam parts) are listed but not checked: their pixels are flowers, glints and machines, and their alpha hides the luminance.
 * tests: agents/.scratchpad/voxel2/textures2/measure.mjs prints every tile against its family.
 */

import {familyOfFurniture} from "../furniture/tiles.js";
import {familyOfMaterials} from "../doors/materials.js";
import {familyOfDoors} from "../doors/tiles.js";

/** Share of tiles pixels counted as near-black below and near-white above (luma 0..255) when the family does not allow them. */
export const NEAR_BLACK = 30;
export const NEAR_WHITE = 238;

/**
 * Per family: bands = target energy share [low, mid, high] (sums to 1), tol = how far each band may stray, std = allowed
 * luminance standard deviation [min, max], dir = optional allowed range of directionality (negative = horizontal streaks), dirAbs =
 * optional minimum of |directionality| (streaks either way, for bark: standing trunks run up, fallen logs sideways).
 */
export const FAMILIES = {
  grain: {bands: [0.06, 0.24, 0.70], tol: 0.15, std: [3, 9]},
  soft: {bands: [0.50, 0.30, 0.20], tol: 0.25, std: [3, 12]},
  wool: {bands: [0.18, 0.30, 0.52], tol: 0.15, std: [5, 12]},
  stone: {bands: [0.14, 0.38, 0.48], tol: 0.2, std: [6, 13]},
  shapes: {bands: [0.12, 0.46, 0.42], tol: 0.17, std: [10, 26]},
  rings: {bands: [0.40, 0.28, 0.32], tol: 0.2, std: [12, 28]},
  capped: {bands: [0.55, 0.30, 0.15], tol: 0.25, std: [8, 24]},
  snowcap: {bands: [0.80, 0.14, 0.06], tol: 0.2, std: [30, 66]},
  bark: {bands: [0.25, 0.38, 0.37], tol: 0.27, std: [9, 22], dirAbs: 0.3},
  planks: {bands: [0.10, 0.44, 0.46], tol: 0.17, std: [9, 20], dir: [-1, -0.3]},
  leaves: {bands: [0.20, 0.38, 0.42], tol: 0.22, std: [8, 20]},
  ore: {bands: [0.15, 0.45, 0.40], tol: 0.25, std: [8, 28]},
  prop: {bands: [0.30, 0.40, 0.30], tol: 1, std: [6, 38]},
};

/** Tiles that may hold near-black pixels (a dark material) or near-white pixels (a white material). */
const DARK_OK = new Set(["coal_ore", "fluff_black", "plaster_black", "slagrock"]);
const PALE_OK = new Set(["cap_glow", "lumen", "moonlamp", "glimmer_plank", "snow", "salt", "chalk", "fluff_white", "plaster_white", "blossom_white_leaves", "snow_brick", "salt_brick", "chalk_brick", "snowdirt_side", "packedsnow", "ice", "cloud_log_side", "cloud_log_top", "cloud_planks", "bone_side", "bone_top", "cap_stem_side", "cap_stem_top"]);

const SETS = {
  grain: ["grass_top", "sporeturf_top", "glowturf_top", "sand", "redsand", "snow", "packedsnow", "dirt", "mud", "clay", "peat", "chalk"],
  soft: ["polished", "water", "ice"],
  stone: ["stone", "deepstone", "basalt", "bedrock", "slate", "rustrock", "mesa_orange", "mesa_cream", "mesa_brown", "mossstone", "stalactite", "stalactite_tip", "bone_side"],
  shapes: ["rubble", "gravel", "slate_tile", "salt", "mossy_brick", "pillar_top"],
  rings: ["bone_top", "cap_stem_top"],
  capped: ["grass_side", "sporeturf_side", "glowturf_side"],
  snowcap: ["snowdirt_side"],
  planks: ["thatch", "crate_side", "crate_top", "cot_side"],
  bark: ["cap_stem_side"],
  ore: [],
  free: [],
};

/**
 * Pure function. The family of a tile by name; tiles nobody has classified are `free` (checked only for extremes).
 *
 * @example familyOf("grass_top") // "grain"
 * @example familyOf("oak_planks") // "planks"
 * @example familyOf("beam_lamp_side") // "free"
 */
export function familyOf(name) {
  const furniture = familyOfFurniture(name);
  if (furniture) return furniture;
  const material = familyOfMaterials(name) ?? familyOfDoors(name); // walls and floors of doors/materials.js, door tiles of doors/tiles.js
  if (material) return material;
  if (/_ore$/.test(name)) return "ore";
  if (/_log_side$/.test(name)) return "bark";
  if (/_log_side_h$/.test(name)) return "bark";
  if (/^(turf_[a-z]+_top|humus_top|needle_floor_top)$/.test(name)) return "grain";
  if (/^(turf_[a-z]+_side|humus_side)$/.test(name)) return "capped";
  if (/_log_top$/.test(name)) return "rings";
  if (/_brick$/.test(name) || name === "red_brick") return "shapes";
  if (/_planks$/.test(name) || /^shingle_/.test(name)) return "planks";
  if (/leaves/.test(name)) return "leaves";
  if (/^fluff_/.test(name)) return "wool";
  if (/^plaster_/.test(name)) return "grain";
  if (/^concrete(_powder)?_/.test(name)) return "grain"; // signals/tiles.js: fine calm grain like plaster
  for (const [family, names] of Object.entries(SETS)) if (names.includes(name)) return family;
  if (/^(kiln|forge|keg|spring|zip|cot|workbench|barrel|door|campfire|torch|lantern|lumen|moonlamp|emberlamp|lava|rope|ladder|cage_bars|bookshelf|bridge_plank|glimmer_plank|hive|pillar_side)/.test(name)) return "prop";
  return "free";
}

/**
 * Pure function. How a measured tile misses its family: one message per broken target (empty when it passes).
 *
 * @param {string} name - tile name
 * @param {{bands: number[], std: number, dir: number, dark: number, bright: number}} m - measurement (see tileStats in spectral.js)
 * @returns {string[]}
 *
 * @example checkTile("sand", {bands: [0.05, 0.25, 0.7], std: 5, dir: 0, dark: 0, bright: 0}) // []
 * @example checkTile("sand", {bands: [0.5, 0.3, 0.2], std: 5, dir: 0, dark: 0, bright: 0}).length // 2 (too much low, too little high)
 */
export function checkTile(name, m) {
  const family = familyOf(name), f = FAMILIES[family], out = [];
  if (family === "free") return out;
  ["low", "mid", "high"].forEach((band, i) => { if (Math.abs(m.bands[i] - f.bands[i]) > f.tol) out.push(`${band} ${m.bands[i].toFixed(2)} vs ${f.bands[i]}`); });
  if (m.std < f.std[0] || m.std > f.std[1]) out.push(`std ${m.std.toFixed(1)} outside ${f.std[0]}..${f.std[1]}`);
  if (f.dirAbs && Math.abs(m.dir) < f.dirAbs) out.push(`|dir| ${Math.abs(m.dir).toFixed(2)} below ${f.dirAbs}`);
  if (f.dir && (m.dir < f.dir[0] || m.dir > f.dir[1])) out.push(`dir ${m.dir.toFixed(2)} outside ${f.dir[0]}..${f.dir[1]}`);
  if (m.dark > 0 && !DARK_OK.has(name)) out.push(`${(m.dark * 100).toFixed(0)}% near-black`);
  if (m.bright > 0 && !PALE_OK.has(name)) out.push(`${(m.bright * 100).toFixed(0)}% near-white`);
  return out;
}
