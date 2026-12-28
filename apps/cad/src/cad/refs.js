/**
 * Edge and face references picked in the viewport (see EdgeRef / FaceRef in model.js), and matching them back to the
 * edges and faces of a rebuilt body. Pure.
 */

const SAME_POINT = 1e-3;  // relative to the model size: refs and edges closer than this are the same place
const PARALLEL = 0.999;  // |cos| of the angle between tangents (or normals) that still counts as parallel (about 2.5°)

/** Pure function. Dot product of two 3-vectors. @example dot([1, 2, 3], [4, 5, 6]) // 32 */
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Pure function. Distance between two 3D points. @example distance([0, 0, 0], [3, 4, 0]) // 5 */
export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/**
 * Pure function. An EdgeRef for an edge of the kernel's edgeInfo list.
 *
 * @param {{midpoint: number[], tangent: number[]}} edge
 * @returns {{p: number[], t: number[]}}
 *
 * @example edgeRef({midpoint: [1, 2, 3], tangent: [0, 0, 1], length: 4}) // {p: [1, 2, 3], t: [0, 0, 1]}
 */
export function edgeRef(edge) {
  return {p: [...edge.midpoint], t: [...edge.tangent]};
}

/**
 * Pure function. Index of the edge a ref names: nearest midpoint with a parallel tangent, within tolerance; -1 if none.
 *
 * @param {{p: number[], t: number[]}} ref
 * @param {{midpoint: number[], tangent: number[]}[]} edges - A body's edgeInfo
 * @param {number} size - Model size (bounding box diagonal), for the tolerance
 * @returns {number}
 *
 * @example
 *   const edges = [{midpoint: [0, 0, 0], tangent: [1, 0, 0]}, {midpoint: [5, 0, 0], tangent: [0, 1, 0]}];
 *   matchEdge({p: [5, 0.001, 0], t: [0, -1, 0]}, edges, 100) // 1
 * @example matchEdge({p: [9, 9, 9], t: [1, 0, 0]}, [{midpoint: [0, 0, 0], tangent: [1, 0, 0]}], 100) // -1
 */
export function matchEdge(ref, edges, size) {
  let best = -1, bestDistance = SAME_POINT * size;
  edges.forEach((edge, index) => {
    const gap = distance(ref.p, edge.midpoint);
    if (gap <= bestDistance && Math.abs(dot(ref.t, edge.tangent)) >= PARALLEL) { best = index; bestDistance = gap; }
  });
  return best;
}

/**
 * Pure function. Index of the face a ref names: a face whose normal is parallel to the ref's and whose centre is nearest
 * the ref point among planar faces that contain it within tolerance (other face kinds: nearest centre). -1 if none.
 *
 * @param {{p: number[], n: number[]}} ref
 * @param {{kind: string, center: number[], normal?: number[], origin?: number[]}[]} faces - A body's faces
 * @param {number} size - Model size, for the tolerance
 * @returns {number}
 *
 * @example
 *   const faces = [{kind: "plane", center: [0, 0, 10], normal: [0, 0, 1], origin: [0, 0, 10]}, {kind: "plane", center: [0, 0, 0], normal: [0, 0, -1], origin: [0, 0, 0]}];
 *   matchFace({p: [3, 4, 10], n: [0, 0, 1]}, faces, 100) // 0
 */
export function matchFace(ref, faces, size) {
  let best = -1, bestDistance = Infinity;
  faces.forEach((face, index) => {
    if (face.kind === "plane") {
      if (!face.normal || dot(ref.n, face.normal) < PARALLEL) return;
      const offset = Math.abs(dot([ref.p[0] - face.origin[0], ref.p[1] - face.origin[1], ref.p[2] - face.origin[2]], face.normal));
      if (offset > SAME_POINT * size) return;
    }
    const gap = distance(ref.p, face.center);
    if (gap < bestDistance) { best = index; bestDistance = gap; }
  });
  return best;
}

/**
 * Pure function. Bounding-box diagonal of a kernel result (1 when empty), the scale for tolerances.
 *
 * @param {{bbox?: {min: number[], max: number[]}}} result
 * @returns {number}
 *
 * @example modelSize({bbox: {min: [0, 0, 0], max: [3, 4, 0]}}) // 5
 * @example modelSize({}) // 1
 */
export function modelSize(result) {
  return result?.bbox ? Math.max(1, distance(result.bbox.min, result.bbox.max)) : 1;
}
