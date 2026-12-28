/**
 * DOM item and buff icons: canvases and data URLs made from the same art as the in-game sprites (itemart.js, buff_icons.js).
 * Everything is cached; unknown keys throw. Needs a browser (canvas), the drawing itself does not.
 */
import {ITEM} from "../data/items.js";
import {iconArt} from "./itemart.js";
import {buffArt} from "./buff_icons.js";

const cache = new Map();

/** Query (cached). The value for `id`, made by `make` on first use. */
function cached(id, make) {
  if (!cache.has(id)) cache.set(id, make());
  return cache.get(id);
}

/** Query. A canvas with the icon of an item, scaled by an integer factor with hard pixels. Throws for an unknown item. @returns {HTMLCanvasElement} */
export function itemIconCanvas(key, scale = 2) {
  if (!ITEM[key]) throw new Error(`itemIconCanvas: unknown item "${key}"`);
  return cached(`${key}@${scale}`, () => iconArt(key).scaled(scale).toCanvas());
}

/** Query. A data URL (PNG) of an item icon. */
export function itemIconURL(key, scale = 2) {
  return cached(`url:${key}@${scale}`, () => itemIconCanvas(key, scale).toDataURL());
}

/** Query. A data URL (PNG) of a buff icon. Throws for an unknown buff. */
export function buffIconURL(key, scale = 2) {
  return cached(`buff:${key}@${scale}`, () => buffArt(key).scaled(scale).toCanvas().toDataURL());
}
