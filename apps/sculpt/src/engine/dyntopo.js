/**
 * Dynamic topology: split long edges under the brush so detail appears where the user sculpts. Edges are split longest
 * first (as in Blender's dyntopo), which keeps triangles well shaped. Splitting only appends vertices and triangles and
 * rewrites triangle slots, so the BVH and the undo record stay valid (see sculpt-mesh.js).
 */
import {pointTriangleDistanceSq} from "./sculpt-mesh.js";

const SPLIT_BUDGET = 6000;  // most edge splits per dab: keeps one dab under a frame even with a huge brush on a coarse mesh
const MAX_ROUNDS = 8;  // each round halves edge lengths, so 8 rounds refine 256x; more is never reached in practice

/**
 * Pure function. Triangles that contain both vertices a and b (the faces of edge a-b), given vertex-to-face lists.
 *
 * @param {number[][]} vf - Faces of each vertex
 * @param {number} a
 * @param {number} b
 * @returns {number[]}
 *
 * @example edgeFaces([[0, 1], [0, 2], [1, 2]], 0, 1) // [0]
 */
export function edgeFaces(vf, a, b) {
  const fa = vf[a], fb = vf[b], out = [];
  for (let i = 0; i < fa.length; i++) if (fb.includes(fa[i])) out.push(fa[i]);
  return out;
}

/**
 * Command. Split edge a-b of the mesh at its midpoint; every face on the edge becomes two (winding kept).
 *
 * @param {import('./sculpt-mesh.js').SculptMesh} mesh
 * @param {number} a
 * @param {number} b
 * @param {import('./history.js').StrokeRecord} record - Saves rewired slots for undo
 * @param {number[]} outTris - Receives the faces that changed or were added
 * @returns {number} the new vertex, or -1 if the edge no longer exists
 */
export function splitEdge(mesh, a, b, record, outTris) {
  const faces = edgeFaces(mesh.vf, a, b);
  if (!faces.length) return -1;
  const m = mesh.addMidpoint(a, b), I = mesh.idx;
  for (const f of faces) {
    record.touchTri(f);
    const p = [I[f * 3], I[f * 3 + 1], I[f * 3 + 2]];
    let k = 0;
    while (!((p[k] === a && p[(k + 1) % 3] === b) || (p[k] === b && p[(k + 1) % 3] === a))) k++;
    const u = p[k], v = p[(k + 1) % 3], w = p[(k + 2) % 3];  // u -> v is the split edge in this face's winding
    mesh.setTriangle(f, u, m, w);
    outTris.push(f, mesh.addTriangle(m, v, w));
  }
  return m;
}

/**
 * Command. Refine the mesh inside a sphere until no edge there is longer than `detail`.
 *
 * @param {import('./sculpt-mesh.js').SculptMesh} mesh
 * @param {number[]} tris - Triangles touching the sphere (from mesh.querySphere)
 * @param {{x:number,y:number,z:number}} center
 * @param {number} radius
 * @param {number} detail - Longest allowed edge (mesh units)
 * @param {import('./history.js').StrokeRecord} record
 * @param {number[]} outVerts - Receives the new vertices (need normals)
 * @returns {number} number of splits
 */
export function refine(mesh, tris, center, radius, detail, record, outVerts) {
  const detail2 = detail * detail, r2 = radius * radius, C = [center.x, center.y, center.z];
  let candidates = tris, splits = 0;
  for (let round = 0; round < MAX_ROUNDS && candidates.length && splits < SPLIT_BUDGET; round++) {
    const P = mesh.pos, I = mesh.idx, edges = new Map(), keyScale = mesh.vertCount + 1;
    for (const t of candidates) {
      if (pointTriangleDistanceSq(C, 0, P, I[t * 3] * 3, I[t * 3 + 1] * 3, I[t * 3 + 2] * 3) > r2) continue;
      for (let k = 0; k < 3; k++) {
        const a = I[t * 3 + k], b = I[t * 3 + (k + 1) % 3];
        const dx = P[a * 3] - P[b * 3], dy = P[a * 3 + 1] - P[b * 3 + 1], dz = P[a * 3 + 2] - P[b * 3 + 2], len2 = dx * dx + dy * dy + dz * dz;
        if (len2 <= detail2) continue;
        const lo = Math.min(a, b), hi = Math.max(a, b);
        edges.set(lo * keyScale + hi, len2);
      }
    }
    if (!edges.size) break;
    const order = [...edges].sort((x, y) => y[1] - x[1]);  // longest first
    const changed = [];
    for (const [key] of order) {
      if (splits >= SPLIT_BUDGET) break;
      const lo = Math.floor(key / keyScale), hi = key - lo * keyScale;
      const m = splitEdge(mesh, lo, hi, record, changed);
      if (m >= 0) { outVerts.push(m); splits++; }
    }
    candidates = changed;
  }
  return splits;
}
