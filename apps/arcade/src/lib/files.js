// Files on the user's computer: the File System Access API where the browser has it, else a download link and a file input.

/**
 * Command. Saves a file to the computer. Uses the save dialog when the browser has one, else a download link.
 * Resolves true when saved, false when the user cancelled the dialog. Any other failure is thrown.
 *
 * @param {string} name - suggested file name
 * @param {Blob} blob - the content
 * @param {{description: string, accept: Object}} [type] - e.g. {description: "Arcade saves", accept: {"application/json": [".json"]}}
 * @returns {Promise<boolean>}
 */
export async function saveFile(name, blob, type) {
  if (window.showSaveFilePicker) {
    try {
      const handle = await window.showSaveFilePicker({suggestedName: name, types: type ? [{description: type.description, accept: type.accept}] : undefined});
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return true;
    } catch (error) {
      if (error.name === "AbortError") return false;  // the user closed the dialog: expected
      throw error;
    }
  }
  const link = Object.assign(document.createElement("a"), {href: URL.createObjectURL(blob), download: name});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), DOWNLOAD_REVOKE_DELAY);
  return true;
}
const DOWNLOAD_REVOKE_DELAY = 10_000;  // ms: the browser must have started reading the blob before it is released

/**
 * Command. Asks the user for a file. Resolves with the File, or null if the user cancelled.
 *
 * @param {string[]} extensions - e.g. [".swf"]
 * @param {string} description - e.g. "Flash movie"
 * @returns {Promise<File|null>}
 */
export async function openFile(extensions, description) {
  if (window.showOpenFilePicker) {
    try {
      const [handle] = await window.showOpenFilePicker({types: [{description, accept: {"application/octet-stream": extensions}}], excludeAcceptAllOption: false});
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
