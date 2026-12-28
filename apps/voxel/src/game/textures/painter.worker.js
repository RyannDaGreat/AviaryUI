/**
 * Tile painter worker: paints the whole tile array off the page's thread (textures.js paintTileArray: about two seconds for every block and its variants).
 * Message in: anything (one is sent, when the worker starts). Message out, once: {data, layout, materials} (see paintTileArray), buffers transferred.
 */
import {paintTileArray} from "../textures.js";

self.onmessage = () => {
  const tiles = paintTileArray();
  self.postMessage(tiles, [tiles.data.buffer, tiles.materials.buffer]);
};
