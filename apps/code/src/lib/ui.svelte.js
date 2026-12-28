/*
 * Transient UI state shared by the shell's components: which overlay is open, the explorer's open folders and selection,
 * the search sidebar's fields, the preview console and the editor cursor readout. None of it is stored with a workspace
 * (the layout is, in layout.svelte.js).
 */
import {SvelteSet} from "svelte/reactivity";

export const ui = $state({
  palette: null,        // null (closed) or {text, pick, hint}: text starts the palette ("" quick open, ">" commands, ":" go to line); pick(path) replaces opening the file (Compare with...)
  settings: false,
  about: false,
  cursor: {line: 1, column: 1, selected: 0, selections: 1},
  expanded: new SvelteSet(),  // open folder paths in the explorer
  selected: "",         // the explorer's selected path
  renaming: "",         // the path being renamed in the explorer, or "new-file:<dir>" / "new-folder:<dir>"
  dragging: false,      // files are being dragged over the window
  busy: false,          // a program runs in the terminal
  reveal: null,         // {path, line, column, length, nonce}: an editor shows this position once its file is open
  menuOpen: "",         // the id of the context menu's owner, if one is open
});

/** Live references the commands need (set by the components that own them). */
export const refs = {terminal: null};

export const search = $state({query: "", replace: "", regex: false, caseSensitive: false, wholeWord: false, include: "", showReplace: false, focus: 0});

/** Rows of the preview's console, shown in the Output panel. */
export const output = $state({rows: [], version: 0});
const OUTPUT_KEEP = 2000;  // rows kept: every row is DOM; a page logging every frame must not grow the list until the tab stalls

/**
 * Command. Add a console message from the live preview to the Output panel.
 *
 * @param {{level: string, text: string, location?: string, page?: string}} message
 */
export function addOutput(message) {
  output.rows.push({...message, time: new Date()});
  if (output.rows.length > OUTPUT_KEEP) output.rows.splice(0, output.rows.length - OUTPUT_KEEP);
  output.version++;
}

/** Command. Empty the Output panel. */
export function clearOutput() {
  output.rows.length = 0;
  output.version++;
}

/**
 * Command. Open the command palette.
 *
 * @param {string} [text] - Starting text: "" quick open, ">" commands, ":" go to line
 * @param {((path: string) => void) | null} [pick] - Called with the chosen file instead of opening it
 * @param {string} [hint] - A line of help shown above the list while `pick` is set
 */
export function openPalette(text = "", pick = null, hint = "") {
  ui.palette = {text, pick, hint};
}
