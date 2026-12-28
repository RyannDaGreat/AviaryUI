/**
 * Object, tree and plant art. `drawObjectCells(def, state)` returns one PixelArt of (cellsW * 16) x (cellsH * 16) px for one state of an object-like tile
 * (kind object, tree or plant); tiles with `styles` (trunks, plants) get one 16 x 16 cell per style in a strip, `state` ignored. Contract: SPRITES.md.
 * The painters are in obj_*.js, one table per group; a tile picks its painter by its `art` key.
 */
import {PixelArt} from "./pixel.js";
import {TILE} from "../consts.js";
import {LIGHT_PAINTERS} from "./obj_lights.js";
import {STATION_PAINTERS} from "./obj_stations.js";
import {FURNITURE_PAINTERS} from "./obj_furniture.js";
import {DECOR_PAINTERS} from "./obj_decor.js";
import {ALTAR_PAINTERS} from "./obj_altars.js";
import {TREE_PAINTERS, TREE_STYLE_PAINTERS} from "./obj_trees.js";
import {PLANT_PAINTERS} from "./obj_plants.js";

/** Whole-object painters: (a, def, state) draws the full image. */
const OBJECT_PAINTERS = {...LIGHT_PAINTERS, ...STATION_PAINTERS, ...FURNITURE_PAINTERS, ...DECOR_PAINTERS, ...ALTAR_PAINTERS, ...TREE_PAINTERS};

/** Per-cell painters for tiles with `styles`: (cell, def, style index, style name) draws one 16 x 16 cell. */
const STYLE_PAINTERS = {...TREE_STYLE_PAINTERS, ...PLANT_PAINTERS};

/** Pure function. Does a painter exist for this tile's art key? @example hasPainter({art: "torch", styles: undefined}) // true */
export const hasPainter = def => Boolean((def.styles ? STYLE_PAINTERS : OBJECT_PAINTERS)[def.art]);

/**
 * Query (draws a new image). The art of one state of an object-like tile.
 *
 * @param {object} def TILES entry (kind object, tree or plant)
 * @param {number} state 0..3 (open/closed, facing, furniture style); ignored for tiles with `styles`
 * @returns {PixelArt} (def.w * 16) x (def.h * 16), or (styles.length * 16) x 16 for styled tiles
 *
 * @example drawObjectCells(TILES[T.torch], 0) // 16 x 16 torch with a flame
 */
export function drawObjectCells(def, state) {
  if (!hasPainter(def)) throw new Error(`no painter for art "${def.art}" (tile ${def.key})`);
  if (!def.styles) {
    const a = new PixelArt(def.w * TILE, def.h * TILE);
    OBJECT_PAINTERS[def.art](a, def, state);
    return a;
  }
  const strip = new PixelArt(def.styles.length * TILE, TILE);
  def.styles.forEach((name, i) => {
    const cell = new PixelArt(TILE, TILE);
    STYLE_PAINTERS[def.art](cell, def, i, name);
    strip.blit(cell, i * TILE, 0);
  });
  return strip;
}
