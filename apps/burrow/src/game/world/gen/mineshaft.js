/**
 * Mineshafts: a timber shed on the surface, a 5-wide shaft with zigzag wood platforms down to a gallery, and a long timber-framed gallery
 * with torches, platform bridges over gaps and a chest at each end. Timber walls (beam_wall) line everything.
 */
import {T, W as WALL} from "../../data/tiles.js";
import {paint, putObject, hline} from "./rooms.js";
import {placeChest} from "./grid.js";

export const SHAFT_W = 5, GALLERY_H = 5, SHED_W = 9, SHED_H = 6, SHED_DOOR_H = 3;  // SHED_DOOR_H: open rows under each hanging post, so the player can walk in
const PLATFORM_EVERY = 3, PLATFORM_W = 3;  // platforms alternate left and right so the shaft can be climbed with jumps
const SHAFT_TORCH_EVERY = 12;
const FRAME_EVERY = 9, FRAME_W = 5;  // timber frames in the gallery: posts at both ends and a beam across the top
const GALLERY_TORCH_EVERY = 14, END_CHEST_INSET = 4;

/** Command. Carve and line the vertical shaft: x0 = left column, rows [yTop, yBottom). Returns nothing. */
function digShaft(ctx, x0, yTop, yBottom) {
  paint(ctx, x0 - 1, yTop, SHAFT_W + 2, yBottom - yTop, -1, WALL.beam_wall);
  paint(ctx, x0, yTop, SHAFT_W, yBottom - yTop, 0);
  for (let y = yTop + PLATFORM_EVERY, k = 0; y < yBottom - GALLERY_H; y += PLATFORM_EVERY, k++) {
    paint(ctx, k % 2 ? x0 + SHAFT_W - PLATFORM_W : x0, y, PLATFORM_W, 1, T.wood_platform);
    if (k % (SHAFT_TORCH_EVERY / PLATFORM_EVERY) === 0) putObject(ctx, k % 2 ? x0 : x0 + SHAFT_W - 1, y - 1, "torch");
  }
}

/** Command. Timber-framed gallery: rectangle (x0..x1) with its top row at yTop; floor row is yTop + GALLERY_H. Returns the end chest positions. */
function digGallery(ctx, x0, x1, yTop, shaftX) {
  const {W} = ctx, floorY = yTop + GALLERY_H;
  paint(ctx, x0 - 1, yTop - 1, x1 - x0 + 3, GALLERY_H + 2, -1, WALL.beam_wall);
  paint(ctx, x0, yTop, x1 - x0 + 1, GALLERY_H, 0);
  for (let x = x0; x <= x1; x++) if (ctx.tile[floorY * W + x] === 0) ctx.tile[floorY * W + x] = T.wood_platform;  // bridge over gaps in the floor
  for (let x = x0 + FRAME_EVERY; x + FRAME_W < x1; x += FRAME_EVERY) {
    if (x + FRAME_W > shaftX - 1 && x < shaftX + SHAFT_W + 1) continue;  // keep the shaft opening clear
    hline(ctx, x, x + FRAME_W - 1, yTop, T.hazel_wood);
    for (const px of [x, x + FRAME_W - 1]) for (let y = yTop + 1; y < floorY; y++) putObject(ctx, px, y, "rail_beam");
  }
  for (let x = x0 + GALLERY_TORCH_EVERY; x < x1; x += GALLERY_TORCH_EVERY) putObject(ctx, x, yTop + 1, "torch");
}

/**
 * Command. Build a mineshaft: shed on the ground at row `base`, shaft starting at shed column `sx`, gallery top row `galleryY` spanning [gx0, gx1].
 * @returns {{x: number, y: number, w: number, h: number}} bounding rectangle
 */
export function buildMineshaft(ctx, sx, base, galleryY, gx0, gx1) {
  const shedX = sx - 2, shedY = base - SHED_H;
  paint(ctx, shedX, shedY, SHED_W, SHED_H, 0);
  paint(ctx, shedX, shedY, SHED_W, 1, T.hazel_wood);  // roof
  for (const px of [shedX, shedX + SHED_W - 1]) paint(ctx, px, shedY, 1, SHED_H - SHED_DOOR_H, T.hazel_wood);  // posts hang from the roof and leave a doorway on both sides
  paint(ctx, shedX + 1, shedY + 1, SHED_W - 2, SHED_H - 1, -1, WALL.beam_wall);
  paint(ctx, shedX - 2, base, SHED_W + 4, 1, T.hazel_wood);  // floor boards
  putObject(ctx, shedX + 2, shedY + 2, "torch");
  digShaft(ctx, sx, base, galleryY + GALLERY_H);
  digGallery(ctx, gx0, gx1, galleryY, sx);
  const chestY = galleryY + GALLERY_H - 2;
  placeChest(ctx, gx0 + END_CHEST_INSET, chestY, 0, "chest_mine");
  placeChest(ctx, gx1 - END_CHEST_INSET - 1, chestY, 0, "chest_mine");
  return {x: Math.min(shedX, gx0), y: shedY, w: Math.max(shedX + SHED_W, gx1 + 1) - Math.min(shedX, gx0), h: galleryY + GALLERY_H + 1 - shedY};
}
