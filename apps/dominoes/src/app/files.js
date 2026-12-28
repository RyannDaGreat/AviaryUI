/**
 * Files on the user's computer. Where the File System Access API exists (a secure context in Chromium) a real save or
 * open dialog is used; everywhere else (plain http on a LAN address, Firefox, Safari) a download link and a hidden file
 * input do the same job.
 */

/** Query. True when the browser can show a native save dialog (needs https or localhost). */
export const hasNativePicker = () => typeof window.showSaveFilePicker === "function";

/**
 * Command. Saves a blob as a file the user names. Returns false when the user cancelled the dialog.
 *
 * @param {string} name - suggested file name
 * @param {Blob} blob
 * @param {{description: string, mime: string, extensions: string[]}} type
 */
export async function saveFile(name, blob, type) {
  if (hasNativePicker()) {
    try {
      const handle = await window.showSaveFilePicker({suggestedName: name, types: [{description: type.description, accept: {[type.mime]: type.extensions}}]});
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return true;
    } catch (error) {
      if (error.name === "AbortError") return false;  // the user closed the dialog: not an error
      throw error;
    }
  }
  const link = Object.assign(document.createElement("a"), {href: URL.createObjectURL(blob), download: name});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 0);
  return true;
}

/**
 * Command. Asks the user for a file. Returns the File, or null when the dialog was cancelled.
 *
 * @param {string[]} extensions - e.g. [".json"]
 * @param {string} mime - e.g. "application/json"
 */
export async function openFile(extensions, mime = "application/octet-stream") {
  if (typeof window.showOpenFilePicker === "function") {
    try {
      const [handle] = await window.showOpenFilePicker({types: [{description: "Files", accept: {[mime]: extensions}}]});
      return await handle.getFile();
    } catch (error) {
      if (error.name === "AbortError") return null;
      throw error;
    }
  }
  return new Promise(resolve => {
    const input = Object.assign(document.createElement("input"), {type: "file", accept: extensions.join(",")});
    input.addEventListener("change", () => resolve(input.files[0] ?? null));
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}

export const LAYOUT_TYPE = {description: "Domino layout", mime: "application/json", extensions: [".json"]};
export const PNG_TYPE = {description: "PNG image", mime: "image/png", extensions: [".png"]};
export const WEBM_TYPE = {description: "WebM video", mime: "video/webm", extensions: [".webm"]};
