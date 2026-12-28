/**
 * Placing the shaped blocks: which variant of an item goes into the cell, from where it was aimed and which way the player faces. Also the two
 * ways a shaped block is changed by a click on a block that is already there: two slabs make a full block, and a hatchet strips a log.
 */
import {STEP, facingOfStep, opposite} from "./boxes.js";
import {idOf} from "./runtime.js";

/** Facing index to the letter used in block keys. */
const LETTER = ["n", "e", "s", "w"];

/** Pure function. Whether the aimed point is on the upper half of its cell (an upper side click, or a click on an underside). @example isUpperHit({nx: 1, ny: 0, nz: 0, fy: 0.8}) // true */
export const isUpperHit = hit => hit.ny === -1 || (hit.ny === 0 && hit.fy > 0.5);

/** Pure function. The facing a side click points away from (the wall that was clicked is on that side of the new cell). @example wallSide({nx: 0, ny: 0, nz: 1}) // 0 */
export const wallSide = hit => facingOfStep(-hit.nx, -hit.nz);

/**
 * Query. The block id that an item of a shaped kind places, or undefined when the item is not one of the shaped kinds (the caller then
 * uses its other rules).
 *
 * @param {object} def - root block definition of the item
 * @param {{nx: number, ny: number, nz: number, fy: number}} hit - face normal and hit height (0..1) of the aimed block
 * @param {number} facing - player facing (0 n, 1 e, 2 s, 3 w)
 * @returns {number|null|undefined} id, null when it cannot go on that face
 */
export function shapePlacedId(def, hit, facing) {
  switch (def.place) {
    case "slab": return idOf(isUpperHit(hit) ? `${def.key}_top` : def.key);
    case "stair": return idOf(`${def.key.replace(/_stair_.$/, "")}_stair_${isUpperHit(hit) ? "top_" : ""}${LETTER[facing]}`);
    case "vslab": {
      const side = hit.ny === 0 ? wallSide(hit) : facing;
      return idOf(`${def.key.replace(/_vslab_.$/, "")}_vslab_${LETTER[side]}`);
    }
    case "axis": return hit.nx ? idOf(`${def.key}_x`) : hit.nz ? idOf(`${def.key}_z`) : def.id;
    case "hang": return hit.ny === -1 ? def.id : null;
    default: return undefined;
  }
}

/**
 * Query. What an aimed block turns into when a slab (or vertical slab) of the same material is placed on its open side: the full block.
 *
 * @param {object} held - the block definition the player places (root block of the item)
 * @param {object} target - definition of the aimed block
 * @param {{nx: number, ny: number, nz: number, fy: number}} hit
 * @returns {number|null} id of the full block, or null when there is nothing to merge
 */
export function slabMergeId(held, target, hit) {
  if (held.place === "slab" && target.slabOf === held.slabOf) {
    const open = target.half === "bottom" ? hit.ny === 1 : hit.ny === -1;
    return open ? idOf(target.slabOf) : null;
  }
  if (held.place === "vslab" && target.vslabOf === held.vslabOf) {
    const [dx, dz] = STEP[opposite(target.facing)];
    return hit.ny === 0 && hit.nx === dx && hit.nz === dz ? idOf(target.vslabOf) : null;
  }
  return null;
}

/**
 * Query. The stripped version of a log when an axe is used on it, or null.
 *
 * @param {object} target - definition of the aimed block
 * @returns {number|null}
 */
export const strippedId = target => target.strip ? idOf(target.strip) : null;
