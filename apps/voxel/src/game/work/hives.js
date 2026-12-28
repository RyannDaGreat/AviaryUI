/**
 * Where the hives are, for crop growth (owner msg 253: bees pollinate). A hive is a Beehive block (placed by the player, saved in the world's edits,
 * found again by sim.js on load) or one of a plowland's (the prop of work/scenes.js adds them while it is near). sim.js asks `growthFactor` when it
 * queues a crop's next stage; with no hive in the world that is one empty-list loop.
 */
import {hiveFactor} from "./rules.js";

/** @type {Map<string, number[]>} "x,z" to [x, z] of every hive known now */
const HIVES = new Map();

/** Command. Remembers a hive at a block position. */
export const addHive = (x, z) => HIVES.set(`${x},${z}`, [x + 0.5, z + 0.5]);
/** Command. Forgets the hive at a block position. */
export const removeHive = (x, z) => HIVES.delete(`${x},${z}`);
/** Command. Forgets every hive (leaving a world). */
export const clearHives = () => HIVES.clear();
/** Query. How many hives are known. */
export const hiveCount = () => HIVES.size;

/**
 * Query. The factor a crop's growth time is multiplied by at a block position: 0.7 near a hive, else 1.
 *
 * @param {number} x @param {number} z
 * @returns {number}
 */
export const growthFactor = (x, z) => HIVES.size ? hiveFactor(x + 0.5, z + 0.5, HIVES.values()) : 1;
