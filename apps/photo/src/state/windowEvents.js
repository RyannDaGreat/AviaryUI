// Page-level events: paste an image from the clipboard (works over plain http, where the clipboard API does not), drop
// files on the window, and warn before leaving with unsaved changes.
import {app, activeEditor, notify, openDocument} from "./app.svelte.js";
import {documentFromCanvas, openFiles} from "../commands/file.js";
import {pasteCanvas} from "../commands/edit.js";
import {fileToCanvas} from "../engine/io.js";

/** Query. True when the event comes from a text field, where paste and drop belong to the field. */
const inTextField = event => event.target instanceof HTMLElement && event.target.closest("input, textarea, [contenteditable=true]") !== null;

/** Query. The first image file of a DataTransfer, or null. */
const imageFileOf = data => [...(data?.files ?? [])].find(file => file.type.startsWith("image/")) ?? null;

/** Command (async). The pasted image: a new layer in the open document, or a new document when none is open. */
async function pasteImage(file) {
  const canvas = await fileToCanvas(file, "the pasted image");
  const editor = activeEditor();
  if (editor) pasteCanvas(editor, canvas); else openDocument(documentFromCanvas(canvas, "Pasted image"), "Paste");
}

/**
 * Command. Listen for paste, drop and unload on the window. Errors are shown to the user and thrown again.
 *
 * @returns {() => void} Removes the listeners.
 */
export function installWindowEvents() {
  const report = promise => promise.catch(error => { notify(error.message, "error"); throw error; });
  const onPaste = event => {
    if (inTextField(event)) return;
    const file = imageFileOf(event.clipboardData);
    if (file) { event.preventDefault(); report(pasteImage(file)); return; }
    if (app.clipboard && activeEditor()) { event.preventDefault(); pasteCanvas(activeEditor(), app.clipboard.canvas, app.clipboard.x, app.clipboard.y); }
  };
  const onDragOver = event => { if ([...(event.dataTransfer?.types ?? [])].includes("Files")) event.preventDefault(); };
  const onDrop = event => {
    const files = [...(event.dataTransfer?.files ?? [])];
    if (!files.length) return;
    event.preventDefault();
    report(openFiles(files));
  };
  const onUnload = event => { if (app.editors.some(editor => editor.modified)) event.preventDefault(); };
  window.addEventListener("paste", onPaste);
  window.addEventListener("dragover", onDragOver);
  window.addEventListener("drop", onDrop);
  window.addEventListener("beforeunload", onUnload);
  return () => {
    window.removeEventListener("paste", onPaste);
    window.removeEventListener("dragover", onDragOver);
    window.removeEventListener("drop", onDrop);
    window.removeEventListener("beforeunload", onUnload);
  };
}
