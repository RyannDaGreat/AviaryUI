/**
 * Block loss of a finished building: which of its blocks are gone, how much that is, and which come back first when it is repaired.
 * Works on the build order of world/underway.js (footing first, then frame, walls, roof, openings, fittings), so repair puts back
 * the lowest and most supporting missing blocks first and nothing is ever placed on air.
 */
import {modelOf, placedAt} from "./underway.js";

/** The block id of an empty cell: a block gone (blown up, dug, burned) leaves this. */
const AIR = 0;

/**
 * Query (calls the reader). The blocks of the finished building that the world no longer holds, in repair order.
 * @param {{biome: string}} town @param {object} lot - the building's lot @param {string} name - what it is ("house", "smith", "tavern")
 * @param {(x: number, y: number, z: number) => number} blockAt - the world's block id at a cell
 * @returns {number[][]} [x, y, z, id] of every block whose cell is air now, in build order (lowest and supporting first). Another block in the cell is not a loss: doors open, torches burn, weather settles, and the game changes ids of standing blocks
 * @example missingBlocks({biome: "plains"}, lot, "house", () => 0).length // 234: all of the house is gone
 */
export const missingBlocks = (town, lot, name, blockAt) => modelOf(town, lot, name).blocks.filter(([x, y, z]) => blockAt(x, y, z) === AIR);

/**
 * Pure function. Share of a building's blocks that are missing, the number the sim's damage_building command takes.
 * @param {number} missing - blocks missing @param {number} total - blocks of the finished building
 * @returns {number} 0 to 1
 * @example lostShare(58, 234) // 0.2478...
 */
export const lostShare = (missing, total) => total ? missing / total : 0;

/**
 * Pure function. Which missing blocks a repair has put back when the mend project is pct percent done (floor, in repair order).
 * @param {number[][]} missing - missingBlocks output taken when the damage happened @param {number} pct - 0 to 100 labor done of the mend project
 * @returns {number[][]} the blocks to show restored now (the rest stay missing)
 * @example restoredBlocks([[0, 44, 0, 5], [1, 44, 0, 5], [0, 45, 0, 5], [1, 45, 0, 5]], 50).length // 2 (the two lower blocks)
 */
export const restoredBlocks = (missing, pct) => missing.slice(0, placedAt(missing.length, Math.min(pct, 100)));

/**
 * Query (calls the reader). The command for the sim that matches the real block loss of a building, or null when nothing is missing.
 * @param {number} townId @param {number} buildingId - the sim building id of this lot @returns {{kind: string, town: number, id: number, lost: number}|null}
 * @example damageCommand(0, 7, town, lot, "house", blockAt) // {kind: "damage_building", town: 0, id: 7, lost: 0.25}
 */
export function damageCommand(townId, buildingId, town, lot, name, blockAt) {
  const total = modelOf(town, lot, name).blocks.length, missing = missingBlocks(town, lot, name, blockAt).length;
  return missing ? {kind: "damage_building", town: townId, id: buildingId, lost: lostShare(missing, total)} : null;
}
