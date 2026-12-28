/**
 * Files on the user's computer: open and save graphs (JSON), export pictures. Uses the File System Access API where the
 * browser has it (Chromium over https or localhost), else a download link and a file input, so it works everywhere.
 */

const GRAPH_TYPES = [{description: 'Penguin Graph', accept: {'application/json': ['.json']}}];
const DOWNLOAD_REVOKE_MS = 10000;  // keep a download's blob URL alive long enough for slow browsers to start the download

/**
 * Query. Whether the File System Access pickers exist in this browser and context.
 *
 * @returns {boolean}
 */
export function hasFilePickers() {
  return typeof window.showSaveFilePicker === 'function' && typeof window.showOpenFilePicker === 'function';
}

/**
 * Pure function. A safe file name from a graph title.
 *
 * @param {string} title
 * @param {string} extension - with the dot
 * @returns {string}
 * @example fileNameFor('Projectile: motion!', '.json') // 'Projectile motion.json'
 * @example fileNameFor('', '.png') // 'graph.png'
 */
export function fileNameFor(title, extension) {
  const clean = title.replace(/[\\/:*?"<>|!]/g, '').replace(/\s+/g, ' ').trim();
  return (clean || 'graph') + extension;
}

/**
 * Command. Starts a browser download of a blob.
 *
 * @param {Blob} blob
 * @param {string} name
 */
export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), {href: url, download: name});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_REVOKE_MS);
}

/**
 * Pure function. Whether an error is the user closing a file picker (not a failure to report).
 *
 * @param {Error} error
 * @returns {boolean}
 * @example isPickerCancel({name: 'AbortError'}) // true
 */
export function isPickerCancel(error) {
  return error?.name === 'AbortError';
}

/**
 * Command. Writes a blob to the user's computer: into `handle` if given (Save), else through a save picker, else as a
 * download. Returns the file handle used (null for a download), or undefined when the user cancelled the picker.
 *
 * @param {Blob} blob
 * @param {string} name - suggested file name
 * @param {object[]} types - picker accept types
 * @param {FileSystemFileHandle|null} handle
 * @returns {Promise<FileSystemFileHandle|null|undefined>}
 */
export async function writeFile(blob, name, types, handle = null) {
  if (!hasFilePickers()) { download(blob, name); return null; }
  try {
    const target = handle ?? await window.showSaveFilePicker({suggestedName: name, types});
    const stream = await target.createWritable();
    await stream.write(blob);
    await stream.close();
    return target;
  } catch (error) {
    if (isPickerCancel(error)) return undefined;  // the user closed the picker: nothing to do
    throw error;
  }
}

/**
 * Command. Saves a graph document as JSON. See writeFile for the return value.
 *
 * @param {object} doc
 * @param {FileSystemFileHandle|null} handle
 * @returns {Promise<FileSystemFileHandle|null|undefined>}
 */
export function saveGraph(doc, handle = null) {
  const blob = new Blob([JSON.stringify(doc, null, 1)], {type: 'application/json'});
  return writeFile(blob, fileNameFor(doc.title, '.json'), GRAPH_TYPES, handle);
}

/**
 * Command. Asks the user for a graph file and reads it. Resolves to {text, name, handle}, or null when cancelled.
 *
 * @returns {Promise<{text: string, name: string, handle: FileSystemFileHandle|null}|null>}
 */
export async function openGraphFile() {
  if (hasFilePickers()) {
    try {
      const [handle] = await window.showOpenFilePicker({types: GRAPH_TYPES});
      const file = await handle.getFile();
      return {text: await file.text(), name: file.name, handle};
    } catch (error) {
      if (isPickerCancel(error)) return null;
      throw error;
    }
  }
  return new Promise(resolve => {
    const input = Object.assign(document.createElement('input'), {type: 'file', accept: '.json,application/json'});
    input.addEventListener('change', async () => {
      const file = input.files[0];
      resolve(file ? {text: await file.text(), name: file.name, handle: null} : null);
    });
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

/**
 * Command. Saves a PNG of a canvas (through a picker or a download).
 *
 * @param {HTMLCanvasElement} canvas
 * @param {string} title
 * @returns {Promise<FileSystemFileHandle|null|undefined>}
 */
export async function exportPng(canvas, title) {
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('The browser could not encode the PNG.');
  return writeFile(blob, fileNameFor(title, '.png'), [{description: 'PNG image', accept: {'image/png': ['.png']}}]);
}

/**
 * Command. Saves an SVG document string.
 *
 * @param {string} svg
 * @param {string} title
 * @returns {Promise<FileSystemFileHandle|null|undefined>}
 */
export function exportSvg(svg, title) {
  return writeFile(new Blob([svg], {type: 'image/svg+xml'}), fileNameFor(title, '.svg'), [{description: 'SVG image', accept: {'image/svg+xml': ['.svg']}}]);
}
