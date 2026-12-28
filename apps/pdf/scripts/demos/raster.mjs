// Small raster toolkit: colour maths, scene sampling and JPEG encoding.
import jpeg from 'jpeg-js';
import { hash2 } from './noise.mjs';

/**
 * Pure function. Parses "#rrggbb" into [r, g, b] floats in [0, 1].
 *
 * @param {string} hex
 * @returns {number[]}
 *
 * @example hexToRgb('#ff8000') // [1, 0.50196..., 0]
 */
export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/**
 * Pure function. Clamps x into [lo, hi].
 *
 * @example clamp(1.4, 0, 1) // 1
 * @example clamp(-2, 0, 1) // 0
 */
export const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

/**
 * Pure function. Hermite smoothstep between edges a and b (a may exceed b to invert).
 *
 * @example smoothstep(0, 1, 0.5) // 0.5
 * @example smoothstep(0, 1, 2) // 1
 */
export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/**
 * Pure function. Linear mix of two colours.
 *
 * @param {number[]} a - [r, g, b]
 * @param {number[]} b - [r, g, b]
 * @param {number} t - 0 gives a, 1 gives b
 * @returns {number[]}
 *
 * @example mix([0, 0, 0], [1, 1, 1], 0.25) // [0.25, 0.25, 0.25]
 */
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/**
 * Pure function. Adds two colours, scaling the second by k.
 *
 * @example add([0.1, 0.2, 0.3], [1, 1, 1], 0.5) // [0.6, 0.7, 0.8]
 */
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/**
 * Pure function. Multiplies a colour by a scalar.
 *
 * @example scale([0.5, 0.2, 1], 2) // [1, 0.4, 2]
 */
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

/**
 * Pure function. Samples a multi-stop gradient.
 *
 * @param {Array<[number, number[]]>} stops - Sorted [position, colour] pairs, positions in [0, 1]
 * @param {number} t
 * @returns {number[]}
 *
 * @example gradient([[0, [0, 0, 0]], [1, [1, 1, 1]]], 0.5) // [0.5, 0.5, 0.5]
 * @example gradient([[0, [0, 0, 0]], [0.5, [1, 0, 0]], [1, [1, 1, 1]]], 0.75) // [1, 0.5, 0.5]
 */
export function gradient(stops, t) {
  if (t <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [p1, c1] = stops[i];
    if (t <= p1) {
      const [p0, c0] = stops[i - 1];
      return mix(c0, c1, (t - p0) / (p1 - p0));
    }
  }
  return stops[stops.length - 1][1];
}

/**
 * Pure function. Renders a scene function into an RGBA byte buffer with supersampling,
 * a soft vignette and a whisper of film grain (which also hides gradient banding).
 *
 * @param {number} width - Pixels
 * @param {number} height - Pixels
 * @param {(x: number, y: number, aspect: number) => number[]} scene - x in [0, aspect], y in [0, 1] top to bottom; returns linear-ish [r, g, b]
 * @param {{supersample?: number, vignette?: number, grain?: number, seed?: number}} [options]
 * @returns {{width: number, height: number, data: Uint8Array}} (H, W, 4) uint8 RGBA, row-major
 *
 * @example renderScene(2, 1, () => [1, 0, 0], {vignette: 0, grain: 0}).data // Uint8Array [255,0,0,255, 255,0,0,255]
 */
export function renderScene(width, height, scene, { supersample = 1, vignette = 0.25, grain = 0.012, seed = 1 } = {}) {
  const aspect = width / height;
  const data = new Uint8Array(width * height * 4);
  const n = supersample;
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < n; sy++) {
        for (let sx = 0; sx < n; sx++) {
          const y = (py + (sy + 0.5) / n) / height;
          const x = ((px + (sx + 0.5) / n) / width) * aspect;
          const c = scene(x, y, aspect);
          r += c[0]; g += c[1]; b += c[2];
        }
      }
      const inv = 1 / (n * n);
      const dx = px / width - 0.5, dy = py / height - 0.5;
      const v = 1 - vignette * smoothstep(0.2, 0.75, Math.hypot(dx, dy));
      const noise = (hash2(px, py, seed) - 0.5) * grain;
      const i = (py * width + px) * 4;
      data[i] = Math.round(clamp(r * inv * v + noise) * 255);
      data[i + 1] = Math.round(clamp(g * inv * v + noise) * 255);
      data[i + 2] = Math.round(clamp(b * inv * v + noise) * 255);
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

/**
 * Pure function. Encodes an RGBA image as baseline JPEG bytes.
 *
 * @param {{width: number, height: number, data: Uint8Array}} image - (H, W, 4) uint8 RGBA
 * @param {number} quality - 1..100
 * @returns {Uint8Array} JPEG file bytes
 *
 * @example encodeJpeg(renderScene(8, 8, () => [0, 0, 1]), 80).slice(0, 2) // Uint8Array [0xFF, 0xD8]
 */
export function encodeJpeg(image, quality) {
  return new Uint8Array(jpeg.encode({ width: image.width, height: image.height, data: image.data }, quality).data);
}
