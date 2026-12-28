/**
 * Image helpers: decode a user's file, fit an image into a field's aspect ratio.
 */

/**
 * Query. Decode an image file into a bitmap.
 *
 * @param {File} file
 * @returns {Promise<ImageBitmap>}
 * @throws {Error} When the browser cannot decode the file.
 */
export async function loadImageFile(file) {
  try {
    return await createImageBitmap(file);
  } catch (error) {
    throw new Error(`Cannot read ${file.name} as an image (${error.message}).`);
  }
}

/**
 * Pure function. Where to draw a source box inside a target box: cover (fill, crop the overflow), contain (fit
 * whole, leave margins) or stretch (fill, distort).
 *
 * @param {number} sw - source width
 * @param {number} sh - source height
 * @param {number} tw - target width
 * @param {number} th - target height
 * @param {"cover"|"contain"|"stretch"} fit
 * @returns {{x: number, y: number, w: number, h: number}}
 *
 * @example fitRect(100, 100, 200, 100, "contain") // {x: 50, y: 0, w: 100, h: 100}
 * @example fitRect(100, 100, 200, 100, "cover")   // {x: 0, y: -50, w: 200, h: 200}
 * @example fitRect(100, 100, 200, 100, "stretch") // {x: 0, y: 0, w: 200, h: 100}
 */
export function fitRect(sw, sh, tw, th, fit) {
  if (fit === "stretch") return {x: 0, y: 0, w: tw, h: th};
  const scale = fit === "cover" ? Math.max(tw / sw, th / sh) : Math.min(tw / sw, th / sh);
  const w = sw * scale, h = sh * scale;
  return {x: (tw - w) / 2, y: (th - h) / 2, w, h};
}

/**
 * Command (creates a canvas). Draw an image into a new canvas of the target size.
 *
 * @param {CanvasImageSource & {width: number, height: number}} image
 * @param {number} w
 * @param {number} h
 * @param {"cover"|"contain"|"stretch"} fit
 * @returns {HTMLCanvasElement}
 */
export function fitImage(image, w, h, fit) {
  const canvas = Object.assign(document.createElement("canvas"), {width: w, height: h});
  const r = fitRect(image.width, image.height, w, h, fit);
  canvas.getContext("2d").drawImage(image, r.x, r.y, r.w, r.h);
  return canvas;
}

const OPAQUE = 250;  // alpha (0..255) at or above this counts as fully opaque: antialiased edges of a cut-out have lower alpha
const TRANSPARENCY_PROBE = 256;  // px: the longest side of the copy used to look for transparent pixels
const DARK = 128;  // luminance (0..255) below which an opaque picture's pixel becomes wall

/**
 * Query. Does an image have any transparent or semi-transparent pixel? (A cut-out logo does; a photo does not.)
 *
 * @param {CanvasImageSource & {width: number, height: number}} image
 * @returns {boolean}
 *
 * @example hasTransparency(photoBitmap) // false
 * @example hasTransparency(logoWithTransparentBackground) // true
 */
export function hasTransparency(image) {
  const scale = Math.min(1, TRANSPARENCY_PROBE / Math.max(image.width, image.height));
  const w = Math.max(1, Math.round(image.width * scale)), h = Math.max(1, Math.round(image.height * scale));
  const ctx = Object.assign(document.createElement("canvas"), {width: w, height: h}).getContext("2d", {willReadFrequently: true});
  ctx.drawImage(image, 0, 0, w, h);
  const {data} = ctx.getImageData(0, 0, w, h);
  for (let i = 3; i < data.length; i += 4) if (data[i] < OPAQUE) return true;
  return false;
}

/**
 * Command (rewrites the canvas in place). Make a canvas's alpha mean "wall": opaque pixels darker than mid-grey keep
 * their alpha, every other pixel becomes transparent. For importing a picture with no transparency as walls, so its
 * dark shapes become walls instead of the whole picture.
 *
 * @param {HTMLCanvasElement} canvas - RGBA picture; its alpha is replaced
 * @returns {HTMLCanvasElement} the same canvas
 *
 * @example darkToAlpha(canvasOfBlackLineArtOnWhite) // the lines are walls, the white paper is open water
 */
export function darkToAlpha(canvas) {
  const ctx = canvas.getContext("2d", {willReadFrequently: true});
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height), data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const luminance = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    if (luminance >= DARK) data[i + 3] = 0;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
