/**
 * Keyboard shortcuts. One table: [matcher, handler]. Ctrl-chords work everywhere except inside text fields (which keep their
 * own undo); single keys work only when no text field has focus.
 */
import {store} from "../store/store.svelte.js";
import {openModelDialog, openProjectDialog, saveProject, startSlice, exportGcode, dropSelected, arrangeAll, rotateSelectedBy} from "./actions.js";
import {layerEndHead} from "./preview.js";

const QUARTER_TURN = 90;

/** Query. The step of the layer slider for Up / Down: the layer the playhead is in, plus `delta`. */
function stepLayer(delta) {
  const parsed = store.slice.parsed;
  if (!parsed) return;
  const layer = parsed.layer[Math.min(parsed.n - 1, Math.floor(store.preview.head))];
  store.preview.head = layerEndHead(parsed, Math.min(parsed.layerCount - 1, Math.max(0, layer + delta)));
}

/**
 * Command. Runs the shortcut for a key event, if there is one.
 * @param {KeyboardEvent} event
 * @param {{typing: boolean, scene: object|null, help: {open: Function}, serial: {open: Function}}} context
 */
export function handleShortcut(event, {typing, scene, help}) {
  const ctrl = event.ctrlKey || event.metaKey, key = event.key.toLowerCase();
  const run = action => { event.preventDefault(); event.stopPropagation(); action(); };  // stopped: the focused control (a dropdown trigger, a button) must not also act on this key
  if (ctrl) {
    if (typing && !["enter", "s", "e", "o"].includes(key)) return;
    if (key === "z") run(() => event.shiftKey ? store.redo() : store.undo());
    else if (key === "y") run(() => store.redo());
    else if (key === "o") run(() => event.shiftKey ? openProjectDialog() : openModelDialog());
    else if (key === "s") run(saveProject);
    else if (key === "e") run(exportGcode);
    else if (key === "enter") run(startSlice);
    else if (key === "d") run(() => store.duplicateSelected());
    return;
  }
  if (typing || event.altKey) return;
  const preview = store.view === "preview";
  if (key === "?") run(() => help.open());
  else if (key === "escape") { store.layFlatMode = false; store.selected = null; }
  else if (key === "1") run(() => { store.view = "prepare"; });
  else if (key === "2") run(() => { store.view = "preview"; });
  else if (key === "f") run(() => scene?.setView("iso"));
  else if (preview && key === " ") run(() => { store.preview.playing = !store.preview.playing; });
  else if (preview && key === "arrowup") run(() => stepLayer(1));
  else if (preview && key === "arrowdown") run(() => stepLayer(-1));
  else if (!preview && key === "delete") run(() => store.deleteSelected());
  else if (!preview && key === "backspace") run(() => store.deleteSelected());
  else if (!preview && key === "g") run(() => { store.tool = "move"; store.layFlatMode = false; });
  else if (!preview && key === "r") run(() => { store.tool = "rotate"; store.layFlatMode = false; });
  else if (!preview && key === "s") run(() => { store.tool = "scale"; store.layFlatMode = false; });
  else if (!preview && key === "l") run(() => { store.layFlatMode = !store.layFlatMode; });
  else if (!preview && key === "d") run(dropSelected);
  else if (!preview && key === "a") run(() => arrangeAll());
  else if (!preview && key === "t") run(() => rotateSelectedBy(2, QUARTER_TURN));
}
