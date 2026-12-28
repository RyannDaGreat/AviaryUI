/**
 * Flattening the live document (Doc) into pixels: the editor's view of composite.js, which works on ProjectData.
 */
import {tilesToPixels, blendInto} from "./composite.js";
import {celKey} from "./doc.svelte.js";

/**
 * Query (reads the document). The pixels a layer shows in a frame (tiles rendered through the tileset), or null.
 *
 * @param {import("./doc.svelte.js").Doc} doc @param {{id:number, kind:string}} layer @param {number} frameId
 * @returns {Uint32Array|null} (height*width) pixels
 */
export function docLayerPixels(doc, layer, frameId) {
  const buf = doc.cels.get(celKey(layer.id, frameId));
  if (!buf) return null;
  return layer.kind === "tiles" ? tilesToPixels(buf, doc.width, doc.height, doc.tileset) : buf;
}

/**
 * Query (reads the document). Flatten layers of one frame, bottom to top. `floating` (lifted pixels being moved) is
 * drawn over its layer at its offset.
 *
 * @param {import("./doc.svelte.js").Doc} doc
 * @param {number} frameId
 * @param {{layers?: object[], floating?: {layerId:number, pixels:Uint32Array, dx:number, dy:number}|null, all?: boolean}} [options]
 *   layers: which layers (default every layer); all: include hidden layers
 * @returns {Uint32Array} (height*width) pixels
 */
export function flattenDoc(doc, frameId, {layers = doc.layers, floating = null, all = false} = {}) {
  const out = new Uint32Array(doc.width * doc.height);
  for (const layer of layers) {
    if (!all && !layer.visible) continue;
    const pixels = docLayerPixels(doc, layer, frameId);
    if (pixels) blendInto(out, pixels, layer.opacity);
    if (floating && floating.layerId === layer.id) blendInto(out, shifted(floating.pixels, doc.width, doc.height, floating.dx, floating.dy), layer.opacity);
  }
  return out;
}

/**
 * Pure function. A buffer moved by (dx, dy) on the same canvas; what moves off is cut.
 *
 * @example shifted(Uint32Array.of(1, 2, 3, 4), 2, 2, 1, 0) // Uint32Array [0, 1, 0, 3]
 */
export function shifted(buf, w, h, dx, dy) {
  if (!dx && !dy) return buf;
  const out = new buf.constructor(w * h);
  for (let y = 0; y < h; y++) {
    const ty = y + dy;
    if (ty < 0 || ty >= h) continue;
    for (let x = 0; x < w; x++) {
      const tx = x + dx;
      if (tx >= 0 && tx < w) out[ty * w + tx] = buf[y * w + x];
    }
  }
  return out;
}
