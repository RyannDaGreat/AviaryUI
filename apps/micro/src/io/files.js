/**
 * Saving and loading files on the user's computer. Uses the File System Access API where it exists (Chromium over https or
 * localhost); everywhere else (plain http on a LAN address, Firefox, Safari) it falls back to a download link and a file input,
 * which work in every browser.
 */

/** Query. Whether the File System Access API is available here (it needs a secure context). */
export const hasFilePicker = () => typeof window.showSaveFilePicker === "function";

/**
 * Command. Saves text or bytes as a file. Resolves with the saved file name, or null when the user cancelled the picker.
 *
 * @param {{name: string, data: string | Uint8Array, mime?: string, description?: string}} file
 * @returns {Promise<string | null>}
 */
export async function saveFile({name, data, mime = "text/plain", description = "File"}) {
  const extension = name.includes(".") ? name.slice(name.lastIndexOf(".")) : "";
  if (hasFilePicker()) {
    let handle;
    try {
      handle = await window.showSaveFilePicker({suggestedName: name, types: extension ? [{description, accept: {[mime]: [extension]}}] : undefined});
    } catch (error) {
      if (error.name === "AbortError") return null;  // the user closed the picker: not a failure
      throw error;
    }
    const writable = await handle.createWritable();
    await writable.write(data);
    await writable.close();
    return handle.name;
  }
  const url = URL.createObjectURL(new Blob([data], {type: mime}));
  const link = Object.assign(document.createElement("a"), {href: url, download: name});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url));
  return name;
}

/**
 * Command. Lets the user pick files and reads them as text. Resolves with [{name, text}] (empty when cancelled).
 *
 * @param {{accept: string[], multiple?: boolean, description?: string}} options - accept: extensions like [".ino", ".h"]
 * @returns {Promise<{name: string, text: string}[]>}
 */
export async function openTextFiles({accept, multiple = true, description = "Files"}) {
  if (typeof window.showOpenFilePicker === "function") {
    let handles;
    try {
      handles = await window.showOpenFilePicker({multiple, types: [{description, accept: {"*/*": accept}}]});
    } catch (error) {
      if (error.name === "AbortError") return [];
      throw error;
    }
    return Promise.all(handles.map(async handle => ({name: handle.name, text: await (await handle.getFile()).text()})));
  }
  return new Promise(resolve => {
    const input = Object.assign(document.createElement("input"), {type: "file", multiple, accept: accept.join(",")});
    input.addEventListener("change", async () => resolve(await Promise.all([...input.files].map(async file => ({name: file.name, text: await file.text()})))));
    input.addEventListener("cancel", () => resolve([]));
    input.click();
  });
}
