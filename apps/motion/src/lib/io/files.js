// Files on the user's computer. The File System Access API where it exists (Chromium over https or localhost): real save
// dialogs and handles that "Save" can write to again. Everywhere else: a download link to save, a hidden file input to open.
// A picker the user closes is expected control flow (AbortError): the functions resolve to null, quietly. Every other error
// propagates to the caller, which shows it.

const handles = new WeakMap();  // File -> FileSystemFileHandle, for files opened through showOpenFilePicker

/** Query. True when the browser has the File System Access save dialog. */
export const canPickSave = () => typeof window.showSaveFilePicker === "function";

/**
 * Pure function. True for the error a file picker throws when the user closes it.
 *
 * @param {Error} error
 * @returns {boolean}
 *
 * @example isPickerCancel(new DOMException("The user aborted a request.", "AbortError")) // true
 * @example isPickerCancel(new TypeError("x")) // false
 */
export const isPickerCancel = error => error?.name === "AbortError";

/**
 * Pure function. The `accept` string of an <input type=file> from File System Access picker types.
 *
 * @param {Array<{description: string, accept: Object<string, string[]>}>} types
 * @returns {string}
 *
 * @example acceptString([{description: "Video", accept: {"video/*": [".mp4", ".webm"]}}]) // "video/*,.mp4,.webm"
 */
export const acceptString = types => types.flatMap(type => Object.entries(type.accept).flatMap(([mime, extensions]) => [mime, ...extensions])).join(",");

/**
 * Command. Asks where to save a file (the save dialog), without writing yet: an export picks its file first, while the
 * click still counts as a user gesture, and writes minutes later.
 *
 * @param {{suggestedName: string, types?: Array}} options
 * @returns {Promise<{handle: FileSystemFileHandle|null, name: string}|null>} handle null = download fallback; null = cancelled
 *
 * @example await chooseSaveTarget({suggestedName: "Intro.mp4"}) // {handle: FileSystemFileHandle, name: "Intro.mp4"}
 */
export async function chooseSaveTarget({suggestedName, types = []}) {
  if (!canPickSave()) return {handle: null, name: suggestedName};
  try {
    const handle = await window.showSaveFilePicker({suggestedName, types});
    return {handle, name: handle.name};
  } catch (error) {
    if (isPickerCancel(error)) return null;
    throw error;
  }
}

/**
 * Command. Writes a blob to a target from chooseSaveTarget: into the chosen file, or as a browser download.
 *
 * @param {Blob} blob
 * @param {{handle: FileSystemFileHandle|null, name: string}} target
 * @returns {Promise<{handle: FileSystemFileHandle|null, name: string}>} The target
 */
export async function writeToTarget(blob, target) {
  if (!target.handle) { download(blob, target.name); return target; }
  const writable = await target.handle.createWritable();
  await writable.write(blob);
  await writable.close();
  return target;
}

/**
 * Command. Saves a blob: into `handle` when given (Save after the first Save as), else through the save dialog, else as a
 * download.
 *
 * @param {Blob} blob
 * @param {{suggestedName: string, types?: Array, handle?: FileSystemFileHandle|null}} options
 * @returns {Promise<{handle: FileSystemFileHandle|null, name: string}|null>} handle null = downloaded; null = cancelled
 *
 * @example await saveFile(blob, {suggestedName: "Intro.pmotion"}) // {handle: FileSystemFileHandle, name: "Intro.pmotion"}
 */
export async function saveFile(blob, {suggestedName, types = [], handle = null}) {
  const target = handle ? {handle, name: handle.name} : await chooseSaveTarget({suggestedName, types});
  return target && writeToTarget(blob, target);
}

/**
 * Command. Starts a browser download of a blob.
 *
 * @param {Blob} blob
 * @param {string} name
 */
export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement("a"), {href: url, download: name});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME);
}
const DOWNLOAD_URL_LIFETIME = 60_000;  // ms the download's object URL lives: the browser has read the bytes long before

/**
 * Command. Asks the user for files to open: the File System Access open dialog, else a hidden file input.
 *
 * @param {{types?: Array, multiple?: boolean}} options
 * @returns {Promise<File[]|null>} null when the user cancels
 *
 * @example await openFile({types: [{description: "Project", accept: {"application/zip": [".pmotion"]}}]}) // [File]
 */
export async function openFile({types = [], multiple = false} = {}) {
  if (typeof window.showOpenFilePicker !== "function") return openWithInput(acceptString(types), multiple);
  try {
    const picked = await window.showOpenFilePicker({types, multiple, excludeAcceptAllOption: false});
    return Promise.all(picked.map(async handle => {
      const file = await handle.getFile();
      handles.set(file, handle);
      return file;
    }));
  } catch (error) {
    if (isPickerCancel(error)) return null;
    throw error;
  }
}

/**
 * Query. The File System Access handle a file was opened from, or null (input fallback, drops).
 *
 * @param {File} file
 * @returns {FileSystemFileHandle|null}
 */
export const handleOf = file => handles.get(file) ?? null;

/**
 * Command. Opens files through a hidden <input type=file>. Resolves null when the dialog closes with nothing chosen
 * (the input's "cancel" event).
 *
 * @param {string} accept
 * @param {boolean} multiple
 * @returns {Promise<File[]|null>}
 */
function openWithInput(accept, multiple) {
  return new Promise(resolve => {
    const input = Object.assign(document.createElement("input"), {type: "file", accept, multiple});
    input.style.display = "none";
    const finish = files => { input.remove(); resolve(files); };
    input.addEventListener("change", () => finish(input.files.length ? [...input.files] : null));
    input.addEventListener("cancel", () => finish(null));
    document.body.append(input);
    input.click();
  });
}
