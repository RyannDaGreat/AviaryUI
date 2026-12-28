// One open document: its tree, its history, its view and its live render state (stroke, previews, transform).
import {findNode, updateNode} from "../engine/doc.js";

// History keeps every step until the pixel patches it holds pass this many bytes; past that the oldest steps merge
// into the first one. Reason: each patch is raw RGBA, and a browser tab that grows past a few GB is killed.
const HISTORY_BUDGET_BYTES = 1.5e9;

let nextEntry = 1;
let nextEditor = 1;

/** Pure function. Bytes held by a history entry's patches. @example patchBytes({patches: []}) // 0 */
export function patchBytes(entry) {
  return entry.patches.reduce((sum, p) => sum + (p.before?.data.data.length ?? 0) + (p.after?.data.data.length ?? 0), 0);
}

export class Editor {
  doc = $state.raw(null);
  entries = $state.raw([]);
  index = $state(0);
  view = $state({zoom: 1, panX: 0, panY: 0});
  scene = $state.raw({stroke: null, overrides: null, transform: null});
  generation = $state(0);
  savedEntry = $state(0);
  maskMode = $state(false);  // paint tools paint the active layer's mask instead of its pixels
  handle = null;  // File System Access handle of the project file, when saved there
  id = nextEditor++;  // tells documents apart when the tab changes
  fitted = false;  // the view was fitted once, when the document first showed
  lastSelection = null;  // the selection before the latest change (Select › Reselect)

  /**
   * Command. Wrap a document; the first history step is `label`.
   * @param {object} doc
   * @param {string} [label]
   */
  constructor(doc, label = "Open") {
    this.doc = doc;
    const entry = {id: nextEntry++, label, icon: "mdi:file-image-outline", before: doc, after: doc, patches: []};
    this.entries = [entry];
    this.savedEntry = entry.id;
  }

  /** Query. The active node, or null. */
  get active() { return this.doc.activeId ? findNode(this.doc.layers, this.doc.activeId) : null; }
  /** Query. True when the document changed since it was last saved or opened. */
  get modified() { return this.entries[this.index]?.id !== this.savedEntry; }
  /** Command. Mark the current state as saved. */
  markSaved() { this.savedEntry = this.entries[this.index].id; }

  /** Command. Ask for a redraw after pixels changed in place. */
  touch() { this.generation++; }

  /** Command. Replace the live render state (merged into the current one). */
  setScene(patch) { this.scene = {...this.scene, ...patch}; this.generation++; }

  /** Command. Change the document without a history step (a slider being dragged). Commit later with commit(). */
  set(doc) { this.doc = doc; this.generation++; }

  /** Command. Change one node without history. */
  setNode(id, fn) { this.set({...this.doc, layers: updateNode(this.doc.layers, id, fn)}); }

  /**
   * Command. Record a history step that ends in `doc`. `before` defaults to the step's current state; pass the state
   * from the start of a drag so a whole drag is one step. Pixel patches undo in-place surface changes.
   *
   * @param {string} label - Shown in the History panel
   * @param {object} doc - The new document
   * @param {object} [options] - {patches: [{surface, before, after}], icon, before}
   */
  commit(label, doc, {patches = [], icon = "mdi:circle-small", before = this.entries[this.index].after} = {}) {
    const entry = {id: nextEntry++, label, icon, before, after: doc, patches};
    let entries = [...this.entries.slice(0, this.index + 1), entry];
    let bytes = entries.reduce((sum, e) => sum + patchBytes(e), 0);
    while (bytes > HISTORY_BUDGET_BYTES && entries.length > 2) {
      bytes -= patchBytes(entries[1]);
      entries = [{...entries[0], after: entries[1].after}, ...entries.slice(2)];
    }
    this.entries = entries;
    this.index = entries.length - 1;
    this.doc = doc;
    this.generation++;
  }

  /**
   * Command. Change pixels of one surface in place as one history step: draw(ctx) runs with document coordinates and
   * may only touch `rect` (document pixels). The caller passes the document to record (default: unchanged).
   *
   * @param {string} label
   * @param {import("../engine/surface.js").Surface} surface
   * @param {{x:number,y:number,w:number,h:number}} rect
   * @param {(ctx: CanvasRenderingContext2D) => void} draw
   * @param {object} [options] - {icon, doc}
   */
  paint(label, surface, rect, draw, {icon, doc = this.doc} = {}) {
    const before = surface.readPatch(rect);
    if (!before) return;
    const ctx = surface.docContext();
    ctx.save();
    draw(ctx);
    ctx.restore();
    surface.touch(before.rect);
    const after = surface.readPatch(before.rect);
    this.commit(label, doc, {icon, patches: [{surface, before, after}]});
  }

  /** Command. Step back one history step. */
  undo() {
    if (this.index === 0) return;
    const entry = this.entries[this.index];
    for (const patch of [...entry.patches].reverse()) patch.surface.writePatch(patch.before);
    this.index--;
    this.doc = entry.before;
    this.generation++;
  }

  /** Command. Step forward one history step. */
  redo() {
    if (this.index >= this.entries.length - 1) return;
    const entry = this.entries[this.index + 1];
    for (const patch of entry.patches) patch.surface.writePatch(patch.after);
    this.index++;
    this.doc = entry.after;
    this.generation++;
  }

  /** Command. Go to a history step (History panel click). */
  jump(index) {
    while (this.index > index) this.undo();
    while (this.index < index) this.redo();
  }
}
