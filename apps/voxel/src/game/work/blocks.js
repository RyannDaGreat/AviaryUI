/**
 * The Beehive block (owner msg 253): a straw skep on a plank stand, in four facings (the dark door faces the player who places it). Crops within
 * HIVE_REACH blocks of one grow quicker (work/hives.js, rules.js `hiveFactor`; sim.js asks). `registerWorkBlocks` runs once at the end of blocks.js,
 * so no older block id moves; every block here is `late` and `noItem`, and the root block gets its item in work/items.js.
 */
import {turnBox} from "../sundries/blockdefs.js";

/** Tiles reused from other groups: planks for the stand, straw for the skep, dark soil for the door. */
const PLANKS = "oak_planks", STRAW = "hay_side", DOOR = "tilled_wet_top";
/** Letters of the four facings, as in the keeps. */
const FACING_LETTERS = "nesw";
/** Pure function. A box with one tile on every face. @example box(0, 0, 0, 4, 4, 4, "t")[6].length // 6 */
const box = (x0, y0, z0, x1, y1, z1, tile) => [x0, y0, z0, x1, y1, z1, Array(6).fill(tile)];

/** The skep's boxes in 16ths, door toward -z: stand, three stepped courses, a knob and the dark door. */
export const BEEHIVE_BOXES = [box(3, 0, 3, 13, 2, 13, PLANKS), box(2, 2, 2, 14, 6, 14, STRAW), box(3, 6, 3, 13, 10, 13, STRAW), box(5, 10, 5, 11, 13, 11, STRAW), box(7, 13, 7, 9, 15, 9, STRAW), box(6, 2, 1, 10, 4, 2, DOOR)];

/**
 * Command. Registers the Beehive block in four facings (appends to the registry).
 *
 * @param {Function} def - blocks.js `def`
 * @param {Function} registerTile - blocks.js `registerTile(name, color)`
 * @param {Record<string, number>} ID - key to id, read when a click places a facing
 */
export function registerWorkBlocks(def, registerTile, ID) {
  const color = "#d8b85a";
  for (let f = 0; f < 4; f++) {
    const boxes = BEEHIVE_BOXES.map(b => turnBox(b, f)).map(b => [...b.slice(0, 6), b[6].map(n => registerTile(n, color))]);
    def(f ? `beehive_${FACING_LETTERS[f]}` : "beehive", "Beehive", PLANKS, {late: true, noItem: true, hive: true, shape: "box", opaque: false, lightBlock: 0, facing: f, item: "beehive", hardness: 0.8, tool: "axe", sound: "grass",
      color, cat: "function", boxes, desc: "Crops within 10 blocks grow quicker. Place it near a field. Right click with an empty hand for a jar of honey, one a day.",
      placeVia: (hit, facing) => ID[(facing + 2) % 4 ? `beehive_${FACING_LETTERS[(facing + 2) % 4]}` : "beehive"]});
  }
}
