/**
 * World map image: one pixel per tile, only the blocks the player has seen. Pure computation on typed arrays (no DOM until `drawMap`).
 */
import {TILES, WALLS, LIQUIDS} from "../game/data/tiles.js";
import {EXPLORE_CELL} from "../game/core/game.js";

const UNSEEN = [10, 12, 18, 255];
const SKY = [96, 150, 214, 255];
const CAVE_AIR = [26, 28, 38, 255];
const WALL_DARKEN = 0.45;
const LIQUID_MIX = 0.7;  // how much of the liquid colour covers the tile below on the map

const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
const TILE_RGB = TILES.map(t => [...hex(t.gem ?? t.c[0]), 255]);
const WALL_RGB = WALLS.map(w => [...hex(w.c[0]).map(v => v * WALL_DARKEN), 255]);
const LIQUID_RGB = LIQUIDS.map(l => (l ? l.color.map(v => v * 255) : null));

/**
 * Pure function. The map colour of one cell [r, g, b, a].
 *
 * @example cellColor({tile: 0, wall: 0, liq: 0, liqType: 0}, true) // SKY when the cell is open to the sky
 */
export function cellColor(cell, openToSky) {
  if (cell.liq > 0) {
    const base = cell.tile ? TILE_RGB[cell.tile] : CAVE_AIR, l = LIQUID_RGB[cell.liqType];
    return [0, 1, 2].map(i => base[i] + (l[i] - base[i]) * LIQUID_MIX).concat(255);
  }
  if (cell.tile) return TILE_RGB[cell.tile];
  if (cell.wall) return WALL_RGB[cell.wall];
  return openToSky ? SKY : CAVE_AIR;
}

/**
 * Pure function. RGBA bytes of the whole map: unseen blocks dark, seen cells coloured.
 *
 * @param {import("../game/world/world.js").World} world
 * @param {Uint8Array} explored one byte per 4 x 4 tile block, row major, `exploredW` blocks wide
 * @param {number} exploredW
 * @returns {Uint8ClampedArray} (H, W, 4) RGBA, H = world.height, W = world.width
 */
export function buildMapPixels(world, explored, exploredW) {
  const {width: W, height: H} = world, out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    const rowBlock = (y / EXPLORE_CELL | 0) * exploredW;
    for (let x = 0; x < W; x++) {
      const i = y * W + x, o = i * 4;
      const c = explored[rowBlock + (x / EXPLORE_CELL | 0)] ? cellColor({tile: world.tile[i], wall: world.wall[i], liq: world.liq[i], liqType: world.liqType[i]}, y < world.skyTop[x]) : UNSEEN;
      out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = c[3];
    }
  }
  return out;
}

/** Command. Draw the map into a canvas (resizing it to the world). */
export function drawMap(canvas, world, explored, exploredW) {
  canvas.width = world.width; canvas.height = world.height;
  canvas.getContext("2d").putImageData(new ImageData(buildMapPixels(world, explored, exploredW), world.width, world.height), 0, 0);
}
