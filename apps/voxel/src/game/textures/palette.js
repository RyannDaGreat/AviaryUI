/**
 * The base colour of every tile, chosen by hand so the world shares one palette (warm stone and soil, soft greens, pale
 * wood, quiet dyes). A painter builds its shade ramp from this colour with shade(); the block registry's TILE_COLOR is only
 * the fallback and the colour of particles.
 *
 * Rules the values follow: whole-tile base lightness between about 30% and 80%, saturation of 25% to 60% for natural
 * materials, glowing materials may be brighter. Families share a ramp base: all stones lean warm grey, all woods share one
 * brown hue range, all leaves one green range, so a new tile of a family starts from its family colour.
 */
import {TILE_COLOR} from "../blocks.js";
import {hex} from "./color.js";

export const PAL = {
  // stone family: warm grey, cooler as it gets deeper
  stone: "#8e8c88", rubble: "#84837f", gravel: "#908a82", deepstone: "#585c72", basalt: "#55575f", chalk: "#d9d5c8", slate: "#6b7c90",
  rustrock: "#a8664c", mesa_orange: "#c68a56", mesa_cream: "#d6c6a0", mesa_brown: "#85604a", slagrock: "#5e403c", mossstone: "#6a8660",
  bedrock: "#54555d", polished: "#a09e9a", pillar_side: "#a9a7a2", pillar_top: "#a9a7a2", stalactite: "#b2aca0", hive: "#8c5a44",
  rubble_brick: "#85827c", stone_brick: "#938f8a", mossy_brick: "#6a8660", basalt_brick: "#5a5c66", deep_brick: "#5a5e76", chalk_brick: "#dad6c9",
  slate_tile: "#6e7f93", red_brick: "#a65e4c", salt_brick: "#e4e0d6", snow_brick: "#dde7f0",
  // soil family
  dirt: "#86644a", mud: "#65503f", clay: "#b08c78", sand: "#d8c28c", redsand: "#c27a52", salt: "#e8e5db", snow: "#dfe8f1", packedsnow: "#cddbe7",
  ice: "#a8d2ea", peat: "#53422f", grass_top: "#5e9145", grass_side: "#5e9145", snowdirt_side: "#dfe8f1", sporeturf_top: "#685c80",
  sporeturf_side: "#685c80", glowturf_top: "#3fa896", glowturf_side: "#3fa896", bone_side: "#dcd3bf", bone_top: "#dcd3bf",
  // ores: the ore colour; the rock around it is stone
  coal_ore: "#4a4b54", copper_ore: "#cc8458", iron_ore: "#c4a690", sunstone_ore: "#e9ae4c", frostgem_ore: "#86d4ea",
  // crystals, fluids
  crystal_amber: "#ecb24e", spike_amber: "#ecb24e", crystal_teal: "#52cdb9", spike_teal: "#52cdb9", crystal_rose: "#e283ad", spike_rose: "#e283ad",
  water: "#4a82d0", lava: "#f0731f",
  // plants
  tallgrass: "#6fa54c", fern: "#44824c", reed: "#93a95e", dry_brush: "#a28f60", flower_sunpoppy: "#ecc23e", flower_bluebell: "#5c86d0",
  flower_pinkwhorl: "#d97aa8", flower_frostbloom: "#cde4ee", flower_emberlily: "#ea8a3e", toadcap: "#c85848", glowcap: "#52cdb9",
  berry_bush: "#468a3e", bogbulb: "#8fd3a4", sprout_a: "#7fb455", sprout_b: "#7fb455", spikepost_side: "#56925c", spikepost_top: "#56925c",
  dangler: "#7fd18f", hangvine: "#4a8a42", web: "#d4d6dc",
  // wood: one brown hue range, from warm oak to dark pine; cloud is pale birch, bog is grey-green
  oak_log_side: "#7e5a3c", oak_log_top: "#9a7650", oak_planks: "#a07a4c", pine_log_side: "#5e4631", pine_log_top: "#806447", pine_planks: "#7c5c3c",
  cloud_log_side: "#d3c9b2", cloud_log_top: "#cdb690", cloud_planks: "#cfc3a4", bog_log_side: "#5a4f43", bog_log_top: "#82785a", bog_planks: "#7a6b55",
  // leaves: one green range
  oak_leaves: "#4c8a42", pine_leaves: "#2f6a4c", cloud_leaves: "#7ea85a", bog_leaves: "#5c7e45", ember_leaves: "#c8793a", blossom_leaves: "#e3a6c0",
  cap_red: "#c25a4c", cap_glow: "#46c3ae", cap_stem_side: "#e0d6bf", cap_stem_top: "#e0d6bf",
  // building
  thatch: "#cfae62", shingle_red: "#b5584a", shingle_blue: "#5a7ca0", shingle_green: "#5a886a", bookshelf: "#a07a4c", barrel_side: "#95683c",
  barrel_top: "#95683c", ladder: "#a07a4c", door: "#8e6a44", workbench_side: "#a67e4c", workbench_top: "#a67e4c", crate_side: "#ad8650",
  crate_top: "#ad8650", bridge_plank: "#a07a4c", glimmer_plank: "#9fdcea", rope: "#bf9f64", cage_bars: "#8f959f", zip_side: "#b08a54",
  zip_top: "#b08a54", cot_side: "#b86a60", cot_top: "#b86a60", spring_side: "#dcb948", spring_top: "#dcb948", keg_side: "#b8584a", keg_top: "#b8584a",
  kiln_side: "#84726a", kiln_top: "#84726a", forge_side: "#585a64", forge_top: "#585a64",
  // lights
  lumen: "#f8dc8c", moonlamp: "#c4d6f4", emberlamp: "#f09a54", lantern: "#e8b04a", campfire_side: "#e0762e", campfire_top: "#e0762e",
  torch_side: "#f2a944", torch_top: "#f2a944", torch_blue_side: "#6aa8ee", torch_blue_top: "#6aa8ee",
  // glass
  glass: "#cfe4ec", glass_red: "#d26a68", glass_blue: "#6a88d0", glass_green: "#66c68c", glass_amber: "#f0c060",
  // dyed blocks: one quiet colour set shared by fluff and plaster
  fluff_white: "#e8e5de", fluff_gray: "#8a8c92", fluff_black: "#5a5b66", fluff_red: "#bf5a4e", fluff_orange: "#d98c4c", fluff_yellow: "#dcc058",
  fluff_green: "#68a052", fluff_teal: "#4a9e9a", fluff_blue: "#5a7cc0", fluff_purple: "#8a68b4", fluff_pink: "#df98b8",
};
for (const k of ["white", "gray", "black", "red", "orange", "yellow", "green", "teal", "blue", "purple", "pink"]) PAL[`plaster_${k}`] = PAL[`fluff_${k}`];

/**
 * Query (reads the block registry's colour table). Base colour of a tile as [r, g, b].
 *
 * @example baseColor("stone") // [142, 140, 136]
 */
export const baseColor = name => hex(PAL[name] ?? TILE_COLOR[name]);
