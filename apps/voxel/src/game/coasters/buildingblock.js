/**
 * Which blocks are a building (coasters/fit.js, tunnels.js): the class of a block id, for the great coasters' tunnel lining and posts.
 */
import {blocks} from "../blocks.js";

/** Ground that is not a building: a block with a key like these (the natural rocks, soil, snow and ice) is left alone by the sealing (and counts as no wall). */
const NATURAL_KEY = /^(stone|rubble|deepstone|basalt|chalk|slate|rustrock|mesa_[a-z]+|slagrock|mossstone|bedrock|stalac_[a-z]|stalag_[a-z]|dirt|gravel|sand|clay|mud|snow|ice)$/;
/** A trunk (a tree) is not a building (a village house is planks and brick; the posts of a coaster are logs, but they are never in a wall). */
const TREE_PART = /_log$/;
/** Block shapes that cannot make a wall (a stair or a slab is a half cell, a pane has gaps). */
const NOT_WALL = /stair|slab|fence|pane|door|gate|ladder|torch|lantern|sign|bed|chest|rail|banner|shutter|window|glass/;

/**
 * Pure function. Whether a block is part of a building: solid, not a liquid, not a leaf, and not natural ground, ore or plant.
 * @example isBuildingBlock(ID.oak_planks) // true
 * @example isBuildingBlock(ID.stone) // false
 * @example isBuildingBlock(0) // false
 */
export function isBuildingBlock(id) {
  if (id <= 0) return false;
  const d = blocks[id];
  return d.solid && !d.liquid && !d.leaf && !["nature", "ores", "plants"].includes(d.cat) && !NATURAL_KEY.test(d.key) && !TREE_PART.test(d.key);
}

/** Pure function. Whether a cell holds nothing solid (air or a soft thing such as a plant, a torch or furniture). @example isOpen(0) // true */
export const isOpen = id => id === 0 || (id > 0 && !blocks[id].solid && !blocks[id].liquid);

/**
 * Pure function. Whether a block can be the wall of a lining: a building block that is a full cube and not glass, a door or a half block.
 * @example isWallBlock(ID.stone_brick) // true
 * @example isWallBlock(ID.oak_planks_stair_n) // false
 */
export const isWallBlock = id => isBuildingBlock(id) && (blocks[id].shape ?? "cube") === "cube" && !NOT_WALL.test(blocks[id].key);

