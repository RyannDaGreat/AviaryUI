/**
 * A perfect maze (every cell reachable from every other by exactly one route, so it has junctions, dead ends and one way to the goal), as a grid of walls and floor.
 */
import {rng} from "../noise.js";

/** Neighbour steps of a cell: [dx, dz]. */
const STEPS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/**
 * Pure function. A maze of `cols` x `rows` cells by the recursive backtracker (walk to a random unvisited neighbour, back up at a dead end), as a wall grid of
 * (2 cols + 1) x (2 rows + 1) tiles: true is wall, false is floor. Cell (i, j) is the tile (2i + 1, 2j + 1). The same seed gives the same maze.
 *
 * @param {number} cols - cells across (x)
 * @param {number} rows - cells down (z)
 * @param {number} seed
 * @returns {boolean[][]} grid[z][x], true = wall
 *
 * @example mazeGrid(2, 2, 1).map(row => row.map(w => (w ? "#" : ".")).join("")).length // 5
 * @example mazeGrid(3, 3, 7)[0].every(Boolean) // true: the outer wall is closed
 */
export function mazeGrid(cols, rows, seed) {
  const r = rng(seed), grid = Array.from({length: rows * 2 + 1}, () => Array(cols * 2 + 1).fill(true)), seen = new Set(), stack = [[0, 0]];
  grid[1][1] = false; seen.add("0,0");
  while (stack.length) {
    const [i, j] = stack[stack.length - 1];
    const open = STEPS.map(([dx, dz]) => [i + dx, j + dz, dx, dz]).filter(([a, b]) => a >= 0 && b >= 0 && a < cols && b < rows && !seen.has(`${a},${b}`));
    if (!open.length) { stack.pop(); continue; }
    const [a, b, dx, dz] = open[Math.floor(r() * open.length)];
    grid[2 * j + 1 + dz][2 * i + 1 + dx] = false; grid[2 * b + 1][2 * a + 1] = false;
    seen.add(`${a},${b}`); stack.push([a, b]);
  }
  return grid;
}

/**
 * Pure function. The route from tile `from` to tile `to` over the floor tiles of a wall grid (shortest, found by breadth first search), as a list of [x, z] tiles, or null
 * when there is none.
 *
 * @param {boolean[][]} grid - grid[z][x], true = wall
 * @param {number[]} from - [x, z]
 * @param {number[]} to - [x, z]
 * @returns {number[][]|null}
 *
 * @example solveMaze([[true, true, true], [false, false, false], [true, true, true]], [0, 1], [2, 1]).length // 3
 * @example solveMaze([[false, true, false]], [0, 0], [2, 0]) // null
 */
export function solveMaze(grid, from, to) {
  const key = ([x, z]) => `${x},${z}`, came = new Map([[key(from), null]]), queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head];
    if (key(at) === key(to)) { const route = []; for (let t = at; t; t = came.get(key(t))) route.unshift(t); return route; }
    for (const [dx, dz] of STEPS) {
      const next = [at[0] + dx, at[1] + dz];
      if (grid[next[1]]?.[next[0]] === false && !came.has(key(next))) { came.set(key(next), at); queue.push(next); }
    }
  }
  return null;
}

/**
 * Pure function. How many dead ends (floor tiles with exactly one open neighbour) the wall grid has.
 *
 * @example deadEnds([[true, true, true], [false, false, true], [true, true, true]]) // 2: both tiles of a two tile corridor are closed at one end by the walls
 */
export function deadEnds(grid) {
  let n = 0;
  grid.forEach((row, z) => row.forEach((wall, x) => { if (!wall && STEPS.filter(([dx, dz]) => grid[z + dz]?.[x + dx] === false).length === 1) n++; }));
  return n;
}
