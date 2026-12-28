/**
 * The editor's one state object and its undo history. Every component imports `app` and reads it directly; every
 * change to the deck goes through `edit` (or a gesture), so it can be undone.
 *
 * History holds JSON snapshots of the deck without its assets: images are stored once in deck.assets and only ever
 * added while editing (unused ones are dropped on save), so undo never copies image data.
 */
import {newDeck, findElement, resolveSlide, layoutOf} from "../model/deck.js";

const HISTORY_LIMIT = 300;  // snapshots kept per direction; each is a deck without images (tens of KB), so this bounds memory, not features

/**
 * The live editor state.
 * - deck: the document (see deck.js)
 * - slideIndex: the slide shown in the editor
 * - selection: ids of selected elements on that slide
 * - editingTextId: the element whose text is being typed into, or null
 * - view: "normal" | "sorter" | "master" (master editing) | "show" | "presenter" | "print"
 * - masterTarget: in master view, {masterId, layoutId|null} being edited
 * - ribbon: the open ribbon tab id; pane: the open side pane id ("format" | "animations" | "design" | null)
 * - showStart: slide index a slideshow starts from
 * - fileName / fileHandle: where the deck was loaded from or saved to; dirty: unsaved changes
 * - tool: the canvas drawing tool, or null for select: {type: "shape", geom} | {type: "textbox"} |
 *   {type: "connector", route, headEnd, tailEnd} (Insert sets it; the canvas draws with it, then clears it)
 */
export const app = $state({
  deck: newDeck(),
  slideIndex: 0,
  selection: [],
  editingTextId: null,
  view: "normal",
  masterTarget: null,
  ribbon: "home",
  pane: "format",
  showStart: 0,
  fileName: "Untitled deck.pslides",
  fileHandle: null,
  dirty: false,
  zoom: 1,
  toast: null,
  tool: null,
  toastKind: "info",
  printReturn: "normal",
  reading: false,  // (agent-design) the show runs in the window (View > Reading), not full screen
});

const history = {undo: [], redo: [], gesture: null};
let historyVersion = $state(0);  // bumps on every history change so canUndo/canRedo stay reactive

/** Query. Snapshot of the deck without its assets. @returns {string} */
function snapshot() {
  const {assets, ...rest} = $state.snapshot(app.deck);
  return JSON.stringify({deck: rest, slideIndex: app.slideIndex, selection: $state.snapshot(app.selection)});
}

/** Command. Replace the deck (keeping its assets) with a snapshot. @param {string} text */
function restore(text) {
  const {deck, slideIndex, selection} = JSON.parse(text);
  app.deck = {...deck, assets: app.deck.assets};
  app.slideIndex = Math.min(slideIndex, app.deck.slides.length - 1);
  app.selection = selection;
  app.editingTextId = null;
}

/** Command. Push a snapshot to the undo stack and clear redo. @param {string} before */
function push(before) {
  history.undo.push(before);
  if (history.undo.length > HISTORY_LIMIT) history.undo.shift();
  history.redo = [];
  app.dirty = true;
  historyVersion += 1;
}

/**
 * Command. Apply one undoable change: `fn` mutates the live deck. Returns what fn returns.
 *
 * @param {string} label - what the change is, e.g. "Move"
 * @param {(deck: object) => any} fn
 * @returns {any}
 *
 * @example edit("Rename", deck => deck.title = "Launch")
 */
export function edit(label, fn) {
  if (history.gesture) return fn(app.deck);  // inside a gesture the gesture's one snapshot covers it
  const before = snapshot();
  const result = fn(app.deck);
  if (snapshot() !== before) push(before);
  return result;
}

/**
 * Command. Start a continuous change (a drag, typing a run of text): one undo step from now until endGesture.
 * Mutate app.deck freely meanwhile. A second begin while one is open is ignored.
 *
 * @param {string} label
 */
export function beginGesture(label) {
  if (!history.gesture) history.gesture = {label, before: snapshot()};
}

/** Command. Finish the open gesture; it becomes one undo step if anything changed. */
export function endGesture() {
  const gesture = history.gesture;
  history.gesture = null;
  if (gesture && snapshot() !== gesture.before) push(gesture.before);
}

/** Command. Undo the last change. */
export function undo() {
  endGesture();
  if (!history.undo.length) return;
  history.redo.push(snapshot());
  restore(history.undo.pop());
  historyVersion += 1;
}

/** Command. Redo the last undone change. */
export function redo() {
  endGesture();
  if (!history.redo.length) return;
  history.undo.push(snapshot());
  restore(history.redo.pop());
  historyVersion += 1;
}

/** Query. Whether there is something to undo / redo (reactive). @returns {{undo: boolean, redo: boolean}} */
export function canUndoRedo() {
  historyVersion;
  return {undo: history.undo.length > 0, redo: history.redo.length > 0};
}

/** Command. Load a new deck: resets selection, view and history. @param {object} deck @param {string} [fileName] @param {object} [handle] */
export function loadDeck(deck, fileName = "Untitled deck.pslides", handle = null) {
  app.deck = deck;
  app.slideIndex = 0;
  app.selection = [];
  app.editingTextId = null;
  app.view = "normal";
  app.masterTarget = null;
  app.fileName = fileName;
  app.fileHandle = handle;
  app.dirty = false;
  history.undo = []; history.redo = []; history.gesture = null;
  historyVersion += 1;
}

/** Query. The slide shown in the editor. @returns {object} */
export function currentSlide() {
  return app.deck.slides[app.slideIndex];
}

/** Query. The elements the editor canvas edits: the slide's, or in master view the master's or layout's. @returns {object[]} */
export function editableElements() {
  if (app.view === "master" && app.masterTarget) {
    const master = app.deck.masters.find(m => m.id === app.masterTarget.masterId);
    if (!master) return [];
    const layout = master.layouts.find(l => l.id === app.masterTarget.layoutId);
    return layout ? layout.elements : master.elements;
  }
  return currentSlide()?.elements ?? [];
}

/** Query. The selected elements (live objects of the deck, so they may be mutated inside edit). @returns {object[]} */
export function selectedElements() {
  const elements = editableElements();
  return app.selection.map(id => findElement(elements, id)).filter(Boolean);
}

/** Query. The current slide resolved for drawing (resolveSlide). @returns {object} */
export function resolvedCurrent() {
  return resolveSlide(app.deck, currentSlide());
}

/** Query. The current slide's layout. @returns {object} */
export function currentLayout() {
  return layoutOf(app.deck, currentSlide()).layout;
}

/** Command. Show a short message in the status bar for a few seconds. @param {string} text @param {"info"|"error"} [kind] */
export function toast(text, kind = "info") {
  const TOAST_MS = kind === "error" ? 8000 : 3200;  // long enough to read one short sentence; errors stay longer
  app.toast = text;
  app.toastKind = kind;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { app.toast = null; }, TOAST_MS);
}

/** Command. Go to a slide in the editor; clears the selection. @param {number} index */
export function goToSlide(index) {
  app.slideIndex = Math.max(0, Math.min(app.deck.slides.length - 1, index));
  app.selection = [];
  app.editingTextId = null;
}
