/**
 * Flight maths shared by the live game and the AI's look-ahead.
 */
import {GRAVITY, VMAX, TANK_R, RUBBER_KEEP, RUBBER_LIFT, RUBBER_MAX_BOUNCES} from "./consts.js";
import {RUBBER, material} from "./terrain.js";

/**
 * Pure function. Launch velocity for an angle (degrees, 0 = right, 90 = up) and power (0-100).
 *
 * @returns {{vx:number, vy:number}} vy is negative when aiming up (screen coordinates)
 *
 * @example launchVelocity(45, 100) // {vx: 452.5, vy: -452.5}
 * @example launchVelocity(90, 50) // {vx: ~0, vy: -320}
 */
export function launchVelocity(angle, power) {
  const a = angle * Math.PI / 180, v = power / 100 * VMAX;
  return {vx: Math.cos(a) * v, vy: -Math.sin(a) * v};
}

/**
 * Pure function. Earliest fraction t in [0, 1] where the segment (x0,y0)-(x1,y1) enters a circle, or null.
 *
 * @example segmentCircle(0, 0, 10, 0, 5, 0, 2) // 0.3
 * @example segmentCircle(0, 0, 10, 0, 5, 9, 2) // null
 */
export function segmentCircle(x0, y0, x1, y1, cx, cy, r) {
  const dx = x1 - x0, dy = y1 - y0, fx = x0 - cx, fy = y0 - cy;
  const a = dx * dx + dy * dy, c = fx * fx + fy * fy - r * r;
  if (c <= 0) return 0;
  if (a === 0) return null;
  const b = 2 * (fx * dx + fy * dy), disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t >= 0 && t <= 1 ? t : null;
}

/**
 * Query. Flies a point projectile with the game's rules (gravity, wind, drag) until it touches ground, a tank, or leaves
 * the world. Changes nothing. The AI uses it to look ahead; the live engine integrates the same way.
 *
 * @param {object} g - the Game (reads terrain, tanks, wind)
 * @param {number} x
 * @param {number} y
 * @param {number} vx
 * @param {number} vy
 * @param {{windMul?:number, gravMul?:number, drag?:number, wind?:number, skip?:number, step?:number, maxT?:number, ignoreTanks?:boolean}} [o]
 *   `wind` replaces the game's wind (the AI's belief about it); `skip` is a tank index that is not a target.
 * @returns {{x:number, y:number, t:number, kind:"terrain"|"tank"|"out", tank?:object, apexY:number, apexX:number}}
 */
export function probe(g, x, y, vx, vy, o = {}) {
  const windMul = o.windMul ?? 1, gravMul = o.gravMul ?? 1, drag = o.drag ?? 0, h = o.step ?? 1 / 60, maxT = o.maxT ?? 9;
  const wind = o.wind ?? g.wind, tr = g.terrain;
  let t = 0, apexY = y, apexX = x, bounces = 0;
  while (t < maxT) {
    vy += GRAVITY * gravMul * h; vx += wind * windMul * h;
    if (drag) { const k = Math.max(0, 1 - drag * h); vx *= k; vy *= k; }
    const nx = x + vx * h, ny = y + vy * h;
    const hit = tr.rayHit(x, y, nx, ny);
    let tankHit = null, tankT = 2;
    if (!o.ignoreTanks) for (const tank of g.tanks) {
      if (!tank.alive || tank.index === o.skip) continue;
      const f = segmentCircle(x, y, nx, ny, tank.x, tank.cy, TANK_R);
      if (f !== null && f < tankT) { tankT = f; tankHit = tank; }
    }
    if (tankHit && (!hit || tankT <= hit.t)) return {x: x + (nx - x) * tankT, y: y + (ny - y) * tankT, t, kind: "tank", tank: tankHit, apexX, apexY};
    if (hit && material(tr.get(Math.floor(hit.x), Math.floor(hit.y))) === RUBBER && bounces < RUBBER_MAX_BOUNCES) {  // rubber ground: the live game reflects the shell, so the look-ahead does too
      const n = tr.normalAt(hit.x, hit.y), d = vx * n.x + vy * n.y; bounces++;
      vx = (vx - 2 * d * n.x) * RUBBER_KEEP; vy = (vy - 2 * d * n.y) * RUBBER_KEEP; x = hit.x + n.x * RUBBER_LIFT; y = hit.y + n.y * RUBBER_LIFT; t += h;
      continue;
    }
    if (hit) { const back = Math.max(0, hit.t - 1 / Math.max(1, Math.hypot(nx - x, ny - y))); return {x: x + (nx - x) * back, y: y + (ny - y) * back, t, kind: "terrain", apexX, apexY}; }
    x = nx; y = ny; t += h;
    if (y < apexY) { apexY = y; apexX = x; }
    if (x < -300 || x > tr.w + 300 || y > tr.h + 300) return {x, y, t, kind: "out", apexX, apexY};
  }
  return {x, y, t, kind: "out", apexX, apexY};
}
