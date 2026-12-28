// Pure maths of the video scopes (Scopes.svelte): BT.709 luma and chroma, density grids for the waveform, parade and
// vectorscope, histogram bins, tone mapping of densities to pixels, and the vectorscope graticule targets.
// Input frames are RGBA bytes (width * height * 4), as compositor.readScope returns them. Rows may be bottom-up
// (WebGL readPixels); no scope here depends on row order: the waveform keeps columns, the others ignore position.
// Runs in node too (no DOM), so the examples can be checked there.

/** BT.709 luma weights for R, G, B (ITU-R BT.709-6, table 3). */
export const LUMA_709 = [0.2126, 0.7152, 0.0722];
/** BT.709 chroma divisors: Cb = (B - Y) / 1.8556, Cr = (R - Y) / 1.5748, so each spans -0.5..0.5 (BT.709-6, table 3). */
export const CB_DIVISOR = 2 * (1 - LUMA_709[2]);
export const CR_DIVISOR = 2 * (1 - LUMA_709[0]);
/** Code values of an 8-bit channel: the waveform's level rows and the histogram's bins. */
export const LEVELS = 256;
/** Channel selectors of a waveform grid: red, green, blue, or BT.709 luma. */
export const CHANNEL = {red: 0, green: 1, blue: 2, luma: 3};
/**
 * The skin-tone line is the NTSC "I" axis: 123° counterclockwise from +U, 33° past +V, in the NTSC U/V plane
 * (SMPTE 170M). U and V scale B-Y and R-Y differently from BT.709 Cb and Cr, so on a BT.709 Cb/Cr scope the same axis
 * sits at about 130.5° (skinToneDegrees). Checked against skin swatches: hueDegrees gives 127-144° for light to dark skin.
 */
export const NTSC_I_AXIS_DEGREES = 123;
const LUMA_601 = [0.299, 0.587, 0.114];  // BT.601 luma weights, which define NTSC U/V
const NTSC_U_SCALE = 0.492111;  // U = 0.492111 (B - Y), SMPTE 170M
const NTSC_V_SCALE = 0.877283;  // V = 0.877283 (R - Y), SMPTE 170M

/**
 * Pure function. BT.709 luma of an RGB triple, in the same units as the input.
 *
 * @param {number} red
 * @param {number} green
 * @param {number} blue
 * @returns {number}
 *
 * @example Math.round(luma709(255, 255, 255)) // 255
 * @example Math.round(luma709(191, 191, 0)) // 177  (75% yellow)
 */
export function luma709(red, green, blue) {
  return LUMA_709[0] * red + LUMA_709[1] * green + LUMA_709[2] * blue;
}

/**
 * Pure function. BT.709 colour difference (Cb, Cr) of an RGB triple in 0..1, each in -0.5..0.5.
 *
 * @param {number} red - 0..1
 * @param {number} green - 0..1
 * @param {number} blue - 0..1
 * @returns {[number, number]} [cb, cr]
 *
 * @example chroma709(0.5, 0.5, 0.5).map(v => Math.abs(+v.toFixed(6))) // [0, 0]  (grey has no chroma)
 * @example chroma709(0, 0, 1).map(v => +v.toFixed(3)) // [0.5, -0.046]  (blue sits on +Cb)
 */
export function chroma709(red, green, blue) {
  const luma = luma709(red, green, blue);
  return [(blue - luma) / CB_DIVISOR, (red - luma) / CR_DIVISOR];
}

/**
 * Pure function. Hue angle of an 8-bit RGB colour on the vectorscope: degrees counterclockwise from +Cb, +Cr up.
 *
 * @param {number[]} rgb - [r, g, b] 0..255
 * @returns {number} 0..360
 *
 * @example Math.round(hueDegrees([224, 172, 140])) // 129  (light skin: near the skin-tone line)
 * @example Math.round(hueDegrees([255, 0, 0])) // 103  (red)
 */
export function hueDegrees(rgb) {
  const [cb, cr] = chroma709(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255);
  return (Math.atan2(cr, cb) * 180 / Math.PI + 360) % 360;
}

/**
 * Pure function. Angle of the skin-tone line (the NTSC I axis) on a BT.709 Cb/Cr scope, in degrees counterclockwise
 * from +Cb: the I direction in U/V is turned back into colour differences, then into BT.709 Cb/Cr (both linear; grey
 * adds no chroma, so a difference vector is enough).
 *
 * @returns {number}
 *
 * @example +skinToneDegrees().toFixed(1) // 130.5
 */
export function skinToneDegrees() {
  const angle = NTSC_I_AXIS_DEGREES * Math.PI / 180;
  const blue = Math.cos(angle) / NTSC_U_SCALE;  // B - Y
  const red = Math.sin(angle) / NTSC_V_SCALE;  // R - Y
  const green = -(LUMA_601[0] * red + LUMA_601[2] * blue) / LUMA_601[1];  // G - Y: the differences carry no BT.601 luma
  const [cb, cr] = chroma709(red, green, blue);
  return Math.atan2(cr, cb) * 180 / Math.PI;
}

/**
 * Pure function. Waveform density grid: for each source column, how many pixels have each code value of a channel.
 * Row 0 is the top (code 255), so the grid reads like the plot. Row order of the source does not matter.
 *
 * @param {Uint8Array} rgba - (height, width, 4) RGBA bytes, row-major
 * @param {number} width
 * @param {number} height
 * @param {number} channel - CHANNEL.red | green | blue | luma
 * @returns {Uint32Array} (LEVELS, width) counts, row 0 = code 255
 *
 * @example
 *   const grid = waveformGrid(new Uint8Array([255, 0, 0, 255, 0, 0, 0, 255]), 2, 1, CHANNEL.red);
 *   [grid[0], grid[255 * 2 + 1]] // [1, 1]  (column 0 at the top, column 1 at the bottom)
 */
export function waveformGrid(rgba, width, height, channel) {
  const grid = new Uint32Array(LEVELS * width);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const value = channel === CHANNEL.luma ? Math.round(luma709(rgba[i], rgba[i + 1], rgba[i + 2])) : rgba[i + channel];
      grid[(LEVELS - 1 - value) * width + x]++;
    }
  }
  return grid;
}

/**
 * Pure function. Histogram of the red, green, blue and luma code values.
 *
 * @param {Uint8Array} rgba - (N, 4) RGBA bytes
 * @returns {Uint32Array[]} [red, green, blue, luma], each LEVELS bins
 *
 * @example histogramBins(new Uint8Array([255, 0, 0, 255])).map(bins => bins.indexOf(1)) // [255, 0, 0, 54]
 */
export function histogramBins(rgba) {
  const bins = [0, 1, 2, 3].map(() => new Uint32Array(LEVELS));
  for (let i = 0; i < rgba.length; i += 4) {
    bins[0][rgba[i]]++;
    bins[1][rgba[i + 1]]++;
    bins[2][rgba[i + 2]]++;
    bins[3][Math.round(luma709(rgba[i], rgba[i + 1], rgba[i + 2]))]++;
  }
  return bins;
}

/**
 * Pure function. Vectorscope grid: pixel counts and summed colours per (Cb, Cr) cell. The square grid spans
 * -extent..extent on both axes, +Cb to the right and +Cr up (row 0 is the top). Pixels past the extent fall outside the
 * grid and are not counted (none exist when extent >= 0.6: 100% magenta and green, the farthest colours, sit at 0.596).
 *
 * @param {Uint8Array} rgba - (N, 4) RGBA bytes
 * @param {number} size - cells per side
 * @param {number} extent - chroma at the grid's edge (0.5 is the 100% circle)
 * @returns {{count: Uint32Array, sum: Float32Array}} count (size, size); sum (size, size, 3) summed RGB bytes
 *
 * @example
 *   const {count} = vectorGrid(new Uint8Array([128, 128, 128, 255]), 4, 0.5);
 *   count.indexOf(1) // 10  (grey lands in the centre cell: row 2, column 2)
 */
export function vectorGrid(rgba, size, extent) {
  const count = new Uint32Array(size * size);
  const sum = new Float32Array(size * size * 3);
  const scale = size / (2 * extent);
  for (let i = 0; i < rgba.length; i += 4) {
    const [cb, cr] = chroma709(rgba[i] / 255, rgba[i + 1] / 255, rgba[i + 2] / 255);
    const column = Math.floor((cb + extent) * scale);
    const row = Math.floor((extent - cr) * scale);
    if (column < 0 || column >= size || row < 0 || row >= size) continue;
    const cell = row * size + column;
    count[cell]++;
    sum[cell * 3] += rgba[i];
    sum[cell * 3 + 1] += rgba[i + 1];
    sum[cell * 3 + 2] += rgba[i + 2];
  }
  return {count, sum};
}

/**
 * Pure function. Brightness 0..1 of a density cell: logarithmic, so a single stray pixel still shows and a solid area
 * glows without swamping. `reference` is the count that reads full; `gain` multiplies the result. The result is capped
 * at 1, the largest alpha a pixel can hold.
 *
 * @param {number} count
 * @param {number} reference - count that maps to 1
 * @param {number} gain
 * @returns {number} 0..1
 *
 * @example toneAlpha(0, 144, 1) // 0
 * @example +toneAlpha(9, 144, 1).toFixed(2) // 0.46
 * @example toneAlpha(144, 144, 2) // 1
 */
export function toneAlpha(count, reference, gain) {
  return Math.min(1, gain * Math.log1p(count) / Math.log1p(reference));
}

/**
 * Pure function. RGBA pixels of a density grid in one colour, its alpha from toneAlpha.
 *
 * @param {Uint32Array} grid - (rows, columns) counts
 * @param {number[]} rgb - [r, g, b] 0..255 colour of the trace
 * @param {number} reference - count that reads full
 * @param {number} gain
 * @returns {Uint8ClampedArray} (rows, columns, 4) RGBA, for ImageData
 *
 * @example Array.from(densityPixels(new Uint32Array([0, 144]), [255, 64, 0], 144, 1)) // [255, 64, 0, 0, 255, 64, 0, 255]
 */
export function densityPixels(grid, rgb, reference, gain) {
  const pixels = new Uint8ClampedArray(grid.length * 4);
  for (let i = 0; i < grid.length; i++) {
    pixels.set(rgb, i * 4);
    pixels[i * 4 + 3] = 255 * toneAlpha(grid[i], reference, gain);
  }
  return pixels;
}

/**
 * Pure function. RGBA pixels of a vectorscope grid, each cell in its own hue: the mean colour of its pixels, raised so
 * its largest channel is full (a dark red and a bright red show the same red). With `rgb` given, every cell uses it.
 *
 * @param {{count: Uint32Array, sum: Float32Array}} grid - from vectorGrid
 * @param {number} reference - count that reads full
 * @param {number} gain
 * @param {number[]|null} rgb - one colour for every cell, or null for hue colouring
 * @returns {Uint8ClampedArray} (size, size, 4) RGBA
 *
 * @example
 *   const grid = {count: new Uint32Array([2]), sum: new Float32Array([200, 100, 0])};
 *   Array.from(vectorPixels(grid, 2, 1, null)) // [255, 128, 0, 255]
 */
export function vectorPixels(grid, reference, gain, rgb) {
  const {count, sum} = grid;
  const pixels = new Uint8ClampedArray(count.length * 4);
  for (let i = 0; i < count.length; i++) {
    if (!count[i]) continue;
    if (rgb) pixels.set(rgb, i * 4);
    else {
      const peak = Math.max(sum[i * 3], sum[i * 3 + 1], sum[i * 3 + 2]) || 1;  // a black cell: no hue to raise
      for (let c = 0; c < 3; c++) pixels[i * 4 + c] = 255 * sum[i * 3 + c] / peak;
    }
    pixels[i * 4 + 3] = 255 * toneAlpha(count[i], reference, gain);
  }
  return pixels;
}

/**
 * Pure function. Heights 0..1 of histogram bins, scaled to the tallest bin of any of the given channels; logarithmic
 * scaling lifts small counts so shadows and highlights with few pixels still show.
 *
 * @param {Uint32Array} bins
 * @param {number} tallest - the largest count among all shown channels
 * @param {boolean} logarithmic
 * @returns {Float32Array}
 *
 * @example Array.from(binHeights(new Uint32Array([0, 50, 100]), 100, false)) // [0, 0.5, 1]
 * @example +binHeights(new Uint32Array([10]), 100, true)[0].toFixed(2) // 0.52
 */
export function binHeights(bins, tallest, logarithmic) {
  const scale = logarithmic ? count => Math.log1p(count) / Math.log1p(tallest) : count => count / tallest;
  return Float32Array.from(bins, count => tallest ? scale(count) : 0);
}

/**
 * Pure function. The six vectorscope targets of colour bars at a level (0.75 = 75% bars): label, colour and (Cb, Cr).
 *
 * @param {number} level - 0..1 bar amplitude
 * @returns {{label: string, rgb: number[], cb: number, cr: number}[]}
 *
 * @example colourBarTargets(0.75).map(target => target.label) // ["R", "Mg", "B", "Cy", "G", "Yl"]
 * @example colourBarTargets(0.75)[0].cr.toFixed(3) // "0.375"  (75% red)
 */
export function colourBarTargets(level) {
  const bars = [["R", [1, 0, 0]], ["Mg", [1, 0, 1]], ["B", [0, 0, 1]], ["Cy", [0, 1, 1]], ["G", [0, 1, 0]], ["Yl", [1, 1, 0]]];
  return bars.map(([label, rgb]) => {
    const [cb, cr] = chroma709(...rgb.map(v => v * level));
    return {label, rgb, cb, cr};
  });
}

/**
 * Pure function. Delay before the next throttled redraw: none once the interval since the last draw has passed.
 *
 * @param {number} lastDraw - ms timestamp of the last draw
 * @param {number} now - ms timestamp
 * @param {number} interval - fewest ms between draws
 * @returns {number} ms to wait
 *
 * @example throttleDelay(1000, 1030, 66) // 36
 * @example throttleDelay(1000, 1200, 66) // 0
 */
export function throttleDelay(lastDraw, now, interval) {
  return Math.max(0, lastDraw + interval - now);
}
