// STL writers for triangle meshes in math coordinates. Pure.

const STL_HEADER_BYTES = 80; // fixed by the binary STL format
const STL_TRIANGLE_BYTES = 50; // normal + 3 vertices (12 float32) + uint16 attribute count

/**
 * Pure function. Calls visit(ax, ay, az, bx, by, bz, cx, cy, cz) for every triangle of every mesh.
 *
 * @param {{positions: Float32Array, indices?: Uint32Array}[]} meshes - positions [N*3]; indices [T*3] or absent (non-indexed)
 * @param {Function} visit
 * @returns {number} triangle count
 *
 * @example forEachTriangle([{positions: new Float32Array([0,0,0, 1,0,0, 0,1,0])}], () => {}) // 1
 */
export function forEachTriangle(meshes, visit) {
  let count = 0;
  for (const {positions: p, indices} of meshes) {
    const n = indices ? indices.length : p.length / 3;
    for (let t = 0; t + 2 < n; t += 3) {
      const [a, b, c] = indices ? [indices[t], indices[t + 1], indices[t + 2]] : [t, t + 1, t + 2];
      visit(p[3 * a], p[3 * a + 1], p[3 * a + 2], p[3 * b], p[3 * b + 1], p[3 * b + 2], p[3 * c], p[3 * c + 1], p[3 * c + 2]);
      count++;
    }
  }
  return count;
}

/**
 * Pure function. Unit normal of triangle abc (right-hand rule), [0, 0, 0] when degenerate.
 *
 * @returns {number[]} [nx, ny, nz]
 *
 * @example triangleNormal(0,0,0, 1,0,0, 0,1,0) // [0, 0, 1]
 */
export function triangleNormal(ax, ay, az, bx, by, bz, cx, cy, cz) {
  const [ux, uy, uz, vx, vy, vz] = [bx - ax, by - ay, bz - az, cx - ax, cy - ay, cz - az];
  const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  const len = Math.hypot(...n);
  return len > 0 ? n.map((x) => x / len) : [0, 0, 0];
}

/**
 * Pure function. Binary STL of the given meshes.
 *
 * @param {{positions: Float32Array, indices?: Uint32Array}[]} meshes
 * @returns {ArrayBuffer} 84 + 50 * triangles bytes
 *
 * @example meshesToBinarySTL([{positions: new Float32Array([0,0,0, 1,0,0, 0,1,0])}]).byteLength // 134
 */
export function meshesToBinarySTL(meshes) {
  const count = forEachTriangle(meshes, () => {});
  const buffer = new ArrayBuffer(STL_HEADER_BYTES + 4 + STL_TRIANGLE_BYTES * count);
  const view = new DataView(buffer);
  view.setUint32(STL_HEADER_BYTES, count, true);
  let offset = STL_HEADER_BYTES + 4;
  forEachTriangle(meshes, (...v) => {
    for (const x of [...triangleNormal(...v), ...v]) {
      view.setFloat32(offset, x, true);
      offset += 4;
    }
    offset += 2; // attribute byte count, 0
  });
  return buffer;
}

/**
 * Pure function. ASCII STL of the given meshes.
 *
 * @param {{positions: Float32Array, indices?: Uint32Array}[]} meshes
 * @returns {string}
 *
 * @example meshesToAsciiSTL([{positions: new Float32Array([0,0,0, 1,0,0, 0,1,0])}]).split("\n")[1]
 * // "facet normal 0 0 1"
 */
export function meshesToAsciiSTL(meshes) {
  const lines = ["solid graph"];
  forEachTriangle(meshes, (...v) => {
    lines.push(`facet normal ${triangleNormal(...v).join(" ")}`, "outer loop");
    for (let i = 0; i < 9; i += 3) lines.push(`vertex ${v[i]} ${v[i + 1]} ${v[i + 2]}`);
    lines.push("endloop", "endfacet");
  });
  lines.push("endsolid graph");
  return lines.join("\n");
}
