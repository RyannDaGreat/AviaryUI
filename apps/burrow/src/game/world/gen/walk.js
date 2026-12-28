/**
 * Walkability of the surface. The player must be able to walk from the spawn to both shores over natural ground: steps of at most
 * MAX_WALK_STEP, gaps (cave mouths, ravines) of at most MAX_JUMP_GAP columns. Where a cleft breaks that, `repairWalkway` fills a ramp.
 * Built tiles (cabin walls, shed posts) are not ground: the player walks through their doors.
 */
import {T} from "../../data/tiles.js";

export const MAX_WALK_STEP = 3;  // tallest ground step the player walks up without help
export const MAX_JUMP_GAP = 5;  // widest gap the player jumps across; the mineshaft opening is 5 wide
export const GROUND_KEYS = ["grass", "dirt", "clay", "sand", "hardsand", "sandstone", "snow", "ice", "frozen_stone", "mire_grass", "mud", "stone", "basalt"];  // natural terrain

/** Pure function. Next column reachable from x walking in `dir` (+1/-1): the first within MAX_JUMP_GAP + 1 columns whose ground is within MAX_WALK_STEP; -1 when none. @example nextStep(Int32Array.of(10, 11, 12), 0, 1) // 1 */
export function nextStep(ground, x, dir) {
  for (let k = 1; k <= MAX_JUMP_GAP + 1; k++) {
    const nx = x + dir * k;
    if (nx < 0 || nx >= ground.length) return -1;
    if (Math.abs(ground[nx] - ground[x]) <= MAX_WALK_STEP) return nx;
  }
  return -1;
}

/** Query. Per column, the y of the first natural ground tile at or below `fromY` (height when there is none). */
export function naturalGround(tile, W, H, fromY) {
  const isGround = new Uint8Array(65536);
  for (const k of GROUND_KEYS) isGround[T[k]] = 1;
  const out = new Int32Array(W).fill(H);
  for (let x = 0; x < W; x++) for (let y = fromY; y < H; y++) if (isGround[tile[y * W + x]]) { out[x] = y; break; }
  return out;
}

/** Query. Has the walk reached the sea: a wet column inside the shore span `span` ({x0, x1})? */
const atSea = (ctx, ground, x, span) => x >= span.x0 && x <= span.x1 && ctx.liqType[(ground[x] - 1) * ctx.W + x] !== 0;

/**
 * Command. Raise the ground of the columns from `from` in direction `dir` into stairs of MAX_WALK_STEP per column that start at `topY`
 * (ground[from] <= topY + STEP, the next <= topY + 2 STEP, ...), filling with `fillTile`. Stops at the first column already low enough. Returns columns raised.
 */
function raiseStairs(ctx, ground, from, dir, topY, fillTile) {
  const {W, tile, frame, shape, liq, liqType} = ctx;
  let raised = 0;
  for (let x = from, limit = topY + MAX_WALK_STEP; x > 0 && x < W - 1 && ground[x] > limit; x += dir, limit += MAX_WALK_STEP) {
    for (let y = limit; y < ground[x]; y++) { const i = y * W + x; tile[i] = fillTile; frame[i] = 0; shape[i] = 0; liq[i] = 0; liqType[i] = 0; }
    ground[x] = limit;
    raised++;
  }
  return raised;
}

/** Command. Cut at x (no column within jump range): stairs up the lower side of the cliff next to x. Returns columns raised (0 means nothing changed). */
function mendCut(ctx, ground, x, dir) {
  const c = x + dir, fillTile = ctx.tile[Math.min(ground[x], ground[c]) * ctx.W + (ground[c] < ground[x] ? c : x)];
  return ground[c] < ground[x] ? raiseStairs(ctx, ground, x, -dir, ground[c], fillTile) : raiseStairs(ctx, ground, c, dir, ground[x], fillTile);
}

/**
 * Command. Walk outwards from `startX` in both directions over natural ground; wherever the way is cut (no column within reach),
 * build stairs on the lower side of the cut. Stops at the sea inside the outer shore spans or at the world edge. Returns columns raised.
 */
export function repairWalkway(ctx, startX) {
  const {W, H, layers} = ctx, ground = naturalGround(ctx.tile, W, H, layers.sky1), spans = ctx.meta.surfaceBiomes;
  let raised = 0;
  for (const [dir, span] of [[-1, spans[0]], [1, spans.at(-1)]]) {
    let x = startX;
    while (x > 0 && x < W - 1 && !atSea(ctx, ground, x, span)) {
      let nx = nextStep(ground, x, dir);
      while (nx < 0) {
        const n = mendCut(ctx, ground, x, dir);
        if (n === 0) throw new Error("walkway: stuck at x=" + x + "; ground " + Array.from(ground.slice(Math.min(x, x + dir * 8), Math.max(x, x + dir * 8) + 1)).join(","));
        raised += n;
        nx = nextStep(ground, x, dir);
      }
      x = nx;
    }
  }
  return raised;
}
