/**
 * The beam simulation: integer only. A beam is six colour bins (milli-lumens) travelling along one of ten lookup-table
 * directions. `traceSource` walks it through the voxel grid with a DDA, asks parts what they do to it, and returns polylines
 * (fixed-point vertices, independent of chunks), the light that reached each part, and every cell the result depends on.
 */
import {columnKey} from "../world/columnkey.js";
import {
  BIN_COUNT, BIN_RGB, DIR_DX, DIR_DY, DIR_DZ, DIR_LEN, FADE_PER_BLOCK, FIXED, HALF, MAX_POLYLINES_PER_SOURCE, MAX_STEPS_PER_BEAM,
} from "./constants.js";

/** Cell kinds the grid reports to the tracer. */
export const CELL_UNKNOWN = -1, CELL_CLEAR = 0, CELL_SOLID = 1, CELL_PART = 2;
/** Scale of DDA time: divisible by every direction component up to 16, so crossing times stay exact integers. */
const T_SCALE = 720720;
const AXES = [DIR_DX, DIR_DY, DIR_DZ];
/** Cell coordinate limits of `cellKey` (it must stay below 2^53). */
const KEY_RANGE = 2097152, KEY_SPAN = 4194304, KEY_HEIGHT = 128;

/**
 * Pure function. A number that names a cell; unique for |x|, |z| below two million and 0 <= y < 128.
 *
 * @example cellKey(1, 2, 3) === cellKey(1, 2, 3) // true
 * @example cellKey(1, 2, 3) === cellKey(1, 3, 2) // false
 */
export const cellKey = (x, y, z) => ((x + KEY_RANGE) * KEY_SPAN + (z + KEY_RANGE)) * KEY_HEIGHT + y;

/** Pure function. Inverse of `cellKey`. @example cellFromKey(cellKey(-5, 64, 9)) // [-5, 64, 9] */
export function cellFromKey(key) {
  const y = key % KEY_HEIGHT, rest = (key - y) / KEY_HEIGHT, z = rest % KEY_SPAN;
  return [(rest - z) / KEY_SPAN - KEY_RANGE, y, z - KEY_RANGE];
}

/** Pure function. A fresh all-zero bin array. */
export const newBins = () => new Int32Array(BIN_COUNT);

/** Pure function. Total milli-lumens in a bin array. @example binsTotal(Int32Array.from([1, 2, 3, 0, 0, 0])) // 6 */
export function binsTotal(bins) {
  let sum = 0;
  for (let i = 0; i < BIN_COUNT; i++) sum += bins[i];
  return sum;
}

/** Command. Takes `amount` milli-lumens from every bin (never below zero), in place. @example fadeBins(Int32Array.from([10, 3, 0, 0, 0, 0]), 5) // [5, 0, 0, 0, 0, 0] */
export function fadeBins(bins, amount) {
  for (let i = 0; i < BIN_COUNT; i++) bins[i] = Math.max(0, bins[i] - amount);
  return bins;
}

/**
 * Pure function. Fixed split rounding: the straight beam keeps the extra milli-lumen of an odd bin, the branch gets the
 * floor of half, so nothing is created or lost.
 *
 * @param {Int32Array} bins
 * @returns {[Int32Array, Int32Array]} [straight, branch]
 *
 * @example splitBins(Int32Array.from([5, 4, 0, 0, 0, 1])) // [[3, 2, 0, 0, 0, 1], [2, 2, 0, 0, 0, 0]]
 */
export function splitBins(bins) {
  const straight = newBins(), branch = newBins();
  for (let i = 0; i < BIN_COUNT; i++) { branch[i] = bins[i] >> 1; straight[i] = bins[i] - branch[i]; }
  return [straight, branch];
}

/**
 * Pure function. A colour filter: keeps `keep[0] / keep[1]` of bin `bin` (integer division, rounded down) and nothing else.
 *
 * @example filterBins(Int32Array.from([100, 200, 300, 0, 0, 0]), 1, [9, 10]) // [0, 180, 0, 0, 0, 0]
 */
export function filterBins(bins, bin, keep) {
  const out = newBins();
  out[bin] = Math.floor(bins[bin] * keep[0] / keep[1]);
  return out;
}

/**
 * Pure function (drawing only). Screen colour of a bin mix: the hues add, then scale so the brightest channel is 255.
 *
 * @param {Int32Array} bins
 * @returns {[number, number, number]} [r, g, b] 0..255; black for an empty beam
 *
 * @example binsToRgb(Int32Array.from([5, 0, 0, 0, 0, 0])) // [255, 56, 48]
 * @example binsToRgb(Int32Array.from([1, 1, 1, 1, 1, 1])).every(c => c > 200) // true (white-ish)
 */
export function binsToRgb(bins) {
  const sum = [0, 0, 0];
  for (let i = 0; i < BIN_COUNT; i++) for (let c = 0; c < 3; c++) sum[c] += bins[i] * BIN_RGB[i][c];
  const peak = Math.max(sum[0], sum[1], sum[2]);
  return peak === 0 ? [0, 0, 0] : sum.map(v => Math.round(v * 255 / peak));
}

/**
 * Pure function. Direction a mirror sends a beam. The mirror reflects on the side its `facing` points to; a beam arriving at its
 * back is absorbed (-1); one running along the plane (and any vertical beam) goes on unchanged.
 * Reflection about a plane with normal angle f (in 45 degree units) turns direction d into 2f - d + 4 (mod 8).
 *
 * @param {number} facing - 0..7, the way the reflecting face points
 * @param {number} dir - 0..9, the beam's direction
 * @returns {number} the new direction, or -1 when the beam is absorbed
 *
 * @example mirrorDir(1, 4) // 2 (a beam heading south, mirror faces north-east: it leaves heading east)
 * @example mirrorDir(0, 4) // 0 (head on: straight back)
 * @example mirrorDir(1, 2) // -1 (arrives at the back)
 * @example mirrorDir(0, 2) // 2 (grazing: passes)
 */
export function mirrorDir(facing, dir) {
  if (dir >= 8) return dir;
  const k = (dir - facing + 8) & 7;
  if (k === 7 || k === 0 || k === 1) return -1;
  return (2 * facing - dir + 4) & 7;
}

/**
 * Pure function. Direction a splitter turns its branch. A splitter is two-sided (a half-silvered plane), so it only needs the
 * plane (0..3: normal angles 0, 45, 90 and 135 degrees); the same formula serves both sides. Returns the beam's own direction
 * when it runs along the plane (no branch).
 *
 * @example splitDir(1, 4) // 2
 * @example splitDir(1, 0) // 6 (a beam heading north meets the other side of the same plane and turns west)
 * @example splitDir(0, 2) // 2 (grazing: no branch)
 */
export function splitDir(plane, dir) {
  if (dir >= 8) return dir;
  return (2 * plane - dir + 4) & 7;
}

/**
 * Query. Walks a source's beams through the grid and collects the result.
 *
 * `env` supplies the world: `cellKind(x, y, z)` returns CELL_UNKNOWN, CELL_CLEAR, CELL_SOLID or CELL_PART; `partAt(x, y, z)`
 * returns the part object in a CELL_PART cell; `respond(part, dir, bins)` returns the beams leaving it as `{dir, bins}` items
 * (empty when the part absorbs). The beam always reflects at the centre of a part's cell. Unknown cells pass the beam and are
 * reported, so a later load can retrace.
 *
 * @param {object} env
 * @param {number} sx @param {number} sy @param {number} sz - the source's cell
 * @param {number} dir0 - first direction
 * @param {Int32Array} bins0 - starting bins (copied)
 * @returns {{polylines: Array<{n: number, pts: Int32Array, bi: Int32Array, bo: Int32Array}>, hits: Map<number, {part: object, inBins: Int32Array, out: number}>, cells: Set<number>, unknown: Set<number>}}
 *   polylines: n vertices, `pts` x y z in 1/1024 blocks, `bi` and `bo` the bins arriving at and leaving each vertex (they differ at parts).
 *   hits: per part cell, the bins that arrived and the milli-lumens that left. cells: every cell the beams entered. unknown: column keys (world/columnkey.js) passed through unloaded.
 */
export function traceSource(env, sx, sy, sz, dir0, bins0) {
  const polylines = [], hits = new Map(), cells = new Set(), unknown = new Set();
  const queue = [{x: sx, y: sy, z: sz, dir: dir0, bins: Int32Array.from(bins0)}];
  const tMax = [0, 0, 0], tDelta = [0, 0, 0];
  const centre = c => c * FIXED + HALF;
  while (queue.length && polylines.length < MAX_POLYLINES_PER_SOURCE) {
    const b = queue.pop();
    let {x, y, z, dir, bins} = b;
    const pts = [], bi = [], bo = [];
    const vertex = (px, py, pz, binsIn, binsOut) => { pts.push(px, py, pz); bi.push(...binsIn); bo.push(...binsOut); };
    const startWalk = () => {
      for (let a = 0; a < 3; a++) {
        const d = Math.abs(AXES[a][dir]);
        tDelta[a] = d === 0 ? Infinity : FIXED * T_SCALE / d;
        tMax[a] = d === 0 ? Infinity : HALF * T_SCALE / d;
      }
    };
    vertex(centre(x), centre(y), centre(z), bins, bins);
    startWalk();
    let ended = false;
    for (let steps = 0; steps < MAX_STEPS_PER_BEAM && !ended; steps++) {
      const px = x, py = y, pz = z;
      const t = Math.min(tMax[0], tMax[1], tMax[2]);
      if (tMax[0] === t) { x += DIR_DX[dir]; tMax[0] += tDelta[0]; }
      if (tMax[1] === t) { y += DIR_DY[dir]; tMax[1] += tDelta[1]; }
      if (tMax[2] === t) { z += DIR_DZ[dir]; tMax[2] += tDelta[2]; }
      fadeBins(bins, (FADE_PER_BLOCK * DIR_LEN[dir]) >> 10);
      cells.add(cellKey(x, y, z));
      let kind = env.cellKind(x, y, z);
      if (kind === CELL_UNKNOWN) { unknown.add(columnKey(x >> 4, z >> 4)); kind = CELL_CLEAR; }
      if (kind === CELL_SOLID) { vertex(centre(px) + DIR_DX[dir] * HALF, centre(py) + DIR_DY[dir] * HALF, centre(pz) + DIR_DZ[dir] * HALF, bins, bins); ended = true; break; }
      if (binsTotalIs0(bins)) { vertex(centre(x), centre(y), centre(z), bins, bins); ended = true; break; }
      if (kind !== CELL_PART) continue;
      const part = env.partAt(x, y, z), key = cellKey(x, y, z);
      const outs = env.respond(part, dir, bins);
      let hit = hits.get(key);
      if (!hit) { hit = {part, inBins: newBins(), out: 0}; hits.set(key, hit); }
      for (let i = 0; i < BIN_COUNT; i++) hit.inBins[i] += bins[i];
      for (const o of outs) hit.out += binsTotal(o.bins);
      if (!outs.length || binsTotalIs0(outs[0].bins)) { vertex(centre(x), centre(y), centre(z), bins, bins); ended = true; break; }
      vertex(centre(x), centre(y), centre(z), bins, outs[0].bins);
      for (let i = outs.length - 1; i >= 1; i--) queue.push({x, y, z, dir: outs[i].dir, bins: Int32Array.from(outs[i].bins)});
      dir = outs[0].dir; bins = Int32Array.from(outs[0].bins);
      startWalk();
    }
    if (!ended) vertex(centre(x), centre(y), centre(z), bins, bins);
    polylines.push({n: pts.length / 3, pts: Int32Array.from(pts), bi: Int32Array.from(bi), bo: Int32Array.from(bo)});
  }
  return {polylines, hits, cells, unknown};
}

/** Pure function. Whether every bin is empty. */
function binsTotalIs0(bins) {
  for (let i = 0; i < BIN_COUNT; i++) if (bins[i] > 0) return false;
  return true;
}
