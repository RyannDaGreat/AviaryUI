/**
 * Mesh slicing: a triangle soup plus a list of slice heights becomes, per height, a normalized region (see clip.js).
 *
 * Method: weld vertices by quantized position, classify each vertex as "above" the plane (z > sliceZ) or not, and for every
 * triangle with mixed classes intersect its two crossing edges with the plane. Because the classification is strict and shared
 * per vertex, a vertex lying exactly on the plane behaves as if the plane were nudged down by an infinitesimal amount: no
 * epsilon is needed and every crossing edge is shared by exactly two segments in a closed mesh. Intersection points are
 * computed from the edge's endpoints in a fixed (low id, high id) order, so both triangles sharing an edge get identical points.
 * Segments are chained by shared edge id into loops, then filled with EvenOdd.
 */
import {normalizeEvenOdd, toUm} from "./clip.js";

/** Vertices closer than this (mm) are the same vertex. Finer than the 1 micron clipper grid. */
const WELD_QUANTUM_MM = 1e-4;
const FLOATS_PER_TRIANGLE = 9;
const FLOATS_PER_SEGMENT = 6; // keyA, keyB, ax, ay, bx, by
const MIN_LOOP_POINTS = 3;

/**
 * Pure function. Welds a triangle soup into indexed vertices and drops degenerate triangles.
 * @param {Float32Array} triangles 9 floats per triangle
 * @returns {{vx: Float64Array, vy: Float64Array, vz: Float64Array, idx: Uint32Array}} vertex coordinates (mm) and 3 vertex ids per kept triangle
 * @example weld(Float32Array.of(0,0,0, 1,0,0, 0,1,0)).idx // Uint32Array [0, 1, 2]
 */
export function weld(triangles) {
  const triCount = Math.floor(triangles.length / FLOATS_PER_TRIANGLE);
  const ids = new Map();
  const xs = [], ys = [], zs = [];
  const idx = new Uint32Array(triCount * 3);
  let kept = 0;
  const vertexId = (x, y, z) => {
    const key = Math.round(x / WELD_QUANTUM_MM) + "," + Math.round(y / WELD_QUANTUM_MM) + "," + Math.round(z / WELD_QUANTUM_MM);
    let id = ids.get(key);
    if (id === undefined) { id = xs.length; ids.set(key, id); xs.push(x); ys.push(y); zs.push(z); }
    return id;
  };
  for (let t = 0; t < triCount; t++) {
    const o = t * FLOATS_PER_TRIANGLE;
    const a = vertexId(triangles[o], triangles[o + 1], triangles[o + 2]);
    const b = vertexId(triangles[o + 3], triangles[o + 4], triangles[o + 5]);
    const c = vertexId(triangles[o + 6], triangles[o + 7], triangles[o + 8]);
    if (a === b || b === c || a === c) continue;
    idx[kept * 3] = a; idx[kept * 3 + 1] = b; idx[kept * 3 + 2] = c;
    kept++;
  }
  return {vx: Float64Array.from(xs), vy: Float64Array.from(ys), vz: Float64Array.from(zs), idx: idx.subarray(0, kept * 3)};
}

/**
 * Pure function. Index of the first element >= value in a sorted array.
 * @example lowerBound([1, 2, 3], 2) // 1
 */
export function lowerBound(sorted, value) {
  let lo = 0, hi = sorted.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid] < value) lo = mid + 1; else hi = mid; }
  return lo;
}

/**
 * Near-pure function (appends to `out`). Slices one triangle at one height and appends its segment to a flat segment list.
 * @param {{vx, vy, vz}} mesh welded vertices
 * @param {number[]} corner the three vertex ids
 * @param {number} z slice height (mm)
 * @param {number} vertexCount number of vertices (edge key radix)
 * @param {number[]} out flat segments: keyA, keyB, ax, ay, bx, by (mm)
 */
function sliceTriangle({vx, vy, vz}, corner, z, vertexCount, out) {
  const above = corner.map(v => vz[v] > z);
  const aboveCount = above[0] + above[1] + above[2];
  const lone = above.findIndex(a => a === (aboveCount === 1));
  const loneId = corner[lone];
  const points = [], keys = [];
  for (const other of [corner[(lone + 1) % 3], corner[(lone + 2) % 3]]) {
    const lo = Math.min(loneId, other), hi = Math.max(loneId, other);
    const t = (z - vz[lo]) / (vz[hi] - vz[lo]);
    points.push(vx[lo] + t * (vx[hi] - vx[lo]), vy[lo] + t * (vy[hi] - vy[lo]));
    keys.push(lo * vertexCount + hi);
  }
  out.push(keys[0], keys[1], points[0], points[1], points[2], points[3]);
}

/**
 * Near-pure function. Chains flat segments into closed loops by shared edge key.
 * @param {number[]} segs flat segments (see FLOATS_PER_SEGMENT)
 * @returns {{loops: {X: number, Y: number}[][], open: number}} closed loops in micrometres and the number of chains that did not close by themselves (closed with a straight edge, or dropped when shorter than 3 points)
 */
export function chainSegments(segs) {
  const count = segs.length / FLOATS_PER_SEGMENT;
  const ends = new Map(); // edge key -> [segment * 2 + end]
  const keyOf = e => segs[(e >> 1) * FLOATS_PER_SEGMENT + (e & 1)];
  const pointOf = e => { const o = (e >> 1) * FLOATS_PER_SEGMENT + 2 + (e & 1) * 2; return {X: toUm(segs[o]), Y: toUm(segs[o + 1])}; };
  for (let e = 0; e < count * 2; e++) {
    const key = keyOf(e);
    const list = ends.get(key);
    if (list) list.push(e); else ends.set(key, [e]);
  }
  const used = new Uint8Array(count);
  const loops = [];
  let open = 0;
  for (let s = 0; s < count; s++) {
    if (used[s]) continue;
    used[s] = 1;
    const startKey = keyOf(s * 2);
    const path = [pointOf(s * 2), pointOf(s * 2 + 1)];
    let key = keyOf(s * 2 + 1);
    while (key !== startKey) {
      const next = (ends.get(key) || []).find(e => !used[e >> 1]);
      if (next === undefined) break;
      used[next >> 1] = 1;
      const far = next ^ 1;
      path.push(pointOf(far));
      key = keyOf(far);
    }
    if (key !== startKey) open++; // a gap in the mesh: the chain is closed by a straight edge below
    else path.pop(); // the last point repeats the first
    if (path.length >= MIN_LOOP_POINTS) loops.push(path);
  }
  return {loops, open};
}

/**
 * Near-pure function. Slices a mesh at the given heights.
 * @param {Float32Array} triangles 9 floats per triangle (x0 y0 z0 x1 y1 z1 x2 y2 z2), mm
 * @param {number[]} layerZs ascending slice heights (mm)
 * @returns {{layers: object[][][], openLoops: number}} one normalized region per height (micrometres) and the count of chains that failed to close
 * @example sliceMesh(cubeTriangles, [0.1, 0.3]).layers[0] // one 4-point loop
 */
export function sliceMesh(triangles, layerZs) {
  const mesh = weld(triangles);
  const vertexCount = mesh.vx.length;
  const segsPerLayer = layerZs.map(() => []);
  const {vz, idx} = mesh;
  for (let t = 0; t < idx.length; t += 3) {
    const corner = [idx[t], idx[t + 1], idx[t + 2]];
    const zmin = Math.min(vz[corner[0]], vz[corner[1]], vz[corner[2]]);
    const zmax = Math.max(vz[corner[0]], vz[corner[1]], vz[corner[2]]);
    for (let l = lowerBound(layerZs, zmin); l < layerZs.length && layerZs[l] < zmax; l++) {
      sliceTriangle(mesh, corner, layerZs[l], vertexCount, segsPerLayer[l]);
    }
  }
  let openLoops = 0;
  const layers = segsPerLayer.map(segs => {
    const {loops, open} = chainSegments(segs);
    openLoops += open;
    return normalizeEvenOdd(loops);
  });
  return {layers, openLoops};
}
