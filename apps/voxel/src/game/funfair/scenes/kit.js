/**
 * Shared helpers of the funfair scenes: block names, the block list builder of the moving parts, a train of vehicles on a path, and a maze. A scene is
 * `{draw(F, look, ctx), rides?(R)}`: `draw` writes the standing blocks in a feature frame (frame.js), `rides` says which assemblies move and how (funfair/runtime.js makes them).
 */
import {ID} from "../../blocks.js";
import {PathCar} from "../drive.js";
import {rng} from "../../noise.js";

/** Pure function. A plaster block of a colour key. @example plaster("red") === ID.plaster_red // true */
export const plaster = key => ID[`plaster_${key}`];
/** Pure function. The slab of a plaster colour. @example slab("red") === ID.plaster_red_slab // true */
export const slab = key => ID[`plaster_${key}_slab`];
/** Pure function. The chair block a ride seats a rider on (red, blue, green). @example seat("blue") === ID.chair_cushion_blue // true */
export const seat = colour => ID[`chair_cushion_${colour}`];

/**
 * Command. A block list builder for the cells of an assembly: `put(x, y, z, id)`, `fill(x0, y0, z0, x1, y1, z1, id)` (inclusive corners), `list()` of [x, y, z, id]. Later
 * writes win. Local frame of every vehicle: the nose is -z, the floor layer is y = 0 and the middle of the floor is the middle of cell (0, 0) (pivot [0.5, 0, 0.5]).
 */
export function cells() {
  const map = new Map(), put = (x, y, z, id) => map.set(`${x},${y},${z}`, [x, y, z, id]);
  const fill = (x0, y0, z0, x1, y1, z1, id) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, y, z, id); };
  return {put, fill, list: () => [...map.values()]};
}

/** The pivot of a block list drawn around cell (0, 0): the middle of its floor. */
export const MIDDLE = [0.5, 0, 0.5];

/**
 * Pure function. The assembly specs of a train: `cars` vehicles `gap` blocks apart on a path, each with its own PathCar controller (the first at the front).
 *
 * @param {{frame: object}} R - the ride request: the feature's frame {O, centre, front}
 * @param {{path: object, cycle: object, cars: number, gap: number, make: (k: number) => number[][], kind: string, name: string, seats: "belt"|"free"|null, pivot?: number[], lift?: number}} o
 *   `make(k)`: the block list of car k; `seats`: "belt" holds riders while the train moves, "free" lets them sit and stand any time, null has no seats
 * @returns {object[]} specs {kind, name, cells, controller, pivot, seats, at}
 */
export function trainSpecs(R, {path, cycle, cars, gap, make, kind, name, seats, pivot = MIDDLE, lift = 0}) {
  const {O, centre, front} = R.frame;
  return Array.from({length: cars}, (_, k) => ({
    kind, name, cells: make(k), pivot, seats, at: [O[0] + centre[0] + 0.5 + front * path.u[0], O[1] + path.y[0] + lift, O[2] + centre[1] + 0.5 + path.v[0]],
    controller: new PathCar({path, cycle, offset: k * gap, frame: R.frame, pivot, lift, now: R.now}),
  }));
}

/**
 * Pure function. A maze on a grid of `cols` by `rows` rooms (recursive backtracker: one path between any two rooms), as a wall test over cells of `period` blocks per room
 * (period 3: a corridor two wide, a wall one thick). Cell (u, v) runs from 0 to `width - 1`, 0 to `height - 1`. The entrance is a gap in the bottom (south) wall at room 0
 * and the exit one at the top (north) wall, in the last room.
 *
 * @param {number} cols @param {number} rows @param {() => number} rnd - random numbers in [0, 1) @param {number} [period]
 * @returns {{width: number, height: number, wall: (u: number, v: number) => boolean, cols: number, rows: number}}
 * @example (() => { const m = mazeOf(3, 3, rng(1)); return [m.width, m.height]; })() // [10, 10]
 * @example mazeOf(3, 3, rng(1)).wall(0, 0) // true (a corner post)
 */
export function mazeOf(cols, rows, rnd, period = 3) {
  const width = cols * period + 1, height = rows * period + 1, open = new Set(), seen = new Set(["0,0"]), stack = [[0, 0]];
  while (stack.length) {
    const [c, r] = stack.at(-1), next = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dc, dr]) => [c + dc, r + dr, dc, dr]).filter(([nc, nr]) => nc >= 0 && nr >= 0 && nc < cols && nr < rows && !seen.has(`${nc},${nr}`));
    if (!next.length) { stack.pop(); continue; }
    const [nc, nr, dc, dr] = next[Math.floor(rnd() * next.length)];
    seen.add(`${nc},${nr}`); open.add(`${c},${r}:${dc},${dr}`); open.add(`${nc},${nr}:${-dc},${-dr}`); stack.push([nc, nr]);
  }
  const wall = (u, v) => {
    if (u < 0 || v < 0 || u >= width || v >= height) return false;
    const pu = u % period, pv = v % period;
    if (pu === 0 && pv === 0) return true;
    if (pu === 0) { const c = u / period, r = Math.floor(v / period); return c === 0 || c === cols || !open.has(`${c - 1},${r}:1,0`); }
    if (pv === 0) {
      const r = v / period, c = Math.floor(u / period);
      if (r === 0) return c !== cols - 1; // the exit, in the north wall of the last room
      if (r === rows) return c !== 0; // the entrance, in the south wall of the first room
      return !open.has(`${c},${r - 1}:0,1`);
    }
    return false;
  };
  return {width, height, wall, cols, rows};
}

/** The eight neighbours of a cell as [du, dv]. */
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/**
 * Command. A sealed pool dug into the ground: every cell with `depthOf(u, v) > 0` gets a floor `depth` blocks down and water above it up to the ground's top block (the water's
 * surface is then a tenth of a block under the walk); every cell next to one gets a rim of solid blocks from `maxDepth` down up to the walk, so no water can run out and no cave
 * under the park can drain it.
 *
 * @param {object} F - feature frame @param {(u: number, v: number) => number} depthOf - 0 for dry cells, else the depth in blocks
 * @param {number[]} bounds - [u0, v0, u1, v1] box that holds the pool
 * @param {{lining: (u: number, v: number) => number, rim: (u: number, v: number) => number, maxDepth: number}} o - block ids of the floor and of the rim
 */
export function basin(F, depthOf, [u0, v0, u1, v1], {lining, rim, maxDepth}) {
  for (let v = v0 - 1; v <= v1 + 1; v++) for (let u = u0 - 1; u <= u1 + 1; u++) {
    const d = depthOf(u, v);
    if (d > 0) { F.set(u, -d, v, lining(u, v)); F.fill(u, -d + 1, v, u, 0, v, ID.water_8); }
    else if (AROUND.some(([du, dv]) => depthOf(u + du, v + dv) > 0)) F.fill(u, -maxDepth, v, u, 0, v, rim(u, v));
  }
}

/**
 * Pure function. The depth function of a pool along a path: cells within `half` + 0.5 of the path are `depth` deep, the rest 0 (a channel: a lazy river).
 *
 * @param {object} path - frame.js makePath @param {number} half @param {number} depth @returns {(u: number, v: number) => number}
 */
export function channelDepth(path, half, depth) {
  const cells = new Set(), R = Math.ceil(half + 1);
  for (let k = 0; k < path.n; k += 2) for (let v = Math.round(path.v[k]) - R; v <= Math.round(path.v[k]) + R; v++) for (let u = Math.round(path.u[k]) - R; u <= Math.round(path.u[k]) + R; u++) {
    if (Math.hypot(u - path.u[k], v - path.v[k]) <= half + 0.5) cells.add(`${u},${v}`);
  }
  return (u, v) => cells.has(`${u},${v}`) ? depth : 0;
}

/** Pure function. Points round a circle as [u, y, v] (for a path): `n` points from angle a0 (radians, 0 = +u, a quarter turn = +v) over `sweep` radians, the height changing from y0 to y1. @example circlePoints(0, 0, 1, 1, 1, 0, 0, 2).length // 3 */
export function circlePoints(cu, cv, r, y0, y1, a0, sweep, n) {
  return Array.from({length: n + 1}, (_, i) => { const t = i / n, a = a0 + sweep * t; return [cu + r * Math.cos(a), y0 + (y1 - y0) * t, cv + r * Math.sin(a)]; });
}
