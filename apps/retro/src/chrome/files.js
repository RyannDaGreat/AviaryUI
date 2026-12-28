/*
  Files on the user's real computer. Uses the File System Access API where the browser has it (Chromium on https or
  localhost) and falls back to a download link and a file input everywhere else, so it also works over plain http.
*/

/** Query. True if the browser offers the native save and open pickers here. */
export const hasPickers = typeof window !== "undefined" && "showSaveFilePicker" in window && window.isSecureContext;

/**
 * Command. Saves text (or a Blob) to the user's computer. With a handle from an earlier save, writes there again
 * without asking. Returns the handle (null with the download fallback), or undefined if the user cancelled.
 *
 * Args:
 *   name (string): suggested file name
 *   data (string|Blob): contents
 *   type ({description, accept}): picker filter, e.g. {description: "Disk image", accept: {"application/json": [".pdisk"]}}
 *   handle (FileSystemFileHandle|null): write here without a picker
 */
export async function saveFile(name, data, type, handle = null) {
  const blob = data instanceof Blob ? data : new Blob([data], {type: Object.keys(type.accept)[0]});
  if (hasPickers) {
    try {
      handle ??= await window.showSaveFilePicker({suggestedName: name, types: [type]});
    } catch (error) {
      if (error.name === "AbortError") return undefined;  // the user closed the picker
      throw error;
    }
    const stream = await handle.createWritable();
    await stream.write(blob);
    await stream.close();
    return handle;
  }
  const link = Object.assign(document.createElement("a"), {href: URL.createObjectURL(blob), download: name});
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 0);
  return null;
}

/**
 * Command. Asks the user for a file and returns {file, handle} (handle is null with the input fallback),
 * or null if they cancelled.
 *
 * Args:
 *   type ({description, accept}): picker filter; accept's extensions also filter the fallback input
 */
export async function openFile(type) {
  if (hasPickers) {
    try {
      const [handle] = await window.showOpenFilePicker({types: [type]});
      return {file: await handle.getFile(), handle};
    } catch (error) {
      if (error.name === "AbortError") return null;
      throw error;
    }
  }
  return new Promise(resolve => {
    const input = Object.assign(document.createElement("input"), {type: "file", accept: Object.values(type.accept).flat().join(",")});
    input.addEventListener("change", () => resolve(input.files[0] ? {file: input.files[0], handle: null} : null));
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}

const IMAGE_TYPES = {png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", bmp: "image/bmp"};

/**
 * Query. Reads a File as a data URL (for pictures imported into the virtual disk). Some browsers and pickers give a
 * file with no type; then the type comes from the file name, so the picture still displays.
 *
 * Examples:
 *   await readDataUrl(new File([bytes], "a.png"))  // "data:image/png;base64,..."
 */
export function readDataUrl(file) {
  const type = file.type || IMAGE_TYPES[file.name.split(".").pop().toLowerCase()] || "";
  const typed = file.type === type ? file : new File([file], file.name, {type});
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(typed);
  });
}
