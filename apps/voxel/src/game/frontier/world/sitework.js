/**
 * The site work of a lot: what villagers must do on the natural ground before a building stands on it (fell what grows there, dig the rise away, fill the dip), as a plain list of block edits.
 * The generator no longer does this for a lot laid while the player watches (paint.js paintLot used to erase everything above the lot and level the ground in one write); the plan hands this list to the builders
 * (build2: digging and filling, fell1: felling) so it becomes visible work. A lot of the year-100 plan is history: its site was cleared long ago (land/terrain.js clearTowns).
 *
 * Glossary: site = the lot's rectangle with its margin (the ring paint.js paintLot clears and levels); level = y of the ground block the building stands on (paint.js levelOf); natural = the ground before any town
 * (a function (x, y, z) -> block id); tree cell = a column whose natural blocks over the ground hold leaves or logs; cover = any other natural block over the ground (flowers, tall grass, snow layers).
 */
import {blocks} from "../../blocks.js";
import {levelOf} from "./paint.js";

/** Blocks over the natural ground searched for trees and cover: the tallest tree there is (land/terrain.js CLEAR_HEIGHT). */
export const SITE_SEARCH_HEIGHT = 16;
/** Pure function. Whether a block id is part of a tree (leaves or a log). @example isTree(0) // false */
const isTree = id => id > 0 && (blocks[id].leaf || (blocks[id].key ?? "").endsWith("_log"));

/**
 * Query (reads the natural ground through the two functions it is given). The edits that make a lot's site ready.
 *
 * @param {{x0: number, z0: number, x1: number, z1: number, y?: number}} lot - a lot of the plan (y = its own level on the varied land, else the flat level)
 * @param {{naturalHeightAt: (x: number, z: number) => number, waterAt: (x: number, z: number) => boolean}} ground - paint.js makeGround result
 * @param {(x: number, y: number, z: number) => number} naturalAt - the block id of the natural ground at a cell (before any town)
 * @returns {{level: number, trees: Array<{x: number, z: number, from: number, to: number}>, cover: Array<{x: number, z: number, from: number, to: number}>, dig: Array<{x: number, z: number, from: number, to: number}>, fill: Array<{x: number, z: number, from: number, to: number}>}}
 *   every entry is a column [x, z] with the inclusive y range [from, to] to remove (trees, cover, dig) or to fill with soil (fill); wet columns are left out (a lot is not built into a lake). Order for the builders: trees, cover, dig, fill.
 * @example lotSiteWork({x0: 0, z0: 0, x1: 0, z1: 0, y: 42}, {naturalHeightAt: () => 44, waterAt: () => false}, () => 0).dig // [{x: -1, z: -1, from: 43, to: 44}, ...] (two blocks of rise above level 42, on each of the 9 columns)
 * @example lotSiteWork({x0: 0, z0: 0, x1: 0, z1: 0, y: 42}, {naturalHeightAt: () => 40, waterAt: () => false}, () => 0).fill[0] // {x: -1, z: -1, from: 41, to: 42}
 */
export function lotSiteWork(lot, ground, naturalAt) {
  const level = levelOf(lot), out = {level, trees: [], cover: [], dig: [], fill: []};
  for (let z = lot.z0 - 1; z <= lot.z1 + 1; z++) for (let x = lot.x0 - 1; x <= lot.x1 + 1; x++) {
    if (ground.waterAt(x, z)) continue;
    const n = ground.naturalHeightAt(x, z);
    let treeTop = null, coverTop = null, firstTree = null, firstCover = null;
    for (let y = n + 1; y <= n + SITE_SEARCH_HEIGHT; y++) {
      const id = naturalAt(x, y, z);
      if (id <= 0) continue;
      if (isTree(id)) { firstTree ??= y; treeTop = y; } else { firstCover ??= y; coverTop = y; }
    }
    if (firstTree !== null) out.trees.push({x, z, from: firstTree, to: treeTop});
    if (firstCover !== null) out.cover.push({x, z, from: firstCover, to: coverTop});
    if (n > level) out.dig.push({x, z, from: level + 1, to: n});
    else if (n < level) out.fill.push({x, z, from: n + 1, to: level});
  }
  return out;
}
