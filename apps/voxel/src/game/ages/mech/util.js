/**
 * Small helpers the Age machines share: writing blocks even where the column is not loaded, lighting lamps, and a timed step runner.
 */
import {ID} from "../../blocks.js";
import {colIndex} from "../../constants.js";
import {columnKey} from "../../world.js";

/**
 * Command. Sets a block (recorded as an edit, so it saves and reloads). When the column is not loaded the edit is written straight
 * into the edit table, where column generation applies it later.
 *
 * @param {object} world - the World
 * @param {number} x @param {number} y @param {number} z
 * @param {number|string} id - block id or key
 */
export function putBlock(world, x, y, z, id) {
  const block = typeof id === "string" ? ID[id] : id;
  if (block === undefined) throw new Error(`ages: unknown block ${id}`);
  if (world.setBlock(x, y, z, block) !== -1) return;
  const key = columnKey(x >> 4, z >> 4);
  if (!world.edits.has(key)) world.edits.set(key, new Map());
  world.edits.get(key).set(colIndex(x & 15, y, z & 15), block);
}

/** Command. Switches a steam lamp block (off/on) at a position. */
export const setLamp = (world, [x, y, z], on) => putBlock(world, x, y, z, on ? "steam_lamp_on" : "steam_lamp_off");

/**
 * Pure function. Whether a world position is inside a box with margin.
 *
 * @example near([5, 5, 5], [4, 4, 4, 8, 8, 8], 0) // true
 */
export const near = (p, [x0, y0, z0, x1, y1, z1], margin) => p[0] >= x0 - margin && p[0] <= x1 + margin && p[1] >= y0 - margin && p[1] <= y1 + margin && p[2] >= z0 - margin && p[2] <= z1 + margin;
