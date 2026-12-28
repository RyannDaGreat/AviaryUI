/**
 * The geometry of the Spore Maze (spore_maze.js), as pure functions of the seed and a position, so every window of the world draws the same maze (decorate.js slab independence).
 *
 *  - The grid: square cells every PITCH blocks (PASSAGE blocks of floor and one block of wall), a disc of RADIUS cells round the heart. The walls are hedges of fungus, WALL_H high.
 *  - The maze: a randomised depth-first search from the entrance (long winding passages, many dead ends), then a few walls opened for loops. The search is built once per lens (`buildMaze`).
 *  - The court: the middle COURT cells on a side are one open room. It holds the Old Cap: a hollow stalk with four doorways, a chamber with the prize chest inside, and a glowing cap over it that
 *    stands above the hedges, so the maze shows from across the hall. One door joins the court to the maze, at the ring cell farthest from the entrance by the shortest way.
 *  - The entrance: one gap in the outer wall, with a lintel over it.
 *
 * A position is an integer offset (u, v) of a block from the heart's block (u east, v south), `gy` the height over the floor (0 is the first air cell). Cell (i, j) holds u in 4i - 2 .. 4i + 1
 * (so cell (0, 0) is centred on the heart): a = u - (4i - 2) is 0 on the cell's west wall line and 1 to 3 on its floor; b is the same for v (b = 0 is the north wall line).
 */
import {hash3, rng} from "../../noise.js";

/** Blocks from one wall line to the next, and floor blocks between two (the wall is one block). */
export const PITCH = 4, PASSAGE = PITCH - 1;
/** Cells from the middle cell to the edge of the disc (the grid is 2 RADIUS + 1 cells wide), and cells from the middle to the edge of the court (the court is 2 COURT + 1 cells wide). */
export const RADIUS = 16, COURT = 2;
/** Height (blocks) of the hedges, of the gate's lintel (the row over the entrance gap), and of the air under the roof. */
export const WALL_H = 6, GATE_H = 5, HALL_H = 17;
/** Share of the walls between two ordinary cells that are opened after the search (loops, so the maze is not a pure tree). */
const LOOP_SHARE = 0.06;
/** Share of dead ends that hold a cache, and of hedge posts that carry a lamp on top. */
export const CACHE_SHARE = 0.22, LAMP_SHARE = 0.14;
/** Hash salts: the search, the loops, the caches, the lamps. */
const SALT = {maze: 9801, loop: 9802, cache: 9803, lamp: 9804};

/** Cell kinds a geometry function answers (small integers). */
export const CELL = {none: 0, hedge: 1, lintel: 2, lamp: 3, stem: 4, capLow: 5, capMid: 6, capTop: 7, gill: 8, chest: 9, lantern: 10};

/** The Old Cap: the stalk's outer and inner radius, its height (rows of stem), the door's half width and height, and the cap's radius on each of its four rows (the lowest first). */
export const OLD_CAP = {outer: 5.4, inner: 4.2, height: 11, doorHalf: 1, doorHeight: 4, cap: [9.5, 8, 5.8, 3], chamberGill: 2.6};
/** Where the keeper stands in the chamber (offset from the chest, blocks), and the corners the lanterns stand in. */
export const KEEPER_AT = [2, 2], LANTERN_AT = 3;

const W = 2 * RADIUS + 1;
const idx = (i, j) => (j + RADIUS) * W + (i + RADIUS);
const SIDES = [[-1, 0], [1, 0], [0, -1], [0, 1]]; // west, east, north, south

/**
 * Pure function. The cell index of a block offset, and the offset within the cell.
 *
 * @param {number} t - u or v @returns {{cell: number, at: number}} `at` is 0 on the wall line, 1 to 3 on the floor
 * @example cellOffset(0) // {cell: 0, at: 2}
 * @example cellOffset(-2) // {cell: 0, at: 0}
 * @example cellOffset(2) // {cell: 1, at: 0}
 * @example cellOffset(-3) // {cell: -1, at: 3}
 */
export const cellOffset = t => { const cell = Math.floor((t + 2) / PITCH); return {cell, at: t - (PITCH * cell - 2)}; };

/** Pure function. Whether a cell is inside the maze's disc. @example inDisc(0, 0) // true @example inDisc(16, 0) // true @example inDisc(12, 12) // false */
export const inDisc = (i, j) => i * i + j * j <= RADIUS * RADIUS;
/** Pure function. Whether a cell is one of the court's. @example inCourt(2, -2) // true @example inCourt(3, 0) // false */
export const inCourt = (i, j) => Math.abs(i) <= COURT && Math.abs(j) <= COURT;

/**
 * Query-free search. Builds the maze of a lens: which walls between cells are open, the entrance, the court's door, the depth of each cell (steps from the entrance) and the dead ends.
 *
 * @param {number} seed - the world seed (uint32) @param {number} key - the lens's own number (its middle, hashed)
 * @returns {{east: Uint8Array, south: Uint8Array, entrance: {i: number, j: number, side: number}, door: {i: number, j: number, side: number}, depth: Int16Array, deadEnds: {i: number, j: number, depth: number, cache: boolean}[], solution: number}}
 *   `east[idx(i, j)]` is 1 when the wall between (i, j) and (i + 1, j) is open, `south` likewise toward (i, j + 1); `side` is an index of SIDES; `solution`: steps along the maze from the entrance to the door
 * @example buildMaze(1, 5).deadEnds.length > 40 // true
 * @example const m = buildMaze(1, 5); m.depth[idx(m.entrance.i, m.entrance.j)] // 0
 */
export function buildMaze(seed, key) {
  const random = rng(hash3(seed + SALT.maze, key, 0, 0)), east = new Uint8Array(W * W), south = new Uint8Array(W * W), depth = new Int16Array(W * W).fill(-1);
  const side = Math.floor(random() * SIDES.length), [sx, sz] = SIDES[side], entrance = {i: sx * RADIUS, j: sz * RADIUS, side};
  const seen = new Uint8Array(W * W);
  for (let j = -COURT; j <= COURT; j++) for (let i = -COURT; i <= COURT; i++) {
    seen[idx(i, j)] = 1;
    if (i < COURT) east[idx(i, j)] = 1;
    if (j < COURT) south[idx(i, j)] = 1;
  }
  const link = (i, j, k, l) => { // open the wall between (i, j) and its neighbour (k, l)
    if (k > i) east[idx(i, j)] = 1; else if (k < i) east[idx(k, l)] = 1; else if (l > j) south[idx(i, j)] = 1; else south[idx(k, l)] = 1;
  };
  const stack = [[entrance.i, entrance.j]];
  seen[idx(entrance.i, entrance.j)] = 1; depth[idx(entrance.i, entrance.j)] = 0;
  while (stack.length) {
    const [i, j] = stack[stack.length - 1];
    const next = SIDES.map(([dx, dz]) => [i + dx, j + dz]).filter(([k, l]) => inDisc(k, l) && !seen[idx(k, l)]);
    if (!next.length) { stack.pop(); continue; }
    const [k, l] = next[Math.floor(random() * next.length)];
    link(i, j, k, l); seen[idx(k, l)] = 1; depth[idx(k, l)] = depth[idx(i, j)] + 1; stack.push([k, l]);
  }
  for (let j = -RADIUS; j <= RADIUS; j++) for (let i = -RADIUS; i <= RADIUS; i++) { // the loops
    if (!inDisc(i, j) || inCourt(i, j)) continue;
    if (inDisc(i + 1, j) && !inCourt(i + 1, j) && !east[idx(i, j)] && hash3(seed + SALT.loop, key, i, j) < LOOP_SHARE * 4294967296) east[idx(i, j)] = 1;
    if (inDisc(i, j + 1) && !inCourt(i, j + 1) && !south[idx(i, j)] && hash3(seed + SALT.loop, key + 1, i, j) < LOOP_SHARE * 4294967296) south[idx(i, j)] = 1;
  }
  depth.fill(-1); // the steps from the entrance by the shortest way, loops counted (the search tree gave longer ones)
  const queue = [[entrance.i, entrance.j]];
  depth[idx(entrance.i, entrance.j)] = 0;
  for (let q = 0; q < queue.length; q++) {
    const [i, j] = queue[q];
    for (const [dx, dz] of SIDES) if (inDisc(i + dx, j + dz) && !inCourt(i + dx, j + dz) && depth[idx(i + dx, j + dz)] < 0 && edgeOpenIn(east, south, i, j, dx, dz)) { depth[idx(i + dx, j + dz)] = depth[idx(i, j)] + 1; queue.push([i + dx, j + dz]); }
  }
  let door = null; // the court's door: the ring cell farthest from the entrance by the shortest way
  for (let j = -COURT - 1; j <= COURT + 1; j++) for (let i = -COURT - 1; i <= COURT + 1; i++) {
    if (inCourt(i, j) || !inDisc(i, j) || Math.max(Math.abs(i), Math.abs(j)) !== COURT + 1) continue;
    const toCourt = SIDES.findIndex(([dx, dz]) => inCourt(i + dx, j + dz));
    if (toCourt >= 0 && (!door || depth[idx(i, j)] > depth[idx(door.i, door.j)])) door = {i, j, side: toCourt};
  }
  link(door.i, door.j, door.i + SIDES[door.side][0], door.j + SIDES[door.side][1]);
  const deadEnds = [];
  for (let j = -RADIUS; j <= RADIUS; j++) for (let i = -RADIUS; i <= RADIUS; i++) {
    if (!inDisc(i, j) || inCourt(i, j) || (i === entrance.i && j === entrance.j)) continue;
    const open = SIDES.filter(([dx, dz]) => edgeOpenIn(east, south, i, j, dx, dz)).length;
    if (open === 1) deadEnds.push({i, j, depth: depth[idx(i, j)], cache: hash3(seed + SALT.cache, key, i, j) < CACHE_SHARE * 4294967296});
  }
  return {east, south, entrance, door, depth, deadEnds, solution: depth[idx(door.i, door.j)] + 1};
}

/** Pure function. Whether the wall from cell (i, j) toward (dx, dz) is open in the arrays of buildMaze (false for a step outside the grid). */
const edgeOpenIn = (east, south, i, j, dx, dz) => {
  const k = i + dx, l = j + dz;
  if (Math.abs(k) > RADIUS || Math.abs(l) > RADIUS) return false;
  return dx ? !!east[idx(Math.min(i, k), j)] : !!south[idx(i, Math.min(j, l))];
};

/**
 * Pure function. Whether the wall between cell (i, j) and its neighbour (k, l) is open. Two cells the disc does not hold have no wall between them (the court's cells are open inside),
 * and the entrance's gap is open to the cell outside the disc.
 *
 * @param {object} maze - buildMaze(...) @returns {boolean}
 * @example const m = buildMaze(1, 5); wallOpen(m, 0, 0, 1, 0) // true (inside the court)
 * @example const m = buildMaze(1, 5); wallOpen(m, m.entrance.i, m.entrance.j, m.entrance.i + 100, m.entrance.j) // false (not a neighbour of anything)
 */
export function wallOpen(maze, i, j, k, l) {
  const a = inDisc(i, j), b = inDisc(k, l);
  if (!a && !b) return true;
  if (a && b) return edgeOpenIn(maze.east, maze.south, i, j, k - i, l - j);
  const [ci, cj, oi, oj] = a ? [i, j, k, l] : [k, l, i, j];
  const [dx, dz] = SIDES[maze.entrance.side];
  return ci === maze.entrance.i && cj === maze.entrance.j && oi === ci + dx && oj === cj + dz;
}

/**
 * Pure function. What the hedge walls put in a cell: a hedge up to WALL_H, the lintel over the entrance gap, a lamp on top of some corner posts, else nothing.
 *
 * @param {object} maze - buildMaze(...) @param {number} u @param {number} v - block offsets from the heart @param {number} gy - height over the floor @param {number} roll - a 0..1 roll of the cell (for the lamps)
 * @returns {number} a CELL kind
 * @example const m = buildMaze(1, 5); hedgeCell(m, 0, 0, 0, 0.5) // 0 (the heart is the court)
 * @example const m = buildMaze(1, 5); hedgeCell(m, 200, 3, 0, 0.5) // 0 (outside the disc)
 */
export function hedgeCell(maze, u, v, gy, roll) {
  const {cell: i, at: a} = cellOffset(u), {cell: j, at: b} = cellOffset(v);
  if (gy > WALL_H) return CELL.none;
  if (a !== 0 && b !== 0) return CELL.none;
  let wall;
  if (a === 0 && b === 0) wall = [[i, j], [i - 1, j], [i, j - 1], [i - 1, j - 1]].some(([k, l]) => inDisc(k, l)) && !([[i, j], [i - 1, j], [i, j - 1], [i - 1, j - 1]].every(([k, l]) => inCourt(k, l)));
  else if (a === 0) wall = !wallOpen(maze, i - 1, j, i, j);
  else wall = !wallOpen(maze, i, j - 1, i, j);
  if (!wall) return gy === GATE_H && isGateGap(maze, i, j, a, b) ? CELL.lintel : CELL.none;
  if (gy < WALL_H) return CELL.hedge;
  return a === 0 && b === 0 && roll < LAMP_SHARE ? CELL.lamp : CELL.none;
}

/** Pure function. Whether a wall-line cell (offset a, b within cell (i, j)) lies in the entrance's gap, where the lintel goes: only the entrance's own wall line counts. */
function isGateGap(maze, i, j, a, b) {
  const e = maze.entrance, [dx, dz] = SIDES[e.side], ni = e.i + dx, nj = e.j + dz;
  const west = dx !== 0 && a === 0 && b !== 0 && ((dx > 0 && i === ni && j === nj) || (dx < 0 && i === e.i && j === e.j));
  const north = dz !== 0 && b === 0 && a !== 0 && ((dz > 0 && i === ni && j === nj) || (dz < 0 && i === e.i && j === e.j));
  return west || north;
}

/**
 * Pure function. What the Old Cap puts at an offset from the heart (du, dv blocks) and height over the floor: the hollow stalk with a doorway on each axis, the glowing gills under the cap
 * and inside the chamber's ceiling, the four rows of the cap. A roll in 0..1 thins the gills outside.
 *
 * @param {number} du @param {number} dv @param {number} gy @param {number} roll @returns {number} a CELL kind
 * @example oldCapCell(5, 0, 6, 0.5) // 4 (stem: the stalk's wall away from the doorways)
 * @example oldCapCell(5, 0, 1, 0.5) // 0 (a doorway)
 * @example oldCapCell(0, 0, 11, 0.5) // 5 (the cap over the chamber)
 * @example oldCapCell(0, 0, 14, 0.5) // 7 (the top row of the cap)
 * @example oldCapCell(0, 0, 15, 0.5) // 0 (nothing above the cap)
 */
export function oldCapCell(du, dv, gy, roll) {
  const r = Math.hypot(du, dv), O = OLD_CAP, h = O.height;
  if (gy >= h) {
    const row = gy - h;
    if (row > 3) return CELL.none;
    if (r <= O.cap[row] + 0.5) return row === 0 ? CELL.capLow : row === 3 ? CELL.capTop : CELL.capMid;
    return CELL.none;
  }
  if (gy === h - 1) { // the row of gills under the cap, outside the stalk, and inside the chamber's ceiling
    if (r <= O.inner && r >= O.chamberGill && (Math.abs(du) + Math.abs(dv)) % 2 === 0) return CELL.gill;
    if (r > O.outer && r <= O.cap[0] + 0.5 && roll < 0.55) return CELL.gill;
  }
  if (r <= O.outer && r >= O.inner) {
    const door = (Math.abs(du) <= O.doorHalf || Math.abs(dv) <= O.doorHalf) && gy < O.doorHeight;
    return door ? CELL.none : CELL.stem;
  }
  if (r < O.inner && gy === 0) {
    if (du === 0 && dv === 0) return CELL.chest;
    if (Math.abs(du) === LANTERN_AT && Math.abs(dv) === LANTERN_AT) return CELL.lantern;
  }
  return CELL.none;
}

/**
 * Pure function. Whether a hedge cell (a post or a wall line) is a dead end's cache spot, or in a dead end: the floor block of a cache is its cell's middle.
 *
 * @param {object} maze @param {number} u @param {number} v @returns {boolean} true on the middle floor block of a dead end that holds a cache
 * @example const m = buildMaze(1, 5), d = m.deadEnds.find(e => e.cache); cacheAt(m, 4 * d.i, 4 * d.j) // true
 */
export function cacheAt(maze, u, v) {
  const {cell: i, at: a} = cellOffset(u), {cell: j, at: b} = cellOffset(v);
  return a === 2 && b === 2 && maze.deadEnds.some(d => d.i === i && d.j === j && d.cache);
}

/**
 * Pure function. The ring distance (blocks) from the heart to the farthest hedge: the maze's own radius, for the plan and the tests.
 *
 * @returns {number}
 * @example mazeRadius() // 66
 */
export const mazeRadius = () => PITCH * RADIUS + PITCH / 2 + 1;

export {idx as cellIndex, SIDES};
