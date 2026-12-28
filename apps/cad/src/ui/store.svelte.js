/**
 * The app state: the open document, its undo history, the edit session, the selection and the last kernel rebuild.
 * One instance (`cad`) for the whole app; components read its fields and call its commands.
 */
import {emptyDoc, validateDoc} from "../cad/model.js";
import {evaluateParams} from "../cad/params.js";
import {dependents, makeFeature} from "../cad/features.js";
import {startHistory, pushHistory, undoHistory, redoHistory} from "./history.js";
import {createKernel} from "../cad/kernel/client.js";

/**
 * Pure function. Deep copy of a document (plain JSON), safe to mutate.
 *
 * @example cloneDoc({a: [1]}).a // [1]
 */
function cloneDoc(doc) {
  return JSON.parse(JSON.stringify(doc));
}

class CadStore {
  doc = $state(emptyDoc());
  canUndo = $state(false);
  canRedo = $state(false);
  dirty = $state(false);
  fileName = $state(null);
  fileHandle = null;
  /** "part" | "sketch" | "pickPlane": what the main area is doing. */
  mode = $state("part");
  /** Id of the feature open in the inspector (its edit session), or null. */
  editing = $state(null);
  /** Whether the open edit session made the feature (Cancel then deletes it). */
  editIsNew = $state(false);
  /** Id of the feature selected in the tree. */
  selected = $state(null);
  /** Last kernel rebuild result (bodies, sketches, feature statuses), or null. */
  result = $state(null);
  rebuilding = $state(false);
  kernelState = $state("loading");  // "loading" | "ready" | "error"
  kernelProgress = $state("Starting the geometry kernel");
  /** Download progress of the kernel (0..1), or null when not known. */
  kernelFraction = $state(null);
  kernelError = $state(null);
  /** Last error to show in the status bar (a failed save, a rebuild crash); null when none. */
  notice = $state(null);

  #history = startHistory(JSON.stringify(emptyDoc()));
  #editStart = null;  // the history snapshot before the open edit session
  #kernel = null;

  /** Parameter values, or the error that stopped their evaluation. */
  params = $derived.by(() => {
    try { return {scope: evaluateParams(this.doc.params), error: null}; } catch (error) { return {scope: {}, error: error.message}; }
  });

  /** Status of each feature from the last rebuild, by id. */
  status = $derived(new Map((this.result?.features ?? []).map(entry => [entry.id, entry])));

  /** Command. Starts the kernel worker and rebuilds once it is ready. */
  async startKernel() {
    this.#kernel = createKernel();
    this.#kernel.onprogress(progress => { this.kernelProgress = progress.stage; this.kernelFraction = progress.fraction ?? null; });
    try {
      await this.#kernel.ready;
    } catch (error) {
      this.kernelState = "error";
      this.kernelError = `Geometry kernel failed to load: ${error.message}`;
      throw error;
    }
    this.kernelState = "ready";
    this.rebuild();
  }

  /** Command. Rebuilds the model from the current document; a newer rebuild supersedes this one. */
  async rebuild() {
    if (this.kernelState !== "ready") return;
    this.rebuilding = true;
    const snapshot = $state.snapshot(this.doc);
    try {
      const result = await this.#kernel.rebuild(snapshot, snapshot.rollback ?? undefined);
      if (result) this.result = result;  // null: a newer rebuild took over
    } catch (error) {
      this.notice = `Rebuild failed: ${error.message}`;
      throw error;
    } finally {
      this.rebuilding = false;
    }
  }

  /** Command. Exports the model through the kernel: format "step" or "stl". */
  exportModel(format, bodyIds) {
    return this.#kernel.exportModel(format, bodyIds);
  }

  /**
   * Command. Changes the document: mutate(draft) edits a copy. commit records an undo step (false while dragging);
   * rebuild false skips the kernel (a sketch drag redraws itself).
   */
  change(mutate, {commit = true, rebuild = true} = {}) {
    const draft = cloneDoc($state.snapshot(this.doc));
    mutate(draft);
    this.doc = draft;
    this.dirty = true;
    if (commit) this.#record();
    if (rebuild) this.rebuild();
  }

  /** Command. Records the current document as an undo step (after uncommitted live changes). */
  commit() {
    this.#record();
    this.rebuild();
  }

  #record() {
    this.#history = pushHistory(this.#history, JSON.stringify($state.snapshot(this.doc)));
    this.#syncHistory();
  }

  #syncHistory() {
    this.canUndo = this.#history.past.length > 0;
    this.canRedo = this.#history.future.length > 0;
  }

  #restore(snapshot) {
    this.doc = JSON.parse(snapshot);
    const ids = new Set(this.doc.features.map(feature => feature.id));
    if (this.editing && !ids.has(this.editing)) this.closeEdit();
    if (this.selected && !ids.has(this.selected)) this.selected = null;
    this.dirty = true;
    this.rebuild();
  }

  /** Command. Undo one step. Inside a sketch, undo stops at the state the sketch opened with. */
  undo() {
    if (!this.canUndo || (this.mode === "sketch" && this.#history.present === this.#editStart)) return;
    this.#history = undoHistory(this.#history);
    this.#syncHistory();
    this.#restore(this.#history.present);
  }

  /** Command. Redo one step. */
  redo() {
    if (!this.canRedo) return;
    this.#history = redoHistory(this.#history);
    this.#syncHistory();
    this.#restore(this.#history.present);
  }

  /** Command. Replaces the document (open, new, demo) and clears the history. */
  load(doc, {fileName = null, handle = null} = {}) {
    validateDoc(doc);
    this.closeEdit();
    this.mode = "part";
    this.selected = null;
    this.doc = cloneDoc(doc);
    this.doc.rollback ??= null;
    this.doc.bodies ??= {};
    this.#history = startHistory(JSON.stringify(this.doc));
    this.#syncHistory();
    this.fileName = fileName;
    this.fileHandle = handle;
    this.dirty = false;
    this.notice = null;  // a notice is about the project that was open
    this.result = null;
    this.rebuild();
  }

  /** The feature open in the inspector, or null. */
  get editFeature() {
    return this.doc.features.find(feature => feature.id === this.editing) ?? null;
  }

  /** Command. Adds a feature of a type with defaults after the rollback point, and opens it for editing. */
  addFeature(type, extra = {}) {
    const feature = makeFeature(type, this.doc.features, extra);
    this.closeEdit();
    this.#editStart = this.#history.present;
    this.change(draft => {
      const at = draft.rollback ?? draft.features.length - 1;
      draft.features.splice(at + 1, 0, feature);
      if (draft.rollback !== null) draft.rollback = at + 1;
    }, {commit: false});
    this.editing = feature.id;
    this.editIsNew = true;
    this.selected = feature.id;
    this.mode = type === "sketch" ? "sketch" : "part";
    return feature;
  }

  /** Command. Opens an existing feature for editing (a sketch opens the sketcher). */
  editExisting(id) {
    const feature = this.doc.features.find(entry => entry.id === id);
    if (!feature) throw new Error(`No feature ${id}`);
    this.closeEdit();
    this.#editStart = this.#history.present;
    this.editing = id;
    this.editIsNew = false;
    this.selected = id;
    this.mode = feature.type === "sketch" ? "sketch" : "part";
  }

  /** Command. Changes the feature being edited (a live preview; Done records it). */
  editField(mutate, options = {}) {
    const id = this.editing;
    if (!id) throw new Error("No feature is being edited");
    this.change(draft => mutate(draft.features.find(feature => feature.id === id)), {commit: false, ...options});
  }

  /** Command. Ends the edit session, keeping the changes as one undo step. */
  finishEdit() {
    if (!this.editing) return;
    this.closeEdit();
    this.commit();
  }

  /** Command. Ends the edit session and puts the document back as it was before it began. */
  cancelEdit() {
    if (!this.editing) return;
    const start = this.#editStart;
    this.closeEdit();
    if (start !== null && start !== JSON.stringify($state.snapshot(this.doc))) {
      this.doc = JSON.parse(start);
      this.rebuild();
    }
  }

  /** Command. Leaves the edit session without recording or restoring (callers decide). */
  closeEdit() {
    this.editing = null;
    this.editIsNew = false;
    this.#editStart = null;
    if (this.mode === "sketch") this.mode = "part";
  }

  /** Command. Deletes features and everything that depends on them. */
  deleteFeatures(ids) {
    const doomed = new Set(ids.flatMap(id => [id, ...dependents(this.doc.features, id)]));
    if (doomed.has(this.editing)) this.closeEdit();
    if (doomed.has(this.selected)) this.selected = null;
    this.change(draft => {
      const rollback = draft.rollback;
      const kept = draft.features.filter(feature => !doomed.has(feature.id));
      if (rollback !== null) draft.rollback = Math.min(kept.length - 1, rollback - draft.features.slice(0, rollback + 1).filter(feature => doomed.has(feature.id)).length);
      draft.features = kept;
    });
  }

  /** Command. Renames a feature. */
  renameFeature(id, name) {
    if (!name.trim()) throw new Error("A feature needs a name");
    this.change(draft => { draft.features.find(feature => feature.id === id).name = name.trim(); });
  }

  /** Command. Suppresses or restores a feature. */
  toggleSuppressed(id) {
    this.change(draft => { const feature = draft.features.find(entry => entry.id === id); feature.suppressed = !feature.suppressed; });
  }

  /** Command. Rolls the history back to just after feature index (null: build everything). */
  rollTo(index) {
    this.change(draft => { draft.rollback = index === null || index >= draft.features.length - 1 ? null : index; });
  }

  /** Command. Moves a feature one place earlier (-1) or later (+1), when its references still come before it. */
  moveFeature(id, delta) {
    this.change(draft => {
      const from = draft.features.findIndex(feature => feature.id === id), to = from + delta;
      if (to < 0 || to >= draft.features.length) return;
      const [feature] = draft.features.splice(from, 1);
      draft.features.splice(to, 0, feature);
    });
  }
}

export const cad = new CadStore();
