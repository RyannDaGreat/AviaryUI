/**
 * Blocks of the Glass Hollows and the Glass Spires (deep/biomes/glass_hollows.js, glass_spires.js), as rows [key, name, tile, options] for deep/biomes/blocks.js (batch `glass294`):
 *  - Fused Sand: desert sand that an old lightning storm melted into one rippled sheet. The floor and wall of the Hollows.
 *  - Desert Glass: clear pale glass, the spires and the bridges.
 *  - Fulgurite: the glass tube lightning leaves in sand. The tendrils that hang from the roof, and the posts of the bridges.
 *  - Storm Glass: the frozen bolt itself. It glows.
 *  - Prism Glass (eight colours): tinted glass that rings a note when you strike it (deep/biomes/glass_harp.js). Spires are made of it; the harp is eight columns of it.
 * Every glass tile is matt and flat (glass_tiles.js): no bright specks (owner msg 295).
 */

/** The eight colours of the rainbow glass, in the order of the harp's notes (low to high): [name, glass colour, the colour of its light]. */
export const PRISM_COLORS = [
  ["red", "#d8483f", "#ff5a4a"], ["orange", "#ee8a38", "#ffa04a"], ["yellow", "#e6cf48", "#ffe266"], ["green", "#52b85e", "#6aea78"],
  ["teal", "#3fb8ae", "#5af0e0"], ["blue", "#4670d8", "#6a96ff"], ["violet", "#8a5cd2", "#b184ff"], ["rose", "#dc6aa6", "#ff8ac8"],
];
/** The Glass Spires tint their needles in bands of this many blocks of height, through the first RAINBOW_BANDS colours (red to violet; rose is the harp's own). */
const BAND_HEIGHT = 5, RAINBOW_BANDS = 7;

/**
 * Pure function. The block key of the rainbow glass at a height: bands of BAND_HEIGHT blocks, red at the bottom of each rainbow to violet at the top.
 *
 * @param {number} y - block height
 * @returns {string} block key
 * @example rainbowGlass(0) // "prism_glass_red"
 * @example rainbowGlass(11) // "prism_glass_yellow"
 * @example rainbowGlass(-1) // "prism_glass_violet"
 */
export function rainbowGlass(y) {
  const band = ((Math.floor(y / BAND_HEIGHT) % RAINBOW_BANDS) + RAINBOW_BANDS) % RAINBOW_BANDS;
  return `prism_glass_${PRISM_COLORS[band][0]}`;
}

/** Light levels (0 to 15): the bolt, a tinted glass (a faint glow, so the forest shows from afar). */
const STORM_LIGHT = 13, PRISM_LIGHT = 3;
/** How long a strike must last to break each glass, in seconds of hardness (the harp is played with a right-click: only a hold of the left button breaks it). */
const GLASS_HARDNESS = 0.7, STORM_HARDNESS = 1.5;

const prism = ([name, color, light], i) => [`prism_glass_${name}`, `Prism Glass (${name})`, `prism_glass_${name}`, {
  opaque: false, alpha: "blend", hardness: GLASS_HARDNESS, tool: "any", sound: "glass", color, lightBlock: 0, light: PRISM_LIGHT, lightColor: light, cat: "build", harpNote: i, hideItem: i > 0,
  desc: `Glass tinted ${name}. Right-click it and it rings its note.`,
}];

export const GLASS_BLOCKS = [
  ["fused_sand", "Fused Sand", "fused_sand", {hardness: 1.4, tool: "pick", sound: "stone", color: "#c9b27a", cat: "stone",
    desc: "Desert sand that lightning melted into one rippled sheet."}],
  ["desert_glass", "Desert Glass", "desert_glass", {opaque: false, alpha: "blend", hardness: GLASS_HARDNESS, tool: "any", sound: "glass", color: "#d4dea4", lightBlock: 0, cat: "build",
    desc: "Clear glass the colour of dry grass. You see through it."}],
  ["fulgurite", "Fulgurite", "fulgurite", {hardness: 1.6, tool: "pick", sound: "glass", color: "#7f786c", cat: "stone",
    desc: "Glass tube left by lightning in sand. Rough, hollow inside."}],
  ["storm_glass", "Storm Glass", "storm_glass", {opaque: false, alpha: "blend", hardness: STORM_HARDNESS, tool: "pick", sound: "glass", color: "#d8d0ff", lightBlock: 0, light: STORM_LIGHT, lightColor: "#dcd4ff", cat: "light",
    desc: "A bolt of lightning, frozen as it struck. It still glows."}],
  ...PRISM_COLORS.map(prism),
];
