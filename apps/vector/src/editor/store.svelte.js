/**
 * The editor's state (Svelte 5 runes): the document with undo/redo, the selection, the active tool and its options,
 * view settings and the file it came from. Document edits go through `edit` (one undo step) or a gesture
 * (`begin` → `preview`… → `end`, one undo step for a whole drag).
 */
import {indexDoc, blankDoc, solid, NONE, isLocked, isShown} from "../doc/model.js";
import {measureText} from "../doc/fonts.js";
import {nodeBox} from "../doc/geom.js";
import {selectionBox, parentMatrix} from "./commands.js";

const INFO_MESSAGE_MS = 4000;  // confirmations fade after this; errors stay until the next message

export const TOOLS = [
  {id: "select", label: "Select", icon: "mdi:cursor-default-outline", key: "v"},
  {id: "direct", label: "Direct select", icon: "mdi:cursor-default-click-outline", key: "a"},
  {id: "pen", label: "Pen", icon: "mdi:fountain-pen-tip", key: "p"},
  {id: "pencil", label: "Pencil", icon: "mdi:pencil-outline", key: "n"},
  {id: "line", label: "Line", icon: "mdi:vector-line", key: "\\"},
  {id: "rect", label: "Rectangle", icon: "mdi:rectangle-outline", key: "m"},
  {id: "ellipse", label: "Ellipse", icon: "mdi:ellipse-outline", key: "l"},
  {id: "polygon", label: "Polygon", icon: "mdi:hexagon-outline", key: "y"},
  {id: "star", label: "Star", icon: "mdi:star-outline", key: "s"},
  {id: "text", label: "Text", icon: "mdi:format-text", key: "t"},
  {id: "gradient", label: "Gradient", icon: "mdi:gradient-horizontal", key: "g"},
  {id: "eyedropper", label: "Eyedropper", icon: "mdi:eyedropper-variant", key: "i"},
  {id: "artboard", label: "Artboard", icon: "mdi:artboard", key: "o"},
  {id: "hand", label: "Hand", icon: "mdi:hand-back-right-outline", key: "h"},
  {id: "zoom", label: "Zoom", icon: "mdi:magnify", key: "z"},
];

class Editor {
  doc = $state.raw(blankDoc());
  past = $state.raw([]);
  future = $state.raw([]);
  /** Selected node ids (paint order not guaranteed). */
  selection = $state.raw([]);
  /** Selected anchors in the direct-select tool: "nodeId:subpath:index". */
  anchors = $state.raw([]);
  /** The artboard the artboard tool has selected. */
  artboardId = $state(null);
  tool = $state("select");
  /** A group the user double-clicked into: clicks select inside it. */
  scope = $state(null);
  /** The layer new objects go into when nothing is selected (set by clicking a layer). */
  activeLayer = $state(null);
  /** How many objects the internal clipboard holds (the clipboard itself is in actions.js); Paste's hint reads it. */
  copied = $state(0);
  /** The text node being typed into. */
  editingText = $state(null);
  /** Smart guides to draw while dragging (world segments). */
  guides = $state.raw([]);
  /** Options of the drawing tools. */
  options = $state({cornerRadius: 0, sides: 6, points: 5, inner: 0.5, smoothing: 4, font: "Inter", size: 48});
  /** The style new shapes get: the last style the user set. */
  style = $state.raw({fill: solid("#4d9de0"), stroke: solid("#1d2230"), strokeWidth: 2});
  settings = $state({snap: true, smartGuides: true, grid: false, gridSize: 16, minimap: true, outline: false, clipArtboards: false});
  fileName = $state("Untitled.pvec.json");
  fileHandle = $state.raw(null);
  dirty = $state(false);
  /** A short message for the status bar (errors and confirmations). */
  message = $state("");
  messageKind = $state("info");
  /** The canvas's viewport and its PanZoom actions, set by the canvas. */
  view = $state.raw({zoom: 1, panX: 0, panY: 0});
  viewActions = null;
  viewSize = $state.raw({w: 1, h: 1});
  pointer = $state.raw({x: 0, y: 0});
  /** Transient tool feedback the overlay draws: marquee, pen rubber band, pencil trail, hovered node, cursor. */
  ui = $state({marquee: null, penHover: null, pencil: null, hover: null, cursor: null, pen: null, spacePan: false, dockTab: "layers"});

  index = $derived(indexDoc(this.doc));
  selectedNodes = $derived(this.selection.map(id => this.index.get(id)?.node).filter(Boolean));
  selectionBox = $derived(selectionBox(this.index, this.selection));

  gestureBase = null;
  lastKey = null;

  /**
   * Command. Replaces the document as one undo step. `recipe` maps the document to a new one. Edits that pass the same
   * `key` in a row (typing in a field, dragging a slider) merge into one undo step.
   */
  edit(recipe, key = null) {
    const next = recipe(this.doc);
    if (next === this.doc) return;
    const merge = key !== null && key === this.lastKey && this.past.length > 0;
    if (!merge) this.past = [...this.past, this.doc];  // no step limit: each step is a structurally shared document
    this.lastKey = key;
    this.future = [];
    this.doc = next;
    this.dirty = true;
    this.pruneSelection();
  }

  /** Command. Starts a gesture (drag): previews replace the document; end() records one undo step. */
  begin() { this.gestureBase = this.doc; this.lastKey = null; }

  /** Command. Shows the gesture's current result, always computed from the document at begin(). */
  preview(recipe) {
    if (!this.gestureBase) this.begin();
    this.doc = recipe(this.gestureBase);
  }

  /** Command. Ends the gesture: one undo step if the document changed. */
  end() {
    const base = this.gestureBase;
    this.gestureBase = null;
    this.guides = [];
    if (!base || base === this.doc) return;
    this.past = [...this.past, base];
    this.future = [];
    this.dirty = true;
  }

  /** Command. Abandons the gesture and restores the document from its start. */
  cancel() {
    if (this.gestureBase) this.doc = this.gestureBase;
    this.gestureBase = null;
    this.guides = [];
  }

  /** Command. Undo one step. */
  undo() {
    this.lastKey = null;
    if (!this.past.length) return;
    this.future = [this.doc, ...this.future];
    this.doc = this.past[this.past.length - 1];
    this.past = this.past.slice(0, -1);
    this.dirty = true;
    this.pruneSelection();
  }

  /** Command. Redo one step. */
  redo() {
    this.lastKey = null;
    if (!this.future.length) return;
    this.past = [...this.past, this.doc];
    this.doc = this.future[0];
    this.future = this.future.slice(1);
    this.dirty = true;
    this.pruneSelection();
  }

  /** Command. Opens a document: clears history and selection. */
  load(document, fileName = "Untitled.pvec.json", handle = null) {
    this.doc = document;
    this.past = [];
    this.future = [];
    this.selection = [];
    this.anchors = [];
    this.scope = null;
    this.editingText = null;
    this.artboardId = null;
    this.fileName = fileName;
    this.fileHandle = handle;
    this.dirty = false;
  }

  /** Command. Drops selected ids that no longer exist. */
  pruneSelection() {
    const kept = this.selection.filter(id => this.index.has(id));
    if (kept.length !== this.selection.length) this.selection = kept;
    if (this.scope && !this.index.has(this.scope)) this.scope = null;
    if (this.artboardId && !this.doc.artboards.some(a => a.id === this.artboardId)) this.artboardId = null;
  }

  /** Command. Sets the selection (and clears anchors and the artboard selection). */
  select(ids) {
    this.selection = ids;
    this.anchors = [];
    if (ids.length) this.artboardId = null;
  }

  /** Command. Shows a status-bar message; errors stay until the next message. */
  say(text, kind = "info") {
    this.message = text;
    this.messageKind = kind;
    clearTimeout(this.messageTimer);
    if (kind === "info") this.messageTimer = setTimeout(() => { this.message = ""; }, INFO_MESSAGE_MS);
  }

  /**
   * Query. The node a click on `id` selects with the select tool: the outermost group below the layer (or below
   * the entered group), so a click on a part of a group selects the group.
   */
  selectable(id) {
    const entry = this.index.get(id);
    if (!entry) return null;
    const chain = [...entry.ancestors, id];
    const start = this.scope && chain.includes(this.scope) ? chain.indexOf(this.scope) + 1 : 1;  // ancestors[0] is the layer
    const pick = chain[Math.min(start, chain.length - 1)];
    return pick;
  }

  /** Query. True if the node can be picked: shown, unlocked. */
  pickable(id) {
    return isShown(this.index, id) && !isLocked(this.index, id);
  }

  /** Query. The layer new objects go into: the selected object's layer, else the topmost unlocked visible layer. */
  targetContainer() {
    const sel = this.selection[0] && this.index.get(this.selection[0]);
    if (this.scope && this.index.has(this.scope)) return this.scope;
    if (sel) return sel.ancestors[0];
    const active = this.activeLayer && this.index.get(this.activeLayer)?.node;
    if (active && active.visible !== false && !active.locked) return active.id;
    const layers = this.doc.layers.filter(l => l.visible !== false && !l.locked);
    if (!layers.length) throw new Error("Every layer is hidden or locked: show or unlock a layer to draw.");
    return layers[layers.length - 1].id;
  }

  /** Query. World-space box of a node. */
  boxOf(id) {
    const entry = this.index.get(id);
    return entry ? nodeBox(entry.node, measureText, parentMatrix(this.index, id)) : null;
  }
}

export const editor = new Editor();
export {NONE};
