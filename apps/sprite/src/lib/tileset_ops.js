/**
 * Tileset operations shared by the Tiles pane and the Tileset dialog: cutting tiles out of pixels, removing duplicates,
 * building a tileset with its first tiles as one undo step, and keeping the editor's tile numbers valid after a delete.
 * Tile numbers start at 1; 0 means an empty map cell.
 */
import {sliceSheet} from "./io/sheet.js";

/**
 * Pure function. The pixels of a rectangle of an image.
 *
 * @param {Uint32Array} pixels - (H*W) 0xAABBGGRR
 * @param {number} width - W
 * @param {{x: number, y: number, w: number, h: number}} box - inside the image
 * @returns {Uint32Array} (box.h*box.w)
 *
 * @example cropPixels(Uint32Array.of(1, 2, 3, 4, 5, 6), 3, {x: 1, y: 0, w: 2, h: 2}) // Uint32Array [2, 3, 5, 6]
 */
export function cropPixels(pixels, width, {x, y, w, h}) {
  const out = new Uint32Array(w * h);
  for (let row = 0; row < h; row++) out.set(pixels.subarray((y + row) * width + x, (y + row) * width + x + w), row * w);
  return out;
}

/**
 * Pure function. Cut an image into tiles, row-major, keeping empty (fully transparent) cells too: a map often needs a
 * blank tile. Cells that do not fit fully are ignored.
 *
 * @param {Uint32Array} pixels - (H*W) 0xAABBGGRR @param {number} width @param {number} height
 * @param {number} tileWidth @param {number} tileHeight
 * @returns {Uint32Array[]} each (tileHeight*tileWidth)
 *
 * @example cutTiles(Uint32Array.of(1, 0, 0, 2), 2, 2, 1, 1) // [Uint32Array [1], Uint32Array [0], Uint32Array [0], Uint32Array [2]]
 */
export const cutTiles = (pixels, width, height, tileWidth, tileHeight) => sliceSheet(pixels, width, height, tileWidth, tileHeight, {skipEmpty: false});

/**
 * Pure function. Tiles with the same pixels as an earlier tile (or as one of `existing`) removed, order kept.
 *
 * @param {Uint32Array[]} tiles
 * @param {Uint32Array[]} [existing] - tiles already in the tileset
 * @returns {{tiles: Uint32Array[], skipped: number}} the new unique tiles, and how many were left out
 *
 * @example dedupeTiles([Uint32Array.of(1), Uint32Array.of(2), Uint32Array.of(1)]) // {tiles: [Uint32Array [1], Uint32Array [2]], skipped: 1}
 * @example dedupeTiles([Uint32Array.of(1), Uint32Array.of(3)], [Uint32Array.of(1)]) // {tiles: [Uint32Array [3]], skipped: 1}
 */
export function dedupeTiles(tiles, existing = []) {
  const seen = new Set(existing.map(tile => tile.join()));
  const unique = tiles.filter(tile => { const key = tile.join(); return !seen.has(key) && seen.add(key); });
  return {tiles: unique, skipped: tiles.length - unique.length};
}

/**
 * Pure function. The tile number whose pixels equal `tile`, or 0 when none does.
 *
 * @param {Uint32Array[]} tiles @param {Uint32Array} tile
 * @returns {number} 1-based tile number, 0 for none
 *
 * @example findTile([Uint32Array.of(1), Uint32Array.of(2)], Uint32Array.of(2)) // 2
 * @example findTile([Uint32Array.of(1)], Uint32Array.of(9)) // 0
 */
export function findTile(tiles, tile) {
  const key = tile.join();
  return tiles.findIndex(other => other.join() === key) + 1;
}

/**
 * Pure function. A tile number after tile `removed` was deleted: the deleted number becomes empty (0), higher numbers
 * shift down by one.
 *
 * @param {number} value @param {number} removed
 * @returns {number}
 *
 * @example renumberAfterRemove(5, 3) // 4
 * @example renumberAfterRemove(3, 3) // 0
 * @example renumberAfterRemove(2, 3) // 2
 */
export const renumberAfterRemove = (value, removed) => (value === removed ? 0 : value > removed ? value - 1 : value);

/**
 * Command (undoable, one step). Create the tileset with its first tiles. Writes the tileset in one transaction, so a
 * single Undo removes it (createTileset then addTiles would be two steps).
 *
 * @param {Doc} doc - a document without a tileset
 * @param {number} tileWidth @param {number} tileHeight
 * @param {Uint32Array[]} tiles
 */
export function createTilesetWithTiles(doc, tileWidth, tileHeight, tiles) {
  if (doc.tileset) throw new Error("The sprite already has a tileset");
  doc.transact("New tileset", () => { doc.tileset = {tileWidth, tileHeight, tiles}; });
}

/**
 * Command (undoable). Add an empty tilemap layer above the active layer and make it the active one, in Map mode.
 *
 * @param {Editor} ed - its document has a tileset
 */
export function addTilemapLayer(ed) {
  ed.layerId = ed.doc.addLayer("tiles", ed.doc.layers.findIndex(layer => layer.id === ed.layer.id));
  ed.tileMode = "map";
}

/**
 * Command (undoable). Delete the primary tile and keep the editor's tile numbers valid: the primary stays on the same
 * position (the next tile moves into it), the secondary follows its tile.
 *
 * @param {Editor} ed
 */
export function deletePrimaryTile(ed) {
  const removed = ed.primaryTile;
  ed.doc.removeTile(removed);
  ed.secondaryTile = renumberAfterRemove(ed.secondaryTile, removed);
  ed.primaryTile = Math.min(removed, ed.doc.tileset.tiles.length);
}

/**
 * Command (undoable). Add the selection's area of the flattened frame as a new tile. The area must have the tile's size.
 * A tile with the same pixels is selected instead of added twice. Says what happened in the status line.
 *
 * @param {Editor} ed - its document has a tileset
 */
export function tileFromSelection(ed) {
  const box = ed.selection?.bounds, {tileWidth, tileHeight, tiles} = ed.doc.tileset;
  if (!box) return ed.say("Select an area first");
  if (box.w !== tileWidth || box.h !== tileHeight) return ed.say(`The selection is ${box.w} x ${box.h}; tiles are ${tileWidth} x ${tileHeight}`);
  const tile = cropPixels(ed.flatten(), ed.doc.width, box);
  const same = findTile(tiles, tile);
  if (same) {
    ed.primaryTile = same;
    return ed.say(`Same as tile ${same}`);
  }
  ed.primaryTile = ed.doc.addTiles([tile], "Tile from selection");
  ed.say(`Added tile ${ed.primaryTile}`);
}
