/**
 * How inspector controls write to the document: one `apply` for every edit. Edits with the same key in a row merge into one
 * undo step (editor.edit); `touch()` starts a new key generation so the next gesture (a drag, a typing session) is a new step.
 */
import {editor} from "../../editor/store.svelte.js";
import {setProps} from "../../editor/commands.js";

let generation = 0;

/** Command. Marks the start of a gesture: the next `apply` with any key begins a new undo step. */
export function touch() {
  generation += 1;
}

/**
 * Command. Merges props (or a per-node function giving props) into the nodes, as one undo step per gesture when `key` is given.
 *
 * Args:
 *     ids (string[]): nodes to change
 *     props (object | function): {field: value}, or node => {field: value}
 *     key (string | null): a name for the field being edited; null makes every call its own undo step
 */
export function apply(ids, props, key = null) {
  editor.edit(doc => setProps(doc, ids, props), key === null ? null : `inspector:${key}:${ids.join(",")}:${generation}`);
}

/**
 * Command. Runs any document recipe as one undo step per gesture when `key` is given (artboard and document edits).
 */
export function applyDoc(recipe, key = null) {
  editor.edit(recipe, key === null ? null : `inspector:${key}:${generation}`);
}
