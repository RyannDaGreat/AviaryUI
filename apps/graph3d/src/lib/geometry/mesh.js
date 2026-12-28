/**
 * Small shared helpers for indexed triangle meshes held in typed arrays (no three.js).
 * positions: Float32Array|Float64Array [N*3] (x, y, z); indices: Uint32Array [T*3].
 */

/**
 * Pure function. Sums the raw (area-weighted, length = 2 * area) face normals of every triangle into its vertices.
 * Face normal of (a, b, c) is (b - a) x (c - a), so counter-clockwise triangles face the viewer.
 *
 * @param {Float32Array|Float64Array} positions - [N*3] (x, y, z)
 * @param {Uint32Array|number[]} indices - [T*3]
 * @returns {Float64Array} [N*3] accumulated (unnormalized) normals
 *
 * @example accumulateFaceNormals(new Float32Array([0,0,0, 1,0,0, 0,1,0]), [0, 1, 2]) // Float64Array [0,0,1, 0,0,1, 0,0,1]
 */
export function accumulateFaceNormals(positions, indices) {
  const acc = new Float64Array(positions.length);
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3;
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const k of [a, b, c]) { acc[k] += nx; acc[k + 1] += ny; acc[k + 2] += nz; }
  }
  return acc;
}

/**
 * Command (mutates `normals` and `indices` in place). Turns a mesh inside out: negates every normal and swaps
 * the 2nd and 3rd index of every triangle so the winding agrees with the new normals.
 *
 * @param {Float32Array} normals - [N*3]
 * @param {Uint32Array} indices - [T*3]
 */
export function flipMesh(normals, indices) {
  for (let i = 0; i < normals.length; i++) normals[i] = -normals[i];
  for (let t = 0; t < indices.length; t += 3) { const b = indices[t + 1]; indices[t + 1] = indices[t + 2]; indices[t + 2] = b; }
}

/**
 * Pure function. Returns a copy of a typed array grown to at least `need` elements (doubling), or the array
 * itself when it is already big enough. Lets builders append without knowing the final size.
 *
 * @param {Float32Array|Uint32Array} arr
 * @param {number} need - required length
 * @returns {Float32Array|Uint32Array}
 *
 * @example grow(new Float32Array(4), 5).length // 8
 * @example grow(new Float32Array(4), 3).length // 4 (same array)
 */
export function grow(arr, need) {
  if (need <= arr.length) return arr;
  const bigger = new arr.constructor(Math.max(need, arr.length * 2));
  bigger.set(arr);
  return bigger;
}
