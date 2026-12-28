/*
  Files on the user's computer. The File System Access API where it exists (Chromium over https or localhost); a download
  link and a file input everywhere else, so it also works over plain http and in every browser.
*/

/**
 * Query. Whether the File System Access pickers exist here (they need a secure context).
 * @returns {boolean}
 */
export const hasFilePickers = () => 'showSaveFilePicker' in window && 'showOpenFilePicker' in window;

/**
 * Pure function. The `types` option of a file picker for one extension.
 *
 * @param {string} description - what the picker says
 * @param {string} mime - e.g. "video/webm"
 * @param {string} extension - with the dot, e.g. ".webm"
 * @returns {{description: string, accept: Object<string, string[]>}[]}
 *
 * @example pickerTypes('Recording', 'video/webm', '.webm') // [{description: 'Recording', accept: {'video/webm': ['.webm']}}]
 */
export function pickerTypes(description, mime, extension) {
  return [{description, accept: {[mime]: [extension]}}];
}

/**
 * Command. Saves a file to the user's computer. With a picker, the dialog opens first (it needs the click that called
 * this), then `makeBlob` runs, so a recording can finish after the user chose where it goes.
 * Returns false when the user cancelled the picker.
 *
 * @param {string} suggestedName - file name
 * @param {string} mime - media type
 * @param {() => Blob | Promise<Blob>} makeBlob - the contents
 * @returns {Promise<boolean>} true when saved
 */
export async function saveFile(suggestedName, mime, makeBlob) {
  const extension = suggestedName.slice(suggestedName.lastIndexOf('.'));
  if (hasFilePickers()) {
    let handle;
    try {
      handle = await window.showSaveFilePicker({suggestedName, types: pickerTypes(suggestedName, mime, extension)});
    } catch (error) {
      if (error.name === 'AbortError') return false;  // the user closed the picker: expected, not an error
      throw error;
    }
    const writable = await handle.createWritable();
    await writable.write(await makeBlob());
    await writable.close();
    return true;
  }
  const url = URL.createObjectURL(await makeBlob());
  const link = Object.assign(document.createElement('a'), {href: url, download: suggestedName});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  return true;
}

/**
 * Command. Asks the user for a file and reads it as text. Returns null when the user cancelled.
 *
 * @param {string} description - what the picker says
 * @param {string} mime - e.g. "application/json"
 * @param {string} extension - with the dot, e.g. ".json"
 * @returns {Promise<{name: string, text: string} | null>}
 */
export async function loadTextFile(description, mime, extension) {
  if (hasFilePickers()) {
    let handles;
    try {
      handles = await window.showOpenFilePicker({types: pickerTypes(description, mime, extension)});
    } catch (error) {
      if (error.name === 'AbortError') return null;  // the user closed the picker: expected, not an error
      throw error;
    }
    const file = await handles[0].getFile();
    return {name: file.name, text: await file.text()};
  }
  return new Promise((resolve, reject) => {
    const input = Object.assign(document.createElement('input'), {type: 'file', accept: extension});
    input.onchange = () => {
      const file = input.files[0];
      if (!file) { resolve(null); return; }
      file.text().then(text => resolve({name: file.name, text}), reject);
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}

/**
 * Command. Copies text to the clipboard. The Clipboard API needs a secure context; over plain http it falls back to a
 * hidden text box and the copy command, which every browser still allows on a click. Throws if both fail.
 *
 * @param {string} text
 * @returns {Promise<void>}
 */
export async function copyText(text) {
  if (navigator.clipboard?.writeText && window.isSecureContext) { await navigator.clipboard.writeText(text); return; }
  const box = Object.assign(document.createElement('textarea'), {value: text});
  box.style.position = 'fixed';
  document.body.append(box);
  box.select();
  const copied = document.execCommand('copy');
  box.remove();
  if (!copied) throw new Error('The browser did not allow copying. Select the link in the address bar instead.');
}
