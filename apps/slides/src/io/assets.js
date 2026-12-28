/**
 * Images in the deck: reading files into data URLs, adding them to deck.assets, and inserting image elements.
 */
import {app, edit, currentSlide, editableElements} from "../lib/state/app.svelte.js";
import {image, newId} from "../lib/model/deck.js";

const INSERT_FRACTION = 0.7;  // a new image fills at most this share of the slide, leaving a margin, as presentation programs do

/**
 * Query. Read a File or Blob as a data URL.
 *
 * @param {Blob} file
 * @returns {Promise<string>}
 */
export function readAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(`Could not read ${file.name ?? "file"}: ${reader.error?.message}`));
    reader.readAsDataURL(file);
  });
}

/**
 * Query. The natural size of an image data URL.
 *
 * @param {string} data - data URL
 * @returns {Promise<{w: number, h: number}>}
 */
export function imageSize(data) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({w: img.naturalWidth, h: img.naturalHeight});
    img.onerror = () => reject(new Error("The file is not an image this browser can show"));
    img.src = data;
  });
}

/**
 * Command. Store an image in deck.assets (outside undo history: assets are only added while editing; unused ones are
 * dropped on save). Returns its id.
 *
 * @param {{mime: string, name: string, data: string}} asset
 * @returns {string}
 */
export function addAsset(asset) {
  const id = newId("img");
  app.deck.assets[id] = asset;
  return id;
}

/**
 * Pure function. The box of an image fitted inside a fraction of the slide, centred (or centred on a point).
 *
 * @param {{w: number, h: number}} natural - image size in pixels
 * @param {{w: number, h: number}} slide - slide size
 * @param {{x: number, y: number}} [center]
 * @returns {{x: number, y: number, w: number, h: number}}
 *
 * @example fitBox({w: 2000, h: 1000}, {w: 1280, h: 720}) // {x: 192, y: 136, w: 896, h: 448}
 * @example fitBox({w: 100, h: 50}, {w: 1280, h: 720}) // {x: 590, y: 335, w: 100, h: 50}
 */
export function fitBox(natural, slide, center = {x: slide.w / 2, y: slide.h / 2}) {
  const scale = Math.min(1, slide.w * INSERT_FRACTION / natural.w, slide.h * INSERT_FRACTION / natural.h);
  const w = Math.round(natural.w * scale), h = Math.round(natural.h * scale);
  return {x: Math.round(center.x - w / 2), y: Math.round(center.y - h / 2), w, h};
}

/**
 * Command. Add image files to the slide being edited (one undo step), selecting them. Several images are offset so
 * they do not cover each other exactly.
 *
 * @param {Blob[]} files
 * @param {{x: number, y: number}} [center] - slide point to centre the first image on
 * @returns {Promise<object[]>} the new elements
 */
export async function insertImageFiles(files, center) {
  const CASCADE = 24;  // slide units between cascaded images
  const loaded = [];
  for (const file of files) {
    const data = await readAsDataURL(file);
    loaded.push({file, data, size: await imageSize(data)});
  }
  const elements = loaded.map(({file, data, size}, i) => {
    const assetId = addAsset({mime: file.type || "image/png", name: file.name ?? "image", data});
    const box = fitBox(size, app.deck.size, center);
    return image(assetId, {...box, x: box.x + i * CASCADE, y: box.y + i * CASCADE, name: file.name ?? "Image"});
  });
  if (!elements.length) return [];
  edit("Insert image", () => editableElements().push(...elements));
  app.selection = elements.map(el => el.id);
  return elements;
}

/**
 * Query. Ask the user for image files: the File System Access picker where it exists, else a hidden file input.
 * Resolves with an empty list when the user cancels.
 *
 * @param {boolean} [multiple]
 * @returns {Promise<File[]>}
 */
export async function pickImageFiles(multiple = true) {
  if (window.showOpenFilePicker) {
    try {
      const handles = await showOpenFilePicker({multiple, types: [{description: "Images", accept: {"image/*": [".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".avif", ".bmp"]}}]});
      return Promise.all(handles.map(handle => handle.getFile()));
    } catch (error) {
      if (error.name === "AbortError") return [];  // the user closed the picker
      throw error;
    }
  }
  return pickWithInput("image/*", multiple);
}

/**
 * Query. Open a hidden <input type=file> and resolve with the chosen files (empty when cancelled).
 *
 * @param {string} accept
 * @param {boolean} multiple
 * @returns {Promise<File[]>}
 */
export function pickWithInput(accept, multiple) {
  return new Promise(resolve => {
    const input = Object.assign(document.createElement("input"), {type: "file", accept, multiple});
    input.addEventListener("change", () => resolve([...input.files]));
    input.addEventListener("cancel", () => resolve([]));
    input.click();
  });
}

/** Command. Pick images from the computer and insert them on the current slide. */
export async function insertImagesFromComputer() {
  if (!currentSlide()) return;
  await insertImageFiles(await pickImageFiles());
}
