/**
 * The pure parts of the builders' work on a house or the wall: what a change of design needs done (the blocks that go, the blocks that come, in the order builders can do them), what a
 * partly done change looks like, and how much of it the builders have done by a time. A work is a list of OPS, [x, y, z, id, take]: `take` true = the block `id` is taken out of the cell,
 * else `id` is set into it. A work has a `laid` count: the first `laid` ops are done and nothing else is (works.js keeps the count; every painter honours it).
 *
 * Glossary: design = the map of cells to block ids a painter writes for a lot; change = from one design to another; laid = ops done; builder day = one builder's working day.
 * Every number here is invented, not approved by owner.
 */
import {nearSupportFirst} from "./underway.js";
import {builderShare} from "./roadwork.js";

/** Ops one builder does in a working day on a change of a house (a new house of about four hundred blocks takes the sim about eight labour days: fifty a day; a change is fiddlier). Not approved by owner. */
export const OPS_PER_BUILDER_DAY = 40;
/** Floating point slack when a share of a whole number of ops is rounded down (blocksAllowed in crew.js uses the same). */
const EPSILON = 1e-9;

/** Pure function. "x,y,z" of a cell. @example cellKey(3, 41, -2) // "3,41,-2" */
export const cellKey = (x, y, z) => `${x},${y},${z}`;

/**
 * Pure function. The design a painter writes, as a map: what each cell holds after the painter has run (air cells are left out). Later writes win, as in the world.
 * @param {(put: Function) => void} paint - a painter taking put(x, y, z, id)
 * @returns {Map<string, number>} "x,y,z" -> block id (never 0)
 * @example [...designOf(put => { put(0, 1, 0, 5); put(1, 1, 0, 6); put(1, 1, 0, 0); })] // [["0,1,0", 5]]
 */
export function designOf(paint) {
  const map = new Map();
  paint((x, y, z, id) => { if (id) map.set(cellKey(x, y, z), id); else map.delete(cellKey(x, y, z)); });
  return map;
}

/**
 * Pure function. The ops of a change from one design to another, in the order builders do them: first what goes (the highest first, so nothing is taken from under a block that stays on it),
 * then what comes (the lowest course first, a course from its supported cells inwards: nearSupportFirst). A cell whose block differs is taken out and then set.
 *
 * @param {Map<string, number>} from @param {Map<string, number>} to - designs (designOf)
 * @returns {number[][]} ops [x, y, z, id, take]
 * @example changeOps(new Map([["0,41,0", 5]]), new Map([["0,41,0", 6]])).map(o => o.join()) // ["0,41,0,5,1", "0,41,0,6,0"]
 * @example changeOps(new Map([["0,41,0", 5], ["0,42,0", 5]]), new Map([["0,41,0", 5]])).length // 1
 * @example changeOps(new Map(), new Map([["0,42,0", 5], ["0,41,0", 5]])).map(o => o[1]) // [41, 42]
 */
export function changeOps(from, to) {
  const cellOf = key => key.split(",").map(Number), takes = [], lays = [], standing = new Set();
  for (const [key, id] of from) { if (to.get(key) === id) standing.add(key); else takes.push([...cellOf(key), id, 1]); }
  for (const [key, id] of to) if (from.get(key) !== id) lays.push([...cellOf(key), id, 0]);
  takes.sort((a, b) => b[1] - a[1] || a[2] - b[2] || a[0] - b[0]);
  const ordered = [], levels = [...new Set(lays.map(b => b[1]))].sort((a, b) => a - b);
  for (const y of levels) {
    const level = lays.filter(b => b[1] === y);
    for (const b of nearSupportFirst(level, standing)) { ordered.push(b); standing.add(cellKey(b[0], b[1], b[2])); }
  }
  return [...takes, ...ordered];
}

/**
 * Pure function. The design after the first n ops of a change are done.
 * @param {Map<string, number>} from @param {number[][]} ops @param {number} n
 * @returns {Map<string, number>}
 * @example [...shownAfter(new Map([["0,41,0", 5]]), [[0, 41, 0, 5, 1], [0, 41, 0, 6, 0]], 1)] // []
 * @example [...shownAfter(new Map([["0,41,0", 5]]), [[0, 41, 0, 5, 1], [0, 41, 0, 6, 0]], 2)] // [["0,41,0", 6]]
 */
export function shownAfter(from, ops, n) {
  const shown = new Map(from);
  for (let i = 0; i < n; i++) { const [x, y, z, id, take] = ops[i]; if (take) shown.delete(cellKey(x, y, z)); else shown.set(cellKey(x, y, z), id); }
  return shown;
}

/**
 * Pure function. Whether an op is already true of the world (a bed part the cascade took with its other half, a block the player put back): the cell holds nothing for a take, the block for a set.
 * @param {number[]} op - [x, y, z, id, take] @param {number} cellId - what the world holds there now (-1 when the column is not loaded)
 * @returns {boolean}
 * @example alreadyDone([0, 41, 0, 5, 1], 0) // true
 * @example alreadyDone([0, 41, 0, 5, 0], 5) // true
 * @example alreadyDone([0, 41, 0, 5, 0], -1) // false
 */
export const alreadyDone = (op, cellId) => cellId !== -1 && (op[4] ? cellId === 0 : cellId === op[3]);

/**
 * Pure function. Builder days that have gone by between two clocks, per builder: whole days plus the working share of the partial ones (roadwork.js builderShare: the work and market legs of the day).
 * A jump of any length gives the same number as the same time watched.
 * @param {number} from @param {number} to - clocks in days (the whole numbers are the sim's day changes)
 * @returns {number}
 * @example builderDays(3.0, 5.0) // 2
 * @example builderDays(3.5, 3.5) // 0
 */
export function builderDays(from, to) {
  const cum = c => Math.floor(c) + builderShare(c - Math.floor(c));
  return cum(to) - cum(from);
}

/**
 * Pure function. How many ops the builders have done after a number of builder days of work on a change.
 * @param {number} total - ops of the change @param {number} days - builder days worked
 * @returns {number} 0..total
 * @example opsDone(100, 1) // 40
 * @example opsDone(100, 10) // 100
 * @example opsDone(100, 0) // 0
 */
export const opsDone = (total, days) => Math.min(total, Math.floor(days * OPS_PER_BUILDER_DAY + EPSILON));

/**
 * Command (draws through `put`). A change of design as it stands with the first n ops done: every cell the change touches gets what it holds then (air for a cell whose block is taken and not yet
 * replaced). Cells the change never touches are not written, so what other painters put there (crops, piles) is left alone.
 *
 * @param {Function} put - (x, y, z, id) @param {Map<string, number>} from - the design before the change @param {number[][]} ops @param {number} n - ops done
 * @example const out = []; paintChange((x, y, z, id) => out.push([x, y, z, id].join()), new Map([["0,41,0", 5]]), [[0, 41, 0, 5, 1], [0, 41, 0, 6, 0]], 1); out // ["0,41,0,0"]
 */
export function paintChange(put, from, ops, n) {
  const shown = shownAfter(from, ops, n), cells = new Set(from.keys());
  for (const [x, y, z] of ops) cells.add(cellKey(x, y, z));
  for (const key of cells) { const [x, y, z] = key.split(",").map(Number); put(x, y, z, shown.get(key) ?? 0); }
}
