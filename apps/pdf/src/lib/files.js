/**
 * Files on the user's computer: open and save through the File System Access API where the browser has it (Chromium on
 * https or localhost), else a file input to open and a download link to save, so every browser and plain http work.
 */
import {zipSync} from "fflate";

export const PDF_TYPE = {description: "PDF documents", accept: {"application/pdf": [".pdf"]}};
export const IMAGE_TYPE = {description: "Images", accept: {"image/*": [".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"]}};
export const HAS_PICKERS = typeof window !== "undefined" && "showOpenFilePicker" in window && window.isSecureContext;
const FILE_INPUT_ACCEPT = ".pdf,application/pdf,image/*";

/**
 * Pure function. A file's name without its extension.
 *
 * @param {string} name - File name
 * @returns {string}
 *
 * @example stem("Report final.pdf") // "Report final"
 * @example stem("notes") // "notes"
 */
export const stem = name => name.replace(/\.[^./\\]+$/, "");

/**
 * Pure function. A name for a derived file: the stem, a suffix and the extension.
 *
 * @param {string} name - Original file name
 * @param {string} suffix - e.g. "edited", "pages 3-5"
 * @param {string} [extension] - With no dot
 * @returns {string}
 *
 * @example derivedName("report.pdf", "pages 3-5") // "report pages 3-5.pdf"
 */
export const derivedName = (name, suffix, extension = "pdf") => `${stem(name)} ${suffix}.${extension}`;

/**
 * Command (reads files). The bytes of picked files.
 *
 * @param {File[]} files - From an input, a drop or a file handle
 * @returns {Promise<{name: string, bytes: Uint8Array, type: string}[]>}
 */
export async function readFiles(files) {
  return Promise.all(files.map(async file => ({name: file.name, type: file.type, bytes: new Uint8Array(await file.arrayBuffer())})));
}

/**
 * Command (asks the user). Pick files to open. Resolves with [] when the user cancels. Call from a click handler: both
 * routes need a user gesture.
 *
 * @param {{multiple?: boolean, images?: boolean}} [options] - images: also accept pictures (each becomes a page)
 * @returns {Promise<{name: string, bytes: Uint8Array, type: string, handle: object|null}[]>}
 */
export async function pickFiles({multiple = true, images = true} = {}) {
  if (HAS_PICKERS) {
    try {
      const handles = await showOpenFilePicker({multiple, types: images ? [PDF_TYPE, IMAGE_TYPE] : [PDF_TYPE]});
      const files = await Promise.all(handles.map(handle => handle.getFile()));
      return (await readFiles(files)).map((file, i) => ({...file, handle: handles[i]}));
    } catch (error) {
      if (error.name === "AbortError") return [];  // the user closed the picker
      throw error;
    }
  }
  const input = Object.assign(document.createElement("input"), {type: "file", multiple, accept: images ? FILE_INPUT_ACCEPT : ".pdf,application/pdf"});
  const files = await new Promise(resolve => {
    input.addEventListener("change", () => resolve([...input.files]));
    input.addEventListener("cancel", () => resolve([]));
    input.click();
  });
  return (await readFiles(files)).map(file => ({...file, handle: null}));
}

/**
 * Command (downloads). Hand bytes to the browser as a file download.
 *
 * @param {Uint8Array|Blob} data - File contents
 * @param {string} name - File name
 * @param {string} [type] - Media type
 */
export function download(data, name, type = "application/pdf") {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], {type}));
  const link = Object.assign(document.createElement("a"), {href: url, download: name});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * Command (asks the user, writes a file). Save bytes: into the file the document was opened from (or saved to) when the
 * browser allows it, else where the user picks, else as a download.
 *
 * @param {Uint8Array} bytes - File contents
 * @param {string} name - Suggested name
 * @param {object|null} handle - FileSystemFileHandle the document already has
 * @param {boolean} [forcePick] - Save As: always ask where
 * @returns {Promise<{name: string, handle: object|null}|null>} Where it went; null when the user cancelled
 */
export async function saveFile(bytes, name, handle = null, forcePick = false) {
  if (!HAS_PICKERS) {
    download(bytes, name);
    return {name, handle: null};
  }
  try {
    const target = !forcePick && handle ? handle : await showSaveFilePicker({suggestedName: name, types: [PDF_TYPE]});
    const writable = await target.createWritable();
    await writable.write(bytes);
    await writable.close();
    return {name: target.name, handle: target};
  } catch (error) {
    if (error.name === "AbortError") return null;
    throw error;
  }
}

/**
 * Pure function. Several files as one zip.
 *
 * @param {{name: string, bytes: Uint8Array}[]} files - Files to pack
 * @returns {Uint8Array}
 *
 * @example zipBytes([{name: "a.txt", bytes: new Uint8Array([1])}]).length > 20 // true
 */
export const zipBytes = files => zipSync(Object.fromEntries(files.map(file => [file.name, [file.bytes, {level: 0}]])));  // level 0: PDFs are already compressed

/**
 * Query. Whether a file is a picture this app can turn into a page.
 *
 * @param {{name: string, type: string}} file - Name and media type
 * @returns {boolean}
 *
 * @example isImage({name: "a.PNG", type: ""}) // true
 * @example isImage({name: "a.pdf", type: "application/pdf"}) // false
 */
export const isImage = file => file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name);
