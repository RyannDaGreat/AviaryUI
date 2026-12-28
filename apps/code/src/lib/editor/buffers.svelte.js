/*
 * Editor buffers: one Monaco model per open text file. The VFS holds the saved content; a model holds what the user is
 * typing. A buffer is dirty when its content differs from the last save (by Monaco's alternative version id, so undoing
 * back to the saved text clears it). Unsaved buffers are kept with the workspace (hot exit), so a reload loses nothing.
 */
import {monaco} from "./monaco.js";
import {fileType} from "./languages.js";
import {vfs, persistSoon} from "../workspace.svelte.js";
import {isInside} from "../paths.js";

const models = new Map();  // path -> {model, savedVersion}
/** Paths of dirty buffers (reactive): read `dirty[path]`. */
export const dirty = $state({});
/** Bumps when a buffer's text changes (the preview and the outline follow it). */
export const edits = $state({count: 0});
const CODE_LANGUAGES = new Set(["typescript", "javascript"]);

/** Pure function. The Monaco URI of a workspace path. */
export const uriOf = path => monaco.Uri.from({scheme: "file", path});

/** Command. Recompute the dirty flag of one buffer. */
function refresh(path) {
  const entry = models.get(path);
  const isDirty = Boolean(entry) && entry.model.getAlternativeVersionId() !== entry.savedVersion;
  if (isDirty) dirty[path] = true; else delete dirty[path];
}

/**
 * Command. The model of a text file, created from the VFS on first use.
 *
 * @param {string} path
 * @returns {import("monaco-editor").editor.ITextModel}
 */
export function modelFor(path) {
  const existing = models.get(path);
  if (existing) return existing.model;
  const model = monaco.editor.getModel(uriOf(path)) ?? monaco.editor.createModel(vfs.read(path), fileType(path).language || "plaintext", uriOf(path));
  const entry = {model, savedVersion: model.getAlternativeVersionId()};
  models.set(path, entry);
  model.onDidChangeContent(() => { refresh(path); edits.count++; persistSoon(); });
  return model;
}

/** Query. Whether a path has an open buffer. */
export const hasModel = path => models.has(path);

/** Command. Save a buffer to the VFS (and so to disk for a linked folder). */
export function save(path) {
  const entry = models.get(path);
  if (!entry) return;
  vfs.write(path, entry.model.getValue());
  entry.savedVersion = entry.model.getAlternativeVersionId();
  refresh(path);
}

/** Command. Save every dirty buffer. Returns how many were saved. */
export function saveAll() {
  const paths = Object.keys(dirty);
  paths.forEach(save);
  return paths.length;
}

/** Command. Throw away a buffer's edits: back to the saved text (undoable). */
export function revert(path) {
  const entry = models.get(path);
  if (!entry || !vfs.isFile(path)) return;
  replaceText(entry.model, vfs.read(path));
  entry.savedVersion = entry.model.getAlternativeVersionId();
  refresh(path);
}

/** Command. Replace a model's whole text as one undoable edit. */
function replaceText(model, text) {
  model.pushEditOperations([], [{range: model.getFullModelRange(), text}], () => null);
}

/** Command. Set a file's text in its buffer as one undoable edit; the file becomes dirty (unsaved) until it is saved. */
export function editText(path, text) {
  const {model} = models.get(path) ?? {model: modelFor(path)};
  if (model.getValue() !== text) replaceText(model, text);
}

/** Query. The saved text of a file, for "compare with saved". */
export const savedText = path => vfs.read(path);

/** Query. The workspace files with every dirty buffer's text in place of the saved one. */
export function snapshotWithBuffers() {
  const files = vfs.snapshot();
  for (const path of Object.keys(dirty)) files[path] = models.get(path).model.getValue();
  return files;
}

/** Query. The current text of a file: its buffer if open, else the VFS. */
export function currentText(path) {
  return models.get(path)?.model.getValue() ?? vfs.read(path);
}

/** Query. The text of every dirty buffer, for hot exit. */
export function dirtyBuffers() {
  return Object.fromEntries(Object.keys(dirty).map(path => [path, models.get(path).model.getValue()]));
}

/** Command. Dispose every buffer (another workspace opens). */
function disposeAll() {
  for (const {model} of models.values()) model.dispose();
  models.clear();
  for (const path of Object.keys(dirty)) delete dirty[path];
}

/**
 * Command. After a workspace opened: restore unsaved buffers, and make models for every JS/TS file so IntelliSense
 * sees imports between files.
 *
 * @param {Record<string, string>} buffers - Unsaved text by path
 */
export function restoreBuffers(buffers) {
  for (const [path, text] of Object.entries(buffers)) {
    if (!vfs.isFile(path)) continue;
    const model = modelFor(path);
    model.setValue(text);
    refresh(path);
  }
  for (const path of vfs.files()) if (CODE_LANGUAGES.has(fileType(path).language) && vfs.isText(path)) modelFor(path);
}

/** Command. Set the language of a buffer (status bar picker). */
export function setLanguage(path, language) {
  monaco.editor.setModelLanguage(modelFor(path), language);
}

vfs.onChange(event => {
  if (event.type === "reset") return disposeAll();
  if (event.type === "write") {
    const entry = models.get(event.path);
    if (entry && !dirty[event.path] && vfs.isText(event.path)) {  // a script or another view wrote the file: follow it unless the user has edits
      const text = vfs.read(event.path);
      if (text !== entry.model.getValue()) { replaceText(entry.model, text); entry.savedVersion = entry.model.getAlternativeVersionId(); }
    }
    if (!entry && CODE_LANGUAGES.has(fileType(event.path).language) && vfs.isText(event.path)) modelFor(event.path);
  }
  if (event.type === "remove") {
    for (const [path, {model}] of [...models]) if (isInside(path, event.path)) { model.dispose(); models.delete(path); delete dirty[path]; }
  }
  if (event.type === "rename") {
    for (const [path, {model}] of [...models]) {
      if (!isInside(path, event.from)) continue;
      const target = event.to + path.slice(event.from.length), wasDirty = dirty[path], text = model.getValue();
      model.dispose(); models.delete(path); delete dirty[path];
      const moved = modelFor(target);
      if (wasDirty) { moved.setValue(text); refresh(target); }
    }
  }
});
