/**
 * App actions: everything a menu, key or command runs. Each one reports its own failure in the status line (and the
 * console), so no click fails silently. File actions use the File System Access pickers where they exist and fall back
 * to downloads and a file input (files.js), so they also work over plain http.
 */
import {ask} from "../aviary/javascript/ask.svelte.js";
import {saveBytes, openFile} from "../io/files.js";
import {SESSION_EXTENSION} from "../io/session.js";
import {baseName} from "./editor.js";
import {ui} from "./state.svelte.js";

const MESH_EXTENSIONS = [".obj", ".stl"];
const OPEN_EXTENSIONS = [SESSION_EXTENSION, ...MESH_EXTENSIONS];
const EXPORTS = {
  obj: {description: "Wavefront OBJ", mime: "model/obj"},
  stl: {description: "STL mesh", mime: "model/stl"},
  glb: {description: "glTF binary", mime: "model/gltf-binary"},
};

/**
 * Command. Build the action set for an editor.
 *
 * @param {import('./editor.js').Editor} editor
 * @returns {Record<string, Function>} actions, all async and all safe to call from an event handler
 */
export function createActions(editor) {
  /** Command. Run `fn`; on failure show the message in the status line and the console, never swallow it. */
  const guard = (label, fn) => async (...args) => {
    try {
      return await fn(...args);
    } catch (error) {
      console.error(`${label} failed`, error);
      editor.say(`${label} failed: ${error.message.split("\n")[0]}`, true);
    }
  };

  /** Command. Ask before replacing work that has undo steps. @returns {Promise<boolean>} true to go ahead */
  async function confirmDiscard() {
    if (!editor.history.canUndo) return true;
    const answer = await ask("Discard changes", "The current sculpt has changes that are not saved. Replace it?", [{value: "cancel", label: "Cancel"}, {value: "discard", label: "Replace"}]);
    return answer === "discard";
  }

  /** Command. Open any supported file's bytes: a session, or an OBJ / STL mesh. */
  async function openBytes(name, bytes) {
    if (!(await confirmDiscard())) return;
    if (name.toLowerCase().endsWith(SESSION_EXTENSION)) await editor.loadSession(bytes);
    else editor.importMesh(name, bytes);
  }

  return {
    guard,
    newShape: guard("New shape", async kind => { if (await confirmDiscard()) editor.newPrimitive(kind); }),
    demo: guard("Demo", async id => { if (await confirmDiscard()) await editor.loadDemo(id); }),
    open: guard("Open", async () => {
      const file = await openFile({description: "Sculpt or mesh", extensions: OPEN_EXTENSIONS});
      if (file) await openBytes(file.name, file.bytes);
    }),
    openDropped: guard("Open", async file => openBytes(file.name, new Uint8Array(await file.arrayBuffer()))),
    saveSession: guard("Save", async () => {
      const name = await saveBytes(editor.encodeCurrentSession(), {suggestedName: baseName(ui.docName) + SESSION_EXTENSION, description: "Penguin Sculpt session", extensions: [SESSION_EXTENSION]});
      if (name) editor.say(`Saved ${name}`);
    }),
    exportAs: guard("Export", async format => {
      const {data, mime} = editor.exportBytes(format);
      const name = await saveBytes(data, {suggestedName: `${baseName(ui.docName)}.${format}`, description: EXPORTS[format].description, mime, extensions: [`.${format}`]});
      if (name) editor.say(`Exported ${name}`);
    }),
    saveImage: guard("Save image", async () => {
      const blob = await editor.viewport.snapshot();
      const name = await saveBytes(blob.arrayBuffer(), {suggestedName: `${baseName(ui.docName)}.png`, description: "PNG image", mime: "image/png", extensions: [".png"]});
      if (name) editor.say(`Saved ${name}`);
    }),
    subdivide: guard("Subdivide", async smooth => editor.subdivide(smooth)),
    maskOp: guard("Mask", async op => editor.maskOp(op)),
    fillColor: guard("Fill", async color => editor.fillColor(color)),
  };
}
