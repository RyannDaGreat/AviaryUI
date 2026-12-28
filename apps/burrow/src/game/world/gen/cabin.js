/**
 * Abandoned cabins on the surface: a levelled pad, a wooden box (wood by biome) with a door, a window, a table, a chair, two torches,
 * a chest, a few cobwebs, and sometimes holes in the roof. The pad is written into `ctx.ground` so later stages see the flat spot.
 */
import {T, W as WALL} from "../../data/tiles.js";
import {boxRoom, paint, putObject} from "./rooms.js";
import {placeChest} from "./grid.js";

export const CABIN_W = 11, CABIN_H = 8;  // outer size: roof row, 6 interior rows, floor row
const INTERIOR_ROWS = 6, DOOR_ROWS = 3, PAD_MARGIN = 3;
const INTACT_DOOR_CHANCE = 0.6, RUIN_CHANCE = 0.35, RUIN_HOLES = [2, 3];
const STYLES = {
  meadow: {wood: T.hazel_wood, wall: WALL.hazel_wall, pad: T.dirt},
  frost: {wood: T.rimefir_wood, wall: WALL.rimefir_wall, pad: T.snow},
  bog: {wood: T.mirewood, wall: WALL.mire_wall, pad: T.mud},
  dunes: {wood: T.spindlewood, wall: WALL.beam_wall, pad: T.hardsand},  // sand falls, so the pad under a dune house is hardened sand
};

/** Command. Level the ground under and beside the footprint to row `base` (the floor row), keeping each column's own top tile. */
function levelPad(ctx, x0, base, style) {
  const {W, tile, ground} = ctx;
  for (let x = x0 - PAD_MARGIN; x < x0 + CABIN_W + PAD_MARGIN; x++) {
    const g = ground[x], top = tile[g * W + x];
    if (g > base) paint(ctx, x, base, 1, g - base, style.pad);
    else if (g < base) paint(ctx, x, g, 1, base - g, 0);
    tile[base * W + x] = top;
    ground[x] = base;
  }
}

/** Command. Build a cabin of biome `biome` with its floor row at `base` and left edge x0. Returns {x, y, w, h}. */
export function buildCabin(ctx, rnd, biome, x0, base) {
  const style = STYLES[biome], {W} = ctx;
  levelPad(ctx, x0, base, style);
  const y0 = base - INTERIOR_ROWS - 1;
  boxRoom(ctx, x0, y0, CABIN_W, CABIN_H, style.wood, style.wall);
  const doorSide = rnd.sign(), doorX = doorSide < 0 ? x0 : x0 + CABIN_W - 1, windowX = doorSide < 0 ? x0 + CABIN_W - 1 : x0;
  paint(ctx, doorX, base - DOOR_ROWS, 1, DOOR_ROWS, 0);
  if (rnd.chance(INTACT_DOOR_CHANCE)) putObject(ctx, doorX, base - DOOR_ROWS, "door");
  paint(ctx, windowX, base - 4, 1, 2, T.glass);
  putObject(ctx, x0 + 2, base - 2, "table");
  putObject(ctx, x0 + 6, base - 2, "chair", 0);
  placeChest(ctx, x0 + 8, base - 2, 0, "chest_wood");
  putObject(ctx, x0 + 2, base - INTERIOR_ROWS + 1, "torch");
  putObject(ctx, x0 + 8, base - INTERIOR_ROWS + 1, "torch");
  putObject(ctx, x0 + 1, base - INTERIOR_ROWS, "cobweb");
  putObject(ctx, x0 + CABIN_W - 2, base - INTERIOR_ROWS, "cobweb");
  if (rnd.chance(RUIN_CHANCE)) {
    for (let n = rnd.int(...RUIN_HOLES); n > 0; n--) ctx.tile[y0 * W + x0 + rnd.int(2, CABIN_W - 3)] = 0;  // holes in the roof
  }
  return {x: x0, y: y0, w: CABIN_W, h: CABIN_H};
}
