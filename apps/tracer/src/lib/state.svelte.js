/**
 * App state: the live document (deep reactive), the selection and the editor modes, plus the undo history.
 * Components edit app.doc directly, then call commit() when an edit is done, so each finished edit is one undo step.
 */
import {emptyDoc, normalizeDoc} from "./scene/doc.js";
import {History} from "./history.js";

export const app = $state({
  doc: emptyDoc(),
  selected: null,          // object id
  materialId: null,        // material shown in the material tab when not the selected object's
  tab: "object",           // inspector tab
  gizmo: "translate",      // translate | rotate | scale
  stats: {mode: "compiling", samples: 0, target: 0, seconds: 0, width: 0, height: 0},
  denoise: true,
  paused: false,
  focusMode: false,
  scale: 1,                // viewport resolution scale (drawing-buffer pixels per CSS pixel)
  viewportSamples: 2048,   // the viewport stops tracing here, so a converged image stops costing power
  demo: null,              // id of the demo last loaded, if the scene came from one
  fileName: null,
  fileHandle: null,
  canUndo: false,
  canRedo: false,
  dirty: false,
  error: null,             // message shown in the error dialog
});

export const history = new History();

/** Command. Records the current document as one undo step. */
export function commit() {
  if (history.commit($state.snapshot(app.doc))) app.dirty = true;
  app.canUndo = history.canUndo;
  app.canRedo = history.canRedo;
}

/** Command. Replaces the whole document (new, open, demo): clears the selection and the undo history. */
export function replaceDoc(doc, {demo = null, fileName = null, fileHandle = null} = {}) {
  app.doc = normalizeDoc(doc);
  app.selected = null;
  app.demo = demo;
  app.fileName = fileName;
  app.fileHandle = fileHandle;
  app.dirty = false;
  history.reset($state.snapshot(app.doc));
  app.canUndo = app.canRedo = false;
}

/** Command. Undo or redo one step (direction -1 or 1). Keeps the selection if the object still exists. */
export function step(direction) {
  const doc = direction < 0 ? history.undo() : history.redo();
  if (!doc) return;
  doc.camera.position = $state.snapshot(app.doc.camera.position);  // undo restores edits, never the view: orbiting is not an undo step
  doc.camera.target = $state.snapshot(app.doc.camera.target);
  app.doc = doc;
  if (!doc.objects.some(entry => entry.id === app.selected)) app.selected = null;
  app.canUndo = history.canUndo;
  app.canRedo = history.canRedo;
  app.dirty = true;
}

/** Query. The selected object (a live proxy), or undefined. */
export function selectedObject() {
  return app.doc.objects.find(entry => entry.id === app.selected);
}

/** Command. Shows an error message to the user (the error dialog reads app.error) and logs it. */
export function reportError(error) {
  console.error(error);
  app.error = error?.message ?? String(error);
}
