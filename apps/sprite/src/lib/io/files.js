/**
 * Browser file I/O: save and open dialogs (File System Access API when the browser has it, plain download / file input
 * otherwise) and conversions between files and pixels (0xAABBGGRR Uint32Array, see ../color.js).
 */
import {encodePng} from "./png.js";

const REVOKE_DELAY_MS = 1000; // keep the download URL alive briefly: some browsers start the download after click() returns

/**
 * Pure function. True when an error is the File System Access API's "user closed the dialog".
 *
 * @param {unknown} error
 * @returns {boolean}
 *
 * @example isUserCancel(new DOMException("The user aborted a request.", "AbortError")) // true
 */
function isUserCancel(error) {
  return error instanceof DOMException && error.name === "AbortError";
}

/**
 * Query. Whether the browser has the File System Access save dialog (so saveFile can return a handle to save to again).
 *
 * @returns {boolean}
 *
 * @example hasFilePicker() // true in Chrome and Edge, false in Firefox and Safari
 */
export function hasFilePicker() {
  return typeof window.showSaveFilePicker === "function";
}

/**
 * Command. Write a blob to a file handle, replacing its contents.
 *
 * @param {FileSystemFileHandle} handle @param {Blob} blob
 * @returns {Promise<FileSystemFileHandle>} the same handle
 *
 * @example await writeToHandle(handle, new Blob(["hi"])) // handle (the file now holds "hi")
 */
async function writeToHandle(handle, blob) {
  const writable = await handle.createWritable();
  await writable.write(blob);
  await writable.close();
  return handle;
}

/**
 * Command. Save a blob: straight to `handle` when given (Save over the same file), else through the save dialog, else
 * (no dialog in this browser) as a download.
 *
 * @param {Blob} blob
 * @param {{suggestedName: string, description: string, mime: string, extensions: string[], handle?: FileSystemFileHandle|null}} options
 *   extensions like [".png"]; handle: a file handle from an earlier saveFile/openFile to write to without asking
 * @returns {Promise<FileSystemFileHandle|boolean>} the handle written to (dialog or handle path), true after a download,
 *   false when the user cancelled the dialog
 *
 * @example await saveFile(new Blob(["hi"], {type: "text/plain"}), {suggestedName: "a.txt", description: "Text", mime: "text/plain", extensions: [".txt"]})
 * // FileSystemFileHandle {kind: "file", name: "a.txt"} in Chrome; true in Firefox (downloaded)
 */
export async function saveFile(blob, {suggestedName, description, mime, extensions, handle = null}) {
  if (handle) return writeToHandle(handle, blob);
  if (hasFilePicker()) {
    let picked;
    try {
      picked = await window.showSaveFilePicker({suggestedName, types: [{description, accept: {[mime]: extensions}}]});
    } catch (error) {
      if (isUserCancel(error)) return false;
      throw error;
    }
    return writeToHandle(picked, blob);
  }
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement("a"), {href: url, download: suggestedName});
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
  return true;
}

/**
 * Command. Show an open dialog.
 *
 * @param {{description: string, accept: Object<string, string[]>, multiple?: boolean}} options - accept like
 *   {"image/png": [".png"]}; multiple (default false)
 * @returns {Promise<{file: File, handle: FileSystemFileHandle|null}|{file: File, handle: FileSystemFileHandle|null}[]|null>}
 *   one {file, handle} (an array of them when multiple), or null when the user cancelled. handle is null when the
 *   browser has no File System Access API (the file came from an <input type=file>).
 *
 * @example await openFile({description: "Palettes", accept: {"text/plain": [".hex", ".gpl", ".txt"]}})
 * // {file: File {name: "pico8.hex"}, handle: FileSystemFileHandle {name: "pico8.hex"}} in Chrome
 */
export async function openFile({description, accept, multiple = false}) {
  let picked;
  if (window.showOpenFilePicker) {
    let handles;
    try {
      handles = await window.showOpenFilePicker({types: [{description, accept}], multiple});
    } catch (error) {
      if (isUserCancel(error)) return null;
      throw error;
    }
    picked = await Promise.all(handles.map(async handle => ({file: await handle.getFile(), handle})));
  } else {
    const input = Object.assign(document.createElement("input"), {
      type: "file", multiple, hidden: true,
      accept: Object.entries(accept).flatMap(([mime, extensions]) => [mime, ...extensions]).join(","),
    });
    document.body.append(input); // some browsers only fire "cancel" for inputs in the document
    const files = await new Promise(resolve => {
      input.addEventListener("change", () => resolve([...input.files]), {once: true});
      input.addEventListener("cancel", () => resolve([]), {once: true});
      input.click();
    });
    input.remove();
    picked = files.map(file => ({file, handle: null}));
  }
  if (!picked.length) return null;
  return multiple ? picked : picked[0];
}

/**
 * Query. The text of a file (UTF-8).
 *
 * @param {Blob} file
 * @returns {Promise<string>}
 *
 * @example await readFileAsText(new Blob(["ff0000\n"])) // "ff0000\n"
 */
export function readFileAsText(file) {
  return file.text();
}

/**
 * Query. The bytes of a file.
 *
 * @param {Blob} file
 * @returns {Promise<ArrayBuffer>}
 *
 * @example new Uint8Array(await readFileAsArrayBuffer(new Blob([Uint8Array.of(1, 2)]))) // Uint8Array [1, 2]
 */
export function readFileAsArrayBuffer(file) {
  return file.arrayBuffer();
}

/**
 * Pure function. PNG of some pixels, byte-exact (see ./png.js; canvas encoding would alter semi-transparent pixels).
 *
 * @param {Uint32Array} pixels - (h*w) 0xAABBGGRR @param {number} w @param {number} h
 * @returns {Promise<Blob>} image/png
 *
 * @example await blobFromPixels(Uint32Array.of(0xff0000ff), 1, 1) // Blob {type: "image/png", size: 70}
 */
export async function blobFromPixels(pixels, w, h) {
  return new Blob([encodePng(pixels, w, h)], {type: "image/png"});
}

/**
 * Near-pure function (allocates a canvas; a detached DOM element when OffscreenCanvas is missing). A 1x1 canvas.
 *
 * @returns {OffscreenCanvas|HTMLCanvasElement}
 *
 * @example makeCanvas().width // 1
 */
function makeCanvas() {
  return typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(1, 1) : Object.assign(document.createElement("canvas"), {width: 1, height: 1});
}

/**
 * Near-pure function (creates and frees a WebGL2 context). Pixels of a bitmap read through a WebGL2 texture with
 * premultiplication and colour conversion off: exact.
 *
 * @param {ImageBitmap} bitmap
 * @returns {Uint32Array|null} (height*width) 0xAABBGGRR, or null when the browser has no WebGL2
 *
 * @example readBitmapExact(await createImageBitmap(pngBlob, {premultiplyAlpha: "none"})) // Uint32Array [0x01abcdef, ...]
 */
function readBitmapExact(bitmap) {
  const {width, height} = bitmap;
  const gl = makeCanvas().getContext("webgl2");
  if (!gl) return null;
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
  gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  const pixels = new Uint32Array(width * height);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(pixels.buffer)); // row 0 = texture row 0 = image top: no flip
  const error = gl.getError();
  gl.getExtension("WEBGL_lose_context")?.loseContext(); // free the GPU context now instead of waiting for garbage collection
  if (error) throw new Error(`Reading a ${width}x${height} image failed (WebGL error ${error})`);
  return pixels;
}

/**
 * Near-pure function (draws on a scratch canvas). Pixels of a bitmap read through a 2D canvas. Opaque and fully
 * transparent pixels are exact; semi-transparent ones can change slightly (the canvas stores premultiplied alpha).
 *
 * @param {ImageBitmap} bitmap
 * @returns {Uint32Array} (height*width) 0xAABBGGRR
 *
 * @example readBitmap2d(await createImageBitmap(pngBlob)) // Uint32Array [0xff0000ff, ...]
 */
function readBitmap2d(bitmap) {
  const canvas = Object.assign(makeCanvas(), {width: bitmap.width, height: bitmap.height});
  const context = canvas.getContext("2d");
  context.drawImage(bitmap, 0, 0);
  return new Uint32Array(context.getImageData(0, 0, bitmap.width, bitmap.height).data.buffer);
}

/**
 * Query (reads the file; may log a console warning). Decode an image file (PNG, GIF first frame, JPEG, WebP, ...) into
 * pixels, exactly via WebGL2. Without WebGL2 it reads through a 2D canvas and warns in the console, because
 * semi-transparent pixels may then shift slightly.
 *
 * @param {Blob} file
 * @returns {Promise<{width: number, height: number, pixels: Uint32Array}>} pixels (height*width) 0xAABBGGRR
 *
 * @example await pixelsFromImageFile(await blobFromPixels(Uint32Array.of(0x01abcdef), 1, 1)) // {width: 1, height: 1, pixels: Uint32Array [0x01abcdef]}
 */
export async function pixelsFromImageFile(file) {
  const bitmap = await createImageBitmap(file, {premultiplyAlpha: "none", colorSpaceConversion: "none"});
  const {width, height} = bitmap;
  let pixels = readBitmapExact(bitmap);
  if (!pixels) {
    console.warn("No WebGL2: reading the image through a 2D canvas, so semi-transparent pixels may change slightly");
    pixels = readBitmap2d(bitmap);
  }
  bitmap.close();
  return {width, height, pixels};
}
