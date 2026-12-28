/**
 * Saving and opening files on the user's computer. Uses the File System Access API where the browser has it
 * (a secure context in Chromium), and otherwise a download link and a file input, so it works over plain http
 * and in every browser.
 */

/**
 * Query. Whether the save picker exists in this page.
 *
 * @returns {boolean}
 */
export const hasPicker = () => typeof window.showSaveFilePicker === "function" && window.isSecureContext;

/**
 * Command. Starts a download of a blob through a temporary link.
 *
 * @param {string} name - File name
 * @param {Blob} blob - Content
 */
function download(name, blob) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement("a"), {href: url, download: name});
  document.body.append(link);
  link.click();
  link.remove();
  const REVOKE_DELAY_MS = 10000;  // the browser reads the blob asynchronously; revoking at once can cancel the download
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}

/**
 * Command. Saves a blob. Shows the save dialog where the browser has one, else downloads.
 *
 * @param {string} name - Suggested file name
 * @param {Blob} blob - Content
 * @param {{description: string, accept: Object<string, string[]>}} type - File type for the dialog, e.g. {description: "Scene", accept: {"application/json": [".json"]}}
 * @returns {Promise<boolean>} false when the user closed the dialog without saving
 */
export async function saveBlob(name, blob, type) {
  if (!hasPicker()) { download(name, blob); return true; }
  let handle;
  try {
    handle = await window.showSaveFilePicker({suggestedName: name, types: [type]});
  } catch (error) {
    if (error.name === "AbortError") return false;  // the user closed the dialog: not an error
    throw error;
  }
  const writable = await handle.createWritable();
  await writable.write(blob);
  await writable.close();
  return true;
}

/**
 * Command. Asks the user for a file and reads it as text. Returns null when they close the dialog.
 *
 * @param {string} accept - Comma list for the input, e.g. ".json"
 * @returns {Promise<{name: string, text: string}|null>}
 */
export function openText(accept) {
  return new Promise((resolve, reject) => {
    const input = Object.assign(document.createElement("input"), {type: "file", accept});
    input.addEventListener("change", async () => {
      const file = input.files[0];
      if (!file) { resolve(null); return; }
      try { resolve({name: file.name, text: await file.text()}); } catch (error) { reject(error); }
    });
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}
