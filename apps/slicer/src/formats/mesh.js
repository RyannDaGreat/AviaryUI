/**
 * Triangle-soup helpers. A mesh is a Float32Array with 9 floats per triangle
 * (x0 y0 z0 x1 y1 z1 x2 y2 z2), counter-clockwise seen from outside, units mm.
 * Matrices are 16 floats, column-major (the same layout as three.js), applied to column vectors.
 */

/** Floats per triangle in a soup. */
export const FLOATS_PER_TRIANGLE = 9;

/** Welding grid in mm: vertices closer than this share one index. 1e-4 mm is far below any printable detail and above float32 noise at 300 mm. */
export const WELD_GRID_MM = 1e-4;

/** Area below this (mm2, squared length of the cross product) counts as a degenerate triangle. */
const DEGENERATE_AREA_MM2 = 1e-12;

/** Identity matrix. */
export const MAT_IDENTITY = Object.freeze([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

/**
 * Pure function. Number of triangles of a soup.
 * @param {Float32Array} tri (9n)
 * @returns {number}
 * @example triangleCount(new Float32Array(18)) // 2
 */
export const triangleCount = tri => tri.length / FLOATS_PER_TRIANGLE;

/**
 * Pure function. Throws if the soup length is not a multiple of 9 or if it holds NaN/Infinity.
 * @param {Float32Array} tri (9n)
 * @returns {Float32Array} the same array
 * @example assertSoup(new Float32Array(9)) // returns it
 */
export function assertSoup(tri) {
  if (!(tri instanceof Float32Array)) throw new Error("mesh must be a Float32Array");
  if (tri.length % FLOATS_PER_TRIANGLE !== 0) throw new Error(`mesh length ${tri.length} is not a multiple of 9`);
  for (let i = 0; i < tri.length; i++) if (!Number.isFinite(tri[i])) throw new Error(`mesh has a non-finite coordinate at float ${i}`);
  return tri;
}

/**
 * Pure function. Axis-aligned bounding box. Throws for an empty mesh.
 * @param {Float32Array} tri (9n)
 * @returns {{min: number[], max: number[], size: number[], minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number}}
 *   min/max/size are [x, y, z] in mm.
 * @example bounds(new Float32Array([0,0,0, 1,0,0, 0,2,3])).size // [1, 2, 3]
 */
export function bounds(tri) {
  if (tri.length === 0) throw new Error("bounds of an empty mesh");
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < tri.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      const v = tri[i + a];
      if (v < min[a]) min[a] = v;
      if (v > max[a]) max[a] = v;
    }
  }
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  return {min, max, size, minX: min[0], minY: min[1], minZ: min[2], maxX: max[0], maxY: max[1], maxZ: max[2]};
}

/**
 * Pure function. Determinant of the upper-left 3x3 block of a column-major 4x4 matrix.
 * @param {ArrayLike<number>} m (16)
 * @returns {number}
 * @example det3(matScale(2, 2, 2)) // 8
 */
export function det3(m) {
  return m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2]);
}

/**
 * Pure function. Applies a 4x4 column-major matrix to every vertex. A matrix with a negative determinant (a mirror)
 * reverses the vertex order of each triangle so the faces still point outward.
 * @param {Float32Array} tri (9n)
 * @param {ArrayLike<number>} m (16) column-major
 * @returns {Float32Array} (9n) new array
 * @example transformTriangles(new Float32Array([0,0,0, 1,0,0, 0,1,0]), matTranslation(0, 0, 5)).slice(0, 3) // [0, 0, 5]
 */
export function transformTriangles(tri, m) {
  const out = new Float32Array(tri.length);
  const flip = det3(m) < 0;
  for (let i = 0; i < tri.length; i += 3) {
    const x = tri[i], y = tri[i + 1], z = tri[i + 2];
    out[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
    out[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
    out[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
  }
  if (flip) swapVertices(out);
  return out;
}

/** Command. Swaps vertex 1 and vertex 2 of every triangle in place (flips the winding). */
function swapVertices(tri) {
  for (let t = 0; t < tri.length; t += FLOATS_PER_TRIANGLE) {
    for (let a = 0; a < 3; a++) {
      const tmp = tri[t + 3 + a];
      tri[t + 3 + a] = tri[t + 6 + a];
      tri[t + 6 + a] = tmp;
    }
  }
}

/**
 * Pure function. Flips the winding of every triangle (inside out).
 * @param {Float32Array} tri (9n)
 * @returns {Float32Array} (9n) new array
 * @example flipWinding(new Float32Array([0,0,0, 1,0,0, 0,1,0])) // [0,0,0, 0,1,0, 1,0,0]
 */
export function flipWinding(tri) {
  const out = tri.slice();
  swapVertices(out);
  return out;
}

/**
 * Pure function. Concatenates several soups.
 * @param {Float32Array[]} meshes each (9n_i)
 * @returns {Float32Array} (9 * sum n_i)
 * @example mergeTriangles([new Float32Array(9), new Float32Array(18)]).length // 27
 */
export function mergeTriangles(meshes) {
  const out = new Float32Array(meshes.reduce((sum, m) => sum + m.length, 0));
  let offset = 0;
  for (const m of meshes) {
    out.set(m, offset);
    offset += m.length;
  }
  return out;
}

// ---- matrices (column-major 4x4) ----

/**
 * Pure function. Translation matrix.
 * @example matTranslation(1, 2, 3)[12] // 1
 */
export const matTranslation = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];

/**
 * Pure function. Scale matrix.
 * @example matScale(2, 3, 4)[5] // 3
 */
export const matScale = (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];

/**
 * Pure function. Rotation about X (right-handed, radians).
 * @example matRotationX(Math.PI / 2)[6] // 1
 */
export const matRotationX = a => [1, 0, 0, 0, 0, Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1];

/**
 * Pure function. Rotation about Y (right-handed, radians).
 * @example matRotationY(Math.PI / 2)[8] // 1
 */
export const matRotationY = a => [Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1];

/**
 * Pure function. Rotation about Z (right-handed, radians): X axis towards Y axis.
 * @example matRotationZ(Math.PI / 2)[1] // 1
 */
export const matRotationZ = a => [Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/**
 * Pure function. Matrix product a * b (apply b first, then a), column-major.
 * @param {ArrayLike<number>} a (16)
 * @param {ArrayLike<number>} b (16)
 * @returns {number[]} (16)
 * @example matMultiply(matTranslation(1, 0, 0), matScale(2, 2, 2))[12] // 1
 */
export function matMultiply(a, b) {
  const out = new Array(16).fill(0);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + row] * b[col * 4 + k];
      out[col * 4 + row] = sum;
    }
  }
  return out;
}

/**
 * Pure function. Rotation matrix taking unit vector `from` onto unit vector `to` (Rodrigues' formula).
 * @param {number[]} from [x, y, z] unit
 * @param {number[]} to [x, y, z] unit
 * @returns {number[]} (16) column-major
 * @example matRotationBetween([0, 0, 1], [0, 0, -1]) // 180 degree turn about an axis perpendicular to Z
 */
export function matRotationBetween(from, to) {
  const [ax, ay, az] = from, [bx, by, bz] = to;
  const vx = ay * bz - az * by, vy = az * bx - ax * bz, vz = ax * by - ay * bx;
  const c = ax * bx + ay * by + az * bz;
  if (c < -1 + 1e-9) {
    // opposite vectors: any axis perpendicular to `from` works
    const perp = Math.abs(ax) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    const px = ay * perp[2] - az * perp[1], py = az * perp[0] - ax * perp[2], pz = ax * perp[1] - ay * perp[0];
    const n = Math.hypot(px, py, pz);
    const [ux, uy, uz] = [px / n, py / n, pz / n];
    return [2 * ux * ux - 1, 2 * ux * uy, 2 * ux * uz, 0, 2 * ux * uy, 2 * uy * uy - 1, 2 * uy * uz, 0, 2 * ux * uz, 2 * uy * uz, 2 * uz * uz - 1, 0, 0, 0, 0, 1];
  }
  const k = 1 / (1 + c);
  return [
    vx * vx * k + c, vy * vx * k + vz, vz * vx * k - vy, 0,
    vx * vy * k - vz, vy * vy * k + c, vz * vy * k + vx, 0,
    vx * vz * k + vy, vy * vz * k - vx, vz * vz * k + c, 0,
    0, 0, 0, 1,
  ];
}

// ---- welding, volume, manifold check ----

/**
 * Pure function. Welds coincident vertices (within WELD_GRID_MM) into an indexed mesh.
 * @param {Float32Array} tri (9n)
 * @returns {{vertices: Float32Array, indices: Uint32Array}} vertices (3m) xyz, indices (3n) into vertices
 * @example weld(new Float32Array([0,0,0, 1,0,0, 0,1,0,  0,0,0, 0,1,0, 0,0,1])).vertices.length // 12 (4 vertices)
 */
export function weld(tri) {
  const ids = new Map();
  const vertices = [];
  const indices = new Uint32Array(tri.length / 3);
  for (let i = 0; i < indices.length; i++) {
    const x = tri[i * 3], y = tri[i * 3 + 1], z = tri[i * 3 + 2];
    const key = `${Math.round(x / WELD_GRID_MM)},${Math.round(y / WELD_GRID_MM)},${Math.round(z / WELD_GRID_MM)}`;
    let id = ids.get(key);
    if (id === undefined) {
      id = vertices.length / 3;
      ids.set(key, id);
      vertices.push(x, y, z);
    }
    indices[i] = id;
  }
  return {vertices: Float32Array.from(vertices), indices};
}

/**
 * Pure function. Signed volume (mm3) by the divergence theorem. Positive for a closed mesh with outward counter-clockwise faces.
 * @param {Float32Array} tri (9n)
 * @returns {number}
 * @example volume(boxTriangles) // 1000 for a 10 mm cube
 */
export function volume(tri) {
  let sum = 0;
  for (let i = 0; i < tri.length; i += FLOATS_PER_TRIANGLE) {
    const ax = tri[i], ay = tri[i + 1], az = tri[i + 2];
    const bx = tri[i + 3], by = tri[i + 4], bz = tri[i + 5];
    const cx = tri[i + 6], cy = tri[i + 7], cz = tri[i + 8];
    sum += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  return sum / 6;
}

/**
 * Pure function. Total surface area (mm2).
 * @param {Float32Array} tri (9n)
 * @returns {number}
 * @example surfaceArea(new Float32Array([0,0,0, 2,0,0, 0,2,0])) // 2
 */
export function surfaceArea(tri) {
  let sum = 0;
  for (let i = 0; i < tri.length; i += FLOATS_PER_TRIANGLE) {
    const [ux, uy, uz] = [tri[i + 3] - tri[i], tri[i + 4] - tri[i + 1], tri[i + 5] - tri[i + 2]];
    const [vx, vy, vz] = [tri[i + 6] - tri[i], tri[i + 7] - tri[i + 1], tri[i + 8] - tri[i + 2]];
    sum += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
  }
  return sum;
}

/**
 * Pure function. Edge report of a soup: how many directed edges lack their opposite twin, how many undirected edges are shared by
 * more than two faces, and how many triangles are degenerate (repeated vertex or zero area).
 * @param {Float32Array} tri (9n)
 * @returns {{triangles: number, degenerate: number, openEdges: number, nonManifoldEdges: number, inconsistentEdges: number}}
 *   openEdges: undirected edges used once; nonManifoldEdges: used more than twice; inconsistentEdges: used twice in the SAME direction (flipped neighbour).
 * @example meshReport(boxTriangles) // {triangles: 12, degenerate: 0, openEdges: 0, nonManifoldEdges: 0, inconsistentEdges: 0}
 */
export function meshReport(tri) {
  const {indices} = weld(tri);
  const n = indices.length / 3;
  const forward = new Map(); // "a,b" with a<b -> count of triangles using the edge as a->b
  const backward = new Map(); // ... as b->a
  let degenerate = 0;
  for (let t = 0; t < n; t++) {
    const idx = [indices[t * 3], indices[t * 3 + 1], indices[t * 3 + 2]];
    if (idx[0] === idx[1] || idx[1] === idx[2] || idx[0] === idx[2] || triangleArea2(tri, t) < DEGENERATE_AREA_MM2) {
      degenerate++;
      continue;
    }
    for (let e = 0; e < 3; e++) {
      const a = idx[e], b = idx[(e + 1) % 3];
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      const map = a < b ? forward : backward;
      map.set(key, (map.get(key) || 0) + 1);
    }
  }
  let openEdges = 0, nonManifoldEdges = 0, inconsistentEdges = 0;
  for (const key of new Set([...forward.keys(), ...backward.keys()])) {
    const f = forward.get(key) || 0, b = backward.get(key) || 0;
    if (f + b === 1) openEdges++;
    else if (f + b > 2) nonManifoldEdges++;
    else if (f === 2 || b === 2) inconsistentEdges++;
  }
  return {triangles: n, degenerate, openEdges, nonManifoldEdges, inconsistentEdges};
}

/** Pure function. Squared length of the cross product (4 x area^2) of triangle `t`. */
function triangleArea2(tri, t) {
  const i = t * FLOATS_PER_TRIANGLE;
  const [ux, uy, uz] = [tri[i + 3] - tri[i], tri[i + 4] - tri[i + 1], tri[i + 5] - tri[i + 2]];
  const [vx, vy, vz] = [tri[i + 6] - tri[i], tri[i + 7] - tri[i + 1], tri[i + 8] - tri[i + 2]];
  const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
  return cx * cx + cy * cy + cz * cz;
}

/**
 * Pure function. True if the soup is a closed, consistently oriented 2-manifold surface: every edge is shared by exactly two triangles
 * running in opposite directions, and there are no degenerate triangles.
 * @param {Float32Array} tri (9n)
 * @returns {boolean}
 * @example isClosed(boxTriangles) // true
 */
export function isClosed(tri) {
  if (tri.length === 0) return false;
  const r = meshReport(tri);
  return r.degenerate === 0 && r.openEdges === 0 && r.nonManifoldEdges === 0 && r.inconsistentEdges === 0;
}

// ---- placement helpers ----

/**
 * Pure function. Translates so the lowest point is at z = 0.
 * @param {Float32Array} tri (9n)
 * @returns {Float32Array} (9n)
 * @example bounds(dropToBed(cubeAtZ5)).minZ // 0
 */
export function dropToBed(tri) {
  return transformTriangles(tri, matTranslation(0, 0, -bounds(tri).minZ));
}

/**
 * Pure function. Translates so the XY centre of the bounding box is at (0, 0); z is unchanged.
 * @param {Float32Array} tri (9n)
 * @returns {Float32Array} (9n)
 * @example bounds(centerXY(cubeAt10_10)).min // [-5, -5, z]
 */
export function centerXY(tri) {
  const b = bounds(tri);
  return transformTriangles(tri, matTranslation(-(b.minX + b.maxX) / 2, -(b.minY + b.maxY) / 2, 0));
}

/**
 * Pure function. Unit outward normal of triangle `faceIndex` (zero vector for a degenerate triangle).
 * @param {Float32Array} tri (9n)
 * @param {number} faceIndex triangle index
 * @returns {number[]} [nx, ny, nz]
 * @example faceNormal(new Float32Array([0,0,0, 1,0,0, 0,1,0]), 0) // [0, 0, 1]
 */
export function faceNormal(tri, faceIndex) {
  const i = faceIndex * FLOATS_PER_TRIANGLE;
  if (i < 0 || i + FLOATS_PER_TRIANGLE > tri.length) throw new Error(`face ${faceIndex} out of range`);
  const [ux, uy, uz] = [tri[i + 3] - tri[i], tri[i + 4] - tri[i + 1], tri[i + 5] - tri[i + 2]];
  const [vx, vy, vz] = [tri[i + 6] - tri[i], tri[i + 7] - tri[i + 1], tri[i + 8] - tri[i + 2]];
  const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  const len = Math.hypot(...n);
  return len === 0 ? [0, 0, 0] : n.map(v => v / len);
}

/**
 * Pure function. Matrix that rotates the mesh so triangle `faceIndex` lies flat on the bed (its normal points to -Z). Apply with
 * transformTriangles, then dropToBed.
 * @param {Float32Array} tri (9n)
 * @param {number} faceIndex triangle index
 * @returns {number[]} (16) column-major
 * @example transformTriangles(tri, lowestFaceFlatRotation(tri, 3)) // face 3 now faces down
 */
export function lowestFaceFlatRotation(tri, faceIndex) {
  const normal = faceNormal(tri, faceIndex);
  if (normal[0] === 0 && normal[1] === 0 && normal[2] === 0) throw new Error(`face ${faceIndex} is degenerate`);
  return matRotationBetween(normal, [0, 0, -1]);
}
