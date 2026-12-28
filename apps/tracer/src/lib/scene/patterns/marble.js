/**
 * Marble: polished stone with turbulent veins of color2 through the material colour, and soft clouds in the body.
 * Also exports the tileable noise tools the other natural patterns (wood, leather, brushed, sunburst) paint with.
 */
import {makeCanvas} from "../patterns.js";

const NOISE_CELLS = 8;  // lattice cells across one tile at the base octave: big, slow features

/**
 * Pure function. A hash of two integers and a seed to [0, 1).
 *
 * Examples:
 *   >>> // hash2(3, 7, 1) -> 0.61... (the same every time)
 */
export function hash2(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed + 1, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Pure function. Smooth value noise that repeats every `period` cells, so textures tile with no visible join.
 *
 * Args:
 *   x, y (number): position in cells
 *   period (number): integer number of cells in x before it repeats
 *   seed (number): integer
 *   periodY (number): integer number of cells in y before it repeats (stretched noise, e.g. wood pores)
 *
 * Returns:
 *   number in [0, 1)
 *
 * Examples:
 *   >>> // valueNoise(0.5, 0.5, 8, 0) === valueNoise(8.5, 0.5, 8, 0) -> true
 */
export function valueNoise(x, y, period, seed, periodY = period) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const wrapX = n => ((n % period) + period) % period, wrapY = n => ((n % periodY) + periodY) % periodY;
  const a = hash2(wrapX(x0), wrapY(y0), seed), b = hash2(wrapX(x0 + 1), wrapY(y0), seed);
  const c = hash2(wrapX(x0), wrapY(y0 + 1), seed), d = hash2(wrapX(x0 + 1), wrapY(y0 + 1), seed);
  return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
}

/**
 * Pure function. Fractal (fBm) tileable noise over a unit tile: octaves of valueNoise at doubling frequency.
 *
 * Args:
 *   u, v (number): position in the tile, 0..1
 *   cells (number): lattice cells across the tile at the first octave
 *   octaves (number)
 *   seed (number): integer
 *
 * Returns:
 *   number, about 0..1 (mean 0.5)
 *
 * Examples:
 *   >>> // fbm(0.25, 0.5, 8, 5, 3) -> 0.47... ; fbm(1.25, 0.5, 8, 5, 3) -> the same (it tiles)
 */
export function fbm(u, v, cells, octaves, seed) {
  let sum = 0, amplitude = 0.5, norm = 0;
  for (let i = 0; i < octaves; i++) {
    const period = cells << i;
    sum += amplitude * valueNoise(u * period, v * period, period, seed + i * 17);
    norm += amplitude;
    amplitude *= 0.5;
  }
  return sum / norm;
}

/**
 * Pure function. "#rrggbb" to [r, g, b] in 0..255.
 *
 * Examples:
 *   >>> // hexToRgb("#ff8000") -> [255, 128, 0]
 */
export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Near-pure function (allocates canvases). Paints colour, roughness and height canvases pixel by pixel from one
 * function of the tile position.
 *
 * Args:
 *   size (number): canvas side in px
 *   shade ((u, v) => {color: [r, g, b] 0..255, roughness?: 0..1, height?: 0..1}): u, v in 0..1, v down the canvas
 *
 * Returns:
 *   {color, roughness?, height?}: canvases (roughness and height only when shade returned them)
 *
 * Examples:
 *   >>> // paintTile(4, () => ({color: [255, 0, 0], roughness: 0.5})).roughness -> 4x4 mid-grey canvas
 */
export function paintTile(size, shade) {
  const color = new ImageData(size, size), roughness = new ImageData(size, size), height = new ImageData(size, size);
  let hasRoughness = false, hasHeight = false;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const out = shade((x + 0.5) / size, (y + 0.5) / size), i = (y * size + x) * 4;
      color.data[i] = out.color[0]; color.data[i + 1] = out.color[1]; color.data[i + 2] = out.color[2]; color.data[i + 3] = 255;
      if (out.roughness !== undefined) { hasRoughness = true; roughness.data[i] = roughness.data[i + 1] = roughness.data[i + 2] = out.roughness * 255; roughness.data[i + 3] = 255; }
      if (out.height !== undefined) { hasHeight = true; height.data[i] = height.data[i + 1] = height.data[i + 2] = out.height * 255; height.data[i + 3] = 255; }
    }
  }
  const toCanvas = data => { const canvas = makeCanvas(size); canvas.getContext("2d").putImageData(data, 0, 0); return canvas; };
  return {color: toCanvas(color), roughness: hasRoughness ? toCanvas(roughness) : undefined, height: hasHeight ? toCanvas(height) : undefined};
}

/**
 * Pure function. Linear blend of two RGB colours.
 *
 * Examples:
 *   >>> // mixRgb([0, 0, 0], [255, 255, 255], 0.5) -> [127.5, 127.5, 127.5]
 */
export function mixRgb(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export default {
  name: "marble",
  label: "Marble",
  params: {scale: 1, color2: "#7d7873", veins: 3, turbulence: 5, sharpness: 0.06, roughness: 0.06, seed: 1},
  /**
   * Near-pure function (allocates canvases). One tile of polished marble.
   *
   * Args:
   *   size (number): canvas side in px
   *   base (string): stone colour
   *   params ({color2: vein colour, veins: vein bands across the tile, turbulence: how far the veins wander,
   *            sharpness: vein width (smaller = thinner), roughness: polish, 0 = mirror, seed: integer variant})
   *
   * Returns:
   *   {color, roughness}: canvases
   *
   * Examples:
   *   >>> // paint({size: 1024, base: "#e8e2d8", params: {color2: "#7d7873", veins: 3, turbulence: 5, sharpness: 0.06, roughness: 0.06, seed: 1}}) -> Carrara-like tile
   */
  paint({size, base, params}) {
    const stone = hexToRgb(base), vein = hexToRgb(params.color2);
    return paintTile(size, (u, v) => {
      const warp = fbm(u, v, NOISE_CELLS / 2, 6, params.seed);
      // |sin(pi (a u + b v))| with whole a and b repeats every tile, so the veins run diagonally and still tile
      const band = Math.abs(Math.sin(Math.PI * (params.veins * u + Math.round(params.veins * 0.6) * v + params.turbulence * warp)));
      const fine = Math.abs(Math.sin(Math.PI * (params.veins * 3 * u - Math.round(params.veins * 1.2) * v + params.turbulence * 1.6 * fbm(u, v, NOISE_CELLS, 5, params.seed + 7))));
      const veinAmount = Math.max(Math.exp(-band / params.sharpness), 0.45 * Math.exp(-fine / (params.sharpness * 0.5)));
      const cloud = (fbm(u, v, NOISE_CELLS / 2, 4, params.seed + 3) - 0.5) * 0.35;
      const body = stone.map(channel => channel * (1 + cloud));
      return {color: mixRgb(body, vein, veinAmount).map(channel => Math.max(0, Math.min(255, channel))), roughness: params.roughness * (1 + veinAmount)};
    });
  },
};
