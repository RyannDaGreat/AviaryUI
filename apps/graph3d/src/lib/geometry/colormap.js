/**
 * Colormaps as compact look-up tables of evenly spaced sRGB stops, linearly interpolated.
 *
 * Sources: viridis, magma, inferno, plasma, cividis: matplotlib (van der Walt & Smith; Nunez, Anderton & Renslow
 * for cividis), sampled at evenly spaced points. turbo: Google AI (Mikhailov 2019), 15 even samples. coolwarm:
 * Moreland 2009 diverging map as shipped in matplotlib, 7 samples. spectral: ColorBrewer 11-class Spectral
 * (Brewer), reversed so low = blue. ocean: hand-made deep navy -> teal -> sea foam (matplotlib's own "ocean" is
 * not perceptually ordered).
 */

const HEX = {
  viridis: ['440154', '472d7b', '3b528b', '2c728e', '21918c', '28ae80', '5ec962', 'addc30', 'fde725'],
  magma: ['000004', '1c1044', '4f127b', '812581', 'b5367a', 'e55964', 'fb8761', 'fec287', 'fcfdbf'],
  inferno: ['000004', '1f0c48', '550f6d', '88226a', 'ba3655', 'e35933', 'f98e09', 'f9cb35', 'fcffa4'],
  plasma: ['0d0887', '46039f', '7201a8', '9c179e', 'bd3786', 'd8576b', 'ed7953', 'fb9f3a', 'fdca26', 'f0f921'],
  turbo: ['30123b', '4145ab', '4675ed', '39a2fc', '1bcfd4', '24eca6', '61fc6c', 'a4fc3b', 'd1e834', 'f3c63a', 'fe9b2d', 'f36315', 'd93806', 'b11901', '7a0402'],
  cividis: ['00224e', '123570', '3b496c', '575d6d', '707173', '8a8779', 'a69d75', 'c4b56c', 'e4cf5b', 'fee838'],
  coolwarm: ['3b4cc0', '6f92f3', 'aac7fd', 'dddcdc', 'f7b89c', 'e7745b', 'b40426'],
  spectral: ['5e4fa2', '3288bd', '66c2a5', 'abdda4', 'e6f598', 'ffffbf', 'fee08b', 'fdae61', 'f46d43', 'd53e4f', '9e0142'],
  ocean: ['03051a', '0b1f4a', '133f73', '17668f', '1f8f9e', '3fb5a8', '86d6bb', 'd2f2df'],
};

// Colour for undefined (non-finite) values: mid grey reads as "no data" on light and dark themes.
const NEUTRAL_GREY = 0.5;
// Stops in a CSS swatch gradient when not given: enough that the interpolated swatch matches the map.
const DEFAULT_CSS_STOPS = 16;

/** Pure function. "fde725" -> [0.992, 0.906, 0.145] (r, g, b in 0..1). */
const parseHex = (h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const LUT = Object.fromEntries(Object.entries(HEX).map(([name, list]) => [name, list.map(parseHex)]));

/** Names of every available colormap, in menu order. */
export const COLORMAPS = Object.keys(HEX);

/**
 * Pure function. Colour of colormap `name` at t (clamped to [0, 1], the map's domain).
 *
 * @param {string} name - one of COLORMAPS
 * @param {number} t - 0..1
 * @returns {[number, number, number]} r, g, b in 0..1
 *
 * @example colormap('viridis', 0) // [0.2667, 0.0039, 0.3294] (#440154)
 * @example colormap('viridis', 1) // [0.9922, 0.9059, 0.1451] (#fde725)
 * @example colormap('coolwarm', 0.5) // [0.8667, 0.8627, 0.8627] (the grey middle)
 */
export function colormap(name, t) {
  const lut = LUT[name];
  if (!lut) throw new Error(`Unknown colormap "${name}" (have: ${COLORMAPS.join(', ')})`);
  const x = Math.min(1, Math.max(0, t)) * (lut.length - 1), i = Math.min(lut.length - 2, Math.floor(x)), f = x - i;
  return [0, 1, 2].map((c) => lut[i][c] + f * (lut[i + 1][c] - lut[i][c]));
}

/**
 * Pure function. Per-vertex colours: values mapped linearly from [lo, hi] onto the colormap (outside values clamp
 * to the ends; lo == hi maps everything to the middle); non-finite values become neutral grey.
 *
 * @param {Float32Array|number[]} values - [N]
 * @param {number} lo
 * @param {number} hi
 * @param {string} name - colormap name
 * @returns {Float32Array} [N*3] (r, g, b) in 0..1
 *
 * @example colorizeValues([0, 10, NaN], 0, 10, 'viridis') // Float32Array [0.267,0.004,0.329, 0.992,0.906,0.145, 0.5,0.5,0.5]
 */
export function colorizeValues(values, lo, hi, name) {
  const out = new Float32Array(values.length * 3), span = hi - lo;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    const rgb = Number.isFinite(v) ? colormap(name, span > 0 ? (v - lo) / span : 0.5) : [NEUTRAL_GREY, NEUTRAL_GREY, NEUTRAL_GREY];
    out[i * 3] = rgb[0]; out[i * 3 + 1] = rgb[1]; out[i * 3 + 2] = rgb[2];
  }
  return out;
}

/**
 * Pure function. A CSS linear-gradient (left to right) showing the colormap, for UI swatches.
 *
 * @param {string} name - colormap name
 * @param {number} [stops=16] - colour stops (>= 2)
 * @returns {string}
 *
 * @example colormapGradientCSS('viridis', 2) // 'linear-gradient(to right, rgb(68, 1, 84) 0%, rgb(253, 231, 37) 100%)'
 */
export function colormapGradientCSS(name, stops = DEFAULT_CSS_STOPS) {
  const parts = [];
  for (let i = 0; i < stops; i++) {
    const t = i / (stops - 1), [r, g, b] = colormap(name, t).map((c) => Math.round(c * 255));
    parts.push(`rgb(${r}, ${g}, ${b}) ${Number((t * 100).toFixed(2))}%`);
  }
  return `linear-gradient(to right, ${parts.join(', ')})`;
}
