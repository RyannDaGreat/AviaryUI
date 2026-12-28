/**
 * Blocks of the Crystal Garden (deep/biomes/crystal_garden.js), as rows [key, name, tile, options] for deep/biomes/blocks.js (batch `garden294`):
 *  - Garden Loam: dark, crumbly soil of the flower beds. Dig it with a spade.
 *  - Garden Path: pale packed pebbles of the paths and causeways.
 * The edging, lamp posts, glass and crystal are blocks that already exist (stone brick, lantern, stained glass, crystals).
 */
export const GARDEN_BLOCKS = [
  ["garden_loam", "Garden Loam", "garden_loam", {hardness: 0.5, tool: "spade", sound: "dirt", color: "#4a3a30", cat: "nature", desc: "Dark, crumbly soil from a crystal garden bed."}],
  ["garden_path", "Garden Path", "garden_path", {hardness: 0.7, tool: "spade", sound: "gravel", color: "#b9b2a6", cat: "nature", desc: "Pale pebbles packed hard by many boots. Crystal garden paths use it."}],
];
