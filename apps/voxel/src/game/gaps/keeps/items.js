/**
 * Items and recipes of the keeps (storage and useful decor): the block items of blocks.js, eight Music Discs and the Backpack. Registered at
 * the very end of items.js (not inside registerGapItems) so saved item ids never move.
 */
import {blocks} from "../../blocks.js";
import {DISCS, discItemKey} from "./rules.js";

/** Dye that colours each disc's label in its recipe (the label colour of rules.js DISCS, as a dye of the game). */
const DISC_DYE = {brook: "blue", lantern: "yellow", dune: "orange", frost: "teal", deep: "purple", market: "red", moon: "pink", harbour: "green"};
/** Coal a disc is pressed from, and the stack size of a disc (one tune each). */
const DISC_COAL = 3, DISC_STACK = 1;

/**
 * Command. Registers the keep items and their recipes.
 *
 * @param {object} reg
 * @param {Function} reg.item - items.js `item(key, name, kind, o)`
 * @param {Function} reg.R - items.js recipe adder `R(out, n, ins, station)`
 */
export function registerKeepsItems({item, R}) {
  for (const bl of blocks) if (bl.keep) item(bl.key, bl.name, "block", {block: bl.id, cat: bl.cat, desc: bl.desc});
  for (const d of DISCS) {
    item(discItemKey(d.key), `Music Disc (${d.name})`, "material", {stack: DISC_STACK, icon: {kind: "music_disc", c1: d.label}, desc: `${d.blurb}. Play it in a jukebox.`});
    R(discItemKey(d.key), 1, [["coal", DISC_COAL], ["gnome_coin", 1], [`dye_${DISC_DYE[d.key]}`, 1]], "bench");
  }
  item("backpack", "Backpack", "gadget", {stack: 1, icon: {kind: "backpack", c1: "#b5703c", c2: "#6a4a2a"}, desc: "Right click to open 27 extra slots. Keep it in your pack."});

  R("trash_can", 1, [["iron_ingot", 3]], "bench");
  R("jukebox", 1, [["#plank", 8], ["copper_ingot", 2]], "bench");
  R("armor_stand", 1, [["stick", 6], ["#plank", 2]], "bench");
  R("mailbox", 1, [["iron_ingot", 2], ["#plank", 1]], "bench");
  R("scarecrow", 1, [["hay_bale", 1], ["stick", 3], ["hide", 1]], "bench");
  R("statue", 1, [["stone", 4]], "saw");
  R("sundial", 1, [["stone", 4], ["copper_ingot", 1], ["sunstone", 1]], "bench");
  R("piggy_bank", 1, [["clay", 4], ["dye_pink", 1]], "kiln");
  R("backpack", 1, [["hide", 6], ["rope", 2], ["copper_ingot", 1]], "bench");
}
