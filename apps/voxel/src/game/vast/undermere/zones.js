/**
 * Which part of Undermere a cell belongs to (for inspect lines and for the discovery log's "you walked into it" finds). Query only: it reads
 * the site's layout (draw.js layoutFor, memoized).
 */
import {d8, angleOf} from "../kit.js";
import {ISLAND, LAKE, SPINDLE, MOOT_R, NEWEL_AT, BALCONY_FRONT, BALCONY_DEPTH, STACKS_SIZE, CAVERN, COURT_SIZE, MEMORIAL_SIZE, FLOOR, sectorOf} from "./plan.js";
import {layoutFor} from "./draw.js";
import {toLocal} from "./island.js";
import {towerRows} from "./tower.js";

/** Blocks round the newel that count as the long stair; how far round the tower counts as the tower; under the island this far below the quay is the Heart (its stair and chamber). */
const STAIR_NEAR = 3, TOWER_NEAR = 8, HEART_UNDER = 2;

/** Pure function. Whether local (u, v) lies in the box u0..u1, v0..v1. @example inBox(1, 2, -1, 0, 1, 3) // true */
const inBox = (u, v, u0, v0, u1, v1) => u >= u0 && u <= u1 && v >= v0 && v <= v1;

/**
 * Query. Which part of a city a cell belongs to.
 *
 * @param {object} site @param {{x: number, y: number, z: number}} t
 * @returns {string|null} "gatehouse", "stair", "seal", "balcony", "heart", "moot", "spindle", "island", "lake", "tower", "skyglass", "court",
 *   "memorial", "lived" (Wenna's room), "stacks", "hall:<type>", "district:<n>" (n = plan.js DISTRICTS index), or null outside
 */
export function zoneOf(site, t) {
  const L = layoutFor(site), b = L.balcony, [bu, bv] = toLocal(b.rot, t.x - b.x, t.z - b.z), nv = NEWEL_AT - BALCONY_FRONT;
  if (Math.abs(bu) <= STAIR_NEAR && Math.abs(bv - nv) <= STAIR_NEAR) return t.y > site.surface - 2 ? "gatehouse" : "stair";
  if (Math.abs(t.y - b.y) <= 6 && bv > BALCONY_DEPTH && bv < nv - 1 && Math.abs(bu) <= 4) return "seal";
  if (Math.abs(t.y - b.y) <= 6 && bv >= -1 && bv <= BALCONY_DEPTH + 4 && Math.abs(bu) <= 8) return "balcony";
  const dx = t.x - site.x, dz = t.z - site.z, d = d8(dx, dz);
  if (d <= ISLAND && t.y < FLOOR - HEART_UNDER) return "heart";
  const tw = L.tower, [tu, tv] = toLocal(tw.rot, t.x - tw.x, t.z - tw.z);
  if (Math.max(Math.abs(tu), Math.abs(tv)) <= TOWER_NEAR) return t.y > towerRows(site, tw).floor - 1 ? "skyglass" : "tower";
  const c = L.court, [cu, cv] = toLocal(c.rot, t.x - c.x, t.z - c.z);
  if (inBox(cu, cv, -COURT_SIZE[0], 0, COURT_SIZE[0], COURT_SIZE[1])) return "court";
  const m = L.memorial, [mu, mv] = toLocal(m.rot, t.x - m.x, t.z - m.z);
  if (inBox(mu, mv, -MEMORIAL_SIZE[0], -1, MEMORIAL_SIZE[0], MEMORIAL_SIZE[1])) return "memorial";
  for (const h of L.halls) {
    if (t.x < h.rect[0] || t.x > h.rect[2] || t.z < h.rect[1] || t.z > h.rect[3]) continue;
    const [u, v] = toLocal(h.rot, t.x - h.x, t.z - h.z);
    if (h.type === "stacks") return u >= 6 && v >= STACKS_SIZE[1] - 7 ? "lived" : "stacks";
    if (v >= -1) return `hall:${h.type}`;
  }
  if (d <= SPINDLE + 1) return "spindle";
  if (d <= MOOT_R) return "moot";
  if (d <= ISLAND) return "island";
  if (d < LAKE) return "lake";
  return d <= CAVERN + 4 ? `district:${sectorOf(angleOf(dx, dz), site.theta0)}` : null;
}
