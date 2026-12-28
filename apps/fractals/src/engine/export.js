/**
 * Offline rendering for export: pictures larger than the screen (drawn in tiles, so the graphics card never holds
 * more than one tile) and video frames. A separate renderer on a hidden canvas does the work, so the live view keeps its state.
 * Every sample of an export is jittered from the first one, so the result is anti-aliased and has depth of field.
 */
import {GLRenderer} from "./gl-renderer.js";
import {packUniforms} from "./scene.js";

/** Tile sizes the dialog offers, in pixels. A tile has to fit one texture (renderer.maxTextureSize, checked in tileSizeFor). */
export const TILE_SIZES = [256, 512, 1024, 2048];
export const DEFAULT_TILE = 512;

/**
 * Pure function. The tile edge to really use: the wanted one, but never above the graphics card's texture limit
 * (a hard limit: a larger texture cannot be made) and never above the image's longest side.
 *
 * @param {number} wanted - Wanted tile edge in pixels
 * @param {number} maxTexture - Largest texture edge the card makes
 * @param {number} width - Image width
 * @param {number} height - Image height
 * @returns {number}
 *
 * @example tileSizeFor(2048, 1024, 8000, 4000) // 1024
 * @example tileSizeFor(512, 16384, 300, 200) // 300
 */
export function tileSizeFor(wanted, maxTexture, width, height) {
  return Math.max(1, Math.min(wanted, maxTexture, Math.max(width, height)));
}

/**
 * Pure function. The tile origins (pixels from the bottom-left corner, the way the shader counts) covering an image.
 *
 * @param {number} width - Image width
 * @param {number} height - Image height
 * @param {number} tile - Tile edge
 * @returns {{x: number, y: number}[]} Rows from the top of the image down, left to right
 *
 * @example tileGrid(5, 3, 2).length // 6
 * @example tileGrid(4, 4, 4) // [{x: 0, y: 0}]
 */
export function tileGrid(width, height, tile) {
  const tiles = [];
  const rows = Math.ceil(height / tile), columns = Math.ceil(width / tile);
  for (let row = rows - 1; row >= 0; row--) for (let column = 0; column < columns; column++) tiles.push({x: column * tile, y: row * tile});
  return tiles;
}

/**
 * Command. Makes the hidden renderer used by exports. Await it, and call destroy() when the export ends.
 *
 * @returns {Promise<GLRenderer>}
 */
export async function createExportRenderer() {
  const renderer = new GLRenderer(document.createElement("canvas"));
  await renderer.ready;
  return renderer;
}

/** Command. Lets the page paint and handle clicks (the Cancel button) between GPU jobs. */
const pause = () => new Promise(resolve => setTimeout(resolve));

/**
 * Command. Draws a scene at a given size, tile by tile, into a 2D canvas context.
 *
 * @param {object} job - {renderer, scene, settings (shader settings: maxSteps, shadowSteps, aoSteps, detail, stepScale, maxDist),
 *   width, height, samples, tile, autofocus, context: CanvasRenderingContext2D of a canvas at least width x height,
 *   signal: AbortSignal, onProgress: (fraction 0..1) => void}
 * @returns {Promise<void>} Rejects with an AbortError when cancelled
 */
export async function renderImage({renderer, scene, settings, width, height, samples, tile, autofocus, context, signal, onProgress = () => {}}) {
  const edge = tileSizeFor(tile, renderer.maxTextureSize, width, height);
  if (renderer.width !== edge || renderer.height !== edge) renderer.setSize(edge, edge);
  const base = {width, height, settings};
  let focus;
  if (autofocus && scene.n.aperture > 0) {
    const probe = await renderer.probe(packUniforms(scene, {...base, sample: 0, mode: 1, probe: [width / 2, height / 2]}));
    if (probe.hitT > 0) focus = probe.hitT;
  }
  const tiles = tileGrid(width, height, edge);
  const total = tiles.length * samples;
  let done = 0;
  for (const {x, y} of tiles) {
    let uniforms;
    for (let sample = 0; sample < samples; sample++) {
      if (signal?.aborted) throw Object.assign(new Error("Export was cancelled."), {name: "AbortError"});
      uniforms = packUniforms(scene, {...base, tileX: x, tileY: y, sample, seed: sample + 1, mode: 2, focus});
      renderer.renderSample(uniforms, {width: edge, height: edge, accumulate: sample > 0});
      await renderer.sync();  // the WebGL backend blocks here; WebGPU returns a promise
      onProgress(++done / total);
      await pause();
    }
    const pixels = await renderer.readPixels(uniforms);
    // pixels are top row first, and the tile's top is at image row (height - y - edge); rows outside the image are cut off
    const top = height - y - edge;
    const cutTop = Math.max(0, -top);
    const visibleHeight = Math.min(edge, height - top) - cutTop, visibleWidth = Math.min(edge, width - x);
    context.putImageData(new ImageData(pixels, edge, edge), x, top, 0, cutTop, visibleWidth, visibleHeight);
  }
}

/**
 * Command. Makes a 2D canvas of the given size.
 *
 * @param {number} width - Pixels
 * @param {number} height - Pixels
 * @returns {HTMLCanvasElement}
 */
export function makeCanvas(width, height) {
  return Object.assign(document.createElement("canvas"), {width, height});
}

/**
 * Command. Whether the browser really holds a canvas of this size. Above its limit (in Chromium 16384 pixels on a side, and
 * 268 million pixels in all) the browser still hands out a canvas and a context, but silently ignores all drawing, so an export
 * would grind through every tile and save nothing. Draws one pixel in the far corner and reads it back (the corner is
 * painted over later by the last tile, so the probe leaves no trace). Changes one pixel of the canvas.
 *
 * @param {HTMLCanvasElement} canvas - Canvas made by makeCanvas
 * @returns {boolean}
 */
export function canvasHolds(canvas) {
  const context = canvas.getContext("2d");
  if (!context) return false;
  context.fillStyle = "#fff";
  context.fillRect(canvas.width - 1, canvas.height - 1, 1, 1);
  return context.getImageData(canvas.width - 1, canvas.height - 1, 1, 1).data[3] === 255;
}

/**
 * Command. Turns a canvas into a PNG blob. Throws a plain message when the browser could not hold the picture.
 *
 * @param {HTMLCanvasElement} canvas - Finished picture
 * @returns {Promise<Blob>}
 */
export async function canvasToPng(canvas) {
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  if (!blob || blob.size === 0) throw new Error(`The browser could not make a ${canvas.width} x ${canvas.height} picture. Try a smaller size.`);
  return blob;
}
