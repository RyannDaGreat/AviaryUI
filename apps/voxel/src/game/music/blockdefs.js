/**
 * The music box blocks. A blank `music_box` records the music of the place where it is used: right click turns it into
 * `music_box_<theme>` (one block id per theme, so the recording is saved, shared and broken like any block, no extra save data). A recorded box
 * plays its theme on repeat for anybody within BOX_RANGE blocks (Terraria's music box does the same). Right click a recorded box to wipe it.
 *
 * blocks.js calls `registerMusicBlocks(def)` once, before the derived typed arrays, so no older block id moves. All tiles are reused (paper,
 * planks, bookshelf, lumen), nothing new needs painting. Only the blank box has an item; a recorded box drops the blank one.
 */
import {THEMES} from "./themes.js";

const BOX_SHAPE = [[2, 0, 3, 14, 9, 13]];
const BASE = {shape: "box", boxes: BOX_SHAPE, opaque: false, hardness: 0.8, tool: "axe", sound: "wood", cat: "function", color: "#b88a52"};

/** Key of the box recorded with a theme. */
export const boxKey = theme => `music_box_${theme}`;

/**
 * Command. Registers the blank box and one recorded box per theme (appends to the registry).
 *
 * @param {Function} def - the registry's `def(key, name, tiles, options)`
 */
export function registerMusicBlocks(def) {
  def("music_box", "Music Box", {top: "age_paper", bottom: "oak_planks", side: "bookshelf"}, {...BASE, musicBox: "blank", desc: "Right click to record this place's music, again to wipe it."});
  for (const [theme, {name, box}] of Object.entries(THEMES)) {
    if (box === false) continue; // the themes of places (places.js) have no recorded box: a block id appended now would be one more id to freeze
    def(boxKey(theme), `Music Box (${name})`, {top: "lumen", bottom: "oak_planks", side: "bookshelf"}, {...BASE, light: 5, musicBox: theme, drop: "music_box", noItem: true, desc: `A music box playing ${name}. Right click to wipe it.`});
  }
}
