/**
 * Save to and load from the user's computer: the File System Access API where the browser has it (a real Save dialog,
 * and Save writes back to the same file), else a download link and a file input, so it works over plain http too.
 */

/**
 * Query. True when the browser can show native open and save dialogs (secure context and a supporting browser).
 *
 * @example hasFilePicker() // true in Chromium over https or localhost
 */
export function hasFilePicker() {
  return typeof window.showSaveFilePicker === "function" && window.isSecureContext;
}

/**
 * Command. Saves a Blob: through a native Save dialog (reusing `handle` when given) or as a download.
 * Resolves to the file handle used (null for a download), or undefined when the user cancelled the dialog.
 *
 * @param {Blob} blob - Contents
 * @param {string} name - Suggested file name
 * @param {{description: string, accept: object}} type - Picker filter, e.g. {description: "PNG image", accept: {"image/png": [".png"]}}
 * @param {FileSystemFileHandle|null} handle - Write back to this file instead of asking
 */
export async function saveBlob(blob, name, type, handle = null) {
  if (!hasFilePicker()) { download(blob, name); return null; }
  let target = handle;
  if (!target) {
    try { target = await window.showSaveFilePicker({suggestedName: name, types: [type]}); }
    catch (error) { if (error.name === "AbortError") return undefined; throw error; }  // the user closed the dialog: not a failure
  }
  const stream = await target.createWritable();
  await stream.write(blob);
  await stream.close();
  return target;
}

/**
 * Command. Starts a browser download of a Blob.
 *
 * @example download(new Blob(["hi"]), "hi.txt") // the browser saves hi.txt
 */
export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement("a"), {href: url, download: name});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);  // after the click has started the download
}

/**
 * Command. Asks the user for a file (native Open dialog, else a hidden file input) and resolves to
 * {file, handle} (handle null without the API), or null when they cancelled.
 *
 * @param {{description: string, accept: object}} type - Picker filter
 */
export async function openFile(type) {
  if (hasFilePicker()) {
    try {
      const [handle] = await window.showOpenFilePicker({types: [type]});
      return {file: await handle.getFile(), handle};
    } catch (error) { if (error.name === "AbortError") return null; throw error; }
  }
  return new Promise(resolve => {
    const input = Object.assign(document.createElement("input"), {type: "file", accept: Object.values(type.accept).flat().join(",")});
    input.addEventListener("change", () => resolve(input.files[0] ? {file: input.files[0], handle: null} : null));
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}
