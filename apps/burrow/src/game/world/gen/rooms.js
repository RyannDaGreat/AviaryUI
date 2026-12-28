/**
 * Building helpers used by structures: write object cells directly (fast, no per-cell notifications), boxes with shells and interiors,
 * lines of tiles. Writes go straight into the world arrays; the generator calls `finishGeneration()` once at the end.
 */
import {TILES, T, makeFrame} from "../../data/tiles.js";
import {isFree, SOLID} from "./grid.js";

/**
 * Command. Write an object (or a styled one-cell tree/plant tile) with its top-left cell at (x, y). `state` is the style or art state (0..3).
 * Does not check support; use `world.canPlaceObject` first when it matters.
 */
export function putObject(ctx, x, y, key, state = 0) {
  const id = T[key], def = TILES[id], {W, tile, frame, shape} = ctx;
  const cells = def.styles ? [[0, 0]] : Array.from({length: def.w * def.h}, (_, k) => [k % def.w, Math.floor(k / def.w)]);
  for (const [dx, dy] of cells) {
    const i = (y + dy) * W + x + dx;
    if (SOLID[tile[i]]) throw new Error("putObject: " + key + " at " + (x + dx) + "," + (y + dy) + " would overwrite " + TILES[tile[i]].key);  // a misplaced origin must fail loudly
    tile[i] = id; frame[i] = def.styles ? state : makeFrame(dx, dy, state); shape[i] = 0;
  }
}

/** Command. Fill a rectangle (x, y, w, h) with a tile id and/or wall id (-1 = leave). Clears liquid there when a tile is written. */
export function paint(ctx, x, y, w, h, tileId, wallId = -1) {
  const {W, H} = ctx;
  for (let yy = Math.max(0, y); yy < Math.min(H, y + h); yy++) for (let xx = Math.max(0, x); xx < Math.min(W, x + w); xx++) {
    const i = yy * W + xx;
    if (tileId >= 0) { ctx.tile[i] = tileId; ctx.frame[i] = 0; ctx.liq[i] = 0; ctx.liqType[i] = 0; }
    if (wallId >= 0) ctx.wall[i] = wallId;
  }
}

/**
 * Command. A room: outer rectangle (x, y, w, h) with a shell of `brick` tiles `thick` wide and an air interior with `wall` behind it.
 * The shell cells get the wall too, so the room looks closed from outside against stone.
 */
export function boxRoom(ctx, x, y, w, h, brick, wall, thick = 1) {
  paint(ctx, x, y, w, h, brick, wall);
  paint(ctx, x + thick, y + thick, w - 2 * thick, h - 2 * thick, 0, wall);
}

/** Command. Horizontal line of a tile from x0 to x1 inclusive at row y. */
export function hline(ctx, x0, x1, y, tileId) {
  paint(ctx, Math.min(x0, x1), y, Math.abs(x1 - x0) + 1, 1, tileId);
}

/** Command. Vertical line of a tile from y0 to y1 inclusive at column x. */
export function vline(ctx, x, y0, y1, tileId) {
  paint(ctx, x, Math.min(y0, y1), 1, Math.abs(y1 - y0) + 1, tileId);
}

/** Query. Is the cell a full solid (block) at world coordinates? Convenience over the tile array; outside the world counts as solid. */
export const isSolidCell = (ctx, x, y) => x < 0 || y < 0 || x >= ctx.W || y >= ctx.H || TILES[ctx.tile[y * ctx.W + x]].solid;

/**
 * Query. Find a free rectangle (w x h) with its top-left inside [x0, x1] x [y0, y1] that overlaps no reserved rectangle (plus `pad` tiles).
 * @returns {{x: number, y: number, w: number, h: number}|null} null when `tries` random attempts all collide
 */
export function findFreeRect(ctx, rnd, w, h, x0, x1, y0, y1, tries, pad = 4) {
  for (let t = 0; t < tries; t++) {
    const rect = {x: rnd.int(x0, x1), y: rnd.int(y0, y1), w, h};
    if (isFree(ctx, rect, pad)) return rect;
  }
  return null;
}
