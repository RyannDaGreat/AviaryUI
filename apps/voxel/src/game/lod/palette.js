/**
 * Far terrain colours: the average colour of each block's own tiles (what the tile looks like from far away, after mip-mapping), so
 * the far land has the same colours as the near chunks. Like Distant Horizons: alpha-weighted, averaged in linear light.
 */
import {srgbByteToLinear} from "./mesh.js";

/** Face index of the top and of a side face in FACE_TILE (blocks.js FACE_NAMES: +x, -x, +y, -y, +z, -z). */
const TOP_FACE = 2, SIDE_FACE = 0, FACES = 6;
/**
 * Pure function. Average linear colour of one tile layer, over its visible texels (alpha-weighted).
 *
 * @param {Uint8Array} data - RGBA bytes of all layers (sRGB colour), layer after layer
 * @param {number} tileSize - texels per side
 * @param {number} layer
 * @returns {number[]} [r, g, b] linear
 *
 * @example tileAverage(new Uint8Array([255, 0, 0, 255, 0, 0, 255, 255, 9, 9, 9, 0, 0, 0, 255, 255]), 2, 0).map(v => v.toFixed(2)) // ["0.33", "0.00", "0.67"] (the clear texel counts for nothing)
 */
export function tileAverage(data, tileSize, layer) {
  const px = tileSize * tileSize, o = layer * px * 4, sum = [0, 0, 0];
  let weight = 0;
  for (let i = 0; i < px; i++) {
    const a = data[o + i * 4 + 3] / 255;
    if (a <= 0) continue;
    for (let k = 0; k < 3; k++) sum[k] += srgbByteToLinear(data[o + i * 4 + k]) * a;
    weight += a;
  }
  if (weight === 0) return [0, 0, 0];
  return sum.map(v => v / weight);
}

/**
 * Pure function. The far terrain palette.
 *
 * @param {Uint8Array} tileData - the renderer's base tile layers (render.js `tileData`)
 * @param {number} tileSize
 * @param {Uint16Array} faceTile - tile layer per block id and face (blocks.js FACE_TILE)
 * @param {number} blockCount
 * @param {Record<string, number>} ids - block ids by key (blocks.js ID)
 * @returns {{top: Float32Array, side: Float32Array, water: number[], ice: number[]}} linear [r, g, b] per block id (top and side), water and ice tops
 *
 * @example // buildPalette(renderer.tileData, TILE_SIZE, FACE_TILE, BLOCK_COUNT, ID).top.length === BLOCK_COUNT * 3 // true
 */
export function buildPalette(tileData, tileSize, faceTile, blockCount, ids) {
  const cache = new Map(), avg = layer => { if (!cache.has(layer)) cache.set(layer, tileAverage(tileData, tileSize, layer)); return cache.get(layer); };
  const top = new Float32Array(blockCount * 3), side = new Float32Array(blockCount * 3);
  for (let id = 0; id < blockCount; id++) {
    top.set(avg(faceTile[id * FACES + TOP_FACE]), id * 3);
    side.set(avg(faceTile[id * FACES + SIDE_FACE]), id * 3);
  }
  const water = avg(faceTile[ids.water_8 * FACES + TOP_FACE]), ice = avg(faceTile[ids.ice * FACES + TOP_FACE]);
  return {top, side, water, ice};
}
