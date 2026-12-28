/**
 * Ground work for villages: setting the ground of a cell to a chosen height (cut or fill, a surface block, air above), stone retaining
 * faces, posts that stand on whatever is below, and the surface patterns of paths. Every function is a Command on a column builder
 * (kit.makeBuilder): coordinates outside the column are dropped.
 */
import {ID, blocks} from "../../blocks.js";
import {isSoft} from "../kit.js";

/** Blocks cleared above a cell whose ground was set (trees, tall plants). */
export const CLEAR_ABOVE = 4;

/**
 * Command. Sets the ground of one cell to height y: fills up with dirt (sand stays sand), or cuts down, then writes the surface block at y
 * and clears what stands above it. Updates the builder's remembered ground height.
 *
 * @param {object} b - column builder
 * @param {number} x @param {number} z - world cell
 * @param {number} y - new height of the top ground block
 * @param {{top?: number|null, under?: number|null, clear?: number}} [o] - top: block at y (null keeps the old top); under: block filled below
 *   the top when the ground rises (null picks dirt, or sand where the old top is sand); clear: blocks cleared above
 */
export function groundTo(b, x, z, y, {top = null, under = null, clear = CLEAR_ABOVE} = {}) {
  if (!b.inside(x, z)) return;
  const g = b.groundAt(x, z), old = b.get(x, g, z);
  const fillId = under ?? (old === ID.sand || old === ID.redsand ? old : ID.dirt);
  if (g < y) b.fill(x, g + 1, z, x, y - 1, z, fillId);
  else if (g > y) b.fill(x, y + 1, z, x, g, z, 0);
  b.set(x, y, z, top ?? old);
  b.fill(x, Math.max(g, y) + 1, z, x, y + clear, z, 0, id => id !== 0);
  b.setGround(x, z, y);
}

/**
 * Command. Sets the ground of every cell of an inclusive world rectangle (clipped to the column) to one height.
 *
 * @param {object} b - column builder
 * @param {number[]} rect - [x0, z0, x1, z1]
 * @param {number} y - height of the top ground block
 * @param {object} [o] - see groundTo
 */
export function padRect(b, rect, y, o) {
  for (let z = Math.max(rect[1], b.z0); z <= Math.min(rect[3], b.z1); z++) for (let x = Math.max(rect[0], b.x0); x <= Math.min(rect[2], b.x1); x++) groundTo(b, x, z, y, o);
}

/**
 * Command. A post of `id` from y downward through air, water and plants until it meets solid ground (stops at the column edge or the world floor).
 *
 * @param {object} b - column builder
 * @param {number} x @param {number} z - world cell
 * @param {number} y - highest block of the post
 * @param {number} id - block id
 * @param {number} [minY] - lowest block it may reach
 */
export function postDown(b, x, z, y, id, minY = 1) {
  if (!b.inside(x, z)) return;
  for (let yy = y; yy >= minY; yy--) {
    const old = b.get(x, yy, z);
    if (old > 0 && !isSoft(old) && !blocks[old].liquid) return;
    b.set(x, yy, z, id);
  }
}

/**
 * Pure function. A pick from weighted block ids by a hash: `[[id, weight], ...]`.
 *
 * @example pickWeighted([[1, 3], [2, 1]], 0) // 1
 * @example pickWeighted([[1, 3], [2, 1]], 3) // 2
 */
export function pickWeighted(table, h) {
  const total = table.reduce((s, [, w]) => s + w, 0);
  let r = h % total;
  for (const [id, w] of table) { if (r < w) return id; r -= w; }
  return table[table.length - 1][0];
}

/** Path surfaces: weighted block ids of a trodden lane, a gravel lane, a cobbled street and plank boards. */
export const SURFACES = {
  dirt: [[ID.path, 5], [ID.dirt, 2], [ID.gravel, 2]],
  gravel: [[ID.gravel, 6], [ID.dirt, 2], [ID.rubble, 2]],
  cobble: [[ID.cobble, 5], [ID.flagstone, 3], [ID.gravel, 1]],
  boards: [[ID.oak_planks, 6], [ID.pine_planks, 2]],
};
