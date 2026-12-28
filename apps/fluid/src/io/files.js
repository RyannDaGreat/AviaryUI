/**
 * Save to and open from the user's computer: the File System Access API where it exists (Chromium over https or
 * localhost), else a download link and a file input, so it works over plain http and in every browser.
 */

/**
 * Pure function. Is this error the user closing a file picker (not a failure)?
 *
 * @param {any} error
 * @returns {boolean}
 *
 * @example isCancel(new DOMException("x", "AbortError")) // true
 * @example isCancel(new Error("disk full")) // false
 */
export function isCancel(error) {
  return error?.name === "AbortError";
}

/**
 * Command. Save a blob as a file the user names. Returns false when the user cancels the picker.
 *
 * @param {Blob} blob
 * @param {string} suggestedName - file name, e.g. "scene.pfluid"
 * @param {{description: string, accept: Object<string, string[]>}} type - picker filter, e.g. {description: "PNG image", accept: {"image/png": [".png"]}}
 * @returns {Promise<boolean>}
 */
export async function saveFile(blob, suggestedName, type) {
  if (window.showSaveFilePicker && window.isSecureContext) {
    let handle;
    try {
      handle = await window.showSaveFilePicker({suggestedName, types: [type]});
    } catch (error) {
      if (isCancel(error)) return false;
      throw error;
    }
    const stream = await handle.createWritable();
    await stream.write(blob);
    await stream.close();
    return true;
  }
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement("a"), {href: url, download: suggestedName});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);  // the download starts asynchronously; keep the URL alive until it has
  return true;
}

/**
 * Command. Let the user pick one file. Resolves null when the user cancels.
 *
 * @param {{description: string, accept: Object<string, string[]>}} type - picker filter
 * @returns {Promise<File|null>}
 */
export async function openFile(type) {
  if (window.showOpenFilePicker && window.isSecureContext) {
    try {
      const [handle] = await window.showOpenFilePicker({types: [type], multiple: false});
      return await handle.getFile();
    } catch (error) {
      if (isCancel(error)) return null;
      throw error;
    }
  }
  const accept = Object.entries(type.accept).flatMap(([mime, extensions]) => [mime, ...extensions]).join(",");
  return new Promise(resolve => {
    const input = Object.assign(document.createElement("input"), {type: "file", accept});
    input.addEventListener("change", () => resolve(input.files[0] ?? null), {once: true});
    input.addEventListener("cancel", () => resolve(null), {once: true});
    input.click();
  });
}

export const TYPES = {
  scene: {description: "Penguin Fluid scene", accept: {"application/octet-stream": [".pfluid"]}},
  preset: {description: "Penguin Fluid preset", accept: {"application/json": [".json"]}},
  image: {description: "Image", accept: {"image/*": [".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".svg"]}},
  png: {description: "PNG image", accept: {"image/png": [".png"]}},
  webm: {description: "WebM video", accept: {"video/webm": [".webm"]}},
};
