/**
 * Block of the Ember Spires (deep/biomes/ember_spires.js, spire_geom.js), as rows [key, name, tile, options] for deep/biomes/blocks.js (batch `spires294`):
 *  - Spire Vent: an iron grate with glowing slits, set in the foot island of a Spire City. Hot air rises through it: stand over it and the updraft carries you up to the deck (updraft.js).
 * The rest of the city is older blocks (obsidian, magma rock, basalt brick, bridge planks, rope rails, ember lamps, a forge and an anvil).
 */

/** Light of a vent (0 to 15): a warm glow you can find in the dark. Hardness: iron grate, harder than brick. */
const VENT_LIGHT = 9, VENT_HARDNESS = 3;

export const SPIRE_KEYS = ["spire_vent"];

export const SPIRE_BLOCKS = [
  ["spire_vent", "Spire Vent", "spire_vent", {hardness: VENT_HARDNESS, tool: "pick", sound: "metal", color: "#6a3a22", lightColor: "#ff8a3a", light: VENT_LIGHT, cat: "light",
    desc: "An iron grate over a flue. Hot air rises through it."}],
];
