/**
 * Blocks of the Rib Halls (deep/biomes/rib_halls.js, rib_geom.js), as rows [key, name, tile, options] for deep/biomes/blocks.js (batch `ribs294`):
 *  - Sinew: the grey-pink gristle of the Great Beast's organs and arteries. Soft, so a pick goes through it.
 *  - Heart Tissue: the heart and the eyes of the beast. Dark red muscle with veins that glow. Hard to mine; it can be carried off and set down as a lamp.
 * The bone is the older Bone Block.
 */

/** Light of heart tissue (0 to 15): bright enough to show a rib hall from across the cavern, dim enough to leave shadow. */
const HEART_LIGHT = 12;
/** Hardness of sinew and of heart tissue (stone is about 2). */
const SINEW_HARDNESS = 0.8, HEART_HARDNESS = 3.5;

export const RIB_KEYS = ["sinew", "heart_tissue"];

export const RIB_BLOCKS = [
  ["sinew", "Sinew", "sinew", {hardness: SINEW_HARDNESS, tool: "any", sound: "bone", color: "#a0646c", cat: "build", desc: "Gristle of the Great Beast, grey-pink and tough as rope."}],
  ["heart_tissue", "Heart Tissue", "heart_tissue", {hardness: HEART_HARDNESS, tool: "pick", sound: "bone", color: "#7a1820", lightColor: "#ff3a2a", light: HEART_LIGHT, cat: "light",
    desc: "Muscle from the Great Beast's heart. Its veins still glow."}],
];
