// Browser file save/open: the File System Access API where it exists, plain <a download> / <input type=file> elsewhere.

// Some browsers start the download after click() returns; revoking the object URL at once can cancel it.
const REVOKE_DELAY_MS = 1000;

/**
 * Pure function. File-picker `types` option from a description and an accept map, or undefined for "any file".
 *
 * @param {string|undefined} description - Human label, e.g. "Transcript"
 * @param {Record<string, string[]>|undefined} accept - MIME type -> extensions
 * @returns {{description?: string, accept: Record<string, string[]>}[]|undefined}
 *
 * @example pickerTypes('Transcript', {'application/json': ['.json']}) // [{description: 'Transcript', accept: {'application/json': ['.json']}}]
 * @example pickerTypes(undefined, undefined) // undefined
 */
export function pickerTypes(description, accept) {
  return accept ? [{ description, accept }] : undefined;
}

/**
 * Pure function. `<input accept>` attribute value from an accept map.
 *
 * @param {Record<string, string[]>|undefined} accept - MIME type -> extensions
 * @returns {string}
 *
 * @example acceptAttribute({'audio/*': ['.mp3', '.wav'], 'video/mp4': ['.mp4']}) // 'audio/*,.mp3,.wav,video/mp4,.mp4'
 * @example acceptAttribute(undefined) // ''
 */
export function acceptAttribute(accept) {
  return Object.entries(accept ?? {}).flatMap(([mime, extensions]) => [mime, ...extensions]).join(',');
}

/**
 * Pure function. True when an error means the user closed a file picker without choosing.
 *
 * @param {unknown} error - Anything thrown by a picker
 * @returns {boolean}
 *
 * @example isUserCancel(new DOMException('The user aborted a request.', 'AbortError')) // true
 * @example isUserCancel(new TypeError('bad options')) // false
 */
export function isUserCancel(error) {
  return error instanceof DOMException && error.name === 'AbortError';
}

/**
 * Command (untested: needs a browser). Starts a browser download of `blob` named `name` via a temporary <a download>.
 * Mutates: creates (and later revokes) an object URL.
 *
 * @param {Blob} blob - File content
 * @param {string} name - Download file name
 * @returns {void}
 */
function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}

/**
 * Command (untested: needs a browser). Saves `blob` to a file the user chooses (or a plain download where the save picker is missing).
 * Mutates: writes a file on the user's disk.
 *
 * @param {Blob} blob - File content
 * @param {string} suggestedName - Default file name, e.g. "talk.json"
 * @param {{description?: string, accept?: Record<string, string[]>}} [options] - Picker file type, e.g.
 *   {description: 'Transcript', accept: {'application/json': ['.json']}}
 * @returns {Promise<boolean>} false when the user cancelled the picker, true when saved or downloaded
 */
export async function saveFile(blob, suggestedName, { description, accept } = {}) {
  if (!window.showSaveFilePicker) {
    downloadBlob(blob, suggestedName);
    return true;
  }
  let handle;
  try {
    handle = await window.showSaveFilePicker({ suggestedName, types: pickerTypes(description, accept) });
  } catch (error) {
    if (isUserCancel(error)) return false; // closing the picker is a normal choice, not a failure
    throw error;
  }
  const writable = await handle.createWritable();
  await writable.write(blob);
  await writable.close();
  return true;
}

/**
 * Command (untested: needs a browser). Asks the user to pick a file via a temporary hidden <input type=file>.
 * Mutates: briefly adds the input to document.body (the `cancel` event needs it in the page).
 *
 * @param {string} accept - <input accept> value
 * @param {boolean} multiple - Allow several files
 * @returns {Promise<File[]|null>} The chosen files, or null when the user cancelled
 */
function pickWithInput(accept, multiple) {
  return new Promise((resolve) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept, multiple, hidden: true });
    const finish = (files) => {
      input.remove();
      resolve(files);
    };
    input.addEventListener('change', () => finish([...input.files]));
    input.addEventListener('cancel', () => finish(null));
    document.body.append(input);
    input.click();
  });
}

/**
 * Command (untested: needs a browser). Asks the user to choose a file (the open picker where it exists, else a hidden file input).
 * Mutates: nothing beyond showing the picker.
 *
 * @param {{description?: string, accept?: Record<string, string[]>, multiple?: boolean}} [options]
 * @returns {Promise<File|File[]|null>} A File (File[] when `multiple`), or null when the user cancelled
 */
export async function openFile({ description, accept, multiple = false } = {}) {
  let files;
  if (window.showOpenFilePicker) {
    try {
      const handles = await window.showOpenFilePicker({ types: pickerTypes(description, accept), multiple });
      files = await Promise.all(handles.map((handle) => handle.getFile()));
    } catch (error) {
      if (isUserCancel(error)) return null; // closing the picker is a normal choice, not a failure
      throw error;
    }
  } else {
    files = await pickWithInput(acceptAttribute(accept), multiple);
  }
  if (!files) return null;
  return multiple ? files : files[0];
}
