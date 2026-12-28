/* The minimap's picture of a level: one pixel per tile, each the average colour of that tile's art in the level's theme. */

import {TILE} from "../game/constants.js";
import {EMPTY} from "../game/tiles.js";

const averages = new Map();  // `${theme}:${layer}:${code}` -> [r, g, b, a]
const ENTITY_DOT = [255, 214, 92, 255];  // entities show as warm dots, like coins, readable on every theme

/**
 * Query (reads and caches art pixels). The average colour of a tile's art; transparent pixels count as nothing.
 *
 * @returns {number[]} [r, g, b, a] 0..255, a = 0 for art with no opaque pixels
 */
export function tileAverage(art, code, theme, layer) {
  const key = `${theme}:${layer}:${code}`;
  if (averages.has(key)) return averages.get(key);
  const canvas = new OffscreenCanvas(TILE, TILE);
  const ctx = canvas.getContext("2d");
  art.drawTile(ctx, code, theme, layer, 0, 0, (dx, dy) => dy >= 0, 0);
  const data = ctx.getImageData(0, 0, TILE, TILE).data;
  const sum = [0, 0, 0, 0];
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 0) { sum[0] += data[i]; sum[1] += data[i + 1]; sum[2] += data[i + 2]; sum[3] += 1; }
  const out = sum[3] ? [sum[0] / sum[3], sum[1] / sum[3], sum[2] / sum[3], Math.round((255 * sum[3]) / (TILE * TILE))] : [0, 0, 0, 0];
  averages.set(key, out);
  return out;
}

/**
 * Pure function. Alpha-composites colour `top` over `bottom` (both [r, g, b, a] 0..255).
 *
 * @example over([255, 0, 0, 255], [0, 0, 255, 255]) // [255, 0, 0, 255]
 * @example over([255, 0, 0, 0], [0, 0, 255, 255]) // [0, 0, 255, 255]
 */
export function over(top, bottom) {
  const a = top[3] / 255;
  return [top[0] * a + bottom[0] * (1 - a), top[1] * a + bottom[1] * (1 - a), top[2] * a + bottom[2] * (1 - a), Math.max(top[3], bottom[3])];
}

/**
 * Pure function. Parses "#rrggbb" into [r, g, b, 255].
 *
 * @example hexColor("#ff8000") // [255, 128, 0, 255]
 */
export function hexColor(hex) {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

/* Longest side of the thumbnail canvas. Browsers refuse bigger canvases (a blank canvas past 32767 px in Firefox, past 4096 x 4096 px of area on
   iOS Safari), so a level wider than this is sampled, one pixel per `thumbStep` tiles. */
const THUMB_MAX_SIDE = 4096;

/**
 * Pure function. Tiles per thumbnail pixel: 1 until the level's longer side passes THUMB_MAX_SIDE.
 *
 * @example thumbStep(64, 18) // 1
 * @example thumbStep(4096, 10) // 1
 * @example thumbStep(10000, 200) // 3
 */
export const thumbStep = (w, h) => Math.ceil(Math.max(w, h) / THUMB_MAX_SIDE);

/**
 * Query (reads art). A data URL of the level at one pixel per tile (one per `thumbStep` tiles on a huge level): sky, back, main and front layers, entity dots.
 *
 * @returns {string} PNG data URL
 */
export function levelThumbnail(art, level) {
  const {width, height, theme} = level;
  const step = thumbStep(width, height);
  const w = Math.ceil(width / step), h = Math.ceil(height / step);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(w, h);
  const colors = art.themeColors(theme);
  const top = hexColor(colors.skyTop), bottom = hexColor(colors.skyBottom);
  for (let y = 0; y < h; y++) {
    const t = y / Math.max(1, h - 1);
    const sky = [top[0] + (bottom[0] - top[0]) * t, top[1] + (bottom[1] - top[1]) * t, top[2] + (bottom[2] - top[2]) * t, 255];
    for (let x = 0; x < w; x++) {
      let color = sky;
      for (const layer of ["back", "main", "front"]) {
        const code = level.layers[layer][y * step * width + x * step];
        if (code !== EMPTY) color = over(tileAverage(art, code, theme, layer), color);
      }
      image.data.set(color.map(Math.round), (y * w + x) * 4);
    }
  }
  for (const e of level.entities) if (e.x >= 0 && e.y >= 0 && e.x < width && e.y < height) image.data.set(ENTITY_DOT, (Math.floor(e.y / step) * w + Math.floor(e.x / step)) * 4);
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL();
}
