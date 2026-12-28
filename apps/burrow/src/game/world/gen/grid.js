/**
 * Grid helpers shared by all stages: coarse noise fields, disk carving, rectangle fill, tile lookup tables, reserved rectangles.
 * Everything uses only + - * / sqrt floor so results are identical in every JS engine (no sin, cos, exp, pow).
 */
import {TILES, T, W as WALL} from "../../data/tiles.js";

export const EDGE_MARGIN = 3;  // columns at each world side that caves may never touch (the side walls must stay closed)
export const DEFAULT_ROOF = 5;  // tiles below the surface that carving must leave intact so the surface does not break open

/** Tile lookup tables built once from the tile table (indexed by tile id). */
export const SOLID = Uint8Array.from(TILES, t => (t.solid && t.kind !== "platform" && !t.doorLike ? 1 : 0));
export const NATURAL = Uint8Array.from(TILES, t => (t.kind === "block" && t.solid && t.blend > 0 ? 1 : 0));

/** Pure function. Lookup table (Uint8Array over tile ids) that is 1 for the given tile keys. @example hostSet(["stone"])[T.stone] // 1 */
export function hostSet(keys) {
  const set = new Uint8Array(TILES.length);
  for (const k of keys) set[T[k]] = 1;
  return set;
}

/**
 * Pure function. Smooth 2D scalar field sampled on a coarse grid and interpolated bilinearly: cheap noise for per-cell decisions.
 * `fn` is a noise function (e.g. from `fractal`); one value is computed per `cell` x `cell` block.
 * @returns {{sample: (x: number, y: number) => number}} sample is in about [-1, 1]
 * @example const f = makeField(fractal(1, 2), 100, 100, 4, 0.05, 0.05); f.sample(10, 10) // deterministic
 */
export function makeField(fn, width, height, cell, freqX, freqY) {
  const gw = Math.ceil(width / cell) + 2, gh = Math.ceil(height / cell) + 2;
  const grid = new Float32Array(gw * gh);
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) grid[gy * gw + gx] = fn(gx * cell * freqX, gy * cell * freqY);
  return {
    sample(x, y) {
      const fx = x / cell, fy = y / cell;
      const gx = Math.floor(fx), gy = Math.floor(fy), tx = fx - gx, ty = fy - gy;
      const i = gy * gw + gx;
      const top = grid[i] + (grid[i + 1] - grid[i]) * tx, bot = grid[i + gw] + (grid[i + gw + 1] - grid[i + gw]) * tx;
      return top + (bot - top) * ty;
    },
  };
}

/** Pure function. Rectangles overlap (with `pad` tiles of margin)? @example rectsOverlap({x: 0, y: 0, w: 5, h: 5}, {x: 4, y: 4, w: 5, h: 5}, 0) // true */
export const rectsOverlap = (a, b, pad = 0) => a.x - pad < b.x + b.w && b.x - pad < a.x + a.w && a.y - pad < b.y + b.h && b.y - pad < a.y + a.h;

/** Query. Is the rectangle clear of every reserved rectangle? */
export const isFree = (ctx, rect, pad = 0) => ctx.reserved.every(r => !rectsOverlap(rect, r, pad));

/** Command. Reserve a rectangle so later structures keep away from it. Returns the rectangle. */
export function reserve(ctx, rect) {
  ctx.reserved.push(rect);
  return rect;
}

/** Command. Carve a disk of air (tiles only, walls stay) but never within `roof` tiles of the surface. Returns the number of cells carved. */
export function carveDisk(ctx, cx, cy, r, roof = DEFAULT_ROOF, maxY = ctx.layers.cinder - 4) {
  const {W, tile, ground} = ctx, r2 = r * r;
  const x0 = Math.max(EDGE_MARGIN, Math.floor(cx - r)), x1 = Math.min(W - 1 - EDGE_MARGIN, Math.ceil(cx + r));
  let carved = 0;
  for (let x = x0; x <= x1; x++) {
    const dx2 = (x - cx) * (x - cx);
    const yStart = Math.max(ground[x] + roof, Math.floor(cy - r)), yEnd = Math.min(maxY, Math.ceil(cy + r));
    for (let y = yStart; y <= yEnd; y++) {
      if (dx2 + (y - cy) * (y - cy) > r2) continue;
      const i = y * W + x;
      if (tile[i] !== 0) { tile[i] = 0; carved++; }
    }
  }
  return carved;
}

/** Command. Set a tile id (and optionally a wall) in a rectangle (width w, height h). Use -1 to leave tile or wall alone. Clips to the world. */
export function fillRect(ctx, x0, y0, w, h, tileId, wallId = -1) {
  const {W, H, tile, wall} = ctx;
  for (let y = Math.max(0, y0); y < Math.min(H, y0 + h); y++) for (let x = Math.max(0, x0); x < Math.min(W, x0 + w); x++) {
    const i = y * W + x;
    if (tileId >= 0) tile[i] = tileId;
    if (wallId >= 0) wall[i] = wallId;
  }
}

/** Command. Set one tile if inside the world. */
export function putTile(ctx, x, y, id) {
  if (x >= 0 && y >= 0 && x < ctx.W && y < ctx.H) ctx.tile[y * ctx.W + x] = id;
}

/** Query. Tile id at (x, y); solid stone outside the world. */
export const tileAt = (ctx, x, y) => (x < 0 || y < 0 || x >= ctx.W || y >= ctx.H ? T.stone : ctx.tile[y * ctx.W + x]);

/** Query. Is (x, y) a full solid block (outside the world counts as solid)? */
export const solidAt = (ctx, x, y) => SOLID[tileAt(ctx, x, y)] === 1;

/** Query. Is (x, y) empty air with no liquid? */
export const airAt = (ctx, x, y) => x >= 0 && y >= 0 && x < ctx.W && y < ctx.H && ctx.tile[y * ctx.W + x] === 0 && ctx.liq[y * ctx.W + x] === 0;

/**
 * Query. Walk down from (x, y) through air to the first solid cell. Returns the y of that solid cell, or -1 if there is none within `limit` rows.
 */
export function floorBelow(ctx, x, y, limit = 400) {
  for (let yy = y; yy < Math.min(ctx.H, y + limit); yy++) if (SOLID[ctx.tile[yy * ctx.W + x]]) return yy;
  return -1;
}

/** Pure function. Normalise a 2D vector (returns a unit vector). @example unit(3, 4) // [0.6, 0.8] */
export function unit(x, y) {
  const len = Math.sqrt(x * x + y * y) || 1;
  return [x / len, y / len];
}

/** Command. Remember a chest that stage 12 will fill with loot. (x, y) = top-left cell of the 2x2 chest. */
export function noteChest(ctx, x, y, table) {
  ctx.chestSpots.push({x, y, table});
}

/** Command. Place a chest object (style 0 wood, 1 frozen, 2 vault, 3 cinder) if it fits, and remember it for loot. Returns true if placed. */
export function placeChest(ctx, x, y, style, table) {
  if (!ctx.world.canPlaceObject(x, y, "chest")) return false;
  ctx.world.placeObject(x, y, "chest", style);
  noteChest(ctx, x, y, table);
  return true;
}

export {WALL};
