/**
 * Cave culling: chunk sections that the eye cannot see through open cells are not drawn (the "advanced cave culling" of block
 * games). Two parts:
 *
 * 1. Face joins, per 16-cubed section, made by the mesh job (worker): a flood fill over the open cells (every cell that is not an
 *    opaque full block, the same test the mesher uses to hide a face) tells which pairs of the section's six faces one open region
 *    touches. Fifteen bits, one per pair of faces.
 * 2. Reach, per frame when something changed (main thread): a breadth-first walk from the eye's section. It steps from a section
 *    into a neighbour only out of a face that is joined to the face it came in by, and never in the direction opposite to a step it
 *    already took: a line of sight is straight, so along it x, y and z each only grow or only shrink. Every section the walk enters
 *    is drawn (its faces can be seen from the open region it was entered from); the rest are not.
 *
 * The walk sees every section a straight line from any point of the eye's section can reach through open cells, so the result
 * does not change while the eye moves inside a section, and nothing that can be seen is left out. A section is entered again by the
 * same face when the new walk has taken fewer kinds of steps than every earlier one through that face (block games enter each section
 * once; then the first walk's steps can forbid a turn a later walk could take, and sections that can be seen go missing).
 *
 * Faces are numbered like the mesher's: 0 +x, 1 -x, 2 +y, 3 -y, 4 +z, 5 -z. The opposite of face f is f ^ 1.
 */
import {CS} from "./constants.js";
import {OPAQUE} from "./blocks.js";

/** Step [dx, dy, dz] out through each face. */
export const FACE_STEP = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
/** Bit index (0..14) of each unordered pair of different faces, by a * 6 + b. */
const PAIR = new Int8Array(36).fill(-1);
{
  let k = 0;
  for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) { PAIR[a * 6 + b] = PAIR[b * 6 + a] = k++; }
}
/** Face joins of a section where every face reaches every other one (all air, or not known yet). */
export const ALL_JOINED = (1 << 15) - 1;
/** The pair bits of every set of faces (6-bit set -> 15-bit joins). */
const JOINS_OF_FACES = Int16Array.from({length: 64}, (_, faces) => {
  let m = 0;
  for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) if (faces & (1 << a) && faces & (1 << b)) m |= 1 << PAIR[a * 6 + b];
  return m;
});
const SECTION_CELLS = CS * CS * CS;
/**
 * Hidden sections between two drawn ones of a column are drawn anyway when they hold at most this many triangles, so the column stays
 * one draw call: a WebGL draw call costs the CPU tens of microseconds, about what a GPU takes for a few thousand small triangles that
 * fail the depth test. Measured at y -300 (agents/.scratchpad/voxel23r/cullcheck.cjs): without joining, culling halved the triangles
 * but raised the draw calls from 458 to 714.
 */
const GAP_JOIN_TRIANGLES = 4096;
/**
 * Blocks added to every side of a section's box before the camera's frustum test. The vertex shader moves plants and leaves by up to
 * MAX_SWAY_BLOCKS * LEAF_BEND = 0.5 block (shaders/chunk.js), so a section just outside the frustum can still reach into it; twice that is room enough.
 */
const FRUSTUM_MARGIN = 1;

/**
 * Pure function. The geometry groups that draw the index ranges `isOn` accepts, in order. A run of rejected ranges between two drawn
 * ones is drawn anyway when it holds at most GAP_JOIN_TRIANGLES triangles (see there), so the groups stay few.
 *
 * @param {Array<{sy: number, start: number, count: number}>} ranges - index range of each section of a mesh, in index order
 * @param {(range: object) => boolean} isOn - whether a section is drawn
 * @returns {Array<{start: number, count: number, materialIndex: number}>}
 *
 * @example joinRuns([{sy: 0, start: 0, count: 6}, {sy: 1, start: 6, count: 6}, {sy: 2, start: 12, count: 6}], r => r.sy !== 1) // [{start: 0, count: 18, materialIndex: 0}]
 * @example joinRuns([{sy: 0, start: 0, count: 6}, {sy: 1, start: 6, count: 99999}, {sy: 2, start: 99999 + 6, count: 6}], r => r.sy !== 1).length // 2
 * @example joinRuns([{sy: 0, start: 0, count: 6}], () => false) // []
 */
export function joinRuns(ranges, isOn) {
  const groups = [];
  let last = null, gap = 0; // gap: indices of hidden sections since the last drawn one
  for (const r of ranges) {
    if (!isOn(r)) { gap += r.count; continue; }
    if (last && gap <= GAP_JOIN_TRIANGLES * 3) last.count = r.start + r.count - last.start; // drawing a small hidden gap costs less than one more draw call
    else groups.push(last = {start: r.start, count: r.count, materialIndex: 0});
    gap = 0;
  }
  return groups;
}
/**
 * The steps of a walk as a set of directions (6 bits, one per face; never both directions of one axis) numbered 0..26 (each axis:
 * none, plus or minus), and for each number the bits of every number whose set is a subset of it.
 */
const STEP_SET = new Int8Array(64).fill(-1), SUBSETS = new Int32Array(27);
{
  const axis = (s, a) => (s >> (2 * a)) & 3; // 0 none, 1 plus, 2 minus (faces 2a and 2a + 1)
  for (let s = 0; s < 64; s++) if (axis(s, 0) < 3 && axis(s, 1) < 3 && axis(s, 2) < 3) STEP_SET[s] = axis(s, 0) + 3 * axis(s, 1) + 9 * axis(s, 2);
  for (let s = 0; s < 64; s++) if (STEP_SET[s] >= 0) for (let t = 0; t < 64; t++) if (STEP_SET[t] >= 0 && (t & s) === t) SUBSETS[STEP_SET[s]] |= 1 << STEP_SET[t];
}

/**
 * Pure function. Whether two different faces are joined in a section's face joins.
 * @param {number} joins - 15-bit face joins
 * @param {number} a @param {number} b - faces 0..5, a !== b
 * @returns {boolean}
 * @example joined(ALL_JOINED, 0, 1) // true
 * @example joined(0, 2, 3) // false
 * @example joined(1 << 0, 0, 1) // true (bit 0 is the pair +x, -x)
 */
export const joined = (joins, a, b) => (joins & (1 << PAIR[a * 6 + b])) !== 0;

/**
 * Pure function. The face joins of one 16-cubed section read out of a larger block array: a flood fill over its open cells (cells
 * whose block is not opaque), recording which faces each open region touches.
 *
 * @param {ArrayLike<number>} blocks - block ids
 * @param {number} origin - index in `blocks` of the section's cell (0, 0, 0)
 * @param {number} strideY @param {number} strideZ - index steps for y and z (x steps by 1)
 * @param {ArrayLike<number>} opaque - 1 for block ids that hide what is behind them (blocks.js OPAQUE)
 * @returns {number} 15-bit face joins
 *
 * @example faceJoins(new Uint16Array(4096), 0, 256, 16, [0, 1]) // 32767 (all air: every face reaches every face)
 * @example faceJoins(new Uint16Array(4096).fill(1), 0, 256, 16, [0, 1]) // 0 (solid rock)
 * @example // a wall of rock across x = 8: +x and -x are not joined, +y and -y are (an open region on each side touches both)
 * const wall = new Uint16Array(4096); for (let i = 0; i < 4096; i++) if ((i & 15) === 8) wall[i] = 1;
 * joined(faceJoins(wall, 0, 256, 16, [0, 1]), 0, 1) // false
 * joined(faceJoins(wall, 0, 256, 16, [0, 1]), 2, 3) // true
 */
export function faceJoins(blocks, origin, strideY, strideZ, opaque) {
  const at = c => blocks[origin + (c & 15) + ((c >> 4) & 15) * strideZ + (c >> 8) * strideY];
  const seen = new Uint8Array(SECTION_CELLS), queue = new Uint16Array(SECTION_CELLS);
  let joins = 0;
  for (let start = 0; start < SECTION_CELLS; start++) {
    if (seen[start]) continue;
    seen[start] = 1;
    if (opaque[at(start)]) continue;
    let head = 0, tail = 0, faces = 0;
    queue[tail++] = start;
    while (head < tail) {
      const c = queue[head++], x = c & 15, z = (c >> 4) & 15, y = c >> 8;
      if (x === CS - 1) faces |= 1; else if (x === 0) faces |= 2;
      if (y === CS - 1) faces |= 4; else if (y === 0) faces |= 8;
      if (z === CS - 1) faces |= 16; else if (z === 0) faces |= 32;
      if (x < CS - 1) tail = step(c + 1, tail); if (x > 0) tail = step(c - 1, tail);
      if (z < CS - 1) tail = step(c + CS, tail); if (z > 0) tail = step(c - CS, tail);
      if (y < CS - 1) tail = step(c + CS * CS, tail); if (y > 0) tail = step(c - CS * CS, tail);
    }
    joins |= JOINS_OF_FACES[faces];
    if (joins === ALL_JOINED) return joins;
  }
  return joins;

  /** Marks a neighbour cell seen and queues it when it is open; returns the new queue tail. */
  function step(n, tail) {
    if (seen[n]) return tail;
    seen[n] = 1;
    if (!opaque[at(n)]) queue[tail++] = n;
    return tail;
  }
}

/**
 * Pure function (when `joinsAt` is). The sections an eye can see through open cells, inside a box of sections.
 *
 * @param {{x0: number, z0: number, y0: number, w: number, d: number, h: number}} box - columns x0 .. x0 + w - 1 and z0 .. z0 + d - 1,
 *   sections y0 .. y0 + h - 1; the walk does not leave it (a straight line that leaves a box cannot come back into it)
 * @param {number[]} eye - [cx, sy, cz] the eye's section (clamped into the box: from above all geometry the top layer of air sees the same)
 * @param {(cx: number, sy: number, cz: number) => number} joinsAt - face joins of a section (ALL_JOINED where not known)
 * @returns {Uint8Array} 1 for every section that may be seen, index ((cz - z0) * w + (cx - x0)) * h + (sy - y0)
 *
 * @example // a row of three sections whose middle one is rock: the middle one is seen (its face toward the eye), the far one is not
 * Array.from(reachableSections({x0: 0, z0: 0, y0: 0, w: 3, d: 1, h: 1}, [0, 0, 0], cx => cx === 1 ? 0 : ALL_JOINED)) // [1, 1, 0]
 * @example // the same row in open air: all three are seen
 * Array.from(reachableSections({x0: 0, z0: 0, y0: 0, w: 3, d: 1, h: 1}, [0, 0, 0], () => ALL_JOINED)) // [1, 1, 1]
 */
export function reachableSections(box, eye, joinsAt) {
  const {x0, z0, y0, w, d, h} = box, n = w * d * h;
  const reached = new Uint8Array(n), entered = new Int32Array(n * 6), joins = new Int32Array(n).fill(-1), queue = [];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const ex = clamp(eye[0], x0, x0 + w - 1), ey = clamp(eye[1], y0, y0 + h - 1), ez = clamp(eye[2], z0, z0 + d - 1);
  const index = (x, y, z) => ((z - z0) * w + (x - x0)) * h + (y - y0);
  /**
   * Enters the neighbour of (x, y, z) across face f, after the steps `dirs`. It is queued unless it was already entered by the same
   * face with steps that allow at least as much (a subset of `dirs`): such a walk can go everywhere this one can.
   */
  const enter = (x, y, z, f, dirs) => {
    const nx = x + FACE_STEP[f][0], ny = y + FACE_STEP[f][1], nz = z + FACE_STEP[f][2];
    if (nx < x0 || nx >= x0 + w || nz < z0 || nz >= z0 + d || ny < y0 || ny >= y0 + h) return;
    const i = index(nx, ny, nz), back = f ^ 1, steps = dirs | (1 << f), k = STEP_SET[steps];
    if (entered[i * 6 + back] & SUBSETS[k]) return;
    entered[i * 6 + back] |= 1 << k;
    reached[i] = 1;
    queue.push(nx, ny, nz, back, steps);
  };
  reached[index(ex, ey, ez)] = 1;
  for (let f = 0; f < 6; f++) enter(ex, ey, ez, f, 0);
  for (let q = 0; q < queue.length; q += 5) {
    const x = queue[q], y = queue[q + 1], z = queue[q + 2], from = queue[q + 3], dirs = queue[q + 4], i = index(x, y, z);
    if (joins[i] < 0) joins[i] = joinsAt(x, y, z);
    const m = joins[i];
    if (m === 0) continue;
    for (let f = 0; f < 6; f++) {
      if (f === from || dirs & (1 << (f ^ 1)) || !joined(m, from, f)) continue;
      enter(x, y, z, f, dirs);
    }
  }
  return reached;
}

/**
 * Pure function. Whether a walk result marks a section reached; false outside the walk's box (in y; x and z must be inside).
 * @param {{x0: number, z0: number, y0: number, w: number, h: number}} box
 * @param {Uint8Array} reached - from reachableSections
 * @param {number} cx @param {number} sy @param {number} cz
 * @returns {boolean}
 * @example inBox({x0: 0, z0: 0, y0: 0, w: 3, d: 1, h: 1}, Uint8Array.from([1, 1, 0]), 1, 0, 0) // true
 * @example inBox({x0: 0, z0: 0, y0: 0, w: 3, d: 1, h: 1}, Uint8Array.from([1, 1, 0]), 2, 0, 0) // false
 */
export function inBox(box, reached, cx, sy, cz) {
  const y = sy - box.y0;
  return y >= 0 && y < box.h && reached[((cz - box.z0) * box.w + (cx - box.x0)) * box.h + y] === 1;
}

/**
 * Pure function. Whether an axis-aligned box touches the volume inside six planes (a camera frustum). The planes face inward: a point is
 * inside a plane when normal . point + constant >= 0. Tests only the corner of the box that is farthest inside each plane, so it never
 * rejects a box that touches the volume (it may keep a box near a frustum edge that does not).
 *
 * @param {Array<{normal: {x: number, y: number, z: number}, constant: number}>} planes - THREE.Frustum.planes
 * @param {number} x0 @param {number} y0 @param {number} z0 - the box's lowest corner
 * @param {number} x1 @param {number} y1 @param {number} z1 - its highest corner
 * @returns {boolean}
 *
 * @example const planes = [{normal: {x: 1, y: 0, z: 0}, constant: 0}]; // the half space x >= 0
 * boxInPlanes(planes, -2, 0, 0, -1, 1, 1) // false (wholly at x < 0)
 * @example boxInPlanes([{normal: {x: 1, y: 0, z: 0}, constant: 0}], -1, 0, 0, 1, 1, 1) // true (straddles x = 0)
 */
export function boxInPlanes(planes, x0, y0, z0, x1, y1, z1) {
  for (let i = 0; i < planes.length; i++) {
    const n = planes[i].normal;
    if (n.x * (n.x > 0 ? x1 : x0) + n.y * (n.y > 0 ? y1 : y0) + n.z * (n.z > 0 ? z1 : z0) + planes[i].constant < 0) return false;
  }
  return true;
}

/**
 * Cave culling on the main thread: keeps, per chunk column mesh, the geometry groups of the sections the eye can see (`culled`),
 * next to the groups that draw everything (`full`; the shadow maps use those; portal views pick their own, shaders/portal.js). The renderer swaps them per pass.
 */
export class SectionCull {
  constructor() {
    /** @type {import("./world.js").World|null} */
    this.world = null;
    /** Off (tests): `culled` groups draw everything. */
    this.enabled = true;
    this.lastKey = ""; this.lastVersion = -1;
    /** The last walk (reachableSections) and its box, or null when it drew everything. */
    this.reached = null; this.box = null;
    this.numbers = {runs: 0, ms: 0, sections: 0, reached: 0, box: null, view: 0, viewOf: 0};
    /** Whether `fit` narrows the groups to the camera's frustum (tests turn it off to compare). */
    this.frustum = true;
    this.flags = new Uint8Array(0);
  }

  /** Command. Culls the chunks of this world from the next frame on. */
  attach(world) { this.world = world; this.lastVersion = -1; this.lastKey = ""; }

  /** Command. Stops culling (the world went away). */
  detach() { this.world = null; }

  /**
   * Command. When the eye's section or the world's sections changed since the last call: walks the sections the eye can see and
   * writes each column mesh's `userData.culled` groups (columns past the view distance draw everything).
   * @param {{x: number, y: number, z: number}} eye - camera position in blocks
   * @param {number} reach - the camera's far plane in blocks
   * @returns {boolean} whether the groups were rewritten
   */
  update(eye, reach) {
    const w = this.world;
    if (!w) return false;
    const cx = Math.floor(eye.x / CS), sy = Math.floor(eye.y / CS), cz = Math.floor(eye.z / CS);
    // an eye inside an opaque block (a teleport, a camera pushed into a wall) sees through the block's missing inner faces, along lines
    // that cross no open cell: the walk cannot follow those, so everything is drawn while it is there
    const inRock = OPAQUE[w.getBlock(Math.floor(eye.x), Math.floor(eye.y), Math.floor(eye.z))] === 1;
    const key = `${cx},${sy},${cz},${w.viewDistance},${Math.ceil(reach / CS)},${this.enabled && !inRock}`;
    if (key === this.lastKey && w.cullVersion === this.lastVersion) return false;
    this.lastKey = key; this.lastVersion = w.cullVersion;
    const t0 = performance.now(), R = w.viewDistance;
    let reached = null, box = null;
    if (this.enabled && !inRock) {
      box = w.cullBox(cx, cz, eye.y, reach);
      reached = reachableSections(box, [cx, sy, cz], (x, y, z) => w.sectionJoins(x, y, z));
    }
    let sections = 0, seen = 0;
    for (const col of w.columns.values()) {
      if (!col.meshes) continue;
      const inside = reached && Math.max(Math.abs(col.cx - cx), Math.abs(col.cz - cz)) <= R;
      for (const mesh of col.meshes.children) {
        const ud = mesh.userData;
        if (!ud.ranges) continue;
        if (!inside) { ud.culled = ud.full; continue; }
        ud.culled = joinRuns(ud.ranges, r => {
          const on = inBox(box, reached, col.cx, r.sy, col.cz);
          sections++; if (on) seen++;
          return on;
        });
      }
    }
    this.numbers = {runs: this.numbers.runs + 1, ms: performance.now() - t0, sections, reached: seen, box};
    this.reached = reached; this.box = box;
    return true;
  }

  /**
   * Command. Writes each chunk mesh's `userData.view`: the geometry groups of the sections that the cave walk lets through (`culled`) and
   * whose box touches the camera's frustum. The walk does not depend on where the eye looks, and three.js tests only a whole column
   * mesh (its bounding sphere spans every section of the column, hundreds of blocks of height in the deep), so without this every section
   * behind the camera and above or below the view was drawn. Call once per frame after `update`, with the frustum of the camera that
   * draws the main view. A mesh whose set of sections did not change keeps its groups (no allocation).
   * @param {{planes: Array<{normal: {x: number, y: number, z: number}, constant: number}>}} frustum - THREE.Frustum of the camera
   */
  fit(frustum) {
    const w = this.world;
    if (!w) return;
    const planes = frustum.planes, M = FRUSTUM_MARGIN, R = w.viewDistance, {cx, cz} = w.center;
    let seen = 0, total = 0;
    for (const col of w.columns.values()) {
      if (!col.meshes) continue;
      const x0 = col.cx * CS - M, x1 = col.cx * CS + CS + M, z0 = col.cz * CS - M, z1 = col.cz * CS + CS + M;
      const walked = this.reached && Math.max(Math.abs(col.cx - cx), Math.abs(col.cz - cz)) <= R; // the walk covers the columns of the view distance; past them everything stays on
      for (const mesh of col.meshes.children) {
        const ud = mesh.userData, ranges = ud.ranges;
        if (!ranges) continue;
        if (!this.frustum) { ud.view = ud.culled; ud.flags = null; continue; }
        if (this.flags.length < ranges.length) this.flags = new Uint8Array(ranges.length * 2);
        const flags = this.flags;
        let changed = !ud.flags || ud.flags.length !== ranges.length;
        const columnIn = boxInPlanes(planes, x0, ranges[0].sy * CS - M, z0, x1, (ranges[ranges.length - 1].sy + 1) * CS + M, z1);
        for (let i = 0; i < ranges.length; i++) {
          const sy = ranges[i].sy;
          const on = columnIn && (!walked || inBox(this.box, this.reached, col.cx, sy, col.cz)) && boxInPlanes(planes, x0, sy * CS - M, z0, x1, (sy + 1) * CS + M, z1) ? 1 : 0;
          flags[i] = on; total++; seen += on;
          if (!changed && ud.flags[i] !== on) changed = true;
        }
        if (!changed) continue;
        ud.flags = flags.slice(0, ranges.length);
        let at = 0; // joinRuns asks about every range once, in order
        ud.view = joinRuns(ranges, () => flags[at++] === 1);
      }
    }
    this.numbers.view = seen; this.numbers.viewOf = total;
  }

  /**
   * Query. Whether the last walk may see a section (true where it did not look: culling off, the eye in rock, outside its box).
   * The portal views (shaders/portal.js) skip a portal whose opening the eye cannot see.
   * @param {number} cx @param {number} sy @param {number} cz - section coordinates
   * @returns {boolean}
   */
  sees(cx, sy, cz) {
    const b = this.box;
    if (!this.reached || cx < b.x0 || cx >= b.x0 + b.w || cz < b.z0 || cz >= b.z0 + b.d || sy < b.y0 || sy >= b.y0 + b.h) return true;
    return inBox(b, this.reached, cx, sy, cz);
  }

  /** Query. Numbers for tests and the debug line: walks done, the last walk's time, mesh sections and how many of them are drawn. */
  stats() { return {...this.numbers, enabled: this.enabled}; }
}
