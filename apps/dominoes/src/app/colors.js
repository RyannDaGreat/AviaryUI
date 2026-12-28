/** Tile colours: palettes (lists of 0xRRGGBB) and patterns that pick a body and a face colour for tile i of n. */

export const PALETTES = {
  rainbow: {label: "Rainbow", colors: [0xe5484d, 0xf76b15, 0xf5c518, 0x46a758, 0x3e63dd, 0x8e4ec6]},
  ocean: {label: "Ocean", colors: [0x1a73a8, 0x2f9fd0, 0x4fc3d6, 0x9be3ea, 0xe8f7f8]},
  sunset: {label: "Sunset", colors: [0x8a3fb8, 0xd13f8e, 0xe5484d, 0xf76b15, 0xffc857]},
  candy: {label: "Candy", colors: [0xff7eb6, 0x9bd7ff, 0xfff1a8, 0xb8f2c8, 0xd9b8ff]},
  forest: {label: "Forest", colors: [0x2f7d44, 0x4fa05e, 0x8bc34a, 0xd9c27a, 0xa8703c]},
  mono: {label: "Mono", colors: [0xf2f2ee, 0xb9b9b4, 0x6f6f6c, 0x2b2b2a]},
  penguin: {label: "Penguin", colors: [0x1c2430, 0xf4f6f8, 0xff9d2e]},
  neon: {label: "Neon", colors: [0x00e5ff, 0xff2bd6, 0xb6ff00, 0xffe600]},
};

export const PATTERNS = {
  solid: {label: "Solid"},
  alternate: {label: "Alternate"},
  gradient: {label: "Gradient"},
  bands: {label: "Bands"},
  twotone: {label: "Two-tone"},
};

const BAND_LENGTH = 6;

/**
 * Pure function. Blends two 0xRRGGBB colours.
 *
 * @example mixColor(0x000000, 0xffffff, 0.5).toString(16) // "808080"
 */
export function mixColor(a, b, t) {
  const channel = shift => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

/**
 * Pure function. Body and face colour of tile `i` of `n` for a palette and a pattern.
 * Solid: first colour. Alternate: colours in turn. Gradient: smooth walk through the palette over the whole chain.
 * Bands: runs of BAND_LENGTH tiles per colour. Two-tone: body is colour 0, face is the next colour in turn.
 *
 * @param {string} palette - key of PALETTES
 * @param {string} pattern - key of PATTERNS
 * @param {number} i - tile index in its chain
 * @param {number} n - tiles in the chain
 * @returns {{body: number, face: number}} 0xRRGGBB integers
 *
 * @example colorAt("mono", "alternate", 1, 10) // {body: 0xb9b9b4, face: 0xb9b9b4}
 * @example colorAt("penguin", "twotone", 0, 4) // {body: 0x1c2430, face: 0xf4f6f8}
 */
export function colorAt(palette, pattern, i, n) {
  const colors = (PALETTES[palette] ?? PALETTES.rainbow).colors, count = colors.length;
  if (pattern === "solid") return {body: colors[0], face: colors[0]};
  if (pattern === "twotone") return {body: colors[0], face: colors[1 + (i % (count - 1))]};
  if (pattern === "bands") { const c = colors[Math.floor(i / BAND_LENGTH) % count]; return {body: c, face: c}; }
  if (pattern === "gradient") {
    const position = n <= 1 ? 0 : (i / (n - 1)) * (count - 1), low = Math.min(Math.floor(position), count - 2);
    const c = mixColor(colors[low], colors[low + 1], position - low);
    return {body: c, face: c};
  }
  const c = colors[i % count];
  return {body: c, face: c};
}
