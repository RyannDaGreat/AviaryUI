/**
 * Walking on a grid of cells, for the rooms of a house and of a tavern: a flood from one cell over the cells nobody stands on or has furniture on, and the shortest way between two cells.
 * Cells are [u, v] integer pairs; a walker moves to the four neighbours. Nothing here knows about houses: the caller says which cells are open.
 *
 * Glossary: open = a cell a walker may step on; route = the cells from one cell to another, both included, each a step from the one before.
 */

/** The four neighbours of a cell, as [du, dv]: toward lower v, higher u, higher v, lower u (the facing numbers of homes.js: 0 toward the door, 1 toward +u, 2 toward the back wall, 3 toward -u). */
export const NEIGHBOURS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/** Pure function. The key of a cell, for sets and maps. @example cellKey([2, 3]) // "2,3" */
export const cellKey = ([u, v]) => u + "," + v;

/**
 * Pure function. The shortest route over open cells (breadth first, neighbours tried in NEIGHBOURS order so the answer is always the same). The start and the goal need not be open themselves
 * (a bed, a stool): a walker steps off one and onto the other.
 *
 * @param {(u: number, v: number) => boolean} open - whether a walker may step on a cell
 * @param {number[]} from - [u, v] @param {number[]} to - [u, v]
 * @returns {number[][]|null} cells from `from` to `to` inclusive, or null when there is no way
 * @example routeOver(() => true, [0, 0], [2, 1]).length // 4
 * @example routeOver((u, v) => !(u === 1 && v === 0), [0, 0], [2, 0]).map(c => c.join()).join(" ") // "0,0 0,1 1,1 2,1 2,0"
 * @example routeOver((u, v) => u === 0, [0, 0], [5, 0]) // null
 */
export function routeOver(open, from, to) {
  const goal = cellKey(to), came = new Map([[cellKey(from), null]]), queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i];
    if (cellKey(at) === goal) { const out = []; for (let c = at; c; c = came.get(cellKey(c))) out.push(c); return out.reverse(); }
    for (const [du, dv] of NEIGHBOURS) {
      const next = [at[0] + du, at[1] + dv], key = cellKey(next);
      if (came.has(key) || !(key === goal || open(next[0], next[1]))) continue;
      came.set(key, at); queue.push(next);
    }
  }
  return null;
}

/**
 * Pure function. The set of cells a walker can reach from a start cell over open cells (the start counts whether or not it is open).
 *
 * @param {(u: number, v: number) => boolean} open @param {number[]} from - [u, v]
 * @returns {Set<string>} cell keys (cellKey)
 * @example [...reachable((u, v) => u >= 0 && u < 2 && v === 0, [0, 0])].join(" ") // "0,0 1,0"
 */
export function reachable(open, from) {
  const seen = new Set([cellKey(from)]), queue = [from];
  for (let i = 0; i < queue.length; i++) for (const [du, dv] of NEIGHBOURS) {
    const next = [queue[i][0] + du, queue[i][1] + dv], key = cellKey(next);
    if (seen.has(key) || !open(next[0], next[1])) continue;
    seen.add(key); queue.push(next);
  }
  return seen;
}
