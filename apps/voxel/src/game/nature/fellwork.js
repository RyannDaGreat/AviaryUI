/**
 * Felling as work: what somebody who is clearing ground (a woodcutter, a builder before a house, a farmer before a field) does about trees and other obstacles, planned with the player's own
 * rules (felling.js): trees come down by being cut at their foot with an axe, any other block is broken with the tool that suits it. Pure planning only; the doing goes through the layer that lets
 * villagers use the player's mechanics (breakBlock with a held tool, as Interact.breakAt and Interact.fellAfter), never around it.
 *
 * Glossary: foot = the logs of a tree that stand on the ground (cut all of them and the tree is severed: one for a thin trunk, four for a 2x2 one); job = one thing to clear: {kind: "tree", foot} or
 * {kind: "block", cell}; stand = the cell the one who cuts stands on, on the side opposite the way the tree is to fall.
 * Every number here is invented and not approved by owner.
 */
import {pieceOf, tipLimit, hingeOf, severedTree, QUARTER_TURN} from "./felling.js";

/** The four ways a tree can fall: [dx, dz]. */
const DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Query. The foot of the tree a log belongs to: the logs of its joined set that stand on the ground. Cutting every one of them severs the tree.
 *
 * @param {(x: number, y: number, z: number) => number} get - block id at a cell, -1 when not loaded
 * @param {number[]} log - [x, y, z] of any log of the tree
 * @param {object} rules - from felling.js rulesOf
 * @returns {number[][]} [x, y, z] cells, lowest first; empty when the cell holds no log
 * @example // a trunk of 5 logs on dirt: the foot is its lowest log
 * footOf(get, [0, 3, 0], rules) // [[0, 1, 0]]
 */
export function footOf(get, log, rules) {
  if (!rules.isLog(get(...log))) return [];
  const {logs} = pieceOf(get, log, rules, new Set());
  return logs.filter(([x, y, z]) => rules.isGround(get(x, y - 1, z))).sort((a, b) => a[1] - b[1]);
}

/**
 * Query. The best way for a tree to fall once its foot is cut: of the four compass directions, the one in which the trunk turns farthest before it meets anything (the whole quarter turn
 * in the open). So a woodcutter, or a builder clearing a lot, walks round to the side that drops the tree into the open and not onto a house. Ties go to the first direction tried.
 *
 * @param {(x: number, y: number, z: number) => number} get
 * @param {number[][]} foot - [x, y, z] cells of the foot (footOf); the last one cut is the one that fells it
 * @param {object} rules
 * @param {(x: number, y: number, z: number) => boolean} stops - whether a cell stops a falling log (Felling.stops)
 * @returns {{dir: number[], angle: number, stand: number[]}|{why: string}} dir = [dx, dz] the tree falls to; angle = radians it turns; stand = [x, z] centre of the cell the cutter stands on, one block behind the last foot log; or why the cut would not fell
 * @example // open ground: every direction is free, the first is taken
 * bestFall(get, [[0, 1, 0]], rules, () => false) // {dir: [1, 0], angle: 1.5707963267948966, stand: [-0.5, 0.5]}
 */
export function bestFall(get, foot, rules, stops) {
  const sides = fallSides(get, foot, rules, stops);
  return sides.why ? sides : sides[0];
}

/**
 * Query. Every side a tree can be cut from, best first: the four compass directions the tree can fall to, each with the angle it turns and the cell its cutter stands on (one block behind the last foot log),
 * ordered by the angle, largest first; equal angles keep the order of the directions. A woodcutter whose best side cannot be reached tries the next (the player may fell from any side).
 *
 * @param {(x: number, y: number, z: number) => number} get
 * @param {number[][]} foot - [x, y, z] cells of the foot (footOf)
 * @param {object} rules
 * @param {(x: number, y: number, z: number) => boolean} stops - whether a cell stops a falling log (Felling.stops)
 * @returns {Array<{dir: number[], angle: number, stand: number[]}>|{why: string}} the four sides, best first (see bestFall for the fields); or why the cut would not fell
 * @example // open ground: every direction is free, they keep the order of the directions
 * fallSides(get, [[0, 1, 0]], rules, () => false).map(s => s.dir.join()) // ["1,0", "-1,0", "0,1", "0,-1"]
 */
export function fallSides(get, foot, rules, stops) {
  const cut = foot[foot.length - 1], isFoot = (x, y, z) => foot.some(p => p[0] === x && p[1] === y && p[2] === z);
  const tree = severedTree((x, y, z) => (isFoot(x, y, z) ? 0 : get(x, y, z)), cut, rules);
  if (tree.why) return tree;
  const own = new Set(tree.logs.map(p => p.join(",")));
  return DIRECTIONS.map(dir => {
    const {angle} = tipLimit(tree.logs, hingeOf(cut, dir), dir, (x, y, z) => stops(x, y, z) && !own.has(`${x},${y},${z}`) && !isFoot(x, y, z)); // the foot logs are about to be cut: not in the way
    return {dir, angle, stand: [cut[0] + 0.5 - dir[0], cut[2] + 0.5 - dir[1]]};
  }).sort((p, q) => q.angle - p.angle); // Array sort is stable: ties keep the order of DIRECTIONS
}

/**
 * Query. What stands in the way on a piece of ground, as jobs in the order to do them: each tree once (its foot), then every other block above the floor, highest first (so nothing is left
 * hanging and a pillar comes down from the top). Plants a builder walks through (replaceable blocks) and the ground itself are not obstacles.
 *
 * @param {(x: number, y: number, z: number) => number} get
 * @param {{x0: number, z0: number, x1: number, z1: number, floor: number, top: number}} box - the ground to clear (inclusive cells); `floor` = y of the first cell above the ground; `top` = the highest y looked at
 * @param {object} rules
 * @param {(id: number) => boolean} isPlant - blocks that need no clearing (replaceable plants)
 * @returns {Array<{kind: "tree", foot: number[][]}|{kind: "block", cell: number[]}>}
 * @example // a lot with one tree and one boulder
 * obstaclesIn(get, {x0: 0, z0: 0, x1: 5, z1: 5, floor: 1, top: 20}, rules, () => false) // [{kind: "tree", foot: [[2, 1, 2]]}, {kind: "block", cell: [4, 1, 4]}]
 */
export function obstaclesIn(get, box, rules, isPlant) {
  const jobs = [], seen = new Set(), blocks = [];
  for (let x = box.x0; x <= box.x1; x++) for (let z = box.z0; z <= box.z1; z++) for (let y = box.floor; y <= box.top; y++) {
    const id = get(x, y, z);
    if (id <= 0 || isPlant(id)) continue;
    if (rules.isLog(id) || rules.isLeaf(id)) {
      const key = `${x},${y},${z}`;
      if (seen.has(key)) continue;
      if (rules.isLog(id)) {
        const {logs} = pieceOf(get, [x, y, z], rules, seen), foot = logs.filter(([a, b, c]) => rules.isGround(get(a, b - 1, c))).sort((p, q) => p[1] - q[1]);
        if (foot.length) jobs.push({kind: "tree", foot}); else blocks.push([x, y, z]); // a log joined to no ground (a stray piece): broken like any block
      } else { seen.add(key); blocks.push([x, y, z]); } // a leaf of a tree that stands outside the box or has none: broken like any block
    } else blocks.push([x, y, z]);
  }
  blocks.sort((a, b) => b[1] - a[1]);
  return [...jobs, ...blocks.map(cell => ({kind: "block", cell}))];
}
