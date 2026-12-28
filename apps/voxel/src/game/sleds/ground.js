/**
 * What a sled reads from the block world: the ground under a point (its height, what it is made of, whether it is water or not loaded yet),
 * and the slope there. Queries only; the physics that uses them is slide.js, the bodies that move are sled.js.
 */
import {blocks, collisionBoxes} from "../blocks.js";
import {materialOfDef} from "../sfx/materials.js";

/** Highest ledge (blocks) a sled rides up onto: a slab or a snow layer, not a full block. */
export const STEP_UP = 0.6;
/** How far each side of a point (blocks) the ground is sampled to measure the slope: a little more than the sled's own length, which smooths the one-block steps of the terrain into a slope. */
export const SLOPE_REACH = 2;
/** Added to a cell's height before it is rounded to a cell index, so a ground at exactly 12.0 is read as the top of cell 11 and not the bottom of cell 12. */
const CELL_BIAS = 1e-6;

/**
 * Query. The ground under (x, z): the first block with a collision box (or liquid) met going down from `y + STEP_UP`.
 *
 * @param {{getBlock: (x: number, y: number, z: number) => number, minY: number}} world - getBlock is negative where the column is not loaded
 * @param {number} x @param {number} z
 * @param {number} y - the sled's height: the scan starts a step above it
 * @returns {{top: number, material: string, wet: boolean, unloaded: boolean}|null} `top` is the height of the surface; `material` the sound material of the surface
 *   (snow lying on dirt counts as snow); `wet` the ground is a liquid; `unloaded` the column is not loaded yet. null when nothing solid is under the point (a hole to the world floor).
 */
export function groundAt(world, x, z, y) {
  const cx = Math.floor(x), cz = Math.floor(z);
  for (let cy = Math.floor(y + STEP_UP); cy >= world.minY; cy--) {
    const id = world.getBlock(cx, cy, cz);
    if (id < 0) return {top: y, material: "stone", wet: false, unloaded: true};
    if (id === 0) continue;
    const def = blocks[id];
    if (def.liquid) return {top: cy + 1, material: materialOfDef(def), wet: true, unloaded: false};
    const boxes = collisionBoxes(id);
    if (!boxes) continue;
    const top = cy + Math.max(...boxes.map(b => b[4])) / 16;
    const aboveId = world.getBlock(cx, Math.floor(top + CELL_BIAS), cz); // snow, a carpet or a plant lying on it is what the runners touch
    const cover = aboveId > 0 && !blocks[aboveId].liquid && !collisionBoxes(aboveId) ? blocks[aboveId] : def;
    return {top, material: materialOfDef(cover), wet: false, unloaded: false};
  }
  return null;
}

/**
 * Query. The slope of the ground at a point: how many blocks it rises per block moved along +x and along +z (central differences over SLOPE_REACH).
 * A sample that is not loaded or has no ground reads as flat.
 *
 * @param {object} world - as groundAt
 * @param {number} x @param {number} z @param {number} y - the sled's height
 * @param {number} centre - height of the ground at the point (a sample that has none reads as this)
 * @returns {{gx: number, gz: number}}
 */
export function slopeAt(world, x, z, y, centre) {
  const h = (px, pz) => { const g = groundAt(world, px, pz, y); return g && !g.unloaded ? g.top : centre; };
  const span = 2 * SLOPE_REACH;
  return {gx: (h(x + SLOPE_REACH, z) - h(x - SLOPE_REACH, z)) / span, gz: (h(x, z + SLOPE_REACH) - h(x, z - SLOPE_REACH)) / span};
}
