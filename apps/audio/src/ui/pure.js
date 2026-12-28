/**
 * Pure helpers of the panels and controls, kept out of the components so they can be tested without a browser.
 */

const LOG_SLIDER_RATIO = 100;  // a number whose range spans two decades or more (Hz, ms) is easier to set on a log slider
const NAVIGATOR_EDGE_REACH = 6;  // px either side of the navigator window's edge that grabs it for zooming
export const MIN_HZ = 20, MAX_HZ = 20000;  // the audible range: the frequency axis of every graph in the app
const LOSSLESS_RATIO = 0.6;  // FLAC of music is about 60% of the PCM size
const BYTES_PER_KBPS_SECOND = 125;  // a bit rate in kbps is 125 bytes per second
const OGG_BASE_KBPS = 64, OGG_KBPS_PER_QUALITY = 16;  // Vorbis quality q lands near 64 + 16 q kbps; only the size estimate uses this
const EXPORT_CHANNELS = 2;  // the mix is always stereo
const PCM_BYTES = {wav16: 2, wav24: 3, wav32f: 4, flac16: 2, flac24: 3};
const WAV_HEADER_BYTES = 44;

/**
 * Pure function. Whether a parameter reads best on a logarithmic slider.
 *
 * @param {{min: number, max: number}} param
 * @example isLog({min: 10, max: 20000}) // true
 * @example isLog({min: -24, max: 24}) // false
 */
export const isLog = param => param.min > 0 && param.max / param.min >= LOG_SLIDER_RATIO;

/**
 * Pure function. Decimal places a step needs.
 *
 * @example decimals(0.1) // 1
 * @example decimals(1) // 0
 * @example decimals(undefined) // 0
 */
export const decimals = step => Math.max(0, Math.ceil(-Math.log10(step ?? 1) - 1e-9));

/**
 * Pure function. Position (0..1) of a value along a slider; a log slider spaces values by ratio (for Hz).
 *
 * @example position(100, 10, 1000, true) // 0.5
 * @example position(25, 0, 100, false) // 0.25
 */
export const position = (v, lo, hi, logarithmic) => logarithmic ? Math.log(Math.max(v, lo) / lo) / Math.log(hi / lo) : (v - lo) / (hi - lo);

/**
 * Pure function. Value at a position (0..1) of a slider; the inverse of position.
 *
 * @example valueAt(0.5, 10, 1000, true) // 100
 * @example valueAt(0.25, 0, 100, false) // 25
 */
export const valueAt = (p, lo, hi, logarithmic) => logarithmic ? lo * (hi / lo) ** p : lo + p * (hi - lo);

/**
 * Pure function. Horizontal position (0..1) of a frequency on the log axis of the graphs.
 *
 * @example hzToX(20) // 0
 * @example hzToX(20000) // 1
 * @example Math.round(hzToX(1000) * 100) // 57
 */
export const hzToX = hz => Math.log(hz / MIN_HZ) / Math.log(MAX_HZ / MIN_HZ);

/**
 * Pure function. What a press at x grabs on the navigator: the window's left edge, right edge, inside, or the strip outside.
 *
 * @param {number} x
 * @param {[number, number]} window - the window's left and right x
 * @example grab(10, [10, 50]) // "left"
 * @example grab(30, [10, 50]) // "inside"
 * @example grab(80, [10, 50]) // "outside"
 */
export function grab(x, [a, b]) {
  if (Math.abs(x - a) <= NAVIGATOR_EDGE_REACH) return "left";
  if (Math.abs(x - b) <= NAVIGATOR_EDGE_REACH) return "right";
  return x > a && x < b ? "inside" : "outside";
}

/**
 * Pure function. The frequency of the loudest bin (not the DC bin), in Hz.
 *
 * @param {{freqs: Float32Array, db: Float32Array}} spectrum
 * @example peakFrequency({freqs: Float32Array.of(0, 100, 200), db: Float32Array.of(-6, -10, -30)}) // 100
 */
export function peakFrequency({freqs, db}) {
  let best = 1;
  for (let k = 1; k < db.length; k++) if (db[k] > db[best]) best = k;
  return freqs[best];
}

/**
 * Pure function. Rough size of an exported file in bytes, shown so a user sees what a choice costs.
 *
 * @param {{id: string}} format - an EXPORT_FORMATS entry
 * @param {{kbps?: number, quality?: number}} options - resolved options
 * @param {number} seconds
 * @param {number} rate - Hz
 * @example estimateBytes({id: "wav16"}, {}, 10, 48000) // 1920044
 * @example estimateBytes({id: "mp3"}, {kbps: 192}, 10, 48000) // 240000
 */
export function estimateBytes(format, options, seconds, rate) {
  const pcm = seconds * rate * EXPORT_CHANNELS * PCM_BYTES[format.id];
  if (format.id.startsWith("wav")) return Math.round(pcm) + WAV_HEADER_BYTES;
  if (format.id.startsWith("flac")) return Math.round(pcm * LOSSLESS_RATIO);
  return Math.round(seconds * (options.kbps ?? OGG_BASE_KBPS + OGG_KBPS_PER_QUALITY * options.quality) * BYTES_PER_KBPS_SECOND);
}

/**
 * Pure function. A byte count as text.
 *
 * @example sizeText(1920044) // "1.8 MB"
 * @example sizeText(2048) // "2 KB"
 */
export const sizeText = bytes => bytes < 1024 ** 2 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`;
