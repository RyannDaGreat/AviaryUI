/**
 * Blocks of the Column Hall (deep/biomes/column_hall.js), as rows [key, name, tile, options] for deep/biomes/blocks.js (batch `column294`).
 *
 *  - Temple Stone, Hieroglyph Stone, Fluted Column, Papyrus Capital: what the hypostyle hall is built of.
 *  - Guardian Statue and Guardian Eye: the stone guardians. Their eyes glow dimly in the dark. When the relic leaves the sarcophagus they step off their plinths (deep/biomes/hall_watch.js).
 *  - Fire Bowl: a bowl of fire on a stand, for the processional way and the sanctum.
 *  - Glyph Plinths (`glyph: n`, the four glyphs: sun, eye, snake, feather): press them in the order the sanctum's wall shows to open the Sealed Sarcophagus (hall_watch.js).
 *  - Sealed Sarcophagus and Sarcophagus: the sealed one does not break; the open one is a chest holding the relic.
 */

/** The four glyphs of the puzzle, in the order of their numbers (`glyph: n`): [key, name, colour of the carving's glow]. */
export const GLYPHS = [["sun", "Sun", "#ffc24a"], ["eye", "Eye", "#ff8a4a"], ["snake", "Snake", "#8ae04a"], ["feather", "Feather", "#6ac8ff"]];
/** Light levels (0 to 15) of a guardian's eye, a fire bowl and a glyph plinth. */
const EYE_LIGHT = 4, BOWL_LIGHT = 14, GLYPH_LIGHT = 5;
/** Hardness that a pick of any tier cannot break in reasonable time: the same as the crypt gate of the Flooded Cathedral (cathedral_blocks.js). */
const SEALED = {hardness: 40, tool: "pick", tier: 9};

const glyph = ([key, name, glow], n) => [`glyph_${key}`, `Glyph Plinth (${name})`, `glyph_${n}`, {
  ...SEALED, sound: "stone", color: glow, lightColor: glow, light: GLYPH_LIGHT, cat: "function", glyph: n, hideItem: n > 0,
  desc: `A ${name.toLowerCase()} glyph plinth. Press all four in the wall's order.`,
}];

export const HALL_BLOCKS = [
  ["temple_stone", "Temple Stone", "temple_stone", {hardness: 2.5, tool: "pick", sound: "stone", color: "#b99a68", cat: "build",
    desc: "Warm cut stone from a hall older than the caves."}],
  ["glyph_stone", "Hieroglyph Stone", "glyph_stone", {hardness: 2.5, tool: "pick", sound: "stone", color: "#c4a574", cat: "build",
    desc: "Temple stone carved with signs: birds, eyes, water and sun."}],
  ["fluted_column", "Fluted Column", {top: "column_top", bottom: "column_top", side: "fluted_column"}, {hardness: 2.5, tool: "pick", sound: "stone", color: "#d2bb8a", cat: "build",
    desc: "The shaft of a column, cut with long grooves."}],
  ["papyrus_capital", "Papyrus Capital", {top: "column_top", bottom: "column_top", side: "papyrus_capital"}, {hardness: 2.5, tool: "pick", sound: "stone", color: "#d2bb8a", cat: "build",
    desc: "The top of a column, flared like a bundle of papyrus stalks."}],
  ["guardian_stone", "Guardian Statue", "guardian_stone", {hardness: 3, tool: "pick", tier: 1, sound: "stone", color: "#4a4650", cat: "build",
    desc: "Dark granite cut into a tall figure. It seems to wait."}],
  ["guardian_eye", "Guardian Eye", "guardian_eye", {hardness: 3, tool: "pick", tier: 1, sound: "stone", color: "#4a4650", lightColor: "#ff9a3a", light: EYE_LIGHT, cat: "light", hideItem: true,
    desc: "The eye of a stone guardian. It glows a little, like an ember."}],
  ["fire_bowl", "Fire Bowl", {top: "fire_bowl_top", bottom: "fire_bowl_side", side: "fire_bowl_side"}, {shape: "box", boxes: [[5, 0, 5, 11, 6, 11], [2, 6, 2, 14, 11, 14]], opaque: false, hardness: 0.8, tool: "pick", sound: "metal",
    color: "#ff8a2a", lightColor: "#ff9a3a", light: BOWL_LIGHT, cat: "light", attached: "floor", desc: "A bronze fire bowl on a stand. Light without smoke."}],
  ...GLYPHS.map(glyph),
  ["sarcophagus_sealed", "Sealed Sarcophagus", {top: "sarcophagus_top", bottom: "temple_stone", side: "sarcophagus_side"}, {...SEALED, shape: "box", boxes: [[1, 0, 1, 15, 14, 15]], opaque: false, sound: "stone", color: "#c8a24a", cat: "function",
    desc: "A sealed stone coffin. Four glyphs on the wall behind it."}],
  ["sarcophagus", "Sarcophagus", {top: "sarcophagus_open_top", bottom: "temple_stone", side: "sarcophagus_side"}, {shape: "box", boxes: [[1, 0, 1, 15, 10, 15]], opaque: false, hardness: 4, tool: "pick", tier: 2, sound: "stone", color: "#c8a24a",
    cat: "function", container: 9, loot: "pharaoh", hideItem: true, desc: "A stone coffin banded in gold, with the lid slid aside. Something is inside."}],
];
