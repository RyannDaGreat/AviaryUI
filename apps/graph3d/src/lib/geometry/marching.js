/**
 * Implicit surfaces f(x, y, z) = 0 by classic table-based marching cubes (Lorensen & Cline 1987, tables from
 * Paul Bourke). Pure: no three.js, so it runs in Node tests and in implicit.worker.js.
 */
import { EDGE_TABLE, TRI_TABLE } from './mcTables.js';
import { accumulateFaceNormals, grow } from './mesh.js';

// Cell edge e -> (grid offset of its first corner as [di, dj, dk], axis). Matches the corner/edge numbering
// documented in mcTables.js.
const EDGE_CORNER = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]];
const EDGE_AXIS = [0, 1, 0, 1, 0, 1, 0, 1, 2, 2, 2, 2];
// Starting capacity of the growable output buffers (vertices); they double as needed.
const INITIAL_VERTICES = 1 << 14;

/**
 * Pure function (if fn and colorFn are pure). Triangulates the zero set of fn inside an axis-aligned box.
 *
 * - The field is sampled once per grid point ((nx+1)(ny+1)(nz+1) calls) into a Float32Array.
 * - Vertices are shared: one per cut grid edge (edge index maps), so the mesh is indexed, smooth and, for a closed
 *   surface inside the box, watertight.
 * - Vertex positions: linear interpolation of the zero crossing along the edge.
 * - Normals: unit gradient of fn, pointing towards INCREASING f (outward for x^2+y^2+z^2-1). The gradient comes from
 *   central differences of the sampled field at both edge ends (one-sided at the box faces / next to NaN),
 *   interpolated like the position. Where it is undefined the area-weighted face normal is used instead.
 *   Triangles are wound counter-clockwise seen from the side the normals point to (three.js FrontSide).
 * - Cells with any non-finite corner (NaN, +-Infinity) produce no surface.
 *
 * @param {object} o
 * @param {(x: number, y: number, z: number, P: object) => number} o.fn - the field; surface is fn = 0
 * @param {object} o.P - parameter values
 * @param {{x: [number, number], y: [number, number], z: [number, number]}} o.bounds
 * @param {[number, number, number]} o.res - cells along x, y, z
 * @param {(x, y, z, P) => number} [o.colorFn] - colour value per vertex (default z)
 * @returns {{positions: Float32Array, normals: Float32Array, indices: Uint32Array, values: Float32Array}}
 *   positions/normals [V*3], indices [T*3], values [V]
 *
 * @example
 * const m = marchingCubes({ fn: (x, y, z) => x * x + y * y + z * z - 1, P: {},
 *   bounds: { x: [-1.5, 1.5], y: [-1.5, 1.5], z: [-1.5, 1.5] }, res: [20, 20, 20] });
 * // every vertex lies within one cell (0.15) of radius 1; normals point outward; closed mesh
 */
export function marchingCubes({ fn, P, bounds, res, colorFn = null }) {
  const [nx, ny, nz] = res, sx = nx + 1, sy = ny + 1, sz = nz + 1, sxy = sx * sy;
  const lo = [bounds.x[0], bounds.y[0], bounds.z[0]];
  const h = [(bounds.x[1] - lo[0]) / nx, (bounds.y[1] - lo[1]) / ny, (bounds.z[1] - lo[2]) / nz];
  const stride = [1, sx, sxy], size = [sx, sy, sz];

  const field = new Float32Array(sxy * sz);
  for (let k = 0, g = 0; k < sz; k++) {
    const z = lo[2] + k * h[2];
    for (let j = 0; j < sy; j++) {
      const y = lo[1] + j * h[1];
      for (let i = 0; i < sx; i++, g++) field[g] = fn(lo[0] + i * h[0], y, z, P);
    }
  }

  // gradient(g, coord, out): central-difference gradient of the field at grid point g (grid coords in coord).
  const gradient = (g, coord, out) => {
    for (let a = 0; a < 3; a++) {
      const f0 = field[g];
      const fp = coord[a] + 1 < size[a] ? field[g + stride[a]] : NaN, fm = coord[a] > 0 ? field[g - stride[a]] : NaN;
      out[a] = Number.isFinite(fp) && Number.isFinite(fm) ? (fp - fm) / (2 * h[a])
        : Number.isFinite(fp) ? (fp - f0) / h[a] : Number.isFinite(fm) ? (f0 - fm) / h[a] : NaN;
    }
  };

  let positions = new Float32Array(INITIAL_VERTICES * 3), normals = new Float32Array(INITIAL_VERTICES * 3);
  let indices = new Uint32Array(INITIAL_VERTICES * 6);
  let nv = 0, ni = 0;
  const edgeVertex = [new Int32Array(field.length).fill(-1), new Int32Array(field.length).fill(-1), new Int32Array(field.length).fill(-1)];
  const ga = new Float64Array(3), gb = new Float64Array(3), ca = [0, 0, 0], cb = [0, 0, 0];

  // vertexOn(g, a, i, j, k): index of the vertex where the surface cuts the grid edge from point g along axis a.
  const vertexOn = (g, a, i, j, k) => {
    const cached = edgeVertex[a][g];
    if (cached >= 0) return cached;
    const g2 = g + stride[a], f0 = field[g], t = f0 / (f0 - field[g2]);
    ca[0] = i; ca[1] = j; ca[2] = k; cb[0] = i; cb[1] = j; cb[2] = k; cb[a]++;
    gradient(g, ca, ga); gradient(g2, cb, gb);
    positions = grow(positions, (nv + 1) * 3); normals = grow(normals, (nv + 1) * 3);
    let len = 0;
    for (let c = 0; c < 3; c++) {
      positions[nv * 3 + c] = lo[c] + (ca[c] + (c === a ? t : 0)) * h[c];
      const n = ga[c] + t * (gb[c] - ga[c]);
      normals[nv * 3 + c] = n; len += n * n;
    }
    len = Math.sqrt(len);
    for (let c = 0; c < 3; c++) normals[nv * 3 + c] = len > 0 ? normals[nv * 3 + c] / len : NaN;
    edgeVertex[a][g] = nv;
    return nv++;
  };

  const cellEdges = new Int32Array(12), corner = new Float64Array(8);
  const cornerOffset = [0, 1, 1 + sx, sx, sxy, 1 + sxy, 1 + sx + sxy, sx + sxy];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const g = i + sx * j + sxy * k;
    let cube = 0, sum = 0;
    for (let c = 0; c < 8; c++) { const f = field[g + cornerOffset[c]]; corner[c] = f; sum += f; if (f < 0) cube |= 1 << c; }
    const bits = EDGE_TABLE[cube];
    if (bits === 0 || !Number.isFinite(sum)) continue;
    for (let e = 0; e < 12; e++) {
      if (!(bits & (1 << e))) continue;
      const [di, dj, dk] = EDGE_CORNER[e];
      cellEdges[e] = vertexOn(g + di + sx * dj + sxy * dk, EDGE_AXIS[e], i + di, j + dj, k + dk);
    }
    indices = grow(indices, ni + 15);
    // Bourke's triangles are clockwise seen from f > 0; emit (a, c, b) to make them counter-clockwise.
    for (let t = cube * 16; TRI_TABLE[t] !== -1; t += 3) {
      indices[ni++] = cellEdges[TRI_TABLE[t]]; indices[ni++] = cellEdges[TRI_TABLE[t + 2]]; indices[ni++] = cellEdges[TRI_TABLE[t + 1]];
    }
  }

  positions = positions.slice(0, nv * 3); normals = normals.slice(0, nv * 3); indices = indices.slice(0, ni);
  let faceNormals = null;
  for (let v = 0; v < nv; v++) {
    if (Number.isFinite(normals[v * 3])) continue;
    faceNormals ??= accumulateFaceNormals(positions, indices);
    const len = Math.hypot(faceNormals[v * 3], faceNormals[v * 3 + 1], faceNormals[v * 3 + 2]);
    for (let c = 0; c < 3; c++) normals[v * 3 + c] = len > 0 ? faceNormals[v * 3 + c] / len : 0;
  }
  const values = new Float32Array(nv);
  for (let v = 0; v < nv; v++) {
    const x = positions[v * 3], y = positions[v * 3 + 1], z = positions[v * 3 + 2];
    values[v] = colorFn ? colorFn(x, y, z, P) : z;
  }
  return { positions, normals, indices, values };
}
