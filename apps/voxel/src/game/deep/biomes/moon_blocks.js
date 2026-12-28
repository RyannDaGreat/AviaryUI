/**
 * Blocks of the Moon Meadow (deep/biomes/moon_meadow.js), as rows [key, name, tile, options] for deep/biomes/blocks.js (batch `moon294`):
 *  - Meadow Turf: the meadow's own cool green turf, with a faint light (the old Moon Turf was a speckled blue).
 *  - Moonflower and Moonbud: the open flower (glows, gives moonpetals) and the shut one (nothing). The Moon Watch (moon_watch.js) opens them at night and shuts them by day.
 *  - Moonstone: what the Moon in the roof is made of. A hard pale stone that glows.
 *  - Moonbeam: the column of light under it. Nothing to hold.
 *  - Picnic Hamper: a basket with a checked cloth, on the island's cloth.
 *  - Moon Lamp: a lamp of frosted glass made from moonpetals.
 */

/** Light levels (0 to 15): the turf's faint glow, the open flower, the Moon (a full light), the beam, the lamp. */
const TURF_LIGHT = 5, FLOWER_LIGHT = 8, MOON_LIGHT = 15, BEAM_LIGHT = 10, LAMP_LIGHT = 13;
/** Petals an open flower gives: [least, most]. */
const PETALS = [1, 2];
/** Slots of the hamper. */
const HAMPER_SLOTS = 9;
/** A plant box (16ths): the flower's head fits in 10 wide by 13 tall, the bud's in 8 wide by 9 tall. */
const FLOWER_BOX = [[3, 0, 3, 13, 13, 13]], BUD_BOX = [[4, 0, 4, 12, 9, 12]];
const PLANT = {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", cat: "plants", replaceable: true, attached: "floor"};

export const MOON_BLOCKS = [
  ["meadow_turf", "Meadow Turf", {top: "meadow_turf_top", bottom: "dirt", side: "meadow_turf_side"}, {hardness: 0.6, tool: "spade", sound: "grass", color: "#5f9a8e", cat: "nature", drop: "dirt", grassy: true,
    light: TURF_LIGHT, lightColor: "#7fb8d0", desc: "Cool green turf from the Moon Meadow. It glows faintly."}],
  ["moonflower", "Moonflower", "moonflower", {...PLANT, color: "#cfdcff", boxes: FLOWER_BOX, light: FLOWER_LIGHT, lightColor: "#c4d4ff", drop: "moonpetal", dropMin: PETALS[0], dropMax: PETALS[1],
    desc: "A pale flower that glows at night. A shut one gives nothing."}],
  ["moonbud", "Moonbud", "moonbud", {...PLANT, color: "#5a6aa8", boxes: BUD_BOX, drop: null, desc: "A shut moonflower. Come back after dusk."}],
  ["moonstone", "Moonstone", "moonstone", {hardness: 4, tool: "pick", tier: 2, sound: "glass", color: "#d3dcea", cat: "light", light: MOON_LIGHT, lightColor: "#d6e4ff",
    desc: "Pale stone that holds moonlight. Moon Meadow orbs are made of it."}],
  ["moonbeam", "Moonbeam", "moonbeam", {shape: "cube", solid: false, opaque: false, alpha: "blend", lightBlock: 0, light: BEAM_LIGHT, lightColor: "#b9cfff", hardness: 0, tool: "any", drop: null, sound: "glass",
    color: "#c8d6ff", replaceable: true, cat: "nature", desc: "A column of pale light falling from the Moon. Nothing to hold."}],
  ["picnic_hamper", "Picnic Hamper", {top: "picnic_hamper_top", bottom: "picnic_hamper_side", side: "picnic_hamper_side"}, {hardness: 0.8, tool: "axe", sound: "wood", color: "#b98f55", cat: "function",
    container: HAMPER_SLOTS, loot: "picnic", desc: "A wicker basket under a red cloth. Somebody left a picnic here."}],
  ["moon_lamp", "Moon Lamp", "moon_lamp", {hardness: 0.6, tool: "pick", sound: "glass", color: "#bcd0f0", light: LAMP_LIGHT, lightColor: "#c4d6ff", cat: "light",
    desc: "A frosted glass lamp with moonpetals. Its light is cool and steady."}],
];
