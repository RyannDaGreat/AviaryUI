/**
 * Blocks and tiles of the Backrooms levels beyond the Yellow Rooms. `registerLevelBlocks` is called from ../blocks.js after the Yellow Rooms'
 * and the mall's blocks (ids are appended, older ids never move); each level lists its own in assets.js: `blocks(def, own, blocks, ID)` and `tiles()`.
 * `lvl_` blocks belong to these levels (the portal is shared); a level reuses the game's ordinary blocks (concrete, parquet, plaster, glass,
 * furniture, doors) wherever one fits, so it only adds what the game has not got.
 */
import {ASSETS} from "./assets.js";

/**
 * Command. Registers blocks of the levels. The first call (`tail` false, from the middle of blocks.js) registers the shared portal and the rows
 * without `tail`; the second call (`tail` true, the last line of blocks.js) registers the rows marked `tail: true`. A saved block id never moves
 * (tests/registry_ids.mjs), so a level added after other things were appended must be a tail row.
 *
 * @param {Function} def @param {object[]} blocks @param {object} ID @param {boolean} [tail] - which rows to register
 */
export function registerLevelBlocks(def, blocks, ID, tail = false) {
  const own = {late: true, noItem: true, cat: "build"};
  if (!tail) def("lvl_portal", "Wrong Spot", "lvl_glitch", {...own, hardness: -1, drop: null, solid: false, opaque: false, color: "#586878", light: 3, liminal: "portal",
    desc: "The picture of this place slipped. Walk into it."});
  for (const a of ASSETS) if (!!a.tail === tail) a.blocks?.(def, own, blocks, ID);
}

/** Tiles that are partly clear (alpha 0 or 255 only), by name; each level lists its own in `cutout`. */
export const levelCutout = () => ASSETS.flatMap(a => a.cutout ?? []);

/** Query. Painters of every level tile: name -> (tile, colour, rng, name) painter (textures/recipes.js shape). */
export function levelTileRecipes() {
  const glitch = (t, c, r) => t.each((x, y) => { const row = (y * 5 + Math.floor(r() * 2)) % 7, n = r(); return row === 0 ? [180 + n * 60, 200 + n * 40, 210 + n * 30] : [70 + n * 40 + (x % 5 === 0 ? 20 : 0), 84 + n * 40, 96 + n * 44]; });
  return Object.assign({lvl_glitch: glitch}, ...ASSETS.map(a => a.tiles?.() ?? {}));
}
