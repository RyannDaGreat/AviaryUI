/**
 * The block keys the Flooded Caves place (drowned_props.js KEYS), for the biome palette of deep/layers.js. A leaf file (layers.js must not import the props, which import
 * the block table); tests/drowned294.mjs checks that every key the props can place is listed here.
 */
const WET_TWINS = ["campfire", "lantern", "hang_lantern", "pane_clear", "rope_rail", "chain", "lantern_brass"];
export const DROWNED_KEYS = [
  "oak_log", "oak_log_x", "oak_log_z", "oak_planks", "bog_planks", "barrel", "crate", "dg_chest_old", "dg_chest_gilded", "hoard_chest", "dg_bones", "old_urn", "litter_gold",
  "copper_verdigris", "copper_weathered", "stone_brick", "chalk_brick", "mossy_brick", "deep_brick", "sand", "seaweed", "kelp", "slate",
  ...WET_TWINS, ...WET_TWINS.map(k => `${k}~wet`),
];
