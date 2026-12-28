/**
 * The picture on a shop sign: the inventory icon of an item (icons.js draws it in code), as a small canvas kept by item key. Used by the text
 * plane (landmarks/props.js) when a sign names an `icon`. Browser only: it makes canvases.
 */
import {iconPixels} from "../icons.js";
import {items, ITEM} from "../items.js";

/** Pixels of an icon on a sign (icons.js scales its 16 px sprites up by whole steps). */
const ICON_PIXELS = 32;
/** @type {Map<string, HTMLCanvasElement>} */
const CACHE = new Map();

/**
 * Command (allocates a canvas the first time). The icon of an item as a canvas.
 *
 * @param {string} key - item key
 * @returns {HTMLCanvasElement}
 * @throws {Error} for an unknown item
 */
export function shopIconCanvas(key) {
  let c = CACHE.get(key);
  if (c) return c;
  if (ITEM[key] === undefined) throw new Error(`shop sign: no item "${key}"`);
  c = document.createElement("canvas");
  c.width = c.height = ICON_PIXELS;
  c.getContext("2d").putImageData(new ImageData(iconPixels(items[ITEM[key]], ICON_PIXELS), ICON_PIXELS, ICON_PIXELS), 0, 0);
  CACHE.set(key, c);
  return c;
}
