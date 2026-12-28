/**
 * Turning blocks about the vertical axis: the block id that a facing block becomes after quarter turns, and where a cell lands.
 * Used when an assembly is put back into the static world (`Assembly.disassemble`).
 */
import {blocks, ID, FACING_NAMES} from "../blocks.js";

/**
 * Pure function. The id of the same kind of block after `turns` quarter turns counter-clockwise seen from above (the direction of positive yaw).
 * Blocks without a facing (and facing blocks with no variant for the new direction) keep their id.
 *
 * @param {number} id
 * @param {number} turns - integer; negative turns clockwise
 * @returns {number}
 *
 * @example rotateBlockId(ID.door_n, 1) === ID.door_w // north turned a quarter counter-clockwise faces west
 * @example rotateBlockId(ID.door_n, 4) === ID.door_n
 * @example rotateBlockId(ID.stone, 1) === ID.stone
 */
export function rotateBlockId(id, turns) {
  const d = blocks[id], k = ((turns % 4) + 4) % 4;
  if (d.facing === null || d.facing === undefined || k === 0) return id;
  const suffix = `_${FACING_NAMES[d.facing]}`;
  if (!d.key.endsWith(suffix)) return id;
  const key = d.key.slice(0, -suffix.length) + `_${FACING_NAMES[(d.facing - k + 4) % 4]}`;
  return ID[key] ?? id;
}

/**
 * Pure function. The cell [x, z] a cell lands on when the plane is turned `turns` quarter turns counter-clockwise (seen from above, positive yaw)
 * about the origin corner. Cells are turned by their centres.
 *
 * @example turnCell(2, 0, 1) // [0, -3]
 * @example turnCell(2, 0, 2) // [-3, -1]
 * @example turnCell(5, 7, 0) // [5, 7]
 */
export function turnCell(x, z, turns) {
  let cx = x + 0.5, cz = z + 0.5;
  for (let i = ((turns % 4) + 4) % 4; i > 0; i--) [cx, cz] = [cz, -cx]; // yaw +90 degrees: x' = z, z' = -x
  return [Math.floor(cx), Math.floor(cz)];
}
