/**
 * Saving to and loading from the user's computer. Uses the File System Access API where it exists (secure contexts in
 * Chromium) and falls back to a download link and a file input, so it also works over plain http and in every browser.
 */

/** Query. True when the File System Access pickers are available (https or localhost, Chromium). */
export const hasFilePickers = () => typeof window.showSaveFilePicker === "function" && typeof window.showOpenFilePicker === "function";

/**
 * Command. Saves data as a file: a save dialog where pickers exist, else a download. Returns false when the user cancelled.
 * @param {string} name suggested file name
 * @param {Blob|string|Uint8Array|ArrayBuffer} data
 * @param {string} mime e.g. "text/plain"
 */
export async function saveFile(name, data, mime = "application/octet-stream") {
  const blob = data instanceof Blob ? data : new Blob([data], {type: mime});
  if (hasFilePickers()) {
    const extension = name.includes(".") ? name.slice(name.lastIndexOf(".")) : "";
    let handle;
    try {
      handle = await window.showSaveFilePicker({suggestedName: name, types: extension ? [{description: name, accept: {[mime]: [extension]}}] : undefined});
    } catch (error) {
      if (error.name === "AbortError") return false;  // the user closed the dialog: not an error
      throw error;
    }
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    return true;
  }
  const link = Object.assign(document.createElement("a"), {href: URL.createObjectURL(blob), download: name});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), DOWNLOAD_REVOKE_DELAY_MS);
  return true;
}
const DOWNLOAD_REVOKE_DELAY_MS = 10_000;  // the browser reads the blob after click() returns; revoking at once cancels big downloads

/**
 * Command. Asks the user for files: an open dialog where pickers exist, else a file input. Returns [] when cancelled.
 * @param {string[]} extensions e.g. [".stl", ".obj"]
 * @param {boolean} multiple
 * @returns {Promise<File[]>}
 */
export async function openFiles(extensions, multiple = true) {
  if (hasFilePickers()) {
    try {
      const handles = await window.showOpenFilePicker({multiple, types: [{description: extensions.join(" "), accept: {"application/octet-stream": extensions}}]});
      return await Promise.all(handles.map(handle => handle.getFile()));
    } catch (error) {
      if (error.name === "AbortError") return [];  // the user closed the dialog: not an error
      throw error;
    }
  }
  return new Promise(resolve => {
    const input = Object.assign(document.createElement("input"), {type: "file", multiple, accept: extensions.join(",")});
    input.addEventListener("change", () => resolve([...input.files]));
    input.addEventListener("cancel", () => resolve([]));
    input.click();
  });
}

/** Pure function. Lower-case extension with the dot. @example extensionOf("Part.STL") // ".stl" */
export const extensionOf = name => name.includes(".") ? name.slice(name.lastIndexOf(".")).toLowerCase() : "";

/** Pure function. Name without its extension. @example stem("bracket.v2.stl") // "bracket.v2" */
export const stem = name => name.includes(".") ? name.slice(0, name.lastIndexOf(".")) : name;
