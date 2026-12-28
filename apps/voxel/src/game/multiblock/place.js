/**
 * Placing multiblock kinds: which cell holds which part, which hinge a door gets, whether the space is free. The functions take small
 * accessors instead of the game, so they run (and are tested) without a world.
 */
import {STEP, anchorOfPart, cellOfPart} from "./geometry.js";
import {KINDS, multiblockInfo, partsOf} from "./define.js";

/**
 * Pure function. The facing of a construct and the part that sits in the clicked cell when a player places a kind: kinds whose front looks at the
 * player (`frontToPlayer`, furniture) take the opposite facing and grow away from the player along the back; the others face the way the player looks and
 * grow forward.
 *
 * @param {object} kind
 * @param {number} playerFacing - 0 n, 1 e, 2 s, 3 w (the way the player looks)
 * @returns {{facing: number, row: number}} row = depth row m that sits in the clicked cell
 *
 * @example placeFacing({spec: {frontToPlayer: true}, size: [1, 1, 2]}, 0) // {facing: 2, row: 0}
 * @example placeFacing({spec: {}, size: [1, 2, 3]}, 0) // {facing: 0, row: 2}
 */
export function placeFacing(kind, playerFacing) {
  return kind.spec.frontToPlayer ? {facing: (playerFacing + 2) % 4, row: 0} : {facing: playerFacing, row: kind.size[2] - 1};
}

/**
 * Pure function. The anchor candidates for a clicked cell: the part in the clicked cell is column 0 (the construct grows to the right) or, when that
 * is blocked, the last column (it grows to the left).
 *
 * @example anchorCandidates([10, 60, 10], 0, [2, 2, 1], 0) // [[10, 60, 10], [9, 60, 10]]
 */
export function anchorCandidates(cell, facing, size, row) {
  const cols = size[0] === 1 ? [0] : [0, size[0] - 1];
  return cols.map(i => anchorOfPart(cell, facing, [i, 0, row]));
}

/**
 * Pure function. Which hinge side a new single-width door takes: a neighbouring door of the same kind and facing with the opposite hinge makes a
 * pair (free edges meet in the middle); otherwise the side of the cell the player pointed at (`side` > 0 = right of the facing).
 *
 * @param {object} kind - kind with variants 2
 * @param {number[]} anchor
 * @param {number} facing
 * @param {(x: number, y: number, z: number) => number} getBlock
 * @param {number} side - lateral offset of the hit from the cell middle along the right of the facing
 * @returns {number} 0 hinge on the left, 1 on the right
 */
export function pickHinge(kind, anchor, facing, getBlock, side) {
  const at = i => { const c = cellOfPart(anchor, facing, [i, 0, 0]), info = multiblockInfo(getBlock(...c)); return info && info.kind === kind.key && info.facing === facing ? info.variant : -1; };
  if (at(-1) === 0) return 1;
  if (at(kind.size[0]) === 1) return 0;
  return side > 0 ? 1 : 0;
}

/**
 * Query. Plans a placement: the first candidate whose cells are all free.
 *
 * @param {object} kind
 * @param {{cell: number[], playerFacing: number, side?: number}} aim - the clicked cell and how the player stands
 * @param {{getBlock: Function, isFree: (x: number, y: number, z: number, id: number) => boolean, supported: (kind: object, anchor: number[], facing: number) => boolean}} world
 * @returns {{anchor: number[], facing: number, variant: number, parts: Array}|null}
 */
export function planPlacement(kind, aim, world) {
  const {facing, row} = placeFacing(kind, aim.playerFacing);
  for (const anchor of anchorCandidates(aim.cell, facing, kind.size, row)) {
    const variant = kind.variants === 2 ? pickHinge(kind, anchor, facing, world.getBlock, aim.side ?? 0) : 0;
    const parts = partsOf(kind, ...anchor, facing, variant, 0);
    if (parts.every(([x, y, z, id]) => world.isFree(x, y, z, id)) && world.supported(kind, anchor, facing)) return {anchor, facing, variant, parts};
  }
  return null;
}

/** Pure function. The world cell next to a cell in a facing direction. @example stepCell([1, 2, 3], 1) // [2, 2, 3] */
export const stepCell = (cell, facing) => [cell[0] + STEP[facing][0], cell[1], cell[2] + STEP[facing][1]];

export {KINDS};
