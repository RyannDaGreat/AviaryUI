/*
  Document lifecycle: new, open a demo, open and save a file. Each asks before it would throw away unsaved work, and
  reports a failure in a dialog (never silently). After a document is replaced `session.loaded` changes, which the app
  watches to frame the canvas.
*/
import {ask} from "../aviary/javascript/ask.svelte.js";
import {doc, ui, replaceDoc, emptyDoc, commit} from "./doc.svelte.js";
import {buildDemo, DEMOS} from "./demos.js";
import {openGraphFile, saveGraphFile} from "./io.js";
import {squareUnit} from "./unit.js";

export const session = $state({loaded: 0});

/** Command. Shows an error in a dialog with its message. */
export function reportError(title, error) {
  console.error(title, error);
  return ask(title, error.message ?? String(error), [{value: "ok", label: "OK"}]);
}

/** Command. Whether it is fine to replace the open graph: true when it has no unsaved changes or the user agrees. */
async function confirmDiscard() {
  if (!ui.dirty) return true;
  return (await ask("Unsaved changes", `"${doc.name}" has changes that are not saved. Replace it anyway?`, [{value: "cancel", label: "Cancel"}, {value: "replace", label: "Replace"}])) === "replace";
}

/** Command. Replaces the open graph and tells the canvas to frame it. */
function load(next, fileName = null) {
  replaceDoc(next, fileName);
  doc.view = null;
  session.loaded++;
}

/** Command. Starts an empty graph. */
export async function newGraph() {
  if (await confirmDiscard()) load(emptyDoc());
}

/** Command. Opens a built-in demo by id. */
export async function openDemo(id, {force = false} = {}) {
  if (!force && !(await confirmDiscard())) return;
  load(buildDemo(id, squareUnit()));
}

/** Command. Opens a graph file chosen by the user. */
export async function openFile() {
  if (!(await confirmDiscard())) return;
  let opened;
  try {
    opened = await openGraphFile();
    if (!opened) return;
    load(opened.raw, opened.name);
  } catch (error) {
    await reportError("This file could not be opened", error);
  }
}

/** Command. Saves the graph to a file (download over plain http). */
export async function saveFile() {
  try {
    const name = await saveGraphFile($state.snapshot(doc));
    if (name) { ui.fileName = name; ui.dirty = false; }
  } catch (error) {
    await reportError("The graph could not be saved", error);
  }
}

export {DEMOS, commit};
