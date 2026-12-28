/**
 * Start primitives for sculpting: sphere, cube, cylinder, torus, plane. Every primitive is welded, near-uniformly
 * triangulated (no pole slivers), CCW outward, fits a radius ~1 sphere, and (except the plane) closed.
 * `resolution` is a multiplier on edge density: 1 gives ~20k-40k triangles, 2 gives ~4x as many.
 */

import { weldVertices } from './mesh-ops.js';

const PHI = (1 + Math.sqrt(5)) / 2; // golden ratio: icosahedron vertex coordinates
const SPHERE_FREQUENCY = 39; // icosahedron face subdivisions at resolution 1 -> 20 * 39^2 = 30420 triangles
const SPHERE_RELAX_STEPS = 6; // tangential relaxation passes that even out triangle areas after projection
const SPHERE_RELAX_RATE = 0.5; // fraction of the way to the 1-ring centroid per relaxation pass
const CUBE_HALF = 0.6; // half edge length; corner at radius 0.6 * sqrt(3) ~ 1.04
const CUBE_GRID = 50; // quads per cube face side at resolution 1 -> 6 * 2 * 50^2 = 30000 triangles
const CYLINDER_RADIUS = 0.7;
const CYLINDER_HEIGHT = 1.4; // height = 2 * radius so it reads as a "can" and fits radius ~1
const CYLINDER_RINGS = 30; // cap rings at resolution 1 (ring k has 6k vertices) -> ~33k triangles
const TORUS_MAJOR = 0.7;
const TORUS_MINOR = 0.3;
const TORUS_TUBE_SEGMENTS = 72; // around the tube at resolution 1 -> ~28k triangles
const PLANE_HALF = 0.75; // corners at radius ~1.06
const PLANE_GRID = 120; // quads per side at resolution 1 -> 28800 triangles
const ROW_HEIGHT = Math.sqrt(3) / 2; // equilateral triangle height per unit edge (offset rows)
const WELD_EPSILON = 1e-6; // positions closer than this are the same vertex (seams between generated patches)

/**
 * Pure function. Builds a start primitive.
 *
 * @param {'sphere'|'cube'|'cylinder'|'torus'|'plane'} kind
 * @param {{resolution?: number}} [opts] - edge density multiplier (default 1)
 * @returns {{positions: Float32Array, indices: Uint32Array}} MeshData
 *
 * @example makePrimitive('sphere').indices.length / 3 // 30420
 * @example makePrimitive('cube', {resolution: 0.5}).indices.length / 3 // 7500
 */
export function makePrimitive(kind, opts = {}) {
  const resolution = opts.resolution ?? 1;
  if (!(resolution > 0)) throw new Error(`makePrimitive: resolution must be > 0, got ${resolution}`);
  const scale = (base) => Math.max(1, Math.round(base * resolution));
  if (kind === 'sphere') return icosphere(scale(SPHERE_FREQUENCY));
  if (kind === 'cube') return cube(scale(CUBE_GRID));
  if (kind === 'cylinder') return cylinder(scale(CYLINDER_RINGS));
  if (kind === 'torus') return torus(Math.max(3, scale(TORUS_TUBE_SEGMENTS)));
  if (kind === 'plane') return plane(scale(PLANE_GRID));
  throw new Error(`makePrimitive: unknown kind "${kind}" (expected sphere | cube | cylinder | torus | plane)`);
}

/**
 * Pure function. Unit geodesic sphere: icosahedron faces subdivided `f` times per edge, projected, then relaxed
 * tangentially so triangle sizes are near-uniform. 20 f^2 triangles.
 *
 * @param {number} f - subdivision frequency >= 1
 * @returns {{positions: Float32Array, indices: Uint32Array}}
 *
 * @example icosphere(1).indices.length / 3 // 20
 * @example icosphere(4).positions.length / 3 // 162 (10 f^2 + 2)
 */
export function icosphere(f) {
  const V = [-1, PHI, 0, 1, PHI, 0, -1, -PHI, 0, 1, -PHI, 0, 0, -1, PHI, 0, 1, PHI, 0, -1, -PHI, 0, 1, -PHI, PHI, 0, -1, PHI, 0, 1, -PHI, 0, -1, -PHI, 0, 1];
  const F = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8,
    3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
  const pos = [];
  const idx = [];
  for (let t = 0; t < F.length; t += 3) {
    const A = 3 * F[t], B = 3 * F[t + 1], C = 3 * F[t + 2];
    const base = pos.length / 3;
    const id = (i, j) => base + (j * (2 * f + 3 - j)) / 2 + i; // row j holds f + 1 - j points
    for (let j = 0; j <= f; j++) {
      for (let i = 0; i <= f - j; i++) {
        const a = 1 - (i + j) / f, b = i / f, c = j / f;
        const x = a * V[A] + b * V[B] + c * V[C], y = a * V[A + 1] + b * V[B + 1] + c * V[C + 1], z = a * V[A + 2] + b * V[B + 2] + c * V[C + 2];
        const l = Math.hypot(x, y, z);
        pos.push(x / l, y / l, z / l);
      }
    }
    for (let j = 0; j < f; j++) {
      for (let i = 0; i < f - j; i++) {
        idx.push(id(i, j), id(i + 1, j), id(i, j + 1));
        if (i + j < f - 1) idx.push(id(i + 1, j), id(i + 1, j + 1), id(i, j + 1));
      }
    }
  }
  const mesh = weldVertices(new Float32Array(pos), new Uint32Array(idx), WELD_EPSILON);
  relaxOnSphere(mesh, SPHERE_RELAX_STEPS);
  return mesh;
}

/**
 * Near-pure function (mutates mesh.positions in place). Moves each vertex part way to its 1-ring centroid and
 * re-projects to the unit sphere; evens out the area variation left by central projection.
 *
 * @param {{positions: Float32Array, indices: Uint32Array}} mesh
 * @param {number} steps
 * @returns {{positions: Float32Array, indices: Uint32Array}} mesh
 *
 * @example relaxOnSphere(icosphere(8), 2).positions.length // 1926 (unchanged count, every vertex still at radius 1)
 */
function relaxOnSphere(mesh, steps) {
  const p = mesh.positions;
  const n = p.length / 3;
  const sum = new Float64Array(p.length);
  const count = new Uint32Array(n);
  for (let s = 0; s < steps; s++) {
    sum.fill(0); count.fill(0);
    const I = mesh.indices;
    for (let t = 0; t < I.length; t += 3) {
      for (let c = 0; c < 3; c++) {
        const a = I[t + c], b = I[t + ((c + 1) % 3)];
        sum[3 * a] += p[3 * b]; sum[3 * a + 1] += p[3 * b + 1]; sum[3 * a + 2] += p[3 * b + 2]; count[a]++;
      }
    }
    for (let v = 0; v < n; v++) {
      const k = 3 * v;
      const x = p[k] + SPHERE_RELAX_RATE * (sum[k] / count[v] - p[k]);
      const y = p[k + 1] + SPHERE_RELAX_RATE * (sum[k + 1] / count[v] - p[k + 1]);
      const z = p[k + 2] + SPHERE_RELAX_RATE * (sum[k + 2] / count[v] - p[k + 2]);
      const l = Math.hypot(x, y, z);
      p[k] = x / l; p[k + 1] = y / l; p[k + 2] = z / l;
    }
  }
  return mesh;
}

/**
 * Pure function. Square grid patch in 3D: origin o, axis vectors u and v (u x v is the front normal), g x g quads.
 * Diagonals point towards the patch centre in each quadrant so the triangulation is mirror symmetric.
 *
 * @param {number[]} o - corner
 * @param {number[]} u - full edge vector along i
 * @param {number[]} v - full edge vector along j
 * @param {number} g - quads per side
 * @returns {{pos: number[], idx: number[]}}
 *
 * @example gridPatch([0, 0, 0], [1, 0, 0], [0, 1, 0], 2).idx.length / 3 // 8
 */
function gridPatch(o, u, v, g) {
  const pos = [], idx = [];
  for (let j = 0; j <= g; j++) for (let i = 0; i <= g; i++) {
    const s = i / g, t = j / g;
    pos.push(o[0] + u[0] * s + v[0] * t, o[1] + u[1] * s + v[1] * t, o[2] + u[2] * s + v[2] * t);
  }
  const id = (i, j) => j * (g + 1) + i;
  for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) {
    const a = id(i, j), b = id(i + 1, j), c = id(i + 1, j + 1), d = id(i, j + 1);
    if ((2 * i + 1 < g) === (2 * j + 1 < g)) idx.push(a, b, c, a, c, d);
    else idx.push(a, b, d, b, c, d);
  }
  return { pos, idx };
}

/**
 * Pure function. Cube with half edge CUBE_HALF, each face a g x g uniform grid. 12 g^2 triangles.
 *
 * @param {number} g
 * @returns {{positions: Float32Array, indices: Uint32Array}}
 *
 * @example cube(1).indices.length / 3 // 12
 * @example cube(2).positions.length / 3 // 26
 */
export function cube(g) {
  const h = CUBE_HALF, e = 2 * CUBE_HALF;
  // [corner, u, v] per face with u x v = outward normal.
  const faces = [
    [[h, -h, h], [0, 0, -e], [0, e, 0]], [[-h, -h, -h], [0, 0, e], [0, e, 0]],
    [[-h, h, h], [e, 0, 0], [0, 0, -e]], [[-h, -h, -h], [e, 0, 0], [0, 0, e]],
    [[-h, -h, h], [e, 0, 0], [0, e, 0]], [[h, -h, -h], [-e, 0, 0], [0, e, 0]],
  ];
  const pos = [], idx = [];
  for (const [o, u, v] of faces) {
    const p = gridPatch(o, u, v, g);
    const base = pos.length / 3;
    pos.push(...p.pos);
    for (const k of p.idx) idx.push(base + k);
  }
  return weldVertices(new Float32Array(pos), new Uint32Array(idx), WELD_EPSILON);
}

/**
 * Pure function. Triangulates the band between two closed rings of vertex ids (angles ascending, CCW seen from +y),
 * merging by angle so mismatched counts still give well-shaped triangles. Output faces point +y when inner is
 * nearer the axis than outer on a cap.
 *
 * @param {number[]} inner - vertex ids
 * @param {number[]} innerAngles - radians, ascending, in [a0, a0 + 2pi)
 * @param {number[]} outer
 * @param {number[]} outerAngles
 * @param {number[]} idx - output (mutated)
 * @returns {number[]} idx
 *
 * @example ringBand([0], [0], [1, 2, 3], [0, 2, 4], []).length / 3 // 3
 */
function ringBand(inner, innerAngles, outer, outerAngles, idx) {
  const ni = inner.length, no = outer.length;
  let i = 0, o = 0;
  const angle = (arr, k, n) => arr[k % n] + Math.floor(k / n) * 2 * Math.PI;
  while (i < ni || o < no) {
    const nextInner = i < ni ? angle(innerAngles, i + 1, ni) : Infinity;
    const nextOuter = o < no ? angle(outerAngles, o + 1, no) : Infinity;
    if (nextOuter <= nextInner) { idx.push(inner[i % ni], outer[o % no], outer[(o + 1) % no]); o++; }
    else { if (ni > 1) idx.push(inner[i % ni], outer[o % no], inner[(i + 1) % ni]); i++; } // a 1-vertex ring is a fan
  }
  return idx;
}

/**
 * Pure function. Capped cylinder (axis y). Caps are concentric rings (ring k has 6k vertices, spaced like the side
 * segments); side rows are offset by half a segment so side triangles are near-equilateral. ~36 K^2 triangles.
 *
 * @param {number} K - cap rings
 * @returns {{positions: Float32Array, indices: Uint32Array}}
 *
 * @example cylinder(2).indices.length / 3 > 0 // true
 */
export function cylinder(K) {
  const r = CYLINDER_RADIUS, hh = CYLINDER_HEIGHT / 2;
  const S = 6 * K;
  const seg = (2 * Math.PI) / S;
  const rows = Math.max(1, Math.round(CYLINDER_HEIGHT / ((2 * Math.PI * r) / S * ROW_HEIGHT)));
  const pos = [], idx = [];
  const add = (x, y, z) => { pos.push(x, y, z); return pos.length / 3 - 1; };
  // Side rows: odd rows are shifted by half a segment (near-equilateral side triangles).
  const rowIds = [], rowAngles = [];
  for (let q = 0; q <= rows; q++) {
    const y = -hh + (CYLINDER_HEIGHT * q) / rows;
    const ids = [], angles = [];
    for (let m = 0; m < S; m++) {
      const a = (m + (q % 2) / 2) * seg;
      ids.push(add(r * Math.cos(a), y, -r * Math.sin(a)));
      angles.push(a);
    }
    rowIds.push(ids); rowAngles.push(angles);
  }
  // Side bands: lower row is "inner" in ringBand terms when viewed so that faces point outward.
  for (let q = 0; q < rows; q++) ringBand(rowIds[q + 1], rowAngles[q + 1], rowIds[q], rowAngles[q], idx);
  // Caps: concentric rings from the centre out to the side's end rows.
  for (const top of [true, false]) {
    const y = top ? hh : -hh;
    const edgeRow = top ? rows : 0;
    let prevIds = [add(0, y, 0)], prevAngles = [0];
    for (let k = 1; k <= K; k++) {
      let ids, angles;
      if (k === K) { ids = rowIds[edgeRow]; angles = rowAngles[edgeRow]; }
      else {
        ids = []; angles = [];
        const n = 6 * k, rk = (r * k) / K;
        for (let m = 0; m < n; m++) { const a = ((m + 0.5 * (k % 2)) * 2 * Math.PI) / n; ids.push(add(rk * Math.cos(a), y, -rk * Math.sin(a))); angles.push(a); }
      }
      const band = ringBand(prevIds, prevAngles, ids, angles, []);
      if (!top) for (let t = 0; t < band.length; t += 3) { const s = band[t + 1]; band[t + 1] = band[t + 2]; band[t + 2] = s; }
      idx.push(...band);
      prevIds = ids; prevAngles = angles;
    }
  }
  return { positions: new Float32Array(pos), indices: new Uint32Array(idx) };
}

/**
 * Pure function. Torus around the y axis; tube segments m and major segments chosen so triangles are near-equilateral
 * at the tube centre line (alternate rings offset by half a segment).
 *
 * @param {number} m - segments around the tube (>= 3)
 * @returns {{positions: Float32Array, indices: Uint32Array}}
 *
 * @example torus(8).indices.length / 3 // 352 (2 * 8 tube segments * 22 major segments)
 */
export function torus(m) {
  const R = TORUS_MAJOR, r = TORUS_MINOR;
  const seg = (2 * Math.PI * r) / m;
  const M = 2 * Math.max(2, Math.round((2 * Math.PI * R) / (seg * ROW_HEIGHT) / 2)); // even, so half offsets wrap
  const pos = [], idx = [];
  for (let q = 0; q < M; q++) {
    const u = (q / M) * 2 * Math.PI;
    const cu = Math.cos(u), su = Math.sin(u);
    for (let k = 0; k < m; k++) {
      const v = ((k + (q % 2) / 2) / m) * 2 * Math.PI;
      const w = R + r * Math.cos(v);
      pos.push(w * cu, r * Math.sin(v), -w * su);
    }
  }
  const id = (q, k) => (q % M) * m + (((k % m) + m) % m);
  for (let q = 0; q < M; q++) {
    const odd = q % 2; // odd rings are shifted +half; the next ring's shift differs by +-half
    for (let k = 0; k < m; k++) {
      if (!odd) {
        idx.push(id(q, k), id(q + 1, k), id(q, k + 1));
        idx.push(id(q, k + 1), id(q + 1, k), id(q + 1, k + 1));
      } else {
        idx.push(id(q, k), id(q + 1, k + 1), id(q, k + 1));
        idx.push(id(q, k), id(q + 1, k), id(q + 1, k + 1));
      }
    }
  }
  return { positions: new Float32Array(pos), indices: new Uint32Array(idx) };
}

/**
 * Pure function. Open square plane in XZ (normal +y), side 2 * PLANE_HALF, g x g quads. The only open primitive.
 *
 * @param {number} g
 * @returns {{positions: Float32Array, indices: Uint32Array}}
 *
 * @example plane(2).indices.length / 3 // 8
 */
export function plane(g) {
  const s = 2 * PLANE_HALF;
  const p = gridPatch([-PLANE_HALF, 0, PLANE_HALF], [s, 0, 0], [0, 0, -s], g);
  return { positions: new Float32Array(p.pos), indices: new Uint32Array(p.idx) };
}
