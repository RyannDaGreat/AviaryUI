/**
 * Buried shrines: a small sealed chamber in solid rock with mossy walls, a stone floor, a `shrine_obelisk` in the middle and two
 * `chest_buried` chests. No tunnel leads in: the player has to dig to it.
 */
import {T, W as WALL} from "../../data/tiles.js";
import {hash2} from "../../rng.js";
import {paint, putObject} from "./rooms.js";
import {placeChest, NATURAL} from "./grid.js";

export const SHRINE_W = 17, SHRINE_H = 11;  // outer size including the one-tile moss shell
const MOSS_CHANCE = 0.65, CORNER_CUT = 2;  // corners are cut so the chamber looks cave-like
const OBELISK_W = 3, OBELISK_H = 5, CHEST_OFFSET = 4;

/** Command. Carve the chamber with its top-left at (x, y) and furnish it. Returns {x, y, w, h}. */
export function buildShrine(ctx, x, y) {
  const {W, tile} = ctx;
  paint(ctx, x + 1, y + 1, SHRINE_W - 2, SHRINE_H - 2, 0, WALL.stone_wall);
  for (let dy = 0; dy < SHRINE_H; dy++) for (let dx = 0; dx < SHRINE_W; dx++) {
    const i = (y + dy) * W + x + dx, shell = dx === 0 || dy === 0 || dx === SHRINE_W - 1 || dy === SHRINE_H - 1;
    const corner = Math.min(dx, SHRINE_W - 1 - dx) + Math.min(dy, SHRINE_H - 1 - dy) < CORNER_CUT;
    if (corner) continue;
    if (shell && NATURAL[tile[i]] && hash2(x + dx, y + dy, 41) / 4294967296 < MOSS_CHANCE) tile[i] = T.moss_stone;
  }
  const floorY = y + SHRINE_H - 2, cx = x + (SHRINE_W >> 1);
  paint(ctx, x + 1, floorY + 1, SHRINE_W - 2, 1, T.stone_brick);
  putObject(ctx, cx - (OBELISK_W >> 1), floorY - OBELISK_H + 1, "shrine_obelisk");
  for (const side of [-1, 1]) placeChest(ctx, cx + side * CHEST_OFFSET - (side < 0 ? 1 : 0), floorY - 1, 0, "chest_buried");
  return {x, y, w: SHRINE_W, h: SHRINE_H};
}
