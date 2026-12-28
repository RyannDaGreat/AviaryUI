// Files on the user's computer: the File System Access API where the browser has it (save writes back to the same file),
// else a file input to open and a download link to save, so it works over plain http and in every browser.

/** File types the app opens and saves. */
export const TYPES = {
  pwrite: {description: 'Penguin Write document', accept: {'application/json': ['.pwrite']}},
  docx: {description: 'Word document', accept: {'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx']}},
  html: {description: 'Web page', accept: {'text/html': ['.html', '.htm']}},
  markdown: {description: 'Markdown', accept: {'text/markdown': ['.md', '.markdown']}},
  text: {description: 'Plain text', accept: {'text/plain': ['.txt']}},
};

/** Query. Whether the File System Access API can be used (it needs a secure context: https or localhost). */
const hasPicker = () => typeof window.showOpenFilePicker === 'function' && window.isSecureContext;

/**
 * Command. Asks the user for a file to open. Resolves {file, handle} (handle null without the File System Access API),
 * or null if the user cancelled.
 *
 * @param {object[]} types - Entries of TYPES
 */
export async function pickFile(types) {
  if (hasPicker()) {
    try {
      const [handle] = await window.showOpenFilePicker({types, excludeAcceptAllOption: false, multiple: false});
      return {file: await handle.getFile(), handle};
    } catch (error) {
      if (error.name === 'AbortError') return null;  // the user closed the picker
      throw error;
    }
  }
  return new Promise(resolve => {
    const input = Object.assign(document.createElement('input'), {type: 'file', accept: types.flatMap(type => Object.values(type.accept).flat()).join(',')});
    input.addEventListener('change', () => resolve(input.files[0] ? {file: input.files[0], handle: null} : null));
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

/**
 * Command. Saves a blob. With a handle, writes to that file; with `pick`, asks where (File System Access API) and
 * resolves the new handle; without the API, downloads it. Resolves {handle, name} or null if the user cancelled.
 *
 * @param {Blob} blob
 * @param {{name: string, type: object, handle?: FileSystemFileHandle, pick?: boolean}} options
 */
export async function saveBlob(blob, {name, type, handle = null, pick = true}) {
  if (handle) {
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    return {handle, name: handle.name};
  }
  if (pick && typeof window.showSaveFilePicker === 'function' && window.isSecureContext) {
    try {
      const chosen = await window.showSaveFilePicker({suggestedName: name, types: [type]});
      return saveBlob(blob, {name, type, handle: chosen});
    } catch (error) {
      if (error.name === 'AbortError') return null;
      throw error;
    }
  }
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), {href: url, download: name});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_MS);
  return {handle: null, name};
}
const REVOKE_MS = 10000;  // the browser starts the download before this; revoking frees the blob

/**
 * Pure function. A file name for a document title and extension: characters the file systems forbid become "-", and a
 * long title is cut so the whole name fits FILE_NAME_BYTES of UTF-8.
 *
 * @example fileNameFor('Quarterly report: Q3', 'docx') // 'Quarterly report- Q3.docx'
 * @example fileNameFor('', 'pwrite') // 'Untitled.pwrite'
 * @example fileNameFor('a'.repeat(300), 'docx').length // 255 (250 letters and ".docx")
 */
export function fileNameFor(title, extension) {
  const clean = (title || 'Untitled').replace(/[\\/:*?"<>|]+/g, '-').trim();
  const base = fitUtf8(clean, FILE_NAME_BYTES - utf8Bytes(`.${extension}`)).trim() || 'Untitled';
  return `${base}.${extension}`;
}
const FILE_NAME_BYTES = 255;  // ext4 and APFS cap a file name at 255 bytes (NTFS at 255 UTF-16 units, which 255 UTF-8 bytes never exceed)
const encoder = new TextEncoder();

/** Pure function. The UTF-8 length of a string in bytes. @example utf8Bytes('né') // 3 */
const utf8Bytes = text => encoder.encode(text).length;

/**
 * Pure function. The longest start of a string (whole characters) that fits a number of UTF-8 bytes.
 *
 * @example fitUtf8('héllo', 3) // 'hé'
 * @example fitUtf8('short', 100) // 'short'
 */
function fitUtf8(text, bytes) {
  let out = '', used = 0;
  for (const char of text) {
    used += utf8Bytes(char);
    if (used > bytes) break;
    out += char;
  }
  return out;
}
