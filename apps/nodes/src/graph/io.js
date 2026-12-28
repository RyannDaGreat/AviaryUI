/*
  Files: save and open the graph, export PNG maps. The File System Access API is used where the page may use it (a secure
  context: https or localhost); everywhere else, such as plain http on a LAN address, a download link and a file input do the
  same job. Nothing here talks to a server.
*/
import {zipSync} from "fflate";
import {FORMAT} from "./doc.svelte.js";

export const GRAPH_EXTENSION = ".penguinnodes.json";
const GRAPH_TYPE = {description: "Penguin Nodes graph", accept: {"application/json": [".json"]}};
const PNG_TYPE = {description: "PNG image", accept: {"image/png": [".png"]}};
const ZIP_TYPE = {description: "Zip archive", accept: {"application/zip": [".zip"]}};

/** Query. Whether the File System Access pickers exist here (secure contexts of Chromium browsers only). */
export const hasFilePickers = () => typeof window.showSaveFilePicker === "function" && typeof window.showOpenFilePicker === "function";

/**
 * Pure function. A file name made safe for every file system: path and reserved characters become dashes.
 *
 * @param {string} name
 * @returns {string}
 *
 * @example safeName("Wood planks / v2") // "Wood planks - v2"
 * @example safeName("") // "untitled"
 */
export function safeName(name) {
  return name.replace(/[\\/:*?"<>|]+/g, "-").trim() || "untitled";
}

/** Command. Starts a browser download of a blob (the fallback where there is no save picker). */
export function downloadBlob(blob, name) {
  const link = Object.assign(document.createElement("a"), {href: URL.createObjectURL(blob), download: name});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 0);
}

/**
 * Command. Saves a blob: through the save picker when it exists, else as a download.
 *
 * @param {Blob} blob
 * @param {string} name - Suggested file name
 * @param {{description: string, accept: object}} type - Picker file type
 * @returns {Promise<string|null>} the name it was saved under, or null when the user cancelled the picker
 */
export async function saveBlob(blob, name, type) {
  if (!hasFilePickers()) { downloadBlob(blob, name); return name; }
  try {
    const handle = await window.showSaveFilePicker({suggestedName: name, types: [type]});
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    return handle.name;
  } catch (error) {
    if (error.name === "AbortError") return null;  // the user closed the picker: not an error
    throw error;
  }
}

/** Command. Saves the graph document as JSON. Returns the saved name, or null when cancelled. */
export function saveGraphFile(doc) {
  const json = JSON.stringify({...doc, format: FORMAT}, null, 1);
  return saveBlob(new Blob([json], {type: "application/json"}), `${safeName(doc.name)}${GRAPH_EXTENSION}`, GRAPH_TYPE);
}

/**
 * Command. Asks the user for a file: the open picker when it exists, else a file input. Resolves null when cancelled.
 *
 * @param {string[]} extensions - e.g. [".json"]
 * @returns {Promise<File|null>}
 */
export async function pickFile(extensions) {
  if (hasFilePickers()) {
    try {
      const [handle] = await window.showOpenFilePicker({types: [{description: "Penguin Nodes graph", accept: {"application/json": extensions}}]});
      return await handle.getFile();
    } catch (error) {
      if (error.name === "AbortError") return null;
      throw error;
    }
  }
  return new Promise(resolve => {
    const input = Object.assign(document.createElement("input"), {type: "file", accept: extensions.join(",")});
    input.addEventListener("change", () => resolve(input.files[0] ?? null), {once: true});
    input.addEventListener("cancel", () => resolve(null), {once: true});
    input.click();
  });
}

/** Command. Opens a graph file: returns its parsed JSON and file name, or null when cancelled. Throws a plain message for a file that is not JSON. */
export async function openGraphFile() {
  const file = await pickFile([".json"]);
  if (!file) return null;
  try {
    return {raw: JSON.parse(await file.text()), name: file.name};
  } catch (error) {
    throw new Error(`"${file.name}" is not a Penguin Nodes graph: it is not valid JSON (${error.message}).`);
  }
}

/**
 * Command. Encodes 8-bit RGBA pixels as a PNG blob.
 *
 * @param {{width: number, height: number, data: Uint8ClampedArray}} pixels - (height, width, 4) RGBA, top row first
 * @returns {Promise<Blob>}
 */
export async function encodePng({width, height, data}) {
  const canvas = Object.assign(document.createElement("canvas"), {width, height});
  canvas.getContext("2d").putImageData(new ImageData(data, width, height), 0, 0);
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("The browser could not encode the PNG (the image may be too large).")), "image/png"));
}

/**
 * Command. Saves exported maps: one PNG as itself, several as one zip (a single download works everywhere).
 *
 * @param {Array<{name: string, blob: Blob}>} files
 * @param {string} base - Name without extension, used for the zip
 * @returns {Promise<string|null>} saved name, or null when cancelled
 */
export async function saveMaps(files, base) {
  if (files.length === 1) return saveBlob(files[0].blob, files[0].name, PNG_TYPE);
  const entries = {};
  for (const file of files) entries[file.name] = new Uint8Array(await file.blob.arrayBuffer());
  const zipped = zipSync(entries, {level: 0});  // PNGs are already compressed
  return saveBlob(new Blob([zipped], {type: "application/zip"}), `${base}.zip`, ZIP_TYPE);
}
