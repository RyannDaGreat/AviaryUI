/*
  Photos attached to places. A chosen image is shrunk and stored as a JPEG data URL inside the project file, so the file stays one piece.
*/

export const PHOTO_MAX_EDGE_PX = 4096;  // the picture is redrawn on a canvas to store it as a JPEG: iOS Safari refuses canvases over 4096 x 4096 px
export const PHOTO_QUALITY = 0.82;

/**
 * Pure function. The size an image is shrunk to (never enlarged).
 * @param {number} width
 * @param {number} height
 * @param {number} maxEdge longest side allowed
 * @returns {{width: number, height: number}}
 * @example fitWithin(4000, 3000, 1024) // {width: 1024, height: 768}
 * @example fitWithin(800, 600, 1024) // {width: 800, height: 600}
 */
export function fitWithin(width, height, maxEdge) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return {width: Math.round(width * scale), height: Math.round(height * scale)};
}

/**
 * Query. Reads an image file and returns it shrunk, as a JPEG data URL. Throws a plain error if the file is not an image the browser can read.
 * @param {File} file
 * @returns {Promise<string>}
 */
export async function photoDataUrl(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch (error) {
    throw new Error(`"${file.name}" is not an image this browser can read.`, {cause: error});
  }
  const {width, height} = fitWithin(bitmap.width, bitmap.height, PHOTO_MAX_EDGE_PX);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d").drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", PHOTO_QUALITY);
}
