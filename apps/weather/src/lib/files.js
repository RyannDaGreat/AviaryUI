/**
 * Save to and open from the user's computer. Uses the File System Access API where it exists (a real Save dialog), and
 * falls back to a download link and a file input, so it works over plain http and in every browser.
 */

/**
 * Command. Saves text to a file the user picks (or downloads it). Resolves false when the user cancels the dialog.
 *
 * @param {string} text - File contents
 * @param {string} name - Suggested file name
 * @param {string} mime - MIME type, e.g. "application/json"
 * @param {string} extension - e.g. ".json"
 * @returns {Promise<boolean>} true when saved
 *
 * @example // await saveText('{"a":1}', "oslo.json", "application/json", ".json") // true
 */
export async function saveText(text, name, mime, extension) {
  if (window.showSaveFilePicker) {
    let handle;
    try {
      handle = await window.showSaveFilePicker({suggestedName: name, types: [{description: extension.slice(1).toUpperCase(), accept: {[mime]: [extension]}}]});
    } catch (error) {
      if (error.name === "AbortError") return false;  // the user closed the dialog
      throw error;
    }
    const writable = await handle.createWritable();
    await writable.write(text);
    await writable.close();
    return true;
  }
  const url = URL.createObjectURL(new Blob([text], {type: mime}));
  const link = Object.assign(document.createElement("a"), {href: url, download: name});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);  // after the click has started the download
  return true;
}

/**
 * Command. Asks the user for a file and reads it as text. Resolves null when the user cancels.
 *
 * @param {string} accept - Accepted extensions, e.g. ".json,.csv"
 * @returns {Promise<{name: string, text: string}|null>}
 *
 * @example // await openText(".json") // {name: "oslo.json", text: "{...}"}
 */
export async function openText(accept) {
  if (window.showOpenFilePicker) {
    let handle;
    try {
      [handle] = await window.showOpenFilePicker({types: [{description: "Forecast", accept: {"application/json": accept.split(",")}}]});
    } catch (error) {
      if (error.name === "AbortError") return null;  // the user closed the dialog
      throw error;
    }
    const file = await handle.getFile();
    return {name: file.name, text: await file.text()};
  }
  const input = Object.assign(document.createElement("input"), {type: "file", accept});
  return new Promise(resolve => {
    input.addEventListener("change", async () => {
      const file = input.files[0];
      resolve(file ? {name: file.name, text: await file.text()} : null);
    });
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}

/**
 * Pure function. A file-name-safe slug.
 *
 * @param {string} text
 * @returns {string}
 *
 * @example slug("Tromsø, Troms, Norway") // "tromsø-troms-norway"
 * @example slug("  Fort Myers!! ")        // "fort-myers"
 */
export function slug(text) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
}
