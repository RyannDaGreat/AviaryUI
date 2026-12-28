/**
 * The editor's public API, used by the rest of the app (the library's "Edit in Penguin Type" button, the Demos menu, the status area).
 *   openLibraryFont(entry, key) - open a catalogue font's bundled style (woff2 -> ttf -> opentype.js) in the editor
 *   openLocalFile(file)         - open a user-chosen TTF/OTF/WOFF/WOFF2 File (or a saved project)
 *   newFont(familyName)         - start an empty font (.notdef + space) to draw in
 *   openProject(text)           - load a saved project (JSON text from Save)
 *   loadEditorDemo(id)          - "edited-variant" | "from-scratch": open a prepared demo
 *   editorStatus                - {hasFont, dirty, name} for the shell's status area
 * Every function that can fail throws an Error with a plain message; the caller shows it (the editor's own buttons show theirs in the banner).
 */
import {editor} from "./store.svelte.js";
import {runDemo} from "./editordemos.js";

export {editorStatus} from "./status.svelte.js";

/** Command. Opens a catalogue font style in the editor. */
export const openLibraryFont = (entry, key) => editor.openLibrary(entry, key);
/** Command. Opens a user File: a font (TTF, OTF, WOFF, WOFF2) or a project. */
export const openLocalFile = file => editor.openFileObject(file);
/** Command. Starts an empty font. */
export const newFont = async familyName => editor.newFont(familyName);
/** Command. Loads a project from its JSON text. */
export const openProject = async text => editor.openProject(text);
/** Command. Opens a prepared editor demo: "edited-variant" or "from-scratch". */
export const loadEditorDemo = id => runDemo(id);
