/**
 * The explored map: a top-down picture of the land the player has seen, kept as small colour tiles per chunk column and saved with the
 * world. Each column holds 4 x 4 pixels (one pixel is 4 x 4 blocks): the colour of the top block, shaded by height, and a byte that
 * names the region, so the map can mark charted regions. Ink is land only, never contents, and never fades.
 */
import {blocks} from "../blocks.js";
import {CS} from "../constants.js";

/** Blocks per map pixel at full detail, and pixels per column side. */
export const BLOCKS_PER_PIXEL = 4, PIXELS_PER_COLUMN = CS / BLOCKS_PER_PIXEL;
/** Bytes per pixel in a tile: r, g, b and the region byte. */
const BYTES = 4;
/** Hill shading: how strongly a height step against the north-west neighbour lightens or darkens a pixel, and the clamp of the effect. */
const RELIEF = 0.045, RELIEF_LIMIT = 0.22;
/** Water colour at the surface and the deepest (blocks of water above which it is darkest), and how fast it darkens. */
const WATER_SHALLOW = [86, 140, 214], WATER_DEEP = [34, 66, 140], WATER_DEPTH_FOR_DEEP = 14;
/** Colour of an unexplored pixel (paper) and how much it varies from pixel to pixel. */
export const PAPER = [226, 208, 164], PAPER_GRAIN = 6;
/** Colour of a region border, and the lift of a charted region's land. */
const BORDER = [214, 160, 60], CHARTED_LIFT = 1.1;

/** Pure function. [r, g, b] of a "#rrggbb" string. @example hexRgb("#ff8000") // [255, 128, 0] */
export const hexRgb = hex => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

/** Pure function. A colour scaled by a factor and clamped to bytes. @example shade([100, 100, 100], 1.5) // [150, 150, 150] */
export const shade = (c, k) => c.map(v => Math.max(0, Math.min(255, Math.round(v * k))));

/** Pure function. Linear blend of two colours. @example mixRgb([0, 0, 0], [100, 200, 50], 0.5) // [50, 100, 25] */
export const mixRgb = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

/**
 * Pure function. Hill shading factor from a height step to the north-west neighbour.
 *
 * @example relief(5) // 1.225 (a rise toward the south-east catches the light)
 * @example relief(0) // 1
 */
export const relief = step => 1 + Math.max(-RELIEF_LIMIT, Math.min(RELIEF_LIMIT, step * RELIEF));

/** Pure function. Water colour for a column of water of a depth in blocks. @example waterColour(0)[2] // 214 */
export const waterColour = depth => mixRgb(WATER_SHALLOW, WATER_DEEP, Math.min(1, depth / WATER_DEPTH_FOR_DEEP));

/** Query. Representative colour of a block id for the map. */
const COLOUR_OF = blocks.map(b => b.id === 0 ? [0, 0, 0] : hexRgb(b.color.length === 7 ? b.color : "#808080"));

/**
 * Query. The top visible block of a column cell: scans down from the highest block. Returns {id, y, depth} where depth is the water above
 * the first non-water block when the top is water.
 *
 * @param {{get: Function, top: number}} col - a chunk column (column.js)
 * @param {number} lx @param {number} lz - cell in the column
 */
function topOf(col, lx, lz) {
  let y = col.top;
  while (y > 0 && col.get(lx, y, lz) === 0) y--;
  const id = col.get(lx, y, lz);
  if (blocks[id].liquid !== "water") return {id, y, depth: 0};
  let d = 0, yy = y;
  while (yy > 0 && blocks[col.get(lx, yy, lz)].liquid === "water") { d++; yy--; }
  return {id, y, depth: d};
}

/**
 * Query. The 4 x 4 pixel tile of one chunk column: [r, g, b, region] per pixel, row by row.
 *
 * @param {{get: Function, top: number}} col - a chunk column (column.js)
 * @param {number} cx @param {number} cz - column coordinates
 * @param {(x: number, z: number) => number} regionByte - region byte at a world position
 * @returns {Uint8Array} 4 * 4 * 4 bytes
 */
export function tileOfColumn(col, cx, cz, regionByte) {
  const out = new Uint8Array(PIXELS_PER_COLUMN * PIXELS_PER_COLUMN * BYTES), mid = BLOCKS_PER_PIXEL / 2;
  for (let pz = 0; pz < PIXELS_PER_COLUMN; pz++) for (let px = 0; px < PIXELS_PER_COLUMN; px++) {
    const lx = px * BLOCKS_PER_PIXEL + mid, lz = pz * BLOCKS_PER_PIXEL + mid;
    const top = topOf(col, lx, lz), back = topOf(col, Math.max(0, lx - BLOCKS_PER_PIXEL), Math.max(0, lz - BLOCKS_PER_PIXEL));
    const base = top.depth ? waterColour(top.depth) : COLOUR_OF[top.id];
    const c = top.depth ? base : shade(base, relief(top.y - back.y));
    const o = (pz * PIXELS_PER_COLUMN + px) * BYTES;
    out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = regionByte(cx * CS + lx, cz * CS + lz);
  }
  return out;
}

export class MapData {
  constructor() {
    /** @type {Map<number, Uint8Array>} column key -> 4 x 4 tile */
    this.tiles = new Map();
    /** Land patches inked by a map scrap: column key -> tile (kept apart so they can be drawn as sketches). */
    this.sketches = new Map();
    this.version = 0;
  }

  /** Command. Records a column's tile (once; ink never changes). Returns whether it was new. */
  record(key, tile) {
    if (this.tiles.has(key)) return false;
    this.tiles.set(key, tile);
    this.version++;
    return true;
  }

  /** Query. Whether a column is inked. */
  has(key) { return this.tiles.has(key) || this.sketches.has(key); }

  /**
   * Command. Draws a window of the map into RGBA pixels.
   *
   * @param {Uint8ClampedArray} px - size * size * 4 bytes, written
   * @param {number} size - pixels per side
   * @param {number} cx @param {number} cz - world position at the middle of the window
   * @param {number} scale - blocks per pixel (4 or a multiple of 4)
   * @param {(columnKey: (cx: number, cz: number) => number)} keyOf - key of a column
   * @param {Set<number>} chartedBytes - region bytes of charted regions
   */
  draw(px, size, cx, cz, scale, keyOf, chartedBytes) {
    const half = size / 2, sample = (wx, wz) => {
      const key = keyOf(Math.floor(wx / CS), Math.floor(wz / CS)), col = this.tiles.get(key) ?? this.sketches.get(key);
      if (!col) return null;
      const lx = Math.floor((((wx % CS) + CS) % CS) / BLOCKS_PER_PIXEL), lz = Math.floor((((wz % CS) + CS) % CS) / BLOCKS_PER_PIXEL);
      return {col, o: (lz * PIXELS_PER_COLUMN + lx) * BYTES};
    };
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const wx = cx + (x - half) * scale, wz = cz + (y - half) * scale, s = sample(wx, wz), o = (y * size + x) * 4;
      let c;
      if (!s) { const g = ((x * 7 + y * 13) % 5) - 2; c = [PAPER[0] + g * PAPER_GRAIN / 2, PAPER[1] + g * PAPER_GRAIN / 2, PAPER[2] + g * PAPER_GRAIN]; }
      else {
        c = [s.col[s.o], s.col[s.o + 1], s.col[s.o + 2]];
        const here = s.col[s.o + 3], east = sample(wx + scale, wz), south = sample(wx, wz + scale);
        const charted = chartedBytes.has(here);
        if (charted) c = shade(c, CHARTED_LIFT);
        const border = n => n && n.col[n.o + 3] !== here && (charted || chartedBytes.has(n.col[n.o + 3]));
        if (border(east) || border(south)) c = BORDER;
      }
      px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255;
    }
  }

  /** Query. The tiles as plain data for a save file: [[columnKey, base64 of the 64 bytes], ...]. */
  toJSON() {
    return [...this.tiles].map(([key, tile]) => [key, btoa(String.fromCharCode(...tile))]);
  }

  /** Command. Replaces the tiles from a saved list. */
  load(list) {
    this.tiles.clear(); this.sketches.clear();
    for (const [key, b64] of list ?? []) this.tiles.set(key, Uint8Array.from(atob(b64), ch => ch.charCodeAt(0)));
    this.version++;
  }
}

