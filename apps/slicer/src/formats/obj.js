/**
 * Wavefront OBJ reader (geometry only: `v` and `f`). Pure JS, no DOM.
 */
import {assertSoup, FLOATS_PER_TRIANGLE} from "./mesh.js";

/**
 * Pure function. Resolves one OBJ face index token ("12", "12/3", "12//4", "-1/-1/-1") to a zero-based vertex index.
 * Negative indices count back from the last vertex defined so far.
 * @param {string} token
 * @param {number} vertexCount vertices defined so far
 * @param {number} lineNumber 1-based, for the error message
 * @returns {number} zero-based index
 * @example resolveObjIndex("-1/2/3", 8, 1) // 7
 * @example resolveObjIndex("3//1", 8, 1) // 2
 */
export function resolveObjIndex(token, vertexCount, lineNumber) {
  const raw = parseInt(token, 10); // parseInt stops at the first "/"
  if (!Number.isInteger(raw) || raw === 0) throw new Error(`OBJ line ${lineNumber}: bad vertex index "${token}"`);
  const index = raw > 0 ? raw - 1 : vertexCount + raw;
  if (index < 0 || index >= vertexCount) throw new Error(`OBJ line ${lineNumber}: vertex index ${raw} out of range (${vertexCount} vertices so far)`);
  return index;
}

/**
 * Pure function. Parses OBJ text. Faces with more than 3 vertices are triangulated as a fan around their first vertex
 * (correct for convex polygons, the usual case). Objects and groups are merged into one mesh.
 * @param {string} text
 * @returns {Float32Array} (9n)
 * @example parseObj("v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nf 1 2 3 4").length // 18 (a quad -> 2 triangles)
 */
export function parseObj(text) {
  const positions = [];
  const out = [];
  const lines = text.split(/\r?\n/);
  for (let ln = 0; ln < lines.length; ln++) {
    const line = lines[ln];
    const first = line.charCodeAt(0);
    if (first !== 118 /* v */ && first !== 102 /* f */) continue; // fast skip: only "v " and "f " lines matter
    const parts = line.trim().split(/\s+/);
    if (parts[0] === "v") {
      if (parts.length < 4) throw new Error(`OBJ line ${ln + 1}: vertex needs 3 coordinates`);
      const xyz = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
      if (!xyz.every(Number.isFinite)) throw new Error(`OBJ line ${ln + 1}: bad vertex coordinate`);
      positions.push(xyz);
    } else if (parts[0] === "f") {
      if (parts.length < 4) throw new Error(`OBJ line ${ln + 1}: face needs at least 3 vertices`);
      const idx = parts.slice(1).map(p => resolveObjIndex(p, positions.length, ln + 1));
      for (let k = 1; k + 1 < idx.length; k++) out.push(...positions[idx[0]], ...positions[idx[k]], ...positions[idx[k + 1]]);
    }
  }
  if (out.length === 0) throw new Error("OBJ contains no faces");
  if (out.length % FLOATS_PER_TRIANGLE !== 0) throw new Error("internal: OBJ triangle buffer misaligned");
  return assertSoup(Float32Array.from(out));
}
