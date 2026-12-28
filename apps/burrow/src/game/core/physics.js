/**
 * Tile collision for axis-aligned bodies. DOM-free. Coordinates are world pixels, y grows downward. A body is any object with
 * {x, y, w, h, vx, vy} where (x, y) is the top-left corner of its hit box.
 *
 * Tile shapes: FULL and HALF are rectangles; the four slopes are solid triangles measured per pixel column. Platforms are solid only from above.
 * Movement runs in steps of at most one pixel, so nothing tunnels, and a body walks up slopes and half blocks (up to STEP_UP px) by itself.
 */
import {TILES, isSolidTile} from "../data/tiles.js";
import {TILE, SHAPE} from "../consts.js";

export const STEP_UP = 9;  // px a body climbs without jumping: covers half blocks (8 px) and the 1 px per px rise of slopes
const MAX_STEP = 1;  // px per collision step

/**
 * Pure function. Where solid material starts, measured from the tile's top, in pixel column `cx` (0..15) of a floor-type shape; 16 = none.
 *
 * @example solidTop(SHAPE.FULL, 3) // 0
 * @example solidTop(SHAPE.HALF, 3) // 8
 * @example solidTop(SHAPE.SLOPE_R, 15) // 0 (the high end of "/")
 */
export function solidTop(shape, cx) {
  switch (shape) {
    case SHAPE.HALF: return TILE / 2;
    case SHAPE.SLOPE_R: return TILE - 1 - cx;
    case SHAPE.SLOPE_L: return cx;
    case SHAPE.SLOPE_CR: case SHAPE.SLOPE_CL: return 0;
    default: return 0;
  }
}

/**
 * Pure function. Where solid material ends, measured from the tile's top: 16 for floor shapes, the lower edge for ceiling slopes.
 *
 * @example solidBottom(SHAPE.FULL, 0) // 16
 * @example solidBottom(SHAPE.SLOPE_CR, 15) // 16
 */
export function solidBottom(shape, cx) {
  if (shape === SHAPE.SLOPE_CR) return cx + 1;
  if (shape === SHAPE.SLOPE_CL) return TILE - cx;
  return TILE;
}

/**
 * Query. Does the body overlap solid material? Platforms count only when `platforms` is true.
 *
 * @param {import("../world/world.js").World} world
 * @param {number} x left px
 * @param {number} y top px
 * @param {number} w
 * @param {number} h
 * @param {boolean} platforms treat one-way platforms as solid (true while falling onto them)
 * @returns {boolean}
 */
export function overlapsSolid(world, x, y, w, h, platforms = false) {
  const tx0 = Math.floor(x / TILE), tx1 = Math.floor((x + w - 1e-6) / TILE);
  const ty0 = Math.floor(y / TILE), ty1 = Math.floor((y + h - 1e-6) / TILE);
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (tx < 0 || tx >= world.width || ty >= world.height) return true;
      if (ty < 0) continue;
      const i = ty * world.width + tx, id = world.tile[i];
      if (id === 0) continue;
      const def = TILES[id];
      if (def.kind === "platform") {
        if (platforms && y + h <= ty * TILE + 4 + 1e-6 && y + h > ty * TILE - 1e-6) return true;  // a platform's top 4 px
        continue;
      }
      if (!isSolidTile(id, world.frame[i])) continue;
      const shape = world.shape[i];
      if (shape === SHAPE.FULL) return true;
      const left = Math.max(x, tx * TILE), right = Math.min(x + w, (tx + 1) * TILE);
      if (shape === SHAPE.HALF) { if (y + h > ty * TILE + TILE / 2 && y < (ty + 1) * TILE) return true; continue; }
      for (let px = Math.floor(left); px < right; px++) {
        const cx = px - tx * TILE;
        if (cx < 0 || cx >= TILE) continue;
        const top = ty * TILE + solidTop(shape, cx), bottom = ty * TILE + solidBottom(shape, cx);
        if (y + h > top && y < bottom) return true;
      }
    }
  }
  return false;
}

const GAP_RESOLUTION = 1 / 16;  // px: bodies come to rest within this of a surface

/** Query. The largest fraction of one step along an axis the body can still move (halving down to GAP_RESOLUTION); 0 if none. */
function largestFreeStep(world, body, sx, sy, platforms) {
  let s = 0.5;
  while (s >= GAP_RESOLUTION) {
    if (!overlapsSolid(world, body.x + sx * s, body.y + sy * s, body.w, body.h, platforms)) return (sx + sy) * s;
    s /= 2;
  }
  return 0;
}

/**
 * Command. Move a body by (dx, dy) px with tile collision, updating x, y, vx, vy and the flags
 * `onGround`, `hitCeiling`, `hitWall` (-1 left, 1 right, 0 none) on the body. Climbs slopes and half blocks, snaps down slopes when grounded.
 *
 * @param {import("../world/world.js").World} world
 * @param {{x: number, y: number, w: number, h: number, vx: number, vy: number}} body
 * @param {number} dx
 * @param {number} dy
 * @param {{dropThrough?: boolean, stepUp?: number, noClip?: boolean}} [opt] dropThrough: fall through platforms; stepUp: max px climbed (default STEP_UP, 0 disables); noClip: ghosts
 */
export function moveBody(world, body, dx, dy, opt = {}) {
  const stepUp = opt.stepUp ?? STEP_UP;
  const wasGround = body.onGround === true;
  body.hitCeiling = false;
  body.hitWall = 0;
  if (opt.noClip) { body.x += dx; body.y += dy; body.onGround = false; return; }
  // horizontal
  let remaining = dx;
  while (Math.abs(remaining) > 1e-9) {
    const step = Math.sign(remaining) * Math.min(MAX_STEP, Math.abs(remaining));
    remaining -= step;
    if (!overlapsSolid(world, body.x + step, body.y, body.w, body.h)) { body.x += step; continue; }
    let climbed = false;
    if (stepUp > 0 && (wasGround || body.onGround)) {
      for (let up = 1; up <= stepUp; up++) {
        if (!overlapsSolid(world, body.x + step, body.y - up, body.w, body.h)) { body.x += step; body.y -= up; climbed = true; break; }
      }
    }
    if (!climbed) { body.x += largestFreeStep(world, body, step, 0, false); body.hitWall = Math.sign(step); body.vx = 0; break; }
  }
  // snap down slopes when we were walking on the ground
  if (wasGround && dy >= 0 && stepUp > 0) {
    for (let down = 1; down <= stepUp; down++) {
      if (overlapsSolid(world, body.x, body.y + down, body.w, body.h, !opt.dropThrough)) {
        if (down > 1 && !overlapsSolid(world, body.x, body.y + down - 1, body.w, body.h, !opt.dropThrough)) body.y += down - 1;
        break;
      }
      if (down === stepUp) break;
    }
  }
  // vertical
  remaining = dy;
  body.onGround = false;
  while (Math.abs(remaining) > 1e-9) {
    const step = Math.sign(remaining) * Math.min(MAX_STEP, Math.abs(remaining));
    remaining -= step;
    const platforms = step > 0 && !opt.dropThrough;
    if (!overlapsSolid(world, body.x, body.y + step, body.w, body.h, platforms)) { body.y += step; continue; }
    const rest = largestFreeStep(world, body, 0, step, platforms);  // close the sub-pixel gap so the body rests exactly on the surface
    body.y += rest;
    if (step > 0) body.onGround = true; else body.hitCeiling = true;
    body.vy = 0;
    break;
  }
  if (dy === 0 && overlapsSolid(world, body.x, body.y + 1, body.w, body.h, !opt.dropThrough)) body.onGround = true;
}

/**
 * Query. The liquid state around a body: {amount: fraction of the body's height covered 0..1, type, submerged (head in liquid)}.
 * Looks at the cells covered by the body's centre column.
 */
export function liquidAround(world, body) {
  const cx = Math.floor((body.x + body.w / 2) / TILE);
  const top = Math.floor(body.y / TILE), bottom = Math.floor((body.y + body.h - 1) / TILE);
  let covered = 0, type = 0, head = false;
  for (let ty = top; ty <= bottom; ty++) {
    if (!world.inBounds(cx, ty)) continue;
    const i = ty * world.width + cx;
    if (world.liq[i] > 8) {
      const surface = (ty + 1) * TILE - (world.liq[i] / 255) * TILE;
      const overlap = Math.min(body.y + body.h, (ty + 1) * TILE) - Math.max(body.y, surface);
      if (overlap > 0) { covered += overlap; type = world.liqType[i]; if (body.y + 6 > surface && ty === top) head = true; }
    }
  }
  return {amount: Math.min(1, covered / body.h), type, submerged: head};
}

/**
 * Query. Is there a clear straight line between two world points (no solid tile on it)? Samples every 4 px.
 *
 * @example hasLineOfSight(world, 0, 0, 100, 0) // true in open air
 */
export function hasLineOfSight(world, x0, y0, x1, y1) {
  const dist = Math.hypot(x1 - x0, y1 - y0), steps = Math.max(1, Math.ceil(dist / 4));
  for (let i = 1; i < steps; i++) {
    const tx = Math.floor((x0 + ((x1 - x0) * i) / steps) / TILE), ty = Math.floor((y0 + ((y1 - y0) * i) / steps) / TILE);
    if (world.isSolid(tx, ty)) return false;
  }
  return true;
}

/** Pure function. Do two boxes overlap? @example boxesOverlap({x: 0, y: 0, w: 10, h: 10}, {x: 5, y: 5, w: 10, h: 10}) // true */
export const boxesOverlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
