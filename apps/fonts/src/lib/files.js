/**
 * Save to and load from the user's computer. Uses the File System Access API where it exists (https, localhost, Chromium);
 * otherwise a download link and a file input, so it also works over plain http and in every browser.
 */

/** Query. True when the File System Access pickers exist (they need a secure context). */
export const hasPickers = () => typeof window.showSaveFilePicker === "function" && window.isSecureContext;

/** Pure function. Is this the error a cancelled picker throws? */
const isCancel = error => error?.name === "AbortError";

/**
 * Command. Saves data as a file: a save dialog where available, else a download.
 * @param {Blob|ArrayBuffer|Uint8Array|string} data - Contents
 * @param {string} name - Suggested file name, e.g. "MyFont.otf"
 * @param {string} [mime] - MIME type, e.g. "font/otf"
 * @returns {Promise<string|null>} The saved name, or null if the user cancelled the dialog
 */
export async function saveFile(data, name, mime = "application/octet-stream") {
  const blob = data instanceof Blob ? data : new Blob([data], {type: mime});
  const extension = name.includes(".") ? `.${name.split(".").pop()}` : "";
  if (hasPickers()) {
    try {
      const handle = await window.showSaveFilePicker({suggestedName: name, types: extension ? [{description: extension.slice(1).toUpperCase(), accept: {[blob.type || mime]: [extension]}}] : undefined});
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return handle.name;
    } catch (error) {
      if (isCancel(error)) return null;
      throw error;
    }
  }
  const link = Object.assign(document.createElement("a"), {href: URL.createObjectURL(blob), download: name});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 0);
  return name;
}

/**
 * Command. Asks the user for a file: an open dialog where available, else a file input. Must be called from a user action.
 * @param {string[]} extensions - Accepted extensions, e.g. [".ttf", ".otf"]
 * @param {string} description - Text for the dialog, e.g. "Fonts"
 * @returns {Promise<File|null>} The file, or null if cancelled
 */
export async function openFile(extensions, description) {
  if (hasPickers() && typeof window.showOpenFilePicker === "function") {
    try {
      const [handle] = await window.showOpenFilePicker({types: [{description, accept: {"application/octet-stream": extensions}}]});
      return await handle.getFile();
    } catch (error) {
      if (isCancel(error)) return null;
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
