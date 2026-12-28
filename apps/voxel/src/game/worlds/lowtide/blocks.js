/**
 * Blocks and items of Low Tide. `registerLowTideBlocks(def)` is called once from blocks.js after every other registration (ids are appended,
 * older ids never move); `defineLowTideItems(item, blocks, R)` once at the very end of items.js. Every block here is `late` and `noItem` for
 * the block-item loops of items.js (an item made there would shift the ids of later items in old saves); the items are made in
 * `defineLowTideItems`, flagged by `ltItem`.
 *
 * PALETTE (premise: "Rust orange, bone white, bottle green"): rust only on wrecks, bone white on coral, bone and Highdry walls, bottle green
 * on Highdry roofs, glass, weed and the ferry's paint. Every block key starts with `lt_` (the generator's contract).
 * An `ageUse` value names what the right button does; ages/manager.js hands the ones it does not know (lt_page, lt_still, lt_clock) to the runtime (runtime.js).
 */
import {LOWTIDE_AGE} from "./age.js";

/** Light of a vent mouth: a warm glow a few blocks round, enough to find the Smokers in the dark trench. */
const VENT_LIGHT = 12;
/** Light of the tide clock's face: a faint brass glow so the clock reads in the dark cabin. */
const CLOCK_LIGHT = 5;
/** Wet sand sheen (shaders/chunk.js `shiny` 0.4 = wet rock: a grazing sky sheen, so the night sky glints in it). */
const WET_SHINE = 0.4;
/** A lectern's box (the page stand): sixteenths of a block. */
const BOX_STAND = [[2, 0, 2, 14, 10, 14]];
/** Hunger an orange gives back (20 = a full bar). */
const ORANGE_HUNGER = 4;

/**
 * Command. Registers every block of Low Tide.
 *
 * @param {Function} def - the registry's def(key, name, tiles, options)
 */
export function registerLowTideBlocks(def) {
  const own = {late: true, noItem: true, ltItem: true};
  const ground = {...own, tool: "spade", cat: "nature"};
  def("lt_wet_sand", "Wet Sand", "lt_wet_sand", {...ground, hardness: 0.6, sound: "gravel", color: "#8a7656", shiny: WET_SHINE, desc: "Sand the sea just left. At night the stars show in it."});
  def("lt_ripple_sand", "Ripple Sand", {top: "lt_ripple_sand", bottom: "lt_sand_side", side: "lt_sand_side"}, {...ground, hardness: 0.5, sound: "gravel", color: "#d8c690", desc: "Sea floor sand, still in the ripples the water drew."});
  def("lt_mud", "Seabed Mud", "lt_mud", {...ground, hardness: 0.6, sound: "gravel", color: "#4a4036", desc: "Grey-brown mud from the sea bottom. It smells of salt and iron."});
  def("lt_bone_sand", "Bone Sand", "lt_bone_sand", {...ground, hardness: 0.5, sound: "gravel", color: "#e6e0cc", desc: "Sand ground out of white coral."});
  def("lt_salt_crust", "Salt Crust", "lt_salt_crust", {...own, hardness: 0.8, tool: "pick", sound: "stone", color: "#eef0ea", cat: "nature", desc: "A hard white crust of salt from the brine lakes."});
  def("lt_vent_rock", "Vent Rock", "lt_vent_rock", {...own, hardness: 2.2, sound: "stone", color: "#3a302e", cat: "stone", desc: "Black rock round the hot vents. Warm to the touch."});
  def("lt_vent_mouth", "Vent Mouth", {top: "lt_vent_mouth", bottom: "lt_vent_rock", side: "lt_vent_rock"}, {...own, hardness: 2.4, sound: "stone", color: "#ff8a3a", light: VENT_LIGHT, cat: "light", desc: "The open top of a vent that never cooled."});
  def("lt_sulfur", "Sulfur Crust", "lt_sulfur", {...own, hardness: 0.8, sound: "stone", color: "#d8c040", cat: "nature", desc: "Yellow crust that grows round the vents."});
  def("lt_stair_stone", "Stair Stone", "lt_stair_stone", {...own, hardness: 3, sound: "stone", color: "#2e3a4e", cat: "stone", desc: "Dark cut stone of the Hadal Stair. Every edge is square."});
  def("lt_stair_glyph", "Marked Stair Stone", "lt_stair_glyph", {...own, hardness: 3, sound: "stone", color: "#3a4a62", cat: "stone", desc: "Stair stone with a cut mark nobody can read."});
  def("lt_road", "Seabed Road", "lt_road", {...own, hardness: 1.8, sound: "stone", color: "#6e6c66", cat: "stone", desc: "Flagstones of a road on the sea floor, older than the sea."});

  const metal = {...own, hardness: 2.5, sound: "metal", cat: "build"};
  def("lt_rust_plate", "Rusted Hull Plate", "lt_rust_plate", {...metal, color: "#b0582a", desc: "Rusted wreck steel. Melt two in a furnace for an iron ingot."});
  def("lt_rust_ribs", "Hull Ribs", "lt_rust_ribs", {...metal, color: "#7a3a22", desc: "The frame of a ship, rusted dark."});
  def("lt_hull_green", "Painted Hull", "lt_hull_green", {...metal, color: "#2f6a50", desc: "Ferry steel under bottle green paint, chipped to rust."});
  def("lt_cabin_wall", "Cabin Wall", "lt_cabin_wall", {...metal, color: "#e4ded0", desc: "White painted steel of a ferry's cabins."});
  def("lt_porthole", "Porthole", "lt_porthole", {...metal, opaque: false, alpha: "blend", lightBlock: 0, color: "#5aa07a", shiny: true, desc: "Thick green glass in a square steel frame."});
  def("lt_deck_planks", "Deck Planks", "lt_deck_planks", {...own, hardness: 1.2, tool: "axe", sound: "wood", color: "#8a6a46", cat: "build", desc: "Salt-grey planks from a ship's deck."});
  def("lt_chain", "Rusted Chain", "lt_chain", {...own, shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 1, sound: "metal", color: "#8a4a2a", climb: true, boxes: [[6, 0, 6, 10, 16, 10]], cat: "build", desc: "Anchor chain, each link as long as a hand."});
  def("lt_bollard", "Mooring Post", {top: "lt_bollard_top", bottom: "lt_rust_ribs", side: "lt_rust_ribs"}, {...metal, shape: "box", boxes: [[4, 0, 4, 12, 14, 12]], opaque: false, color: "#7a3a22", desc: "An iron post on a wreck. Something is often tied to it."});

  def("lt_kelp_log", "Dried Kelp", {top: "lt_kelp_top", bottom: "lt_kelp_top", side: "lt_kelp_log"}, {...own, hardness: 0.8, tool: "axe", sound: "wood", color: "#7a5a30", cat: "wood", desc: "Kelp dried as hard as wood. It burns like paper."});
  def("lt_kelp_frond", "Kelp Frond", "lt_kelp_frond", {...own, opaque: false, alpha: "cutout", hardness: 0.2, tool: "any", sound: "leaves", color: "#8a6a38", cat: "wood", lightBlock: 1, drop: null, leaf: "oak", desc: "Dry brown fronds that roof the kelp vaults."});
  def("lt_bone_coral", "Bone Coral", "lt_bone_coral", {...own, hardness: 1, sound: "glass", color: "#ece6d6", cat: "nature", desc: "Dead white coral. It rings when hit, and something may hear."});
  def("lt_coral_branch", "Coral Branch", "lt_coral_branch", {...own, shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0.2, tool: "any", sound: "glass", color: "#f0ece0", attached: "floor", boxes: [[3, 0, 3, 13, 14, 13]], replaceable: true, cat: "plants", desc: "A white fan of coral."});
  def("lt_whale_bone", "Whale Bone", "lt_whale_bone", {...own, hardness: 1.4, sound: "stone", color: "#ddd4bc", cat: "nature", desc: "Bone from a whale the size of a hall."});
  def("lt_weed", "Bottle Weed", "lt_weed", {...own, shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", color: "#3a7a4a", attached: "floor", boxes: [[3, 0, 3, 13, 12, 13]], replaceable: true, cat: "plants", desc: "Green sea weed that holds on in the tide pools."});

  def("lt_plaster", "Highdry Plaster", "lt_plaster", {...own, hardness: 1.2, sound: "stone", color: "#e6e0d0", cat: "build", desc: "White lime plaster of the Highdry houses."});
  def("lt_roof_tile", "Bottle Tile", "lt_roof_tile", {...own, hardness: 1.2, sound: "stone", color: "#2f6a4a", cat: "build", desc: "Glazed green tiles of the Highdry roofs."});
  def("lt_bottle_glass", "Bottle Glass", "lt_bottle_glass", {...own, opaque: false, alpha: "blend", lightBlock: 0, hardness: 0.4, tool: "any", sound: "glass", color: "#4a9a6a", shiny: true, cat: "build", desc: "Green glass made of old bottles."});
  def("lt_orange", "Orange", "lt_orange", {...own, shape: "box", boxes: [[4, 4, 4, 12, 12, 12]], solid: false, opaque: false, alpha: "cutout", hardness: 0.1, tool: "any", sound: "leaves", color: "#f08a2a", drop: "lt_orange_fruit", cat: "plants", desc: "Oranges grow only on the Highdry peaks."});

  const fixed = {hardness: -1, drop: null, noItem: true, cat: "function"};
  def("lt_tide_clock", "Brass Tide Clock", {top: "lt_brass", bottom: "lt_brass", side: "lt_clock_face"}, {...fixed, sound: "metal", color: "#c8963a", light: CLOCK_LIGHT, ageUse: "lt_clock", desc: "A brass clock with eight marks. It does not tell the hour; it tells the sea."});
  def("lt_blanket", "Wet Blanket", {top: "lt_blanket_top", bottom: "lt_deck_planks", side: "lt_blanket_side"}, {...own, shape: "box", boxes: [[0, 0, 0, 16, 7, 16]], opaque: false, hardness: 0.4, tool: "any", sound: "cloth", color: "#5a6a7a", station: "cot", cat: "function", desc: "A damp grey blanket. Sleep on it to wake at dawn."});
  def("lt_still", "Drip Still", {top: "lt_still_top", bottom: "lt_brass", side: "lt_still_side"}, {...own, shape: "box", boxes: [[2, 0, 2, 14, 15, 14]], opaque: false, hardness: 1, sound: "metal", color: "#9ac0c8", ageUse: "lt_still", cat: "function", desc: "Salt water in, fresh water out. Right click to drink."});
  def("lt_page", "Logbook Page", {top: "lt_page_top", bottom: "oak_planks", side: "age_lectern_side"}, {...fixed, shape: "box", boxes: BOX_STAND, opaque: false, sound: "wood", color: "#e8dcb8", ageUse: "lt_page"});
  def("lt_mural", "Mural Stone", {top: "lt_stair_stone", bottom: "lt_stair_stone", side: "lt_mural"}, {...fixed, sound: "stone", color: "#4a5a72", ageUse: "lt_page"});
  def(`link_book_${LOWTIDE_AGE.id}`, `Linking Book: ${LOWTIDE_AGE.name}`, {top: "lt_book_top", bottom: "oak_planks", side: "age_lectern_side"},
    {...fixed, shape: "box", boxes: BOX_STAND, opaque: false, sound: "wood", color: LOWTIDE_AGE.cover, ageUse: "book", ageTo: LOWTIDE_AGE.id});
}

/**
 * Command. Registers the items of Low Tide: one per block flagged `ltItem`, the orange, the linking book; and the recipes (rusted plate
 * smelts to iron, the drip still from glass and a pail).
 *
 * @param {Function} item - the registry's item(key, name, kind, options)
 * @param {object[]} blocks - the block registry
 * @param {Function} R - the registry's recipe function R(out, n, ingredients, station)
 */
export function defineLowTideItems(item, blocks, R) {
  for (const b of blocks) if (b.ltItem) item(b.key, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
  item("lt_orange_fruit", "Orange", "food", {hunger: ORANGE_HUNGER, icon: {kind: "food", c1: "#f08a2a"}, desc: "A Highdry orange. Sweet, and good against a diet of dried fish."});
  item(`book_${LOWTIDE_AGE.id}`, `Linking Book: ${LOWTIDE_AGE.name}`, "book", {stack: 1, age: LOWTIDE_AGE.id, icon: {kind: "age_book", c1: LOWTIDE_AGE.cover, c2: LOWTIDE_AGE.trim}});
  R("iron_ingot", 1, [["lt_rust_plate", 2]], "kiln");
  R("lt_still", 1, [["glass", 2], ["pail", 1]], "bench");
  R("lt_deck_planks", 4, [["lt_kelp_log", 2]]);
}
