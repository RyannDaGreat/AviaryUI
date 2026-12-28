/**
 * Mesh post-processing and validation on raw MeshData arrays (positions Float32Array V*3, indices Uint32Array T*3):
 * non-manifold repair, debris removal, Taubin smoothing, normals, cavity, and a manifold / watertight checker.
 */

const TAUBIN_LAMBDA = 0.5; // shrink step of Taubin smoothing (Taubin 1995 recommends ~0.5)
const TAUBIN_MU = -0.53; // inflate step; |mu| slightly > lambda cancels the shrinkage
const DEGENERATE_AREA = 1e-12; // triangle area below this counts as degenerate (float32 positions near unit scale)

/**
 * Pure function. Compressed adjacency (CSR) of directed half-edges keyed by their start vertex.
 * For a closed oriented manifold, vertex v's out-neighbours are exactly its 1-ring.
 *
 * @param {number} vertexCount
 * @param {Uint32Array} indices
 * @returns {{offsets: Uint32Array, targets: Uint32Array, faces: Uint32Array}} half-edges of v are
 *   offsets[v]..offsets[v+1]; targets = end vertex, faces = 3 * triangle + corner of the start vertex
 *
 * @example halfEdges(3, new Uint32Array([0, 1, 2])).targets // Uint32Array [1, 2, 0]
 */
export function halfEdges(vertexCount, indices) {
  const offsets = new Uint32Array(vertexCount + 1);
  for (let i = 0; i < indices.length; i++) offsets[indices[i] + 1]++;
  for (let v = 0; v < vertexCount; v++) offsets[v + 1] += offsets[v];
  const fill = offsets.slice(0, vertexCount);
  const targets = new Uint32Array(indices.length);
  const faces = new Uint32Array(indices.length);
  for (let t = 0; t < indices.length; t += 3) {
    for (let c = 0; c < 3; c++) {
      const a = indices[t + c], b = indices[t + ((c + 1) % 3)];
      const k = fill[a]++;
      targets[k] = b;
      faces[k] = t + c;
    }
  }
  return { offsets, targets, faces };
}

/**
 * Pure function. Twin of every half-edge (corner index 3t+c, edge from corner c to c+1). Edges shared by more than two
 * triangles (non-manifold, from two surface sheets touching) are paired geometrically: each face is matched with the
 * nearest oppositely-oriented face when rotating around the edge into the solid, so touching sheets separate.
 *
 * @param {Float32Array} positions
 * @param {Uint32Array} indices
 * @returns {Int32Array} twin corner per corner (-1 = boundary)
 *
 * @example // two triangles sharing edge 1-2 (a square split in half):
 * @example halfEdgeTwins(new Float32Array([0,0,0, 1,0,0, 0,1,0, 1,1,0]), new Uint32Array([0,1,2, 2,1,3])) // Int32Array [-1, 3, -1, 1, -1, -1]
 */
export function halfEdgeTwins(positions, indices) {
  const vertexCount = positions.length / 3;
  const he = halfEdges(vertexCount, indices);
  const twins = new Int32Array(indices.length).fill(-1);
  const group = [];
  for (let a = 0; a < vertexCount; a++) {
    for (let k = he.offsets[a]; k < he.offsets[a + 1]; k++) {
      const b = he.targets[k];
      if (twins[he.faces[k]] !== -1) continue;
      // Fast path: exactly one a->b and one b->a (the manifold case).
      let fwdCount = 0, bwdCount = 0, bwdCorner = -1;
      for (let m = he.offsets[a]; m < he.offsets[a + 1]; m++) if (he.targets[m] === b) fwdCount++;
      for (let m = he.offsets[b]; m < he.offsets[b + 1]; m++) if (he.targets[m] === a) { bwdCount++; bwdCorner = he.faces[m]; }
      if (fwdCount === 1 && bwdCount === 1) { twins[he.faces[k]] = bwdCorner; twins[bwdCorner] = he.faces[k]; continue; }
      // Collect all half-edges on undirected edge {a, b}: a->b from a's list, b->a from b's list.
      group.length = 0;
      for (let m = he.offsets[a]; m < he.offsets[a + 1]; m++) if (he.targets[m] === b) group.push(he.faces[m]);
      const forward = group.length;
      for (let m = he.offsets[b]; m < he.offsets[b + 1]; m++) if (he.targets[m] === a) group.push(he.faces[m]);
      const backward = group.length - forward;
      if (forward !== backward) {
        if (forward + backward === 1) continue; // open boundary edge
        throw new Error(`halfEdgeTwins: inconsistent winding on edge ${a}-${b} (${forward} forward, ${backward} backward)`);
      }
      if (forward === 1) { twins[group[0]] = group[1]; twins[group[1]] = group[0]; continue; }
      pairAroundEdge(positions, indices, a, b, group, forward, twins);
    }
  }
  return twins;
}

/**
 * Command. Pairs the faces around a non-manifold edge a-b (writes into `twins`). Faces are sorted by the angle of their
 * third vertex around the axis a->b; a forward face's normal points toward increasing angle, so its solid side (and its
 * mate) is the next face at decreasing angle.
 *
 * @param {Float32Array} positions
 * @param {Uint32Array} indices
 * @param {number} a - edge start vertex
 * @param {number} b - edge end vertex
 * @param {number[]} group - corners: first `forward` run a->b, the rest b->a
 * @param {number} forward - count of a->b corners
 * @param {Int32Array} twins - output (mutated)
 */
function pairAroundEdge(positions, indices, a, b, group, forward, twins) {
  const ax = positions[3 * a], ay = positions[3 * a + 1], az = positions[3 * a + 2];
  let ex = positions[3 * b] - ax, ey = positions[3 * b + 1] - ay, ez = positions[3 * b + 2] - az;
  const el = Math.hypot(ex, ey, ez);
  ex /= el; ey /= el; ez /= el;
  // Reference frame (r1, r2) perpendicular to the edge.
  let r1x = Math.abs(ex) < 0.9 ? 1 : 0, r1y = Math.abs(ex) < 0.9 ? 0 : 1, r1z = 0;
  const de = r1x * ex + r1y * ey + r1z * ez;
  r1x -= de * ex; r1y -= de * ey; r1z -= de * ez;
  const rl = Math.hypot(r1x, r1y, r1z);
  r1x /= rl; r1y /= rl; r1z /= rl;
  const r2x = ey * r1z - ez * r1y, r2y = ez * r1x - ex * r1z, r2z = ex * r1y - ey * r1x;
  const items = group.map((corner, idx) => {
    const t = corner - (corner % 3);
    const w = indices[t + ((corner % 3) + 2) % 3]; // third vertex of the triangle
    const ux = positions[3 * w] - ax, uy = positions[3 * w + 1] - ay, uz = positions[3 * w + 2] - az;
    return { corner, isForward: idx < forward, angle: Math.atan2(ux * r2x + uy * r2y + uz * r2z, ux * r1x + uy * r1y + uz * r1z) };
  });
  items.sort((p, q) => p.angle - q.angle);
  for (let i = 0; i < items.length; i++) {
    if (!items[i].isForward) continue;
    const mate = items[(i - 1 + items.length) % items.length];
    if (mate.isForward) throw new Error(`pairAroundEdge: faces around edge ${a}-${b} do not alternate in orientation`);
    twins[items[i].corner] = mate.corner;
    twins[mate.corner] = items[i].corner;
  }
}

/**
 * Pure function. Makes a closed mesh 2-manifold: pairs faces on non-manifold edges and gives every separate fan of
 * faces around a vertex its own copy of that vertex. Copies start at the same position (touching sheets);
 * a smoothing pass afterwards pulls them apart.
 *
 * @param {{positions: Float32Array, indices: Uint32Array}} mesh - closed, consistently oriented
 * @returns {{positions: Float32Array, indices: Uint32Array, splitVertices: number}}
 *
 * @example // two tetrahedra sharing one vertex (bow-tie) -> that vertex is duplicated
 * @example // splitNonManifold(bowTie).splitVertices // 1
 */
export function splitNonManifold(mesh) {
  const { positions, indices } = mesh;
  const twins = halfEdgeTwins(positions, indices);
  const vertexCount = positions.length / 3;
  const newIndex = new Int32Array(indices.length).fill(-1);
  const seen = new Uint8Array(vertexCount);
  const extra = [];
  let next = vertexCount;
  for (let start = 0; start < indices.length; start++) {
    if (newIndex[start] !== -1) continue;
    const v = indices[start];
    const id = seen[v] ? next++ : v;
    if (seen[v]) extra.push(v);
    seen[v] = 1;
    // Walk the fan around v: incoming edge (prev corner -> v) has a twin starting at v in the neighbour face.
    let corner = start;
    do {
      newIndex[corner] = id;
      const t = corner - (corner % 3);
      const incoming = t + ((corner % 3) + 2) % 3;
      const twin = twins[incoming];
      if (twin < 0) throw new Error(`splitNonManifold: mesh is open at vertex ${v}`);
      corner = twin; // twin runs v -> prev, so its start corner is v
    } while (corner !== start && newIndex[corner] === -1);
  }
  const out = new Float32Array(next * 3);
  out.set(positions);
  for (let e = 0; e < extra.length; e++) out.set(positions.subarray(3 * extra[e], 3 * extra[e] + 3), 3 * (vertexCount + e));
  return { positions: out, indices: Uint32Array.from(newIndex), splitVertices: extra.length };
}

/**
 * Pure function. Connected components of triangles (shared vertex = connected). Union-find with path halving.
 *
 * @param {number} vertexCount
 * @param {Uint32Array} indices
 * @returns {{triangleComponent: Int32Array, sizes: number[]}} component id per triangle and triangle count per component
 *
 * @example triangleComponents(6, new Uint32Array([0,1,2, 3,4,5])).sizes // [1, 1]
 */
export function triangleComponents(vertexCount, indices) {
  const parent = new Int32Array(vertexCount);
  for (let i = 0; i < vertexCount; i++) parent[i] = i;
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  for (let t = 0; t < indices.length; t += 3) {
    const r0 = find(indices[t]), r1 = find(indices[t + 1]), r2 = find(indices[t + 2]);
    parent[r1] = r0; parent[find(r2)] = r0;
  }
  const label = new Int32Array(vertexCount).fill(-1);
  const sizes = [];
  const triangleComponent = new Int32Array(indices.length / 3);
  for (let t = 0; t < indices.length; t += 3) {
    const r = find(indices[t]);
    if (label[r] < 0) { label[r] = sizes.length; sizes.push(0); }
    triangleComponent[t / 3] = label[r];
    sizes[label[r]]++;
  }
  return { triangleComponent, sizes };
}

/**
 * Pure function. Drops connected components with fewer than `minTriangles` triangles and compacts the vertices.
 *
 * @param {{positions: Float32Array, indices: Uint32Array}} mesh
 * @param {number} minTriangles
 * @returns {{positions: Float32Array, indices: Uint32Array, removedComponents: number}}
 *
 * @example removeSmallComponents({positions: new Float32Array(18), indices: new Uint32Array([0,1,2, 3,4,5])}, 2).indices.length // 0
 */
export function removeSmallComponents(mesh, minTriangles) {
  const { positions, indices } = mesh;
  const vertexCount = positions.length / 3;
  const { triangleComponent, sizes } = triangleComponents(vertexCount, indices);
  if (sizes.every((s) => s >= minTriangles)) return { positions, indices, removedComponents: 0 };
  const remap = new Int32Array(vertexCount).fill(-1);
  const keptIdx = new Uint32Array(indices.length);
  let kept = 0, keptCount = 0;
  for (let t = 0; t < triangleComponent.length; t++) {
    if (sizes[triangleComponent[t]] < minTriangles) continue;
    for (let c = 0; c < 3; c++) {
      const v = indices[3 * t + c];
      if (remap[v] < 0) remap[v] = kept++;
      keptIdx[keptCount++] = remap[v];
    }
  }
  const outPos = new Float32Array(kept * 3);
  for (let v = 0; v < vertexCount; v++) if (remap[v] >= 0) outPos.set(positions.subarray(3 * v, 3 * v + 3), 3 * remap[v]);
  return { positions: outPos, indices: keptIdx.slice(0, keptCount), removedComponents: sizes.filter((s) => s < minTriangles).length };
}

/**
 * Near-pure function (mutates `positions` in place for speed). Taubin lambda|mu smoothing with the uniform umbrella
 * Laplacian: smooths noise without the shrinkage of plain Laplacian smoothing.
 *
 * @param {Float32Array} positions - V*3, mutated
 * @param {Uint32Array} indices
 * @param {number} iterations - lambda+mu pairs
 * @param {Float32Array} [weights] - optional per-vertex smoothing weight in [0, 1] (1 = full)
 * @returns {Float32Array} positions
 *
 * @example // taubinSmooth(mesh.positions, mesh.indices, 2) // a noisy sphere gets visibly smoother, radius kept
 */
export function taubinSmooth(positions, indices, iterations, weights) {
  const vertexCount = positions.length / 3;
  const { offsets, targets } = halfEdges(vertexCount, indices);
  const tmp = new Float32Array(positions.length);
  const step = (factor) => {
    for (let v = 0; v < vertexCount; v++) {
      const s = offsets[v], e = offsets[v + 1];
      let mx = 0, my = 0, mz = 0;
      for (let k = s; k < e; k++) { const u = 3 * targets[k]; mx += positions[u]; my += positions[u + 1]; mz += positions[u + 2]; }
      const inv = 1 / Math.max(e - s, 1);
      const f = weights ? factor * weights[v] : factor;
      tmp[3 * v] = positions[3 * v] + f * (mx * inv - positions[3 * v]);
      tmp[3 * v + 1] = positions[3 * v + 1] + f * (my * inv - positions[3 * v + 1]);
      tmp[3 * v + 2] = positions[3 * v + 2] + f * (mz * inv - positions[3 * v + 2]);
    }
    positions.set(tmp);
  };
  for (let i = 0; i < iterations; i++) { step(TAUBIN_LAMBDA); step(TAUBIN_MU); }
  return positions;
}

/**
 * Pure function. Area-weighted vertex normals (unit length).
 *
 * @param {Float32Array} positions
 * @param {Uint32Array} indices
 * @returns {Float32Array} V*3
 *
 * @example vertexNormals(new Float32Array([0,0,0, 1,0,0, 0,1,0]), new Uint32Array([0,1,2])) // Float32Array [0,0,1, 0,0,1, 0,0,1]
 */
export function vertexNormals(positions, indices) {
  const n = new Float32Array(positions.length);
  for (let t = 0; t < indices.length; t += 3) {
    const a = 3 * indices[t], b = 3 * indices[t + 1], c = 3 * indices[t + 2];
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const k of [a, b, c]) { n[k] += nx; n[k + 1] += ny; n[k + 2] += nz; }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
  }
  return n;
}

/**
 * Pure function. Per-vertex cavity in roughly [-1, 1]: positive in creases and pits, negative on ridges. Computed from
 * the umbrella Laplacian along the normal (scaled by mean edge length), then blurred `blur` times over the 1-ring.
 *
 * @param {Float32Array} positions
 * @param {Uint32Array} indices
 * @param {Float32Array} normals
 * @param {number} blur - blur iterations (more = broader, softer cavity)
 * @returns {Float32Array} V
 *
 * @example // cavityField(p, i, vertexNormals(p, i), 2) is ~0 on a sphere and > 0 inside a crease
 */
export function cavityField(positions, indices, normals, blur) {
  const vertexCount = positions.length / 3;
  const { offsets, targets } = halfEdges(vertexCount, indices);
  let cav = new Float32Array(vertexCount);
  for (let v = 0; v < vertexCount; v++) {
    let mx = 0, my = 0, mz = 0, len = 0;
    const px = positions[3 * v], py = positions[3 * v + 1], pz = positions[3 * v + 2];
    for (let k = offsets[v]; k < offsets[v + 1]; k++) {
      const u = 3 * targets[k];
      const dx = positions[u] - px, dy = positions[u + 1] - py, dz = positions[u + 2] - pz;
      mx += dx; my += dy; mz += dz; len += Math.hypot(dx, dy, dz);
    }
    const count = offsets[v + 1] - offsets[v];
    if (count === 0) continue;
    cav[v] = (mx * normals[3 * v] + my * normals[3 * v + 1] + mz * normals[3 * v + 2]) / len;
  }
  let tmp = new Float32Array(vertexCount);
  for (let b = 0; b < blur; b++) {
    for (let v = 0; v < vertexCount; v++) {
      let s = cav[v];
      for (let k = offsets[v]; k < offsets[v + 1]; k++) s += cav[targets[k]];
      tmp[v] = s / (offsets[v + 1] - offsets[v] + 1);
    }
    [cav, tmp] = [tmp, cav];
  }
  return cav;
}

/**
 * Pure function. Merges vertices closer than `epsilon` (quantised position hash) and drops triangles that collapse.
 *
 * @param {Float32Array} positions
 * @param {Uint32Array} indices
 * @param {number} epsilon - merge distance (quantisation step)
 * @returns {{positions: Float32Array, indices: Uint32Array}}
 *
 * @example weldVertices(new Float32Array([0,0,0, 1,0,0, 0,1,0, 1,0,0]), new Uint32Array([0,1,2, 3,2,0]), 1e-6).positions.length // 9
 */
export function weldVertices(positions, indices, epsilon) {
  const inv = 1 / epsilon;
  const map = new Map();
  const remap = new Uint32Array(positions.length / 3);
  const out = [];
  for (let v = 0; v < positions.length / 3; v++) {
    const key = `${Math.round(positions[3 * v] * inv)},${Math.round(positions[3 * v + 1] * inv)},${Math.round(positions[3 * v + 2] * inv)}`;
    let id = map.get(key);
    if (id === undefined) { id = out.length / 3; map.set(key, id); out.push(positions[3 * v], positions[3 * v + 1], positions[3 * v + 2]); }
    remap[v] = id;
  }
  const idx = [];
  for (let t = 0; t < indices.length; t += 3) {
    const a = remap[indices[t]], b = remap[indices[t + 1]], c = remap[indices[t + 2]];
    if (a !== b && b !== c && a !== c) idx.push(a, b, c);
  }
  return { positions: new Float32Array(out), indices: new Uint32Array(idx) };
}

/**
 * Pure function. Signed volume enclosed by a closed mesh (divergence theorem); positive when faces point outward.
 *
 * @param {Float32Array} positions
 * @param {Uint32Array} indices
 * @returns {number}
 *
 * @example signedVolume(new Float32Array([0,0,0, 1,0,0, 0,1,0, 0,0,1]), new Uint32Array([0,2,1, 0,1,3, 0,3,2, 1,2,3])) // 0.16666666666666666 (outward unit tetrahedron)
 */
export function signedVolume(positions, indices) {
  let vol = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const a = 3 * indices[t], b = 3 * indices[t + 1], c = 3 * indices[t + 2];
    vol += positions[a] * (positions[b + 1] * positions[c + 2] - positions[b + 2] * positions[c + 1])
      - positions[a + 1] * (positions[b] * positions[c + 2] - positions[b + 2] * positions[c])
      + positions[a + 2] * (positions[b] * positions[c + 1] - positions[b + 1] * positions[c]);
  }
  return vol / 6;
}

/**
 * Pure function. Manifold / watertight report: every undirected edge used by exactly 2 triangles with opposite
 * directions, no degenerate triangles, and every vertex a single fan (no pinch vertices).
 *
 * @param {{positions: Float32Array, indices: Uint32Array}} mesh
 * @returns {{vertices: number, triangles: number, boundaryEdges: number, nonManifoldEdges: number,
 *   windingErrors: number, degenerate: number, pinchVertices: number, unusedVertices: number, components: number,
 *   volume: number, closed: boolean, manifold: boolean}} (volume > 0 means outward winding)
 *
 * @example checkMesh({positions: new Float32Array([0,0,0, 1,0,0, 0,1,0, 0,0,1]), indices: new Uint32Array([0,2,1, 0,1,3, 0,3,2, 1,2,3])}).closed // true
 */
export function checkMesh(mesh) {
  const { positions, indices } = mesh;
  const vertexCount = positions.length / 3;
  const he = halfEdges(vertexCount, indices);
  let boundaryEdges = 0, nonManifoldEdges = 0, windingErrors = 0, degenerate = 0, pinchVertices = 0, unusedVertices = 0;
  for (let a = 0; a < vertexCount; a++) {
    const s = he.offsets[a], e = he.offsets[a + 1];
    if (s === e) { unusedVertices++; continue; }
    for (let k = s; k < e; k++) {
      const b = he.targets[k];
      let fwd = 0, bwd = 0;
      for (let m = s; m < e; m++) if (he.targets[m] === b) fwd++;
      for (let m = he.offsets[b]; m < he.offsets[b + 1]; m++) if (he.targets[m] === a) bwd++;
      if (a > b && bwd > 0) continue; // count each undirected edge once (from its smaller end) unless one-sided
      if (fwd + bwd === 1) boundaryEdges++;
      else if (fwd + bwd > 2) nonManifoldEdges++;
      else if (fwd !== 1 || bwd !== 1) windingErrors++;
    }
  }
  for (let t = 0; t < indices.length; t += 3) {
    const a = 3 * indices[t], b = 3 * indices[t + 1], c = 3 * indices[t + 2];
    if (a === b || b === c || a === c) { degenerate++; continue; }
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) * 0.5 < DEGENERATE_AREA) degenerate++;
  }
  if (boundaryEdges === 0 && nonManifoldEdges === 0 && windingErrors === 0) {
    // Fan count per vertex: walk twins; a manifold vertex has exactly one fan.
    const twins = halfEdgeTwins(positions, indices);
    const visited = new Uint8Array(indices.length);
    const fans = new Uint32Array(vertexCount);
    for (let start = 0; start < indices.length; start++) {
      if (visited[start]) continue;
      fans[indices[start]]++;
      let corner = start;
      do {
        visited[corner] = 1;
        const t = corner - (corner % 3);
        corner = twins[t + ((corner % 3) + 2) % 3];
      } while (!visited[corner]);
    }
    for (let v = 0; v < vertexCount; v++) if (fans[v] > 1) pinchVertices++;
  }
  const components = triangleComponents(vertexCount, indices).sizes.length;
  const volume = signedVolume(positions, indices);
  const closed = boundaryEdges === 0 && nonManifoldEdges === 0 && windingErrors === 0;
  return {
    vertices: vertexCount, triangles: indices.length / 3, boundaryEdges, nonManifoldEdges, windingErrors, degenerate,
    pinchVertices, unusedVertices, components, volume, closed, manifold: closed && pinchVertices === 0 && degenerate === 0,
  };
}
