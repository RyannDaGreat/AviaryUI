/**
 * Blocks of the keeps (storage and useful decor): Trash Can, Jukebox (empty and one block per disc, so the disc inside is saved, shared and
 * broken like any block), Armor Stand, Mailbox, Scarecrow, Statue, Sundial, Piggy Bank. The Barrel is an older block that gains storage (see
 * BARREL_FIELDS). `registerKeepBlocks({def, registerTile}, ID)` runs once at the end of blocks.js, so no older block id moves. Every block here is
 * `late` and `noItem` for the block-item loops of items.js; the root block of each kind carries `keep: true` and gets its item in
 * items.js `registerKeepItems`. Box faces use the order +x -x +y -y +z -z; a box's 7th element is the tile layer of each of its faces.
 *
 * Storage blocks use the game's `container` flag (blocks.js): right click opens the crate dialog, placing makes the empty slots, breaking spills
 * them, saves keep them and online play shares them (net/online.js `crate`). The Armor Stand and the Piggy Bank have it too, but gaps/keeps/runtime.js
 * answers their click first (armor onto the stand, coins into the bank) and the dialog is the fallback only for what it does not take.
 */
import {turnBox} from "../../sundries/blockdefs.js";
import {DISCS, discItemKey, KEEP_SLOTS} from "./rules.js";

/** Loot table of the storage blocks here (loot.js `none`): they start empty, so a block another player placed does not show random loot when opened first. */
const NO_LOOT = "none";

/** Fields the older Barrel block of blocks.js gains (blocks.js spreads them into its def): storage like the Storage Crate. */
export const BARREL_FIELDS = {cat: "function", container: KEEP_SLOTS, loot: NO_LOOT, openSound: "barrel_open", desc: "Holds 27 stacks. Right click to open."};
const FACING_LETTERS = "nesw";
const WOOD = {hardness: 1.2, tool: "axe", sound: "wood"}, IRON = {hardness: 2, tool: "pick", sound: "metal"}, STONE = {hardness: 2, tool: "pick", sound: "stone"};
/** Tiles reused from other groups: planks for posts, brushed steel for fittings, hay for straw, brass for the gnomon, stone brick for plinths. */
const PLANKS = "oak_planks", STEEL = "fm_steel", HAY = "hay_side", BRASS = "bell_brass";

/** Pure function. Six copies of a tile name (a box that shows one tile on every face). @example all("a").length // 6 */
const all = tile => Array(6).fill(tile);
/** Pure function. A box with one tile on every face. @example b(0, 0, 0, 4, 4, 4, "t")[6][0] // "t" */
const b = (x0, y0, z0, x1, y1, z1, tile) => [x0, y0, z0, x1, y1, z1, all(tile)];
/** Pure function. A box with a tile for its sides, its top and bottom, and the front (-z) face: faces [+x, -x, +y, -y, +z, -z]. */
const bf = (x0, y0, z0, x1, y1, z1, side, top, front) => [x0, y0, z0, x1, y1, z1, [side, side, top, top, side, front ?? side]];

/**
 * Command. Registers the keep blocks (appends to the registry).
 *
 * @param {{def: Function, registerTile: Function}} api - blocks.js helpers
 * @param {Record<string, number>} ID - blocks.js key to id (read by the placement functions after registration)
 */
export function registerKeepBlocks({def, registerTile}, ID) {
  const own = {late: true, noItem: true};
  const root = {...own, keep: true};
  /** Boxes with tile names turned into tile layers (each box's tiles take the block colour as their fallback colour). */
  const layered = (boxes, color) => boxes.map(box => [...box.slice(0, 6), box[6].map(n => registerTile(n, color))]);
  const model = {shape: "box", opaque: false, lightBlock: 0};
  /** A box model in one facing. */
  const plain = (key, name, boxes, o) => def(key, name, o.tile ?? PLANKS, {...root, ...o, ...model, item: key, boxes: layered(boxes, o.color)});
  /** A box model in four facings (front to n, e, s, w); the root is the n one, a click places the one facing the player. */
  const faced = (key, name, boxes, o) => {
    for (let f = 0; f < 4; f++) {
      def(f ? `${key}_${FACING_LETTERS[f]}` : key, name, o.tile ?? PLANKS, {...(f ? own : root), ...o, ...model, facing: f, item: key, boxes: layered(boxes.map(box => turnBox(box, f)), o.color),
        placeVia: (hit, facing) => ID[(facing + 2) % 4 ? `${key}_${FACING_LETTERS[(facing + 2) % 4]}` : key]});
    }
  };

  plain("trash_can", "Trash Can", [bf(3, 0, 3, 13, 11, 13, "keep_bin_side", "keep_bin_side"), bf(2, 11, 2, 14, 13, 14, "keep_bin_side", "keep_bin_top"), bf(7, 13, 7, 9, 14, 9, "keep_bin_side", "keep_bin_top")],
    {...IRON, color: "#586c64", cat: "function", desc: "Bins what you hold. Empty hand takes it back."});

  const jukeTiles = top => ({top, bottom: "keep_juke_side", side: "keep_juke_side"});
  def("jukebox", "Jukebox", jukeTiles("keep_juke_top"), {...root, ...WOOD, color: "#84503a", cat: "function", desc: "Right click with a music disc to play it."});
  for (const d of DISCS) {
    def(`jukebox_${d.key}`, "Jukebox", jukeTiles(`keep_juke_top_${d.key}`), {...own, ...WOOD, color: "#84503a", cat: "function", item: "jukebox", drop: "jukebox", bonusDrop: [discItemKey(d.key), 1],
      desc: `Playing the ${d.name} disc. Right click to take it out.`});
  }

  plain("armor_stand", "Armor Stand", [b(3, 0, 3, 13, 2, 13, PLANKS), b(7, 2, 7, 9, 14, 9, PLANKS), b(5, 5, 7, 11, 6, 9, PLANKS), b(3, 10, 7, 13, 12, 9, PLANKS), b(6, 14, 6, 10, 16, 10, STEEL)],
    {...WOOD, color: "#a07a4c", container: KEEP_SLOTS, loot: NO_LOOT, cat: "function", desc: "Right click with armor to hang it. Empty hand takes it all."});

  faced("mailbox", "Mailbox", [b(7, 0, 7, 9, 9, 9, PLANKS), bf(3, 9, 3, 13, 15, 14, "keep_mail_side", "keep_mail_side", "keep_mail_front"), b(13, 11, 6, 14, 16, 8, "keep_mail_flag")],
    {...IRON, color: "#3e649c", container: KEEP_SLOTS, loot: NO_LOOT, openSound: "mailbox_open", cat: "function", desc: "Holds 27 stacks. Friends online can leave things in it."});

  plain("scarecrow", "Scarecrow", [b(7, 0, 7, 9, 3, 9, PLANKS), b(4, 3, 5, 12, 9, 11, "keep_shirt"), b(1, 7, 7, 15, 9, 9, "keep_shirt"), bf(5, 9, 5, 11, 13, 11, "keep_sack", "keep_sack", "keep_face"),
    b(3, 13, 3, 13, 14, 13, "keep_hat"), b(5, 14, 5, 11, 16, 11, "keep_hat"), b(0, 7, 7, 1, 9, 9, HAY), b(15, 7, 7, 16, 9, 9, HAY)],
    {...WOOD, color: "#a6563f", cat: "build", desc: "A straw figure on a post. Decoration."});

  faced("statue", "Statue", [b(2, 0, 2, 14, 2, 14, "keep_plinth"), bf(4, 2, 4, 12, 9, 12, "keep_statue", "keep_statue", "keep_statue_front"), bf(5, 9, 5, 11, 14, 11, "keep_statue", "keep_statue", "keep_statue_front"),
    b(7, 11, 3, 9, 12, 5, "keep_beak"), b(3, 4, 5, 4, 10, 11, "keep_statue"), b(12, 4, 5, 13, 10, 11, "keep_statue")],
    {...STONE, color: "#969490", cat: "build", desc: "A stone penguin on a plinth. Decoration."});

  plain("sundial", "Sundial", [b(4, 0, 4, 12, 10, 12, "keep_dial_side"), bf(2, 10, 2, 14, 12, 14, "keep_dial_side", "keep_dial_top"), b(7, 12, 3, 9, 13, 13, BRASS), b(7, 13, 3, 9, 14, 8, BRASS)],
    {...STONE, color: "#969490", cat: "function", desc: "Right click in daylight to read the time from its shadow."});

  faced("piggy_bank", "Piggy Bank", [bf(3, 3, 4, 13, 10, 14, "keep_pig", "keep_pig_top", "keep_pig_front"), b(6, 4, 2, 10, 7, 4, "keep_pig_snout"), b(4, 10, 4, 6, 12, 6, "keep_pig_snout"), b(10, 10, 4, 12, 12, 6, "keep_pig_snout"),
    b(4, 0, 5, 6, 3, 7, "keep_pig"), b(10, 0, 5, 12, 3, 7, "keep_pig"), b(4, 0, 11, 6, 3, 13, "keep_pig"), b(10, 0, 11, 12, 3, 13, "keep_pig"), b(7, 8, 14, 9, 9, 15, "keep_pig")],
    {...IRON, hardness: 0.6, color: "#ee9eaa", container: KEEP_SLOTS, loot: NO_LOOT, cat: "function", desc: "Right click with coins to save them, anything else to take some."});
}
