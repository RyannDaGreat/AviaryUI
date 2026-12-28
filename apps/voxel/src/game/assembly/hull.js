/**
 * The hull of a block-built boat: what floats, how deep it sits and how it heaves. Pure functions over a list of columns (no world, no scene), so the
 * physics is tested on its own (tests/hulls.mjs).
 *
 * Archimedes on a voxel hull: the hull is read as columns. A column spans from its lowest block to its highest, and the whole span counts as hull
 * volume (a boat is hollow: the air inside displaces water like the planks do). The weight of a boat is the sum of its blocks, each by its material
 * (a plank weighs about half the water it fills, a stone block more than twice). A column displaces the part of its span that is under the water
 * surface. The boat sits where displaced volume equals weight; a hull that weighs more than all its columns could ever displace sinks.
 * Units: one block of water is one unit of volume and one unit of weight.
 */

/** Gravity that heaves a hull (blocks per second squared). */
export const HEAVE_GRAVITY = 20;
/** Weight of a full block of each material (the `sound` of a block definition), as a share of the same block of water. */
export const DENSITY = {wood: 0.4, cloth: 0.25, leaves: 0.15, glass: 2.4, stone: 2.5, crystal: 2.5, metal: 7.8, grass: 1.6, dirt: 1.6, sand: 1.7, gravel: 1.8, snow: 0.3, mud: 1.7};
/** Weight of a block of a material that is not listed. */
export const DEFAULT_DENSITY = 1;
/** Block materials (`sound`) and categories that are raw terrain: never part of a hull that is lifted off the shore. */
const TERRAIN_SOUNDS = new Set(["grass", "dirt", "sand", "gravel", "snow", "mud", "leaves"]);
const TERRAIN_CATEGORIES = new Set(["nature", "plants", "liquid", "ores"]);
const TERRAIN_KEYS = new Set(["stone", "rubble", "deepstone"]);
/** Sixteenths in a block along one side, and cubed. */
const SIXTEENTHS = 16, SIXTEENTHS_CUBED = SIXTEENTHS ** 3;
/** Bisection rounds for a resting height: the bracket is a few blocks wide, so this is far below a hundredth of a block. */
const BISECT_ROUNDS = 40;

/**
 * Pure function. Share of the cell a block fills (0..1), from its boxes (16ths): a slab fills half, a fence post a fifth, a cube all of it.
 *
 * @param {{boxes?: number[][]|null, collide?: number[][]|null}} def
 * @returns {number}
 *
 * @example fillOf({boxes: null}) // 1
 * @example fillOf({boxes: [[0, 0, 0, 16, 8, 16]]}) // 0.5
 */
export function fillOf(def) {
  const list = def.boxes ?? def.collide;
  if (!list) return 1;
  return Math.min(1, list.reduce((v, b) => v + (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]), 0) / SIXTEENTHS_CUBED);
}

/**
 * Pure function. Weight of one block (units of water volume): its material's density times the share of the cell it fills.
 *
 * @param {{sound: string, boxes?: number[][]|null, collide?: number[][]|null}} def
 * @returns {number}
 *
 * @example weightOf({sound: "wood"}) // 0.4: a plank floats
 * @example weightOf({sound: "stone"}) // 2.5: a stone block sinks
 * @example weightOf({sound: "wood", boxes: [[0, 0, 0, 16, 8, 16]]}) // 0.2: a plank slab
 */
export const weightOf = def => (DENSITY[def.sound] ?? DEFAULT_DENSITY) * fillOf(def);

/**
 * Pure function. Whether a block may be part of a hull lifted off the shore: not a liquid and not raw terrain (grass, dirt, sand, gravel, snow, ice, stone, ores,
 * plants). Built blocks (planks, logs, cloth, bricks, glass, metal, fences, stairs) are.
 *
 * @param {{key: string, sound: string, cat: string, liquid?: string|null}} def
 * @returns {boolean}
 *
 * @example isHullBlock({key: "oak_planks", sound: "wood", cat: "wood"}) // true
 * @example isHullBlock({key: "grass", sound: "grass", cat: "nature"}) // false
 * @example isHullBlock({key: "stone", sound: "stone", cat: "stone"}) // false: raw stone is the ground
 * @example isHullBlock({key: "stone_brick", sound: "stone", cat: "build"}) // true
 */
export const isHullBlock = def => !def.liquid && !TERRAIN_SOUNDS.has(def.sound) && !TERRAIN_CATEGORIES.has(def.cat) && !TERRAIN_KEYS.has(def.key);

/**
 * Pure function. The hull of a block list: one column per (x, z) with the lowest and highest block (local cells), the total weight, the lowest block overall.
 *
 * @param {(fn: (x: number, y: number, z: number, id: number) => void) => void} forEachCell - calls fn for every block (a VoxelGrid's `forEach`)
 * @param {(id: number) => number} weight - weight of a block id
 * @returns {{columns: Array<{x: number, z: number, bottom: number, top: number}>, mass: number}}
 *
 * @example measureHull(fn => { fn(0, 0, 0, 1); fn(1, 0, 0, 1); fn(1, 2, 0, 1); }, () => 0.5) // {columns: [{x: 0, z: 0, bottom: 0, top: 0}, {x: 1, z: 0, bottom: 0, top: 2}], mass: 1.5}
 */
export function measureHull(forEachCell, weight) {
  const byColumn = new Map();
  let mass = 0;
  forEachCell((x, y, z, id) => {
    mass += weight(id);
    const key = `${x},${z}`, c = byColumn.get(key);
    if (!c) byColumn.set(key, {x, z, bottom: y, top: y});
    else { c.bottom = Math.min(c.bottom, y); c.top = Math.max(c.top, y); }
  });
  return {columns: [...byColumn.values()], mass};
}

/**
 * Pure function. Water displaced by a hull whose local y = 0 is at world height `baseY`, with a water surface under each column.
 *
 * @param {Array<{bottom: number, top: number}>} columns
 * @param {number} baseY - world height of local y = 0
 * @param {ArrayLike<number>} surface - world height of the water surface under each column (-Infinity where it is dry)
 * @returns {{volume: number, plane: number}} volume: blocks of water displaced; plane: columns the surface cuts through (the water plane area)
 *
 * @example displacement([{bottom: 0, top: 0}], 10, [10.5]) // {volume: 0.5, plane: 1}: half a block under
 * @example displacement([{bottom: 0, top: 0}], 8, [10.5]) // {volume: 1, plane: 0}: all of it under
 * @example displacement([{bottom: 0, top: 0}], 12, [10.5]) // {volume: 0, plane: 0}: in the air
 */
export function displacement(columns, baseY, surface) {
  let volume = 0, plane = 0;
  for (let i = 0; i < columns.length; i++) {
    const c = columns[i], span = c.top + 1 - c.bottom, under = surface[i] - (baseY + c.bottom);
    if (under <= 0) continue;
    if (under >= span) volume += span; else { volume += under; plane++; }
  }
  return {volume, plane};
}

/**
 * Pure function. The height of local y = 0 at which a hull floats at rest: where the displaced volume equals the weight. Null when the hull sinks (it weighs more than all it could displace).
 *
 * @param {Array<{bottom: number, top: number}>} columns
 * @param {number} mass
 * @param {ArrayLike<number>} surface - water surface under each column
 * @returns {number|null}
 *
 * @example restingBase([{bottom: 0, top: 0}], 0.4, [10]) // 9.6: a plank sits 0.4 deep, its top 0.6 above the water
 * @example restingBase([{bottom: 0, top: 0}], 2.5, [10]) // null: stone sinks
 */
export function restingBase(columns, mass, surface) {
  const reach = surface.reduce((m, s) => Math.max(m, s), -Infinity), depth = columns.reduce((m, c) => Math.max(m, c.top + 1), 0);
  if (!Number.isFinite(reach)) return null;
  const lowest = columns.reduce((m, c) => Math.min(m, c.bottom), Infinity);
  let hi = reach - lowest, lo = hi - depth - mass - 1; // hi: floating on the surface (nothing displaced); lo: under it, all of it
  if (displacement(columns, lo, surface).volume < mass) return null;
  for (let i = 0; i < BISECT_ROUNDS; i++) {
    const mid = (lo + hi) / 2;
    if (displacement(columns, mid, surface).volume > mass) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * Pure function. One step of the heave: Archimedes pushes up by the displaced volume, gravity pulls down by the weight, and the water damps the motion critically
 * (the water plane acts as a spring with the stiffness of the water plane area), so a hull settles without bobbing for long. A hull in the air falls freely.
 *
 * @param {{y: number, vy: number}} s - height of local y = 0, and its speed
 * @param {{volume: number, plane: number}} d - displacement at that height
 * @param {number} mass
 * @param {number} dt - seconds
 * @returns {{y: number, vy: number}}
 *
 * @example heaveStep({y: 10, vy: 0}, {volume: 0, plane: 0}, 1, 0.1).vy // -2: no water, it falls
 * @example heaveStep({y: 10, vy: 0}, {volume: 2, plane: 2}, 1, 0.1).vy > 0 // true: it displaces twice its weight, it rises
 */
export function heaveStep(s, d, mass, dt) {
  const spring = HEAVE_GRAVITY * Math.max(d.plane, 1) / mass, damping = d.volume > 0 ? 2 * Math.sqrt(spring) : 0;
  const vy = s.vy + (HEAVE_GRAVITY * (d.volume / mass - 1) - damping * s.vy) * dt;
  return {y: s.y + vy * dt, vy};
}
