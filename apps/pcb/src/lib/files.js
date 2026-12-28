/**
 * Files on the user's computer. Uses the File System Access API where the browser offers it (it needs https or localhost),
 * otherwise a download link to save and a hidden file input to open, so it works over plain http in every browser.
 */

/** Pure function. Whether the browser can show native save and open dialogs here. @example canUsePicker() // false over plain http */
export const canUsePicker = () => typeof window !== "undefined" && window.isSecureContext && "showSaveFilePicker" in window;

/**
 * Command. Save data to a file the user picks (or a download).
 * @param {string} name suggested file name
 * @param {string|Uint8Array|Blob} data
 * @param {string} mime e.g. "application/json"
 * @returns {Promise<string|null>} the name saved, or null when the user cancelled
 */
export async function saveFile(name, data, mime = "application/octet-stream") {
  const blob = data instanceof Blob ? data : new Blob([data], {type: mime});
  if (canUsePicker()) {
    const ext = name.includes(".") ? name.slice(name.lastIndexOf(".")) : "";
    try {
      const handle = await window.showSaveFilePicker({suggestedName: name, types: ext ? [{description: ext.slice(1).toUpperCase() + " file", accept: {[mime]: [ext]}}] : undefined});
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return handle.name;
    } catch (error) {
      if (error.name === "AbortError") return null;  // the user closed the dialog: not an error
      throw error;
    }
  }
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement("a"), {href: url, download: name});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  return name;
}

/**
 * Command. Let the user pick a file and read it.
 * @param {string} accept e.g. ".json,.pcbproj"
 * @param {'text'|'buffer'} as how to read it
 * @returns {Promise<{name: string, data: string|ArrayBuffer}|null>} null when the user cancelled
 */
export async function openFile(accept, as = "text") {
  const read = file => file[as === "text" ? "text" : "arrayBuffer"]();
  if (canUsePicker() && "showOpenFilePicker" in window) {
    try {
      const [handle] = await window.showOpenFilePicker({types: [{description: "Project files", accept: {"application/octet-stream": accept.split(",")}}], multiple: false});
      const file = await handle.getFile();
      return {name: file.name, data: await read(file)};
    } catch (error) {
      if (error.name === "AbortError") return null;
      throw error;
    }
  }
  return new Promise((resolve, reject) => {
    const input = Object.assign(document.createElement("input"), {type: "file", accept});
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      try { resolve({name: file.name, data: await read(file)}); } catch (error) { reject(error); }
    });
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}
