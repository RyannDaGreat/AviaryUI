/**
 * The editor: owns the document (the SculptMesh, its undo history) and every operation on it. The UI calls these;
 * the viewport draws `editor.mesh`. Operations that rewrite the mesh push undo entries here.
 */
import {SculptMesh} from "../engine/sculpt-mesh.js";
import {History, makeScratch} from "../engine/history.js";
import {subdivide, maskOperation, paintFill} from "../engine/operations.js";
import {makePrimitive} from "../geometry/primitives.js";
import {DEMOS} from "../geometry/demos.js";
import {parseOBJ, parseSTL, writeOBJ, writeSTL, writeGLB, normalizeMesh, compactMesh} from "../io/mesh-formats.js";
import {encodeSession, decodeSession} from "../io/session.js";
import {look, settings, ui} from "./state.svelte.js";

const SESSION_VERSION = 1;
const FILE_NAME_FALLBACK = "sculpt";
// A plane and a torus lie flat (normal +y). Seen from the side a plane is invisible and cannot be hit by a brush, and a torus is a bar,
// so these two open from 35 degrees above. The other primitives keep the camera angle the user chose.
const FLAT_VIEW_ELEVATION_DEG = 35;
const FLAT_PRIMITIVE_VIEW = {plane: {azimuth: 0, elevation: FLAT_VIEW_ELEVATION_DEG}, torus: {azimuth: 0, elevation: FLAT_VIEW_ELEVATION_DEG}};
const MAX_TRIANGLES = 12_000_000;  // hard limit: per-vertex adjacency lists cost ~200 bytes a vertex, so beyond this the tab runs out of memory

/**
 * Pure function. File name without its extension, made safe for a download name.
 *
 * @param {string} name - e.g. "Old Sea Captain.obj"
 * @returns {string}
 *
 * @example baseName("Old Sea Captain.obj") // "Old Sea Captain"
 * @example baseName("") // "sculpt"
 */
export function baseName(name) {
  const base = name.replace(/\.[^.]*$/, "").replace(/[\\/:*?"<>|]/g, "_").trim();
  return base || FILE_NAME_FALLBACK;
}

export class Editor {
  constructor() {
    this.mesh = null;
    this.viewport = null;
    this.scratch = makeScratch();
    this.history = new History(this);
    this.worker = null;
    this.seq = 0;
    this.pending = new Map();
  }

  /** Command. Connect the viewport that draws this editor's mesh. @param {import('../render/viewport.js').Viewport} viewport */
  attach(viewport) { this.viewport = viewport; }

  /** Command. Refresh the reactive flags the chrome shows (undo/redo availability, mesh size). */
  sync() {
    ui.canUndo = this.history.canUndo;
    ui.canRedo = this.history.canRedo;
    ui.tris = this.mesh?.triCount ?? 0;
    ui.verts = this.mesh?.vertCount ?? 0;
  }

  /** Command. Show a message in the status line. @param {string} text @param {boolean} [error] */
  say(text, error = false) { ui.message = text; ui.error = error; }

  // ------------------------------------------------------------------------------------------------------- documents

  /**
   * Command. Swap in a new mesh (used by undo of a snapshot, subdivision, and every document load). Keeps the camera.
   * @param {object} data - MeshData
   */
  replaceMesh(data) {
    this.mesh?.dispose();
    this.mesh = new SculptMesh(data);
    this.viewport.setMesh(this.mesh, {frame: false});
    this.viewport.meshEdited();
    this.sync();
  }

  /**
   * Command. Open MeshData as a new document: fresh history, camera framed.
   * @param {object} data - MeshData
   * @param {{name?: string, view?: object|null}} [options] - view: {azimuth, elevation, distance} (degrees, radii)
   */
  load(data, {name = FILE_NAME_FALLBACK, view = null} = {}) {
    this.mesh?.dispose();
    this.mesh = new SculptMesh(data);
    this.history.clear();
    this.viewport.setMesh(this.mesh, {frame: true, view});
    this.viewport.meshEdited();
    ui.docName = name;
    this.sync();
  }

  /** Command. Start from a primitive. @param {"sphere"|"cube"|"cylinder"|"torus"|"plane"} kind */
  newPrimitive(kind) {
    this.load(makePrimitive(kind), {name: kind, view: FLAT_PRIMITIVE_VIEW[kind] ?? null});
    this.say(`New ${kind}`);
  }

  /**
   * Command. Build a demo sculpt in a worker and open it with its own material and camera.
   * @param {string} id - A DEMOS id
   * @returns {Promise<void>}
   */
  async loadDemo(id) {
    const demo = DEMOS.find(d => d.id === id);
    if (!demo) throw new Error(`Unknown demo "${id}" (known: ${DEMOS.map(d => d.id).join(", ")})`);
    ui.busy = `Building ${demo.name}`;
    try {
      const {mesh, ms} = await this.buildInWorker(id);
      this.load(mesh, {name: demo.name, view: demo.camera});
      Object.assign(look, {matcap: demo.material.matcap, kind: "pbr", roughness: demo.material.roughness, metalness: demo.material.metalness,
        clearcoat: demo.material.clearcoat ?? 0, color: demo.material.color});
      this.say(`${demo.name}: ${Math.round(ms)} ms to build, ${this.mesh.triCount.toLocaleString("en-US")} triangles`);
    } finally {
      ui.busy = "";
    }
  }

  /** Command. Run buildDemo(id) in the worker. @returns {Promise<{mesh: object, ms: number}>} */
  buildInWorker(id) {
    if (!this.worker) {
      this.worker = new Worker(new URL("./demo-worker.js", import.meta.url), {type: "module"});
      this.worker.onmessage = ({data}) => {
        const job = this.pending.get(data.seq);
        this.pending.delete(data.seq);
        data.error ? job.reject(new Error(data.error)) : job.resolve(data);
      };
      this.worker.onerror = event => {
        const error = new Error(`Demo worker failed: ${event.message}`);
        for (const job of this.pending.values()) job.reject(error);
        this.pending.clear();
      };
    }
    const seq = ++this.seq;
    return new Promise((resolve, reject) => { this.pending.set(seq, {resolve, reject}); this.worker.postMessage({seq, id}); });
  }

  // ------------------------------------------------------------------------------------------------------------ edits

  /** Command. Record a finished brush stroke. @param {object|null} entry - From Stroke.end() */
  strokeDone(entry) {
    this.history.push(entry);
    this.sync();
  }

  /** Command. Take back a finished stroke that was never recorded (a touch that turned out to be a camera gesture). @param {object|null} entry - From Stroke.end() */
  discardStroke(entry) {
    if (!entry) return;
    this.history.revert(entry);
    this.viewport.meshEdited();
    this.sync();
  }

  /** Command. Undo. */
  undo() { if (this.history.undo()) { this.viewport.meshEdited(); this.sync(); } }

  /** Command. Redo. */
  redo() { if (this.history.redo()) { this.viewport.meshEdited(); this.sync(); } }

  /**
   * Command. Subdivide every triangle into four, undoably.
   * @param {boolean} smooth - Loop subdivision (rounds the shape) vs plain midpoints (keeps it exactly)
   */
  subdivide(smooth) {
    const triangles = this.mesh.triCount * 4;
    if (triangles > MAX_TRIANGLES) throw new Error(`Subdividing would make ${triangles.toLocaleString("en-US")} triangles; the browser tab runs out of memory above ${MAX_TRIANGLES.toLocaleString("en-US")}`);
    const before = this.mesh.toMeshData(), after = subdivide(before, smooth);
    this.history.push({kind: "snapshot", before, after});
    this.replaceMesh(after);
    this.say(`Subdivided: ${this.mesh.triCount.toLocaleString("en-US")} triangles`);
  }

  /** Command. A whole-mesh mask operation, undoably. @param {"clear"|"fill"|"invert"|"grow"|"shrink"|"smooth"|"sharpen"} op */
  maskOp(op) {
    const n = this.mesh.vertCount, before = this.mesh.mask.slice(0, n), after = maskOperation(this.mesh, op);
    this.history.push({kind: "arrays", name: "mask", before, after});
    this.mesh.mask.set(after);
    this.mesh.markAll();
    this.mesh.touch();
    this.viewport.meshEdited();
    this.sync();
  }

  /** Command. Paint every unmasked vertex one colour, undoably. @param {number[]} color - Linear rgb */
  fillColor(color) {
    const n = this.mesh.vertCount, before = this.mesh.col.slice(0, n * 3), after = paintFill(this.mesh, color);
    this.history.push({kind: "arrays", name: "col", before, after});
    this.mesh.col.set(after);
    this.mesh.markAll();
    this.mesh.touch();
    this.viewport.meshEdited();
    this.sync();
  }

  // -------------------------------------------------------------------------------------------------------------- IO

  /** Query. The mesh as MeshData (positions, indices, colors, mask). */
  meshData() { return this.mesh.toMeshData(); }

  /** Query. File bytes for an export format. @param {"obj"|"stl"|"glb"} format @returns {{data: string|ArrayBuffer, mime: string}} */
  exportBytes(format) {
    const mesh = this.meshData(), name = baseName(ui.docName);
    if (format === "obj") return {data: writeOBJ(mesh, {name}), mime: "model/obj"};
    if (format === "stl") return {data: writeSTL(mesh), mime: "model/stl"};
    if (format === "glb") return {data: writeGLB(mesh, {name, baseColor: look.color, roughness: look.roughness, metalness: look.metalness}), mime: "model/gltf-binary"};
    throw new Error(`Unknown export format ${format}`);
  }

  /**
   * Command. Open a mesh file (OBJ or STL) as a new document, centred and scaled to fit the unit sphere.
   * @param {string} fileName
   * @param {Uint8Array} bytes
   */
  importMesh(fileName, bytes) {
    const extension = fileName.split(".").pop().toLowerCase();
    let data;
    if (extension === "obj") data = parseOBJ(new TextDecoder().decode(bytes));
    else if (extension === "stl") data = parseSTL(bytes);
    else throw new Error(`Cannot import .${extension}: use an .obj or .stl file`);
    data = normalizeMesh(compactMesh(data));
    if (!data.indices.length) throw new Error(`${fileName} has no triangles`);
    this.load(data, {name: baseName(fileName)});
    this.say(`Imported ${fileName}: ${this.mesh.triCount.toLocaleString("en-US")} triangles`);
  }

  /** Command. Encode the whole session (mesh and app state) as .psculpt bytes. @returns {Promise<Uint8Array>} */
  encodeCurrentSession() {
    const state = {version: SESSION_VERSION, name: ui.docName, camera: this.viewport.cameraState(), look: {...look, color: [...look.color]},
      settings: {...settings, symmetry: {...settings.symmetry}, color: [...settings.color]}};
    return encodeSession({mesh: this.meshData(), state});
  }

  /** Command. Open .psculpt bytes as the document. @param {Uint8Array} bytes @returns {Promise<void>} */
  async loadSession(bytes) {
    const {mesh, state} = await decodeSession(bytes);
    this.load(mesh, {name: state?.name ?? FILE_NAME_FALLBACK});
    if (state?.look) Object.assign(look, state.look);
    if (state?.settings) Object.assign(settings, state.settings);
    if (state?.camera) this.viewport.setCameraState(state.camera);
    this.say(`Opened session: ${this.mesh.triCount.toLocaleString("en-US")} triangles`);
  }
}
