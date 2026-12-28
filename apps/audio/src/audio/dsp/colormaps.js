/**
 * Colour maps for spectrograms: 256-entry RGB lookup tables (Uint8Array of 768 = 256 x [r, g, b]) and paint(),
 * which turns 0..255 intensities into RGBA pixels for ImageData.
 *
 * Sources: 'viridis', 'inferno' and 'magma' are matplotlib's maps (van der Walt & Smith, 2015, CC0), rebuilt here by
 * linear interpolation in sRGB between 10 evenly spaced published samples (matplotlib's cmap(linspace(0, 1, 10))
 * values, as listed in matplotlib's and d3-scale-chromatic's docs); the error against the full tables is a few
 * levels out of 255. 'ice' is Penguin's own black -> deep blue -> cyan -> white ramp, in the spirit of cmocean's
 * "ice"; 'gray' is black to white.
 */

const STOPS = {
    viridis: ['#440154', '#482878', '#3e4989', '#31688e', '#26828e', '#1f9e89', '#35b779', '#6ece58', '#b5de2b', '#fde725'],
    inferno: ['#000004', '#1b0c41', '#4a0c6b', '#781c6d', '#a52c60', '#cf4446', '#ed6925', '#fb9b06', '#f7d13d', '#fcffa4'],
    magma: ['#000004', '#180f3d', '#440f76', '#721f81', '#9e2f7f', '#cd4071', '#f1605d', '#fd9668', '#feca8d', '#fcfdbf'],
    ice: ['#000000', '#07122e', '#0b2a63', '#1450a0', '#1f7fcf', '#3fb0e6', '#86d8f2', '#c9f0fa', '#ffffff'],
    gray: ['#000000', '#ffffff'],
};

/**
 * Pure function. 256-entry RGB table interpolated linearly between evenly spaced hex colour stops.
 *
 * @param {string[]} stops  '#rrggbb', at least 2
 * @returns {Uint8Array} (768,) = 256 x [r, g, b]
 *
 * @example lutFromStops(['#000000', '#ffffff']).slice(381, 387)  // [127, 127, 127, 128, 128, 128] (entries 127, 128)
 */
export function lutFromStops(stops) {
    const rgb = stops.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
    const lut = new Uint8Array(768);
    for (let i = 0; i < 256; i++) {
        const x = i / 255 * (stops.length - 1);
        const a = Math.min(stops.length - 2, Math.floor(x)), f = x - a;
        for (let ch = 0; ch < 3; ch++) lut[3 * i + ch] = Math.round(rgb[a][ch] + (rgb[a + 1][ch] - rgb[a][ch]) * f);
    }
    return lut;
}

/** Name -> 256 x RGB lookup table. */
export const COLORMAPS = Object.fromEntries(Object.entries(STOPS).map(([name, stops]) => [name, lutFromStops(stops)]));

/**
 * Pure function. Colours 0..255 intensities (e.g. spectrogram().data) into RGBA pixels, alpha 255.
 *
 * @param {Uint8ClampedArray|Uint8Array} data  (rows * columns,) row-major
 * @param {number} columns @param {number} rows
 * @param {Uint8Array} map  a COLORMAPS table
 * @returns {Uint8ClampedArray} (rows * columns * 4,) for new ImageData(pixels, columns, rows)
 *
 * @example paint(new Uint8Array([0, 255]), 2, 1, COLORMAPS.gray)  // [0, 0, 0, 255, 255, 255, 255, 255]
 */
export function paint(data, columns, rows, map) {
    const pixels = new Uint8ClampedArray(columns * rows * 4);
    for (let i = 0; i < columns * rows; i++) {
        const m = 3 * data[i];
        pixels[4 * i] = map[m];
        pixels[4 * i + 1] = map[m + 1];
        pixels[4 * i + 2] = map[m + 2];
        pixels[4 * i + 3] = 255;
    }
    return pixels;
}
