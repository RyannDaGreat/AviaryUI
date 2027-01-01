/**
 * Ladders for builders: how a builder gets up to a roof (or any height no walk reaches) the way a player does. He places a ladder on a wall from the ground, climbs it, steps off at the top onto what is built,
 * lays the work from there, walks off the work (a body drops up to DROP_MAX blocks, walk.js) and takes the ladder down from the ground. This file finds where the ladder can stand. Nothing here writes a block.
 *
 * Glossary: top stand = the stand (a point {at: [x, z], y}) the builder works from, up where no ground stand reaches; site = one ladder: a column of cells of air (rungs) against a wall of solid blocks, from the ground
 * to just under the top stand; g = feet level on the ground at the foot (the lowest rung's cell y); c = y of the highest rung's cell; the body at the top of the ladder has feet at c + 1.
 */
import {blocks, FACING_STEP, FACING_NAMES, ID} from "../../blocks.js";
import {HOP_RISE, HOP_MARGIN} from "./walk.js";

/** The item and the block of a ladder that points the way `dir` (the step from the ladder's cell to the wall it hangs on): the ladder faces away from the wall. */
const LADDER_KEY = "ladder";

/**
 * Pure function. The block id of the ladder that hangs on the wall at `dir` from its cell (it points the other way: blocks.js ladder_n .. ladder_w).
 * @param {number[]} dir - [dx, dz] from the ladder's cell to the wall's cell @returns {number}
 * @example ladderId([0, 1]) === ID.ladder_n // true (a wall to the south: the ladder points north)
 */
export function ladderId([dx, dz]) {
  return ID[`ladder_${FACING_NAMES[FACING_STEP.findIndex(([fx, fz]) => fx === -dx && fz === -dz)]}`];
}

/** The item key a ladder block is placed from. */
export const LADDER_ITEM = LADDER_KEY;

/**
 * Pure function. The highest rung's cell y for a top stand at feet level `topY`: the body at the top of the ladder has its feet at c + 1 and steps up at most a hop onto the stand.
 * @param {number} topY - feet level of the top stand @returns {number}
 * @example topRung(48) // 46 (feet at 47, a one block hop onto a stand at 48)
 * @example topRung(48.5) // 47
 */
export const topRung = topY => Math.ceil(topY - HOP_RISE - HOP_MARGIN) - 1;

/**
 * Query (reads blocks). The ladders that can serve a top stand, nearest the stand first: a column (x, z) within `span` cells of the stand, a wall of opaque solid blocks beside every rung, air in every rung's cell and in the two cells
 * over the highest rung (room for the body at the top), and no rung in a cell a block of the work is still to fill (`avoid`). A stand that needs no ladder (the highest rung would be at the ground) gives none.
 * @param {{getBlock: Function}} world @param {{at: number[], y: number}} top - [x, z] cell centre, feet level
 * @param {{span: number, groundAt: (x: number, z: number) => number|null, avoid: Set<string>, sky: (world: object, x: number, y: number, z: number) => boolean}} o - sky: whether a body at feet level y in a cell is in the open air (crew.js skyClear); span: how far from the stand (cells) a ladder is looked for (a cost bound: a search of a square of cells); groundAt: feet level on the ground in a cell, or null
 * @returns {Array<{x: number, z: number, dir: number[], g: number, c: number, id: number, d: number}>}
 * @example ladderSites({getBlock: (x, y, z) => (y < 40 || (x === 5 && y < 48) ? 1 : 0)}, {at: [4.5, 3.5], y: 48}, {span: 2, groundAt: () => 40, avoid: new Set(), sky: () => true})[0] // {x: 4, z: 3, dir: [1, 0], g: 40, c: 46, id: ID.ladder_w, d: 0}
 */
export function ladderSites(world, top, {span, groundAt, avoid, sky}) {
  const out = [], cx = Math.floor(top.at[0]), cz = Math.floor(top.at[1]), c = topRung(top.y), air = (x, y, z) => world.getBlock(x, y, z) === 0;
  for (let dz = -span; dz <= span; dz++) for (let dx = -span; dx <= span; dx++) {
    const x = cx + dx, z = cz + dz, g = groundAt(x, z);
    if (g === null || c < g || !sky(world, x, c + 1, z)) continue; // the top of the ladder is in the open air (never a ladder inside a room)
    for (const dir of FACING_STEP) {
      let ok = air(x, c + 1, z) && air(x, c + 2, z);
      for (let y = g; ok && y <= c; y++) { const wall = blocks[world.getBlock(x + dir[0], y, z + dir[1])]; ok = air(x, y, z) && !avoid.has(`${x},${y},${z}`) && !!wall?.solid && !!wall.opaque; }
      if (ok) out.push({x, z, dir, g, c, id: ladderId(dir), d: Math.hypot(x + 0.5 - top.at[0], z + 0.5 - top.at[1])});
    }
  }
  return out.sort((a, b) => a.d - b.d || a.z - b.z || a.x - b.x);
}
