/**
 * Stage 8: sky islands. Lens-shaped islands of cloud under a dirt and grass top, some with a small lake, some with a skywood house (an aerie)
 * holding a chest, rainclouds hanging under a few, and small cloud steps between neighbours so the chain can be climbed.
 * Records `meta.skyIslands` and `aerie` structures; trees and flowers on the islands are added by the flora stage.
 */
import {T, W as WALL} from "../../data/tiles.js";
import {LIQ} from "../../consts.js";
import {reserve, isFree, placeChest} from "./grid.js";
import {boxRoom, paint, putObject} from "./rooms.js";

const ISLAND_SPACING = 120;  // roughly one island per this many columns
const WIDTH = [28, 110], THICK_PER_WIDTH = 0.28, THICK_EXTRA = [4, 8];  // island width range; thickness = width * ratio + extra
const FLAT_FRACTION = 0.7, END_DROP = 3;  // the middle of the top is flat; the outer 30% slopes down by END_DROP rows
const DIRT_ROWS = 2, RAIN_UNDERSIDE = 0.28, RAIN_CHANCE = 0.3;  // dirt under the grass; fraction of the underside that is raincloud on rainy islands
const MIN_GROUND_GAP = 25;  // an island must be at least this far above the terrain under it
const PLACE_TRIES = 30, ISLAND_GAP = 10, EDGE_PAD = 40;
const LAKE_CHANCE = 0.45, LAKE_MIN_WIDTH = 40, LAKE_HALF = [5, 11], LAKE_DEPTH = 3, LAKE_SAFETY = 3;
const HOUSE_CHANCE = 0.38, HOUSE_MIN_WIDTH = 36, HOUSE_W = 12, HOUSE_H = 7, MIN_AERIES = 3;
const STEP_MAX_GAP = 45, STEP_W = [8, 13], STEP_H = 3;  // cloud steps between islands closer than this

/** Command. Raise one island with its top-left at (x0, y0) (y0 = flat top row). Returns the island record with per-column top and bottom rows. */
function raiseIsland(ctx, rnd, noise, x0, y0, w, thick, rainy) {
  const {W, tile, wall} = ctx, tops = new Int16Array(w), bottoms = new Int16Array(w);
  for (let dx = 0; dx < w; dx++) {
    const t = ((dx + 0.5) / w) * 2 - 1, edge = Math.abs(t);
    const top = y0 + (edge > FLAT_FRACTION ? Math.round(((edge - FLAT_FRACTION) / (1 - FLAT_FRACTION)) * END_DROP) : 0);
    const h = Math.max(1, Math.round(thick * (1 - t * t) * (0.78 + 0.22 * noise(dx * 0.17, y0 * 0.1))));
    tops[dx] = top; bottoms[dx] = top + h;
    for (let k = 0; k < h; k++) {
      const i = (top + k) * W + x0 + dx;
      tile[i] = k === 0 ? T.grass : k <= DIRT_ROWS ? T.dirt : rainy && k > h * (1 - RAIN_UNDERSIDE) ? T.raincloud : T.cloud;
      if (k > 0) wall[i] = WALL.cloud_wall;
    }
  }
  return {x: x0, y: y0, w, h: thick, tops, bottoms};
}

/** Command. Carve a lake into the flat top and fill it flush with the grass. */
function digLake(ctx, rnd, isl) {
  const hw = rnd.int(...LAKE_HALF), cx = isl.x + (isl.w >> 1) + rnd.int(-(isl.w >> 3), isl.w >> 3), {W} = ctx;
  for (let x = cx - hw; x <= cx + hw; x++) {
    const col = x - isl.x;
    if (col < 0 || col >= isl.w || isl.tops[col] !== isl.y || isl.bottoms[col] - isl.tops[col] < LAKE_DEPTH + LAKE_SAFETY) return false;
  }
  for (let x = cx - hw; x <= cx + hw; x++) {
    const u = (x - cx) / hw, depth = Math.max(1, Math.round(LAKE_DEPTH * (1 - u * u)));
    for (let k = 0; k < depth; k++) { const i = (isl.y + k) * W + x; ctx.tile[i] = 0; ctx.liq[i] = 255; ctx.liqType[i] = LIQ.WATER; }
  }
  return true;
}

/** Command. A skywood house on the flat top, centred near the island middle: door, table, chair, torches, a chest. Returns the rectangle or null. */
function buildAerie(ctx, isl) {
  const x0 = isl.x + (isl.w >> 1) - (HOUSE_W >> 1), floorY = isl.y - 1;  // floorY = last air row above the grass
  for (let dx = 0; dx < HOUSE_W; dx++) if (isl.tops[x0 + dx - isl.x] !== isl.y) return null;
  const y0 = floorY - HOUSE_H + 2;  // the floor shell replaces the top grass row, so the floor is level with the ground outside
  for (let y = y0; y <= floorY; y++) for (let x = x0; x < x0 + HOUSE_W; x++) if (ctx.tile[y * ctx.W + x] !== 0 || ctx.liq[y * ctx.W + x] !== 0) return null;
  boxRoom(ctx, x0, y0, HOUSE_W, HOUSE_H, T.skywood, WALL.sky_wall);
  paint(ctx, x0, floorY - 2, 1, 3, 0);  // doorway on the left wall, door object fills it
  putObject(ctx, x0, floorY - 2, "door");
  putObject(ctx, x0 + 2, floorY - 3, "torch");
  putObject(ctx, x0 + HOUSE_W - 3, floorY - 3, "torch");
  putObject(ctx, x0 + 3, floorY - 1, "table");
  putObject(ctx, x0 + 7, floorY - 1, "chair", 3);
  placeChest(ctx, x0 + HOUSE_W - 3, floorY - 1, 0, "chest_sky");
  return {x: x0, y: y0, w: HOUSE_W, h: HOUSE_H};
}

/** Command. A flat lens of cloud (or raincloud) centred at (cx, cy). */
function cloudPuff(ctx, cx, cy, w, h, tileId) {
  for (let dx = -(w >> 1); dx <= w >> 1; dx++) {
    const u = dx / (w / 2), rows = Math.max(1, Math.round(h * (1 - u * u)));
    for (let k = 0; k < rows; k++) { const x = cx + dx, y = cy + k - (rows >> 1); if (ctx.tile[y * ctx.W + x] === 0) ctx.tile[y * ctx.W + x] = tileId; }
  }
}

/** Command. Stage entry point. */
export function runSky(ctx) {
  const rnd = ctx.rngFor("sky"), noise = ctx.noiseFor("sky", "shape"), {W, layers, ground} = ctx;
  const want = Math.max(4, Math.round(W / ISLAND_SPACING)), islands = [];
  for (let n = 0; n < want; n++) {
    ctx.progress(n / want);
    for (let t = 0; t < PLACE_TRIES; t++) {
      const w = rnd.int(...WIDTH), thick = Math.round(w * THICK_PER_WIDTH) + rnd.int(...THICK_EXTRA);
      const x0 = rnd.int(EDGE_PAD, W - w - EDGE_PAD), y0 = rnd.int(layers.sky0 + 8, layers.sky1 - thick);
      let lowest = Infinity;
      for (let x = x0; x < x0 + w; x++) lowest = Math.min(lowest, ground[x]);
      const box = {x: x0 - ISLAND_GAP, y: y0 - ISLAND_GAP - HOUSE_H, w: w + 2 * ISLAND_GAP, h: thick + 2 * ISLAND_GAP + HOUSE_H};
      if (y0 + thick + MIN_GROUND_GAP > lowest || !isFree(ctx, box)) continue;
      const isl = raiseIsland(ctx, rnd, noise, x0, y0, w, thick, rnd.chance(RAIN_CHANCE));
      if (w >= LAKE_MIN_WIDTH && rnd.chance(LAKE_CHANCE)) digLake(ctx, rnd, isl);
      const wantHouse = w >= HOUSE_MIN_WIDTH && (rnd.chance(HOUSE_CHANCE) || (n >= want - MIN_AERIES && !ctx.meta.structures.some(s => s.kind === "aerie")));
      const house = wantHouse ? buildAerie(ctx, isl) : null;
      if (house) ctx.meta.structures.push({kind: "aerie", ...house});
      const rect = {x: x0, y: y0 - (house ? HOUSE_H : 0), w, h: thick + (house ? HOUSE_H : 0)};
      reserve(ctx, box);
      ctx.meta.skyIslands.push({x: rect.x, y: y0, w, h: thick});
      islands.push({...isl, rect});
      break;
    }
  }
  islands.sort((a, b) => a.x - b.x);
  for (let k = 0; k + 1 < islands.length; k++) {  // cloud steps between near neighbours
    const a = islands[k], b = islands[k + 1], gap = b.x - (a.x + a.w);
    if (gap < 4 || gap > STEP_MAX_GAP) continue;
    cloudPuff(ctx, a.x + a.w + (gap >> 1), Math.round((a.y + b.y) / 2) + rnd.int(-3, 3), rnd.int(...STEP_W), STEP_H, T.cloud);
  }
}
