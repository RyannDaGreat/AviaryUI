/**
 * Vividness: how loud a place looks, as one number (owner msg 295: "The more vibrant something looks, the more special and thus rare it should be").
 * surface vividness = saturation x brightness x (1 + emissive) x (1 + strange hue) of what a player sees from above; a biome's vividness is its mean over the land it covers
 * (tests/vivid_measure.mjs prints the table). The rule that follows (tests/vivid_rarity.mjs): the higher the vividness, the smaller the share of the world a biome may hold.
 * Strange hue: pink, violet, blue and cyan hues do not grow on plain land (green leaves and grass, yellow sand, orange and brown earth, grey stone do), so they read as loud.
 */

/** Hues (degrees) from which a colour counts as strange: cyan through blue, violet and magenta to pink (170 to 350). Green, yellow, orange, red and brown are plain. */
const STRANGE_HUES = [170, 350];

/**
 * Pure function. "#rrggbb" to [r, g, b] bytes.
 *
 * @param {string} hex
 * @returns {number[]} [r, g, b] 0..255
 *
 * @example hexToRgb("#5a5ae0") // [90, 90, 224]
 */
export const hexToRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

/**
 * Pure function. Saturation x brightness (HSV, both 0..1) of an sRGB colour.
 *
 * @param {number[]} rgb - [r, g, b] bytes 0..255
 * @returns {number} 0..1: 0 for black, white and greys, 1 for a pure bright colour
 *
 * @example saturationBrightness([255, 0, 0]) // 1 (a pure red)
 * @example saturationBrightness([128, 128, 128]) // 0 (a grey is calm at any brightness)
 * @example saturationBrightness([224, 160, 208]).toFixed(2) // "0.25" (a pale pink)
 */
export function saturationBrightness([r, g, b]) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  return max === 0 ? 0 : ((max - min) / max) * (max / 255);
}

/**
 * Pure function. The hue of an sRGB colour in degrees, 0 (red) to 360; 0 for a grey.
 *
 * @param {number[]} rgb - [r, g, b] bytes 0..255
 * @returns {number}
 *
 * @example hueOf([0, 255, 0]) // 120
 * @example hueOf([90, 90, 224]) // 240
 */
export function hueOf([r, g, b]) {
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

/**
 * Pure function. Vividness of one seen colour: saturation x brightness x (1 + emissive) x (1 + 1 for a strange hue).
 *
 * @param {number[]} rgb - sRGB bytes of the colour seen
 * @param {number} emissive - how much light the thing gives, 0 (none) to 1 (the strongest light)
 * @returns {number} 0 for grey and dark; a plain green is under 0.5, a pale pink blossom about 0.6, a glowing blue-violet cap above 1.5
 *
 * @example surfaceVividness([120, 192, 80], 0).toFixed(2) // "0.44" (bright plain grass)
 * @example surfaceVividness([240, 166, 200], 0).toFixed(2) // "0.58" (a pink blossom: pale, but a strange hue)
 * @example surfaceVividness([90, 90, 224], 0.7).toFixed(2) // "1.79" (a blue-violet cap that glows)
 */
export function surfaceVividness(rgb, emissive) {
  const hue = hueOf(rgb), strange = hue >= STRANGE_HUES[0] && hue <= STRANGE_HUES[1] ? 1 : 0;
  return saturationBrightness(rgb) * (1 + emissive) * (1 + strange);
}
