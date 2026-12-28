/**
 * Sparse Surface Nets: turns a signed distance field into a welded, closed quad-dominant triangle mesh.
 *
 * Speed comes from octree-style pruning: a cube of cells is only refined when the field at its centre is within
 * (half diagonal * lipschitz) of zero, so far-away space costs one evaluation per big cube. Field values are cached
 * in 8^3 chunks, so each grid point is evaluated at most once. After the seed cells are meshed, a surface crawl
 * creates any surface cell that pruning missed, so every surface sheet that was found at all comes out closed.
 */

const CHUNK_BITS = 3; // 8^3 points per cache chunk: small enough to stay sparse, big enough to amortise lookups
const CHUNK = 1 << CHUNK_BITS;
const CHUNK_MASK = CHUNK - 1;
const CHUNK_VOLUME = CHUNK * CHUNK * CHUNK;
const TOP_BLOCK = 16; // cells per side of the coarsest pruning cube (domain is padded to a multiple of this)
const LEAF_BLOCK = 2; // pruning stops at 2^3-cell cubes; finer tests cost more than they save
const PAD_CELLS = 2; // empty cells added around the bounds so the field is positive on the domain border
const SQRT3 = Math.sqrt(3);
const INITIAL_CHUNKS = 256; // starting pool size in chunks; the pool doubles when full
const INITIAL_VERTICES = 1 << 16; // starting vertex buffer size; doubles when full

// Corner offsets of a cell, bit i of the corner index = axis i (x = 1, y = 2, z = 4).
const CORNER_OFFSETS = [0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 0, 1, 1, 1, 1, 1];
// 12 cell edges as corner index pairs.
const EDGES = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
// Cell faces -x, +x, -y, +y, -z, +z: corner bit masks and the step to the neighbour cell across each face.
const FACE_CORNER_BITS = [0x55, 0xaa, 0x33, 0xcc, 0x0f, 0xf0];
const FACE_STEPS = [-1, 0, 0, 1, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, -1, 0, 0, 1];
// Slot offset of each corner inside a chunk (x stride 1, y stride CHUNK, z stride CHUNK^2).
const CHUNK_CORNER_SLOTS = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => (c & 1) + ((c >> 1) & 1) * CHUNK + (c >> 2) * CHUNK * CHUNK);

/**
 * Pure function. Grid layout for a bounding box: cell size, padded origin and cell counts (multiples of TOP_BLOCK).
 *
 * @param {number[]} min - [x, y, z] lower corner of the shape bounds
 * @param {number[]} max - [x, y, z] upper corner
 * @param {number} cells - cells across the largest axis of the bounds
 * @returns {{h: number, origin: number[], n: number[]}}
 *
 * @example gridLayout([-1, -1, -1], [1, 1, 1], 100).n // [112, 112, 112]
 * @example gridLayout([-1, -1, -1], [1, 1, 1], 100).h // 0.02
 */
export function gridLayout(min, max, cells) {
  if (!(cells > 0)) throw new Error(`gridLayout: cells must be > 0, got ${cells}`);
  const extent = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  if (!(extent > 0)) throw new Error('gridLayout: empty bounds');
  const h = extent / cells;
  const n = [0, 1, 2].map((a) => Math.ceil(((max[a] - min[a]) / h + 2 * PAD_CELLS) / TOP_BLOCK) * TOP_BLOCK);
  const origin = [0, 1, 2].map((a) => (min[a] + max[a]) / 2 - (n[a] * h) / 2);
  return { h, origin, n };
}

/**
 * Near-pure function (calls the caller's field function, which is assumed pure). Polygonises the zero level set of
 * `field` with sparse Surface Nets. Output is welded, consistently CCW-outward, closed for every surface sheet; it can
 * contain non-manifold vertices/edges where two sheets touch inside one cell (repair with splitNonManifold).
 *
 * @param {(x: number, y: number, z: number) => number} field - signed distance (negative inside)
 * @param {{min: number[], max: number[], cells: number, lipschitz?: number}} opts - bounds of the shape, cells across
 *   the largest axis, and a safety factor >= 1 for fields that are not exact distances (noise displacement etc.)
 * @returns {{positions: Float32Array, indices: Uint32Array, evaluations: number}}
 *
 * @example const m = surfaceNets((x, y, z) => Math.hypot(x, y, z) - 1, {min: [-1, -1, -1], max: [1, 1, 1], cells: 32});
 * @example m.indices.length % 3 // 0, and every edge is shared by exactly two triangles
 */
export function surfaceNets(field, opts) {
  const { min, max, cells } = opts;
  const lipschitz = opts.lipschitz ?? 1;
  if (!(lipschitz >= 1)) throw new Error(`surfaceNets: lipschitz must be >= 1, got ${lipschitz}`);
  const { h, origin, n } = gridLayout(min, max, cells);
  const [nx, ny, nz] = n;
  const [ox, oy, oz] = origin;
  const ncx = (nx >> CHUNK_BITS) + 1, ncy = (ny >> CHUNK_BITS) + 1, ncz = (nz >> CHUNK_BITS) + 1;
  const chunkMap = new Int32Array(ncx * ncy * ncz).fill(-1);
  let capacity = INITIAL_CHUNKS;
  let values = new Float32Array(capacity * CHUNK_VOLUME).fill(NaN);
  let vertexIds = new Int32Array(capacity * CHUNK_VOLUME).fill(-1);
  let chunkCount = 0;
  let evaluations = 0;

  /** Command. Returns the cache slot of grid point (ix, iy, iz), allocating (and growing the pool) on demand. */
  function slotOf(ix, iy, iz) {
    const c = ((iz >> CHUNK_BITS) * ncy + (iy >> CHUNK_BITS)) * ncx + (ix >> CHUNK_BITS);
    let s = chunkMap[c];
    if (s < 0) {
      if (chunkCount === capacity) {
        capacity *= 2;
        const v2 = new Float32Array(capacity * CHUNK_VOLUME).fill(NaN);
        v2.set(values);
        values = v2;
        const i2 = new Int32Array(capacity * CHUNK_VOLUME).fill(-1);
        i2.set(vertexIds);
        vertexIds = i2;
      }
      s = chunkCount++;
      chunkMap[c] = s;
    }
    return s * CHUNK_VOLUME + (((iz & CHUNK_MASK) << (2 * CHUNK_BITS)) | ((iy & CHUNK_MASK) << CHUNK_BITS) | (ix & CHUNK_MASK));
  }

  /** Command. Cached field value at grid point (ix, iy, iz); evaluates and stores it on first use. */
  function value(ix, iy, iz) {
    const k = slotOf(ix, iy, iz);
    let v = values[k];
    if (v !== v) {
      v = field(ox + ix * h, oy + iy * h, oz + iz * h);
      if (v !== v) throw new Error(`surfaceNets: field returned NaN at grid point ${ix},${iy},${iz}`);
      values[k] = v;
      evaluations++;
    }
    return v;
  }

  // ---- 1. Octree pruning: collect leaf cubes that may contain surface.
  const leaves = [];
  const stack = [];
  for (let z = 0; z < nz; z += TOP_BLOCK) for (let y = 0; y < ny; y += TOP_BLOCK) for (let x = 0; x < nx; x += TOP_BLOCK) stack.push(x, y, z, TOP_BLOCK);
  while (stack.length) {
    const size = stack.pop(), z = stack.pop(), y = stack.pop(), x = stack.pop();
    const half = size >> 1;
    // Big cubes: evaluate uncached (their centres are rarely reused and caching would allocate chunks everywhere).
    const d = size === LEAF_BLOCK ? value(x + half, y + half, z + half) : field(ox + (x + half) * h, oy + (y + half) * h, oz + (z + half) * h);
    if (size !== LEAF_BLOCK) evaluations++;
    if (Math.abs(d) > half * h * SQRT3 * lipschitz) continue;
    if (size === LEAF_BLOCK) { leaves.push(x, y, z); continue; }
    for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) stack.push(x + i * half, y + j * half, z + k * half, half);
  }

  const octreeEvaluations = evaluations;
  // ---- 2. Surface cells: one vertex per cell whose corners change sign (seed from leaves, then crawl).
  let vertexCapacity = INITIAL_VERTICES;
  let pos = new Float32Array(3 * vertexCapacity);
  let cellsOfVertex = new Int32Array(3 * vertexCapacity);
  let masks = new Uint8Array(vertexCapacity);
  let vertexCount = 0;
  const corner = new Float64Array(8);

  /** Command. Fills `corner` with the 8 corner values of cell (i, j, k); returns the inside-corner bit mask. */
  function cornerMask(i, j, k) {
    let mask = 0;
    if ((i & CHUNK_MASK) !== CHUNK_MASK && (j & CHUNK_MASK) !== CHUNK_MASK && (k & CHUNK_MASK) !== CHUNK_MASK) {
      // Fast path: all 8 corners live in one cache chunk at fixed slot offsets.
      const base = slotOf(i, j, k);
      for (let c = 0; c < 8; c++) {
        const slot = base + CHUNK_CORNER_SLOTS[c];
        let v = values[slot];
        if (v !== v) v = value(i + CORNER_OFFSETS[3 * c], j + CORNER_OFFSETS[3 * c + 1], k + CORNER_OFFSETS[3 * c + 2]);
        corner[c] = v;
        if (v < 0) mask |= 1 << c;
      }
      return mask;
    }
    for (let c = 0; c < 8; c++) {
      const v = value(i + CORNER_OFFSETS[3 * c], j + CORNER_OFFSETS[3 * c + 1], k + CORNER_OFFSETS[3 * c + 2]);
      corner[c] = v;
      if (v < 0) mask |= 1 << c;
    }
    return mask;
  }

  /** Command. Creates the vertex of surface cell (i, j, k) (corners already in `corner`) at the mean of its edge crossings; returns its id. */
  function makeVertex(i, j, k, mask) {
    let sx = 0, sy = 0, sz = 0, count = 0;
    for (let e = 0; e < 12; e++) {
      const a = EDGES[2 * e], b = EDGES[2 * e + 1];
      const va = corner[a], vb = corner[b];
      if (va < 0 === vb < 0) continue;
      const t = va / (va - vb);
      sx += CORNER_OFFSETS[3 * a] + t * (CORNER_OFFSETS[3 * b] - CORNER_OFFSETS[3 * a]);
      sy += CORNER_OFFSETS[3 * a + 1] + t * (CORNER_OFFSETS[3 * b + 1] - CORNER_OFFSETS[3 * a + 1]);
      sz += CORNER_OFFSETS[3 * a + 2] + t * (CORNER_OFFSETS[3 * b + 2] - CORNER_OFFSETS[3 * a + 2]);
      count++;
    }
    if (vertexCount === vertexCapacity) {
      vertexCapacity *= 2;
      pos = grow(pos, 3 * vertexCapacity);
      cellsOfVertex = grow(cellsOfVertex, 3 * vertexCapacity);
      masks = grow(masks, vertexCapacity);
    }
    const id = vertexCount++;
    pos[3 * id] = ox + (i + sx / count) * h;
    pos[3 * id + 1] = oy + (j + sy / count) * h;
    pos[3 * id + 2] = oz + (k + sz / count) * h;
    cellsOfVertex[3 * id] = i; cellsOfVertex[3 * id + 1] = j; cellsOfVertex[3 * id + 2] = k;
    masks[id] = mask;
    vertexIds[slotOf(i, j, k)] = id;
    return id;
  }

  /** Command. Vertex id of cell (i, j, k), creating it when the cell is a surface cell; -1 when it is not. */
  function vertexOf(i, j, k) {
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) throw new Error('surfaceNets: surface reaches the domain border; enlarge bounds');
    const id = vertexIds[slotOf(i, j, k)];
    if (id >= 0) return id;
    const mask = cornerMask(i, j, k);
    return mask === 0 || mask === 255 ? -1 : makeVertex(i, j, k, mask);
  }

  // Crawl: a cell face with mixed corner signs is shared with another surface cell, so walking across such faces
  // reaches every cell of the sheet (the 4 cells around any sign-changing edge are face-connected).
  let head = 0;
  /** Command. Visits new vertices (creation order is the queue) until the reachable surface sheets are complete. */
  function crawl() {
    for (; head < vertexCount; head++) {
      const id = head;
      const i = cellsOfVertex[3 * id], j = cellsOfVertex[3 * id + 1], k = cellsOfVertex[3 * id + 2];
      const mask = masks[id];
      for (let f = 0; f < 6; f++) {
        const bits = mask & FACE_CORNER_BITS[f];
        if (bits === 0 || bits === FACE_CORNER_BITS[f]) continue;
        vertexOf(i + FACE_STEPS[3 * f], j + FACE_STEPS[3 * f + 1], k + FACE_STEPS[3 * f + 2]);
      }
    }
  }

  // Seeds: leaf centres close to the surface. Only the 8 cells around such a centre are tested, and only when the
  // crawl has not already reached them, so evaluations stay near the minimum (corners of surface cells).
  const seedRadius = SQRT3 * h * lipschitz;
  for (let l = 0; l < leaves.length; l += 3) {
    const cx = leaves[l] + 1, cy = leaves[l + 1] + 1, cz = leaves[l + 2] + 1;
    if (Math.abs(value(cx, cy, cz)) > seedRadius) continue;
    let covered = false;
    for (let c = 0; c < 8 && !covered; c++) covered = vertexIds[slotOf(cx - 1 + (c & 1), cy - 1 + ((c >> 1) & 1), cz - 1 + (c >> 2))] >= 0;
    if (covered) continue;
    for (let c = 0; c < 8; c++) vertexOf(cx - 1 + (c & 1), cy - 1 + ((c >> 1) & 1), cz - 1 + (c >> 2));
    crawl();
  }

  // ---- 3. Faces: each sign-changing grid edge at a cell's min corner joins the 4 cells around it.
  const tris = { data: new Uint32Array(6 * vertexCapacity), length: 0 };
  const quad = new Int32Array(4);
  for (let id = 0; id < vertexCount; id++) {
    const i = cellsOfVertex[3 * id], j = cellsOfVertex[3 * id + 1], k = cellsOfVertex[3 * id + 2];
    const mask = masks[id];
    const inside0 = (mask & 1) !== 0;
    for (let axis = 0; axis < 3; axis++) {
      if (inside0 === (((mask >> (1 << axis)) & 1) !== 0)) continue; // neighbour corner along axis is corner 1 << axis
      // Cells around the edge, CCW when viewed from the +axis side: (u-1,w-1), (u,w-1), (u,w), (u-1,w)
      // where (u, w) are the next two axes cyclically: x -> (y, z), y -> (z, x), z -> (x, y).
      for (let s = 0; s < 4; s++) {
        const du = s === 1 || s === 2 ? 0 : -1;
        const dw = s >= 2 ? 0 : -1;
        const ci = axis === 0 ? i : axis === 1 ? i + dw : i + du;
        const cj = axis === 0 ? j + du : axis === 1 ? j : j + dw;
        const ck = axis === 0 ? k + dw : axis === 1 ? k + du : k;
        const vid = vertexIds[slotOf(ci, cj, ck)];
        if (vid < 0) throw new Error(`surfaceNets: missing vertex at cell ${ci},${cj},${ck} (crawl bug)`);
        quad[s] = vid;
      }
      emitQuad(tris, pos, quad, inside0);
    }
  }
  return { positions: pos.slice(0, 3 * vertexCount), indices: tris.data.slice(0, tris.length), evaluations, octreeEvaluations };
}

/**
 * Command. Appends quad q0..q3 (CCW around +axis) as two triangles split along the shorter diagonal; flips the winding
 * when the edge starts outside (surface faces -axis).
 *
 * @param {{data: Uint32Array, length: number}} tris - growable output index buffer (mutated)
 * @param {Float32Array} pos - flat vertex positions
 * @param {Int32Array} q - 4 vertex ids
 * @param {boolean} insideAtStart - edge start corner is inside (normal points +axis)
 */
function emitQuad(tris, pos, q, insideAtStart) {
  if (tris.length + 6 > tris.data.length) tris.data = grow(tris.data, 2 * tris.data.length);
  const d02 = dist2(pos, q[0], q[2]), d13 = dist2(pos, q[1], q[3]);
  const a = q[0], c = q[2];
  const b = insideAtStart ? q[1] : q[3], d = insideAtStart ? q[3] : q[1];
  const t = tris.data;
  let n = tris.length;
  if (d02 <= d13) { t[n++] = a; t[n++] = b; t[n++] = c; t[n++] = a; t[n++] = c; t[n++] = d; }
  else { t[n++] = a; t[n++] = b; t[n++] = d; t[n++] = b; t[n++] = c; t[n++] = d; }
  tris.length = n;
}

/**
 * Pure function. Copy of a typed array into a new one of the same type with length `size` (>= old length).
 *
 * @param {Float32Array|Int32Array|Uint32Array|Uint8Array} arr
 * @param {number} size
 * @returns {Float32Array|Int32Array|Uint32Array|Uint8Array}
 *
 * @example grow(new Uint8Array([1, 2]), 4) // Uint8Array [1, 2, 0, 0]
 */
function grow(arr, size) {
  const out = new arr.constructor(size);
  out.set(arr);
  return out;
}

/**
 * Pure function. Squared distance between vertices a and b of a flat position array.
 *
 * @param {number[]} pos
 * @param {number} a
 * @param {number} b
 * @returns {number}
 *
 * @example dist2([0, 0, 0, 3, 4, 0], 0, 1) // 25
 */
function dist2(pos, a, b) {
  const dx = pos[3 * a] - pos[3 * b], dy = pos[3 * a + 1] - pos[3 * b + 1], dz = pos[3 * a + 2] - pos[3 * b + 2];
  return dx * dx + dy * dy + dz * dz;
}
