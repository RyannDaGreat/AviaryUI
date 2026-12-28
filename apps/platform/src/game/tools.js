/* Editor tool geometry: lines, rectangles, flood fill, entity hit tests and placement. All pure: they return what to
   change, and the editor applies it. */

import {ENTITY_BY_TYPE, entityRect, makeEntity} from "./entities.js";
import {nextEntityId} from "./level.js";

/**
 * Pure function. The cells on a straight line between two cells (Bresenham), both ends included, so a fast brush
 * stroke leaves no gaps.
 *
 * @example linePoints(0, 0, 3, 1) // [[0, 0], [1, 0], [2, 1], [3, 1]]
 * @example linePoints(2, 2, 2, 2) // [[2, 2]]
 */
export function linePoints(x0, y0, x1, y1) {
  const points = [];
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, x = x0, y = y0;
  for (;;) {
    points.push([x, y]);
    if (x === x1 && y === y1) return points;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}

/**
 * Pure function. The normalised tile rectangle between two corner cells, clipped to the level.
 *
 * @example rectBetween(5, 1, 2, 3, 10, 10) // {x0: 2, y0: 1, x1: 5, y1: 3}
 * @example rectBetween(-3, 0, 2, 0, 10, 10) // {x0: 0, y0: 0, x1: 2, y1: 0}
 */
export function rectBetween(ax, ay, bx, by, w, h) {
  return {x0: Math.max(0, Math.min(ax, bx)), y0: Math.max(0, Math.min(ay, by)), x1: Math.min(w - 1, Math.max(ax, bx)), y1: Math.min(h - 1, Math.max(ay, by))};
}

/**
 * Pure function. The cells a flood fill from (x, y) reaches: 4-connected cells with the same code as the start.
 *
 * @param {string[]} cells - flat layer
 * @returns {number[]} - flat indices
 *
 * @example floodIndices([".", ".", "#", "."], 4, 1, 0, 0) // [0, 1]
 */
export function floodIndices(cells, w, h, x, y) {
  const target = cells[y * w + x];
  const seen = new Uint8Array(w * h);
  const out = [];
  const stack = [y * w + x];
  seen[y * w + x] = 1;
  while (stack.length) {
    const i = stack.pop();
    out.push(i);
    const cx = i % w, cy = (i - cx) / w;
    for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const n = ny * w + nx;
      if (!seen[n] && cells[n] === target) { seen[n] = 1; stack.push(n); }
    }
  }
  return out.sort((a, b) => a - b);
}

/**
 * Pure function. The topmost entity covering a tile (last placed wins), or null.
 *
 * @example entityAt({entities: [{id: 1, type: "door", x: 2, y: 5}]}, 2, 4).id // 1
 * @example entityAt({entities: [{id: 1, type: "door", x: 2, y: 5}]}, 3, 4) // null
 */
export function entityAt(level, tx, ty) {
  for (let i = level.entities.length - 1; i >= 0; i--) {
    const r = entityRect(level.entities[i]);
    if (tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h) return level.entities[i];
  }
  return null;
}

/**
 * Pure function. The entity list after placing a new entity at a tile. Unique types (Start, Goal) move instead of
 * duplicating; an entity of the same type already on that tile is left as is.
 *
 * @returns {{entities: object[], placed: object|null}} - placed: the new or moved entity, null if nothing changed
 *
 * @example placeEntity({entities: [{id: 1, type: "start", x: 0, y: 0}]}, "start", 4, 2).entities // [{id: 1, type: "start", x: 4, y: 2}]
 */
export function placeEntity(level, type, x, y) {
  const info = ENTITY_BY_TYPE[type];
  if (info.unique) {
    const existing = level.entities.find(e => e.type === type);
    if (existing) {
      const moved = {...existing, x, y};
      return {entities: level.entities.map(e => (e === existing ? moved : e)), placed: moved};
    }
  }
  if (level.entities.some(e => e.type === type && e.x === x && e.y === y)) return {entities: level.entities, placed: null};
  const placed = makeEntity(type, x, y, nextEntityId(level));
  return {entities: [...level.entities, placed], placed};
}

/**
 * Pure function. Whether an entity's rectangle lies inside the level.
 *
 * @example entityInside({type: "door", x: 0, y: 0}, 10, 10) // false   (its top tile would be row -1)
 */
export function entityInside(entity, w, h) {
  const r = entityRect(entity);
  return r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h;
}
