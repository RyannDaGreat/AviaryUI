/**
 * Files on the user's computer. Uses the File System Access API where the browser has it (Chromium on https or localhost);
 * otherwise a download link for saving and a hidden file input for opening. Plain http on a LAN address is not a secure context,
 * so there `showSaveFilePicker` is missing and the fallback path runs.
 */

/** Query. Does this browser offer the File System Access pickers here? */
export const hasFilePickers = () => typeof window.showSaveFilePicker === "function" && typeof window.showOpenFilePicker === "function";

/**
 * Command. Save bytes to a file the user chooses (or downloads it). Returns the file name used, or null when the user cancelled the picker.
 *
 * @param {Uint8Array} bytes
 * @param {{suggestedName: string, description: string, extension: string}} o extension includes the dot, e.g. ".pbw"
 */
export async function saveBytes(bytes, {suggestedName, description, extension}) {
  if (hasFilePickers()) {
    let handle;
    try {
      handle = await window.showSaveFilePicker({suggestedName, types: [{description, accept: {"application/octet-stream": [extension]}}]});
    } catch (e) {
      if (e.name === "AbortError") return null;  // the user closed the picker: not an error
      throw e;
    }
    const writable = await handle.createWritable();
    await writable.write(bytes);
    await writable.close();
    return handle.name;
  }
  const url = URL.createObjectURL(new Blob([bytes], {type: "application/octet-stream"}));
  const link = Object.assign(document.createElement("a"), {href: url, download: suggestedName});
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return suggestedName;
}

/**
 * Command. Let the user choose a file and read it. Returns {name, bytes} or null when the user cancelled.
 *
 * @param {{description: string, extension: string}} o
 */
export async function openBytes({description, extension}) {
  if (hasFilePickers()) {
    let handles;
    try {
      handles = await window.showOpenFilePicker({types: [{description, accept: {"application/octet-stream": [extension]}}]});
    } catch (e) {
      if (e.name === "AbortError") return null;
      throw e;
    }
    const file = await handles[0].getFile();
    return {name: file.name, bytes: new Uint8Array(await file.arrayBuffer())};
  }
  return new Promise(resolve => {
    const input = Object.assign(document.createElement("input"), {type: "file", accept: extension});
    input.addEventListener("change", async () => {
      const file = input.files[0];
      resolve(file ? {name: file.name, bytes: new Uint8Array(await file.arrayBuffer())} : null);
    });
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}
