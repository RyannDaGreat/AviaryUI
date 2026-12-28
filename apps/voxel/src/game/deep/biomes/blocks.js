/**
 * Blocks of the underground biomes (agents/plans/underground_biomes.md, section 9), one batch at a time. blocks.js calls
 * `registerUndergroundBlocks(def, batch)` once per biome at the very end of its registrations, so no saved block id ever moves: a later batch
 * adds its own call after this one and never edits an earlier batch's list. Each block's tile is a painter in deep/tiles.js.
 */

import {DIG_TABLES} from "./brushing.js";

/** Blocks of each biome (append new biomes at the end; the plan's build order is section 7), as [key, name, tile, options]. Append new batches at the end. */
import {SILK_BLOCKS} from "./silk_blocks.js";
import {GEODE_BLOCKS} from "./geode_blocks.js";
import {CATHEDRAL_BLOCKS} from "./cathedral_blocks.js";
import {ROOT_BLOCKS} from "./root_blocks.js";
import {LAVA_BLOCKS} from "./lava_blocks.js";
import {VEIN_BLOCKS} from "./vein_blocks.js";
import {HALL_BLOCKS} from "./hall_blocks.js";
import {GLOWCAP_BLOCKS} from "./glowcap_blocks.js";
import {SALT_BLOCKS} from "./salt_blocks.js";
import {FALLS_BLOCKS} from "./falls_blocks.js";
import {GLASS_BLOCKS} from "./glass_blocks.js";
import {ASH_BLOCKS} from "./ash_blocks.js";
import {SPORE_BLOCKS} from "./spore_blocks.js";
import {FIELD_BLOCKS} from "./field_blocks.js";
import {ORCHARD_BLOCKS} from "./orchard_blocks.js";
import {GARDEN_BLOCKS} from "./garden_blocks.js";
import {CAPS_BLOCKS} from "./caps_blocks.js";
import {SINTER_BLOCKS} from "./sinter_blocks.js";
import {RIB_BLOCKS} from "./rib_blocks.js";
import {MOON_BLOCKS} from "./moon_blocks.js";
import {CLAY_BLOCKS} from "./clay_blocks.js";
import {SPIRE_BLOCKS} from "./spire_blocks.js";

const BATCHES = {
  ash_dunes: [
    ["grey_ash", "Grey Ash", "grey_ash", {hardness: 0.5, tool: "spade", sound: "sand", color: "#aaa7a2", cat: "nature",
      desc: "Pale ash settled where the air is still. It ripples in dunes."}],
    ["ashbloom", "Ashbloom", "ashbloom", {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", color: "#b9b3c4",
      cat: "plants", replaceable: true, attached: "floor", boxes: [[3, 0, 3, 13, 12, 13]], drop: "ashbloom", desc: "A pale flower that grows in grey ash. Ash oxen graze it."}],
  ],
  lava_delta: [
    ["delta_slate", "Delta Slate", "delta_slate", {hardness: 2, sound: "stone", color: "#34383f", cat: "stone",
      desc: "Layered black slate from where lava runs out to the sea."}],
  ],
};

/** How much a snare line slows a body (a share of its speed; the Silk Web slows to 0.25, a snare is a thinner thing). Boats are slowed by it too (deep/biomes/glow_watch.js). */
export const SNARE_SLOW = 0.4;
/** Light levels of the glowworm lines. Thousands hang in one cave: at 5 each, their glow floods the whole cave and it is no longer dark. At these levels each line lights only its own cell and the one beside it. */
const GLOW_THREAD_LIGHT = 2, GLOW_SNARE_LIGHT = 1;

/** Amber blocks of the Fossil Gallery: a pale glow (light level) so a lump shows in a dark wall, and how hard they cut. */
const AMBER = {hardness: 1.6, tool: "pick", sound: "glass", color: "#e8a83a", cat: "stone", light: 3, lightColor: "#ffb347"};
/** Brushing a buried fossil takes this long (hardness 4 with the Dig Brush's speed 6 and BREAK_BASE 1.5: one second). */
const BRUSH_HARDNESS = 4;

/**
 * Blocks of the biomes built after the Lava Delta. Their items are NOT made by `registerUndergroundItems` (that call sits in the middle of items.js): each block
 * is marked `ugLate: <biome id>` and `registerBiomeItems` (deep/biomes/items.js) makes its item at the end of items.js.
 */
const LATE_BATCHES = {
  still_cenote: [
    ["pearl_bed", "Pearl Bed", "pearl_bed", {hardness: 0.6, tool: "spade", sound: "sand", color: "#d8cfc4", cat: "nature",
      desc: "Pale sand from a still lake bed, set with small pearls."}],
    ["lanternweed", "Lanternweed", "lanternweed", {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", color: "#5fe0d0", cat: "plants",
      replaceable: true, liquid: "water", level: 8, lightBlock: 2, light: 6, drop: "lanternweed", pickable: true, boxes: [[2, 0, 2, 14, 16, 14]],
      desc: "A lake bed weed that glows at the tips of its stalks."}],
  ],
  root_mat: [
    ["root_mat", "Root Mat", "root_mat", {hardness: 0.9, tool: "axe", sound: "wood", color: "#6b4a2a", cat: "nature",
      desc: "Tree roots woven thick as rope. Chop it with an axe."}],
  ],
  vein_terraces: [
    ["lodestone", "Lodestone", "lodestone", {hardness: 3, tool: "pick", tier: 3, sound: "stone", color: "#3b3f4c", cat: "stone",
      desc: "A dark, heavy vein that tugs at iron. Needs an iron pick."}],
    ["ore_lichen", "Ore Lichen", "ore_lichen", {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", color: "#8a9a86",
      cat: "plants", replaceable: true, attached: "floor", boxes: [[2, 0, 2, 14, 5, 14]], drop: "ore_lichen", desc: "Grey lichen flecked with copper. Orebeetles eat it and leave ore pellets."}],
  ],
  moon_meadow: [
    ["silverblade", "Silver Grass", "silverblade", {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", color: "#6f9f93",
      cat: "plants", replaceable: true, attached: "floor", boxes: [[2, 0, 2, 14, 10, 14]], drop: "silverblade", desc: "Pale silver grass from the Moon Meadow. A short tuft."}],
  ],
  ember_orchard: [
    ["ashsoil", "Ash Soil", "ashsoil", {hardness: 0.6, tool: "spade", sound: "dirt", color: "#4a3f3a", cat: "nature",
      desc: "Dark lava-warmed soil flecked with ember. Fire plants grow in it."}],
  ],
  column_hall: [
    ["hexstone", "Hex Stone", "hexstone", {hardness: 3, tool: "pick", tier: 4, sound: "stone", color: "#4a4850", cat: "stone",
      desc: "Six-sided column stone. Fireproof. Needs a slag pick to cut."}],
  ],
  glowworm_cave: [
    ["glow_thread", "Glowworm Thread", "glow_thread", {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", color: "#4fe0c4", lightColor: "#3fc8d8", light: GLOW_THREAD_LIGHT,
      cat: "light", attached: "ceiling", replaceable: true, drop: "glow_thread", boxes: [[6, 0, 6, 10, 16, 10]],
      desc: "A beaded silk thread that hangs from a ceiling and glows."}],
  ],
  glowworm294: [
    ["flowstone", "Flowstone", "flowstone", {hardness: 1.6, tool: "pick", sound: "stone", color: "#d6cdb8", cat: "stone",
      desc: "Banded limestone made by dripping water. Glowworm caves are built of it."}],
    ["glow_snare", "Snare Line", "glow_snare", {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", color: "#a8e4ee", lightColor: "#3fc8d8", light: GLOW_SNARE_LIGHT,
      cat: "nature", attached: "ceiling", replaceable: true, drop: "glow_thread", slow: SNARE_SLOW, boxes: [[5, 0, 5, 11, 16, 11]],
      desc: "A sticky glowworm line. It slows you. Cut it with a touch."}],
  ],
  silk294: SILK_BLOCKS,
  geode294: GEODE_BLOCKS,
  cathedral294: CATHEDRAL_BLOCKS,
  root294: ROOT_BLOCKS,
  lava294: LAVA_BLOCKS,
  vein294: VEIN_BLOCKS,
  column294: HALL_BLOCKS,
  glowcap294: GLOWCAP_BLOCKS,
  salt294: SALT_BLOCKS,
  glass294: GLASS_BLOCKS,
  field294: FIELD_BLOCKS,
  orchard294: ORCHARD_BLOCKS,
  garden294: GARDEN_BLOCKS,
  sinter294: SINTER_BLOCKS,
  ash294: ASH_BLOCKS,
  ribs294: RIB_BLOCKS,
  spires294: SPIRE_BLOCKS,
  caves290: [
    ["fossil_stone", "Fossil Stone", "fossil_stone", {hardness: 1.4, tool: "pick", sound: "stone", color: "#9a9486", cat: "stone", bonusDrop: ["fossil_bone", 0.15], // a bone now and then (dinosaurs/fossils.js)
      desc: "Grey stone printed with shells and ribs. Cuts like stone."}],
  ],
  caves290b: [
    ["hoard_chest", "Hoard Chest", {top: "hoard_chest_top", bottom: "hoard_chest_top", side: "hoard_chest_side"}, {hardness: 1.5, tool: "axe", sound: "wood", color: "#4a3a30", cat: "function", container: 27, loot: "hoard",
      desc: "A dark chest banded in gold. Something guards it."}],
  ],
  drip294: [
    ["travertine", "Travertine", "travertine", {hardness: 1, tool: "pick", sound: "stone", color: "#e4dcc8", cat: "stone",
      desc: "Pale layered limestone from the dams of cave pools."}],
    ["cave_pearl", "Cave Pearl", "cave_pearl", {shape: "box", boxes: [[5, 0, 5, 11, 6, 11], [6, 6, 6, 10, 7, 10]], solid: false, opaque: false, hardness: 0, tool: "any", sound: "glass", color: "#efe8f0", cat: "nature",
      replaceable: true, liquid: "water", level: 8, lightBlock: 2, light: 3, lightColor: "#e8e4ff", drop: "tide_pearl", pickable: true, hideItem: true,
      desc: "A round white pearl that grew in a pool under a drip."}],
  ],
  caves290c: [
    ["light_shaft", "Light Shaft", "light_shaft", {shape: "cube", solid: false, opaque: false, alpha: "blend", lightBlock: 0, light: 11, lightColor: "#ffe7a8", hardness: 0, tool: "any", drop: null, sound: "glass", color: "#f4e6b0", replaceable: true, cat: "nature",
      desc: "A column of pale light falling from a crack. Nothing to hold."}],
  ],
  caves290d: [
    ["bandit_strongbox", "Bandit Strongbox", {top: "strongbox_top", bottom: "strongbox_top", side: "strongbox_side"}, {hardness: 1.5, tool: "axe", sound: "wood", color: "#4a4640", cat: "function", container: 18, loot: "bandit_stash",
      desc: "An iron-banded box. Bandits keep their take in it."}],
    ["smuggler_cache", "Smuggler Cache", {top: "cache_top", bottom: "cache_top", side: "cache_side"}, {hardness: 1.5, tool: "axe", sound: "wood", color: "#3a4a4a", cat: "function", container: 18, loot: "smuggler",
      desc: "A tarred chest with teal bands. Smugglers hide it near water."}],
    ["cult_altar", "Cult Altar", {top: "altar_top", bottom: "altar_top", side: "altar_side"}, {hardness: 2.5, tool: "pick", sound: "stone", color: "#3a2a30", cat: "function", container: 9, loot: "cult",
      desc: "A black stone altar with a red mark. Offerings lie on it."}],
  ],
  ossuary294: [
    ["skull_wall", "Skull Wall", "skull_wall", {hardness: 1.4, tool: "pick", sound: "bone", color: "#d8d0b8", cat: "build",
      desc: "A wall of stacked skulls, laid in rows like bricks."}],
    ["bone_throne", "Bone Throne", {top: "throne_top", bottom: "throne_side", side: "throne_side"}, {hardness: 2, tool: "pick", sound: "bone", color: "#e3dccb", cat: "build",
      desc: "A bone seat with a red cushion. Fit for a bone king."}],
    ["soul_brazier", "Soul Brazier", {top: "brazier_top", bottom: "brazier_side", side: "brazier_side"}, {shape: "box", boxes: [[6, 0, 6, 10, 5, 10], [3, 5, 3, 13, 9, 13]], opaque: false, hardness: 0.6, tool: "pick", sound: "metal",
      color: "#60f0c8", lightColor: "#8fe8d0", light: 11, cat: "light", attached: "floor", desc: "An iron bowl of teal fire. It gives light and no heat."}],
  ],
  magma_chamber: [
    ["obsidian", "Obsidian", "obsidian", {hardness: 3, tool: "pick", tier: 2, sound: "glass", color: "#1c1824", cat: "stone",
      desc: "Black volcanic glass. Lava that cooled fast. Sharp when it breaks."}],
  ],
  rime_hollows: [
    ["glacier_ice", "Glacier Ice", "glacier_ice", {hardness: 0.9, sound: "glass", color: "#4aa6ee", opaque: false, alpha: "blend", lightBlock: 1, light: 7, lightColor: "#4f9fff", slip: true, cat: "nature",
      desc: "Deep blue ice that glows faintly. Slippery underfoot."}],
    ["lake_ice", "Lake Ice", "lake_ice", {hardness: 0.5, sound: "glass", color: "#b4dcf5", opaque: false, alpha: "blend", lightBlock: 1, slip: true, cat: "nature",
      desc: "Pale ice over the glacier lake. Slippery, and thin in places."}],
    ["frozen_fall", "Frozen Waterfall", "frozen_fall", {hardness: 0.9, sound: "glass", color: "#cfe9ff", opaque: false, alpha: "blend", lightBlock: 1, light: 9, lightColor: "#9fcfff", slip: true, cat: "nature",
      desc: "Water that froze as it fell. Pale blue, with long streaks."}],
    ["frozen_fur", "Frozen Fur", "frozen_fur", {hardness: 2.2, tool: "pick", sound: "snow", color: "#7a5238", cat: "nature", drop: "woolly_hide",
      desc: "Frozen brown fur. A pick cuts it free for woolly hide."}],
  ],
  salt_bed: [
    ["salt_crust", "Thin Salt Crust", "salt_crust", {hardness: 0.4, tool: "any", sound: "stone", color: "#c9bcb4", cat: "nature", drop: "rock_salt",
      desc: "Thin salt over a hollow. It holds one step, then gives way."}],
  ],
  fossil294: [
    ["fo_buried", "Buried Fossil", "fo_buried", {hardness: BRUSH_HARDNESS, tool: "brush", toolOnly: true, sound: "sand", color: "#c9b88e", cat: "nature", dropTable: DIG_TABLES.fo_buried,
      desc: "Bone in dust. Use a Dig Brush. A pick breaks it."}],
    ["fo_buried_shell", "Buried Shell", "fo_buried_shell", {hardness: BRUSH_HARDNESS, tool: "brush", toolOnly: true, sound: "sand", color: "#c4b48c", cat: "nature", dropTable: DIG_TABLES.fo_buried_shell,
      desc: "Dust with a shell print. Use a Dig Brush."}],
    ["fo_amber_clear", "Amber", "fo_amber_clear", {...AMBER, light: 6, desc: "Clear gold amber that glows a little. Cut with a pick."}],
    ["fo_amber_beetle", "Amber with a Beetle", "fo_amber_beetle", {...AMBER, desc: "Amber with a beetle caught in it, whole after all this time."}],
    ["fo_amber_fern", "Amber with a Fern", "fo_amber_fern", {...AMBER, desc: "Amber with a fern leaf caught in it."}],
    ["fo_amber_feather", "Amber with a Feather", "fo_amber_feather", {...AMBER, desc: "Amber with a feather caught in it."}],
    ["fo_tools", "Dig Tools", "fo_tools", {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0.2, tool: "any", sound: "wood", color: "#8a6a3e", cat: "build", replaceable: true, attached: "floor", boxes: [[2, 0, 2, 14, 16, 14]],
      drop: "fo_tools", desc: "A pick, brush and trowel on a stake. Marks a dig site."}],
    ["fo_crate", "Field Crate", {top: "fo_crate_top", bottom: "fo_crate_top", side: "fo_crate_side"}, {hardness: 1.2, tool: "axe", sound: "wood", color: "#7a5a3a", cat: "function", container: 27, loot: "dig_site",
      desc: "A crate of a fossil hunter's supplies, marked with a bone."}],
  ],
  falls294: FALLS_BLOCKS,
  spore294: SPORE_BLOCKS,
  caps294: CAPS_BLOCKS,
  moon294: MOON_BLOCKS,
  clay294: CLAY_BLOCKS,
};

/**
 * Every block here is `late` and `noItem`, with `ugItem`: items.js makes block items in the order of blocks, so a new block's item would move every later
 * item id; instead `registerUndergroundItems` (deep/biomes/items.js) makes these items at the very end.
 */
export const OWN = {late: true, noItem: true, ugItem: true};

/**
 * Command. Registers the blocks of one batch (appends to the registry).
 *
 * @param {Function} def - blocks.js `def`
 * @param {string} batch - a biome id (one call per biome, so each biome's blocks come in its own commit)
 */
export function registerUndergroundBlocks(def, batch) {
  if (!BATCHES[batch] && !LATE_BATCHES[batch]) throw new Error(`deep/biomes/blocks.js: no blocks for batch ${batch}`);
  for (const [key, name, tile, options] of BATCHES[batch] ?? []) def(key, name, tile, {...options, ...OWN});
  for (const [key, name, tile, options] of LATE_BATCHES[batch] ?? []) def(key, name, tile, {...options, late: true, noItem: true, ugLate: batch});
}
