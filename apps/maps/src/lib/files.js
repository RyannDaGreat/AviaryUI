/*
  Files on the user's computer. Where the File System Access API exists (https or localhost, Chromium) the browser's own save and open
  dialogs are used, and "Save" writes back to the same file. Everywhere else (plain http on a LAN address, Firefox, Safari) a save is a
  download and an open is a file chooser, so the app works the same on every address.
*/

/** Pure function. Whether the browser can show its own save and open dialogs here. */
export const hasFileDialogs = () => typeof window.showSaveFilePicker === "function" && window.isSecureContext;

/**
 * Pure function. Whether an error is the user closing a file dialog (not a failure).
 * @param {Error} error
 * @returns {boolean}
 * @example isCancel({name: "AbortError"}) // true
 */
export const isCancel = error => error?.name === "AbortError";

/**
 * Command. Starts a download of a Blob in the browser.
 * @param {string} fileName
 * @param {Blob} blob
 */
export function download(fileName, blob) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 0);
}

/**
 * Command. Saves data to a file: a file dialog where available (or the given handle, to overwrite in place), else a download.
 * @param {object} options
 * @param {string} options.fileName suggested name
 * @param {string} options.mime MIME type
 * @param {string} options.extension with the dot, e.g. ".penguinmap.json"
 * @param {string} options.description shown in the dialog
 * @param {Blob|string} options.data
 * @param {FileSystemFileHandle|null} [options.handle] a file chosen earlier: written without asking
 * @returns {Promise<{name: string, handle: FileSystemFileHandle|null}|null>} what was written, or null if the user cancelled
 */
export async function saveFile({fileName, mime, extension, description, data, handle = null}) {
  const blob = data instanceof Blob ? data : new Blob([data], {type: mime});
  if (!hasFileDialogs()) {
    download(fileName, blob);
    return {name: fileName, handle: null};
  }
  try {
    const target = handle ?? await window.showSaveFilePicker({suggestedName: fileName, types: [{description, accept: {[mime]: [extension]}}]});
    const writable = await target.createWritable();
    await writable.write(blob);
    await writable.close();
    return {name: target.name, handle: target};
  } catch (error) {
    if (isCancel(error)) return null;
    throw error;
  }
}

/**
 * Command. Lets the user choose files and reads them as text.
 * @param {object} options
 * @param {string} options.accept comma-separated extensions, e.g. ".gpx,.kml"
 * @param {boolean} [options.multiple]
 * @returns {Promise<{name: string, text: string, handle: FileSystemFileHandle|null}[]>} empty if the user cancelled
 */
export async function openFiles({accept, multiple = false}) {
  if (hasFileDialogs()) {
    try {
      const handles = await window.showOpenFilePicker({multiple, excludeAcceptAllOption: false, types: [{description: "Map files", accept: {"application/octet-stream": accept.split(",")}}]});
      return await Promise.all(handles.map(async handle => ({name: handle.name, text: await (await handle.getFile()).text(), handle})));
    } catch (error) {
      if (isCancel(error)) return [];
      throw error;
    }
  }
  const files = await chooseWithInput(accept, multiple);
  return Promise.all(files.map(async file => ({name: file.name, text: await file.text(), handle: null})));
}

/** Command. The classic file chooser: a hidden input, clicked from the user's gesture. Resolves with no files if cancelled. */
function chooseWithInput(accept, multiple) {
  return new Promise(resolve => {
    const input = document.createElement("input");
    Object.assign(input, {type: "file", accept, multiple});
    input.addEventListener("change", () => resolve([...input.files]));
    input.addEventListener("cancel", () => resolve([]));
    input.click();
  });
}
