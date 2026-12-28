/**
 * Files: save and open `.pvec.json` documents, import SVG files, and the download helper the exporter uses.
 * Browsers with the File System Access API (Chromium over https or localhost) get real file pickers and write back to
 * the opened file; every other case (plain http, Firefox, Safari) gets a download link and a hidden file input.
 *
 * actions.js imports this module and this module imports actions.js (confirmDiscard, fit…). That ES module cycle is
 * safe: every use is inside a function that runs after both modules have loaded.
 */
import {produce} from "immer";
import {editor} from "../editor/store.svelte.js";
import {confirmDiscard, allBoardsRect, fit, fitAll} from "../editor/actions.js";
import {parentMatrix, insertNodes} from "../editor/commands.js";
import {validateDoc, group, artboard} from "../doc/model.js";
import {nodeMatrix, mul, invert, translate} from "../doc/geom.js";
import {importSvg} from "./svgin.js";

const DOC_EXTENSION = ".pvec.json";
const ARTBOARD_GAP = 80;  // world units between artboards: the same gap actions.addArtboard leaves
const REVOKE_DELAY_MS = 60_000;  // a download reads its blob URL asynchronously; revoking at once can cancel it in some browsers
const MIME = {json: "application/json", svg: "image/svg+xml"};
const SAVE_TYPES = [{description: "Penguin Vector document", accept: {[MIME.json]: [DOC_EXTENSION]}}];
const OPEN_TYPES = [{description: "Penguin Vector document or SVG", accept: {[MIME.json]: [".json"], [MIME.svg]: [".svg"]}}];
const SVG_TYPES = [{description: "SVG image", accept: {[MIME.svg]: [".svg"]}}];

/**
 * Pure function. A file name without its document or SVG extension (the name an artboard or a group gets).
 *
 * Examples:
 *     >>> stem("Poster.pvec.json")
 *     "Poster"
 *     >>> stem("my.logo.svg")
 *     "my.logo"
 */
export const stem = fileName => fileName.replace(/\.pvec\.json$|\.json$|\.svg$/i, "") || "Untitled";

/** Pure function. True for an SVG file name. Examples: >>> isSvgName("a.SVG") → true */
const isSvgName = fileName => /\.svg$/i.test(fileName);

/** Pure function. True for the names the app opens by drop or picker. Examples: >>> isOpenable("a.pvec.json") → true; isOpenable("a.png") → false */
export const isOpenable = fileName => isSvgName(fileName) || /\.json$/i.test(fileName);

/** Query. True when the browser has the File System Access pickers (Chromium in a secure context). */
const hasPickers = () => typeof window.showSaveFilePicker === "function" && typeof window.showOpenFilePicker === "function";

/** Pure function. True when a picker rejected because the user closed it: normal control flow, not an error. */
const isCancel = error => error?.name === "AbortError";

/**
 * Command (clicks a temporary link). Offers a blob to the user as a download.
 *
 * Args:
 *     blob (Blob)
 *     name (string): the file name the download suggests
 */
export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}

/**
 * Command (opens a dialog). Lets the user pick one file: the browser's picker where there is one, else a hidden file
 * input (which works over plain http in every browser). Returns null when the user cancels.
 *
 * Args:
 *     types (Array): File System Access picker types
 *
 * Returns:
 *     Promise<{file: File, handle: FileSystemFileHandle | null} | null>
 */
async function pickFile(types) {
  if (hasPickers()) {
    try {
      const [handle] = await window.showOpenFilePicker({types});
      return {file: await handle.getFile(), handle};
    } catch (error) {
      if (isCancel(error)) return null;
      throw error;
    }
  }
  const accept = types.flatMap(t => Object.entries(t.accept).flat(2)).join(",");
  return new Promise(resolve => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.addEventListener("change", () => resolve(input.files[0] ? {file: input.files[0], handle: null} : null));
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}

/** Command (writes a file). Replaces the contents of a file handle with the blob; an abandoned write leaves the file as it was. */
async function writeToHandle(handle, blob) {
  const writable = await handle.createWritable();
  try {
    await writable.write(blob);
  } catch (error) {
    await writable.abort();
    throw error;
  }
  await writable.close();
}

/**
 * Command (writes a file or starts a download; sets the editor's file name, handle and dirty flag). Saves the document
 * as `.pvec.json`. Plain Save writes back to the file it came from; with no file yet, or with `saveAs`, the user
 * picks one. Without file pickers every save is a download.
 *
 * Args:
 *     options ({saveAs?: boolean})
 */
export async function saveDocument({saveAs = false} = {}) {
  const saved = editor.doc;
  const blob = new Blob([JSON.stringify(saved)], {type: MIME.json});
  let handle = saveAs ? null : editor.fileHandle;
  let name = editor.fileName;
  const picking = hasPickers();
  if (!picking) {
    downloadBlob(blob, name);
  } else {
    if (!handle) {
      try {
        handle = await window.showSaveFilePicker({suggestedName: name, types: SAVE_TYPES});
      } catch (error) {
        if (isCancel(error)) return;
        throw error;
      }
    }
    await writeToHandle(handle, blob);
    name = handle.name;
  }
  editor.fileName = name;
  editor.fileHandle = handle;
  editor.dirty = editor.doc !== saved;  // edits made while the picker was open are not in the file
  editor.say(picking ? `Saved ${name}` : `Downloaded ${name}`);
}

/**
 * Command (replaces the open document after asking about unsaved work). Opens a parsed `.pvec.json` document and fits
 * the view to its artboards.
 */
async function loadDocumentText(text, name, handle) {
  let value;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new Error(`${name} is not valid JSON: ${error.message}`);
  }
  validateDoc(value);
  if (!(await confirmDiscard())) return;
  editor.load(value, name, handle);
  editor.tool = "select";
  fitAll(false);
  editor.say(`Opened ${name}`);
}

/**
 * Command (reads a file; opens it or adds it to the document). Routes a file by its name: `.svg` is imported on a new
 * artboard, `.json` opens as the document. Throws for any other kind.
 *
 * Args:
 *     file (File)
 *     handle (FileSystemFileHandle | null): kept so Save writes back to it
 */
export async function openOrImportFile(file, handle = null) {
  if (!isOpenable(file.name)) throw new Error(`${file.name} cannot be opened: Penguin Vector opens .pvec.json documents and imports .svg files.`);
  const text = await file.text();
  if (isSvgName(file.name)) importSvgText(text, file.name);
  else await loadDocumentText(text, file.name, handle);
}

/** Command (opens a file dialog). File > Open: a `.pvec.json` document, or an `.svg` (imported). Cancelling does nothing. */
export async function openDocument() {
  const picked = await pickFile(OPEN_TYPES);
  if (picked) await openOrImportFile(picked.file, picked.handle);
}

/**
 * Pure function. A short summary of importer warnings: duplicates counted once with their number.
 *
 * Examples:
 *     >>> summarizeWarnings(["filter not supported", "filter not supported", "mask not supported"])
 *     "filter not supported (2×), mask not supported"
 */
export function summarizeWarnings(warnings) {
  const counts = new Map();
  for (const w of warnings) counts.set(w, (counts.get(w) ?? 0) + 1);
  return [...counts].map(([w, n]) => (n > 1 ? `${w} (${n}×)` : w)).join(", ");
}

/**
 * Command (edits the document as one undo step; selects and shows the result). Imports SVG markup as one group named
 * after the file, placed in the current layer on a new artboard of the SVG's size to the right of the existing ones.
 * Importer warnings go to the status bar. Throws when the SVG has nothing drawable.
 *
 * Args:
 *     text (string): SVG markup
 *     fileName (string)
 */
export function importSvgText(text, fileName) {
  const {nodes, width, height, warnings} = importSvg(text);
  const name = stem(fileName);
  if (!nodes.length) throw new Error(`${fileName} has nothing to import${warnings.length ? ": " + summarizeWarnings(warnings) : " (no drawable shapes)"}.`);
  const container = editor.targetContainer();
  const all = allBoardsRect();
  const board = artboard(name, Math.round(all.x + all.w + ARTBOARD_GAP), Math.round(all.y), Math.max(1, Math.ceil(width)), Math.max(1, Math.ceil(height)));
  const imported = group(nodes, {name});
  editor.edit(doc => {
    const containerWorld = mul(parentMatrix(editor.index, container), nodeMatrix(editor.index.get(container).node));
    imported.m = mul(invert(containerWorld), translate(board.x, board.y));  // the SVG's own coordinates start at the artboard's corner
    return produce(insertNodes(doc, [imported], container), draft => { draft.artboards.push(board); });
  });
  editor.select([imported.id]);
  fit({x: board.x, y: board.y, w: board.w, h: board.h});
  editor.say(warnings.length ? `Imported ${name}: ${warnings.length} feature${warnings.length === 1 ? "" : "s"} not supported: ${summarizeWarnings(warnings)}` : `Imported ${name}`, warnings.length ? "error" : "info");
}

/** Command (opens a file dialog). File > Import SVG: pick an `.svg` and add it on a new artboard. Cancelling does nothing. */
export async function importSvgFile() {
  const picked = await pickFile(SVG_TYPES);
  if (!picked) return;
  if (!isSvgName(picked.file.name)) throw new Error(`${picked.file.name} is not an .svg file.`);
  importSvgText(await picked.file.text(), picked.file.name);
}
