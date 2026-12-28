/**
 * Builds the tile atlas (every block variant, object cell and wall texture, drawn in code) and the small lookup tables the world shader reads.
 * DOM-free: the result is plain typed arrays; the renderer uploads them.
 *
 * Atlas: ATLAS_SIZE x ATLAS_SIZE RGBA, cells of TILE px, row-major cell index = row * COLS + col.
 * Tile info table (INFO_ROWS rows x 256 columns, 4 bytes each, indexed by tile id):
 *   row 0: cell base index low byte, high byte, kind code (KIND), w | (h << 4)
 *   row 1: fringe r, g, b, mode (0 none, 1 top, 2 all) | (ragged << 2)
 *   row 2: outline r, g, b, blend priority
 * Wall info (WALLS.length x 4): base low, base high, 0, 0.
 */
import {TILES, WALLS} from "../data/tiles.js";
import {TILE} from "../consts.js";
import {drawBlockVariant, drawWallVariant} from "../art/tiles.js";
import {drawObjectCells} from "../art/objects.js";
import {parseColor, shade} from "../art/pixel.js";

export const ATLAS_SIZE = 2048;
export const COLS = ATLAS_SIZE / TILE;
export const VARIANTS = 4;  // texture variants per block and wall
export const KIND = {NONE: 0, BLOCK: 1, OBJECT: 2, PLATFORM: 3, STYLED: 4};
export const INFO_ROWS = 3;
const MAX_TILE_IDS = 256;  // the shader reads tile ids from an 8-bit channel
const OUTLINE_DARKEN = -0.45;  // how much darker than the palette's dark colour the block outline is
const RAGGED_PATTERNS = new Set(["soil", "snow", "sand", "cloud", "mud"]);  // materials whose edge is chewed, not straight

/** Pure function. Number of atlas cells a tile type needs. @example cellsFor({kind: "block"}) // 4 */
export function cellsFor(def) {
  if (def.kind === "block" || def.kind === "platform") return VARIANTS;
  if (def.styles) return def.styles.length;
  return def.w * def.h * def.states;
}

/** Pure function. Shader kind code of a tile definition. @example kindCodeOf({kind: "platform"}) // 3 */
export function kindCodeOf(def) {
  if (def.kind === "block") return KIND.BLOCK;
  if (def.kind === "platform") return KIND.PLATFORM;
  return def.styles ? KIND.STYLED : KIND.OBJECT;
}

/** Command. Copy a PixelArt into the atlas buffer at a cell. */
function blitCell(pixels, art, srcX, srcY, cell) {
  const dx = (cell % COLS) * TILE, dy = Math.floor(cell / COLS) * TILE;
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    const p = art.get(srcX + x, srcY + y);
    const o = ((dy + y) * ATLAS_SIZE + dx + x) * 4;
    pixels[o] = p[0]; pixels[o + 1] = p[1]; pixels[o + 2] = p[2]; pixels[o + 3] = p[3];
  }
}

/**
 * Command (draws all tile art; takes tens of milliseconds). Build the atlas and tables.
 *
 * @returns {{pixels: Uint8Array, info: Uint8Array, wallInfo: Uint8Array, cellsUsed: number, base: Int32Array}}
 */
export function buildAtlas() {
  if (TILES.length > MAX_TILE_IDS) throw new Error(`${TILES.length} tile types do not fit the 8-bit tile id`);
  const pixels = new Uint8Array(ATLAS_SIZE * ATLAS_SIZE * 4);
  const info = new Uint8Array(MAX_TILE_IDS * INFO_ROWS * 4);
  const wallInfo = new Uint8Array(MAX_TILE_IDS * 4);
  const base = new Int32Array(TILES.length);
  let cell = 0;
  const alloc = n => { const at = cell; cell += n; if (cell > COLS * COLS) throw new Error("tile atlas is full"); return at; };

  TILES.forEach((def, id) => {
    if (id === 0) return;
    const n = cellsFor(def), at = alloc(n);
    base[id] = at;
    if (def.kind === "block" || def.kind === "platform") {
      for (let v = 0; v < VARIANTS; v++) blitCell(pixels, drawBlockVariant(def, v), 0, 0, at + v);
    } else if (def.styles) {
      const art = drawObjectCells(def, 0);
      for (let s = 0; s < def.styles.length; s++) blitCell(pixels, art, s * TILE, 0, at + s);
    } else {
      for (let st = 0; st < def.states; st++) {
        const art = drawObjectCells(def, st);
        for (let dy = 0; dy < def.h; dy++) for (let dx = 0; dx < def.w; dx++) blitCell(pixels, art, dx * TILE, dy * TILE, at + st * def.w * def.h + dy * def.w + dx);
      }
    }
    const row = r => (r * MAX_TILE_IDS + id) * 4;
    info.set([at & 255, at >> 8, kindCodeOf(def), (def.styles ? 8 : def.w) | ((def.styles ? 1 : def.h) << 4)], row(0));
    const fringe = parseColor(def.fringe ?? "#000000");
    info.set([fringe[0], fringe[1], fringe[2], (def.fringe ? (def.fringeSides === "all" ? 2 : 1) : 0) | (RAGGED_PATTERNS.has(def.pat) && def.kind === "block" ? 4 : 0)], row(1));
    const outline = parseColor(shade(def.c[1], OUTLINE_DARKEN));
    info.set([outline[0], outline[1], outline[2], def.blend ?? 0], row(2));
  });

  WALLS.forEach((def, id) => {
    if (id === 0) return;
    const at = alloc(VARIANTS);
    for (let v = 0; v < VARIANTS; v++) blitCell(pixels, drawWallVariant(def, v), 0, 0, at + v);
    wallInfo.set([at & 255, at >> 8, 0, 0], id * 4);
  });
  return {pixels, info, wallInfo, cellsUsed: cell, base};
}
