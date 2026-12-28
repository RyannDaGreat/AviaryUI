/**
 * The water line: where the surface of a liquid really is, and whether the camera is under it.
 *
 * The mesher draws a liquid top from four corner heights (`cornerHeightBy`); the camera must use the same surface to decide whether the view
 * is under water. The old test read the block at the player's head (a whole cell), which disagreed with the drawn surface by up to a
 * fifth of a block: the eye above a pool read as under water (a whole screen of fog behind a translucent surface) and the eye under the
 * surface read as above it. `mediumAt` asks the surface itself.
 */
import {blocks, ID, OPAQUE} from "./blocks.js";

/** Liquid top height as a fraction of a block for a source (level 8); flowing levels scale down from it. */
export const LIQUID_TOP = 0.9;
/** Weight of a source cell when the corner height of a liquid top is averaged (flowing cells and air weigh 1): sources keep a pool flat. */
export const SOURCE_WEIGHT = 10;
/** Level of a source cell. */
const SOURCE_LEVEL = 8;
/**
 * Pure function. The id as a block definition index: a negative id (a column that is not loaded) is air, as everywhere else in the game.
 *
 * @example airIfUnloaded(-1) // 0
 * @example airIfUnloaded(ID.water_8) // ID.water_8
 */
export const airIfUnloaded = id => id > 0 ? id : 0;
/** The four cells that meet at each corner k of a top quad (bit 1: +x, bit 0: +z), as [dx, dz] offsets from the cell. */
const CORNER_CELLS = [0, 1, 2, 3].map(k => { const cx = k & 2 ? 1 : 0, cz = k & 1 ? 1 : 0; return [[cx - 1, cz - 1], [cx, cz - 1], [cx - 1, cz], [cx, cz]]; });

/**
 * Pure function (reads cells through `idAt`). Height 0..1 of a liquid surface at one corner of a cell, the classic way: the mean of the surface
 * heights of the four cells that meet there (a source weighs SOURCE_WEIGHT, a flowing cell 1, open air pulls the corner down with
 * height 0, solid cells do not count), so flowing liquid slopes toward its lower neighbours and droops over edges. Liquid of the same
 * kind above any of the four cells makes the corner full height, so falling columns and the surface they join stay whole. Two cells
 * that share a corner compute the same value, so neighbouring tops never leave a seam.
 *
 * @param {(dx: number, dy: number, dz: number) => number} idAt - block id of the cell at this offset from the cell
 * @param {number} k - corner: bit 1 = +x side, bit 0 = +z side
 * @param {string} kind - "water" or "lava"
 * @returns {number} height in blocks above the cell floor
 *
 * @example cornerHeightBy((dx, dy) => dy === 0 ? ID.water_8 : 0, 0, "water") // 0.9: a pool one block deep, the surface in the middle
 * @example cornerHeightBy(() => ID.water_8, 0, "water") // 1: water above the cell, so the corner is full height
 * @example cornerHeightBy((dx, dy, dz) => dx === 0 && dy === 0 && dz === 0 ? ID.water_8 : 0, 3, "water") // 0.69: a lone source, air on the other three cells (0.9 * 10 / 13)
 */
export function cornerHeightBy(idAt, k, kind) {
  let sum = 0, weight = 0;
  for (const [dx, dz] of CORNER_CELLS[k]) {
    const id = airIfUnloaded(idAt(dx, 0, dz)), d = blocks[id];
    if (d.liquid === kind) {
      if (blocks[airIfUnloaded(idAt(dx, 1, dz))].liquid === kind) return 1;
      const w = d.level === SOURCE_LEVEL ? SOURCE_WEIGHT : 1;
      sum += w * d.level / SOURCE_LEVEL * LIQUID_TOP; weight += w;
    } else if (!OPAQUE[id]) weight += 1;
  }
  return weight ? sum / weight : 0;
}

/**
 * Pure function (reads cells through `idAt`). Height 0..1 above the cell floor of the sloped liquid surface at (x, z) inside the cell (cx, cy, cz):
 * the bilinear blend of the four corner heights, or 1 when the same liquid lies above the cell.
 *
 * @param {(x: number, y: number, z: number) => number} idAt - block id at a cell
 * @param {number} cx @param {number} cy @param {number} cz - the liquid cell
 * @param {number} x @param {number} z - the point, in blocks
 * @param {string} kind - "water" or "lava"
 * @returns {number}
 *
 * @example topHeight((x, y, z) => y <= 5 ? ID.water_8 : 0, 3, 5, 3, 3.5, 3.5, "water") // 0.9: the middle of a wide pool whose top cell is y = 5
 */
export function topHeight(idAt, cx, cy, cz, x, z, kind) {
  if (blocks[airIfUnloaded(idAt(cx, cy + 1, cz))].liquid === kind) return 1;
  const around = (dx, dy, ddz) => idAt(cx + dx, cy + dy, cz + ddz);
  const [h0, h1, h2, h3] = [0, 1, 2, 3].map(k => cornerHeightBy(around, k, kind)), fx = x - cx, fz = z - cz;
  return (h0 + (h2 - h0) * fx) * (1 - fz) + (h1 + (h3 - h1) * fx) * fz;
}

/**
 * Query. Which liquid fills the point (x, y, z) as the mesher draws it: the cell holds a liquid and the point is under its sloped surface
 * (`topHeight`), or the same liquid lies above the cell (then the cell is full to the top).
 *
 * @param {(x: number, y: number, z: number) => number} idAt - block id at a cell
 * @param {number} x @param {number} y @param {number} z - the point, in blocks
 * @returns {"water"|"lava"|null}
 *
 * @example mediumAt((x, y, z) => y === 5 ? ID.water_8 : 0, 3.5, 5.5, 3.5) // "water": under the surface of a pool one block deep
 * @example mediumAt((x, y, z) => y === 5 ? ID.water_8 : 0, 3.5, 5.99, 3.5) // null: above that surface, though inside the same cell (the surface is below 0.9)
 */
export function mediumAt(idAt, x, y, z) {
  const cx = Math.floor(x), cy = Math.floor(y), cz = Math.floor(z), kind = blocks[airIfUnloaded(idAt(cx, cy, cz))].liquid;
  if (!kind) return null;
  return y - cy < topHeight(idAt, cx, cy, cz, x, z, kind) ? kind : null;
}

/**
 * Query. The height of the water surface at (x, z) near height y: the topmost water cell within `reach` cells above and below y that has no
 * water over it, its sloped top at that point. Null when there is no water there.
 *
 * @param {(x: number, y: number, z: number) => number} idAt
 * @param {number} x @param {number} z @param {number} y - near this height
 * @param {number} [reach] - cells searched above and below
 * @returns {number|null}
 *
 * @example surfaceY((x, y, z) => y <= 5 ? ID.water_8 : 0, 3.5, 3.5, 6.2) // 5.9: the top of a pool whose top cell is y = 5 (the surface is 0.9 up the cell)
 * @example surfaceY(() => 0, 3.5, 3.5, 6.2) // null
 */
export function surfaceY(idAt, x, z, y, reach = 3) {
  const cx = Math.floor(x), cz = Math.floor(z), mid = Math.floor(y);
  for (let cy = mid + reach; cy >= mid - reach; cy--) {
    if (blocks[airIfUnloaded(idAt(cx, cy, cz))].liquid === "water" && blocks[airIfUnloaded(idAt(cx, cy + 1, cz))].liquid !== "water") return cy + topHeight(idAt, cx, cy, cz, x, z, "water");
  }
  return null;
}

/**
 * Query. The liquid the camera is in. `world.overlayLiquid` (Low Tide's tide, a level and not blocks) counts for air cells.
 *
 * @param {{getBlock: Function, overlayLiquid?: Function}} world
 * @param {number[]} position - camera [x, y, z]
 * @returns {"water"|"lava"|null}
 */
export function cameraMedium(world, position) {
  const idAt = (x, y, z) => {
    const id = airIfUnloaded(world.getBlock(x, y, z)); // negative: the column is not loaded (no liquid)
    return id === 0 && world.overlayLiquid?.(x, y, z) ? ID.water_8 : id;
  };
  return mediumAt(idAt, position[0], position[1], position[2]);
}
