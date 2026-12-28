/**
 * Draw order of see-through chunk faces (glass, water, ice, crystal). Blending is not commutative: a red pane in front of a blue one looks
 * different from the blue one in front of the red one, and water behind glass is not the same picture as water in front of it. The GPU draws
 * triangles in index order, so a blended mesh whose triangles are not ordered far to near shows the wrong pane on top, from some side.
 *
 * Only a section that holds two or more different blend tiles has this problem (the same tile blended twice looks the same in either order),
 * so only such sections are sorted; the renderer gives each of them a mesh of its own (render.js setColumnMeshes) and three.js orders the
 * meshes far to near by their centre. Inside one mesh `BlendSorter` re-orders the triangles by the distance of their centre to the eye, and
 * only once the eye has moved: the order depends on where the eye is, not on where it looks.
 *
 * The blended meshes themselves (the sections of a column, the batch of moving glass parts) are ordered by `BlendSorter.update`, which gives each visible one its own
 * `renderOrder` between BLEND_ORDER and BLEND_ORDER + 1 from the distance of its centre: three.js sorts by view depth, and a mesh as wide as a column whose
 * middle is far away would be drawn before a pane next to the eye. The triangles inside use the same distance, so the two orders agree.
 */
import * as THREE from "three";

/** Triangle centres are the corners' mean: a triangle of a planar quad then sorts like its quad. */
const CORNERS = 3;
/**
 * The eye has to move this far (blocks, in the mesh's own space) before a mesh is sorted again. Two faces a block apart swap order when the eye moves about a block; closer faces
 * are one block's thickness (glass in water, a pane next to a pane) and sort by the block they belong to, so a smaller step changes nothing a player can see.
 */
export const RESORT_DISTANCE = 1;
/** Milliseconds per frame the sorter may spend (frame time is the scarce thing; the stalest meshes go first and the rest wait for the next frame). At least one mesh is sorted per frame. */
export const SORT_BUDGET_MS = 1.5;

/** The render order of the first blended mesh: after the opaque things (0) and before the effects (particles 3 and up), which are drawn over glass and water. */
export const BLEND_ORDER = 1;

/**
 * Pure function. The sphere round a vertex array: its box's centre and half diagonal (tight, so the mesh sorts and culls by where its faces are, not by where its column is).
 *
 * @param {Float32Array} pos - x, y, z per vertex
 * @returns {{centre: number[], radius: number}}
 *
 * @example boundsOf(new Float32Array([0, 0, 0, 2, 4, 0])) // {centre: [1, 2, 0], radius: Math.hypot(1, 2, 0)}
 */
export function boundsOf(pos) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[i + k]); hi[k] = Math.max(hi[k], pos[i + k]); }
  const centre = lo.map((v, k) => (v + hi[k]) / 2);
  return {centre, radius: Math.hypot(...hi.map((v, k) => v - centre[k]))};
}

/**
 * Pure function. Render orders far to near: the k-th farthest of n meshes gets BLEND_ORDER + (k + 1) / (n + 1), so all lie between BLEND_ORDER and BLEND_ORDER + 1.
 *
 * @param {number[]} distances - one per mesh
 * @returns {number[]} one render order per mesh, the farthest lowest
 *
 * @example renderOrders([5, 20, 1]) // [1.5, 1.25, 1.75]
 */
export function renderOrders(distances) {
  const rank = distances.map((d, i) => i).sort((a, b) => distances[b] - distances[a]), out = new Array(distances.length), n = distances.length;
  rank.forEach((mesh, k) => { out[mesh] = BLEND_ORDER + (k + 1) / (n + 1); });
  return out;
}

/**
 * Pure function. Centre of every triangle of an indexed mesh.
 *
 * @param {Float32Array} pos - x, y, z per vertex
 * @param {Uint32Array} idx - three vertex indices per triangle
 * @returns {Float32Array} x, y, z per triangle
 *
 * @example triangleCentres(new Float32Array([0, 0, 0, 3, 0, 0, 0, 3, 0]), new Uint32Array([0, 1, 2])) // Float32Array [1, 1, 0]
 */
export function triangleCentres(pos, idx) {
  const out = new Float32Array(idx.length);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    for (let k = 0; k < 3; k++) out[i + k] = (pos[a + k] + pos[b + k] + pos[c + k]) / CORNERS;
  }
  return out;
}

/**
 * Command. Adds the tile layers of a uvw array to a set (the third number of every vertex).
 * @param {Float32Array} uvw - s, t, layer per vertex
 * @param {Set<number>} into
 *
 * @example // const set = new Set(); addTiles(new Float32Array([0, 0, 5, 1, 0, 9]), set); set -> Set {5, 9}
 */
export function addTiles(uvw, into) { for (let i = 2; i < uvw.length; i += 3) into.add(uvw[i]); }

/**
 * Pure function. Whether a layer-coordinate array (the third number of every vertex's uvw is its tile layer) holds more than one tile.
 *
 * @param {Float32Array} uvw - s, t, layer per vertex
 * @returns {boolean}
 *
 * @example hasManyTiles(new Float32Array([0, 0, 5, 1, 0, 5, 0, 1, 5])) // false
 * @example hasManyTiles(new Float32Array([0, 0, 5, 1, 0, 5, 0, 1, 9])) // true (glass and water in one section)
 */
export function hasManyTiles(uvw) {
  for (let i = 5; i < uvw.length; i += 3) if (uvw[i] !== uvw[2]) return true;
  return false;
}

/** Bits of a packed sort key that hold the item number: up to 2^22 (4 million) triangles in one mesh; the other 31 bits hold the distance. A double has 53 bits, so the pair is one number and the native numeric sort needs no comparator (5x faster than sorting with one). */
const ITEM_BITS = 22, ITEM_RANGE = 2 ** ITEM_BITS, DISTANCE_RANGE = 2 ** 31;

/**
 * Near-pure function (fills `packed` and `order`, which the caller owns). Item numbers (triangles) from the farthest to the nearest from the eye.
 * Distances are squared and cut to 31 bits of the largest one, so items closer together than about 1e-9 of the farthest distance squared may swap; ties keep their order.
 *
 * @param {Float32Array} centres - x, y, z per item
 * @param {number[]|THREE.Vector3} eye - x, y, z in the same space
 * @param {Float64Array} packed - scratch of at least one number per item
 * @param {Uint32Array} order - scratch of at least one number per item; holds the result in its first `centres.length / 3` places
 *
 * @example // two items, the eye at the origin: item 1 (at x = 5) is farther than item 0 (at x = 1)
 * //   farToNear(new Float32Array([1, 0, 0, 5, 0, 0]), [0, 0, 0], packed, order) -> order starts [1, 0]
 */
export function farToNear(centres, eye, packed, order) {
  const n = centres.length / 3, [ex, ey, ez] = Array.isArray(eye) ? eye : [eye.x, eye.y, eye.z];
  if (n > ITEM_RANGE) throw new Error(`${n} items in one mesh: more than the ${ITEM_RANGE} a packed sort key can number`);
  let far = 0;
  for (let t = 0; t < n; t++) {
    const dx = centres[t * 3] - ex, dy = centres[t * 3 + 1] - ey, dz = centres[t * 3 + 2] - ez, d = dx * dx + dy * dy + dz * dz;
    packed[t] = d; if (d > far) far = d;
  }
  const scale = far > 0 ? (DISTANCE_RANGE - 1) / far : 0;
  for (let t = 0; t < n; t++) packed[t] = Math.floor(packed[t] * scale) * ITEM_RANGE + t;
  packed.subarray(0, n).sort(); // numeric, ascending: nearest first
  for (let k = 0; k < n; k++) { const p = packed[n - 1 - k]; order[k] = p - Math.floor(p / ITEM_RANGE) * ITEM_RANGE; }
}

/**
 * Command. Writes the triangles of `src` into `dst` in the given order.
 *
 * @param {Uint32Array} src - three indices per triangle, in their first order
 * @param {Uint32Array} order - triangle numbers, `order[k]` is the triangle that goes to place k
 * @param {Uint32Array} dst - as long as `src`
 *
 * @example // src [0,1,2, 3,4,5], order [1, 0] -> dst [3,4,5, 0,1,2]
 */
export function permuteTriangles(src, order, dst) {
  const n = src.length / 3;
  for (let k = 0; k < n; k++) {
    const from = order[k] * 3, to = k * 3;
    dst[to] = src[from]; dst[to + 1] = src[from + 1]; dst[to + 2] = src[from + 2];
  }
}

/** Query. Whether a mesh and all its parents are visible (a preview or far-world group that is hidden has meshes that are not drawn: no need to sort them). */
const shown = mesh => { let o = mesh; while (o && o.visible) o = o.parent; return !o; };

/** Keeps the triangles of some blended meshes ordered far to near for the camera. */
export class BlendSorter {
  constructor() {
    /** Meshes under care; each has `userData.sort = {src, centres, eye}` (the first index order, triangle centres, the eye of the last sort in the mesh's space). */
    this.meshes = new Set();
    this.keys = new Float64Array(0); this.order = new Uint32Array(0);
    this.inverse = new THREE.Matrix4(); this.local = new THREE.Vector3();
    /** Counters for tests and the profiler: sorts done, triangles moved. */
    this.stats = {sorts: 0, triangles: 0};
  }

  /**
   * Command. Takes a mesh under care: its index array must stay on the CPU (do not release it) and the mesh must hold only blended triangles.
   * @param {THREE.Mesh} mesh - with `geometry.attributes.position` and `geometry.index` arrays still present
   */
  add(mesh) {
    const geo = mesh.geometry, idx = geo.index.array;
    mesh.userData.sort = {src: idx.slice(), centres: triangleCentres(geo.attributes.position.array, idx), eye: new THREE.Vector3(NaN, NaN, NaN)};
    geo.index.setUsage(THREE.DynamicDrawUsage);
    this.meshes.add(mesh);
  }

  /** Command. Lets a mesh go. */
  delete(mesh) { this.meshes.delete(mesh); }

  /**
   * Command (writes the render order of meshes). Orders the visible blended meshes far to near by the distance of their bounding sphere's centre to the eye.
   * @param {THREE.Vector3} eye - the camera's world position
   * @param {Iterable<THREE.Mesh>} blended - every blended mesh (the renderer's blendMeshes); one without a bounding sphere keeps its render order
   */
  orderMeshes(eye, blended) {
    const list = [], distances = [];
    for (const mesh of blended) {
      const sphere = mesh.geometry.boundingSphere;
      if (!shown(mesh) || !sphere || mesh.userData.view?.length === 0) continue;
      mesh.updateWorldMatrix(true, false);
      list.push(mesh); distances.push(this.local.copy(sphere.center).applyMatrix4(mesh.matrixWorld).distanceTo(eye));
    }
    const orders = renderOrders(distances);
    list.forEach((mesh, i) => { mesh.renderOrder = orders[i]; });
  }

  /**
   * Command (writes index arrays and marks them for upload). Sorts the meshes whose eye has moved RESORT_DISTANCE since their last sort, the
   * stalest first, until SORT_BUDGET_MS is spent. Meshes that are hidden or have nothing in view are left alone.
   * @param {THREE.Vector3} eye - the camera's world position
   */
  update(eye) {
    const t0 = performance.now(), due = [];
    for (const mesh of this.meshes) {
      if (!shown(mesh) || mesh.userData.view?.length === 0) continue;
      mesh.updateWorldMatrix(true, false); // a mesh added this frame has not been drawn yet, so its world matrix is still the identity
      this.local.copy(eye).applyMatrix4(this.inverse.copy(mesh.matrixWorld).invert());
      const moved = this.local.distanceTo(mesh.userData.sort.eye); // NaN before the first sort: not smaller than the distance
      if (!(moved < RESORT_DISTANCE)) due.push({mesh, moved: Number.isNaN(moved) ? Infinity : moved, eye: this.local.clone()});
    }
    due.sort((a, b) => b.moved - a.moved);
    for (const {mesh, eye: local} of due) {
      this.sort(mesh, local);
      if (performance.now() - t0 > SORT_BUDGET_MS) break;
    }
  }

  /** Command. Sorts one mesh now: far to near from `eye` (in the mesh's space). */
  sort(mesh, eye) {
    const s = mesh.userData.sort, n = s.src.length / 3;
    if (this.order.length < n) { this.keys = new Float64Array(n * 2); this.order = new Uint32Array(n * 2); }
    farToNear(s.centres, eye, this.keys, this.order);
    permuteTriangles(s.src, this.order, mesh.geometry.index.array);
    mesh.geometry.index.needsUpdate = true;
    s.eye.copy(eye);
    this.stats.sorts++; this.stats.triangles += n;
  }
}
