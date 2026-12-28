/**
 * Blocks of Falls Reach (deep/biomes/falls_reach.js), as rows [key, name, tile, options] for deep/biomes/blocks.js (batch `falls294`): six bands of rainbow light and six beams. Each is a faint
 * coloured column you walk through. The bands make the rainbow that stands on the lake and give a little light of their hue; the beams (the same picture, no light) fall from
 * the roof as prism shafts: a long lit column would cost the light pass too much.
 */

/** The six hues of a rainbow, red outside to violet inside: [key, display name, tile colour (hex), light colour (hex)]. */
export const RAINBOW_HUES = [
  ["red", "Red", "#ff4a4a", "#ff6a5a"], ["orange", "Orange", "#ff9a3a", "#ffab5a"], ["yellow", "Yellow", "#ffe14a", "#ffe97a"],
  ["green", "Green", "#4ae86a", "#6af08a"], ["blue", "Blue", "#4a9aff", "#6aaaff"], ["violet", "Violet", "#a86aff", "#b88aff"],
];
/** The light a band gives (level 0 to 15): enough to tint the mist near it, little enough that a long shaft does not flood the hall. */
const BAND_LIGHT = 6;

/** Options shared by bands and beams: a block of coloured light you walk through. */
const lightOptions = color => ({shape: "cube", solid: false, opaque: false, alpha: "blend", lightBlock: 0, hardness: 0, tool: "any", drop: null, sound: "glass", color, replaceable: true, cat: "nature"});

/** The rows for deep/biomes/blocks.js: the six bands, then the six beams. */
export const FALLS_BLOCKS = [
  ...RAINBOW_HUES.map(([hue, name, color, lightColor]) => [`rainbow_${hue}`, `${name} Light`, `rainbow_${hue}`, {
    ...lightOptions(color), light: BAND_LIGHT, lightColor, desc: `A band of ${hue} light from a rainbow. Nothing to hold.`,
  }]),
  ...RAINBOW_HUES.map(([hue, name, color]) => [`prism_${hue}`, `${name} Beam`, `rainbow_${hue}`, {
    ...lightOptions(color), desc: `A beam of ${hue} light from the roof. Nothing to hold.`,
  }]),
];
