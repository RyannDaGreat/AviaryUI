/**
 * The province map of the deep: what is under a place depends on where it is, then on how deep (changes2.md, "the underground biome map").
 * Jittered cells of about PROVINCE_CELL blocks in x and z each draw one character per layer from that layer's table below (common ones often,
 * rare ones seldom), and a province keeps its character for the whole depth of the layer. Near the border of two provinces the numbers of the
 * two characters blend over PROVINCE_BLEND blocks, so caves and water tables change gradually instead of at a wall.
 *
 * Provinces are only the BACKGROUND: how big the plain caves are and how high the water stands (owner msg 282i: a layer must not carry crystal, fungus or lava over its whole
 * depth; those are region biomes now, biomes/regions.js). The only liquid left in a province is the Flooded Deep's water.
 *
 * A character's numbers (all read by shape.js):
 * - `cave`: cavern threshold, lower is bigger caverns (about 0.1 huge .. 0.5 few);
 * - `tunnel`: width of the worm tunnels (0 none, 0.16 wide tubes);
 * - `fill`: height of the liquid table as a share of the layer's height (0 dry; liquid fills every cave below it);
 * - `open`: share of the floor between this layer and the next that has openings down (only where the layer is dry at its bottom);
 * - `feature`: a named feature the decorators read (old mine levels, single-hue halls), on the nearest province only.
 */
import {hash3, rand01} from "../noise.js";
import {smoothstep} from "../noise.js";

/** Province cell size (blocks), how far a province's middle may move from its cell's middle (share of a cell), and the blend width at a border (blocks). */
export const PROVINCE_CELL = 640, PROVINCE_JITTER = 0.4, PROVINCE_BLEND = 96;
/** Hash salt of the province cells (any constant; it only has to differ from the other salts of the deep). */
const SALT = 7717;

/** Characters per layer id: [name, weight, numbers]. Weights are relative; rare ones are small. */
export const CHARACTERS = {
  flooded: [
    ["lakes", 3, {cave: 0.25, tunnel: 0.1, fill: 0.45, open: 0}],
    ["maze", 4, {cave: 0.42, tunnel: 0.14, fill: 0, open: 0.5}],
    ["drowned", 0.7, {cave: 0.22, tunnel: 0.08, fill: 0.9, open: 0}],
    ["mine", 1.5, {cave: 0.38, tunnel: 0.06, fill: 0.2, open: 0, feature: "mine"}],
  ],
  crystal: [
    ["caverns", 5, {cave: 0.16, tunnel: 0.06, fill: 0, open: 0.4}],
    ["narrow", 3, {cave: 0.3, tunnel: 0.08, fill: 0, open: 0.3}],
    ["one_hue_hall", 1, {cave: 0.1, tunnel: 0.04, fill: 0, open: 0.3, feature: "one_hue"}],
  ],
  glowcap: [
    ["wide", 5, {cave: 0.2, tunnel: 0.05, fill: 0, open: 0.4}],
    ["narrow", 2, {cave: 0.44, tunnel: 0.13, fill: 0, open: 0.5}],
    ["halls", 1.5, {cave: 0.2, tunnel: 0.05, fill: 0, open: 0.35}],
  ],
  basalt: [
    ["tubes", 5, {cave: 0.5, tunnel: 0.16, fill: 0, open: 0.35}],
    ["caverns", 1.5, {cave: 0.22, tunnel: 0.1, fill: 0, open: 0.3}],
    ["dry_tubes", 2, {cave: 0.44, tunnel: 0.15, fill: 0, open: 0.6}],
  ],
  underworld: [
    ["lava_sea", 1, {land: -0.2, arches: 0.5, spires: 0.15}], // the plain Underworld; its other looks are regions now (biomes/uwregions.js)
  ],
};

/**
 * Pure function. The middle (x, z) of a province cell.
 *
 * @param {number} seed @param {number} ix @param {number} iz - cell coordinates
 * @returns {number[]} [x, z]
 * @example provinceCentre(1, 0, 0).every(v => v > 0 && v < PROVINCE_CELL) // true
 */
export function provinceCentre(seed, ix, iz) {
  const h1 = rand01(hash3(seed + SALT, ix, 0, iz)), h2 = rand01(hash3(seed + SALT, ix, 1, iz));
  return [(ix + 0.5 + (h1 - 0.5) * 2 * PROVINCE_JITTER) * PROVINCE_CELL, (iz + 0.5 + (h2 - 0.5) * 2 * PROVINCE_JITTER) * PROVINCE_CELL];
}

/**
 * Pure function. The nearest and second nearest province of a point, and how much the nearest one counts there (0.5 on the border, 1 from
 * PROVINCE_BLEND / 2 blocks inside).
 *
 * @param {number} seed @param {number} x @param {number} z
 * @returns {{a: number, b: number, w: number}} a, b: hashes of the nearest and second nearest cells; w: weight of a in [0.5, 1]
 * @example const p = provinceAt(1, 100, 100); p.w >= 0.5 && p.w <= 1 // true
 * @example provinceAt(1, 100, 100).a === provinceAt(1, 101, 100).a // true (the same province a block away)
 */
export function provinceAt(seed, x, z) {
  const ix = Math.floor(x / PROVINCE_CELL), iz = Math.floor(z / PROVINCE_CELL);
  let d1 = Infinity, d2 = Infinity, a = 0, b = 0;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const [px, pz] = provinceCentre(seed, ix + dx, iz + dz), d = Math.hypot(px - x, pz - z), h = hash3(seed + SALT, ix + dx, 2, iz + dz);
    if (d < d1) { d2 = d1; b = a; d1 = d; a = h; } else if (d < d2) { d2 = d; b = h; }
  }
  return {a, b, w: 0.5 + 0.5 * smoothstep(0, PROVINCE_BLEND / 2, (d2 - d1) / 2)};
}

/**
 * Pure function. The character a province hash draws from a layer's table (weighted). The layer index salts the draw so the layers of one
 * province are independent.
 *
 * @param {Array} table - CHARACTERS[layerId] @param {number} hash - province hash @param {number} layer - layer index
 * @returns {Array} [name, weight, numbers]
 * @example pickCharacter([["a", 1, {}], ["b", 0, {}]], 12345, 0)[0] // "a"
 */
export function pickCharacter(table, hash, layer) {
  const total = table.reduce((s, c) => s + c[1], 0);
  let r = rand01(hash3(hash, layer, 3, 0)) * total;
  for (const c of table) { r -= c[1]; if (r < 0) return c; }
  return table[table.length - 1];
}

/**
 * Pure function. The blended numbers of a layer at a point of the province map, and the name and feature of the nearest province.
 *
 * @param {{a: number, b: number, w: number}} prov - provinceAt(...)
 * @param {string} layerId @param {number} layer - layer index
 * @returns {object} the numeric fields of the characters blended by weight, plus `name` and `feature` of the nearest
 * @example blendCharacter({a: 1, b: 1, w: 1}, "flooded", 0).name.length > 0 // true
 */
export function blendCharacter(prov, layerId, layer) {
  const table = CHARACTERS[layerId], [name, , na] = pickCharacter(table, prov.a, layer), [, , nb] = pickCharacter(table, prov.b, layer);
  const out = {name, feature: na.feature ?? null};
  for (const k of Object.keys(na)) if (typeof na[k] === "number") out[k] = nb[k] + (na[k] - nb[k]) * prov.w;
  return out;
}
