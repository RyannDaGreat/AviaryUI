// Saving to and loading from the user's computer: the File System Access API where it exists (Chromium, secure
// context), else a file input and a download link, so it works over plain http and in every browser.

export const CART_TYPES = [
  {description: "FLOE-8 PNG cart", accept: {"image/png": [".png"]}},
  {description: "FLOE-8 cart text", accept: {"text/plain": [".floe"]}},
];

/** Query. Can this browser open and save files in place (File System Access API)? */
export const hasFileSystemAccess = () => typeof window !== "undefined" && "showOpenFilePicker" in window && window.isSecureContext;

/**
 * Command. Asks the user for a file. Resolves {name, bytes, handle} or null when cancelled.
 *
 * @param {{description: string, accept: Object<string, string[]>}[]} types
 * @returns {Promise<{name: string, bytes: Uint8Array, handle: FileSystemFileHandle|null}|null>}
 */
export async function openFile(types) {
  if (hasFileSystemAccess()) {
    let handles;
    try { handles = await window.showOpenFilePicker({types, excludeAcceptAllOption: false, multiple: false}); }
    catch (error) { if (error.name === "AbortError") return null; throw error; }  // AbortError = the user closed the picker
    const file = await handles[0].getFile();
    return {name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), handle: handles[0]};
  }
  return new Promise(resolve => {
    const input = Object.assign(document.createElement("input"), {type: "file", accept: types.flatMap(type => Object.values(type.accept).flat()).join(",")});
    input.addEventListener("change", async () => {
      const file = input.files[0];
      resolve(file ? {name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), handle: null} : null);
    });
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}

/**
 * Command. Writes bytes to the user's computer: to `handle` if given (Save), else through a save picker (Save as), else as a
 * download. Resolves the handle written to (null for a download) or undefined when the user cancelled.
 *
 * @param {Uint8Array} bytes
 * @param {string} suggestedName
 * @param {string} mime
 * @param {FileSystemFileHandle|null} [handle]
 * @param {object[]} [types] - picker file types
 */
export async function saveFile(bytes, suggestedName, mime, handle = null, types = undefined) {
  if (hasFileSystemAccess()) {
    if (!handle) {
      try { handle = await window.showSaveFilePicker({suggestedName, types}); }
      catch (error) { if (error.name === "AbortError") return undefined; throw error; }  // the user closed the picker
    }
    const writable = await handle.createWritable();
    await writable.write(bytes);
    await writable.close();
    return handle;
  }
  const url = URL.createObjectURL(new Blob([bytes], {type: mime}));
  const link = Object.assign(document.createElement("a"), {href: url, download: suggestedName});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  return null;
}
