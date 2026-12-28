// Files: choose files to open, save a blob, and convert between canvases, blobs and image files. The File System Access API
// is used where the browser has it (secure contexts); everywhere else, including plain http on a LAN address, a file input
// and a download link do the same job.
import {makeCanvas, context2d} from "./surface.js";

/** MIME types the editor opens as images (the browser decodes them). */
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif", "image/bmp"];

/** The project file's extension and MIME type. */
export const PROJECT_EXTENSION = ".penguinphoto";

/** Query. True when the browser has the File System Access pickers (it needs a secure context: https or localhost). */
export const hasFileSystemAccess = () => typeof window.showSaveFilePicker === "function" && window.isSecureContext;

/** The pickers' accept map for everything the editor opens: images and project files. */
export const OPEN_ACCEPT = {"image/*": [".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif", ".bmp"], "application/octet-stream": [PROJECT_EXTENSION]};

/**
 * Command (opens a browser dialog). Let the user choose files. Resolves with the chosen files (empty when cancelled) and,
 * where the File System Access API gives one, the first file's handle (to save back to it).
 *
 * @param {{accept?: Object<string, string[]>, description?: string}} [options] - accept: MIME type → extensions
 * @returns {Promise<{files: File[], handle: FileSystemFileHandle|null}>}
 */
export async function pickFiles({accept = OPEN_ACCEPT, description = "Images and projects"} = {}) {
  if (hasFileSystemAccess()) {
    try {
      const handles = await window.showOpenFilePicker({multiple: true, types: [{description, accept}]});
      return {files: await Promise.all(handles.map(handle => handle.getFile())), handle: handles[0]};
    } catch (error) {
      if (error.name === "AbortError") return {files: [], handle: null};  // the user closed the picker
      throw error;
    }
  }
  return new Promise(resolve => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.accept = Object.entries(accept).flatMap(([type, extensions]) => [type, ...extensions]).join(",");
    input.addEventListener("change", () => resolve({files: [...input.files], handle: null}));
    input.addEventListener("cancel", () => resolve({files: [], handle: null}));
    input.click();
  });
}

/**
 * Command (writes a file). Save a blob: through a save dialog where available, else as a download.
 *
 * @param {Blob} blob
 * @param {string} filename - Suggested name with extension
 * @param {FileSystemFileHandle|null} [handle] - Write to this file without asking (Save after Save As)
 * @returns {Promise<FileSystemFileHandle|null>} the file handle where there is one, else null
 */
export async function saveBlob(blob, filename, handle = null) {
  if (handle) {
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    return handle;
  }
  if (hasFileSystemAccess()) {
    try {
      const extension = filename.slice(filename.lastIndexOf("."));
      const chosen = await window.showSaveFilePicker({suggestedName: filename, types: [{description: extension.slice(1).toUpperCase(), accept: {[blob.type || "application/octet-stream"]: [extension]}}]});
      return saveBlob(blob, filename, chosen);
    } catch (error) {
      if (error.name === "AbortError") return null;
      throw error;
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_REVOKE_DELAY);
  return null;
}

const DOWNLOAD_REVOKE_DELAY = 10_000;  // ms: the browser needs the object URL until the download starts; ten seconds is long enough on any machine

/**
 * Command. A canvas as an encoded blob.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {"image/png"|"image/jpeg"|"image/webp"} type
 * @param {number} [quality] - 0..1 for JPEG and WebP
 * @returns {Promise<Blob>}
 */
export function canvasBlob(canvas, type = "image/png", quality = undefined) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error(`This browser cannot encode ${type}.`))), type, quality));
}

/**
 * Command. Straight-alpha pixels as a canvas.
 *
 * @param {ImageData} image
 * @returns {HTMLCanvasElement}
 */
export function imageToCanvas(image) {
  const canvas = makeCanvas(image.width, image.height);
  context2d(canvas).putImageData(image, 0, 0);
  return canvas;
}

/**
 * Command (decodes). An image file as a canvas, with its EXIF rotation applied. Throws an error naming the file when it is not an image.
 *
 * @param {Blob} file
 * @param {string} [name] - For the error message
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function fileToCanvas(file, name = file.name) {
  let bitmap;
  try { bitmap = await createImageBitmap(file, {imageOrientation: "from-image"}); } catch (error) { throw new Error(`“${name}” is not an image this browser can open (${error.message}).`); }
  const canvas = makeCanvas(bitmap.width, bitmap.height);
  context2d(canvas).drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvas;
}

/**
 * Pure function. A file name without its extension.
 *
 * @example stripExtension("holiday.photo.jpg") // "holiday.photo"
 * @example stripExtension("noextension") // "noextension"
 */
export function stripExtension(name) {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

/**
 * Pure function. A file name that is safe to save under: path separators and control characters become dashes.
 *
 * @example safeName("a/b:c") // "a-b-c"
 */
export function safeName(name) {
  return name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").trim() || "Untitled";
}
