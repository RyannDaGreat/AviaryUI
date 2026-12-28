/**
 * Box models for plants and fungi that were cubes: glowing buds, a dark cap, heather, kelp, bone coral, a bean stalk and its leaf, lab weeds. Same rules as
 * models.js: pure functions that return boxes [x0, y0, z0, x1, y1, z1, tile spec] in 16ths of a block; only tiles that already exist are named. A cutout tile
 * (kelp, leaf, weeds) keeps its transparent pixels on the boxes, so they stay see-through where the picture is clear.
 */

/**
 * Pure function. A glowing bud: a thin stem, a swollen bulb and a pointed tip, all in the block's own tile.
 *
 * @param {string} tile - the block's own tile
 * @returns {Array}
 *
 * @example budBoxes("age_gloam_bud").length // 4
 */
export function budBoxes(tile) {
  const m = {all: tile};
  return [[7, 0, 7, 9, 5, 9, m], [4, 5, 4, 12, 12, 12, m], [5, 12, 5, 11, 14, 11, m], [7, 14, 7, 9, 16, 9, m]];
}

/**
 * Pure function. A mushroom: a stem, a broad cap with a rim, and a smaller crown on top.
 *
 * @param {string} tile - the block's own tile
 * @returns {Array}
 *
 * @example capBoxes("age_gloam_cap_dark").length // 4
 */
export function capBoxes(tile) {
  const m = {all: tile};
  return [[6, 0, 6, 10, 7, 10, m], [1, 7, 1, 15, 10, 15, m], [3, 10, 3, 13, 12, 13, m], [5, 12, 5, 11, 13, 11, m]];
}

/**
 * Pure function. A tuft of heather: a low bed of peat with five sprays of different heights standing out of it.
 *
 * @param {{side: string, top: string, peat: string}} s - the block's own side and top tiles and the peat under it
 * @returns {Array}
 *
 * @example heatherBoxes({side: "age_heather_side", top: "age_heather_top", peat: "peat"}).length // 6
 */
export function heatherBoxes({side, top, peat}) {
  return [
    [0, 0, 0, 16, 5, 16, {side, top, bottom: peat}],
    [1, 5, 1, 5, 10, 5, {side, top}], [9, 5, 2, 13, 12, 6, {side, top}], [5, 5, 8, 9, 11, 12, {side, top}], [11, 5, 10, 15, 9, 14, {side, top}], [1, 5, 10, 4, 8, 13, {side, top}],
  ];
}

/**
 * Pure function. A kelp frond cell: a stalk the height of the cell and a broad frond on each side at different heights.
 *
 * @param {string} tile - the block's own tile
 * @returns {Array}
 *
 * @example kelpBoxes("lt_kelp_frond").length // 5
 */
export function kelpBoxes(tile) {
  const m = {all: tile};
  return [[7, 0, 7, 9, 16, 9, m], [2, 3, 6, 7, 8, 10, m], [9, 8, 6, 14, 13, 10, m], [6, 5, 2, 10, 10, 7, m], [6, 10, 9, 10, 15, 14, m]];
}

/**
 * Pure function. Bone coral: a trunk, three branches that fork and a few tips.
 *
 * @param {string} tile - the block's own tile
 * @returns {Array}
 *
 * @example coralBoxes("lt_bone_coral").length // 8
 */
export function coralBoxes(tile) {
  const m = {all: tile};
  return [[5, 0, 5, 11, 7, 11, m], [2, 6, 6, 7, 11, 10, m], [9, 7, 6, 14, 13, 10, m], [6, 6, 2, 10, 12, 7, m], [1, 11, 6, 4, 15, 9, m], [11, 13, 7, 14, 16, 10, m], [7, 12, 3, 9, 15, 6, m], [6, 7, 9, 10, 15, 12, m]];
}

/**
 * Pure function. A bean stalk: a round stem (an octagon plan: two crossed boxes) the height of the cell, with the stalk tile on its sides.
 *
 * @param {{side: string, top: string}} s - the block's own tiles
 * @returns {Array}
 *
 * @example stalkBoxes({side: "bean_stem_side", top: "bean_stem_top"}).length // 2
 */
export function stalkBoxes({side, top}) {
  const m = {side, top, bottom: top};
  return [[5, 0, 6, 11, 16, 10, m], [6, 0, 5, 10, 16, 11, m]];
}

/**
 * Pure function. A bean leaf: a broad leaf plate that droops at the tip, on a short stalk.
 *
 * @param {string} tile - the block's own tile
 * @returns {Array}
 *
 * @example leafBoxes("bean_leaf").length // 4
 */
export function leafBoxes(tile) {
  const m = {all: tile};
  return [[7, 7, 7, 9, 9, 9, m], [1, 9, 3, 15, 10, 13, m], [0, 7, 4, 3, 9, 12, m], [13, 7, 4, 16, 9, 12, m]];
}

/**
 * Pure function. Lab weeds: a few short blades of different heights, in the block's own tiles.
 *
 * @param {{side: string, top: string}} s - the block's own tiles
 * @returns {Array}
 *
 * @example weedBoxes({side: "lab_weeds_side", top: "lab_weeds_top"}).length // 5
 */
export function weedBoxes({side, top}) {
  const m = {side, top, bottom: side};
  return [[2, 0, 2, 5, 6, 5, m], [8, 0, 3, 11, 9, 6, m], [4, 0, 9, 7, 5, 12, m], [11, 0, 9, 14, 7, 12, m], [7, 0, 7, 9, 4, 9, m]];
}
