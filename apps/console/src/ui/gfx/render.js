// Canvas helpers shared by the sprite and map editors: palette pixels into ImageData, the sprite sheet as a canvas,
// crisp one-device-pixel lines, and the theme colours a canvas draws with.
import {PALETTE, SHEET_W, SHEET_H, TILE, SHEET_TILES_X} from "../../machine/spec.js";

/** Palette colours as packed RGBA words in the machine's byte order, for writing whole pixels into ImageData. */
export const PALETTE_WORDS = (() => {
  const words = new Uint32Array(PALETTE.length), bytes = new Uint8Array(words.buffer);
  PALETTE.forEach(({rgb}, i) => bytes.set([...rgb, 255], i * 4));
  return words;
})();

/** Flag colours (palette indices) for flags 0-7: red, orange, yellow, green, sky, lavender, pink, peach. */
export const FLAG_COLOURS = [8, 9, 10, 11, 12, 13, 14, 15];

/**
 * Command. Writes a grid of colour indices into an ImageData of the same size (one pixel per value).
 *
 * @param {Uint8Array} data - w*h colour indices 0-15
 * @param {ImageData} image - w x h, written in place
 * @returns {ImageData} image
 *
 * @example // paintIndexed(region, new ImageData(8, 8)) → an 8x8 picture of the tile
 */
export function paintIndexed(data, image) {
  const words = new Uint32Array(image.data.buffer);
  for (let i = 0; i < data.length; i++) words[i] = PALETTE_WORDS[data[i] & 15];
  return image;
}

/**
 * Command. Draws the whole sprite sheet into a 128x128 canvas (made once, then reused).
 *
 * @param {Uint8Array} gfx - 128*128 colour indices
 * @param {HTMLCanvasElement} [canvas] - reuse this canvas
 * @returns {HTMLCanvasElement} 128 x 128
 *
 * @example // sheetCanvas(getCart().gfx) → a canvas to drawImage tiles from
 */
export function sheetCanvas(gfx, canvas = Object.assign(document.createElement("canvas"), {width: SHEET_W, height: SHEET_H})) {
  const context = canvas.getContext("2d");
  context.putImageData(paintIndexed(gfx, context.createImageData(SHEET_W, SHEET_H)), 0, 0);
  return canvas;
}

/**
 * Pure function. The sheet pixel of a tile's top-left corner.
 *
 * @param {number} tile - 0-255
 * @returns {number[]} [x, y] in sheet pixels
 *
 * @example tileOrigin(17) // [8, 8]
 */
export function tileOrigin(tile) {
  return [(tile % SHEET_TILES_X) * TILE, Math.floor(tile / SHEET_TILES_X) * TILE];
}

/**
 * Query. The theme colours a canvas draws with, read from the CSS tokens on the root element.
 *
 * @returns {{line: string, strong: string, accent: string, text: string, canvas: string, panel: string, background: string, artGrid: string, artGridStrong: string}}
 */
export function themeColours() {
  const style = getComputedStyle(document.documentElement), token = name => style.getPropertyValue(`--${name}`).trim();
  return {line: token("line"), strong: token("strong-line"), accent: token("accent"), text: token("text"), canvas: token("canvas"), panel: token("panel"), background: token("background"),
    artGrid: token("art-grid"), artGridStrong: token("art-grid-strong")};
}

/**
 * Command. Calls `callback` whenever the theme (data-theme or data-family on the root) changes.
 *
 * @param {() => void} callback
 * @returns {() => void} stops watching
 */
export function onThemeChange(callback) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {attributes: true, attributeFilter: ["data-theme", "data-family"]});
  return () => observer.disconnect();
}

/**
 * Command. Sizes a canvas's backing store to its CSS size times the device pixel ratio and returns a context that
 * draws in CSS pixels. Returns the ratio too, for snapping lines to device pixels.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {number} width - CSS pixels
 * @param {number} height - CSS pixels
 * @returns {{context: CanvasRenderingContext2D, ratio: number}}
 */
export function fitCanvas(canvas, width, height) {
  const ratio = devicePixelRatio || 1;
  const backW = Math.round(width * ratio), backH = Math.round(height * ratio);
  if (canvas.width !== backW || canvas.height !== backH) Object.assign(canvas, {width: backW, height: backH});
  const context = canvas.getContext("2d");
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.imageSmoothingEnabled = false;
  return {context, ratio};
}

/**
 * Pure function. A CSS-pixel coordinate moved to the centre of its device pixel, so a one-device-pixel line is crisp.
 *
 * @param {number} value - CSS pixels
 * @param {number} ratio - device pixels per CSS pixel
 * @returns {number}
 *
 * @example crisp(10, 1) // 10.5
 * @example crisp(10, 2) // 10.25
 */
export function crisp(value, ratio) {
  return (Math.round(value * ratio) + 0.5) / ratio;
}

/**
 * Command. Strokes one-device-pixel lines on a CSS-pixel context: vertical lines at each x of `xs` from y0 to y1 and
 * horizontal lines at each y of `ys` from x0 to x1.
 *
 * @param {CanvasRenderingContext2D} context
 * @param {number} ratio - device pixel ratio (fitCanvas)
 * @param {number[]} xs
 * @param {number[]} ys
 * @param {{x0: number, y0: number, x1: number, y1: number}} span
 * @param {string} colour
 */
export function strokeGrid(context, ratio, xs, ys, {x0, y0, x1, y1}, colour) {
  context.beginPath();
  for (const x of xs) { const cx = crisp(x, ratio); context.moveTo(cx, y0); context.lineTo(cx, y1); }
  for (const y of ys) { const cy = crisp(y, ratio); context.moveTo(x0, cy); context.lineTo(x1, cy); }
  context.lineWidth = 1 / ratio;
  context.strokeStyle = colour;
  context.stroke();
}

/**
 * Command. Strokes a crisp one-device-pixel box just inside a CSS-pixel rectangle (dashed when `dash` is given).
 *
 * @param {CanvasRenderingContext2D} context
 * @param {number} ratio
 * @param {{x: number, y: number, w: number, h: number}} rect - CSS pixels
 * @param {string} colour
 * @param {number[]} [dash] - dash pattern in CSS pixels
 */
export function strokeBox(context, ratio, {x, y, w, h}, colour, dash = []) {
  const left = crisp(x, ratio), top = crisp(y, ratio), right = crisp(x + w - 1 / ratio, ratio), bottom = crisp(y + h - 1 / ratio, ratio);
  context.setLineDash(dash);
  context.lineWidth = 1 / ratio;
  context.strokeStyle = colour;
  context.strokeRect(left, top, right - left, bottom - top);
  context.setLineDash([]);
}

/**
 * Pure function. A readable label for a colour index: "8 red".
 *
 * @param {number} index - 0-15
 * @returns {string}
 *
 * @example colourLabel(8) // "8 red"
 */
export function colourLabel(index) {
  return `${index} ${PALETTE[index].name}`;
}
