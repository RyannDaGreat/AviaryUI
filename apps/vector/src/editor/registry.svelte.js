/**
 * The one command registry of Penguin Vector. Every command is registered once, in commandlist.js; that one list feeds the
 * keyboard, the command palette, the shortcut bar, the shortcut text in the menus and tool tips, and the Help dialog.
 * No other module keeps a key table.
 *
 * Commands read the app through `context` (tool, selection, group, text editing, dialog...). Their predicates (`when`,
 * `enabled`, `hint`, `state`) read it, so the palette and the bar follow the app as it changes.
 */
import {createRegistry, eventKey, bindings} from "../aviary/javascript/commands.js";
import {modals} from "../aviary/javascript/modal-state.svelte.js";
import {editor} from "./store.svelte.js";
import {prefs} from "./prefs.svelte.js";

export {keysText} from "./commandspec.js";  // the shortcut text for menus and tool tips

export const commands = createRegistry();

/** Pure function. Whether a node list contains this type. Examples: >>> has([{type: "group"}], "group") → true */
const has = (nodes, type) => nodes.some(n => n.type === type);

/** What the commands read: the live app state, through getters (so a $derived that reads a predicate reruns on change). */
export const context = {
  get tool() { return editor.tool; },
  get selected() { return editor.selection.length; },
  get hasGroup() { return has(editor.selectedNodes, "group"); },
  get hasPath() { return has(editor.selectedNodes, "path"); },
  get hasClip() { return editor.selectedNodes.some(n => n.clip); },
  get hasPathText() { return editor.selectedNodes.some(n => n.onPath); },
  get anchors() { return editor.anchors.length; },
  get inGroup() { return editor.scope !== null; },
  get editingText() { return Boolean(editor.editingText); },
  get pen() { return Boolean(editor.ui.pen); },
  get boardSelected() { return editor.artboardId !== null; },
  get boards() { return editor.doc.artboards.length; },
  get copied() { return editor.copied; },
  get dialog() { return modals.open > 0; },
  get canUndo() { return editor.past.length > 0; },
  get canRedo() { return editor.future.length > 0; },
  get dirty() { return editor.dirty; },
  get dockTab() { return editor.ui.dockTab; },
  get family() { return prefs.family; },
  get mode() { return prefs.theme; },
};

const ARROW_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]);
const KEEPS_ARROWS = "[role=slider], [role=listbox], [role=option], .dd-trigger";  // arrows step a slider or move through a menu: they are not nudges

/**
 * Command. Sends a key press to the registry. Global shortcuts are off while any dialog is open (focus can fall to the page
 * when the focused button turns disabled, and a key must never reach the document behind a dialog), and arrows belong to a
 * focused slider, list or menu.
 */
function onKeyDown(event) {
  if (document.querySelector("dialog[open]")) return;
  if (ARROW_KEYS.has(event.key) && event.target.closest?.(KEEPS_ARROWS)) return;
  commands.keydown(event, context);
}

/** Command. Ends a held command (a `release` function: Space is held to pan) when its key comes up. */
function onKeyUp(event) {
  for (const command of commands.all()) {
    if (command.release && bindings(command).some(binding => binding.at(-1) === eventKey(event))) command.release();
  }
}

/** Command. Starts listening to the keyboard; returns a function that stops. */
export function installCommands() {
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  return () => { window.removeEventListener("keydown", onKeyDown); window.removeEventListener("keyup", onKeyUp); };
}
