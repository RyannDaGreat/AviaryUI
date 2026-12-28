/**
 * Faced blocks: a model with a front (chests, bookshelves, a forge, a loom, a gun rack). The block has one id and stores no facing: the front looks away from
 * the solid block it stands against (a wall behind a bookshelf, the back of a chest in a corner), read from the four neighbours whenever the block is meshed,
 * collided with or aimed at, the same way joined.js reads its neighbours. With no wall beside it the front looks to -z (north).
 *
 * A model is drawn with its front on -z. Its boxes are [x0, y0, z0, x1, y1, z1, layers] in 16ths of a block, `layers` being the six tile layers of the box
 * in the face order +x -x +y -y +z -z; turning the model turns the boxes and moves each layer to the side it now sits on.
 */
import {turnY} from "./boxes.js";

/** Face order of a tile layer list: +x -x +y -y +z -z (the mesher's order). */
const PX = 0, NX = 1, PZ = 4, NZ = 5;

/**
 * Pure function. How many quarter turns (see turnY) take a model drawn with its front on -z to a front that looks away from the wall.
 * The wall is looked for at +z, +x, -z, -x in that order (first found wins); no wall: no turn.
 *
 * @param {boolean[]} solid - is the neighbour on +x, -x, +z, -z a solid, full block
 * @returns {number} 0..3
 *
 * @example turnsFor([false, false, true, false]) // 0 (a wall behind at +z: front stays on -z)
 * @example turnsFor([true, false, false, false]) // 1 (wall at +x: front looks to -x)
 * @example turnsFor([false, false, false, true]) // 2 (wall at -z: front looks to +z)
 * @example turnsFor([false, true, false, false]) // 3 (wall at -x: front looks to +x)
 * @example turnsFor([false, false, false, false]) // 0 (nothing beside it)
 */
export function turnsFor([px, nx, pz, nz]) {
  if (pz) return 0;
  if (px) return 1;
  if (nz) return 2;
  if (nx) return 3;
  return 0;
}

/**
 * Pure function. Like turnsFor, for a piece that stands IN a wall (a hidden lever, a sign band): the front looks into the open side, so the wall must be behind
 * it and open air in front. A cell in a wall that runs past it has solid blocks on two sides; only a pair of opposite sides with one solid and one open counts.
 * In a wall only one block thick (air on both faces) the wall runs along the axis whose two neighbours are both solid, and the front looks along the other axis
 * (to -z, or to -x for a wall along z). With none of this it falls back to turnsFor.
 *
 * @param {boolean[]} solid - is the neighbour on +x, -x, +z, -z a solid, full block
 * @returns {number} 0..3
 *
 * @example turnsForWall([true, true, true, false]) // 0 (a wall along x, rock at +z: front to -z)
 * @example turnsForWall([true, true, false, true]) // 2 (rock at -z: front to +z)
 * @example turnsForWall([true, false, false, false]) // 1 (rock at +x: front to -x)
 * @example turnsForWall([false, true, false, false]) // 3 (rock at -x: front to +x)
 * @example turnsForWall([true, true, false, false]) // 0 (a one block wall along x: front to -z)
 * @example turnsForWall([false, false, true, true]) // 1 (a one block wall along z: front to -x)
 * @example turnsForWall([false, false, false, false]) // 0 (nothing beside it)
 */
export function turnsForWall([px, nx, pz, nz]) {
  if (pz && !nz) return 0;
  if (px && !nx) return 1;
  if (nz && !pz) return 2;
  if (nx && !px) return 3;
  if (px && nx && !(pz && nz)) return 0;
  if (pz && nz && !(px && nx)) return 1;
  return turnsFor([px, nx, pz, nz]);
}

/**
 * Pure function. The six tile layers of a box after `turns` quarter turns about the vertical axis (the same turn as turnY): the layer on a side moves with it.
 *
 * @param {number[]} layers - six tile layers, face order +x -x +y -y +z -z
 * @param {number} turns - quarter turns (0..3)
 * @returns {number[]}
 *
 * @example turnLayers([10, 11, 12, 13, 14, 15], 0) // [10, 11, 12, 13, 14, 15]
 * @example turnLayers([10, 11, 12, 13, 14, 15], 1) // [14, 15, 12, 13, 11, 10] (the -z face now looks to -x, the +x face to -z)
 * @example turnLayers([10, 11, 12, 13, 14, 15], 2) // [11, 10, 12, 13, 15, 14]
 */
export function turnLayers(layers, turns) {
  let out = layers.slice();
  for (let i = 0; i < turns; i++) {
    const next = out.slice();
    next[NX] = out[NZ]; next[NZ] = out[PX]; next[PX] = out[PZ]; next[PZ] = out[NX];
    out = next;
  }
  return out;
}

/**
 * Pure function. A model turned `turns` quarter turns, tiles and all.
 *
 * @param {Array} boxes - [x0, y0, z0, x1, y1, z1, layers]
 * @param {number} turns
 * @returns {Array}
 *
 * @example turnModel([[0, 0, 0, 4, 16, 8, [1, 2, 3, 4, 5, 6]]], 1) // [[0, 0, 12, 8, 16, 16, [5, 6, 3, 4, 2, 1]]]
 */
export function turnModel(boxes, turns) {
  return boxes.map(box => { const t = turnY(box.slice(0, 6), turns); return [...t, turnLayers(box[6], turns)]; });
}

/**
 * Command (fills a cache on the definition's `faced` field). Visual and collision boxes of a faced block for a number of turns.
 *
 * @param {{boxes: Array, cache: Map<number, object>}} faced - the model drawn with its front on -z, and the cache
 * @param {number} turns
 * @returns {{visual: Array, collide: number[][]}}
 */
export function facedShape(faced, turns) {
  let shape = faced.cache.get(turns);
  if (!shape) {
    const visual = turnModel(faced.boxes, turns);
    shape = {visual, collide: visual.map(box => box.slice(0, 6))};
    faced.cache.set(turns, shape);
  }
  return shape;
}
