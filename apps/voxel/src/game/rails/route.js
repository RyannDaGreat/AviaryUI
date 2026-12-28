/**
 * Track routing: turns a path of cells and the ground under it into a legal rail profile. Every generator that lays track (mine lines,
 * town links, theme parks) goes through here, so no generated track ever steps: it rises at most one block per block of run, and every rise
 * is a slope piece. Pure functions; `lay.js` writes the result into a column.
 *
 * Rules a profile must satisfy (they follow from the pieces in pieces.js): neighbouring cells differ by at most 1; a cell with a higher
 * neighbour is a slope and must be straight; a cell cannot have a higher neighbour on both sides (a valley needs a flat cell between two
 * slopes); a cell that must stay flat (corner, switch, station, booster...) has no higher neighbour.
 */
import {requireInteger} from "../finite.js";
import {DX, DZ, shapeFor, shapeForSwitch} from "./pieces.js";
import {MIN_Y, MAX_Y} from "../constants.js";

/**
 * The heights a track may take when a caller gives no `range`: the whole world, MIN_Y .. MAX_Y - 1 (the engine's own limit; there is no other). It was 1..250 once,
 * which made a mine under a mountain peak (rail floor y 265) throw "no legal track profile" during world generation (minetrack295).
 */
export const DEFAULT_RANGE = [MIN_Y, MAX_Y - 1];

/** The profile may stray this many blocks from the wanted height (the search window), and the cost of one block of rise (it prefers flat track). */
export const WINDOW = 6, RISE_COST = 0.05;

/**
 * Pure function. Direction (0 north, 1 east, 2 south, 3 west) from one cell to a 4-neighbour.
 * @example dirTo([5, 5], [6, 5]) // 1
 * @example dirTo([5, 5], [5, 4]) // 0
 */
export function dirTo(a, b) {
  const d = [0, 1, 2, 3].find(k => DX[k] === b[0] - a[0] && DZ[k] === b[1] - a[1]);
  if (d === undefined) throw new Error(`cells [${a}] and [${b}] are not neighbours`);
  return d;
}

/**
 * Pure function. Whether a cell at height `h` with neighbour heights `a` (before) and `b` (after; undefined at an end) can be a rail piece.
 *
 * @param {number} h
 * @param {number|undefined} a
 * @param {number|undefined} b
 * @param {boolean} straight - the path runs straight through this cell
 * @param {boolean} flat - the cell must be flat (a corner, switch or special piece)
 *
 * @example cellOk(5, 4, 6, true, false) // true (a slope climbing toward b)
 * @example cellOk(5, 6, 6, true, false) // false (a valley)
 * @example cellOk(5, 4, 6, false, false) // false (a curve cannot climb)
 * @example cellOk(5, 4, 5, false, true) // true (flat cell, lower neighbour is a slope facing it)
 */
export function cellOk(h, a, b, straight, flat) {
  const ns = [a, b].filter(n => n !== undefined);
  if (ns.some(n => Math.abs(n - h) > 1)) return false;
  const up = ns.filter(n => n > h).length;
  if (up > 1) return false;
  return !up || (straight && !flat);
}

/**
 * Pure function. Which cells of a path run straight through (previous and next cell on one line). Ends count as straight.
 * @example straightCells([[0, 0], [1, 0], [1, 1]]) // [true, false, true]
 */
export function straightCells(path) {
  return path.map((c, i) => i === 0 || i === path.length - 1 || (path[i + 1][0] - c[0] === c[0] - path[i - 1][0] && path[i + 1][1] - c[1] === c[1] - path[i - 1][1]));
}

/**
 * Pure function. Cheapest legal heights for a path, by dynamic programming over pairs of neighbouring heights.
 * Throws when no legal profile exists (for example two fixed ends that are further apart in height than in run).
 *
 * @param {number[][]} path - [[x, z], ...] cells, each the 4-neighbour of the next
 * @param {object} o
 * @param {number[]} o.target - wanted rail height per cell (the ground height + 1 for a surface line)
 * @param {Map<number, number>} [o.fixed] - cell index -> required height
 * @param {Set<number>} [o.flat] - cell indexes that must be flat
 * @param {number[]} [o.weight] - how much each cell cares about its target (default 1; 0 cells go where the neighbours need)
 * @param {[number, number]} [o.range] - lowest and highest allowed height
 * @returns {number[]} integer heights
 *
 * @example planProfile([[0, 0], [1, 0], [2, 0]], {target: [3, 3, 3], fixed: new Map([[0, 0]])}) // [0, 1, 2] (the climb is at most one block per cell)
 * @example planProfile([[0, 0], [1, 0], [2, 0]], {target: [3, 0, 3], fixed: new Map([[0, 3], [2, 3]])}) // [3, 3, 3] (a valley is not allowed)
 */
export function planProfile(path, o) {
  const {target, fixed = new Map(), range = DEFAULT_RANGE} = o, n = path.length;
  const lo = target.map(Math.round), hi = [...lo]; // the lowest and highest heights a one-per-cell track can have near each cell (so a cliff gets room for its ramp)
  for (let i = 1; i < n; i++) lo[i] = Math.min(lo[i], lo[i - 1] + 1);
  for (let i = n - 2; i >= 0; i--) lo[i] = Math.min(lo[i], lo[i + 1] + 1);
  for (let i = 1; i < n; i++) hi[i] = Math.max(hi[i], hi[i - 1] - 1);
  for (let i = n - 2; i >= 0; i--) hi[i] = Math.max(hi[i], hi[i + 1] - 1);
  const span = (a, b) => { const out = []; for (let h = Math.max(range[0], a); h <= Math.min(range[1], b); h++) out.push(h); return out; };
  const near = i => fixed.has(i) ? [fixed.get(i)] : span(lo[i] - WINDOW, hi[i] + WINDOW);
  const gmin = Math.min(...lo) - WINDOW, gmax = Math.max(...hi) + WINDOW, wide = i => fixed.has(i) ? [fixed.get(i)] : span(gmin, gmax);
  const heights = solveProfile(path, o, near) ?? solveProfile(path, o, wide); // the wide search always has the flat answer unless fixed cells forbid it
  if (!heights) throw new Error(`no legal track profile for a path of ${n} cells from [${path[0]}] to [${path[n - 1]}]`);
  return heights;
}

/** Map key of a pair of heights: the stride is wider than the whole height range, so two different pairs never share a key (hard limit: a collision would merge two states). */
const KEY_STRIDE = 2 * MAX_Y;

/** Pure function. The cheapest profile with the heights of each cell limited to `states(i)`, or null. See `planProfile`. */
function solveProfile(path, {target, flat = new Set(), weight}, states) {
  const n = path.length, straight = straightCells(path), key = (a, h) => a * KEY_STRIDE + h;
  const cost = (i, h) => (weight ? weight[i] : 1) * (h - target[i]) ** 2;
  // layer i holds Map(key(h_{i-1}, h_i) -> {c, from}); the cell i-1 is validated when h_i is chosen
  let layer = new Map(states(0).map(h => [key(0, h), {c: cost(0, h), from: null, a: 0, h}]));
  const layers = [layer];
  for (let i = 1; i < n; i++) {
    const next = new Map(), options = states(i);
    for (const [k, s] of layer) for (const hb of options) {
      if (Math.abs(hb - s.h) > 1) continue;
      const a = i === 1 ? undefined : s.a;
      if (!cellOk(s.h, a, hb, straight[i - 1], flat.has(i - 1))) continue;
      const c = s.c + cost(i, hb) + (hb > s.h ? RISE_COST : 0), nk = key(s.h, hb), old = next.get(nk);
      if (!old || c < old.c) next.set(nk, {c, from: k, a: s.h, h: hb});
    }
    if (!next.size) return null;
    layers.push(next); layer = next;
  }
  let best = null, bestKey = null;
  for (const [k, s] of layer) if (cellOk(s.h, n > 1 ? s.a : undefined, undefined, straight[n - 1], flat.has(n - 1)) && (!best || s.c < best.c)) { best = s; bestKey = k; }
  if (!best) return null;
  const heights = new Array(n);
  for (let i = n - 1; i >= 0; i--) { const s = layers[i].get(bestKey); heights[i] = s.h; bestKey = s.from; }
  return heights;
}

/**
 * Pure function. The piece key of every cell of a routed path.
 *
 * @param {number[][]} path
 * @param {number[]} heights
 * @param {object} [o]
 * @param {Map<number, number>} [o.joins] - cell index -> direction of a side branch (the cell becomes a tee, or a cross when it has one already)
 * @param {Map<number, string>} [o.special] - cell index -> "boost" | "brake" | "station" | "detect" (a straight special piece)
 * @returns {string[]} keys of PIECES
 *
 * @example pieceKeys([[0, 0], [1, 0], [2, 0]], [0, 1, 1]) // ["track_up_e", "track_x", "track_x"]
 * @example pieceKeys([[0, 0], [1, 0], [1, 1]], [2, 2, 1]) // ["track_x", "track_sw", "track_up_n"]
 */
export function pieceKeys(path, heights, {joins = new Map(), special = new Map()} = {}) {
  return path.map((c, i) => {
    const dirs = [];
    if (i > 0) dirs.push(dirTo(c, path[i - 1]));
    if (i < path.length - 1) dirs.push(dirTo(c, path[i + 1]));
    if (joins.has(i)) return shapeForSwitch([...dirs, joins.get(i)], 0);
    const up = dirs.find((d, k) => heights[k === 0 && i > 0 ? i - 1 : i + 1] > heights[i]);
    if (up !== undefined) return shapeFor(dirs, up);
    if (special.has(i)) {
      const axis = dirs[0] % 2 === 0 ? "z" : "x";
      return special.get(i) === "boost" ? `track_boost_${"nesw"[i < path.length - 1 ? dirTo(c, path[i + 1]) : (dirs[0] + 2) % 4]}` : `track_${special.get(i)}_${axis}`;
    }
    return shapeFor(dirs);
  });
}

/**
 * Pure function. A 4-connected cell path through waypoints, in legs along x then z (so it has few corners and long straights, which is
 * where slopes fit; a staircase would have only corners and could not climb).
 *
 * @param {number[][]} points - [[x, z], ...]
 * @example manhattanPath([[0, 0], [3, 2]]) // [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1], [3, 2]]
 * @example manhattanPath([[0, 0], [4, 0], [2, 0]]) // [[0, 0], [1, 0], [2, 0]] (it came back: the loop is dropped)
 * @example manhattanPath([[0, 0], [3, 0], [3, 1], [0, 1]]) // [[0, 0], [0, 1]] (it ran back beside itself: the loop is cut)
 */
export function manhattanPath(points) {
  const path = [points[0].map(Math.round)], seen = new Map([[path[0].join(), 0]]);
  const go = (x, z) => {
    const last = path.length - 1, hits = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => seen.get(`${x + dx},${z + dz}`)).filter(k => k !== undefined && k < last);
    if (hits.length) { // the path came back to a cell it has, or beside one: cut the loop, so no two parts of the track touch
      const k = Math.min(...hits);
      for (const [px, pz] of path.splice(k + 1)) seen.delete(`${px},${pz}`);
      if (path[k][0] === x && path[k][1] === z) return;
    }
    seen.set(`${x},${z}`, path.length); path.push([x, z]);
  };
  for (const [tx, tz] of points.slice(1).map(p => p.map(Math.round))) {
    let [x, z] = path[path.length - 1];
    requireInteger("manhattanPath", x, z, tx, tz); // the loops step by 1 until equal: a NaN or Infinity point is never reached
    while (x !== tx) { x += Math.sign(tx - x); go(x, z); }
    while (z !== tz) { z += Math.sign(tz - z); go(x, z); }
  }
  return path;
}
