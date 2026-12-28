/**
 * Stage 7: Cinderdeep, the bottom band. Ash over ember rock with basalt streaks, wide caverns that open up toward a lava sea at the bottom,
 * ash islands in the lava, ember-brick ruins with cinder chests, shafts joining it to the Glimmerdeep above, emberite ore, and the
 * Warden's hall: a big brick arena with a `warden_brazier` altar between two lava channels.
 */
import {T, W as WALL} from "../../data/tiles.js";
import {LIQ} from "../../consts.js";
import {makeField, hostSet, floorBelow, reserve, isFree, placeChest, EDGE_MARGIN} from "./grid.js";
import {boxRoom, paint, putObject} from "./rooms.js";
import {carveTunnel} from "./tunnels.js";
import {tryLake} from "./basin.js";
import {scatterVeins} from "./ores.js";

const MILLION = 1e6;
const TOP_RAGGED = 6;  // the deepstone/ash border wobbles by up to this many rows
const FLOOR_ROWS = 6;  // solid rows at the very bottom of the world under the lava
const CEILING_ROWS = 7;  // solid rows kept under the border so caverns do not breach the Glimmerdeep
const LAVA_SEA_DEPTH = 40;  // rows of lava at the bottom (scaled by height)
const MATERIAL_FREQ = 1 / 18, STREAK_FREQ = 1 / 10, CAVITY_FREQ_X = 1 / 64, CAVITY_FREQ_Y = 1 / 26, ISLAND_FREQ = 1 / 16;  // noise wavelengths (1 / tiles)
const FIELD_CELL = 4;
const ASH_SCORE = -0.15, CINDER_BAND = 0.12, BASALT_STREAK = 0.55, DEPTH_BIAS = 1.6, DEPTH_MID = 0.4;  // material choice
const CAVE_OPEN_TOP = 0.45, CAVE_OPEN_BOTTOM = -0.45;  // cavity threshold from the top to the bottom of the band (lower = more open)
const ISLAND_MIN = 0.45, ISLAND_ABOVE = 5, ISLAND_BELOW = 8;  // rows above and below the lava level where islands may stand
const ASH_FLOOR_DEPTH = 0.62;  // floors above this fraction of the band get an ash cap
const POINT_STEP_X = 12, POINT_STEP_Y = 6;  // sampling grid of Cinderdeep cave points used to connect rooms and shafts
const SHAFTS = 8, SHAFT_R = 2.3, SHAFT_REACH = 120;  // tunnels from the caverns above into Cinderdeep
const RUIN_COUNT_PER_COLUMN = 1 / 260, RUIN_W = 13, RUIN_H = 8, RUIN_GAP_H = 3, RUIN_CHEST_CHANCE = 0.7, RUIN_TRIES = 60;
const LAVA_LAKES = 10, LAVA_LAKE_DEPTH = [2, 8], LAVA_LAKE_MIN = 20;
const EMBERITE_DENSITY = 300, EMBERITE_SIZE = [5, 10];  // veins per million cells of the band
const HALL_W = 96, HALL_H = 40, HALL_SHELL = 3, HALL_FLOOR_BACK = 8, HALL_PEDESTAL = 14;  // arena size; floor sits this far above the lava level; solid fill below it
const HALL_DAIS_W = 16, HALL_DAIS_H = 2, HALL_CHANNEL_W = 10, HALL_CHANNEL_GAP = 4, HALL_CHANNEL_DEPTH = 3;
const HALL_DOOR_H = 4, HALL_PILLAR_EVERY = 14;

/** Pure function. Number of rows of the Cinderdeep band. @example bandRows({H: 1200, layers: {cinder: 1032}}) // 168 */
const bandRows = ctx => ctx.H - ctx.layers.cinder;

/** Command. Fill the band with ash, cinder, ember rock and basalt streaks; returns nothing. Walls become ash walls (basalt walls near the bottom). */
function fillBand(ctx) {
  const {W, H, tile, wall, layers} = ctx, rows = bandRows(ctx);
  const field = salt => makeField(ctx.fractalFor("cinder", 3, salt), W, H, FIELD_CELL, MATERIAL_FREQ, MATERIAL_FREQ);
  const material = field("material"), streak = makeField(ctx.fractalFor("cinder", 2, "streak"), W, H, FIELD_CELL, STREAK_FREQ, STREAK_FREQ);
  const edge = ctx.noiseFor("cinder", "edge"), tick = ctx.ticker(W);
  for (let x = 0; x < W; x++) {
    tick(x);
    const top = layers.cinder + Math.round(TOP_RAGGED * edge(x * 0.05, 0.5));
    for (let y = top; y < H; y++) {
      const t = (y - layers.cinder) / rows, score = material.sample(x, y) + (t - DEPTH_MID) * DEPTH_BIAS, i = y * W + x;
      tile[i] = streak.sample(x, y) > BASALT_STREAK && t > 0.2 ? T.basalt
        : score < ASH_SCORE ? T.ash : Math.abs(score - ASH_SCORE) < CINDER_BAND ? T.cinder : T.ember_rock;
      wall[i] = t > 0.75 ? WALL.basalt_wall : WALL.ash_wall;
    }
  }
}

/** Command. Carve caverns (more open toward the bottom), pour the lava sea, raise ash islands, cap upper floors with ash. Returns {lavaY}. */
function carveBand(ctx) {
  const {W, H, tile, liq, liqType, layers} = ctx, rows = bandRows(ctx);
  const lavaY = H - Math.round(LAVA_SEA_DEPTH * ctx.vscale);
  const cav = makeField(ctx.fractalFor("cinder", 3, "cavity"), W, H, FIELD_CELL, CAVITY_FREQ_X, CAVITY_FREQ_Y);
  const islands = makeField(ctx.fractalFor("cinder", 2, "island"), W, H, FIELD_CELL, ISLAND_FREQ, ISLAND_FREQ);
  for (let x = EDGE_MARGIN; x < W - EDGE_MARGIN; x++) {
    for (let y = layers.cinder + CEILING_ROWS; y < H - FLOOR_ROWS; y++) {
      const t = (y - layers.cinder) / rows, thr = CAVE_OPEN_TOP + (CAVE_OPEN_BOTTOM - CAVE_OPEN_TOP) * t;
      if (cav.sample(x, y) <= thr) continue;
      if (y >= lavaY - ISLAND_ABOVE && y < lavaY + ISLAND_BELOW && islands.sample(x, y) > ISLAND_MIN) continue;  // island stays solid
      const i = y * W + x;
      tile[i] = 0;
      if (y >= lavaY) { liq[i] = 255; liqType[i] = LIQ.LAVA; }
    }
  }
  for (let x = EDGE_MARGIN; x < W - EDGE_MARGIN; x++) for (let y = layers.cinder + CEILING_ROWS; y < lavaY - 1; y++) {  // ash caps on upper floors
    const i = y * W + x;
    if (tile[i] !== 0 && tile[i - W] === 0 && (y - layers.cinder) / rows < ASH_FLOOR_DEPTH && tile[i] !== T.basalt) tile[i] = T.ash;
  }
  return {lavaY};
}

/** Query. Sample open cave cells of the band on a coarse grid: [x, y, 0] triples above the lava, used to join shafts and rooms. */
function samplePoints(ctx, lavaY) {
  const {W, tile, layers} = ctx, out = [];
  for (let y = layers.cinder + CEILING_ROWS + 2; y < lavaY - 2; y += POINT_STEP_Y) for (let x = EDGE_MARGIN + 4; x < W - EDGE_MARGIN - 4; x += POINT_STEP_X) {
    if (tile[y * W + x] === 0 && tile[(y + 1) * W + x] !== 0) out.push([x, y, 0]);
  }
  return out;
}

/** Command. Ember-brick ruin on a cave floor: one room open on both sides, torches, usually a cinder chest. */
function buildEmberRuin(ctx, rnd, x, floorY) {
  const x0 = x - (RUIN_W >> 1), y0 = floorY - RUIN_H + 1;
  paint(ctx, x0, floorY + 1, RUIN_W, HALL_PEDESTAL / 2, T.ember_rock);  // pedestal in case the floor was a thin ledge
  boxRoom(ctx, x0, y0, RUIN_W, RUIN_H + 1, T.ember_brick, WALL.ember_brick_wall);
  for (const gx of [x0, x0 + RUIN_W - 1]) paint(ctx, gx, floorY - RUIN_GAP_H + 1, 1, RUIN_GAP_H, 0);
  paint(ctx, x0 - 3, floorY - RUIN_GAP_H + 1, 3, RUIN_GAP_H, 0);
  paint(ctx, x0 + RUIN_W, floorY - RUIN_GAP_H + 1, 3, RUIN_GAP_H, 0);
  putObject(ctx, x0 + 2, floorY - RUIN_GAP_H - 1, "ember_torch");
  putObject(ctx, x0 + RUIN_W - 3, floorY - RUIN_GAP_H - 1, "ember_torch");
  if (rnd.chance(RUIN_CHEST_CHANCE)) placeChest(ctx, x - 1, floorY - 1, 3, "chest_cinder");
  return {x: x0, y: y0, w: RUIN_W, h: RUIN_H + 1};
}

/** Command. Place ruins on random cave floors in the band. */
function buildRuins(ctx, rnd, lavaY) {
  const {W, layers} = ctx, want = Math.round(W * RUIN_COUNT_PER_COLUMN);
  for (let n = 0, placed = 0; n < want * RUIN_TRIES && placed < want; n++) {
    const x = rnd.int(RUIN_W, W - RUIN_W), y = rnd.int(layers.cinder + CEILING_ROWS + RUIN_H, lavaY - 14);
    if (ctx.tile[y * W + x] !== 0) continue;
    const f = floorBelow(ctx, x, y, 30);
    if (f < 0 || f > lavaY - 10) continue;
    const rect = {x: x - (RUIN_W >> 1) - 3, y: f - RUIN_H, w: RUIN_W + 6, h: RUIN_H + 8};
    if (!isFree(ctx, rect)) continue;
    buildEmberRuin(ctx, rnd, x, f - 1);
    reserve(ctx, rect);
    placed++;
  }
}

/** Command. The Warden's hall: brick arena above the lava, dais with the brazier between two lava channels, pillars with torches, doorways joined to the caves. */
function buildHall(ctx, rnd, lavaY, points, noise) {
  const {W} = ctx, hallH = HALL_H;
  let x0 = 0, y0 = 0, ok = false;
  for (let t = 0; t < RUIN_TRIES && !ok; t++) {
    x0 = rnd.int(Math.round(W * 0.2), Math.round(W * 0.8) - HALL_W);
    y0 = lavaY - HALL_FLOOR_BACK - hallH;
    ok = isFree(ctx, {x: x0, y: y0, w: HALL_W, h: hallH + HALL_PEDESTAL});
  }
  if (!ok) throw new Error("cinderdeep: no free spot for the Warden's hall");
  const floorY = y0 + hallH - HALL_SHELL;  // first row of floor brick
  paint(ctx, x0, y0 + hallH - HALL_SHELL, HALL_W, HALL_PEDESTAL + HALL_SHELL, T.ember_rock);  // solid base down to the lava
  boxRoom(ctx, x0, y0, HALL_W, hallH, T.ember_brick, WALL.ember_brick_wall, HALL_SHELL);
  const cx = x0 + (HALL_W >> 1), airTop = y0 + HALL_SHELL, airFloor = floorY - 1;
  const daisX = cx - (HALL_DAIS_W >> 1);
  paint(ctx, daisX, airFloor - HALL_DAIS_H + 1, HALL_DAIS_W, HALL_DAIS_H, T.ember_brick);  // dais
  putObject(ctx, cx - 1, airFloor - HALL_DAIS_H - 2, "warden_brazier");
  for (const side of [-1, 1]) {  // lava channels beside the dais: dug into the floor, lined with brick, filled flush
    const cxL = side < 0 ? daisX - HALL_CHANNEL_GAP - HALL_CHANNEL_W : daisX + HALL_DAIS_W + HALL_CHANNEL_GAP;
    paint(ctx, cxL - 1, floorY, HALL_CHANNEL_W + 2, HALL_CHANNEL_DEPTH + 1, T.ember_brick);
    paint(ctx, cxL, floorY, HALL_CHANNEL_W, HALL_CHANNEL_DEPTH, 0);
    for (let y = floorY; y < floorY + HALL_CHANNEL_DEPTH; y++) for (let x = cxL; x < cxL + HALL_CHANNEL_W; x++) { ctx.liq[y * W + x] = 255; ctx.liqType[y * W + x] = LIQ.LAVA; }
  }
  for (let px = x0 + HALL_SHELL + 6; px < x0 + HALL_W - HALL_SHELL - 4; px += HALL_PILLAR_EVERY) {  // pillars with torches
    if (Math.abs(px - cx) < HALL_DAIS_W) continue;
    paint(ctx, px, airTop + 6, 2, airFloor - airTop - 5, T.ember_brick);
    putObject(ctx, px + 2, airFloor - 8, "ember_torch");
  }
  const doorY = airFloor - HALL_DOOR_H + 1;
  for (const side of [-1, 1]) {  // doorways through the shell, joined to the nearest cave points by tunnels
    const doorX = side < 0 ? x0 : x0 + HALL_W - HALL_SHELL, outX = side < 0 ? x0 - 1 : x0 + HALL_W;
    paint(ctx, doorX, doorY, HALL_SHELL, HALL_DOOR_H, 0);
    const near = points.reduce((best, p) => ((p[0] - outX) ** 2 + (p[1] - airFloor) ** 2 < (best[0] - outX) ** 2 + (best[1] - airFloor) ** 2 ? p : best), points[0]);
    carveTunnel(ctx, noise, outX, airFloor - 1, near[0], near[1], SHAFT_R);
  }
  const rect = {x: x0, y: y0, w: HALL_W, h: hallH};
  reserve(ctx, rect);
  ctx.meta.structures.push({kind: "hall", ...rect});
  ctx.meta.bossSites.warden_hall = {x: cx, y: airFloor - HALL_DAIS_H - 8};
}

/** Command. Shafts from the caverns above down to the nearest Cinderdeep cave points. */
function carveShafts(ctx, rnd, points, noise) {
  const {layers} = ctx;
  const sources = ctx.cavePoints.filter(p => p[1] > layers.deep - SHAFT_REACH);
  const pool = sources.length ? sources : ctx.cavePoints;
  for (let n = 0; n < SHAFTS && pool.length; n++) {
    const [sx, sy] = pool[rnd.int(0, pool.length - 1)];
    const [px, py] = points.reduce((best, p) => ((p[0] - sx) ** 2 + (p[1] - sy) ** 2 < (best[0] - sx) ** 2 + (best[1] - sy) ** 2 ? p : best), points[0]);
    carveTunnel(ctx, noise, sx, sy, px, py, SHAFT_R, 6);
  }
}

/** Command. Stage entry point. */
export function runCinderdeep(ctx) {
  const rnd = ctx.rngFor("cinderdeep"), noise = ctx.noiseFor("cinderdeep", "tunnels"), {W, layers} = ctx;
  fillBand(ctx);
  ctx.progress(0.3);
  const {lavaY} = carveBand(ctx);
  ctx.lavaY = lavaY;
  ctx.progress(0.5);
  const points = samplePoints(ctx, lavaY);
  ctx.cinderPoints = points;
  buildHall(ctx, rnd, lavaY, points, noise);
  ctx.progress(0.65);
  buildRuins(ctx, rnd, lavaY);
  for (let n = 0; n < LAVA_LAKES; n++) {
    const p = points[rnd.int(0, points.length - 1)];
    tryLake(ctx, p[0], p[1], rnd.int(...LAVA_LAKE_DEPTH), LIQ.LAVA, LAVA_LAKE_MIN);
  }
  carveShafts(ctx, rnd, points, noise);
  ctx.progress(0.85);
  const veins = Math.round((W * bandRows(ctx) / MILLION) * EMBERITE_DENSITY);
  scatterVeins(ctx, rnd, "emberite_ore", hostSet(["ember_rock"]), veins, {x0: EDGE_MARGIN, x1: W - EDGE_MARGIN - 1, y0: layers.cinder + CEILING_ROWS, y1: ctx.H - FLOOR_ROWS}, EMBERITE_SIZE);
}
