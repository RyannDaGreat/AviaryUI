/**
 * Winding lanes. A lane is a list of 4-connected cells found by a cost search over the ground survey, so it bends round hills and prefers
 * level ground, with seeded waypoints that make it wander. The cells get a height profile that follows the ground by at most one block
 * per cell, and stair blocks where the lane climbs. Planning is pure of (seed, survey); `drawLane` writes the result into a column.
 */
import {requireInteger} from "../../finite.js";
import {hash3} from "../../noise.js";
import {stairId, STEP} from "../kit.js";
import {cellSet} from "./grid.js";
import {groundTo, pickWeighted, SURFACES} from "./pads.js";

/** Cost of one step on flat ground, extra cost per block of height change, and the largest random extra cost per cell (makes lanes wander). */
const STEP_COST = 1, SLOPE_COST = 2.2, WANDER_COST = 0.9;
/** Salt of the wander noise. */
const WANDER_SALT = 7311;
/** A lane's search may stray this far outside the rectangle spanned by its two ends before cells count as blocked. */
const SEARCH_MARGIN = 9;

/**
 * Pure function. A binary min-heap of [priority, value] pairs.
 *
 * @example const h = heap(); h.push(3, "c"); h.push(1, "a"); h.pop() // "a"
 */
export function heap() {
  const a = [];
  return {
    size: () => a.length,
    push(p, v) {
      a.push([p, v]);
      for (let i = a.length - 1; i > 0;) { const j = (i - 1) >> 1; if (a[j][0] <= a[i][0]) break; [a[i], a[j]] = [a[j], a[i]]; i = j; }
    },
    pop() {
      const top = a[0], last = a.pop();
      if (a.length) {
        a[0] = last;
        for (let i = 0; ;) {
          let m = i; const l = 2 * i + 1, r = l + 1;
          if (l < a.length && a[l][0] < a[m][0]) m = l;
          if (r < a.length && a[r][0] < a[m][0]) m = r;
          if (m === i) break;
          [a[i], a[m]] = [a[m], a[i]]; i = m;
        }
      }
      return top[1];
    },
  };
}

/**
 * Query. The cheapest 4-connected path of cells from `a` to `b` over a survey: each step costs more on steep ground and a little random extra,
 * and cells for which `blocked(x, z)` is true cannot be entered (the start and end always can). Falls back to a straight staircase path
 * when the search finds no way (a lane is never missing).
 *
 * @param {object} survey - grids.makeSurvey result (h)
 * @param {number} seed - world seed (wander noise)
 * @param {number[]} a - [x, z] start
 * @param {number[]} b - [x, z] end
 * @param {(x: number, z: number) => boolean} [blocked]
 * @returns {number[][]} cells [[x, z], ...] from a to b
 */
export function routeCells(survey, seed, a, b, blocked = () => false) {
  requireInteger("routeCells", a[0], a[1], b[0], b[1]); // cells are whole numbers; a NaN end makes the path rebuild below walk for ever
  const x0 = Math.min(a[0], b[0]) - SEARCH_MARGIN, x1 = Math.max(a[0], b[0]) + SEARCH_MARGIN, z0 = Math.min(a[1], b[1]) - SEARCH_MARGIN, z1 = Math.max(a[1], b[1]) + SEARCH_MARGIN;
  const w = x1 - x0 + 1, idx = (x, z) => (z - z0) * w + (x - x0);
  const best = new Float32Array(w * (z1 - z0 + 1)).fill(Infinity), from = new Int32Array(best.length).fill(-1);
  const open = heap();
  best[idx(a[0], a[1])] = 0; open.push(0, [a[0], a[1]]);
  while (open.size()) {
    const [x, z] = open.pop();
    if (x === b[0] && z === b[1]) break;
    const g = best[idx(x, z)], hy = survey.h(x, z);
    for (const [dx, dz] of STEP) {
      const nx = x + dx, nz = z + dz;
      if (nx < x0 || nx > x1 || nz < z0 || nz > z1) continue;
      if ((nx !== b[0] || nz !== b[1]) && blocked(nx, nz)) continue;
      const wander = (hash3(seed, nx, nz, WANDER_SALT) & 255) / 255 * WANDER_COST;
      const cost = g + STEP_COST + SLOPE_COST * Math.abs(survey.h(nx, nz) - hy) + wander, i = idx(nx, nz);
      if (cost < best[i]) { best[i] = cost; from[i] = idx(x, z); open.push(cost + Math.abs(b[0] - nx) + Math.abs(b[1] - nz), [nx, nz]); }
    }
  }
  const path = [];
  for (let i = idx(b[0], b[1]); i !== -1 && best[i] !== Infinity; i = from[i]) path.push([x0 + (i % w), z0 + Math.floor(i / w)]);
  if (path.length && path[path.length - 1][0] === a[0] && path[path.length - 1][1] === a[1]) return path.reverse();
  return straightCells(a, b);
}

/**
 * Pure function. A 4-connected staircase path of cells from a to b (x moves first, then z).
 *
 * @example straightCells([0, 0], [2, 1]) // [[0, 0], [1, 0], [2, 0], [2, 1]]
 */
export function straightCells(a, b) {
  requireInteger("straightCells", a[0], a[1], b[0], b[1]); // the loops below step by 1 until x equals the end: a fraction or NaN is never reached
  const out = [[a[0], a[1]]];
  let [x, z] = a;
  while (x !== b[0]) { x += Math.sign(b[0] - x); out.push([x, z]); }
  while (z !== b[1]) { z += Math.sign(b[1] - z); out.push([x, z]); }
  return out;
}

/**
 * Pure function. Heights for a path that follow `target` by at most one block per cell: a forward and a backward pass of clamping.
 *
 * @param {number[]} target - wanted heights along the path
 * @returns {number[]}
 *
 * @example followSteps([10, 10, 14, 14]) // [10, 10, 11, 12]
 */
export function followSteps(target) {
  const y = [...target];
  for (let i = 1; i < y.length; i++) y[i] = Math.max(y[i - 1] - 1, Math.min(y[i - 1] + 1, y[i]));
  for (let i = y.length - 2; i >= 0; i--) y[i] = Math.max(y[i + 1] - 1, Math.min(y[i + 1] + 1, y[i]));
  return y;
}

/**
 * Pure function. The facing (0 n, 1 e, 2 s, 3 w) of a unit step.
 * @example facingOfStep(1, 0) // 1
 */
export const facingOfStep = (dx, dz) => (dx === 1 ? 1 : dx === -1 ? 3 : dz === 1 ? 2 : 0);

/**
 * Query. Plans a lane: a cell path through seeded waypoints, thickened to `width` cells, with a height profile and stair cells.
 *
 * @param {object} survey - makeSurvey result
 * @param {() => number} rnd - seeded random floats
 * @param {number} seed - world seed
 * @param {number[]} a - [x, z] start
 * @param {number[]} b - [x, z] end
 * @param {{width?: number, sway?: number, waypoints?: number, blocked?: Function, stairs?: boolean, into?: object}} [o] - width 1 or 2; sway: the most the
 *   waypoints stray sideways; blocked: cells the lane avoids; stairs: write stair cells on climbs; into: a cell set to add to (cells already in it keep their height)
 * @returns {{cells: number[][], set: object}} cells: the centre path; set: cellSet of {y, stair} (stair: facing index or -1)
 */
export function planLane(survey, rnd, seed, a, b, {width = 2, sway = 6, waypoints = 2, blocked, stairs = true, into = cellSet()} = {}) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len;
  const pts = [a];
  for (let i = 1; i <= waypoints; i++) {
    const t = i / (waypoints + 1), off = (rnd() * 2 - 1) * sway;
    pts.push([Math.round(a[0] + (b[0] - a[0]) * t + nx * off), Math.round(a[1] + (b[1] - a[1]) * t + nz * off)]);
  }
  pts.push(b);
  let cells = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const leg = routeCells(survey, seed, pts[i], pts[i + 1], blocked);
    cells = cells.concat(i ? leg.slice(1) : leg);
  }
  const ys = followSteps(cells.map(([x, z]) => survey.h(x, z)));
  const add = (x, z, y) => { if (!into.has(x, z)) into.set(x, z, {y, stair: -1}); };
  cells.forEach(([x, z], i) => {
    add(x, z, ys[i]);
    if (width > 1 && i + 1 < cells.length) {
      const horizontal = cells[i + 1][0] !== x; // a sideways move gets its second cell on the +z side, a straight one on the +x side
      add(horizontal ? x : x + 1, horizontal ? z + 1 : z, ys[i]);
    }
  });
  if (stairs) markStairs(into, cells, ys);
  return {cells, set: into};
}

/**
 * Command. Adds a short front path to a lane's cell set: cells from a door's step toward the lane, the height moving one block per cell from
 * `y0` toward `yEnd`; cells already in the set keep their height. Stairs are marked where the path climbs.
 *
 * @param {object} set - cellSet of {y, stair}
 * @param {number[][]} cells - the path from the door to the lane
 * @param {number} y0 - height at the door
 * @param {number} yEnd - height of the lane cell the path meets
 */
export function planSteps(set, cells, y0, yEnd) {
  const ys = [];
  let y = y0;
  cells.forEach((c, i) => { if (i) y += Math.sign(yEnd - y); ys.push(y); });
  cells.forEach(([x, z], i) => { if (!set.has(x, z)) set.set(x, z, {y: ys[i], stair: -1}); });
  markStairs(set, cells, ys);
}

/**
 * Command. Marks stair cells where a path climbs one block between neighbours: the higher cell becomes a stair that climbs toward itself from the lower one.
 *
 * @param {object} set - cellSet of {y, stair}
 * @param {number[][]} cells - the path
 * @param {number[]} ys - heights along the path
 */
export function markStairs(set, cells, ys) {
  for (let i = 0; i + 1 < cells.length; i++) {
    const [ax, az] = cells[i], [bx, bz] = cells[i + 1], dy = ys[i + 1] - ys[i];
    if (dy === 1) { const c = set.get(bx, bz); if (c && c.y === ys[i + 1]) c.stair = facingOfStep(bx - ax, bz - az); }
    else if (dy === -1) { const c = set.get(ax, az); if (c && c.y === ys[i]) c.stair = facingOfStep(ax - bx, az - bz); }
  }
}

/**
 * Command. Draws a lane's cells that fall in this column: the ground set to the cell height, a path surface block, stair blocks on climbs.
 *
 * @param {object} b - column builder
 * @param {object} set - cellSet of {y, stair}
 * @param {object} [o] - surface: key of SURFACES (a cell with its own `surface` field overrides it); stairFamily: block family of the stairs (stone_brick); clear: blocks cleared above
 */
export function drawLane(b, set, {surface = "dirt", stairFamily = "stone_brick", clear = 4} = {}) {
  for (const [x, z, c] of set.cells()) {
    if (!b.inside(x, z)) continue;
    const top = c.stair >= 0 ? stairId(stairFamily, c.stair) : pickWeighted(SURFACES[c.surface ?? surface], b.ctx.gen.hashAt(x, c.y, z, 4));
    groundTo(b, x, z, c.y, {top, clear});
  }
}
