/**
 * SDF -> painted MeshData pipeline used by the demo sculpts:
 * sparse surface nets -> non-manifold repair -> debris removal -> Taubin smoothing -> vertex paint (+ cavity dirt).
 */

import { surfaceNets } from './surface-nets.js';
import { splitNonManifold, removeSmallComponents, taubinSmooth, vertexNormals, cavityField } from './mesh-ops.js';

const DEFAULT_SMOOTH_ITERATIONS = 2; // two Taubin pairs remove the surface-nets stair pattern but keep detail
const DEFAULT_MIN_COMPONENT_TRIANGLES = 64; // smaller islands are noise debris below grid resolution, useless to sculpt
const DEFAULT_CAVITY_BLUR = 2; // 1-ring blur passes for the cavity dirt mask
const DEFAULT_LIPSCHITZ = 1.3; // pruning safety factor for smooth-blended, noise-displaced fields

/**
 * Near-pure function (calls the caller's field/colour functions, assumed pure). Builds a welded, closed, painted
 * MeshData from a signed distance field.
 *
 * @param {object} spec
 * @param {(x: number, y: number, z: number) => number} spec.field - signed distance, negative inside
 * @param {(x: number, y: number, z: number, nx: number, ny: number, nz: number, cavity: number, out: Float32Array) => void} [spec.color]
 *   writes LINEAR rgb (0..1) into out[0..2]; cavity > 0 in creases, < 0 on ridges
 * @param {{min: number[], max: number[]}} spec.bounds - box containing the whole shape
 * @param {number} spec.cells - grid cells across the largest axis of the bounds
 * @param {number} [spec.lipschitz]
 * @param {number} [spec.smoothIterations]
 * @param {number} [spec.minComponentTriangles]
 * @param {number} [spec.cavityBlur]
 * @returns {{mesh: {positions: Float32Array, indices: Uint32Array, colors?: Float32Array}, stats: object}}
 *
 * @example const m = meshFromSdf({field: (x, y, z) => Math.hypot(x, y, z) - 1, bounds: {min: [-1, -1, -1], max: [1, 1, 1]}, cells: 64});
 * @example m.mesh.indices.length / 3 // ~ 30000 triangles of a closed unit sphere
 */
export function meshFromSdf(spec) {
  const t0 = performance.now();
  const raw = surfaceNets(spec.field, { min: spec.bounds.min, max: spec.bounds.max, cells: spec.cells, lipschitz: spec.lipschitz ?? DEFAULT_LIPSCHITZ });
  const t1 = performance.now();
  const split = splitNonManifold(raw);
  const clean = removeSmallComponents(split, spec.minComponentTriangles ?? DEFAULT_MIN_COMPONENT_TRIANGLES);
  taubinSmooth(clean.positions, clean.indices, spec.smoothIterations ?? DEFAULT_SMOOTH_ITERATIONS);
  const t2 = performance.now();
  const mesh = { positions: clean.positions, indices: clean.indices };
  if (spec.color) {
    const normals = vertexNormals(mesh.positions, mesh.indices);
    const cavity = cavityField(mesh.positions, mesh.indices, normals, spec.cavityBlur ?? DEFAULT_CAVITY_BLUR);
    const colors = new Float32Array(mesh.positions.length);
    const out = new Float32Array(3);
    const p = mesh.positions;
    for (let v = 0; v < p.length / 3; v++) {
      out[0] = out[1] = out[2] = 1;
      spec.color(p[3 * v], p[3 * v + 1], p[3 * v + 2], normals[3 * v], normals[3 * v + 1], normals[3 * v + 2], cavity[v], out);
      colors[3 * v] = out[0]; colors[3 * v + 1] = out[1]; colors[3 * v + 2] = out[2];
    }
    mesh.colors = colors;
  }
  const t3 = performance.now();
  const stats = {
    evaluations: raw.evaluations, octreeEvaluations: raw.octreeEvaluations, splitVertices: split.splitVertices, removedComponents: clean.removedComponents,
    msField: t1 - t0, msCleanup: t2 - t1, msPaint: t3 - t2,
  };
  return { mesh, stats };
}
