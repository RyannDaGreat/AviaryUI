/**
 * Stage 4: lakes and pools. Ocean at both world edges, surface ponds (clear water in the meadow, frozen under an ice crust in the frostfield,
 * dark bog water, a rare oasis in the dunes), a few underground water lakes in the caverns and lava lakes at the Glimmerdeep floor.
 * Surface pond bowls were already shaped by the terrain stage (`ctx.ponds`); this stage pours the liquid and lines the beds.
 */
import {T} from "../../data/tiles.js";
import {LIQ} from "../../consts.js";
import {tryLake} from "./basin.js";
import {reserve} from "./grid.js";

const BED_TILE = {meadow: T.clay, dunes: T.sand, bog: T.mud, frost: T.ice};  // the tile that lines the bottom of a pond
const POND_RESERVE_PAD = 4;  // tiles of keep-out around ponds for houses
const WATER_LAKES_PER_COLUMN = 1 / 150, LAVA_LAKES_PER_COLUMN = 1 / 220;
const LAKE_TRIES = 40, LAKE_DEPTH = [2, 9], LAVA_DEPTH = [3, 12];
const MIN_LAKE_CELLS = 30;  // smaller basins look like stray specks
const LAVA_TOP_BACK = 10;  // lava lakes start this many rows above the Glimmerdeep line
const WATER_BOTTOM_BACK = 40;  // water lakes stay this far above the Glimmerdeep line so they never meet lava

/** Command. Fill rows [fromY, toY) of column x with a full liquid cell. */
function pour(ctx, x, fromY, toY, type) {
  for (let y = fromY; y < toY; y++) { const i = y * ctx.W + x; ctx.liq[i] = 255; ctx.liqType[i] = type; }
}

/** Command. Ocean: water from sea level to the sea floor in every column left of the shoreline (mirrored on the right). */
function fillOcean(ctx) {
  const {W, ground} = ctx, {left, right, seaY} = ctx.ocean;
  for (let x = 0; x < left; x++) pour(ctx, x, seaY, ground[x], LIQ.WATER);
  for (let x = right + 1; x < W; x++) pour(ctx, x, seaY, ground[x], LIQ.WATER);
}

/** Command. Surface ponds: line the bed, pour water, add the ice crust of frozen ponds, record a `pool` structure. */
function fillPonds(ctx) {
  for (const p of ctx.ponds) {
    for (let x = p.cx - p.hw; x <= p.cx + p.hw; x++) {
      const g = ctx.ground[x];
      ctx.tile[g * ctx.W + x] = BED_TILE[p.biome];
      pour(ctx, x, p.yR, g, LIQ.WATER);
      if (p.biome === "frost") { const i = p.yR * ctx.W + x; ctx.tile[i] = T.ice; ctx.liq[i] = 0; ctx.liqType[i] = LIQ.NONE; }
    }
    const rect = {x: p.cx - p.hw, y: p.yR, w: 2 * p.hw + 1, h: p.depth + 1};
    ctx.meta.structures.push({kind: "pool", ...rect});
    reserve(ctx, {x: rect.x - POND_RESERVE_PAD, y: rect.y - POND_RESERVE_PAD, w: rect.w + 2 * POND_RESERVE_PAD, h: rect.h + 2 * POND_RESERVE_PAD});
  }
}

/** Command. Underground lakes: pick random cave points, find a floor, pour up to a flat level. Returns how many lakes were made. */
function fillCaveLakes(ctx, rnd, count, yMin, yMax, type, depthRange) {
  let made = 0;
  for (let n = 0; n < count; n++) {
    for (let t = 0; t < LAKE_TRIES; t++) {
      const [px, py] = ctx.cavePoints[rnd.int(0, ctx.cavePoints.length - 1)];
      if (py < yMin || py > yMax) continue;
      if (tryLake(ctx, px, py, rnd.int(...depthRange), type, MIN_LAKE_CELLS)) { made++; break; }
    }
  }
  return made;
}

/** Command. Stage entry point. */
export function runLakes(ctx) {
  const rnd = ctx.rngFor("lakes"), {layers, W} = ctx;
  fillOcean(ctx);
  ctx.progress(0.2);
  fillPonds(ctx);
  ctx.progress(0.4);
  fillCaveLakes(ctx, rnd, Math.round(W * WATER_LAKES_PER_COLUMN), layers.surface + 40, layers.deep - WATER_BOTTOM_BACK, LIQ.WATER, LAKE_DEPTH);
  ctx.progress(0.7);
  fillCaveLakes(ctx, rnd, Math.round(W * LAVA_LAKES_PER_COLUMN), layers.deep - LAVA_TOP_BACK, layers.cinder - 8, LIQ.LAVA, LAVA_DEPTH);
}
