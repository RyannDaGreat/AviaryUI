/**
 * The one command registry of Penguin CAD. Every command is registered once, in commandlist.js; that one list feeds the
 * keyboard, the command palette, the shortcut bar, the shortcut text of menus and tool tips, and the shortcuts dialog.
 * No other module keeps a key table.
 *
 * Commands read the app through `context` (mode, selection, open feature, dialog...). Their predicates (`when`, `enabled`,
 * `hint`, `state`) read it, so the palette and the bar follow the app as it changes.
 */
import {createRegistry, isTyping} from "../aviary/javascript/commands.js";
import {modals} from "../aviary/javascript/modal-state.svelte.js";
import {cad} from "./store.svelte.js";
import {ui} from "./ui.svelte.js";
import {theme} from "./theme.svelte.js";
import {canAddFeature} from "../cad/features.js";
import {exportableSketch} from "./project.js";

import {keysText, withKeys} from "./commandspec.js";  // the shortcut text for menus and tool tips

export const commands = createRegistry();

const FEATURE_LIST = "[aria-label='Features']";  // the feature tree's list: its keys (F2, Delete, Enter, Alt+arrows) work only while it has the focus
/** Whether the command palette is open (App.svelte binds it): the bar then names only how to close it. */
export const palette = $state({open: false});

const focus = $state({typing: false, inTree: false});  // where the keyboard focus is (updated by onFocusMoved)

/** Query. The feature being edited or selected, or null. */
const currentFeature = () => cad.doc.features.find(feature => feature.id === (cad.editing ?? cad.selected)) ?? null;

/** What the commands read: the live app state, through getters (so a $derived that reads a predicate reruns on change). */
export const context = {
  get cadMode() { return cad.mode; },  // "part" | "sketch" | "pickPlane"
  get sketching() { return cad.mode === "sketch"; },
  get editing() { return cad.editing !== null; },
  get editingType() { return cad.editFeature?.type ?? null; },
  get selectedId() { return cad.selected; },
  get selectedIndex() { return cad.doc.features.findIndex(feature => feature.id === cad.selected); },
  get selectedFeature() { return cad.doc.features.find(feature => feature.id === cad.selected) ?? null; },
  get featureCount() { return cad.doc.features.length; },
  get bodies() { return cad.result?.bodies.length ?? 0; },
  get canAdd() { const bodies = cad.result?.bodies.length ?? 0; return type => canAddFeature(type, cad.doc.features, bodies); },
  get rolledBack() { return cad.doc.rollback !== null; },
  get canvas() { return ui.sketchStatus !== null; },  // the sketch editor is mounted and has reported
  get sketchTool() { return ui.tool; },
  get sketchSel() { return ui.sketchSelection.length; },
  get drafting() { return Boolean(ui.sketchStatus?.drafting); },
  get picking() { return Boolean(ui.sketchStatus?.picking); },
  get pick() { return ui.pick; },
  get measuring() { return ui.measuring; },
  get modelSel() { return ui.modelSelection.faces.length + ui.modelSelection.edges.length; },
  get canExportModel() { return (cad.result?.bodies.length ?? 0) > 0; },
  get canExportSketch() { return exportableSketch(cad.result?.sketches ?? [], cad.editing, cad.selected) !== null; },
  get displayMode() { return ui.displayMode; },
  get projection() { return ui.projection; },
  get grid() { return ui.showGrid; },
  get allSketches() { return ui.showAllSketches; },
  get section() { return ui.section.enabled; },
  get sectionAxis() { return ui.section.axis; },
  get sectionFlip() { return ui.section.flip; },
  get dialog() { return modals.open > 0; },
  get palette() { return palette.open; },
  get canUndo() { return cad.canUndo; },
  get canRedo() { return cad.canRedo; },
  get dirty() { return cad.dirty; },
  get family() { return theme.family; },
  get theme() { return theme.mode; },
  get typing() { return focus.typing; },
  get inTree() { return focus.inTree; },
  get current() { return currentFeature(); },
};

/**
 * Command. Sends a key press to the registry. Global shortcuts are off while any dialog is open (the dialog has the keyboard,
 * and focus can fall to the page when a focused button turns disabled).
 */
function onKeyDown(event) {
  if (document.querySelector("dialog[open]")) return;
  commands.keydown(event, context);
}

/** Command. Reads where the focus is now into `focus`. */
function readFocus() {
  const element = document.activeElement;
  focus.typing = isTyping(element);
  focus.inTree = Boolean(element?.closest?.(FEATURE_LIST));
}

/**
 * Command. The focus may have moved. Reads it after the current task step: Chrome fires focusout while Svelte removes a
 * focused element (a closing sketch, a rename field), and state must not be set inside Svelte's own update then.
 */
function onFocusMoved() {
  queueMicrotask(readFocus);
}

/** Command. Starts listening to the keyboard; returns a function that stops. */
export function installCommands() {
  const focusEvents = ["focusin", "focusout", "keyup", "pointerup"];  // keyup and pointerup also catch a focused field that was removed (no focusout then)
  window.addEventListener("keydown", onKeyDown);
  for (const type of focusEvents) window.addEventListener(type, onFocusMoved, true);
  return () => {
    window.removeEventListener("keydown", onKeyDown);
    for (const type of focusEvents) window.removeEventListener(type, onFocusMoved, true);
  };
}

/**
 * Query. A name with the shortcut of a command, for a tool tip: "Undo (Ctrl+Z)".
 *
 * @param {string} label
 * @param {string} id - a command id (throws for an unknown one)
 * @returns {string}
 */
export const tip = (label, id) => withKeys(label, commands.get(id).keys);

/** Query. The shortcut of a command as menu text: "Ctrl+S", or "" when it has none. */
export const shortcut = id => keysText(commands.get(id).keys);
