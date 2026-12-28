/*
 * The live Monaco editors, one per editor group, so commands (Find, Format, Go to line...) can reach the focused one.
 */
import {layout} from "../layout.svelte.js";

const editors = new Map();  // group id -> editor

/** Command. Register a group's editor (call again with the same id to replace; returns the unregister function). */
export function registerEditor(groupId, editor) {
  editors.set(groupId, editor);
  return () => { if (editors.get(groupId) === editor) editors.delete(groupId); };
}

/** Query. The editor of the focused group, or undefined when it shows no text file. */
export const activeEditor = () => editors.get(layout.activeGroup);

/** Query. The editor of a group. */
export const editorOf = groupId => editors.get(groupId);

/**
 * Command. Run a Monaco action by id in the focused editor. Returns false when no editor is focused.
 *
 * @param {string} actionId - e.g. "actions.find", "editor.action.formatDocument"
 */
export function runEditorAction(actionId) {
  const editor = activeEditor();
  if (!editor) return false;
  editor.focus();
  editor.trigger("menu", actionId, null);
  return true;
}

/** Command. Move the cursor of the focused editor to a position and reveal it, optionally selecting a length. */
export function revealPosition(groupId, {line, column = 1, length = 0}) {
  const editor = editors.get(groupId);
  if (!editor) return;
  const range = {startLineNumber: line, startColumn: column, endLineNumber: line, endColumn: column + length};
  editor.setSelection(range);
  editor.revealRangeInCenterIfOutsideViewport(range);
  editor.focus();
}
