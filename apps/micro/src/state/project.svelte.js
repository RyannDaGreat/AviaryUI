/**
 * The open project: sketch files (tabs) and the wired circuit, plus undo/redo of circuit edits. Reactive ($state).
 * A project file (.pmicro.json) stores exactly {format, name, files, circuit}.
 */

export const PROJECT_FORMAT = "penguin-micro-project-1";
export const DEFAULT_SKETCH_NAME = "sketch.ino";

/** The one reactive project object. */
export const project = $state({
  name: "Untitled",
  files: [{name: DEFAULT_SKETCH_NAME, text: ""}],
  active: DEFAULT_SKETCH_NAME,
  circuit: {parts: [], wires: []},
  demoId: null,
  dirty: false,
});

const undoStack = [];
const redoStack = $state([]);
export const history = $state({canUndo: false, canRedo: false});

/** Pure function. Deep copy of plain data. @example clone({a: [1]}) // {a: [1]} (a different object) */
const clone = data => JSON.parse(JSON.stringify(data));

/** Command. Refreshes the undo/redo flags the UI reads. */
function syncFlags() {
  history.canUndo = undoStack.length > 0;
  history.canRedo = redoStack.length > 0;
}

/** Command. Records the current circuit as an undo step; call it BEFORE a change. Clears redo. */
export function checkpoint() {
  undoStack.push(clone(project.circuit));
  redoStack.length = 0;
  project.dirty = true;
  syncFlags();
}

/** Command. Undoes the last circuit change; returns whether anything happened. */
export function undo() {
  if (!undoStack.length) return false;
  redoStack.push(clone(project.circuit));
  project.circuit = undoStack.pop();
  syncFlags();
  return true;
}

/** Command. Redoes the last undone circuit change; returns whether anything happened. */
export function redo() {
  if (!redoStack.length) return false;
  undoStack.push(clone(project.circuit));
  project.circuit = clone(redoStack.pop());
  syncFlags();
  return true;
}

/** Command. Replaces the whole project (new, open, demo). Clears undo history. */
export function loadProject({name, files, circuit, demoId = null}) {
  project.name = name;
  project.files = clone(files);
  project.active = files[0].name;
  project.circuit = clone(circuit);
  project.demoId = demoId;
  project.dirty = false;
  undoStack.length = 0;
  redoStack.length = 0;
  syncFlags();
}

/**
 * Pure function. The project as a plain object for saving.
 *
 * @example serializeProject({name: "x", files: [], circuit: {parts: [], wires: []}}).format // "penguin-micro-project-1"
 */
export function serializeProject(source) {
  return {format: PROJECT_FORMAT, name: source.name, files: clone(source.files), circuit: clone(source.circuit)};
}

/**
 * Pure function. Validates a parsed project file and returns {name, files, circuit}; throws a readable Error when it is not one.
 *
 * @example parseProject({format: "penguin-micro-project-1", name: "a", files: [{name: "a.ino", text: ""}], circuit: {parts: [], wires: []}}).name // "a"
 */
export function parseProject(data) {
  if (data?.format !== PROJECT_FORMAT) throw new Error("This file is not a Penguin Micro project.");
  if (!Array.isArray(data.files) || !data.files.length) throw new Error("The project has no sketch files.");
  if (!Array.isArray(data.circuit?.parts) || !Array.isArray(data.circuit?.wires)) throw new Error("The project has no circuit.");
  return {name: String(data.name ?? "Untitled"), files: data.files.map(f => ({name: String(f.name), text: String(f.text)})), circuit: data.circuit};
}

/** Query. The text of the open file. */
export const fileByName = name => project.files.find(file => file.name === name);
