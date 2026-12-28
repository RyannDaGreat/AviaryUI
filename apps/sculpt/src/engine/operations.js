/**
 * Whole-mesh operations: Loop subdivision (multiresolution detail everywhere at once), and mask and paint edits.
 * The mesh-to-mesh functions are pure over MeshData; the per-vertex ones read a SculptMesh's adjacency.
 */

/**
 * Pure function. Subdivide every triangle into four. smooth = Loop subdivision (Loop 1987: new edge points 3/8 of
 * the edge's ends + 1/8 of the opposite corners; old points relaxed with Warren's beta = 3/(8n), 3/16 for n = 3);
 * otherwise plain midpoints, which keep the shape exactly. Open borders and edges with more than two faces use
 * midpoint and border rules. Colours and mask are interpolated linearly (paint stays crisp).
 *
 * @param {{positions: Float32Array, indices: Uint32Array, colors?: Float32Array, mask?: Float32Array}} mesh
 * @param {boolean} smooth
 * @returns {{positions: Float32Array, indices: Uint32Array, colors: Float32Array, mask: Float32Array}}
 *
 * @example subdivide({positions: new Float32Array([0,0,0, 1,0,0, 0,1,0]), indices: new Uint32Array([0, 1, 2])}, false).indices.length // 12
 * @example Array.from(subdivide({positions: new Float32Array([0,0,0, 2,0,0, 0,2,0]), indices: new Uint32Array([0, 1, 2])}, true).positions.slice(9, 12)) // [1, 0, 0]
 */
export function subdivide(mesh, smooth) {
  const P = mesh.positions, I = mesh.indices, V = P.length / 3, T = I.length / 3;
  const C = mesh.colors ?? new Float32Array(V * 3).fill(1), M = mesh.mask ?? new Float32Array(V);
  const edgeIndex = new Map(), edgeEnds = [], edgeOpp = [], edgeCount = [];
  const faceEdges = new Uint32Array(T * 3);
  for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) {
    const a = I[t * 3 + k], b = I[t * 3 + (k + 1) % 3], c = I[t * 3 + (k + 2) % 3];
    const key = Math.min(a, b) * V + Math.max(a, b);
    let e = edgeIndex.get(key);
    if (e === undefined) { e = edgeEnds.length / 2; edgeIndex.set(key, e); edgeEnds.push(a, b); edgeOpp.push(c, -1); edgeCount.push(0); }
    else if (edgeCount[e] === 1) edgeOpp[e * 2 + 1] = c;
    edgeCount[e]++;
    faceEdges[t * 3 + k] = e;
  }
  const E = edgeCount.length, outV = V + E;
  const pos = new Float32Array(outV * 3), col = new Float32Array(outV * 3), mask = new Float32Array(outV);
  // even (old) vertices
  if (smooth) {
    const sum = new Float64Array(V * 3), valence = new Uint32Array(V), border = new Float64Array(V * 3), borderCount = new Uint32Array(V);
    for (let e = 0; e < E; e++) {
      const a = edgeEnds[e * 2], b = edgeEnds[e * 2 + 1];
      for (let k = 0; k < 3; k++) { sum[a * 3 + k] += P[b * 3 + k]; sum[b * 3 + k] += P[a * 3 + k]; }
      valence[a]++; valence[b]++;
      if (edgeCount[e] !== 2) {
        for (let k = 0; k < 3; k++) { border[a * 3 + k] += P[b * 3 + k]; border[b * 3 + k] += P[a * 3 + k]; }
        borderCount[a]++; borderCount[b]++;
      }
    }
    for (let v = 0; v < V; v++) {
      if (borderCount[v] === 2) { for (let k = 0; k < 3; k++) pos[v * 3 + k] = 0.75 * P[v * 3 + k] + 0.125 * border[v * 3 + k]; continue; }
      if (borderCount[v] > 0 || valence[v] === 0) { for (let k = 0; k < 3; k++) pos[v * 3 + k] = P[v * 3 + k]; continue; }  // corner of a border or non-manifold: keep
      const n = valence[v], beta = n === 3 ? 3 / 16 : 3 / (8 * n);
      for (let k = 0; k < 3; k++) pos[v * 3 + k] = (1 - n * beta) * P[v * 3 + k] + beta * sum[v * 3 + k];
    }
  } else pos.set(P);
  col.set(C.subarray(0, V * 3)); mask.set(M.subarray(0, V));
  // odd (edge) vertices
  for (let e = 0; e < E; e++) {
    const a = edgeEnds[e * 2], b = edgeEnds[e * 2 + 1], c = edgeOpp[e * 2], d = edgeOpp[e * 2 + 1], o = (V + e) * 3;
    const loop = smooth && edgeCount[e] === 2;
    for (let k = 0; k < 3; k++) {
      pos[o + k] = loop ? 0.375 * (P[a * 3 + k] + P[b * 3 + k]) + 0.125 * (P[c * 3 + k] + P[d * 3 + k]) : 0.5 * (P[a * 3 + k] + P[b * 3 + k]);
      col[o + k] = 0.5 * (C[a * 3 + k] + C[b * 3 + k]);
    }
    mask[V + e] = 0.5 * (M[a] + M[b]);
  }
  const indices = new Uint32Array(T * 12);
  for (let t = 0; t < T; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    const ab = V + faceEdges[t * 3], bc = V + faceEdges[t * 3 + 1], ca = V + faceEdges[t * 3 + 2];
    indices.set([a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca], t * 12);
  }
  return {positions: pos, indices, colors: col, mask};
}

/**
 * Query. A new mask after a whole-mesh mask operation.
 *
 * @param {import('./sculpt-mesh.js').SculptMesh} mesh
 * @param {"clear"|"fill"|"invert"|"grow"|"shrink"|"smooth"|"sharpen"} op
 * @returns {Float32Array} vertCount values
 */
export function maskOperation(mesh, op) {
  const n = mesh.vertCount, M = mesh.mask.subarray(0, n), out = new Float32Array(n);
  if (op === "clear") return out;
  if (op === "fill") return out.fill(1);
  if (op === "invert") { for (let v = 0; v < n; v++) out[v] = 1 - M[v]; return out; }
  if (op === "sharpen") { for (let v = 0; v < n; v++) out[v] = M[v] < 0.5 ? 0 : 1; return out; }
  const I = mesh.idx, vf = mesh.vf;
  for (let v = 0; v < n; v++) {
    let best = M[v], sum = 0, count = 0;
    for (const f of vf[v]) for (let k = 0; k < 3; k++) {
      const m = M[I[f * 3 + k]];
      if (op === "grow" ? m > best : op === "shrink" ? m < best : false) best = m;
      sum += m; count++;
    }
    out[v] = op === "smooth" ? (count ? sum / count : M[v]) : best;
  }
  return out;
}

/**
 * Query. New colours: every unmasked vertex painted `color` (mask blends).
 *
 * @param {import('./sculpt-mesh.js').SculptMesh} mesh
 * @param {number[]} color - Linear rgb
 * @returns {Float32Array} vertCount * 3 values
 */
export function paintFill(mesh, color) {
  const n = mesh.vertCount, out = mesh.col.slice(0, n * 3), M = mesh.mask;
  for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) out[v * 3 + k] += (color[k] - out[v * 3 + k]) * (1 - M[v]);
  return out;
}
