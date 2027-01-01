/**
 * Headings: the tunnels a crew of miners drives off the pit's chamber. Each miner of a pit has a heading of his own (a direction off the chamber's wall, two blocks high, one wide), so a crew works at as many
 * faces as it has men, and no two stand in one cell or take each other's drops. The tunnel is the WORLD's: the next cell to dig is the first one of the heading that is still solid, so what was dug stays dug.
 * Every figure here is invented and not approved by the owner.
 *
 * Glossary: heading = one miner's tunnel; rank = the miner's place in his pit's crew (by person id); lane = the side step of a heading off the middle of the chamber's wall; face = the next solid cell of a heading.
 */
import {LOWER_Y, UPPER_Y} from "./pits.js";
import {blocks} from "../../blocks.js";

/** The four ways off the chamber: east, west, south, north ([dx, dz]). */
export const DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** Side steps off the middle of the chamber's wall: the middle, then one each way (the chamber is 3 wide). A crew over 12 men shares lanes: its headings then run beside each other. */
export const LANES = [0, 1, -1];
/** Blocks from the shaft to the first cell of a heading: the chamber is the 3 x 3 round the shaft, so the wall is at 2. */
export const FIRST_STEP = 2;
/** A loop along a heading ends at the first solid cell; this is the guard against an endless open void (a technical limit, not a rule of the trade). */
const SEARCH_LIMIT = 100000;

/**
 * Pure function. The direction and the lane of the heading of a crew's rank-th miner.
 * @param {number} rank - 0, 1, 2 ... @returns {{dir: number[], lane: number}} dir = [dx, dz]
 * @example headingOf(0) // {dir: [1, 0], lane: 0}
 * @example headingOf(5) // {dir: [-1, 0], lane: 1}
 */
export const headingOf = rank => ({dir: DIRECTIONS[rank % DIRECTIONS.length], lane: LANES[Math.floor(rank / DIRECTIONS.length) % LANES.length]});

/** Blocks of rock a heading keeps over its head: its ceiling is rock, not the dirt the ground's top is made of (the highest rock block of the ground is LOWER_Y, the pit's gallery floor). Invented, not approved by the owner. */
export const CEILING = 1;
/** Lowest floor a heading is driven at (blocks above the world's bottom). Invented, not approved by the owner. */
export const DEEPEST_FLOOR = 2;
/** Blocks a heading drops per block of its length while it goes down to its level (a ramp the body walks down and hops up). Invented, not approved by the owner. */
export const RAMP_DROP = 1;

/**
 * Pure function. Ore cells a vein of the table has on average (a vein has 2 to size + 1 steps).
 * @param {{size: number}} ore @returns {number}
 * @example veinMean({size: 6}) // 4.5
 */
export const veinMean = ore => 2 + (ore.size - 1) / 2;

/**
 * Pure function. The floor y a heading of a mine for the wanted ores is driven at: where the game's ore table gives the most ore cells per level over the three levels of the heading (floor, head, ceiling), the shallowest of equal ones.
 * The table is flat inside each ore's [lo, hi) (a vein starts at a height drawn evenly from it), so copper and iron are equally dense at every rock height and the shallowest rock level wins; silver and gold (lower tables) pull the level down.
 * @param {Array<{key: string, veins: number, size: number, lo: number, hi: number}>} table - the game's ore table (oreveins.js ORES) @param {string[]} wanted - ore keys @returns {number}
 * @example densestFloor([{key: "copper_ore", veins: 9, size: 6, lo: 6, hi: 70}], ["copper_ore"]) // 34
 * @example densestFloor([{key: "gold_ore", veins: 1, size: 3, lo: 3, hi: 24}], ["gold_ore"]) // 21
 */
export function densestFloor(table, wanted) {
  const perLevel = y => table.filter(o => wanted.includes(o.key) && y >= o.lo && y < o.hi).reduce((s, o) => s + o.veins * veinMean(o) / (o.hi - o.lo), 0);
  const density = f => perLevel(f) + perLevel(f + 1) + perLevel(f + 2);
  let best = LOWER_Y - 1 - CEILING;
  for (let f = best; f >= DEEPEST_FLOOR; f--) if (density(f) > density(best) + 1e-12) best = f;
  return best;
}

/**
 * Pure function. The cells of one block-column of a heading, from the floor up: a level column has two (floor, head); a column that drops from the one before has three (the body steps down into it and needs headroom over the step).
 * @param {number} step - 0 for the first column of the heading @param {number} floor - the level's floor y @returns {number[]} y of each cell
 * @example columnYs(0, 34) // [36, 37]
 * @example columnYs(1, 34) // [35, 36, 37]
 * @example columnYs(5, 34) // [34, 35]
 */
export function columnYs(step, floor) {
  const here = Math.max(floor, LOWER_Y - step * RAMP_DROP), before = step === 0 ? here : Math.max(floor, LOWER_Y - (step - 1) * RAMP_DROP);
  return Array.from({length: before - here + 2}, (_, i) => here + i);
}

/**
 * Pure function. The n-th cell of a heading that goes down to `floor` (the chamber's own level is LOWER_Y) and then runs level: its columns in order, each from its floor up.
 * @param {number[]} origin - [x, z] of the shaft @param {number} rank @param {number} n - 0, 1, 2 ... @param {number} [floor] - the level's floor y, LOWER_Y for a heading off the chamber's level @returns {number[]} [x, y, z]
 * @example headingCell([10, 10], 0, 0) // [12, 36, 10]
 * @example headingCell([10, 10], 0, 3) // [13, 37, 10]
 * @example headingCell([10, 10], 2, 2) // [10, 36, 13]
 * @example headingCell([10, 10], 0, 2, 34) // [13, 37, 10] (the second column drops: dug 37, 36, 35, top down)
 */
export function headingCell(origin, rank, n, floor = LOWER_Y) {
  const {dir, lane} = headingOf(rank), side = [-dir[1], dir[0]];
  let step = 0, left = n;
  for (;; step++) { const ys = columnYs(step, floor), order = ys.length > 2 ? [...ys].reverse() : ys; /* a column that drops is dug from the top down: its lower cell broken first lies diagonally under unbroken stone and its drop falls into a sealed cavity */ if (left < ys.length) { const s = FIRST_STEP + step; return [origin[0] + dir[0] * s + side[0] * lane, order[left], origin[1] + dir[1] * s + side[1] * lane]; } left -= ys.length; }
}

/**
 * Pure function. The first cell of a heading that is solid in the world and not skipped, with its index along the heading.
 * @param {number[]} origin @param {number} rank @param {(x: number, y: number, z: number) => number} get - block id @param {Set<string>} skip - cell keys not to take @param {number} [floor] - the level's floor y
 * @returns {{x: number, y: number, z: number, n: number}|null}
 * @example nextHeadingFace([10, 10], 0, (x, y, z) => (x >= 13 ? 1 : 0), new Set()) // {x: 13, y: 36, z: 10, n: 2}
 */
export function nextHeadingFace(origin, rank, get, skip, floor = LOWER_Y) {
  for (let n = 0; n < SEARCH_LIMIT; n++) {
    const [x, y, z] = headingCell(origin, rank, n, floor);
    if (get(x, y, z) > 0 && !skip.has(`${x},${y},${z}`)) return {x, y, z, n};
  }
  return null;
}

/** Blocks between the columns that branches leave the trunk at: one block of rock stands between two branches, so a branch never breaks into its neighbour and each branch's cells are its own. */
export const BRANCH_PERIOD = 2;

/**
 * Pure function. The trunk step of the first column that runs level at `floor` (two cells high, no ramp): branches leave the trunk from there on.
 * @param {number} floor @returns {number} step, 0 for the first column of the heading
 * @example levelStep(34) // 3
 * @example levelStep(36) // 0
 */
export function levelStep(floor) {
  let step = 0;
  while (Math.max(floor, LOWER_Y - step * RAMP_DROP) !== floor || columnYs(step, floor).length > 2) step++;
  return step;
}

/**
 * Pure function. The n-th cell of tunnel `k` of a miner: tunnel 0 is the trunk (headingCell); tunnel 2j + 1 is branch j to the miner's left, 2j + 2 branch j to his right, leaving the trunk at column FIRST_STEP + levelStep + BRANCH_PERIOD * j
 * and running level at the floor, two cells high (head first, then floor: from the cell before it a body cannot see a floor cell under rock that is still there), one column per two cells.
 * @param {number[]} origin - [x, z] of the shaft @param {number} rank @param {number} k - tunnel @param {number} n - 0, 1, 2 ... @param {number} floor @returns {number[]} [x, y, z]
 * @example tunnelCell([10, 10], 0, 1, 0, 34) // [15, 35, 11] (branch 0, left side: east heading's left is +z)
 * @example tunnelCell([10, 10], 0, 2, 3, 34) // [15, 34, 8] (branch 0, right side, second column, floor)
 * @example tunnelCell([10, 10], 0, 3, 0, 34) // [17, 35, 11] (branch 1 leaves two columns further out)
 */
export function tunnelCell(origin, rank, k, n, floor) {
  if (k === 0) return headingCell(origin, rank, n, floor);
  const {dir, lane} = headingOf(rank), side = [-dir[1], dir[0]], j = (k - 1) >> 1, sign = (k - 1) % 2 === 0 ? 1 : -1;
  const u = FIRST_STEP + levelStep(floor) + BRANCH_PERIOD * j, w = lane + sign * (Math.floor(n / 2) + 1);
  return [origin[0] + dir[0] * u + side[0] * w, floor + 1 - (n % 2), origin[1] + dir[1] * u + side[1] * w];
}

/**
 * Pure function. The first solid cell of tunnel `k`, with its walk distance from the shaft (the blocks along the trunk and across, in blocks). Null when that cell is skipped (a block that was not broken, or would not break): the tunnel ends
 * there, since nothing beyond a solid block can be reached (its drop would fall where nobody stands).
 * @returns {{x: number, y: number, z: number, n: number, distance: number}|null}
 * @example tunnelFace([10, 10], 0, 1, () => 1, new Set(), 34) // {x: 15, y: 35, z: 11, n: 0, distance: 6}
 * @example tunnelFace([10, 10], 0, 1, () => 1, new Set(["15,35,11"]), 34) // null (the branch's first block was skipped)
 */
export function tunnelFace(origin, rank, k, get, skip, floor) {
  for (let n = 0; n < SEARCH_LIMIT; n++) {
    const [x, y, z] = tunnelCell(origin, rank, k, n, floor);
    if (get(x, y, z) > 0) return skip.has(`${x},${y},${z}`) ? null : {x, y, z, n, distance: Math.abs(x - origin[0]) + Math.abs(z - origin[1])};
  }
  return null;
}

/**
 * Pure function. The tunnel a miner works on his next trip: the one whose next face is the shortest walk from the shaft (the walk there and back is shared by the breaks of a trip, so a nearer face is cheaper per block; ties go to the lower number,
 * the trunk first). A branch that has not been started has its first face at its column's distance, so a new branch near the shaft beats the far end of a long tunnel. Not approved by the owner.
 * @returns {{k: number, face: {x: number, y: number, z: number, n: number, distance: number}}|null} null when no tunnel has a face he can reach (all worked out or cut off)
 * @example chooseTunnel([10, 10], 0, () => 1, new Set(), 34).k // 0 (nothing dug: the trunk's first face)
 * @example chooseTunnel([10, 10], 0, (x, y, z) => (z === 10 && x < 40 && y >= 34 ? 0 : 1), new Set(), 34).k // 1 (the trunk is dug 30 columns out: a new branch near the shaft is nearer)
 */
export function chooseTunnel(origin, rank, get, skip, floor) {
  let best = null;
  const trunkEnd = tunnelFace(origin, rank, 0, get, new Set(), floor)?.distance ?? Infinity; // a branch leaves the trunk where the trunk is open: none leaves beyond its first solid block
  for (let k = 0; ; k++) {
    const nearest = k === 0 ? 0 : FIRST_STEP + levelStep(floor) + BRANCH_PERIOD * ((k - 1) >> 1) + 1; // the least distance a face of tunnel k can have (a branch's first cell)
    if (nearest > (best?.face.distance ?? trunkEnd)) return best;
    const face = tunnelFace(origin, rank, k, get, skip, floor);
    if (face && (!best || face.distance < best.face.distance)) best = {k, face};
  }
}

/**
 * Pure function. The ore, of those he remembers and can lift now, that is worth the walk: the one nearest the shaft, when it is no farther from the shaft than the next face of his tunnel (the same walk comparison as chooseTunnel: the
 * walk there and back is shared by the breaks of a trip, so a block no farther than the face costs no more and gives a lump). Null when none is that near. Not approved by the owner.
 * @param {number[]} origin - [x, z] of the shaft @param {Array<{x: number, y: number, z: number}>} ores @param {number} faceDistance - distance of the face he would dig otherwise
 * @returns {{x: number, y: number, z: number}|null}
 * @example nearestWorthwhileOre([10, 10], [{x: 30, y: 35, z: 10}, {x: 18, y: 35, z: 11}], 25) // {x: 18, y: 35, z: 11}
 * @example nearestWorthwhileOre([10, 10], [{x: 30, y: 35, z: 10}], 15) // null (farther than the face)
 */
export function nearestWorthwhileOre(origin, ores, faceDistance) {
  const distance = c => Math.abs(c.x - origin[0]) + Math.abs(c.z - origin[1]);
  return ores.filter(c => distance(c) <= faceDistance).sort((p, q) => distance(p) - distance(q))[0] ?? null;
}

/**
 * Pure function. A person's rank in a crew: his place among the people sharing the pit, ordered by id.
 * @param {number[]} crewIds - ids of everyone working the pit @param {number} id @returns {number}
 * @example crewRank([12, 7, 30], 12) // 1
 */
export const crewRank = (crewIds, id) => [...crewIds].sort((a, b) => a - b).indexOf(id);

/** The block the miners prop a roof with: a plank, placed with the player's place verb. */
export const TIMBER_KEY = "oak_planks";

/**
 * Query (reads the block registry). Whether a block id falls when nothing is under it (sand, gravel): ground that runs.
 * @param {number} id @returns {boolean}
 * @example isLoose(0) // false
 */
export const isLoose = id => id > 0 && !!blocks[id].fall;

/**
 * Pure function. The roof cells of a ring of the chamber: the block over each dug head-level cell of the chamber (not the shaft, which is open to the street).
 * @param {number[][]} dug - [x, y, z] cells a ring opens @param {number[]} origin - [x, z] of the shaft @returns {number[][]} [x, y, z] cells
 * @example roofOver([[11, 37, 10], [10, 37, 10], [11, 36, 10]], [10, 10]) // [[11, 38, 10]]
 */
export const roofOver = (dug, origin) => dug.filter(([x, y, z]) => y === UPPER_Y && !(x === origin[0] && z === origin[1])).map(([x, , z]) => [x, UPPER_Y + 1, z]);
