/**
 * Blocks of the biomes-and-enemies work: the glowing mushroom fen, crystal caves and geodes, the keep, and the underground layers.
 * blocks.js calls `registerBiomes2Blocks(def, blocks, ID)` once, after the last register call and before the derived typed arrays,
 * so no older block id moves. Every tile name used here has a painter in biomes2/tiles.js (paintTiles throws for a missing one).
 *
 * Flags this file introduces (read by other modules):
 *   lock   key colour ("brass", "regent") a locked door needs; biomes2/use.js opens the door when the held item is that key
 *   seal   which boss sleeps on this floor sigil ("keep", "spore", "geode") or "spent" once the boss is dead
 */
import {ICE_SHINE} from "../formations/blockdefs.js";
import {lanternBoxes} from "../finds/lanterns.js";

/** Crystal colours beyond the three of the base game: [key, display name, colour]. Together with rose, amber and teal they match the six hue bins of the light engine. */
export const NEW_CRYSTALS = [["violet", "Violet", "#9a5cf0"], ["azure", "Azure", "#4a8cff"], ["jade", "Jade", "#5ae08a"]];
/** Light level of a crystal block and of a crystal spike (spikes are a little dimmer). */
const CRYSTAL_LIGHT = 12, SPIKE_LIGHT = 9;
/** Mushroom cap colours of the fen: [key, display name, colour, light]. */
export const MOON_CAPS = [["blue", "Blue", "#4a7aff", 11], ["violet", "Violet", "#9a5af0", 11], ["pink", "Pink", "#f060c0", 10]];

/**
 * Command. Registers every block of this work (appends to the registry).
 *
 * @param {Function} def - blocks.js `def`
 * @param {object[]} blocks - the block registry
 * @param {Record<string, number>} ID - block key to id
 * @param {Function} registerTile - blocks.js `registerTile(name, colour)` (the hanging lantern's frame boxes need tile layers)
 */
export function registerBiomes2Blocks(def, blocks, ID, registerTile) {
  const plant = (key, name, color, o = {}) => def(key, name, key, {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", cat: "plants", replaceable: true, attached: "floor", boxes: [[3, 0, 3, 13, 14, 13]], color, drop: key, ...o});

  /* ----- the glowing mushroom fen ----- */
  def("moonturf", "Moon Turf", {top: "moonturf_top", bottom: "dirt", side: "moonturf_side"}, {hardness: 0.6, tool: "spade", sound: "grass", color: "#5a5ad0", drop: "dirt", light: 9, grassy: true});
  def("lumstem", "Glow Stem", {top: "lumstem_top", bottom: "lumstem_top", side: "lumstem_side"}, {hardness: 0.6, tool: "axe", sound: "wood", color: "#c8d4f4", cat: "wood"});
  for (const [k, n, c, light] of MOON_CAPS) def(`lumcap_${k}`, `${n} Glowcap Block`, `lumcap_${k}`, {hardness: 0.5, tool: "axe", sound: "wood", color: c, cat: "wood", light});
  def("lumgill", "Glow Gills", "lumgill", {hardness: 0.4, tool: "axe", sound: "wood", color: "#8ad8ff", cat: "wood", light: 12});
  plant("sporegrass", "Spore Grass", "#5a64d8", {light: 6, drop: "moon_spore", dropChance: 0.2, boxes: [[2, 0, 2, 14, 13, 14]]});
  plant("lumbell", "Glow Bell", "#7ad0ff", {light: 11, boxes: [[4, 0, 4, 12, 15, 12]]});

  /* ----- crystals and geodes ----- */
  for (const [k, n, c] of NEW_CRYSTALS) {
    def(`crystal_${k}`, `${n} Crystal`, `crystal_${k}`, {hardness: 1.6, sound: "crystal", color: c, light: CRYSTAL_LIGHT, opaque: false, alpha: "blend", shiny: ICE_SHINE, lightBlock: 1, cat: "light", tier: 1});
    def(`spike_${k}`, `${n} Crystal Spike`, `spike_${k}`, {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0.6, sound: "crystal", color: c, light: SPIKE_LIGHT, cat: "light", attached: "floor", boxes: [[3, 0, 3, 13, 12, 13]], tier: 0});
  }
  def("geode_shell", "Agate Rock", "geode_shell", {hardness: 1.3, sound: "crystal", color: "#b8a8cc", cat: "stone", drop: "agate_chip", dropMin: 1, dropMax: 2});

  /* ----- the keep ----- */
  def("keep_brick", "Keep Bricks", "keep_brick", {hardness: 2.2, color: "#6a6c88", cat: "build"});
  def("keep_tile", "Keep Tile", "keep_tile", {hardness: 2, color: "#4e5068", cat: "build"});
  def("keep_trim", "Gilded Trim", "keep_trim", {hardness: 2, sound: "metal", color: "#c8a455", cat: "build"});
  def("chain", "Iron Chain", "chain_link", {shape: "rope", solid: false, opaque: false, alpha: "cutout", hardness: 0.3, tool: "any", sound: "metal", color: "#7c808c", climb: true, cat: "build", boxes: [[6, 0, 6, 10, 16, 10]], attached: "ceiling_or_rope"});
  def("hang_lantern", "Hanging Lantern", "lantern", {shape: "box", boxes: lanternBoxes(registerTile, "iron", true), solid: false, opaque: false, alpha: "cutout", hardness: 0.4, tool: "any", sound: "metal", color: "#f0b84a", light: 14, cat: "light", attached: "ceiling", chain: "chain"}); // chain: it also hangs from a chain (a keep hall drops them on chains)
  def("lock_brass", "Brass-Locked Door", "lock_brass", {hardness: -1, sound: "metal", color: "#5a4636", cat: "build", lock: "brass", noItem: true});
  def("lock_regent", "Regent-Locked Door", "lock_regent", {hardness: -1, sound: "metal", color: "#4a3a5a", cat: "build", lock: "regent", noItem: true});
  def("spike_plate", "Spike Plate", "spike_plate", {shape: "box", boxes: [[0, 0, 0, 16, 5, 16]], solid: false, opaque: false, lightBlock: 0, hardness: 1, tool: "pick", sound: "metal", color: "#6a6c78", damage: 3, cat: "build", attached: "floor"});
  for (const [k, c] of [["keep", "#9a5af0"], ["spore", "#4fd6c0"], ["geode", "#ff6fae"]]) def(`seal_${k}`, "Boss Seal", `seal_${k}`, {hardness: -1, sound: "stone", color: c, light: 9, cat: "light", noItem: true, seal: k});
  def("seal_spent", "Spent Seal", "seal_spent", {hardness: 1.5, sound: "stone", color: "#5a5c66", cat: "build", seal: "spent"});
  def("tome_shelf", "Tome Shelf", {top: "oak_planks", bottom: "oak_planks", side: "tome_shelf"}, {hardness: 1, tool: "axe", sound: "wood", color: "#5a4636", cat: "build", container: 27, loot: "shelf", openSound: "page_flip"});
  def("keep_chest", "Keep Chest", {top: "keep_chest_top", bottom: "keep_chest_top", side: "keep_chest_side"}, {hardness: 1.5, tool: "axe", sound: "wood", color: "#5a4030", cat: "function", container: 27, loot: "keep"});

  /* ----- underground layers ----- */
  def("lushmoss", "Lush Moss", "lushmoss", {hardness: 0.4, tool: "spade", sound: "grass", color: "#4a9a52"});
  def("berry_vine", "Glow Berry Vine", "berry_vine", {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", color: "#ffb43c", light: 10, cat: "light", attached: "ceiling", climb: true, boxes: [[3, 0, 3, 13, 16, 13]], replaceable: true, drop: "berries", dropChance: 0.6});
  def("magmarock", "Magma Rock", "magmarock", {hardness: 2.4, tier: 1, sound: "stone", color: "#ff7a2a", cat: "stone", light: 10, drop: "slag_chunk"});
  def("frostrock", "Frost Rock", "frostrock", {hardness: 1.4, sound: "stone", color: "#9fb4c8", cat: "stone"});
}
