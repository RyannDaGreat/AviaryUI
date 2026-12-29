// Far terrain (src/game/lod/) without a browser: level layout, hysteresis and morph ranges; box-column meshes; no holes and no cracks
// across a whole level stack at any camera position (with every vertex blended toward its parent as the shader does); no popping when
// levels move (the land drawn just before and just after a rebuild, at the same camera, is the same); the column mask; colours; and far
// cells against real generated columns (the generator rules that lod/sample.js mirrors must not drift).
// Run: node tests/lod.mjs
import assert from "node:assert/strict";
import {BASE_CELL, MIN_RING, SNAP_KEEP, snapOrigin, keepOrigin, levelLayout, holeOf, changedLevels, seamBox, seamOf, edgeReach} from "../src/game/lod/layout.js";
import {buildLevelMesh, toSrgbByte, srgbByteToLinear, KIND, morph, oneCell, parentsOf, coarseAcross, centreOut} from "../src/game/lod/mesh.js";
import {buildStep, sampleGrid} from "../src/game/lod/build.js";
import {columnMask, columnLoadedAt, levelCovered, surfaceMeshed, fadeByte, MASK_ON} from "../src/game/lod/mask.js";
import {tileAverage, buildPalette} from "../src/game/lod/palette.js";
import {createSampler, crownOf} from "../src/game/lod/sample.js";
import {layoutReach, FarTerrain} from "../src/game/lod/index.js";
import * as THREE from "three";
import {createTerrain} from "../src/game/terrain.js";
import {paintTileArray, TILE_SIZE} from "../src/game/textures.js";
import {FACE_TILE, BLOCK_COUNT, ID, blocks} from "../src/game/blocks.js";
import {CS} from "../src/game/constants.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

/** Pure function. A repeatable pseudo-random number in [0, 1) from an integer seed. */
const rand = seed => { const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };

/** Pure function. Made-up land at a point: rolling hills, bumps, a sea below y 33. */
const landAt = (x, z) => 44 + 18 * Math.sin(x / 37) + 14 * Math.cos(z / 23) + 6 * rand(Math.floor(x) * 7919 + Math.floor(z));
/** Pure function. A made-up far cell [x0, x0 + cell)^2: the mean of four points, water under 33 (like sample.js `cell`). */
const madeUpCell = (x0, z0, cell) => {
  let h = 0;
  for (const [i, j] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) h += landAt(x0 + i * cell, z0 + j * cell) / 4;
  const g = Math.max(0, Math.min(255, Math.round(h * 3)));
  return h < 33 ? {top: 32.9, topRGB: 0x2050a0, sideRGB: 0x2050a0, kind: KIND.WATER, shade: 1} : {top: h, topRGB: (0x40 << 16) | (g << 8) | 0x30, sideRGB: 0x705030, kind: KIND.LAND, shade: 0.9};
};

/**
 * Pure function. What a level stack draws for an eye at (ex, ez): every vertex blended toward its parent like shader.js (morph by the
 * Chebyshev distance), as top quads {x0, z0, x1, z1, corners: [{x, z, y, rgb}]} and walls {axis, line, a, b, bottomA, bottomB, topA, topB}.
 */
function drawn(levels, layout, ex, ez) {
  const tops = [], walls = [];
  for (const lv of levels) {
    const range = layout[lv.level].morph, ox = lv.x0 * lv.cell, oz = lv.z0 * lv.cell;
    const V = v => {
      const x = lv.pos[v * 3] + ox, z = lv.pos[v * 3 + 2] + oz, t = morph(Math.max(Math.abs(x - ex), Math.abs(z - ez)), range);
      const y = lv.pos[v * 3 + 1] * (1 - t) + lv.alt[v] * t, rgb = [0, 1, 2].map(k => lv.col[v * 4 + k] * (1 - t) + lv.pcol[v * 4 + k] * t);
      return {x, z, y, rgb, nx: lv.seam[v * 4], nz: lv.seam[v * 4 + 1]};
    };
    for (let q = 0; q < lv.quads; q++) {
      const c = [0, 1, 2, 3].map(k => V(q * 4 + k));
      if (c[0].nx === 0 && c[0].nz === 0) tops.push({x0: c[0].x, z0: c[0].z, x1: c[2].x, z1: c[2].z, corners: c, level: lv.level});
      else {
        const axis = c[0].nx !== 0 ? "x" : "z", line = axis === "x" ? c[0].x : c[0].z, s = p => (axis === "x" ? p.z : p.x);
        walls.push({axis, line, a: s(c[0]), b: s(c[3]), bottomA: c[0].y, topA: c[1].y, topB: c[2].y, bottomB: c[3].y});
      }
    }
  }
  return {tops, walls};
}

/** Pure function. Height and colour of a top quad at a point inside it (the two triangles (0,1,2), (0,2,3) the GPU draws). */
function topAt(t, x, z) {
  const u = (x - t.x0) / (t.x1 - t.x0), w = (z - t.z0) / (t.z1 - t.z0), [c0, c1, c2, c3] = t.corners;
  // corners: 0 (x0, z0), 1 (x0, z1), 2 (x1, z1), 3 (x1, z0); the diagonal runs 0-2
  const mix = w >= u ? [[c0, 1 - w], [c1, w - u], [c2, u]] : [[c0, 1 - u], [c3, u - w], [c2, w]];
  return {y: mix.reduce((s, [c, k]) => s + c.y * k, 0), rgb: [0, 1, 2].map(i => mix.reduce((s, [c, k]) => s + c.rgb[i] * k, 0))};
}

/**
 * Query (asserts). Rasterises the drawn tops at BASE_CELL over the last level's square: every raster cell covered exactly once (no
 * holes, no overlaps). Then along every raster edge where the tops on its two sides stand at different heights, walls must span the gap
 * (no cracks, inside levels and between them). Returns the raster (height and colour per cell) for comparisons.
 */
function checkStack(levels, layout, ex, ez) {
  const last = layout[layout.length - 1], rx0 = last.x0 * last.cell, rz0 = last.z0 * last.cell, N = last.n * last.cell / BASE_CELL;
  const height = new Float32Array(N * N).fill(NaN), colour = new Float32Array(N * N * 3), edges = new Map(), spans = new Map();
  const {tops, walls} = drawn(levels, layout, ex, ez);
  for (const t of tops) {
    for (let x = t.x0; x < t.x1; x += BASE_CELL) for (let z = t.z0; z < t.z1; z += BASE_CELL) {
      const i = ((z - rz0) / BASE_CELL) * N + (x - rx0) / BASE_CELL;
      assert.ok(Number.isNaN(height[i]), `overlap at ${x},${z} (level ${t.level})`);
      const d = topAt(t, x + BASE_CELL / 2, z + BASE_CELL / 2);
      height[i] = d.y; colour.set(d.rgb, i * 3);
    }
    // heights along the quad's edges, per raster segment (the triangles' outer edges are the quad's edges: linear along them)
    const [c0, c1, c2, c3] = t.corners, lin = (p, q, k) => p.y + (q.y - p.y) * k;
    for (let s = 0; s < t.z1 - t.z0; s += BASE_CELL) { const k = (s + BASE_CELL / 2) / (t.z1 - t.z0); for (const [line, y] of [[t.x0, lin(c0, c1, k)], [t.x1, lin(c3, c2, k)]]) { const key = `x:${line}:${t.z0 + s}`; (edges.get(key) ?? edges.set(key, []).get(key)).push(y); } }
    for (let s = 0; s < t.x1 - t.x0; s += BASE_CELL) { const k = (s + BASE_CELL / 2) / (t.x1 - t.x0); for (const [line, y] of [[t.z0, lin(c0, c3, k)], [t.z1, lin(c1, c2, k)]]) { const key = `z:${line}:${t.x0 + s}`; (edges.get(key) ?? edges.set(key, []).get(key)).push(y); } }
  }
  const holes = height.reduce((n, h) => n + (Number.isNaN(h) ? 1 : 0), 0);
  assert.equal(holes, 0, `${holes} raster cells with no far land`);
  for (const w of walls) {
    const lo = Math.min(w.a, w.b), len = Math.abs(w.b - w.a);
    for (let s = 0; s < len; s += BASE_CELL) {
      const m = lo + s + BASE_CELL / 2, k = (m - w.a) / (w.b - w.a), bottom = w.bottomA + (w.bottomB - w.bottomA) * k, top = w.topA + (w.topB - w.topA) * k;
      if (top <= bottom) continue;
      const key = `${w.axis}:${w.line}:${lo + s}`;
      (spans.get(key) ?? spans.set(key, []).get(key)).push([bottom, top]);
    }
  }
  let steps = 0;
  for (const [key, ys] of edges) {
    if (ys.length !== 2 || Math.abs(ys[0] - ys[1]) < 1e-4) continue;
    steps++;
    const lo = Math.min(...ys), hi = Math.max(...ys), list = (spans.get(key) ?? []).slice().sort((a, b) => a[0] - b[0]);
    let reach = lo;
    for (const [b, t] of list) { if (b > reach + 1e-4) break; reach = Math.max(reach, t); }
    assert.ok(reach >= hi - 1e-4, `crack at ${key}: tops ${lo.toFixed(3)} and ${hi.toFixed(3)}, walls reach ${reach.toFixed(3)}`);
  }
  return {raster: N * N, steps, height, colour, rx0, rz0, N};
}

test("snapping and hysteresis: a level's edge lies on the next coarser grid; it keeps its place within SNAP_KEEP cells", () => {
  for (let e = -300; e <= 300; e += 0.7) for (const cell of [2, 4, 8, 16, 32]) {
    const x0 = snapOrigin(e, cell, 64);
    assert.equal(((x0 % 2) + 2) % 2, 0, "edge on the coarser grid");
    assert.ok(Math.abs((x0 + 32) * cell - e) <= cell, "centre within one cell of the eye");
    const kept = keepOrigin(e + 1.3 * cell, cell, 64, x0);
    assert.ok(Math.abs((kept + 32) * cell - (e + 1.3 * cell)) <= SNAP_KEEP * cell, "kept centre within SNAP_KEEP cells");
  }
  assert.equal(keepOrigin(1.9, 2, 64, -32), -32);
  // back and forth over a snapping line: a fresh snap would move the level every time, hysteresis never
  let x0 = keepOrigin(1.9, 2, 64, undefined), moves = 0;
  for (let k = 0; k < 50; k++) { const nx = keepOrigin(k % 2 ? 2.1 : 1.9, 2, 64, x0); if (nx !== x0) moves++; x0 = nx; }
  assert.equal(moves, 0, "a fresh snap moves the level at 2.0 every time; hysteresis keeps it");
});

test("layout: rings at least MIN_RING wide, the last level reaches the distance, the column level holds the loaded columns, morph ranges nest", () => {
  let layouts = 0;
  for (const distance of [64, 100, 256, 300, 512, 1000, 1024, 2048, 4096, 32768]) for (const cover of [48, 128, 300, 560]) for (let k = 0; k < 20; k++) {
    const ex = (rand(k * 31 + distance) - 0.5) * 20000, ez = (rand(k * 17 + cover) - 0.5) * 20000, layout = levelLayout(ex, ez, distance, cover);
    layouts++;
    layout.forEach((l, i) => {
      assert.equal(l.cell, BASE_CELL * 2 ** i);
      assert.equal(l.n % 4, 0);
      const hole = holeOf(layout, i);
      if (hole) for (const v of hole) assert.ok(v >= MIN_RING && v <= l.n - MIN_RING, `ring too thin: level ${i} hole ${hole} of ${l.n}`);
      if (l.cell === CS && i < layout.length - 1) assert.ok(l.x0 * l.cell <= ex - cover && (l.x0 + l.n) * l.cell >= ex + cover && l.z0 * l.cell <= ez - cover && (l.z0 + l.n) * l.cell >= ez + cover, "column level holds the loaded columns");
      if (i < layout.length - 1) {
        const [m0, m1] = l.morph, edge = Math.min(ex - l.x0 * l.cell, (l.x0 + l.n) * l.cell - ex, ez - l.z0 * l.cell, (l.z0 + l.n) * l.cell - ez);
        assert.ok(m0 < m1 && m1 < edge, `level ${i} is all parent before its edge (${m1} < ${edge})`);
        if (i > 0) { const f = layout[i - 1], fineEdge = Math.max(ex - f.x0 * f.cell, (f.x0 + f.n) * f.cell - ex, ez - f.z0 * f.cell, (f.z0 + f.n) * f.cell - ez); assert.ok(m0 > fineEdge, `level ${i} does not blend at the finer edge`); }
      }
    });
    const last = layout[layout.length - 1];
    assert.ok(last.x0 * last.cell <= ex - distance && (last.x0 + last.n) * last.cell >= ex + distance, `distance ${distance} reached on x`);
    assert.ok(last.z0 * last.cell <= ez - distance && (last.z0 + last.n) * last.cell >= ez + distance, `distance ${distance} reached on z`);
  }
  console.log("  ", layouts, "layouts; levels at 256/512/1024/2048/4096:", [256, 512, 1024, 2048, 4096].map(d => levelLayout(0, 0, d, 144).length).join("/"));
});

test("layout reach: whole steps at or past the wanted reach, kept within 1.5 steps under it", () => {
  assert.equal(layoutReach(600, undefined, 256), 768);
  assert.equal(layoutReach(500, 768, 256), 768);
  assert.equal(layoutReach(380, 768, 256), 512);
  let r, changes = 0;
  for (let k = 0; k < 40; k++) { const nr = layoutReach(512 + (k % 2 ? 3 : -3), r, 256); if (r !== undefined && nr !== r) changes++; r = nr; }
  assert.equal(changes, 1, "hovering at a step boundary rebuilds once (up), then never");
});

test("changed levels: standing still rebuilds nothing, a small step rebuilds level 0 and the hole of level 1, the seam follows the loaded square", () => {
  const a = levelLayout(0, 0, 512, 128);
  assert.deepEqual(changedLevels(a, a), []);
  assert.deepEqual(changedLevels(a, levelLayout(3, 0, 512, 128)), [0, 1]);
  assert.deepEqual(changedLevels(a, levelLayout(1, 0, 512, 128, a)), [], "within SNAP_KEEP nothing moves");
  assert.deepEqual(changedLevels(null, a), a.map((_, i) => i));
  const b = levelLayout(0, 0, 2048, 128);
  assert.deepEqual(changedLevels(a, b), b.map((_, i) => i).filter(i => i >= a.length - 1), "a longer distance remeshes the old last level and adds the new ones");
  assert.deepEqual(seamBox(0, 0, 144), [-192, -192, 192, 192, -64, -64, 64, 64]);
  assert.deepEqual(seamOf({cell: 16, x0: -4, z0: -4, n: 8}, [-32, -32, 32, 32, -16, -16, 16, 16]), [2, 2, 6, 6, 3, 3, 5, 5]);
});

test("mesh: tops face up, walls face out and reach down to the lower neighbour, no wall where none can face up", () => {
  const grid = {n: 2, top: new Float32Array([10, 7, 7, 12]), topRGB: new Uint32Array(4), sideRGB: new Uint32Array(4), kind: new Uint8Array(4), shade: new Float32Array(4).fill(1)};
  const m = buildLevelMesh(grid, grid, 4, null, () => NaN);
  // 4 tops; cell 0 (10) walls toward cells 1 and 2 (7); cell 3 (12) toward 1 and 2; 8 skirt walls at the edge
  assert.equal(m.quads, 4 + 4 + 8);
  for (let q = 0; q < m.quads; q++) {
    const p = k => [0, 1, 2].map(a => m.pos[(m.idx[q * 6 + k]) * 3 + a]);
    const [a, b, c] = [p(0), p(1), p(2)], e1 = b.map((v, i) => v - a[i]), e2 = c.map((v, i) => v - a[i]);
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const sx = m.seam[m.idx[q * 6] * 4], sz = m.seam[m.idx[q * 6] * 4 + 1];
    if (sx === 0 && sz === 0) assert.ok(n[1] > 0 && n[0] === 0 && n[2] === 0, "top faces up");
    else if (Math.hypot(...n) > 0) assert.ok(n[0] * sx + n[2] * sz > 0 && n[1] === 0, "wall faces out");
  }
  const {walls} = drawn([{...m, level: 0, x0: 0, z0: 0, cell: 4}], [{morph: [1e9, 2e9]}], 0, 0);
  const wall = walls.find(w => w.axis === "x" && w.line === 4 && Math.min(w.a, w.b) === 0);
  assert.deepEqual([wall.bottomA, wall.topA], [7, 10], "cell 0 (top 10) walls down to cell 1 (top 7)");
  assert.equal(buildLevelMesh(oneCell(5), oneCell(5), 2, null, () => 9).quads, 1);
  assert.equal(buildLevelMesh(oneCell(5), oneCell(5), 2, null, () => 9, [0, 0, 1, 1, 0, 0, 0, 0]).quads, 5, "next to the chunks every wall is made");
  assert.equal(buildLevelMesh(oneCell(5), oneCell(5), 2, null, () => 5).quads, 5, "level with the next level: walls close T-junctions");
  // cells are written centre-out (about front to back for the camera near the centre): every cell once, rings never shrink
  const order = centreOut(64), ring = i => Math.max(Math.abs(2 * (i % 64) - 63), Math.abs(2 * Math.floor(i / 64) - 63));
  assert.equal(new Set(order).size, 64 * 64);
  for (let k = 1; k < order.length; k++) assert.ok(ring(order[k]) >= ring(order[k - 1]), "centre-out");
});

test("parents: a fine cell's parent is the coarse cell holding it; across the edge is the coarse neighbour", () => {
  const coarse = {x0: -2, z0: -2, n: 4, top: new Float32Array(16).map((_, i) => i), topRGB: new Uint32Array(16).map((_, i) => i), sideRGB: new Uint32Array(16)};
  const p = parentsOf({x0: -2, z0: -2, n: 4}, coarse);
  assert.equal(p.top[0], 5); // fine cell (-2, -2) lies in coarse cell (-1, -1), local (1, 1)
  assert.equal(coarseAcross({x0: -2, z0: -2}, coarse, 3, 0, 1, 0), 7);
});

test("whole stack on made-up land at many eyes: no holes, no cracks inside levels or between them, with blending (distance 512)", () => {
  let checked = 0, steps = 0;
  for (const [ex, ez] of [[123.4, -987.6], [0, 0], [-77.7, 31.3], [5000.5, -12.25]]) {
    const layout = levelLayout(ex, ez, 512, 144), {levels} = buildStep(null, [], layout, madeUpCell);
    assert.equal(levels.length, layout.length);
    for (const [dx, dz] of [[0, 0], [2.9, -1.1], [-2.5, 2.5]]) { const r = checkStack(levels, layout, ex + dx, ez + dz); steps += r.steps; checked++; }
  }
  console.log("  ", checked, "stacks,", steps, "height steps checked");
});

test("no popping: flying, the land drawn just before and just after each rebuild (same camera) is the same; and no holes or cracks", () => {
  let prev = null, grids = [], current = [], samples = 0, rebuilt = 0, swaps = 0, worstH = 0, worstC = 0;
  // steps of 1.3 and 0.7 blocks: a build on its way while the camera moves on (sprinting at 60 frames a second moves 0.1 block a frame)
  let ex = 50, ez = -20, eyes = 0;
  for (let k = 0; k < 200; k++) {
    ex += 1.3; ez -= 0.7;
    const layout = levelLayout(ex, ez, 512, 144, prev);
    if (prev && changedLevels(prev, layout).length === 0) continue;
    const before = prev ? checkStack(current.filter(Boolean), prev, ex, ez) : null;
    const step = buildStep(prev, grids, layout, madeUpCell);
    for (const l of step.levels) current[l.level] = l;
    current.length = layout.length;
    samples += step.levels.reduce((n, l) => n + l.samples, 0); rebuilt += step.levels.length;
    const after = checkStack(current.filter(Boolean), layout, ex, ez);
    eyes++;
    if (before) {
      swaps++;
      // compare where both stacks draw (the outer edge of the last level can move)
      for (let j = 0; j < after.N; j++) for (let i = 0; i < after.N; i++) {
        const bi = (j + (after.rz0 - before.rz0) / BASE_CELL) * before.N + i + (after.rx0 - before.rx0) / BASE_CELL;
        const bx = i + (after.rx0 - before.rx0) / BASE_CELL, bz = j + (after.rz0 - before.rz0) / BASE_CELL;
        if (bx < 0 || bz < 0 || bx >= before.N || bz >= before.N) continue;
        const a = j * after.N + i, d = Math.abs(after.height[a] - before.height[bi]);
        // the outermost ring of the last level is cut where the distance ends; skip cells within a cell of either stack's edge
        if (bx < 32 || bz < 32 || bx >= before.N - 32 || bz >= before.N - 32 || i < 32 || j < 32 || i >= after.N - 32 || j >= after.N - 32) continue;
        worstH = Math.max(worstH, d);
        for (let c = 0; c < 3; c++) worstC = Math.max(worstC, Math.abs(after.colour[a * 3 + c] - before.colour[bi * 3 + c]));
      }
    }
    prev = layout; grids = step.grids;
  }
  console.log("  ", swaps, "rebuilds compared,", rebuilt, "level meshes rebuilt,", samples, "cells sampled; largest change at a rebuild: height", worstH.toFixed(5), "colour", worstC.toFixed(4));
  assert.ok(swaps > 5, "the path made rebuilds");
  assert.ok(worstH < 1e-3 && worstC < 1e-3, `a rebuild changed what is drawn: height ${worstH}, colour ${worstC}`);
});

test("mask: a column is masked once its surface band is meshed; fade bytes; the mask rule in JavaScript", () => {
  assert.equal(surfaceMeshed({meshes: {}, dirty: new Set([-3]), jobOf: new Map()}), true);
  assert.equal(surfaceMeshed({meshes: {}, dirty: new Set([2]), jobOf: new Map()}), false);
  assert.equal(surfaceMeshed({meshes: {}, dirty: new Set(), jobOf: new Map([[4, 9]])}), false);
  assert.equal(surfaceMeshed({meshes: null, dirty: new Set(), jobOf: new Map()}), false);
  // section 0 waits for the deep slab under it (loaded only near the eye): while the world cannot mesh it, it does not hold far land
  assert.equal(surfaceMeshed({meshes: {}, dirty: new Set([0]), jobOf: new Map()}, sy => sy > 0), true);
  assert.equal(surfaceMeshed({meshes: {}, dirty: new Set([0, 5]), jobOf: new Map()}, sy => sy > 0), false, "a meshable section still counts");
  assert.equal(fadeByte(0, 0, 400), 1); assert.equal(fadeByte(0, 1000, 400), MASK_ON); assert.equal(fadeByte(-Infinity, 0, 400), MASK_ON);
  const m = columnMask([{cx: 0, cz: 0, v: MASK_ON}, {cx: 1, cz: 0, v: 20}], 0, 0, 2);
  assert.ok(columnLoadedAt(m, 15.9, 3) && columnLoadedAt(m, 16, 3) && !columnLoadedAt(m, 32, 3) && !columnLoadedAt(m, 900, 0));
  assert.equal(m.solid, 0, "a fading column does not count as solid");
  // the texture is 8-bit normalised: a full byte reads as 1.0, a fading one between
  assert.equal(MASK_ON / 255, 1);
  assert.equal(levelCovered({cell: 2, x0: -32, z0: -32, n: 64}, 0, 0, 4), true);
  assert.equal(levelCovered({cell: 2, x0: -32, z0: -32, n: 64}, 0, 0, -1), false);
});

test("colours: sRGB round trip, tile average skips clear texels, crowns seen from above", () => {
  for (let b = 0; b < 256; b++) assert.equal(toSrgbByte(srgbByteToLinear(b)), b);
  const avg = tileAverage(new Uint8Array([255, 0, 0, 255, 0, 0, 255, 255, 9, 9, 9, 0, 0, 0, 255, 255]), 2, 0);
  assert.ok(Math.abs(avg[0] - 1 / 3) < 1e-6 && avg[1] === 0 && Math.abs(avg[2] - 2 / 3) < 1e-6);
  assert.deepEqual(crownOf([[0, 3, 0, 1, true], [0, 4, 0, 1, true], [1, 2, 0, 1, true]], {top: new Float32Array([0, 0, 0, 0.5, 0.5, 0.5])}), {area: 2, height: 4, rgb: [0.5, 0.5, 0.5]});
});

// ---------- the real generator ----------
const terrain = createTerrain("penguin");
const palette = buildPalette(paintTileArray().data, TILE_SIZE, FACE_TILE, BLOCK_COUNT, ID);
const sampler = createSampler(terrain, palette);

test("far cells against real generated columns (spawn, plains, taiga, desert): colour and height errors stay small", () => {
  // limits: the 2.3 far land was off by 25 to 70 sRGB levels and 3 to 5 blocks here (agents/reports/voxel24-lod.md); the truth: each block's first block seen from above in real columns (a plant counts half, over its ground), averaged per 8-block cell
  const PLANT = 0.5, CELL = 8, rows = [];
  for (const [name, x0, z0, maxColour, maxHeight] of [["spawn", -32, -32, 20, 4.5], ["flats", 192, -192, 20, 4.5], ["taiga", -384, 384, 20, 5], ["dunes", -192, 192, 10, 2.5]]) {
    const n = 32 / CELL, sum = Array.from({length: n * n}, () => ({rgb: [0, 0, 0], h: 0}));
    for (let cz = z0 / CS; cz < (z0 + 32) / CS; cz++) for (let cx = x0 / CS; cx < (x0 + 32) / CS; cx++) {
      const {blocks: out} = terrain.generateColumn(cx, cz), colH = out.length / (CS * CS);
      for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) {
        const at = y => out[(y * CS + lz) * CS + lx];
        let y = colH - 1; while (y > 0 && at(y) === 0) y--;
        const c = [0, 0, 0], add = (id, w) => { const src = blocks[id].liquid === "water" ? palette.water : id === ID.ice ? palette.ice : palette.top.slice(id * 3, id * 3 + 3); for (let k = 0; k < 3; k++) c[k] += src[k] * w; };
        let share = 1;
        if (blocks[at(y)].shape === "cross") { add(at(y), PLANT); share = 1 - PLANT; y--; }
        add(at(y), share);
        const wx = cx * CS + lx - x0, wz = cz * CS + lz - z0, s = sum[Math.floor(wz / CELL) * n + Math.floor(wx / CELL)];
        for (let k = 0; k < 3; k++) s.rgb[k] += c[k] / (CELL * CELL);
        s.h += (blocks[at(y)].liquid === "water" ? y + 0.9 : y + 1) / (CELL * CELL);
      }
    }
    let ce = 0, he = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const f = sampler.cell(x0 + i * CELL, z0 + j * CELL, CELL), t = sum[j * n + i], rgb = [f.topRGB >> 16 & 255, f.topRGB >> 8 & 255, f.topRGB & 255];
      ce += rgb.reduce((e, v, k) => e + Math.abs(v - toSrgbByte(t.rgb[k])), 0) / 3 / (n * n); he += Math.abs(f.top - t.h) / (n * n);
    }
    rows.push(`${name}: colour ${ce.toFixed(1)}, height ${he.toFixed(2)}`);
    assert.ok(ce < maxColour, `${name}: far colour off by ${ce.toFixed(1)} (most ${maxColour})`);
    assert.ok(he < maxHeight, `${name}: far height off by ${he.toFixed(2)} (most ${maxHeight})`);
  }
  console.log("   mean error per 8-block cell (sRGB bytes, blocks):", rows.join("; "));
});

test("real generator (seed penguin): whole stack at 512 has no holes or cracks; timings", () => {
  const out = [];
  for (const d of [256, 512, 1024]) {
    const layout = levelLayout(100, 200, d, 144), t0 = performance.now(), {levels} = buildStep(null, [], layout, sampler.cell);
    const ms = performance.now() - t0, samples = levels.reduce((n, l) => n + l.samples, 0), quads = levels.reduce((n, l) => n + l.quads, 0);
    if (d === 512) checkStack(levels, layout, 100, 200);
    out.push(`${d}: ${layout.length} levels, ${samples} cells, ${quads * 2} triangles, full build ${ms.toFixed(0)} ms (sampling ${levels.reduce((n, l) => n + l.sampleMs, 0).toFixed(0)} ms)`);
  }
  for (const line of out) console.log("  ", line);
  const one = sampleGrid({cell: 2, x0: 0, z0: 0, n: 16}, undefined, sampler.cell);
  assert.equal(one.samples, 16 * 16);
});

test("a world without far land (an Age: no lodSample, no lodPoint): update draws nothing, clears the far fog, and does not throw", () => {
  const far = [];
  const renderer = {tileData: paintTileArray().data, scene: new THREE.Scene(), setFarView: d => far.push(d)};
  const lod = new FarTerrain({renderer, settings: {viewDistance: 8}});
  lod.setDistance(512);
  lod.start({terrain: {}, seed: 1, columns: new Map(), viewDistance: 8});
  assert.equal(lod.worker, null);
  lod.update([10, 80, 10]);
  assert.equal(lod.group.visible, false);
  assert.deepEqual(far, [0]);
  lod.stop();
});

test("edgeReach: the last level of every layout fills a circle of about the wanted distance round the eye", () => {
  assert.equal(edgeReach({cell: 2, x0: -32, z0: -32, n: 64}, 0, 0), 64);
  assert.equal(edgeReach({cell: 2, x0: -32, z0: -32, n: 64}, 10, -4), 54);
  for (const distance of [512, 1536, 16384]) for (const eye of [0, 700, -12345]) {
    const layout = levelLayout(eye, eye / 2, distance, 128), last = layout.at(-1);
    assert.ok(edgeReach(last, eye, eye / 2) >= distance - SNAP_KEEP * last.cell, `${distance} at ${eye}: ${edgeReach(last, eye, eye / 2)}`);
  }
});

console.log(`lod: ${passed} passed`);
