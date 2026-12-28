// File commands: new, open, paste as a new image, save and load projects, export, close, and the built-in demos.
import {app, closeDocument, notify, openDialog, openDocument} from "../state/app.svelte.js";
import {compositeImage} from "../state/render.js";
import {Surface} from "../engine/surface.js";
import {rasterNode} from "../engine/doc.js";
import {OPEN_ACCEPT, PROJECT_EXTENSION, canvasBlob, fileToCanvas, imageToCanvas, pickFiles, safeName, saveBlob, stripExtension} from "../engine/io.js";
import {loadProject, saveProject} from "../engine/project.js";
import {DEMOS} from "../demos/index.js";
import {ask} from "../aviary/javascript/ask.svelte.js";

/** Pure function. The export formats: MIME type, file extension, and whether the format has no transparency. */
export const EXPORT_FORMATS = {
  png: {type: "image/png", extension: ".png", label: "PNG", opaque: false, lossy: false},
  jpeg: {type: "image/jpeg", extension: ".jpg", label: "JPEG", opaque: true, lossy: true},
  webp: {type: "image/webp", extension: ".webp", label: "WebP", opaque: false, lossy: true},
};

/**
 * Query. A one-layer document around a canvas (an opened or pasted image).
 *
 * @param {HTMLCanvasElement} canvas
 * @param {string} name
 */
export function documentFromCanvas(canvas, name) {
  const layer = rasterNode("Background", Surface.fromImage(canvas));
  return {name, width: canvas.width, height: canvas.height, layers: [layer], activeId: layer.id, selection: null, channels: []};
}

/**
 * Command (async). Open files: images become new documents, project files restore their layers. Failures are reported in
 * the status line and thrown again after the other files are opened.
 *
 * @param {File[]} files
 * @param {FileSystemFileHandle|null} [handle] - Handle of the first file (projects save back to it)
 */
export async function openFiles(files, handle = null) {
  const failures = [];
  for (const [index, file] of files.entries()) {
    try {
      if (file.name.toLowerCase().endsWith(PROJECT_EXTENSION)) {
        const editor = openDocument(await loadProject(new Uint8Array(await file.arrayBuffer())), "Open project");
        editor.handle = index === 0 ? handle : null;
        editor.markSaved();
      } else {
        const editor = openDocument(documentFromCanvas(await fileToCanvas(file), stripExtension(file.name)), "Open image");
        editor.markSaved();
      }
    } catch (error) {
      failures.push(error);
      notify(error.message, "error");
    }
  }
  if (failures.length) throw failures[0];
}

/** Command (async). Build a demo and open it in a new tab. */
export async function openDemo(id) {
  const demo = DEMOS.find(d => d.id === id);
  if (!demo) throw new Error(`There is no demo called “${id}”.`);
  notify(`Building “${demo.name}”…`);
  const editor = openDocument(await demo.build(), "Open demo");
  editor.markSaved();
  app.recents = [demo.name, ...app.recents.filter(name => name !== demo.name)];
  notify(`Opened “${demo.name}”.`);
  return editor;
}

/** Command (async). Encode the document's composite as an image blob. */
export async function exportBlob(editor, formatId, quality = 0.92, matte = "#ffffff") {
  const format = EXPORT_FORMATS[formatId];
  const image = compositeImage(editor, {matte: format.opaque ? matte : null});
  return canvasBlob(imageToCanvas(image), format.type, format.lossy ? quality : undefined);
}

/** Command (async, writes a file). Save the project; asks where when it has no file yet. */
export async function saveEditor(editor, forceAsk = false) {
  const bytes = await saveProject(editor.doc);
  const blob = new Blob([bytes], {type: "application/octet-stream"});
  const handle = await saveBlob(blob, `${safeName(editor.doc.name)}${PROJECT_EXTENSION}`, forceAsk ? null : editor.handle);
  if (handle) editor.handle = handle;
  editor.markSaved();
  notify(handle ? `Saved ${handle.name}.` : `Downloaded ${safeName(editor.doc.name)}${PROJECT_EXTENSION}.`);
}

/** Command (async). Close a document tab, asking first when it has unsaved changes. */
export async function closeEditor(index) {
  const editor = app.editors[index];
  if (editor.modified) {
    const choice = await ask("Unsaved changes", `“${editor.doc.name}” has changes that are not saved.`, [{value: "cancel", label: "Cancel"}, {value: "discard", label: "Close without saving"}, {value: "save", label: "Save"}]);
    if (choice === null || choice === "cancel") return;
    if (choice === "save") await saveEditor(editor);
  }
  closeDocument(index);
}

/**
 * Command (async). The clipboard's image as a canvas, or null when it holds none or this page may not read it.
 * Reading the system clipboard needs a secure context; the keyboard paste event works everywhere (see App.svelte).
 */
async function clipboardCanvas() {
  if (!navigator.clipboard?.read) return null;
  const items = await navigator.clipboard.read();
  for (const item of items) {
    const type = item.types.find(t => t.startsWith("image/"));
    if (type) return fileToCanvas(await item.getType(type), "the clipboard image");
  }
  return null;
}

/** Command (async). New document from the clipboard image. */
async function pasteAsNew() {
  let canvas = null, declined = null;
  try { canvas = await clipboardCanvas(); } catch (error) {
    if (error.name !== "NotAllowedError") throw error;
    declined = error;  // the browser declined the read: the app's own clipboard may still hold a copy
  }
  if (!canvas && app.clipboard) canvas = app.clipboard.canvas;
  if (!canvas) {
    if (declined) throw new Error(`The browser would not let Penguin Photo read the clipboard (${declined.message}). Press Ctrl+V on the canvas instead.`);
    if (!navigator.clipboard?.read) return notify("This page cannot read the system clipboard over plain http. Press Ctrl+V on the canvas instead.", "error");
    return notify("The clipboard has no image.", "error");
  }
  openDocument(documentFromCanvas(canvas, "Pasted image"), "Paste");
}

const demoCommands = Object.fromEntries(DEMOS.map(demo => [`demo.${demo.id}`, {label: demo.name, icon: demo.icon, noDocument: true, run: () => openDemo(demo.id)}]));

export const FILE_COMMANDS = {
  "file.new": {label: "New…", shortcut: "Alt+Mod+N", icon: "mdi:file-plus-outline", noDocument: true, run: () => openDialog("newDocument")},
  "file.open": {label: "Open…", shortcut: "Mod+O", icon: "mdi:folder-open-outline", noDocument: true, bar: true, run: async () => { const {files, handle} = await pickFiles({accept: OPEN_ACCEPT}); await openFiles(files, handle); }},
  "file.paste": {label: "New image from clipboard", icon: "mdi:content-paste", noDocument: true, run: pasteAsNew},
  "file.save": {label: "Save project", shortcut: "Mod+S", icon: "mdi:content-save-outline", run: editor => saveEditor(editor)},
  "file.saveAs": {label: "Save project as…", shortcut: "Shift+Mod+S", icon: "mdi:content-save-edit-outline", run: editor => saveEditor(editor, true)},
  "file.export": {label: "Export as…", shortcut: "Alt+Mod+S", icon: "mdi:export", run: () => openDialog("export")},
  "file.exportPng": {label: "Quick export as PNG", icon: "mdi:file-png-box", run: async editor => {
    const handle = await saveBlob(await exportBlob(editor, "png"), `${safeName(editor.doc.name)}.png`);
    notify(handle ? `Exported ${handle.name}.` : `Downloaded ${safeName(editor.doc.name)}.png.`);
  }},
  "file.close": {label: "Close", shortcut: "Alt+Mod+W", icon: "mdi:close", run: () => closeEditor(app.activeIndex)},
  ...demoCommands,
};

