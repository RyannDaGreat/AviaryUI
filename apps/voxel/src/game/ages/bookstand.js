/**
 * The pedestal of a linking book: the block definition side. A linking book is rare and sits on a stand of its own: a two step plinth, a
 * shaft with bronze collars, and a desk with a wine cloth and a lip, lit by a soft light. The block is only the stand (a few boxes, merged into
 * the chunk meshes like every box block). The book on it is a rig (bookrig.js) that bookstands.js puts on top of each stand near the player, so
 * it can open on its hinge. One more box, clear (alpha 0), fills the space the book takes so the crosshair can aim at the book.
 *
 * `upgradeBookBlocks` runs once at the end of the block registry: it gives every block that links (flag `ageUse: "book"`, and the two books of
 * Undermere) the stand's boxes, tiles and light and marks it `bookStand`. Block ids do not change.
 */
import {bookArt} from "./bookinfo.js";

/** Height of the desk top above the cell floor (16ths): where the book lies. */
export const REST_Y = 9;
/** Block light of a stand (0..15): a soft glow, a little less than a torch. */
export const STAND_LIGHT = 6;
/** Tile names of the stand. `age_clear` is alpha 0 everywhere but one texel, so its box is aimed at but not seen. */
export const STAND_TILES = {plinth: "age_plinth", trim: "age_plinth_trim", cloth: "age_cloth", clear: "age_clear"};
/** The book's footprint and height above the desk in 16ths, with a little margin: the aim box. */
const BOOK_BOX = [1, REST_Y, 1, 15, 16, 15];

/**
 * Pure function. The boxes of a stand (16ths of a block), each with the six tile layers of its faces (+x -x +y -y +z -z), the aim box
 * last.
 *
 * @param {{plinth: number, trim: number, cloth: number, clear: number}} layer - tile layer numbers
 * @returns {number[][]} [x0, y0, z0, x1, y1, z1, layers]
 *
 * @example standBoxes({plinth: 1, trim: 2, cloth: 3, clear: 4}).length // 8
 * @example standBoxes({plinth: 1, trim: 2, cloth: 3, clear: 4})[4][6] // [2, 2, 3, 2, 2, 2]: the desk, cloth on top
 */
export function standBoxes({plinth, trim, cloth, clear}) {
  const all = n => Array(6).fill(n);
  return [
    [1, 0, 1, 15, 1, 15, all(plinth)],
    [2, 1, 2, 14, 2, 14, all(plinth)],
    [4, 2, 4, 12, 3, 12, all(trim)],
    [5, 3, 5, 11, 7, 11, all(plinth)],
    [2, 8, 2, 14, 9, 14, [trim, trim, cloth, trim, trim, trim]],
    [4, 7, 4, 12, 8, 12, all(trim)],
    [2, 9, 13, 14, 10, 14, all(trim)],
    [...BOOK_BOX, all(clear)],
  ];
}

/** Collision boxes of a stand (16ths): the plinth, the shaft and the desk. The book's space does not block you. */
export const STAND_COLLIDE = [[1, 0, 1, 15, 2, 15], [4, 2, 4, 12, 9, 12], [2, 8, 2, 14, 10, 14]];

/**
 * Pure function. Whether a block definition is a linking book's stand.
 *
 * @param {{ageUse?: string, umUse?: string}} d
 * @returns {boolean}
 *
 * @example isBookBlock({ageUse: "book"}) // true
 * @example isBookBlock({umUse: "book_city"}) // true
 * @example isBookBlock({ageUse: "lever"}) // false
 */
export const isBookBlock = d => d.ageUse === "book" || !!d.umUse?.startsWith("book_");

/**
 * Command. Turns every linking book block of the registry into a stand: boxes, collision, tiles, light, and `bookStand` = the book art
 * ({id, cover, trim, look}). Call once, after the last block is defined and before the derived tables are built.
 *
 * @param {object[]} blocks - the registry
 * @param {(name: string, color: string) => number} registerTile
 */
export function upgradeBookBlocks(blocks, registerTile) {
  const layer = {plinth: registerTile(STAND_TILES.plinth, "#cfc8b8"), trim: registerTile(STAND_TILES.trim, "#7a5a36"), cloth: registerTile(STAND_TILES.cloth, "#7a2c3a"), clear: registerTile(STAND_TILES.clear, "#000000")};
  const boxes = standBoxes(layer);
  for (const d of blocks) {
    if (!isBookBlock(d)) continue;
    const id = d.ageTo ?? (d.umUse === "book_library" ? "home" : "undermere");
    Object.assign(d, {shape: "box", boxes, collide: STAND_COLLIDE, alpha: "cutout", opaque: false, light: Math.max(d.light, STAND_LIGHT), bookStand: bookArt(id, {cover: d.color})});
  }
}
