// App state: the project document, the selection, the playhead and the undo history. One module-level $state object,
// imported by every component. Edits go through commit(), which snapshots the project for undo; transient drags call
// preview() while moving (no history entry) and commit() once on release.
import {newProject} from "./model/project.js";

// Undo keeps every step: each is one JSON copy of the project (a few KB, media bytes live elsewhere), so memory is no reason for a cap.

export const app = $state({
  project: newProject(),
  selection: [],  // clip ids
  selectedEffect: null,  // effect id inside the first selected clip, shown expanded in the inspector
  selectedParam: null,  // {clipId, path} of the parameter shown in the graph editor, path like "transform.x" or "effects.fx-1.params.radius"
  time: 0,  // playhead, timeline seconds
  playing: false,
  loop: false,
  page: "edit",  // "edit" | "color": the workspace tab
  tool: "select",  // "select" | "blade"
  timelineView: "tracks",  // "tracks" | "graph": the bottom panel on the Cut page shows the tracks or the keyframe graph editor
  snapping: true,
  fileName: null,  // name of the open file, null until saved or opened
  fileHandle: null,  // File System Access handle of the open file, where supported
  dirty: false,
  status: "",  // one short line shown in the status readout (export progress, errors)
  version: 0,  // bumps on every project change, for renderers that cache by project
});

const history = $state({undo: [], redo: []});

/** Query. True when there is something to undo / redo. */
export const canUndo = () => history.undo.length > 0;
export const canRedo = () => history.redo.length > 0;
/** Query. Labels of the next undo and redo steps, for menus. */
export const undoLabel = () => history.undo.at(-1)?.label ?? "";
export const redoLabel = () => history.redo.at(-1)?.label ?? "";

/**
 * Pure function. A deep copy of a project through JSON (the document is plain JSON by design).
 *
 * @param {object} project
 * @returns {object}
 *
 * @example snapshot({a: [1]}).a // [1]
 */
export const snapshot = project => JSON.parse(JSON.stringify(project));

let previewBase = null;  // the snapshot taken when a transient drag started

/**
 * Command. Applies an edit to the project as one undo step. `mutate` changes the given draft (app.project) in place or
 * returns a replacement project.
 *
 * @param {string} label - Undo menu label, e.g. "Split clip"
 * @param {(project: object) => (object|void)} mutate
 *
 * @example commit("Mute A1", project => { project.tracks[2].muted = true; })
 */
export function commit(label, mutate) {
  const before = previewBase ?? snapshot(app.project);
  previewBase = null;
  const result = mutate(app.project);
  if (result) app.project = result;
  history.undo.push({label, project: before});
  history.redo = [];
  changed();
}

/**
 * Command. Applies a transient edit (during a drag) without a history entry. The first preview remembers the state
 * before the drag; the closing commit() records it as one undo step. cancelPreview() restores it.
 *
 * @param {(project: object) => (object|void)} mutate
 */
export function preview(mutate) {
  previewBase ??= snapshot(app.project);
  const result = mutate(app.project);
  if (result) app.project = result;
  changed(false);
}

/** Command. Ends a transient drag without keeping it (Escape during a drag). */
export function cancelPreview() {
  if (!previewBase) return;
  app.project = previewBase;
  previewBase = null;
  changed(false);
}

/** Command. Undoes the last step. */
export function undo() {
  const step = history.undo.pop();
  if (!step) return;
  history.redo.push({label: step.label, project: snapshot(app.project)});
  app.project = step.project;
  pruneSelection();
  changed();
}

/** Command. Redoes the last undone step. */
export function redo() {
  const step = history.redo.pop();
  if (!step) return;
  history.undo.push({label: step.label, project: snapshot(app.project)});
  app.project = step.project;
  pruneSelection();
  changed();
}

/** Command. Replaces the whole project (open, new, demo) and clears the history. */
export function loadProject(project, {fileName = null, fileHandle = null} = {}) {
  app.project = project;
  app.selection = [];
  app.selectedEffect = null;
  app.selectedParam = null;
  app.time = 0;
  app.playing = false;
  app.fileName = fileName;
  app.fileHandle = fileHandle;
  history.undo = [];
  history.redo = [];
  changed(false);
  app.dirty = false;
}

/** Command. Drops selected ids whose clips no longer exist. */
function pruneSelection() {
  app.selection = app.selection.filter(id => app.project.clips[id]);
}

/** Command. Marks the project changed: bumps the version and the dirty flag. */
function changed(dirty = true) {
  app.version += 1;
  if (dirty) app.dirty = true;
}

/** Query. The first selected clip, or null. */
export const selectedClip = () => app.project.clips[app.selection[0]] ?? null;

/** Command. Shows a short status line. */
export function setStatus(text) { app.status = text; }
