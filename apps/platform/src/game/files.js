/* Save to and load from the user's computer. The File System Access API where it exists (Chromium: real Save and
   Open dialogs, saving back to the same file); elsewhere a download link and a hidden file input, so it works in
   every browser and over plain http. */

const FILE_TYPES = {
  level: {description: "Penguin Platformer level", accept: {"application/json": [".pplevel.json", ".json"]}},
  pack: {description: "Penguin Platformer level pack", accept: {"application/json": [".pppack.json", ".json"]}},
};

/**
 * Query. Whether the browser can show real file dialogs.
 *
 * @returns {boolean}
 */
export function hasFilePicker() {
  return typeof window.showSaveFilePicker === "function" && window.isSecureContext;
}

/**
 * Pure function. A safe file name from a level or pack name.
 *
 * @example fileNameFor("Icy Climb #2", "level") // "icy-climb-2.pplevel.json"
 * @example fileNameFor("", "pack") // "untitled.pppack.json"
 */
export function fileNameFor(name, kind) {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "untitled";
  return `${base}.${kind === "pack" ? "pppack" : "pplevel"}.json`;
}

/**
 * Command. Saves JSON text. With a handle (from an earlier save or open) writes back to that file without a dialog.
 * Returns the handle to reuse (null in the download fallback), or undefined if the user cancelled.
 *
 * @param {string} text
 * @param {string} suggestedName
 * @param {"level"|"pack"} kind
 * @param {FileSystemFileHandle|null} handle
 * @returns {Promise<FileSystemFileHandle|null|undefined>}
 */
export async function saveText(text, suggestedName, kind, handle = null) {
  if (!hasFilePicker()) {
    const url = URL.createObjectURL(new Blob([text], {type: "application/json"}));
    const link = Object.assign(document.createElement("a"), {href: url, download: suggestedName});
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);  // the download has started by then
    return null;
  }
  let target = handle;
  if (!target) {
    try { target = await window.showSaveFilePicker({suggestedName, types: [FILE_TYPES[kind]]}); }
    catch (error) { if (error.name === "AbortError") return undefined; throw error; }  // AbortError: the user closed the dialog
  }
  const writable = await target.createWritable();
  await writable.write(text);
  await writable.close();
  return target;
}

/**
 * Command. Asks the user for a file and reads it as text. Resolves to {text, name, handle} or null if cancelled.
 *
 * @param {"level"|"pack"|"any"} kind
 * @returns {Promise<{text: string, name: string, handle: FileSystemFileHandle|null}|null>}
 */
export async function openText(kind = "any") {
  if (hasFilePicker()) {
    let handles;
    const types = kind === "any" ? [FILE_TYPES.level, FILE_TYPES.pack] : [FILE_TYPES[kind]];
    try { handles = await window.showOpenFilePicker({types, multiple: false}); }
    catch (error) { if (error.name === "AbortError") return null; throw error; }  // the user closed the dialog
    const file = await handles[0].getFile();
    return {text: await file.text(), name: file.name, handle: handles[0]};
  }
  return new Promise(resolve => {
    const input = Object.assign(document.createElement("input"), {type: "file", accept: ".json,application/json"});
    input.addEventListener("change", async () => {
      const file = input.files[0];
      resolve(file ? {text: await file.text(), name: file.name, handle: null} : null);
    });
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}
