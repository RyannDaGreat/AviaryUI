/**
 * Blocks of the Flooded Cathedral (deep/biomes/cathedral.js), as rows [key, name, tile, options] for deep/biomes/blocks.js (batch `cathedral294`): six stained glass panes that give
 * their own coloured light, the organ's pipes and six coloured keys (deep/biomes/organ.js plays them), and the crypt gate that only the hymn opens.
 */

/** The six hues of the windows and of the organ's keys, in this order: [name, glass colour, the colour of its light]. Windows use the index (cathedral_geom.js GLASS + hue). */
export const HUES = [
  ["red", "#c8363a", "#ff5a4a"], ["amber", "#e6a03a", "#ffbe55"], ["green", "#3fa066", "#5fe08a"],
  ["blue", "#3a68c8", "#5a8aff"], ["violet", "#8a4ac8", "#b070ff"], ["teal", "#3ab8b0", "#5ae8d8"],
];
/** The light a pane gives (level 0..15): enough to throw colour a few blocks, not enough to light the nave. */
const PANE_LIGHT = 9;

const pane = ([hue, color, light], i) => [`stained_${hue}`, `Stained Glass (${hue})`, `stained_${hue}`, {
  opaque: false, alpha: "blend", hardness: 0.5, tool: "any", sound: "glass", color, cat: "build", lightBlock: 0, light: PANE_LIGHT, lightColor: light, hideItem: i > 0,
  desc: `A pane of ${hue} glass set in lead. It glows ${hue}.`,
}];
const key = ([hue, color, light], i) => [`organ_key_${i}`, `Organ Key (${hue})`, {top: `organ_key_${hue}`, bottom: "oak_planks", side: "oak_planks"}, {
  shape: "box", boxes: [[1, 0, 1, 15, 5, 15]], opaque: false, hardness: 0.6, tool: "axe", sound: "wood", color, cat: "function", organKey: i, hideItem: i > 0,
  desc: `An organ key, marked ${hue}. Use it to play its note.`,
}];

export const CATHEDRAL_BLOCKS = [
  ...HUES.map(pane),
  ["organ_pipe", "Organ Pipes", "organ_pipe", {shape: "box", boxes: [[0, 0, 5, 4, 16, 11], [6, 0, 5, 10, 16, 11], [12, 0, 5, 16, 16, 11]], opaque: false, hardness: 1.2, tool: "pick", sound: "metal", color: "#b8b4a6", cat: "build",
    desc: "A rank of tin organ pipes, taller than a man."}],
  ...HUES.map(key),
  ["crypt_gate", "Crypt Gate", "crypt_gate", {shape: "cube", opaque: false, alpha: "cutout", hardness: 40, tool: "pick", tier: 9, sound: "metal", color: "#3a3c44", cat: "build", lightBlock: 0,
    desc: "A heavy iron grille. A pick cannot move it. A hymn can."}],
];
