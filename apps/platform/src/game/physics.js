/* Tile collision for moving boxes. A body is {x, y, w, h, vx, vy}: (x, y) is the bottom-centre of its box in world px.
   Movement is axis-separated (x first, then y) and never moves more than one tile per step (speeds stay under TILE), so
   nothing tunnels. Solidity comes from a `solidAt(tx, ty)` query: "solid", "oneway" or "none". */

import {TILE} from "./constants.js";

const EPS = 0.001;  // keeps a resolved box from touching the next tile's edge, so floor(x / TILE) picks the right tile

/**
 * Pure function. The tile range a box overlaps (inclusive).
 *
 * @example tileSpan(8, 15, 16) // {first: 0, last: 1}   (8..23 px covers tiles 0 and 1)
 * @example tileSpan(0, 16, 16) // {first: 0, last: 0}
 */
export function tileSpan(start, size, tile = TILE) {
  return {first: Math.floor(start / tile), last: Math.floor((start + size - EPS) / tile)};
}

/**
 * Pure function. The box edges of a body.
 *
 * @example boxOf({x: 10, y: 20, w: 4, h: 8}) // {left: 8, right: 12, top: 12, bottom: 20}
 */
export function boxOf(body) {
  return {left: body.x - body.w / 2, right: body.x + body.w / 2, top: body.y - body.h, bottom: body.y};
}

/**
 * Pure function. Whether two boxes ({left, right, top, bottom}) overlap (touching edges do not count).
 *
 * @example overlaps({left: 0, right: 2, top: 0, bottom: 2}, {left: 1, right: 3, top: 1, bottom: 3}) // true
 * @example overlaps({left: 0, right: 2, top: 0, bottom: 2}, {left: 2, right: 3, top: 0, bottom: 2}) // false
 */
export function overlaps(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

/**
 * Command (mutates body). Moves a body horizontally by vx and stops it at solid tiles.
 *
 * @param {object} body - {x, y, w, h, vx}
 * @param {(tx: number, ty: number) => string} solidAt - "solid" | "oneway" | "none"
 * @returns {{hit: boolean, tx: number, ty: number}} - hit: stopped by a wall; tx, ty: the wall tile
 */
export function moveX(body, solidAt) {
  body.x += body.vx;
  const box = boxOf(body);
  const rows = tileSpan(box.top, body.h);
  if (body.vx > 0) {
    const tx = Math.floor((box.right - EPS) / TILE);
    for (let ty = rows.first; ty <= rows.last; ty++) if (solidAt(tx, ty) === "solid") {
      body.x = tx * TILE - body.w / 2;
      return {hit: true, tx, ty};
    }
  } else if (body.vx < 0) {
    const tx = Math.floor(box.left / TILE);
    for (let ty = rows.first; ty <= rows.last; ty++) if (solidAt(tx, ty) === "solid") {
      body.x = (tx + 1) * TILE + body.w / 2;
      return {hit: true, tx, ty};
    }
  }
  return {hit: false, tx: 0, ty: 0};
}

/**
 * Command (mutates body). Moves a body vertically by vy; lands on solid and one-way tiles (one-way only when the body's
 * bottom was at or above the tile's top before the move), and stops at ceilings.
 *
 * @param {object} body - {x, y, w, h, vy}
 * @param {(tx: number, ty: number) => string} solidAt
 * @returns {{landed: boolean, ceiling: boolean, tiles: number[]}} - tiles: the tile columns hit by the head (for bumps)
 */
export function moveY(body, solidAt) {
  const before = body.y;
  body.y += body.vy;
  const box = boxOf(body);
  const cols = tileSpan(box.left, body.w);
  if (body.vy > 0) {
    const ty = Math.floor((box.bottom - EPS) / TILE);
    for (let tx = cols.first; tx <= cols.last; tx++) {
      const kind = solidAt(tx, ty);
      if (kind === "solid" || (kind === "oneway" && before <= ty * TILE + EPS)) {
        body.y = ty * TILE;
        return {landed: true, ceiling: false, tiles: []};
      }
    }
  } else if (body.vy < 0) {
    const ty = Math.floor(box.top / TILE);
    const tiles = [];
    for (let tx = cols.first; tx <= cols.last; tx++) if (solidAt(tx, ty) === "solid") tiles.push(tx);
    if (tiles.length) {
      body.y = (ty + 1) * TILE + body.h;
      return {landed: false, ceiling: true, tiles, ty};
    }
  }
  return {landed: false, ceiling: false, tiles: []};
}

/**
 * Query. Whether a body is standing on something solid or one-way right now (one pixel below its feet).
 *
 * @param {object} body
 * @param {(tx: number, ty: number) => string} solidAt
 * @returns {boolean}
 */
export function standingOnTiles(body, solidAt) {
  if (body.y % TILE > EPS && TILE - (body.y % TILE) > EPS) return false;  // feet are not on a tile boundary
  const box = boxOf(body);
  const ty = Math.round(body.y / TILE);
  const cols = tileSpan(box.left, body.w);
  for (let tx = cols.first; tx <= cols.last; tx++) if (solidAt(tx, ty) !== "none") return true;
  return false;
}

/**
 * Query. Whether any solid tile overlaps a box (used to test if a body fits somewhere, e.g. standing up from a duck).
 *
 * @param {{left: number, right: number, top: number, bottom: number}} box
 * @param {(tx: number, ty: number) => string} solidAt
 * @returns {boolean}
 */
export function boxHitsSolid(box, solidAt) {
  const cols = tileSpan(box.left, box.right - box.left);
  const rows = tileSpan(box.top, box.bottom - box.top);
  for (let ty = rows.first; ty <= rows.last; ty++) for (let tx = cols.first; tx <= cols.last; tx++) if (solidAt(tx, ty) === "solid") return true;
  return false;
}
