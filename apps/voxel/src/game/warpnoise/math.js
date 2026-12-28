/**
 * Pure helpers of the warped-noise view (see index.js). The GPU passes in shaders.js do the same sums per pixel; these are the CPU
 * versions, used for the uniforms and by tests/warpnoise.mjs to check the statistics.
 */

/**
 * Pure function. The rounded integral noise warp at one source pixel. Every pixel of the new frame takes exactly one source pixel (the
 * coordinates are rounded); when k new pixels take the same source, its value X is split into k parts that add up to X (a Brownian
 * bridge with equal steps), and each part is scaled back to unit variance:
 *
 *     out_j = X / √k + Z_j − mean(Z)        (Z_j fresh standard normals, one per new pixel)
 *
 * Each out_j is standard normal and the k values are independent of each other, so the frame stays white noise; their sum is √k · X,
 * so the old value is carried, not thrown away. k = 1 copies X unchanged. A source nobody takes is dropped (the surface went out of view).
 * @param {number} x - the source value X
 * @param {number[]} z - one fresh standard normal per new pixel that takes this source (k = z.length >= 1)
 * @returns {number[]} the k new values
 * @example splitShares(1.5, [0.3]) // [1.5]
 * @example splitShares(2, [1, -1]) // [2.414213562373095, 0.41421356237309515]: X / √2 = 1.414, Z − mean(Z) = ±1
 * @example splitShares(2, [0.5, 0.5]).reduce((a, b) => a + b) // 2.8284271247461903 (= √2 · 2)
 */
export function splitShares(x, z) {
  if (!z.length) throw new Error("splitShares: a source needs at least one new pixel");
  const mean = z.reduce((a, b) => a + b, 0) / z.length, base = x / Math.sqrt(z.length);
  return z.map(v => base + v - mean);
}

/**
 * Pure function. The share of pixels that hold a star, from the scene brightness under that pixel. A plain "brightness = star
 * density" mapping sends every dark place to zero stars, so a cave or the night turns pure black (owner, msg 194: "darkness goes to
 * zero, if you're not careful"). Two terms keep the dark alive: a floor (the share of the full density that even black keeps) and a
 * gamma below 1 that lifts the shadows.
 *
 *     p = density · (floor + (1 − floor) · luma^gamma)
 *
 * @param {number} luma - scene brightness 0..1 (sRGB luma, the brightness you see)
 * @param {{density: number, floor: number, gamma: number}} o - density: share of pixels with a star where the scene is white (0..1)
 * @returns {number} probability 0..1 that the pixel is a star
 * @example starChance(0, {density: 0.02, floor: 0.25, gamma: 0.6}) // 0.005: black keeps a quarter of the stars
 * @example starChance(1, {density: 0.02, floor: 0.25, gamma: 0.6}) // 0.02
 * @example starChance(0, {density: 0.02, floor: 0, gamma: 1}) // 0: the mapping the owner warned about
 */
export function starChance(luma, {density, floor, gamma}) {
  return density * (floor + (1 - floor) * Math.pow(Math.max(0, luma), gamma));
}

/**
 * Pure function. Screen disparity in pixels between the two eyes for a point at view depth z, for parallel eye cameras `ipd` blocks
 * apart: f · ipd / z with f the focal length in pixels. Points at infinity get 0 (they sit on the screen until the depth shift moves them).
 * @param {number} z - view depth in blocks
 * @param {number} ipd - distance between the eyes in blocks
 * @param {number} heightPx - drawing buffer height
 * @param {number} fovDeg - vertical field of view
 * @returns {number}
 * @example disparityPx(10, 0.1, 1000, 90) // 5: f = 500 px
 * @example disparityPx(1e9, 0.1, 1000, 90) < 1e-6 // true
 */
export function disparityPx(z, ipd, heightPx, fovDeg) {
  return focalPx(heightPx, fovDeg) * ipd / z;
}

/**
 * Pure function. Focal length in pixels of a perspective camera.
 * @example focalPx(1000, 90) // 500
 * @example Math.round(focalPx(1080, 78)) // 667
 */
export function focalPx(heightPx, fovDeg) {
  return heightPx / (2 * Math.tan(fovDeg * Math.PI / 360));
}

/**
 * Pure function. Gaussian blur sigma in pixels of the blue-noise high pass. The owner's demo cuts at D0 = min(W, H) / 8 cycles per
 * frame with sigma = H / (2π · D0); on a screen wider than tall that is 8 / 2π pixels whatever the resolution, which is what this returns
 * (screens taller than wide get the same pixel sigma instead of a wider one).
 * @example blueSigma() // 1.2732395447351628
 */
export const blueSigma = () => BLUE_CUTOFF_DIVIDER / (2 * Math.PI);
const BLUE_CUTOFF_DIVIDER = 8;

/**
 * Standard deviation correction after each blue-noise iteration (from the owner's demo, measured there): high-passed white noise has
 * a std below 1, and the k-th pass is multiplied by the k-th entry. The table has 10 entries, so the view offers 1 to 10 passes.
 */
export const BLUE_INV_SIGMA = [1.083608, 1.035389, 1.023437, 1.017777, 1.014435, 1.012213, 1.010624, 1.009426, 1.008490, 1.007737];

/**
 * Pure function. Normalized 1D Gaussian weights for offsets -r..r.
 * @param {number} sigma @param {number} r
 * @returns {number[]} 2r + 1 weights that sum to 1
 * @example gaussWeights(1, 1).map(w => w.toFixed(3)) // ["0.274", "0.452", "0.274"]
 */
export function gaussWeights(sigma, r) {
  const w = Array.from({length: 2 * r + 1}, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  const sum = w.reduce((a, b) => a + b, 0);
  return w.map(v => v / sum);
}

/**
 * Pure function. Star density slider: the slider holds log10 of the share of pixels with a star; this is the label.
 * @example densityLabel(-1.5) // "1 in 32 pixels"
 * @example densityLabel(0) // "every pixel"
 */
export function densityLabel(log10) {
  const n = Math.round(Math.pow(10, -log10));
  return n <= 1 ? "every pixel" : `1 in ${n} pixels`;
}
