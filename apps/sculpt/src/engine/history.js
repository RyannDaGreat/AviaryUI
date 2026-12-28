/**
 * Undo and redo. Three kinds of entries:
 * - delta: what one stroke changed (touched vertices and triangle slots before and after, plus appended ones),
 * - arrays: a whole per-vertex array before and after (mask and paint operations on the whole mesh),
 * - snapshot: a whole mesh before and after (new primitive, demo, import, subdivide, remesh).
 */

/** Per-vertex arrays a delta restores, with their sizes per vertex. */
const VERTEX_ARRAYS = [["pos", 3], ["col", 3], ["mask", 1]];

export class StrokeRecord {
  /**
   * Command. Start recording changes to `mesh`. `scratch` is a reusable store (see makeScratch) so a stroke does not
   * allocate arrays the size of the mesh.
   * @param {import('./sculpt-mesh.js').SculptMesh} mesh
   * @param {ReturnType<typeof makeScratch>} scratch
   */
  constructor(mesh, scratch) {
    this.mesh = mesh;
    this.vertCount0 = mesh.vertCount;
    this.triCount0 = mesh.triCount;
    this.touchedVerts = [];
    this.touchedTris = [];
    this.scratch = scratch;
    growScratch(scratch, mesh.vertCount, mesh.triCount);
    this.id = ++scratch.strokeId;
  }

  /** Command. Save vertex v's state the first time this stroke changes it. */
  touchVert(v) {
    const s = this.scratch, m = this.mesh;
    if (v >= this.vertCount0 || s.vertMark[v] === this.id) return;
    s.vertMark[v] = this.id;
    this.touchedVerts.push(v);
    s.pos[v * 3] = m.pos[v * 3]; s.pos[v * 3 + 1] = m.pos[v * 3 + 1]; s.pos[v * 3 + 2] = m.pos[v * 3 + 2];
    s.nrm[v * 3] = m.nrm[v * 3]; s.nrm[v * 3 + 1] = m.nrm[v * 3 + 1]; s.nrm[v * 3 + 2] = m.nrm[v * 3 + 2];
    s.col[v * 3] = m.col[v * 3]; s.col[v * 3 + 1] = m.col[v * 3 + 1]; s.col[v * 3 + 2] = m.col[v * 3 + 2];
    s.mask[v] = m.mask[v];
  }

  /** Query. Was vertex v touched by this stroke (original state in scratch)? New vertices count as untouched. */
  touched(v) { return v < this.vertCount0 && this.scratch.vertMark[v] === this.id; }

  /** Command. Save triangle slot t the first time this stroke rewires it. */
  touchTri(t) {
    const s = this.scratch;
    if (t >= this.triCount0 || s.triMark[t] === this.id) return;
    s.triMark[t] = this.id;
    this.touchedTris.push(t);
    s.tri[t * 3] = this.mesh.idx[t * 3]; s.tri[t * 3 + 1] = this.mesh.idx[t * 3 + 1]; s.tri[t * 3 + 2] = this.mesh.idx[t * 3 + 2];
  }

  /** Query. Did the stroke add or rewire triangles? */
  get topologyChanged() { return this.mesh.triCount !== this.triCount0 || this.touchedTris.length > 0; }

  /**
   * Query. The finished stroke as a history entry, or null if nothing changed.
   * @returns {object|null}
   */
  finish() {
    const m = this.mesh, s = this.scratch;
    const newVerts = m.vertCount - this.vertCount0, newTris = m.triCount - this.triCount0;
    if (!this.touchedVerts.length && !this.touchedTris.length && !newVerts && !newTris) return null;
    const verts = Uint32Array.from(this.touchedVerts);
    const before = {}, after = {};
    for (const [name, size] of VERTEX_ARRAYS) {
      before[name] = gather(s[name], verts, size);
      after[name] = gather(m[name], verts, size);
    }
    const appended = {};
    for (const [name, size] of VERTEX_ARRAYS) appended[name] = m[name].slice(this.vertCount0 * size, m.vertCount * size);
    const tris = Uint32Array.from(this.touchedTris);
    return {
      kind: "delta", verts, before, after, appended,
      vertCount: [this.vertCount0, m.vertCount], triCount: [this.triCount0, m.triCount],
      tris, trisBefore: gather(s.tri, tris, 3), trisAfter: gather(m.idx, tris, 3), appendedTris: m.idx.slice(this.triCount0 * 3, m.triCount * 3),
    };
  }
}

/**
 * Pure function. Gather `size`-wide items of `source` at `indices` into a packed array of the same type.
 *
 * @example Array.from(gather(new Float32Array([0, 1, 2, 3, 4, 5]), [2, 0], 2)) // [4, 5, 0, 1]
 */
export function gather(source, indices, size) {
  const out = new source.constructor(indices.length * size);
  for (let i = 0; i < indices.length; i++) for (let k = 0; k < size; k++) out[i * size + k] = source[indices[i] * size + k];
  return out;
}

/** Pure function. An empty reusable scratch store for StrokeRecord. @example makeScratch().strokeId // 0 */
export function makeScratch() {
  return {strokeId: 0, vertCap: 0, triCap: 0, vertMark: new Uint32Array(0), triMark: new Uint32Array(0),
    pos: new Float32Array(0), nrm: new Float32Array(0), col: new Float32Array(0), mask: new Float32Array(0), tri: new Uint32Array(0), layer: new Float32Array(0)};
}

/** Command. Grow a scratch store to hold `vertCount` vertices and `triCount` triangles (marks reset on growth). */
function growScratch(s, vertCount, triCount) {
  if (vertCount > s.vertCap) {
    s.vertCap = Math.ceil(vertCount * 1.5);  // headroom: dyntopo grows the mesh stroke by stroke
    s.vertMark = new Uint32Array(s.vertCap); s.pos = new Float32Array(s.vertCap * 3); s.nrm = new Float32Array(s.vertCap * 3);
    s.col = new Float32Array(s.vertCap * 3); s.mask = new Float32Array(s.vertCap); s.layer = new Float32Array(s.vertCap);
  }
  if (triCount > s.triCap) { s.triCap = Math.ceil(triCount * 1.5); s.triMark = new Uint32Array(s.triCap); s.tri = new Uint32Array(s.triCap * 3); }
}

/**
 * Command. Apply a delta entry to the mesh in one direction.
 * @param {import('./sculpt-mesh.js').SculptMesh} mesh
 * @param {object} e - A delta entry from StrokeRecord.finish()
 * @param {boolean} forward - true = redo (after state), false = undo (before state)
 */
function applyDelta(mesh, e, forward) {
  const side = forward ? 1 : 0, vertCount = e.vertCount[side], triCount = e.triCount[side];
  const topology = e.triCount[0] !== e.triCount[1] || e.tris.length > 0;
  mesh.ensureVertCapacity(vertCount);
  mesh.ensureTriCapacity(triCount);
  if (forward) for (const [name, size] of VERTEX_ARRAYS) mesh[name].set(e.appended[name], e.vertCount[0] * size);
  mesh.vertCount = vertCount;
  const values = forward ? e.after : e.before;
  for (const [name, size] of VERTEX_ARRAYS) {
    const target = mesh[name], source = values[name];
    for (let i = 0; i < e.verts.length; i++) for (let k = 0; k < size; k++) target[e.verts[i] * size + k] = source[i * size + k];
  }
  if (forward) mesh.idx.set(e.appendedTris, e.triCount[0] * 3);
  const tris = forward ? e.trisAfter : e.trisBefore;
  for (let i = 0; i < e.tris.length; i++) for (let k = 0; k < 3; k++) mesh.idx[e.tris[i] * 3 + k] = tris[i * 3 + k];
  mesh.triCount = triCount;
  if (topology) {
    mesh.rebuildAdjacency();
    mesh.computeAllNormals();
    mesh.rebuildBVH();
    mesh.markAll();
    mesh.touch(true);
  } else {
    mesh.updateNormals(e.verts);
    for (let i = 0; i < e.verts.length; i++) mesh.markVert(e.verts[i]);
    mesh.bvh.refit();
    mesh.touch();
  }
}

export class History {
  /**
   * Command. An undo stack bound to an editor that owns `mesh` and can `replaceMesh(meshData)`.
   * @param {{mesh: import('./sculpt-mesh.js').SculptMesh, replaceMesh: (data: object) => void}} editor
   */
  constructor(editor) {
    this.editor = editor;
    this.undoStack = [];
    this.redoStack = [];
    this.version = 0;  // bumps on every change, so the UI can refresh its enabled states
  }

  /** Command. Record a new entry (clears redo). */
  push(entry) {
    if (!entry) return;
    this.undoStack.push(entry);
    this.redoStack.length = 0;
    this.version++;
  }

  /** Command. Forget everything (a new document). */
  clear() { this.undoStack.length = 0; this.redoStack.length = 0; this.version++; }

  /** Query. */
  get canUndo() { return this.undoStack.length > 0; }
  /** Query. */
  get canRedo() { return this.redoStack.length > 0; }

  /** Command. Undo the last entry. @returns {boolean} whether anything happened */
  undo() { return this.step(this.undoStack, this.redoStack, false); }

  /** Command. Redo the last undone entry. @returns {boolean} */
  redo() { return this.step(this.redoStack, this.undoStack, true); }

  /** Command. Move one entry from `from` to `to`, applying it forward or backward. */
  step(from, to, forward) {
    const e = from.pop();
    if (!e) return false;
    this.apply(e, forward);
    to.push(e);
    this.version++;
    return true;
  }

  /** Command. Apply one entry to the mesh, forward (redo) or backward (undo). */
  apply(e, forward) {
    const mesh = this.editor.mesh;
    if (e.kind === "delta") applyDelta(mesh, e, forward);
    else if (e.kind === "arrays") {
      mesh[e.name].set(forward ? e.after : e.before);
      if (e.name === "pos") { mesh.computeAllNormals(); mesh.bvh.refit(); }
      mesh.markAll(); mesh.touch();
    } else if (e.kind === "snapshot") this.editor.replaceMesh(forward ? e.after : e.before);
    else throw new Error(`History: unknown entry kind ${e.kind}`);
  }

  /** Command. Take back an entry that was never pushed (a stroke thrown away). Both stacks are left alone. @param {object} entry */
  revert(entry) { this.apply(entry, false); }
}
