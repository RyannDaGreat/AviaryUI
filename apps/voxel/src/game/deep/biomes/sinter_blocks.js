/**
 * Blocks of the Sinter Terraces (deep/biomes/sinter_terraces.js), as rows [key, name, tile, options] for deep/biomes/blocks.js (batch `sinter294`). The mineral mats that colour a hot spring's bed,
 * from the cool rim to the boiling middle (the colour tells you the heat, hot_water.js reads it from the block under your feet):
 *  - Teal Sinter and Green Sinter: warm water, safe. Standing in it slowly heals you.
 *  - Yellow Sinter, Orange Sinter and Rust Sinter: hot water. It scalds, more the redder it is.
 *  - Geyser Vent: the mouth of the Old Gusher, on top of its sinter cone.
 * White sinter is the Travertine block the Dripstone Grove already has. The hot mats glow a little so the rings of the Great Spring show from across the hall.
 */

/** Light (0 to 15) and colour of each mat: cooler mats give less. */
const GLOW = {teal: [3, "#3fe0d0"], green: [2, "#9ad05a"], yellow: [4, "#ffe36a"], orange: [5, "#ff9a3c"], rust: [6, "#ff6a2a"]};
/** How hard a spade or a pick takes a mat (soft crust over rock). */
const HARDNESS = 1.1;

/** The keys of the five mats, hot and cool (a tile takes its colour from the block that names it first, so each mat has its own tile: sinter_tiles.js paints all five with one painter). */
export const MAT_KEYS = Object.keys(GLOW).map(name => `sinter_${name}`);

/** Row of one mat: its key (also its tile), name, colour and what it says in the description. */
const mat = (key, name, color, desc) => [key, name, key, {hardness: HARDNESS, tool: "pick", sound: "stone", color, cat: "nature", light: GLOW[key.slice(7)][0], lightColor: GLOW[key.slice(7)][1], desc}];

export const SINTER_BLOCKS = [
  mat("sinter_teal", "Teal Sinter", "#3fbfae", "Blue-green crust. The water over it is warm, not hot."),
  mat("sinter_green", "Green Sinter", "#8fb04a", "A green mat of algae in warm water. Safe to stand in."),
  mat("sinter_yellow", "Yellow Sinter", "#d9c840", "Yellow sulphur crust. The water over it is hot: it scalds."),
  mat("sinter_orange", "Orange Sinter", "#dc7a2c", "Orange iron crust. The water over it scalds badly."),
  mat("sinter_rust", "Rust Sinter", "#a1432a", "Dark red crust from a boiling vent. Its water is deadly."),
  ["geyser_vent", "Geyser Vent", {top: "geyser_vent_top", bottom: "geyser_vent_side", side: "geyser_vent_side"}, {hardness: 2.5, tool: "pick", sound: "stone", color: "#e6dfd0", cat: "nature",
    desc: "A geyser mouth ringed with white sinter. Step away when it rumbles."}],
];
