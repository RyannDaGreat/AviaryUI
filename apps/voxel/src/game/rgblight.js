/**
 * Coloured block light: the colour a light-giving block sends out, and how three light channels are packed.
 *
 * Block light has three channels, red, green and blue, each a level 0..15. Each channel floods out on its own (light.js) and falls by one
 * level a block, as block light always did; where two lights meet, each channel keeps the brighter of the two, so a red and a blue light
 * make magenta and red, green and blue together make white. A cell's three levels are packed into 12 bits: r << 8 | g << 4 | b.
 *
 * A block's light colour is its `lightColor` ("#rrggbb") as given, or its map colour (`color`) softened (LIGHT_SOFTEN): a torch flame's
 * colour is far more saturated than the light it casts on a wall. Its brightest channel gets the block's light level, the others less.
 */

/** Brightest light level of a channel. */
export const MAX_LEVEL = 15;
/**
 * The shader turns a level into light as (level / 15) ^ BLOCK_CURVE per channel (shaders/lighting.js). The levels of a light colour are
 * the colour to the power 1 / BLOCK_CURVE, so next to the lamp the light has the lamp's colour.
 */
export const BLOCK_CURVE = 1.7;
/**
 * Map colours are surface colours: each channel (scaled so the strongest is 1) is raised to this power before use. 0.42 is what made a
 * torch flame (1, 0.49, 0.1) give the warm torch light (1, 0.74, 0.38) the renderer always used.
 */
export const LIGHT_SOFTEN = 0.42;
/** Gamma of a "#rrggbb" colour (sRGB, approximated as a power) for working in linear light. */
const GAMMA = 2.2;

/**
 * Pure function. Packs three channel levels (0..15 each) into 12 bits.
 *
 * @param {number} r @param {number} g @param {number} b - levels 0..15
 * @returns {number} r << 8 | g << 4 | b
 *
 * @example packRgb(15, 8, 0) // 3968 (0xf80)
 */
export const packRgb = (r, g, b) => (r << 8) | (g << 4) | b;

/**
 * Pure function. The brightest channel of a packed level triple: the "block light level" of a cell for rules that want one number
 * (hostile spawning, plant growth, readouts).
 *
 * @param {number} v - r << 8 | g << 4 | b
 * @returns {number} 0..15
 *
 * @example maxChannel(0xf80) // 15
 * @example maxChannel(0x0a3) // 10
 */
export const maxChannel = v => Math.max(v >> 8, (v >> 4) & 15, v & 15);

/**
 * Pure function. A "#rrggbb" colour as [r, g, b] 0..1 (sRGB, as written).
 *
 * @example hexRgb("#ff8000") // [1, 0.5019607843137255, 0]
 */
export function hexRgb(hex) {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) throw new Error(`light colour "${hex}" is not #rrggbb`);
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
}

/**
 * Pure function. The three channel levels of a light: its colour in linear light, scaled so the brightest channel is 1, (softened,) to the
 * power 1 / BLOCK_CURVE, times its level.
 *
 * @param {number} level - light level 1..15 (the brightest channel gets this)
 * @param {number[]} rgb - [r, g, b] 0..1 sRGB colour (hexRgb)
 * @param {boolean} soften - true for a map colour (raised to LIGHT_SOFTEN), false for a colour given as the light colour
 * @returns {number} packed levels r << 8 | g << 4 | b
 *
 * @example emissionRgb(8, [1, 0, 0], false) // 0x800 (pure red at level 8)
 * @example emissionRgb(14, hexRgb("#ffb74a"), true) // 0xec7 (a torch: 14, 12, 7)
 * @example emissionRgb(8, hexRgb("#ff6a5a"), false) // 0x832 (a red fairy light: 8, 3, 2)
 * @example emissionRgb(15, [1, 1, 1], true) // 0xfff
 */
export function emissionRgb(level, rgb, soften) {
  const lin = rgb.map(c => c ** GAMMA);
  const peak = Math.max(...lin);
  if (peak <= 0) throw new Error(`light colour [${rgb}] is black`);
  const [r, g, b] = lin.map(c => Math.round(level * ((c / peak) ** (soften ? LIGHT_SOFTEN : 1)) ** (1 / BLOCK_CURVE)));
  return packRgb(r, g, b);
}

/** Light word layout (mesher.js): ambient occlusion in bits 0-1, then sky, red, green, blue in quarter levels (0..60), 6 bits each. */
export const WORD_SKY = 2, WORD_R = 8, WORD_G = 14, WORD_B = 20;
/** Light words keep average light as quarter levels: 0..60. */
export const QUARTER = 4;

/**
 * Pure function. Light word from ambient occlusion and sky, red, green, blue light in quarter levels.
 *
 * @param {number} ao - 0..3 @param {number} sky4 @param {number} r4 @param {number} g4 @param {number} b4 - quarter levels 0..60
 * @returns {number} 26-bit word
 *
 * @example lightWord(1, 60, 0, 0, 0) // 241 (1 + (60 << 2))
 * @example (lightWord(0, 0, 60, 4, 0) >> WORD_G) & 63 // 4
 */
export const lightWord = (ao, sky4, r4, g4, b4) => ao | (sky4 << WORD_SKY) | (r4 << WORD_R) | (g4 << WORD_G) | (b4 << WORD_B);

/**
 * Pure function. Light word of whole levels: sky 0..15 and packed block light, no occlusion.
 *
 * @param {number} sky - 0..15
 * @param {number} rgb - r << 8 | g << 4 | b
 * @returns {number}
 *
 * @example (cellWord(15, 0xf00) >> WORD_R) & 63 // 60
 */
export const cellWord = (sky, rgb) => lightWord(0, sky * QUARTER, (rgb >> 8) * QUARTER, ((rgb >> 4) & 15) * QUARTER, (rgb & 15) * QUARTER);

/** Face shade is kept in 6 bits (0..63), split over the top two bits of the three light colour bytes. */
const SHADE_STEPS = 63;

/**
 * Command. Writes one vertex's `lt` attribute (u8x4, read normalized by the chunk shader, which unpacks it: shaders/lighting.js
 * LT_DECODE_GLSL). Each byte holds a 6-bit value (quarter levels 0..60) and two more bits:
 *   byte 0: sky | occlusion << 6;  bytes 1..3: red, green, blue | two bits of the face shade (0..63, high bits first) << 6.
 *
 * @param {Uint8Array} out - the attribute array
 * @param {number} at - byte offset (vertex index * 4)
 * @param {number} word - light word (lightWord)
 * @param {number} shade - face brightness 0..1
 *
 * @example
 *   const a = new Uint8Array(4); packVertexLight(a, 0, lightWord(3, 60, 60, 0, 0), 1); a // [252, 252, 192, 192]
 */
export function packVertexLight(out, at, word, shade) {
  const s = Math.round(shade * SHADE_STEPS);
  out[at] = ((word >> WORD_SKY) & 63) | ((word & 3) << 6);
  out[at + 1] = ((word >> WORD_R) & 63) | ((s >> 4) << 6);
  out[at + 2] = ((word >> WORD_G) & 63) | (((s >> 2) & 3) << 6);
  out[at + 3] = ((word >> WORD_B) & 63) | ((s & 3) << 6);
}

/**
 * Pure function. Reads back one vertex's `lt` bytes (the inverse of packVertexLight; tests and readouts use it).
 *
 * @param {Uint8Array} lt - the attribute array
 * @param {number} at - byte offset (vertex index * 4)
 * @returns {{sky4: number, r4: number, g4: number, b4: number, ao: number, shade: number}} quarter levels 0..60, occlusion 0..3, shade 0..1
 *
 * @example unpackVertexLight(Uint8Array.from([252, 252, 192, 192]), 0) // {sky4: 60, r4: 60, g4: 0, b4: 0, ao: 3, shade: 1}
 */
export function unpackVertexLight(lt, at) {
  const [a, r, g, b] = [lt[at], lt[at + 1], lt[at + 2], lt[at + 3]];
  return {sky4: a & 63, r4: r & 63, g4: g & 63, b4: b & 63, ao: a >> 6, shade: (((r >> 6) << 4) | ((g >> 6) << 2) | (b >> 6)) / SHADE_STEPS};
}
