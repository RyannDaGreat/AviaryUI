/**
 * Drag and drop: dropping a `.pvec.json` document or an `.svg` image on the window opens or imports it, with a
 * full-window hint while a file is being dragged over the app.
 */
import "./dropfiles.css";
import {attempt} from "../editor/actions.js";
import {openOrImportFile} from "./files.js";

/** Pure function. True when a drag carries files (not text or a link). Examples: >>> carriesFiles({types: ["Files"]}) → true */
const carriesFiles = dataTransfer => Array.from(dataTransfer?.types ?? []).includes("Files");

/**
 * Query (starts reads on the dropped items; must run inside the drop event). The dropped files with their file system
 * handles where the browser gives them (Chromium), so Save can write back to a dropped document.
 *
 * Returns:
 *     Promise<{file: File, handle: FileSystemFileHandle | null}>[]
 */
function droppedFiles(dataTransfer) {
  const items = Array.from(dataTransfer.items).filter(item => item.kind === "file");
  return items.map(async item => {
    const handle = item.getAsFileSystemHandle ? await item.getAsFileSystemHandle() : null;  // read before the event ends; the item is gone after
    return handle?.kind === "file" ? {file: await handle.getFile(), handle} : {file: item.getAsFile(), handle: null};
  });
}

/**
 * Command (adds window listeners and one overlay element). Makes dropped files open or import. Errors show in the
 * status bar.
 *
 * Returns:
 *     () => void  removes the listeners and the overlay
 */
export function installDrop() {
  const hint = document.createElement("div");
  hint.className = "drop-hint";
  hint.innerHTML = '<iconify-icon icon="mdi:file-upload-outline"></iconify-icon><span>Drop to open or import</span><small>.pvec.json document or .svg image</small>';
  document.body.append(hint);
  let depth = 0;  // dragenter/dragleave fire for every child element: the hint hides when the count returns to zero

  /** Command. A file drag entered: counts it and shows the drop hint. */
  const enter = e => { if (!carriesFiles(e.dataTransfer)) return; depth++; hint.classList.add("showing"); };
  /** Command. A file drag left: uncounts it and hides the drop hint when the count is back to zero. */
  const leave = e => { if (!carriesFiles(e.dataTransfer)) return; depth = Math.max(0, depth - 1); if (!depth) hint.classList.remove("showing"); };
  /** Command. Marks the page as a valid drop target while files are dragged over it. */
  const over = e => { if (carriesFiles(e.dataTransfer)) e.preventDefault(); };  // without this the browser opens the file itself
  /** Command. Files dropped: hides the hint and opens or imports each one. */
  const drop = e => {
    if (!carriesFiles(e.dataTransfer)) return;
    e.preventDefault();
    depth = 0;
    hint.classList.remove("showing");
    const dropped = droppedFiles(e.dataTransfer);
    attempt(async () => { for (const pending of dropped) { const {file, handle} = await pending; await openOrImportFile(file, handle); } });
  };
  const listeners = {dragenter: enter, dragleave: leave, dragover: over, drop};
  for (const [type, fn] of Object.entries(listeners)) window.addEventListener(type, fn);
  return () => { for (const [type, fn] of Object.entries(listeners)) window.removeEventListener(type, fn); hint.remove(); };
}
