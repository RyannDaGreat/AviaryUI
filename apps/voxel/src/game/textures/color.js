/**
 * Colour tools for the block and item art. Shade ramps are built in OKLab so a step in lightness looks the same on every
 * hue, shadows lean toward blue-violet and highlights toward warm yellow, and no ramp reaches pure black or pure white.
 */

const WARM_WHITE = [255, 247, 224];
const COOL_BLACK = [14, 12, 38];

const SHADOW_L = 0.2; // OKLab lightness the darkest ramp step drops (amp 1)
const LIGHT_L = 0.15; // OKLab lightness the lightest ramp step gains (amp 1)
const SHADOW_HUE = 285; // degrees: blue-violet
const LIGHT_HUE = 85; // degrees: warm yellow
const HUE_PULL = 0.3; // share of the arc to the shadow or light hue that a full step turns
const HUE_PULL_MAX = 26; // degrees, so a red never turns into a purple
const TINT = 0.018; // chroma added toward the shadow or light hue (lets greys lean cool in shade, warm in light)
const L_FLOOR = 0.16; // no ramp step is darker than this (OKLab lightness)
const L_CEIL = 0.97;

/** Pure function. "#rrggbb" to [r, g, b]. @example hex("#ff8000") // [255, 128, 0] */
export const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));

/** Pure function. Linear blend of two colours in sRGB. @example mix([0, 0, 0], [100, 200, 50], 0.5) // [50, 100, 25] */
export const mix = (a, b, t) => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t);

/** Pure function. Colour moved toward warm white. @example lighten([100, 100, 100], 0) // [100, 100, 100] */
export const lighten = (c, t) => mix(c, WARM_WHITE, t);

/** Pure function. Colour moved toward a cool near-black (shadows lean blue). @example darken([100, 100, 100], 0) // [100, 100, 100] */
export const darken = (c, t) => mix(c, COOL_BLACK, t);

const toLinear = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const fromLinear = v => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055);

/**
 * Pure function. sRGB [r, g, b] (0..255) to OKLab [L, a, b].
 *
 * @example toOklab([255, 255, 255]).map(v => Math.round(v * 100) / 100) // [1, 0, 0]
 */
export function toOklab([R, G, B]) {
  const r = toLinear(R), g = toLinear(G), b = toLinear(B);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

/** Pure function. OKLab [L, a, b] to sRGB [r, g, b] (0..255, clamped). @example fromOklab([1, 0, 0]).map(Math.round) // [255, 255, 255] */
export function fromOklab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return lin.map(v => Math.max(0, Math.min(255, fromLinear(v))));
}

/** Pure function. Signed shortest turn in degrees from angle a to angle b. @example turn(350, 10) // 20 */
const turn = (a, b) => ((b - a + 540) % 360) - 180;

/**
 * Pure function. One shade of c: d = -1 is the deepest shadow, 0 is c itself, +1 the brightest light. Lightness moves, the
 * hue turns toward blue-violet in shadow and warm yellow in light, and a faint tint is added so greys do not go dead.
 *
 * @param {number[]} c - [r, g, b]
 * @param {number} d - -1 .. 1, scaled by the caller's amplitude
 * @returns {number[]} [r, g, b]
 *
 * @example shade([140, 140, 148], 0).map(Math.round) // [140, 140, 148]
 * @example shade([140, 140, 148], -1)[2] > shade([140, 140, 148], -1)[0] // true (the shadow leans blue)
 */
export function shade(c, d) {
  if (d === 0) return [...c];
  const [L, a, b] = toOklab(c), C = Math.hypot(a, b), h = Math.atan2(b, a) * 180 / Math.PI, k = Math.abs(d);
  const target = d < 0 ? SHADOW_HUE : LIGHT_HUE, rad = target * Math.PI / 180;
  const toward = turn(h, target), shift = Math.sign(toward) * Math.min(Math.abs(toward) * HUE_PULL, HUE_PULL_MAX) * Math.min(1, k);
  const hue = (h + shift) * Math.PI / 180;
  const chroma = C * (d < 0 ? 1 - 0.08 * k : 1 - 0.14 * k);
  const L2 = Math.max(L_FLOOR, Math.min(L_CEIL, L + (d < 0 ? d * SHADOW_L : d * LIGHT_L)));
  return fromOklab([L2, chroma * Math.cos(hue) + TINT * k * Math.cos(rad) * (C < 0.05 ? 1 : 0.4), chroma * Math.sin(hue) + TINT * k * Math.sin(rad) * (C < 0.05 ? 1 : 0.4)]);
}

/**
 * Pure function. n shades of c from dark to light; the middle one is c itself when n is odd.
 *
 * @param {number[]} c - [r, g, b]
 * @param {number} n - shade count
 * @param {number} amp - 1 is the full range, 0.5 gives a calm material
 * @returns {number[][]} n colours
 *
 * @example ramp([100, 160, 80], 5, 1).length // 5
 * @example ramp([100, 160, 80], 5, 0.5)[2] // [100, 160, 80]
 */
export function ramp(c, n = 5, amp = 1) {
  return Array.from({length: n}, (_, i) => shade(c, (2 * i / (n - 1) - 1) * amp));
}

/** Pure function. Perceived lightness of a colour, 0..255. @example lum([255, 255, 255]) // 255 */
export const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
