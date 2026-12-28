// Browser file dialogs: save bytes and open a file. Uses the File System Access API where it exists (secure contexts
// in Chromium), else a download link / hidden file input. A cancelled dialog resolves null.
// Tested in headless Chrome (agents/.scratchpad/sculpt/io/files-test.mjs): real download and file-input fallbacks,
// pickers stubbed (a real native picker dialog cannot be driven headless).

const DEFAULT_MIME = 'application/octet-stream';

/**
 * Query. True when the File System Access picker `name` ('showSaveFilePicker' / 'showOpenFilePicker') can be used.
 *
 * @example hasPicker('showSaveFilePicker') // true in Chrome over https or localhost, false in Firefox
 */
function hasPicker(name) {
  return typeof window[name] === 'function' && window.isSecureContext;
}

/**
 * Pure function. The `types` option of the File System Access pickers.
 *
 * @example pickerTypes('Wavefront OBJ', 'model/obj', ['.obj']) // [{description: 'Wavefront OBJ', accept: {'model/obj': ['.obj']}}]
 */
function pickerTypes(description, mime, extensions) {
  return [{description, accept: {[mime]: extensions}}];
}

/**
 * Pure function. True for the DOMException a picker throws when the user cancels it.
 *
 * @example isCancel(new DOMException('The user aborted a request.', 'AbortError')) // true
 */
function isCancel(error) {
  return error instanceof DOMException && error.name === 'AbortError';
}

/**
 * Command. Saves bytes or text as a file chosen by the user: the save picker where available, else a download.
 * `data` may be a Promise: the picker opens first (while the click's user activation is still fresh), then the data
 * is awaited and written — so pass `encodeSession(...)` without awaiting it.
 *
 * @param {Uint8Array|ArrayBuffer|string|Promise<Uint8Array|ArrayBuffer|string>} data - File contents
 * @param {{suggestedName: string, description?: string, mime?: string, extensions: string[]}} options - extensions like ['.obj']
 * @returns {Promise<string|null>} Saved file name, or null when the user cancelled the picker
 *
 * @example await saveBytes(writeOBJ(mesh), {suggestedName: 'sculpt.obj', description: 'Wavefront OBJ', mime: 'model/obj', extensions: ['.obj']}) // 'sculpt.obj'
 */
export async function saveBytes(data, {suggestedName, description = 'File', mime = DEFAULT_MIME, extensions}) {
  if (hasPicker('showSaveFilePicker')) {
    let handle;
    try {
      handle = await window.showSaveFilePicker({suggestedName, types: pickerTypes(description, mime, extensions)});
    } catch (error) {
      if (isCancel(error)) return null;
      throw error;
    }
    const writable = await handle.createWritable();
    await writable.write(new Blob([await data], {type: mime}));
    await writable.close();
    return handle.name;
  }
  const url = URL.createObjectURL(new Blob([await data], {type: mime}));
  const link = Object.assign(document.createElement('a'), {href: url, download: suggestedName, style: 'display: none'});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url)); // revoke after the click's navigation has started the download
  return suggestedName;
}

/**
 * Command. Asks the user for one file: the open picker where available, else a hidden `<input type=file>`.
 *
 * @param {{description?: string, extensions: string[], mime?: string}} options - extensions like ['.obj', '.stl']
 * @returns {Promise<{name: string, bytes: Uint8Array}|null>} null when the user cancelled
 *
 * @example await openFile({description: 'Meshes', extensions: ['.obj', '.stl']}) // {name: 'bunny.stl', bytes: Uint8Array(…)}
 */
export async function openFile({description = 'File', extensions, mime = DEFAULT_MIME}) {
  const file = hasPicker('showOpenFilePicker') ? await pickWithPicker(description, mime, extensions) : await pickWithInput(extensions);
  if (!file) return null;
  return {name: file.name, bytes: new Uint8Array(await file.arrayBuffer())};
}

/**
 * Command. Opens the File System Access open picker; resolves the chosen File, or null on cancel.
 *
 * @example await pickWithPicker('Meshes', 'application/octet-stream', ['.obj']) // File
 */
async function pickWithPicker(description, mime, extensions) {
  try {
    const [handle] = await window.showOpenFilePicker({multiple: false, types: pickerTypes(description, mime, extensions)});
    return await handle.getFile();
  } catch (error) {
    if (isCancel(error)) return null;
    throw error;
  }
}

/**
 * Command. Clicks a temporary hidden file input; resolves the chosen File, or null on its `cancel` event.
 * Browsers without the `cancel` event (old Safari / Firefox) never resolve a cancelled dialog.
 *
 * @example await pickWithInput(['.obj', '.stl']) // File
 */
function pickWithInput(extensions) {
  return new Promise(resolve => {
    const input = Object.assign(document.createElement('input'), {type: 'file', accept: extensions.join(','), style: 'display: none'});
    const finish = file => { input.remove(); resolve(file); };
    input.addEventListener('change', () => finish(input.files[0] ?? null));
    input.addEventListener('cancel', () => finish(null));
    document.body.append(input);
    input.click();
  });
}
