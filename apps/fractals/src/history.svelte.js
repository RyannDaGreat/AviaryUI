/**
 * Undo and redo for everything saved in a document: the scene, the keyframes and the animation settings.
 * Edits call `commit()` when they finish (slider released, menu choice made, camera gesture ended). The history keeps
 * JSON text of each state. It has no size limit: a state is a few kilobytes, and memory is the only cost.
 */
import {app} from "./store.svelte.js";

let past = [];
let future = [];
let baseline = null;

/** Reactive counts so buttons can disable themselves. */
export const history = $state({undoCount: 0, redoCount: 0});

/** Query. The document as JSON text. */
function documentText() {
  return JSON.stringify({scene: app.scene, keyframes: app.keyframes, animation: {...app.animation, time: 0, playing: false}});
}

/** Command. Writes a document's JSON text back into the app state. */
function restore(text) {
  const doc = JSON.parse(text);
  app.scene = doc.scene;
  app.keyframes = doc.keyframes;
  const {time, playing} = app.animation;
  app.animation = {...doc.animation, time, playing};
}

/** Command. Updates the reactive counts. */
function publish() {
  history.undoCount = past.length;
  history.redoCount = future.length;
}

/** Command. Starts the history from the current state (after loading a file or a demo). */
export function resetHistory() {
  past = []; future = [];
  baseline = documentText();
  publish();
}

/** Command. Records the current state as one undo step if it differs from the last recorded one. */
export function commit() {
  const now = documentText();
  if (baseline === null) { baseline = now; return; }
  if (now === baseline) return;
  past.push(baseline);
  baseline = now;
  future = [];
  publish();
}

/** Command. Goes back one step. Returns false when there is nothing to undo. */
export function undo() {
  commit();
  if (!past.length) return false;
  future.push(baseline);
  baseline = past.pop();
  restore(baseline);
  publish();
  return true;
}

/** Command. Goes forward one step. Returns false when there is nothing to redo. */
export function redo() {
  if (!future.length) return false;
  past.push(baseline);
  baseline = future.pop();
  restore(baseline);
  publish();
  return true;
}
