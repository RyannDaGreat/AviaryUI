/**
 * The editable sculpt mesh: growable typed arrays for vertices and triangles, vertex-to-face adjacency, normals, the
 * three.js geometry that draws it, and a three-mesh-bvh BVH for raycasts and brush queries.
 *
 * Dynamic topology only appends vertices and triangles and rewrites existing triangle slots, so the BVH (built in
 * indirect mode, which never reorders the index buffer) stays valid: rewritten slots are refit, appended triangles are
 * "extras" tested by brute force until the next rebuild.
 */
import * as THREE from "three";
import {MeshBVH, INTERSECTED, NOT_INTERSECTED} from "three-mesh-bvh";

const GROWTH = 1.5;  // capacity multiplier when arrays fill; amortises reallocation and GPU re-upload
const MIN_CAPACITY = 1024;  // smallest allocation, so tiny meshes do not reallocate on every split
const EXTRA_REBUILD_FRACTION = 0.25;  // rebuild the BVH mid-stroke once appended triangles exceed this share of it
const EXTRA_REBUILD_MIN = 20000;  // ...and this many: brute-force testing of fewer extras costs well under a millisecond
const BVH_OPTIONS = {indirect: true, maxLeafSize: 10};  // indirect: never reorder triangles (slots must stay stable)

/**
 * Pure function. Next capacity that holds `needed` items, growing from `current` geometrically.
 *
 * @param {number} current - Current capacity
 * @param {number} needed - Items that must fit
 * @returns {number}
 *
 * @example grownCapacity(1000, 1001) // 1500
 * @example grownCapacity(1000, 900)  // 1000
 * @example grownCapacity(0, 5)       // 1024
 */
export function grownCapacity(current, needed) {
  if (needed <= current) return current;
  return Math.max(MIN_CAPACITY, Math.ceil(needed), Math.ceil(current * GROWTH));
}

/**
 * Pure function. Copy a typed array into a new one of the same type with a larger length.
 *
 * @param {Float32Array|Uint32Array} array - Source
 * @param {number} length - New length (>= array.length)
 * @returns {Float32Array|Uint32Array}
 *
 * @example Array.from(resized(new Float32Array([1, 2]), 4)) // [1, 2, 0, 0]
 */
export function resized(array, length) {
  const out = new array.constructor(length);
  out.set(array.subarray(0, Math.min(array.length, length)));
  return out;
}

/**
 * Pure function. Squared distance from point p to triangle (a, b, c), all given as flat xyz arrays with offsets.
 * Ericson, Real-Time Collision Detection, 5.1.5 (closest point on triangle).
 *
 * @param {ArrayLike<number>} P - Array holding p; @param {number} p - Offset of p
 * @param {ArrayLike<number>} V - Array holding the triangle's vertices
 * @param {number} a - Offset of a; @param {number} b - Offset of b; @param {number} c - Offset of c
 * @returns {number}
 *
 * @example pointTriangleDistanceSq([0, 1, 0], 0, [0,0,0, 1,0,0, 0,0,1], 0, 3, 6) // 1
 * @example pointTriangleDistanceSq([2, 0, 0], 0, [0,0,0, 1,0,0, 0,0,1], 0, 3, 6) // 1
 */
export function pointTriangleDistanceSq(P, p, V, a, b, c) {
  const px = P[p], py = P[p + 1], pz = P[p + 2];
  const ax = V[a], ay = V[a + 1], az = V[a + 2];
  const abx = V[b] - ax, aby = V[b + 1] - ay, abz = V[b + 2] - az;
  const acx = V[c] - ax, acy = V[c + 1] - ay, acz = V[c + 2] - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  let qx, qy, qz;
  if (d1 <= 0 && d2 <= 0) { qx = ax; qy = ay; qz = az; }
  else {
    const bpx = px - V[b], bpy = py - V[b + 1], bpz = pz - V[b + 2];
    const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    const cpx = px - V[c], cpy = py - V[c + 1], cpz = pz - V[c + 2];
    const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
    const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
    if (d3 >= 0 && d4 <= d3) { qx = V[b]; qy = V[b + 1]; qz = V[b + 2]; }
    else if (d6 >= 0 && d5 <= d6) { qx = V[c]; qy = V[c + 1]; qz = V[c + 2]; }
    else if (vc <= 0 && d1 >= 0 && d3 <= 0) { const t = d1 / (d1 - d3); qx = ax + t * abx; qy = ay + t * aby; qz = az + t * abz; }
    else if (vb <= 0 && d2 >= 0 && d6 <= 0) { const t = d2 / (d2 - d6); qx = ax + t * acx; qy = ay + t * acy; qz = az + t * acz; }
    else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
      const t = (d4 - d3) / ((d4 - d3) + (d5 - d6));
      qx = V[b] + t * (V[c] - V[b]); qy = V[b + 1] + t * (V[c + 1] - V[b + 1]); qz = V[b + 2] + t * (V[c + 2] - V[b + 2]);
    } else {
      const denom = 1 / (va + vb + vc), v = vb * denom, w = vc * denom;
      qx = ax + abx * v + acx * w; qy = ay + aby * v + acy * w; qz = az + abz * v + acz * w;
    }
  }
  const dx = px - qx, dy = py - qy, dz = pz - qz;
  return dx * dx + dy * dy + dz * dz;
}

export class SculptMesh {
  /**
   * Command. Build the editable mesh from MeshData (copies the arrays), its adjacency, normals, geometry and BVH.
   *
   * @param {{positions: Float32Array, indices: Uint32Array, colors?: Float32Array, mask?: Float32Array}} data
   */
  constructor(data) {
    const vertCount = data.positions.length / 3, triCount = data.indices.length / 3;
    if (!Number.isInteger(vertCount) || !Number.isInteger(triCount) || triCount === 0) throw new Error(`SculptMesh: bad MeshData (${data.positions.length} position floats, ${data.indices.length} indices)`);
    for (let i = 0; i < data.indices.length; i++) if (data.indices[i] >= vertCount) throw new Error(`SculptMesh: index ${data.indices[i]} out of range (${vertCount} vertices)`);
    this.vertCount = vertCount;
    this.triCount = triCount;
    this.vertCapacity = grownCapacity(0, vertCount);
    this.triCapacity = grownCapacity(0, triCount);
    this.pos = resized(data.positions, this.vertCapacity * 3);
    this.nrm = new Float32Array(this.vertCapacity * 3);
    this.col = data.colors ? resized(data.colors, this.vertCapacity * 3) : new Float32Array(this.vertCapacity * 3).fill(1);
    if (!data.colors) this.col.fill(0, vertCount * 3);
    this.mask = data.mask ? resized(data.mask, this.vertCapacity) : new Float32Array(this.vertCapacity);
    this.idx = resized(data.indices, this.triCapacity * 3);
    this.fnrm = new Float32Array(this.triCapacity * 3);
    this.vertStamp = new Uint32Array(this.vertCapacity);  // dedupe marks for queries (compared with this.stamp)
    this.triStamp = new Uint32Array(this.triCapacity);
    this.stamp = 0;
    this.version = 0;  // bumps on every change; the app watches it
    this.topologyVersion = 0;  // bumps when vertices or triangles are added or replaced wholesale
    this.dirty = {vMin: Infinity, vMax: -1, tMin: Infinity, tMax: -1};
    this.refitNodes = new Set();
    this.rebuildAdjacency();
    this.computeAllNormals();
    this.geometry = new THREE.BufferGeometry();
    this.attachAttributes();
    this.rebuildBVH();
  }

  /** Query. Copy out the live part as MeshData (positions, indices, colors, mask). */
  toMeshData() {
    return {
      positions: this.pos.slice(0, this.vertCount * 3), indices: this.idx.slice(0, this.triCount * 3),
      colors: this.col.slice(0, this.vertCount * 3), mask: this.mask.slice(0, this.vertCount),
    };
  }

  /** Command. Bump the change counters. @param {boolean} [topology] - Vertices or triangles were added or rewired */
  touch(topology = false) { this.version++; if (topology) this.topologyVersion++; }

  /** Command. Start a new dedupe pass; returns the stamp value marking "seen in this pass". */
  nextStamp() {
    if (++this.stamp === 0xffffffff) { this.vertStamp.fill(0); this.triStamp.fill(0); this.stamp = 1; }  // wrap: Uint32 marks would alias
    return this.stamp;
  }

  // ---------------------------------------------------------------------------------------------------------- capacity

  /** Command. Make room for `count` vertices (reallocates every per-vertex array). */
  ensureVertCapacity(count) {
    const cap = grownCapacity(this.vertCapacity, count);
    if (cap === this.vertCapacity) return;
    this.pos = resized(this.pos, cap * 3); this.nrm = resized(this.nrm, cap * 3); this.col = resized(this.col, cap * 3);
    this.mask = resized(this.mask, cap); this.vertStamp = resized(this.vertStamp, cap);
    this.vertCapacity = cap;
    this.reallocGeometry();
  }

  /** Command. Make room for `count` triangles. */
  ensureTriCapacity(count) {
    const cap = grownCapacity(this.triCapacity, count);
    if (cap === this.triCapacity) return;
    this.idx = resized(this.idx, cap * 3); this.fnrm = resized(this.fnrm, cap * 3); this.triStamp = resized(this.triStamp, cap);
    this.triCapacity = cap;
    this.reallocGeometry();
  }

  /** Command. Point a fresh geometry at the reallocated arrays at once, so BVH queries never read the old ones. */
  reallocGeometry() {
    if (!this.geometry) return;  // still constructing
    const old = this.geometry;
    this.geometry = new THREE.BufferGeometry();  // new sizes need new GL buffers: three cannot resize one in place
    this.attachAttributes();
    if (this.bvh) this.bvh.geometry = this.geometry;
    old.dispose();
    this.onGeometry?.(this.geometry);
  }

  // ---------------------------------------------------------------------------------------------------------- topology

  /** Command. Rebuild vertex-to-face lists from the index buffer. */
  rebuildAdjacency() {
    const vf = new Array(this.vertCount);
    for (let v = 0; v < this.vertCount; v++) vf[v] = [];
    const idx = this.idx;
    for (let t = 0, n = this.triCount * 3; t < n; t += 3) { vf[idx[t]].push(t / 3); vf[idx[t + 1]].push(t / 3); vf[idx[t + 2]].push(t / 3); }
    this.vf = vf;
  }

  /**
   * Command. Append the midpoint of edge a-b, on the curved surface rather than the chord: the midpoint of the cubic
   * edge curve of PN triangles (Vlachos et al. 2001), m = (a + b)/2 - (w_ab n_a + w_ba n_b)/8 with w_ab = (b - a)·n_a.
   * Colour and mask are averaged.
   * @returns {number} the new vertex index
   */
  addMidpoint(a, b) {
    this.ensureVertCapacity(this.vertCount + 1);
    const v = this.vertCount++, P = this.pos, N = this.nrm, C = this.col;
    let wab = 0, wba = 0;
    for (let k = 0; k < 3; k++) { const d = P[b * 3 + k] - P[a * 3 + k]; wab += d * N[a * 3 + k]; wba -= d * N[b * 3 + k]; }
    for (let k = 0; k < 3; k++) {
      P[v * 3 + k] = (P[a * 3 + k] + P[b * 3 + k]) / 2 - (wab * N[a * 3 + k] + wba * N[b * 3 + k]) / 8;
      N[v * 3 + k] = (N[a * 3 + k] + N[b * 3 + k]) / 2;
      C[v * 3 + k] = (C[a * 3 + k] + C[b * 3 + k]) / 2;
    }
    this.mask[v] = (this.mask[a] + this.mask[b]) / 2;
    this.vf.push([]);
    this.markVert(v);
    return v;
  }

  /** Command. Append triangle (a, b, c). @returns {number} its index */
  addTriangle(a, b, c) {
    this.ensureTriCapacity(this.triCount + 1);
    const t = this.triCount++;
    this.idx[t * 3] = a; this.idx[t * 3 + 1] = b; this.idx[t * 3 + 2] = c;
    this.vf[a].push(t); this.vf[b].push(t); this.vf[c].push(t);
    this.markTri(t);
    return t;
  }

  /** Command. Rewire triangle slot t to (a, b, c), keeping adjacency in sync. */
  setTriangle(t, a, b, c) {
    const idx = this.idx, vf = this.vf;
    for (let k = 0; k < 3; k++) { const list = vf[idx[t * 3 + k]], i = list.indexOf(t); if (i >= 0) { list[i] = list[list.length - 1]; list.pop(); } }
    idx[t * 3] = a; idx[t * 3 + 1] = b; idx[t * 3 + 2] = c;
    vf[a].push(t); vf[b].push(t); vf[c].push(t);
    this.markTri(t);
  }

  /** Command. Record a vertex as changed, for the next GPU upload. */
  markVert(v) { const d = this.dirty; if (v < d.vMin) d.vMin = v; if (v > d.vMax) d.vMax = v; }

  /** Command. Record a triangle as changed, for the next GPU upload. */
  markTri(t) { const d = this.dirty; if (t < d.tMin) d.tMin = t; if (t > d.tMax) d.tMax = t; }

  // ----------------------------------------------------------------------------------------------------------- normals

  /** Command. Write the unit normal of triangle t into fnrm. */
  faceNormal(t) {
    const P = this.pos, I = this.idx, F = this.fnrm;
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    // area-weighted: the cross product's length is twice the area; vertex normals sum these unnormalised
    F[t * 3] = uy * vz - uz * vy; F[t * 3 + 1] = uz * vx - ux * vz; F[t * 3 + 2] = ux * vy - uy * vx;
  }

  /** Command. Vertex normal of v from its faces' (area-weighted) normals. */
  vertexNormal(v) {
    const F = this.fnrm, N = this.nrm, faces = this.vf[v];
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < faces.length; i++) { const f = faces[i] * 3; x += F[f]; y += F[f + 1]; z += F[f + 2]; }
    const len = Math.hypot(x, y, z) || 1;
    N[v * 3] = x / len; N[v * 3 + 1] = y / len; N[v * 3 + 2] = z / len;
  }

  /** Command. Recompute every face and vertex normal. */
  computeAllNormals() {
    for (let t = 0; t < this.triCount; t++) this.faceNormal(t);
    for (let v = 0; v < this.vertCount; v++) this.vertexNormal(v);
  }

  /**
   * Command. Recompute normals around changed vertices: the faces touching them, then every vertex of those faces.
   * @param {ArrayLike<number>} verts - Changed vertices; @param {number} count - How many of them to read
   */
  updateNormals(verts, count = verts.length) {
    const vf = this.vf, idx = this.idx, stampF = this.nextStamp(), faces = [];
    for (let i = 0; i < count; i++) for (const f of vf[verts[i]]) if (this.triStamp[f] !== stampF) { this.triStamp[f] = stampF; faces.push(f); this.faceNormal(f); }
    const stampV = this.nextStamp();
    for (const f of faces) for (let k = 0; k < 3; k++) {
      const v = idx[f * 3 + k];
      if (this.vertStamp[v] !== stampV) { this.vertStamp[v] = stampV; this.vertexNormal(v); this.markVert(v); }
    }
  }

  // ------------------------------------------------------------------------------------------------------------ queries

  /** Command. Build the BVH over every current triangle (appended extras become part of it). */
  rebuildBVH() {
    this.geometry.setDrawRange(0, this.triCount * 3);
    this.bvh = new MeshBVH(this.geometry, BVH_OPTIONS);
    this.bvhTriCount = this.triCount;
    this.refitNodes.clear();
  }

  /** Query. Appended triangles not yet in the BVH exceed the threshold that makes brute force slow. */
  needsRebuild() {
    const extras = this.triCount - this.bvhTriCount;
    return extras > EXTRA_REBUILD_MIN && extras > this.bvhTriCount * EXTRA_REBUILD_FRACTION;
  }

  /** Command. Refit the BVH nodes recorded by queries since the last refit (vertices inside them may have moved). */
  refit() {
    if (!this.refitNodes.size) return;
    this.refitNodes.add(0);  // the root is never reported by shapecast
    this.bvh.refit(this.refitNodes);
    this.refitNodes.clear();
  }

  /**
   * Query. First hit of a ray (in mesh space) against the mesh, BVH triangles and extras.
   * @param {THREE.Ray} ray
   * @returns {{point: THREE.Vector3, distance: number, faceIndex: number}|null}
   */
  raycast(ray) {
    const hit = this.bvh.raycastFirst(ray, THREE.DoubleSide);
    let best = hit ? {point: hit.point.clone(), distance: hit.distance, faceIndex: hit.faceIndex} : null;
    if (this.triCount > this.bvhTriCount) {
      const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), p = new THREE.Vector3(), P = this.pos, I = this.idx;
      for (let t = this.bvhTriCount; t < this.triCount; t++) {
        a.fromArray(P, I[t * 3] * 3); b.fromArray(P, I[t * 3 + 1] * 3); c.fromArray(P, I[t * 3 + 2] * 3);
        if (ray.intersectTriangle(a, b, c, false, p)) {
          const d = p.distanceTo(ray.origin);
          if (!best || d < best.distance) best = {point: p.clone(), distance: d, faceIndex: t};
        }
      }
    }
    return best;
  }

  /**
   * Query (records BVH nodes for refit). Vertices within `radius` of `center`, and optionally the triangles that touch
   * the sphere. Results go into the provided arrays, which are cleared first.
   *
   * @param {THREE.Vector3} center
   * @param {number} radius
   * @param {number[]} outVerts - Receives vertex indices
   * @param {number[]|null} [outTris] - Receives triangles whose closest point lies within radius
   */
  querySphere(center, radius, outVerts, outTris = null) {
    outVerts.length = 0;
    if (outTris) outTris.length = 0;
    const sphere = new THREE.Sphere(center, radius), r2 = radius * radius, P = this.pos, I = this.idx;
    const cx = center.x, cy = center.y, cz = center.z, C = [cx, cy, cz];
    const stampV = this.nextStamp(), VS = this.vertStamp, nodes = this.refitNodes;
    const visitTri = t => {
      let near = false;
      for (let k = 0; k < 3; k++) {
        const v = I[t * 3 + k], dx = P[v * 3] - cx, dy = P[v * 3 + 1] - cy, dz = P[v * 3 + 2] - cz;
        if (dx * dx + dy * dy + dz * dz <= r2) { near = true; if (VS[v] !== stampV) { VS[v] = stampV; outVerts.push(v); } }
      }
      if (outTris && (near || pointTriangleDistanceSq(C, 0, P, I[t * 3] * 3, I[t * 3 + 1] * 3, I[t * 3 + 2] * 3) <= r2)) outTris.push(t);
    };
    const indirect = this.bvh._indirectBuffer;
    this.bvh.shapecast({
      intersectsBounds: (box, isLeaf, score, depth, nodeIndex) => {
        if (!sphere.intersectsBox(box)) return NOT_INTERSECTED;
        nodes.add(nodeIndex);
        return INTERSECTED;
      },
      intersectsRange: (offset, count) => {
        for (let i = offset, end = offset + count; i < end; i++) visitTri(indirect[i]);
        return false;
      },
    });
    for (let t = this.bvhTriCount; t < this.triCount; t++) visitTri(t);
  }

  // ---------------------------------------------------------------------------------------------------------------- GPU

  /** Command. (Re)create the geometry's attributes over the full-capacity arrays. */
  attachAttributes() {
    const g = this.geometry;
    const attr = (array, size) => new THREE.BufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("position", attr(this.pos, 3));
    g.setAttribute("normal", attr(this.nrm, 3));
    g.setAttribute("color", attr(this.col, 3));
    g.setAttribute("mask", attr(this.mask, 1));
    g.setIndex(attr(this.idx, 1));
    g.setDrawRange(0, this.triCount * 3);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);  // never frustum-culled; the mesh moves under the brush
    this.dirty = {vMin: Infinity, vMax: -1, tMin: Infinity, tMax: -1};  // fresh attributes upload whole
  }

  /** Command. Upload the changed ranges to the GPU. */
  flush() {
    const d = this.dirty, g = this.geometry;
    if (d.vMax >= d.vMin) {
      for (const [name, size] of [["position", 3], ["normal", 3], ["color", 3], ["mask", 1]]) {
        const a = g.attributes[name];
        a.clearUpdateRanges(); a.addUpdateRange(d.vMin * size, (d.vMax - d.vMin + 1) * size); a.needsUpdate = true;
      }
    }
    if (d.tMax >= d.tMin) {
      const a = g.index;
      a.clearUpdateRanges(); a.addUpdateRange(d.tMin * 3, (d.tMax - d.tMin + 1) * 3); a.needsUpdate = true;
    }
    g.setDrawRange(0, this.triCount * 3);
    d.vMin = d.tMin = Infinity; d.vMax = d.tMax = -1;
  }

  /** Command. Mark every vertex and triangle changed (after a bulk edit such as undo). */
  markAll() { this.markVert(0); this.markVert(this.vertCount - 1); this.markTri(0); this.markTri(this.triCount - 1); }

  // -------------------------------------------------------------------------------------------------------- statistics

  /** Query. Centre and radius of the axis-aligned bounds of the live vertices. */
  bounds() {
    const box = new THREE.Box3(), v = new THREE.Vector3();
    for (let i = 0; i < this.vertCount; i++) box.expandByPoint(v.fromArray(this.pos, i * 3));
    const center = box.getCenter(new THREE.Vector3());
    return {box, center, radius: box.getSize(new THREE.Vector3()).length() / 2};
  }

  /** Query. Mean edge length (sampled), a scale for brush detail. */
  meanEdgeLength() {
    const SAMPLES = 2000;  // enough triangles for a stable mean, cheap at any mesh size
    const step = Math.max(1, Math.floor(this.triCount / SAMPLES)), P = this.pos, I = this.idx;
    let sum = 0, n = 0;
    for (let t = 0; t < this.triCount; t += step) {
      const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3;
      sum += Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]); n++;
    }
    return sum / n;
  }

  /** Command. Free GPU resources. */
  dispose() { this.geometry.dispose(); }
}
