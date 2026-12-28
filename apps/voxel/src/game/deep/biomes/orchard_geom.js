/**
 * The geometry of the Ember Orchard (ember_orchard.js): pure functions of the seed that give the cells of its trees and of the fire-keeper's camp. Every list is made of
 * [dx, dy, dz, key] rows with dy = 0 the first air cell over the ground, so any window can take the rows that fall in its own columns (decorate.js slab independence).
 *
 *  - The Mother Tree: one huge burning tree on the flat arena at the middle of a lens. A trunk as thick as a house, a crown of ember leaves wider than a street with flames on top and
 *    fruit under it, four low boughs with leaf balls and fruit you can reach, and roots spread over the ground. It stands over the orchard like a lighthouse.
 *  - The orchard trees: small burning trees on a lattice (one every LATTICE blocks, in rows), a short charred trunk and a round crown with fruit under it and flames on top.
 *  - The camp of the fire-keeper, south of the Mother Tree (a stall, a lamp, the trader and two guards).
 */
import {hash3, rand01} from "../../noise.js";

/** The flat arena round the Mother Tree: radius (blocks), the ease to the wild orchard, floor height under the lens middle, and the open height over the floor (the dome). */
export const ARENA = {r: 14, ease: 12, floor: -5, open: 40};
/** The Mother Tree: trunk radius at the foot and at the top (blocks), trunk height, the crown ellipsoid (radii across and down, middle height), the share of the crown that is hollow inside. */
export const MOTHER = {foot: 2.8, top: 1.3, height: 26, crown: {rx: 12, ry: 6, mid: 26, hollow: 0.62}, roots: 5, rootLength: 6};
/** The low boughs: count, first height, how far they reach (blocks), how far they rise over that, and the radius of the leaf ball at the tip. */
export const BOUGHS = {count: 4, from: 3, reach: 9, rise: 4, ball: 2.4};
/** Chances per crown cell: a hole in the leaves, a flame on a top cell, a fruit under an underside cell. */
const HOLE = 0.1, FLAME_TOP = 0.35, FRUIT_UNDER = 0.1;
/** An orchard tree: the lattice (blocks) and where the first tree stands in a chunk, the chance a lattice point has a tree, trunk height range, crown radii and how far the crown reaches (blocks). */
export const LATTICE = 8, FIRST_TREE = 4, TREE_ODDS = 0.7, TREE_HEIGHT = [5, 7], CROWN = {rx: 2.9, ry: 2.1};
/** Chances per small crown cell: a flame on a top cell, a fruit under an underside cell. */
const SMALL_FLAME = 0.25, SMALL_FRUIT = 0.3;
/** The camp (offsets dx, dz from the Mother Tree's axis; the camp lies south, +z): the lamp post, the counter, the trader, the guards. */
export const CAMP = {post: [4, 8], counter: [[5, 8], [6, 8]], trader: [5, 9], guards: [[3, 9], [7, 9]]};
/** Hash salts: the Mother Tree's cells, orchard sites. */
const SALT = {mother: 9701, site: 9702, tree: 9703, bough: 9704};

/** Pure function. The block key of a cell of leaves, a flame, a fruit or a log: just the string. @example cellKey("log") // "charred_log" */
export const cellKey = kind => ({log: "charred_log", leaf: "ember_leaves", flame: "ember_flame", fruit: "ember_fruit"})[kind];

/** Pure function. Linear blend. @example lerp(2, 4, 0.5) // 3 */
const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Pure function. The cells of an ellipsoid crown of ember leaves: a shell (the middle is hollow when `hollow` > 0), with holes, a flame over about FLAME of the cells whose top is free and a
 * fruit under about FRUIT of the cells whose underside is free. `skip(dx, dy, dz)` says which cells belong to something else (a trunk).
 *
 * @param {{rx: number, ry: number}} e - radii (blocks) across and down @param {number} cy - the crown's middle height @param {number} hollow - inner share of the radius that stays air (0: solid)
 * @param {number} seed @param {number[]} origin - [x, z] of the crown's axis (salts the rolls) @param {{hole: number, flame: number, fruit: number}} odds @param {(dx: number, dy: number, dz: number) => boolean} skip
 * @param {number[]} [at] - [dx, dz] offset of the crown's middle from the tree's axis @returns {[number, number, number, string][]}
 * @example crownCells({rx: 2, ry: 1}, 3, 0, 1, [0, 0], {hole: 0, flame: 0, fruit: 0}, () => false).length > 10 // true (a solid lens of leaves)
 * @example crownCells({rx: 2, ry: 1}, 3, 0, 1, [0, 0], {hole: 0, flame: 0, fruit: 0}, () => false).every(c => c[3] === "ember_leaves") // true
 */
export function crownCells(e, cy, hollow, seed, origin, odds, skip, at = [0, 0]) {
  const inside = (dx, dy, dz) => Math.hypot((dx - at[0]) / e.rx, (dy - cy) / e.ry, (dz - at[1]) / e.rx);
  const reachX = Math.ceil(e.rx), reachY = Math.ceil(e.ry), leaf = new Set(), cells = [];
  const roll = (dx, dy, dz, k) => rand01(hash3(seed + SALT.tree + k, origin[0] + dx, dy, origin[1] + dz));
  for (let dy = Math.floor(cy - reachY); dy <= Math.ceil(cy + reachY); dy++) for (let dz = at[1] - reachX; dz <= at[1] + reachX; dz++) for (let dx = at[0] - reachX; dx <= at[0] + reachX; dx++) {
    const d = inside(dx, dy, dz);
    if (d > 1 || d < hollow || skip(dx, dy, dz) || roll(dx, dy, dz, 0) < odds.hole) continue;
    leaf.add(`${dx},${dy},${dz}`);
  }
  for (const key of leaf) {
    const [dx, dy, dz] = key.split(",").map(Number);
    cells.push([dx, dy, dz, cellKey("leaf")]);
    if (!leaf.has(`${dx},${dy + 1},${dz}`) && roll(dx, dy, dz, 1) < odds.flame) cells.push([dx, dy + 1, dz, cellKey("flame")]);
    if (!leaf.has(`${dx},${dy - 1},${dz}`) && !skip(dx, dy - 1, dz) && roll(dx, dy, dz, 2) < odds.fruit) cells.push([dx, dy - 1, dz, cellKey("fruit")]);
  }
  return cells;
}

/**
 * Pure function. The cells of a trunk: a round column of charred logs, `foot` radius at dy = 0 and `top` at dy = height.
 *
 * @param {number} foot @param {number} top - radii (blocks) @param {number} height - cells @returns {[number, number, number, string][]}
 * @example trunkCells(0.5, 0.5, 3) // [[0, 0, 0, "charred_log"], [0, 1, 0, "charred_log"], [0, 2, 0, "charred_log"], [0, 3, 0, "charred_log"]]
 */
export function trunkCells(foot, top, height) {
  const cells = [], reach = Math.ceil(foot);
  for (let dy = 0; dy <= height; dy++) {
    const r = lerp(foot, top, dy / height);
    for (let dz = -reach; dz <= reach; dz++) for (let dx = -reach; dx <= reach; dx++) if (dx * dx + dz * dz <= r * r + 0.01) cells.push([dx, dy, dz, cellKey("log")]);
  }
  return cells;
}

/** Mother Trees kept (most recent first): a chunk column asks for the same tree 16 x 16 times a second while the player walks past it, and a list is a few thousand rows; a few lenses are in reach at once. */
const MOTHER_KEPT = 4;
const motherCache = [];
/**
 * Near-pure function (keeps a small cache of its results). The cells of the Mother Tree, as [dx, dy, dz, key] from the foot of its axis: trunk, roots, four boughs with leaf balls and fruit, the crown with flames and fruit.
 *
 * @param {number} seed @param {number} x @param {number} z - the axis (world cell)
 * @returns {[number, number, number, string][]}
 * @example motherTree(1, 0, 0).some(c => c[3] === "ember_fruit") // true
 * @example motherTree(1, 0, 0).filter(c => c[1] === 0 && c[3] === "charred_log").length > 20 // true (the foot, the roots)
 * @example Math.max(...motherTree(1, 0, 0).map(c => c[1])) > MOTHER.crown.mid // true (flames over the crown)
 */
export function motherTree(seed, x, z) {
  const key = `${seed},${x},${z}`, have = motherCache.find(e => e.key === key);
  if (have) return have.cells;
  const cells = [...trunkCells(MOTHER.foot, MOTHER.top, MOTHER.height)], trunk = new Set(cells.map(c => `${c[0]},${c[1]},${c[2]}`));
  for (let i = 0; i < MOTHER.roots; i++) {
    const a = (i + rand01(hash3(seed + SALT.mother, x, i, z)) * 0.4) * 2 * Math.PI / MOTHER.roots;
    for (let s = 0; s <= MOTHER.rootLength; s++) {
      const r = MOTHER.foot - 1 + s, height = s < 2 ? 3 : s < 4 ? 2 : 1;
      for (let dy = 0; dy < height; dy++) cells.push([Math.round(r * Math.cos(a)), dy, Math.round(r * Math.sin(a)), cellKey("log")]);
    }
  }
  const skip = (dx, dy, dz) => trunk.has(`${dx},${dy},${dz}`);
  cells.push(...crownCells(MOTHER.crown, MOTHER.crown.mid, MOTHER.crown.hollow, seed, [x, z], {hole: HOLE, flame: FLAME_TOP, fruit: FRUIT_UNDER}, skip));
  for (let i = 0; i < BOUGHS.count; i++) {
    const a = (i + 0.5 + rand01(hash3(seed + SALT.bough, x, i, z)) * 0.3) * 2 * Math.PI / BOUGHS.count;
    let tip = [0, 0, 0];
    for (let s = 0; s <= BOUGHS.reach; s++) {
      tip = [Math.round((MOTHER.top + 1 + s) * Math.cos(a)), BOUGHS.from + Math.round(s * BOUGHS.rise / BOUGHS.reach), Math.round((MOTHER.top + 1 + s) * Math.sin(a))];
      cells.push([...tip, cellKey("log")]);
    }
    const ball = {rx: BOUGHS.ball, ry: BOUGHS.ball};
    cells.push(...crownCells(ball, tip[1] + 1, 0, seed + i, [x + tip[0], z + tip[2]], {hole: 0.15, flame: 0.4, fruit: 0.4}, (dx, dy, dz) => dx === 0 && dy <= tip[1] && dz === 0, [0, 0]).map(([dx, dy, dz, k]) => [dx + tip[0], dy, dz + tip[2], k]));
  }
  const firstWins = [...new Map(cells.map(c => [`${c[0]},${c[1]},${c[2]}`, c]).reverse()).values()].reverse(); // a cell two parts claim (a bough in the crown) keeps the part drawn first
  motherCache.unshift({key, cells: firstWins});
  motherCache.length = Math.min(motherCache.length, MOTHER_KEPT);
  return firstWins;
}

/**
 * Pure function. Whether a lattice point of a chunk has a tree, and its height: a hash of the point.
 *
 * @param {number} seed @param {number} wx @param {number} wz - the trunk's world cell
 * @returns {number} trunk height in cells, or 0 for no tree
 * @example [0, 1, 2, 3, 4, 5].map(i => orchardTreeHeight(7, i * 8 + 4, 4)).some(h => h > 0) // true
 * @example orchardTreeHeight(7, 4, 4) === orchardTreeHeight(7, 4, 4) // true
 */
export function orchardTreeHeight(seed, wx, wz) {
  const r = rand01(hash3(seed + SALT.site, wx, 0, wz));
  return r < TREE_ODDS ? TREE_HEIGHT[0] + Math.floor(r / TREE_ODDS * (TREE_HEIGHT[1] - TREE_HEIGHT[0] + 1)) : 0;
}

/**
 * Pure function. The cells of an orchard tree with its trunk at a world cell, as [dx, dy, dz, key]: a trunk of `height` cells, a round crown on top with fruit under it and flames over it.
 *
 * @param {number} seed @param {number} wx @param {number} wz @param {number} height - trunk height (cells)
 * @returns {[number, number, number, string][]}
 * @example orchardTree(7, 4, 4, 5).filter(c => c[3] === "charred_log").length // 6 (the trunk, dy 0 to 5)
 * @example orchardTree(7, 4, 4, 5).some(c => c[3] === "ember_leaves") // true
 */
export function orchardTree(seed, wx, wz, height) {
  const trunk = trunkCells(0.4, 0.4, height);
  return [...trunk, ...crownCells(CROWN, height + 1, 0, seed, [wx, wz], {hole: 0.06, flame: SMALL_FLAME, fruit: SMALL_FRUIT}, (dx, dy, dz) => dx === 0 && dz === 0 && dy <= height)];
}

/**
 * Pure function. The cells of the keeper's camp as [dx, dy, dz, key] from the Mother Tree's axis: the lamp post (two fences and a paper lantern), the counter (a crate and a barrel), and the spawn points
 * of the trader and the two guards ("spawn:trader", "spawn:guard").
 *
 * @returns {[number, number, number, string][]}
 * @example campCells().filter(c => c[3].startsWith("spawn:")).length // 3
 * @example campCells().find(c => c[3] === "crate")[0] // 5
 */
export function campCells() {
  const [px, pz] = CAMP.post;
  return [[px, 0, pz, "fence"], [px, 1, pz, "fence"], [px, 2, pz, "lantern_paper_red"], [CAMP.counter[0][0], 0, CAMP.counter[0][1], "crate"], [CAMP.counter[1][0], 0, CAMP.counter[1][1], "barrel"],
    [CAMP.trader[0], 0, CAMP.trader[1], "spawn:trader"], ...CAMP.guards.map(([gx, gz]) => [gx, 0, gz, "spawn:guard"])];
}
