/**
 * Save to and open from the user's computer: the File System Access API where it exists (Chromium over https or
 * localhost), else a download link and a file input, so it works over plain http and in every browser.
 */

const hasPickers = () => typeof window.showSaveFilePicker === "function" && window.isSecureContext;

/**
 * Query. Whether an error is the user closing a file picker (not a failure to report).
 *
 * @example isCancel(new DOMException("", "AbortError")) // true
 */
export function isCancel(error) { return error?.name === "AbortError"; }

/**
 * Command. Save a Blob. With pickers, `handle` (from an earlier save or open) is written again without asking.
 *
 * Args:
 *     blob (Blob): contents
 *     name (string): suggested file name
 *     types ({description: string, accept: object}[]): picker filters
 *     handle (FileSystemFileHandle|null): file to overwrite
 *
 * Returns:
 *     Promise<FileSystemFileHandle|null>: the file written (null after a download)
 */
export async function saveBlob(blob, name, types, handle = null) {
  if (hasPickers()) {
    const target = handle ?? await window.showSaveFilePicker({suggestedName: name, types});
    const stream = await target.createWritable();
    await stream.write(blob);
    await stream.close();
    return target;
  }
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement("a"), {href: url, download: name});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  return null;
}

/**
 * Command. Ask the user for a file.
 *
 * Returns:
 *     Promise<{file: File, handle: FileSystemFileHandle|null}|null>: null when the input closed without a choice
 */
export async function openFile(types, accept) {
  if (hasPickers()) {
    const [handle] = await window.showOpenFilePicker({types, multiple: false});
    return {file: await handle.getFile(), handle};
  }
  return new Promise(resolve => {
    const input = Object.assign(document.createElement("input"), {type: "file", accept});
    input.onchange = () => resolve(input.files[0] ? {file: input.files[0], handle: null} : null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}
