/**
 * Save files to and open files from the user's computer: the File System Access API where it exists (Chromium over
 * https or localhost), else a download link and a file input, so it works over plain http and in every browser.
 */

/**
 * Command. Save data as a file. Resolves to the saved file name, or null when the user cancelled the save dialog.
 *
 * Args:
 *     name (string): Suggested file name ("receipt-A1B2.html")
 *     data (string|Blob): Contents
 *     type (string): MIME type ("text/html")
 *     description (string): File type name for the save dialog ("Receipt")
 *
 * Examples:
 *     await saveFile("catalogue.json", "{…}", "application/json", "Catalogue")  // "catalogue.json"
 */
export async function saveFile(name, data, type, description) {
  const blob = data instanceof Blob ? data : new Blob([data], {type});
  if (window.showSaveFilePicker) {
    const extension = name.slice(name.lastIndexOf("."));
    let handle;
    try { handle = await window.showSaveFilePicker({suggestedName: name, types: [{description, accept: {[type]: [extension]}}]}); }
    catch (error) { if (error.name === "AbortError") return null; throw error; }  // AbortError: the user closed the dialog
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    return handle.name;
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
 * Command. Let the user pick one file. Resolves to the File, or null when they cancelled.
 *
 * Args:
 *     accept (Object<string, string[]>): MIME type -> extensions ({"application/json": [".json"]})
 *     description (string): File type name for the open dialog
 *
 * Examples:
 *     await openFile({"application/json": [".json"]}, "Catalogue")  // File {name: "catalogue.json", …}
 */
export async function openFile(accept, description) {
  if (window.showOpenFilePicker) {
    try { const [handle] = await window.showOpenFilePicker({types: [{description, accept}], multiple: false}); return await handle.getFile(); }
    catch (error) { if (error.name === "AbortError") return null; throw error; }  // AbortError: the user closed the dialog
  }
  return new Promise(resolve => {
    const input = Object.assign(document.createElement("input"), {type: "file", accept: Object.entries(accept).flatMap(([mime, exts]) => [mime, ...exts]).join(",")});
    input.addEventListener("change", () => resolve(input.files[0] ?? null));
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}

/**
 * Command. Let the user pick image files (several at once). Resolves to an array of Files (empty when cancelled).
 */
export async function openImages() {
  const accept = {"image/*": [".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".avif"]};
  if (window.showOpenFilePicker) {
    try { return await Promise.all((await window.showOpenFilePicker({types: [{description: "Images", accept}], multiple: true})).map(handle => handle.getFile())); }
    catch (error) { if (error.name === "AbortError") return []; throw error; }  // AbortError: the user closed the dialog
  }
  return new Promise(resolve => {
    const input = Object.assign(document.createElement("input"), {type: "file", accept: "image/*", multiple: true});
    input.addEventListener("change", () => resolve([...input.files]));
    input.addEventListener("cancel", () => resolve([]));
    input.click();
  });
}

/**
 * Query (reads the file). A File's contents as a data: URL.
 */
export function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
