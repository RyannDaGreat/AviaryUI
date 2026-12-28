/**
 * Straight-ish tunnels between two points and lookup of the nearest known cave points, used to join rooms and biome zones to the cave network.
 */
import {carveDisk, unit, DEFAULT_ROOF} from "./grid.js";

const WOBBLE_STEP = 0.06;  // noise frequency along a tunnel
const TUNNEL_FLOOR_MARGIN = 8;  // tunnels never cut the bottom rows of the world
const MID_TUNNEL_BULGE = 4;  // t * (1 - t) * this = 1 at the middle: the wobble is zero at both ends so the tunnel hits its targets

/**
 * Command. Carve a tunnel of radius `r` from (x0, y0) to (x1, y1), bending sideways by up to `wobble` tiles. Returns the length in steps.
 * @param {(x: number, y: number) => number} noise a noise function (e.g. ctx.noiseFor("tunnels"))
 */
export function carveTunnel(ctx, noise, x0, y0, x1, y1, r, wobble = 5, roof = DEFAULT_ROOF, maxY = ctx.H - TUNNEL_FLOOR_MARGIN) {
  const dist = Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0)), steps = Math.ceil(dist);
  const [ux, uy] = unit(x1 - x0, y1 - y0);
  for (let s = 0; s <= steps; s++) {
    const t = s / Math.max(1, steps), bend = noise(s * WOBBLE_STEP, x0 * 0.01 + y0 * 0.02) * wobble * MID_TUNNEL_BULGE * t * (1 - t);
    carveDisk(ctx, x0 + ux * dist * t - uy * bend, y0 + uy * dist * t + ux * bend, r, roof, maxY);
  }
  return steps;
}

/**
 * Query. The `k` cave points nearest to (x, y) that lie outside the rectangle {x0, y0, x1, y1}, nearest first.
 * @returns {number[][]} [x, y, radius] triples
 */
export function nearestCavePoints(ctx, x, y, rect, k) {
  const out = ctx.cavePoints.filter(p => p[0] < rect.x0 || p[0] > rect.x1 || p[1] < rect.y0 || p[1] > rect.y1);
  out.sort((a, b) => (a[0] - x) * (a[0] - x) + (a[1] - y) * (a[1] - y) - ((b[0] - x) * (b[0] - x) + (b[1] - y) * (b[1] - y)));
  return out.slice(0, k);
}

/** Command. Join the point (x, y) to the `k` nearest outside cave points with tunnels of radius r. */
export function connectToCaves(ctx, noise, x, y, rect, k, r) {
  for (const [px, py] of nearestCavePoints(ctx, x, y, rect, k)) carveTunnel(ctx, noise, x, y, px, py, r);
}
