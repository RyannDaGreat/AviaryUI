/**
 * Far terrain builds: from a new layout, sample the levels that moved and mesh the levels that changed. Used by the worker (with the
 * real terrain sampler, sample.js) and by the tests (with made-up land), so both run the same code.
 */
import {holeOf, changedLevels, samePlace} from "./layout.js";
import {buildLevelMesh, coarseAcross, fineAcross, parentsOf} from "./mesh.js";

/**
 * Near-pure function (calls `cellAt`, which may read a terrain generator; returns new arrays). Samples a level's cells (all n x n, the
 * hole too: the finer level's cells read their parents there), reusing the cells of the old grid of the same cell size that overlap it
 * (a level that slides by two cells samples only the new rows).
 *
 * @param {{cell: number, x0: number, z0: number, n: number}} spec
 * @param {object|undefined} old - previous grid of this level
 * @param {(x0: number, z0: number, cell: number) => {top: number, topRGB: number, sideRGB: number, kind: number, shade: number}} cellAt -
 *   the cell [x0, x0 + cell) x [z0, z0 + cell) in world blocks (sample.js `cell`)
 * @returns {{grid: object, samples: number}} grid: spec plus top, topRGB, sideRGB, kind, shade (n * n each, index z * n + x)
 *
 * @example sampleGrid({cell: 2, x0: 0, z0: 0, n: 4}, undefined, (x, z) => ({top: x, topRGB: 0, sideRGB: 0, kind: 0, shade: 1})).grid.top[1] // 2 (cell 1 starts at x 2)
 */
export function sampleGrid(spec, old, cellAt) {
  const {cell, x0, z0, n} = spec, count = n * n;
  const grid = {...spec, top: new Float32Array(count), topRGB: new Uint32Array(count), sideRGB: new Uint32Array(count), kind: new Uint8Array(count), shade: new Float32Array(count)};
  const reuse = old && old.cell === cell ? old : null;
  let samples = 0;
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
    const i = z * n + x, ox = x0 + x - (reuse?.x0 ?? 0), oz = z0 + z - (reuse?.z0 ?? 0);
    if (reuse && ox >= 0 && oz >= 0 && ox < reuse.n && oz < reuse.n) {
      const j = oz * reuse.n + ox;
      grid.top[i] = reuse.top[j]; grid.topRGB[i] = reuse.topRGB[j]; grid.sideRGB[i] = reuse.sideRGB[j]; grid.kind[i] = reuse.kind[j]; grid.shade[i] = reuse.shade[j];
      continue;
    }
    const c = cellAt((x0 + x) * cell, (z0 + z) * cell, cell);
    grid.top[i] = c.top; grid.topRGB[i] = c.topRGB; grid.sideRGB[i] = c.sideRGB; grid.kind[i] = c.kind; grid.shade[i] = c.shade;
    samples++;
  }
  return {grid, samples};
}

/**
 * Near-pure function (calls `cellAt`; does not change its arguments). One build step: the grids of the new layout and the meshes of
 * the levels that changed since `prev`. Grids are sampled coarse first, so a level's parents exist when it is meshed.
 *
 * @param {Array|null} prev - the layout of the last build (null: none, every level is meshed)
 * @param {Array} prevGrids - the grids of that build, by level
 * @param {Array} next - the new layout (layout.js `levelLayout`)
 * @param {(x0: number, z0: number, cell: number) => object} cellAt - see `sampleGrid`
 * @param {() => number} [now] - clock in milliseconds for the timings (performance.now)
 * @returns {{grids: Array, levels: Array<object>}} levels: {level, cell, x0, z0, n, hole, morph, pos, alt, col, pcol, seam, idx, cells, quads, minY, maxY, samples, sampleMs, meshMs}
 *
 * @example // buildStep(null, [], levelLayout(0, 0, 100, 48), sampler.cell).levels.length // 2
 */
export function buildStep(prev, prevGrids, next, cellAt, now = () => performance.now()) {
  const grids = [], timing = [];
  for (let l = next.length - 1; l >= 0; l--) {
    if (samePlace(prev?.[l], next[l]) && prevGrids[l]) { grids[l] = prevGrids[l]; timing[l] = {samples: 0, sampleMs: 0}; continue; }
    const t0 = now(), {grid, samples} = sampleGrid(next[l], prevGrids[l], cellAt);
    grids[l] = grid;
    timing[l] = {samples, sampleMs: now() - t0};
  }
  const levels = [];
  for (const l of changedLevels(prev, next)) {
    const t0 = now(), me = grids[l], coarse = grids[l + 1], fine = grids[l - 1], hole = holeOf(next, l);
    const coarseParents = coarse && grids[l + 2] ? {...coarse, ...parentsOf(coarse, grids[l + 2])} : coarse;
    // walls between levels reach down to the lowest height the other side can show at any blend: normally the finer side is all parent
    // and the coarser side not blended at all there, but a camera that moves on while a build is on its way blends them a little
    const across = (x, z, dx, dz) => {
      const ox = x + dx, oz = z + dz;
      if (ox < 0 || oz < 0 || ox >= me.n || oz >= me.n) return coarse ? Math.min(coarseAcross(me, coarse, x, z, dx, dz), coarseAcross(me, coarseParents, x, z, dx, dz)) : NaN;
      return Math.min(me.top[oz * me.n + ox], fineAcross(me, fine, x, z, dx, dz));
    };
    const mesh = buildLevelMesh(me, coarse ? parentsOf(me, coarse) : me, me.cell, hole, across, next[l].seam);
    levels.push({level: l, cell: me.cell, x0: me.x0, z0: me.z0, n: me.n, hole, morph: next[l].morph, ...mesh, ...timing[l], meshMs: now() - t0});
  }
  return {grids, levels};
}
