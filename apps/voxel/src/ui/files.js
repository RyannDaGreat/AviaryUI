/**
 * Files: save and open JSON with the File System Access API when the page may use it (secure context), else a download
 * and a file input, which work on plain http too.
 */

/**
 * Command. Saves text as a file. Returns the file name used, or null when the user cancelled the picker.
 *
 * @param {string} text
 * @param {string} suggestedName
 * @param {{picker?: boolean}} [opts] - picker false: always the download (a picker needs a click, and an automatic save has none)
 * @returns {Promise<string|null>}
 */
export async function saveText(text, suggestedName, {picker = true} = {}) {
  if (picker && window.showSaveFilePicker) {
    let handle;
    try { handle = await window.showSaveFilePicker({suggestedName, types: [{description: "Penguin Voxel world", accept: {"application/json": [".json"]}}]}); }
    catch (err) { if (err.name === "AbortError") return null; throw err; }
    const w = await handle.createWritable();
    await w.write(text); await w.close();
    return handle.name;
  }
  const url = URL.createObjectURL(new Blob([text], {type: "application/json"}));
  const a = Object.assign(document.createElement("a"), {href: url, download: suggestedName});
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return suggestedName;
}

/**
 * Command. Lets the user pick a JSON file and returns its text, or null when cancelled.
 *
 * @returns {Promise<string|null>}
 */
export async function openText() {
  if (window.showOpenFilePicker) {
    let handles;
    try { handles = await window.showOpenFilePicker({types: [{description: "Penguin Voxel world", accept: {"application/json": [".json"]}}]}); }
    catch (err) { if (err.name === "AbortError") return null; throw err; }
    return (await handles[0].getFile()).text();
  }
  return new Promise(resolve => {
    const input = Object.assign(document.createElement("input"), {type: "file", accept: ".json,application/json"});
    input.onchange = async () => resolve(input.files[0] ? input.files[0].text() : null);
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}

/**
 * Command. Gives the player a file by download (the same on every browser and on plain http). Used for the zip of a world.
 *
 * @param {Uint8Array} bytes
 * @param {string} fileName
 * @param {string} type - media type
 */
export function downloadBytes(bytes, fileName, type) {
  const url = URL.createObjectURL(new Blob([bytes], {type}));
  const a = Object.assign(document.createElement("a"), {href: url, download: fileName});
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/**
 * Command. Lets the user pick a file and returns its bytes, or null when cancelled. A file input: it works on every browser, on plain http too.
 *
 * @param {string} accept - the input's accept list, e.g. ".zip,.json"
 * @returns {Promise<Uint8Array|null>}
 */
export function openBytes(accept) {
  return new Promise((resolve, reject) => {
    const input = Object.assign(document.createElement("input"), {type: "file", accept});
    input.onchange = () => input.files[0] ? input.files[0].arrayBuffer().then(b => resolve(new Uint8Array(b)), reject) : resolve(null);
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}
