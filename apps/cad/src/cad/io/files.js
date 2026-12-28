/**
 * Open and save files on the user's computer. Uses the File System Access API (showOpenFilePicker /
 * showSaveFilePicker) where the browser has it (Chromium, secure contexts only), else a hidden file input to open and
 * a download link to save, so it works over plain http and in every browser.
 *
 * The user cancelling a picker returns null: that is not an error. Every other failure throws.
 *
 * accept is the File System Access form, a map from MIME type to extensions: {"application/json": [".json"]}.
 */

const DOWNLOAD_URL_LIFETIME_MS = 60_000;  // revoking a blob URL at once can cancel the download in some browsers

/**
 * Query. Whether the File System Access pickers exist in this browser and context.
 *
 * @returns {boolean}
 */
export function hasFileSystemAccess() {
  return typeof window.showOpenFilePicker === "function" && typeof window.showSaveFilePicker === "function";
}

/**
 * Pure function. The picker "types" option from a description and accept map; none when accept is missing.
 *
 * @param {string} [description]
 * @param {Object<string, string[]>} [accept]
 * @returns {Object[] | undefined}
 *
 * @example pickerTypes("Project", {"application/json": [".json"]}) // [{description: "Project", accept: {"application/json": [".json"]}}]
 * @example pickerTypes("Anything") // undefined
 */
export function pickerTypes(description, accept) {
  return accept ? [{description, accept}] : undefined;
}

/**
 * Pure function. The accept attribute of an <input type=file> from an accept map: the MIME types and extensions.
 *
 * @param {Object<string, string[]>} [accept]
 * @returns {string}
 *
 * @example inputAccept({"application/json": [".json"], "model/stl": [".stl"]}) // "application/json,.json,model/stl,.stl"
 * @example inputAccept() // ""
 */
export function inputAccept(accept) {
  return Object.entries(accept ?? {}).flatMap(([mime, extensions]) => [mime, ...extensions]).join(",");
}

/**
 * Pure function. Whether an error is the user cancelling a File System Access picker.
 *
 * @param {any} error
 * @returns {boolean}
 *
 * @example isCancel(new DOMException("The user aborted a request.", "AbortError")) // true
 * @example isCancel(new TypeError("x")) // false
 */
export function isCancel(error) {
  return error instanceof DOMException && error.name === "AbortError";
}

/**
 * Query. Reads a File as text or as an ArrayBuffer.
 *
 * @param {File} file
 * @param {boolean} binary
 * @returns {Promise<{name: string, text?: string, buffer?: ArrayBuffer}>}
 */
async function readFile(file, binary) {
  return binary ? {name: file.name, buffer: await file.arrayBuffer()} : {name: file.name, text: await file.text()};
}

/**
 * Command (shows a picker, waits for the user). Lets the user choose one file through a hidden <input type=file>.
 * Resolves null when the user cancels (the input's "cancel" event).
 *
 * @param {string} accept - The input's accept attribute
 * @returns {Promise<File | null>}
 */
function pickWithInput(accept) {
  return new Promise(resolve => {
    const input = Object.assign(document.createElement("input"), {type: "file", accept, hidden: true});
    const finish = file => { input.remove(); resolve(file); };
    input.addEventListener("change", () => finish(input.files[0] ?? null), {once: true});
    input.addEventListener("cancel", () => finish(null), {once: true});
    document.body.append(input);  // Safari only opens the picker of an input that is in the document
    input.click();
  });
}

/**
 * Command (shows a file picker). Opens one file the user chooses.
 *
 * @param {{description?: string, accept?: Object<string, string[]>, binary?: boolean}} [options]
 *   binary: read an ArrayBuffer (buffer) instead of text
 * @returns {Promise<{name: string, text?: string, buffer?: ArrayBuffer, handle: FileSystemFileHandle | null} | null>}
 *   null when the user cancels; handle is null in the fallback (no File System Access)
 */
export async function openFile({description, accept, binary = false} = {}) {
  if (!hasFileSystemAccess()) {
    const file = await pickWithInput(inputAccept(accept));
    return file && {...await readFile(file, binary), handle: null};
  }
  let handle;
  try {
    [handle] = await window.showOpenFilePicker({types: pickerTypes(description, accept), multiple: false});
  } catch (error) {
    if (isCancel(error)) return null;
    throw error;
  }
  return {...await readFile(await handle.getFile(), binary), handle};
}

/**
 * Command (writes the file). Writes a blob through a File System Access handle, asking for write permission first
 * when the browser has not granted it yet (a handle kept from an earlier Save As).
 *
 * @param {FileSystemFileHandle} handle
 * @param {Blob} blob
 * @returns {Promise<void>}
 */
async function writeHandle(handle, blob) {
  const mode = {mode: "readwrite"};
  if ((await handle.queryPermission(mode)) !== "granted" && (await handle.requestPermission(mode)) !== "granted") {
    throw new Error(`Permission to write "${handle.name}" was denied`);
  }
  const writable = await handle.createWritable();
  await writable.write(blob);
  await writable.close();
}

/**
 * Command (starts a browser download). Saves a blob with a temporary download link.
 *
 * @param {Blob} blob
 * @param {string} name - File name to suggest
 */
function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement("a"), {href: url, download: name, hidden: true});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME_MS);
}

/**
 * Command (shows a save picker or downloads, then writes). Saves a blob to the user's computer.
 * With handle (from an earlier save or open) it rewrites that file in place without a picker (Save after Save As).
 * In the fallback it downloads under suggestedName; a download cannot report cancel, so it returns {handle: null}.
 *
 * @param {{suggestedName: string, blob: Blob, description?: string, accept?: Object<string, string[]>,
 *          handle?: FileSystemFileHandle | null}} options
 * @returns {Promise<{handle: FileSystemFileHandle | null, name: string} | null>} null when the user cancels
 */
export async function saveFile({suggestedName, blob, description, accept, handle = null}) {
  if (handle) {
    await writeHandle(handle, blob);
    return {handle, name: handle.name};
  }
  if (!hasFileSystemAccess()) {
    download(blob, suggestedName);
    return {handle: null, name: suggestedName};
  }
  let picked;
  try {
    picked = await window.showSaveFilePicker({suggestedName, types: pickerTypes(description, accept)});
  } catch (error) {
    if (isCancel(error)) return null;
    throw error;
  }
  await writeHandle(picked, blob);
  return {handle: picked, name: picked.name};
}
