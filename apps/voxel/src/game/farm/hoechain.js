/**
 * What a farmer's hoe is, beside the one tool ladder (world/toolladder.js toolSteps makes it: own crates, then a purchase, then by hand at a bench; fieldwork.js hoeErrand calls it). Not approved by owner: the order of materials and the bench beside the crate.
 *
 * Glossary: bench = the workbench block (items.js station "bench"); tier = a hoe's material (items.js TIERS).
 */
import {blocks} from "../blocks.js";

/** The hoe tiers a farmer makes, the cheapest material first (items.js TIERS: rubble 130 uses, wood 60). */
export const HOE_TIERS = ["rubble", "wood"];
/** Every hoe a farmer may work with, in the order he picks one up (the cheapest first: it wears out first). */
export const HOE_KEYS = ["wood_hoe", "rubble_hoe", "copper_hoe", "iron_hoe"];

/**
 * Pure function. The cell for a bench beside a crate: the first of the cells round it (one block out, then two) with air above ground that holds a block, and that is not `avoid`.
 *
 * @param {(x: number, y: number, z: number) => number} getBlock
 * @param {{x: number, y: number, z: number}} crate
 * @param {(cell) => boolean} [avoid] - cells not to take (the field's)
 * @returns {{x: number, y: number, z: number}|null}
 *
 * @example benchSpot((x, y) => (y < 5 ? 1 : 0), {x: 0, y: 5, z: 0}) // {x: 1, y: 5, z: 0}
 * @example benchSpot(() => 1, {x: 0, y: 5, z: 0}) // null (no air anywhere)
 */
export function benchSpot(getBlock, crate, avoid = () => false) {
  for (const r of [1, 2]) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const cell = {x: crate.x + dx * r, y: crate.y, z: crate.z + dz * r};
    if (getBlock(cell.x, cell.y, cell.z) === 0 && getBlock(cell.x, cell.y - 1, cell.z) > 0 && !blocks[getBlock(cell.x, cell.y - 1, cell.z)].replaceable && !avoid(cell)) return cell;
  }
  return null;
}
