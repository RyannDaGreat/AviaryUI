/**
 * Saving to and opening from the user's computer. Uses the File System Access API where the browser has it (so Save
 * writes back to the same file), and falls back to a download link and a file input everywhere else (plain http,
 * Firefox, Safari).
 */

/**
 * Command (async). Saves a blob. With a handle from an earlier save or open, writes to that file without asking.
 *
 * Args:
 *   blob (Blob)
 *   options ({suggestedName, description, accept: {mime: [".ext"]}, handle?})
 *
 * Returns:
 *   Promise<FileSystemFileHandle|null|undefined>: the handle written; null after a download fallback (the browser took
 *   the file); undefined when the user closed the picker (nothing was saved)
 */
export async function saveFile(blob, {suggestedName, description, accept, handle}) {
  if (handle?.createWritable) return write(handle, blob);
  if (window.showSaveFilePicker) {
    let picked;
    try {
      picked = await window.showSaveFilePicker({suggestedName, types: [{description, accept}]});
    } catch (error) {
      if (error.name === "AbortError") return undefined;  // the user closed the picker
      throw error;
    }
    return write(picked, blob);
  }
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement("a"), {href: url, download: suggestedName}).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);  // the download has started long before this; the URL only holds memory
  return null;
}

/** Command (async). Writes a blob through a file handle and returns the handle. */
async function write(handle, blob) {
  const stream = await handle.createWritable();
  await stream.write(blob);
  await stream.close();
  return handle;
}

/**
 * Command (async). Asks the user for one file.
 *
 * Args:
 *   options ({description, accept: {mime: [".ext"]}})
 *
 * Returns:
 *   Promise<{file: File, handle: FileSystemFileHandle|null}|null>: null when the user cancels
 */
export async function openFile({description, accept}) {
  if (window.showOpenFilePicker) {
    let handle;
    try {
      [handle] = await window.showOpenFilePicker({types: [{description, accept}], multiple: false});
    } catch (error) {
      if (error.name === "AbortError") return null;
      throw error;
    }
    return {file: await handle.getFile(), handle};
  }
  return new Promise(resolve => {
    const input = Object.assign(document.createElement("input"), {type: "file", accept: Object.values(accept).flat().join(",")});
    input.addEventListener("change", () => resolve(input.files[0] ? {file: input.files[0], handle: null} : null));
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}
