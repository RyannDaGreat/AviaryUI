/**
 * Meshes of assemblies. An assembly's blocks are meshed by the world's own mesher (game/worker.js, run in this class's own small worker
 * pool, so world jobs and assembly jobs never mix results), column by column in local space. The column meshes are children of the
 * assembly's root object, which carries its position and rotation; the meshes use the renderer's ordinary chunk materials, so
 * lighting, shadows, fog, water and glass look the same as on static terrain.
 */
import {CS, LEGACY_H} from "../constants.js";
import {watchWorker, reportFault} from "../health.js";
import {oomText, arraysBytes} from "../memory.js";
import {columnId} from "./grid.js";
import {SHADOW_LAYER} from "../shaders/shadow.js";
import * as THREE from "three";

/** Workers that mesh assemblies (an island is about 30 columns; meshing is the only cost of making one). */
const MESH_WORKERS = 2;
/** The sky light of an assembly's mesh never falls below this level (0..15): an island's underside and rooms stay readable. */
const SKY_FLOOR = 9;
/** Jobs sent per frame (each copies the columns it needs). */
const JOBS_PER_FRAME = 4;
/** Jobs one worker may hold at once, as the world's workers do (world.js JOBS_PER_WORKER): more only queue up copies of columns in the worker, which is memory (an island of 30 columns made 30 queued copies of up to nine columns each, and every island and moving part that changes adds more). */
const JOBS_PER_WORKER = 2;
/** After a worker says it is out of memory, a column waits this long before its job is sent again (the message is shown at once; a retry on the next frame would fail the same way and fill the console). */
const OOM_RETRY_MS = 10000;

/** Numbers per vertex of the `own` attribute: x, y, z in the assembly's cells, and 0 (a world chunk has no such attribute, which a shader reads as w = 1). */
const OWN_STRIDE = 4;

/**
 * Pure function. The `own` attribute of a column mesh: each vertex's position in the assembly's own cells (column-local position plus the column's offset), with w = 0.
 * The chunk shader keys block variants, turns and glass sparkle on it, so they belong to the block and stay put while the assembly moves (shaders/chunk.js ownPos).
 *
 * @param {Float32Array} positions - x, y, z per vertex, relative to the column's group
 * @param {number[]} offset - [x, y, z] of the group in the assembly's cells
 * @returns {Float32Array} x, y, z, 0 per vertex
 *
 * @example ownPositions(new Float32Array([1, 2, 3]), [16, -1, 32]) // Float32Array [17, 1, 35, 0]
 */
export function ownPositions(positions, offset) {
  const out = new Float32Array(positions.length / 3 * OWN_STRIDE);
  for (let i = 0, j = 0; i < positions.length; i += 3, j += OWN_STRIDE) { out[j] = positions[i] + offset[0]; out[j + 1] = positions[i + 1] + offset[1]; out[j + 2] = positions[i + 2] + offset[2]; }
  return out;
}

export class AssemblyMesher {
  /** @param {import("../render.js").Renderer} renderer */
  constructor(renderer) {
    this.renderer = renderer;
    this.workers = Array.from({length: MESH_WORKERS}, () => {
      const worker = new Worker(new URL("../worker.js", import.meta.url), {type: "module"});
      const entry = {worker, busy: 0, held: {scratch: 0, builders: 0}};
      worker.onmessage = e => { if (e.data.type === "started") return; entry.busy--; entry.held = e.data.held; this.finish(e.data); };
      watchWorker(worker, "assembly mesh worker", () => entry.busy > 0);
      return entry;
    });
    this.nextId = 1;
    /** @type {Map<number, {asm: object, cx: number, cz: number, bytes: number}>} jobs in flight */
    this.jobs = new Map();
  }

  /**
   * Command (stops threads). Keeps at most `count` mesh workers (at least one): the extra ones that have no job in flight are stopped (the memory governor; a busy one is stopped at a later call).
   * @param {number} count
   */
  trim(count) {
    for (const w of this.workers.slice(Math.max(1, count))) if (w.busy === 0) { w.worker.terminate(); this.workers.splice(this.workers.indexOf(w), 1); }
  }

  /** Query. The worker with the fewest jobs in flight that has room, or null when both are full. */
  freeWorker() {
    let best = null;
    for (const w of this.workers) if (w.busy < JOBS_PER_WORKER && (!best || w.busy < best.busy)) best = w;
    return best;
  }

  /** Query. Memory of the assembly meshing: bytes of columns sent to the workers and not yet answered, and what the workers hold between jobs. */
  memory() {
    let queued = 0, held = 0;
    for (const j of this.jobs.values()) queued += j.bytes;
    for (const w of this.workers) held += w.held.scratch + w.held.builders;
    return {queued, held, workers: this.workers.length};
  }

  /** Query. Number of jobs in flight. */
  get busy() { return this.jobs.size; }

  /**
   * Command. Sends the dirty columns of an assembly to the workers (a few per call, and only while a worker has room); columns with no blocks lose their mesh at once.
   * @param {import("./assembly.js").Assembly} asm
   * @returns {boolean} whether the assembly still has dirty columns
   */
  pump(asm) {
    let sent = 0;
    for (const key of [...asm.dirty]) {
      if (sent >= JOBS_PER_FRAME) return true;
      const col = asm.grid.cols.get(key);
      if (!col || col.count === 0) { asm.dirty.delete(key); this.drop(asm, key); continue; }
      const w = this.freeWorker();
      if (!w) return true; // both workers are busy: the column stays dirty and goes next frame
      asm.dirty.delete(key);
      const cols = asm.grid.neighbourhood(col.cx, col.cz), id = this.nextId++, taken = cols.filter(Boolean);
      this.jobs.set(id, {asm, cx: col.cx, cz: col.cz, bytes: arraysBytes(taken)});
      w.busy++;
      w.worker.postMessage({type: "mesh", id, cx: col.cx, cz: col.cz, cols, y0: 0, h: LEGACY_H, syLo: 0, syHi: LEGACY_H / CS - 1, floorY: 0, skyFloor: SKY_FLOOR}, taken.map(c => c.buffer)); // flat 2.1 columns, open sky above
      sent++;
    }
    return false;
  }

  /** Command. A worker result: builds the column meshes and hangs them under the assembly's root. */
  finish(r) {
    const job = this.jobs.get(r.id);
    this.jobs.delete(r.id);
    if (r.type === "oom") { this.failed(job, r); return; }
    if (!job || job.asm.disposed) return;
    const asm = job.asm, key = columnId(job.cx, job.cz);
    this.drop(asm, key);
    if (!r.sections.length) return;
    const fake = {cx: job.cx, cz: job.cz, meshes: null}, shadows = this.renderer.shadows, shadowsWere = shadows.dirty;
    this.renderer.setColumnMeshes(fake, r);
    const group = fake.meshes;
    if (asm.noShadow) { group.traverse(o => o.layers.disable(SHADOW_LAYER)); shadows.dirty = shadowsWere; } // it casts none: its meshes coming and going must not make the shadow maps redraw
    this.renderer.chunkGroup.remove(group); // setColumnMeshes parents under the terrain group; assembly meshes follow their own root instead
    group.position.y = -asm.grid.yOffset;
    group.updateMatrix();
    const offset = [job.cx * CS, -asm.grid.yOffset, job.cz * CS];
    group.traverse(o => { // before the first draw: the arrays are released at upload
      if (!o.isMesh) return;
      const own = new THREE.BufferAttribute(ownPositions(o.geometry.attributes.position.array, offset), OWN_STRIDE);
      own.onUpload(function () { this.array = null; });
      o.geometry.setAttribute("own", own);
    });
    asm.root.add(group);
    asm.meshes.set(key, fake);
    asm.meshedOnce = true;
  }

  /** Command. A worker could not allocate for a job even after giving back its scratch arrays and trying again: says so loudly, and sends the column again after OOM_RETRY_MS. */
  failed(job, r) {
    reportFault("error", oomText({...r, label: "assembly mesh worker"}));
    if (job && !job.asm.disposed) setTimeout(() => { if (!job.asm.disposed) job.asm.dirty.add(columnId(job.cx, job.cz)); }, OOM_RETRY_MS);
  }

  /** Command. Frees the mesh of one column of an assembly. */
  drop(asm, key) {
    const fake = asm.meshes.get(key);
    if (!fake) return;
    const shadows = this.renderer.shadows, shadowsWere = shadows.dirty;
    asm.root.remove(fake.meshes);
    this.renderer.removeColumn(fake);
    if (asm.noShadow) shadows.dirty = shadowsWere;
    asm.meshes.delete(key);
  }

  /** Command. Frees every mesh of an assembly. */
  dropAll(asm) { for (const key of [...asm.meshes.keys()]) this.drop(asm, key); }

  /** Command. Stops the workers. */
  dispose() { for (const w of this.workers) w.worker.terminate(); this.jobs.clear(); }
}

/**
 * Pure function. The neighbouring columns (as [dcx, dcz]) that an edit at a local cell makes dirty too: faces and ambient occlusion reach one block, light further.
 *
 * @param {number} lx @param {number} lz - local cell
 * @param {number} reach - blocks from the column edge that matter
 * @returns {number[][]}
 *
 * @example neighbourOffsets(0, 8, 1) // [[-1, 0]]
 * @example neighbourOffsets(15, 15, 1) // [[1, 0], [0, 1], [1, 1]]
 * @example neighbourOffsets(8, 8, 1) // []
 */
export function neighbourOffsets(lx, lz, reach) {
  const x = lx & (CS - 1), z = lz & (CS - 1);
  const dxs = [x < reach ? -1 : 0, x > CS - 1 - reach ? 1 : 0].filter(Boolean), dzs = [z < reach ? -1 : 0, z > CS - 1 - reach ? 1 : 0].filter(Boolean);
  const out = dxs.map(dx => [dx, 0]).concat(dzs.map(dz => [0, dz]));
  for (const dx of dxs) for (const dz of dzs) out.push([dx, dz]);
  return out;
}
