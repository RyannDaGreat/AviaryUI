/**
 * What a miner's planner sees in a block: a handful of kinds read from the game's own block table (blocks.js), so the planner agrees with the game about what is
 * solid, what flows and what falls. No DOM, no three.js, runs in node. Every number in the mining/ folder is invented, not approved by owner.
 *
 * Glossary: kind = one of K; cell = [x, y, z] block coordinates; node = {x, y, z}, the cell a miner's FEET are in (the body takes the cell and the one above);
 * support = the cell under the feet; world = {getBlock(x, y, z)} (the game's World, or a block grid in a test).
 */
import {blocks} from "../../../blocks.js";

/** The kinds. SOLID and FALL can be broken (FALL = sand, gravel: falls when what is under it goes); HARD cannot (bedrock). */
export const K = {AIR: 0, SOLID: 1, FALL: 2, WATER: 3, LAVA: 4, LADDER: 5, HARD: 6};

/** The four horizontal steps [dx, dz]. */
export const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Pure function. The kind of a block id. Plants, torches and other things a body walks through are AIR; a ladder or rope is LADDER; unbreakable blocks (hardness < 0 and solid) are HARD.
 * @param {number} id
 * @returns {number} one of K
 * @example kindOfId(0) // K.AIR (also: kindOfId(ID.stone) is K.SOLID, kindOfId(ID.gravel) is K.FALL, kindOfId(ID.lava_8) is K.LAVA)
 */
export function kindOfId(id) {
  if (id === 0) return K.AIR;
  const b = blocks[id];
  if (b.liquid) return b.liquid === "lava" ? K.LAVA : K.WATER;
  if (b.climb && !b.solid) return K.LADDER;
  if (!b.solid) return K.AIR;
  if (b.hardness < 0) return K.HARD;
  return b.fall ? K.FALL : K.SOLID;
}

/** Pure function. Whether a body can be in a cell of this kind. @example passable(K.LADDER) // true; passable(K.WATER) // false (a villager does not swim) */
export const passable = k => k === K.AIR || k === K.LADDER;
/** Pure function. Whether a cell of this kind holds a body up (a ladder does not: it is climbed). @example holds(K.FALL) // true */
export const holds = k => k === K.SOLID || k === K.FALL || k === K.HARD;
/** Pure function. Whether a cell of this kind can be broken by hand (not bedrock, not liquid). @example breakable(K.SOLID) // true */
export const breakable = k => k === K.SOLID || k === K.FALL;
/** Pure function. Whether a cell of this kind is a liquid. @example liquid(K.LAVA) // true */
export const liquid = k => k === K.WATER || k === K.LAVA;

/**
 * Pure function (given the world). A `kindAt(x, y, z)` reading a world through the block table. A cell the world does not hold reads as HARD (the planner never walks into the unknown).
 * @param {{getBlock: Function}} world
 * @returns {(x: number, y: number, z: number) => number}
 * @example kindAtOf({getBlock: () => 1})(0, 0, 0) // K.SOLID
 */
export const kindAtOf = world => (x, y, z) => { const id = world.getBlock(x, y, z); return id == null || id < 0 || id >= blocks.length ? K.HARD : kindOfId(id); };
