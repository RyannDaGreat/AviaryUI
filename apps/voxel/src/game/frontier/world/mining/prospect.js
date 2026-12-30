/**
 * Finding ore. What a miner sees (senseOre), where it digs when it sees none (prospectTarget: branch mining, the way of Minecraft players: a spine with side
 * galleries every few blocks, then a deeper level), and the small sixth sense the owner allowed (leanTo).
 *
 * THE FIND RULE (honest part): a miner knows an ore block only when it is EXPOSED (a face of it touches open air), LIT (the light at that open cell is at least minLight)
 * and in LINE OF SIGHT (the straight line from its eyes to the ore crosses clear cells only (air, ladder, liquid)), within SEE blocks. It never reads a hidden block, never walks straight to hidden ore.
 * THE SIXTH SENSE (named bias, not approved by owner): where a gallery heads, with probability SENSE_P the miner leans toward the nearest ore within SENSE_RANGE (a coarse
 * direction only, along one axis), else it follows the branch pattern. It still has to dig there and see the ore before it counts.
 */
import {DIRS, holds} from "./kinds.js";

/** Pure function. Whether light and sight pass a cell of this kind (air, ladders and liquids do; a liquid is clear and lava glows). @example transparent(1) // false (SOLID) */
const transparent = k => !holds(k);

/** Blocks a miner sees ore at: a torch lights 14 blocks, so what is lit is seen up to 16 (the light range plus two); the light test is what really limits it. Invented. */
export const SEE = 16;
/** Chance a new gallery leans toward the nearest ore, and how far the sixth sense reaches (blocks). Invented, not approved by owner. */
export const SENSE_P = 0.25, SENSE_RANGE = 24;
/** Blocks between side galleries (branch mining: 3 leaves a rib of stone between galleries so every block is seen from one of them), length of a side gallery, and drop between levels. Invented. */
export const SPACING = 3, BRANCH = 8, LEVEL_DROP = 6;
/**
 * Spine cells before a level is finished: the mine stays within this many blocks of its door. This is the "far" of the design: not a technical limit but the village rule that a mine does not run
 * far from home (travel time). 48 is a placeholder until the ore sizing (agents/.scratchpad/dig1/interface.txt: sizing) says how far a town of 50 must dig to find 2,600 lumps in 1,000 years; invented, not approved by owner.
 */
export const SPINE_LEN = 48;
const PER_LEVEL = 3 * Math.ceil(SPINE_LEN / SPACING) + 1;

/**
 * Pure function (given ctx). Ore cells the miner sees from node `from`: exposed, lit, in line of sight, within SEE.
 * @param {object} ctx - moves.js ctx @param {{x: number, y: number, z: number}} from @param {(x: number, y: number, z: number) => boolean} isOre - on the block, by id kind
 * @returns {number[][]} cells [x, y, z], nearest first
 * @example // in a lit gallery with copper ore in the wall two blocks ahead, senseOre(ctx, from, isOre) is [[x, y, z]]
 */
export function senseOre(ctx, from, isOre, radius = SEE) {
  const found = [], eye = [from.x + 0.5, from.y + 1, from.z + 0.5];
  for (let y = from.y - radius; y <= from.y + radius; y++) for (let z = from.z - radius; z <= from.z + radius; z++) for (let x = from.x - radius; x <= from.x + radius; x++) {
    if (!isOre(x, y, z)) continue;
    const d = Math.hypot(x - from.x, y - from.y, z - from.z);
    if (d > radius) continue;
    if (exposedLit(ctx, x, y, z) && lineOpen(ctx, eye, [x, y, z])) found.push([x, y, z, d]);
  }
  return found.sort((a, b) => a[3] - b[3]).map(c => c.slice(0, 3));
}

/** Pure function (given ctx). Whether a face of the block at (x, y, z) touches an open cell that is lit. */
function exposedLit(ctx, x, y, z) {
  return [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].some(([dx, dy, dz]) => transparent(ctx.kindAt(x + dx, y + dy, z + dz)) && ctx.light(x + dx, y + dy, z + dz) >= ctx.minLight);
}

/** Pure function (given ctx). Whether the segment from `eye` to the centre of the target cell crosses clear cells only (air, ladder, liquid) (sampled every quarter block; the target cell itself is not tested). */
function lineOpen(ctx, eye, [tx, ty, tz]) {
  const to = [tx + 0.5, ty + 0.5, tz + 0.5], len = Math.hypot(to[0] - eye[0], to[1] - eye[1], to[2] - eye[2]), steps = Math.ceil(len * 4);
  for (let i = 0; i < steps; i++) {
    const t = i / steps, c = [0, 1, 2].map(a => Math.floor(eye[a] + (to[a] - eye[a]) * t));
    if (c[0] === tx && c[1] === ty && c[2] === tz) return true;
    if (!transparent(ctx.kindAt(c[0], c[1], c[2]))) return false;
  }
  return true;
}

/**
 * Pure function. The k-th leg of the branch mining a miner digs when it sees no ore, from a door node. Level L lies L * LEVEL_DROP below the door; a level begins at the foot of the
 * shaft (a free walk, anchor null), then for each spine step i (every SPACING blocks outward in direction `dir`): the spine leg (from the last spine node to this one), the left gallery
 * (from the spine node to its end), the right gallery. A leg is dug in a straight line: the planner may use only nodes on the segment from `anchor` to `to` (see segmentWithin).
 * @param {{x: number, y: number, z: number}} door - node at the mine's mouth @param {number} dir - index into DIRS, the way the spine runs @param {number} k - 0, 1, 2...
 * @returns {{anchor: ?{x: number, y: number, z: number}, to: {x: number, y: number, z: number}}}
 * @example prospectLeg({x: 0, y: 10, z: 0}, 0, 2) // {anchor: {x: 3, y: 10, z: 0}, to: {x: 3, y: 10, z: -8}} (the left gallery at the first spine step)
 */
export function prospectLeg(door, dir, k) {
  const level = Math.floor(k / PER_LEVEL), j = k % PER_LEVEL, y = door.y - level * LEVEL_DROP, [dx, dz] = DIRS[dir], [lx, lz] = [dz, -dx];
  if (j === 0) return {anchor: null, to: {x: door.x, y, z: door.z}};
  const i = Math.floor((j - 1) / 3) + 1, part = (j - 1) % 3, at = n => ({x: door.x + dx * n * SPACING, y, z: door.z + dz * n * SPACING});
  if (part === 0) return {anchor: at(i - 1), to: at(i)};
  const side = part === 1 ? 1 : -1, s = at(i);
  return {anchor: s, to: {x: s.x + lx * side * BRANCH, y, z: s.z + lz * side * BRANCH}};
}

/**
 * Pure function. A node test for the nodes on the straight segment from a to b (same x and z line, y within one block of b: a gallery may step over a ledge).
 * @example segmentWithin({x: 0, y: 5, z: 0}, {x: 3, y: 5, z: 0})({x: 2, y: 5, z: 0}) // true; ({x: 2, y: 5, z: 1}) // false
 */
export const segmentWithin = (a, b) => n => n.x >= Math.min(a.x, b.x) && n.x <= Math.max(a.x, b.x) && n.z >= Math.min(a.z, b.z) && n.z <= Math.max(a.z, b.z) && (a.x === b.x ? n.x === a.x : n.z === a.z) && Math.abs(n.y - b.y) <= 1;

/**
 * Pure function. The spine direction index to take, leaning toward the nearest known ore with probability SENSE_P (rolled by `roll` in [0, 1)): the sign of the largest axis difference
 * to the nearest ore within SENSE_RANGE (horizontally; a vertical lean is ignored, the levels go down on their own). Otherwise `dir` stays.
 * @param {number} dir @param {number} roll @param {{x: number, y: number, z: number}} at @param {number[][]} ores - ore cells the sixth sense knows of
 * @returns {number} index into DIRS
 * @example leanTo(0, 0.1, {x: 0, y: 0, z: 0}, [[0, 0, -10]]) // 3 (DIRS[3] = [0, -1]: toward -z)
 */
export function leanTo(dir, roll, at, ores) {
  if (roll >= SENSE_P || !ores.length) return dir;
  const [ox, , oz] = ores.reduce((a, b) => (Math.hypot(b[0] - at.x, b[2] - at.z) < Math.hypot(a[0] - at.x, a[2] - at.z) ? b : a));
  const ddx = ox - at.x, ddz = oz - at.z;
  if (Math.hypot(ddx, ddz) > SENSE_RANGE || (ddx === 0 && ddz === 0)) return dir;
  return Math.abs(ddx) >= Math.abs(ddz) ? (ddx > 0 ? 0 : 1) : (ddz > 0 ? 2 : 3);
}
