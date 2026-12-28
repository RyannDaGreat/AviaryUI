/**
 * Coloured light that floods from light sources and the sky. DOM-free.
 *
 * A LightField covers one rectangle of tiles (the view plus a margin). Each update seeds the grid with the sky light (cells above the
 * first blocking tile or wall of their column), tile / wall / liquid emitters and dynamic lights, then spreads it with sweeps that lose light
 * at every step by the transmittance of the cell entered (air 0.92, wall-backed air 0.88, water 0.82, solid block 0.58).
 * The output is an RGBA8 image: r, g, b the light, a = 255 where the cell sees the sky directly.
 */
import {TILES, WALLS, LIQUIDS} from "../data/tiles.js";
import {smoothstep, lerp} from "../rng.js";
import {isSolidTile} from "../data/tiles.js";

export const LIGHT_MARGIN = 14;  // tiles beyond the view that still lend light into it (a torch's reach)
const AIR = 0.92, WALL_AIR = 0.88, WATER = 0.82, SOLID = 0.58;  // transmittance per step by cell kind
const DIAGONAL = Math.SQRT2;  // a diagonal step loses transmittance^sqrt(2)
const CUTOFF = 0.012;  // light below this is zero (keeps flooding bounded)
const SWEEP_ROUNDS = 2;  // forward + backward sweeps; two rounds carry light around corners

const EMIT_TILE = TILES.map(t => t.light ?? null);
const EMIT_WALL = WALLS.map(w => w.light ?? null);
const EMIT_LIQ = LIQUIDS.map(l => (l ? l.light : null));
const SOLID_TILE = TILES.map((t, id) => isSolidTile(id, 0));  // a door tile blocks light only while closed in the world's frame byte; the table uses the closed state

/** Day length in real seconds (a full 24 game hours). */
export const DAY_SECONDS = 1200;

const SKY_KEYS = [  // [hour, r, g, b]: the light the sky gives a cell that sees it
  [0, 0.13, 0.17, 0.32], [4.5, 0.15, 0.19, 0.34], [5.5, 0.85, 0.55, 0.4], [7, 1, 0.97, 0.9], [12, 1, 1, 1], [17, 1, 0.97, 0.9], [18.5, 1, 0.6, 0.38],
  [19.5, 0.2, 0.2, 0.36], [24, 0.13, 0.17, 0.32],
];

/**
 * Pure function. Sky light colour at a game hour (0..24).
 *
 * @param {number} hour
 * @returns {number[]} [r, g, b] in 0..1
 *
 * @example skyLight(12) // [1, 1, 1]
 * @example skyLight(0) // [0.13, 0.17, 0.32] (moonlight)
 */
export function skyLight(hour) {
  const h = ((hour % 24) + 24) % 24;
  for (let i = 0; i < SKY_KEYS.length - 1; i++) {
    const a = SKY_KEYS[i], b = SKY_KEYS[i + 1];
    if (h >= a[0] && h <= b[0]) {
      const t = smoothstep(a[0], b[0], h);
      return [lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)];
    }
  }
  return [1, 1, 1];
}

/** Pure function. Daylight amount 0..1 (0 deep night, 1 midday) from the hour. @example daylight(12) // 1 */
export function daylight(hour) {
  const [r, g, b] = skyLight(hour);
  return Math.min(1, Math.max(0, (r + g + b) / 3 - 0.15) / 0.8);
}

export class LightField {
  constructor() {
    this.width = 0;
    this.height = 0;
    this.x0 = 0;
    this.y0 = 0;
    this.rgba = new Uint8Array(0);
    this.buf = new Float32Array(0);
    this.att = new Float32Array(0);
  }

  /**
   * Command. Recompute the field for the tile rectangle [x0, x1] x [y0, y1] (inclusive, already including the margin).
   *
   * @param {import("./world.js").World} world
   * @param {{x0: number, y0: number, x1: number, y1: number}} rect
   * @param {{sky: number[], lights?: {x: number, y: number, r: number, g: number, b: number}[], boost?: number}} env
   *   sky: [r, g, b] 0..1 (from skyLight); lights: dynamic point lights in tile coordinates (cells); boost: minimum ambient added everywhere (night vision)
   */
  update(world, rect, env) {
    const x0 = Math.max(0, rect.x0), y0 = Math.max(0, rect.y0);
    const x1 = Math.min(world.width - 1, rect.x1), y1 = Math.min(world.height - 1, rect.y1);
    const gw = x1 - x0 + 1, gh = y1 - y0 + 1, n = gw * gh;
    if (n > this.buf.length / 3) { this.buf = new Float32Array(n * 3); this.att = new Float32Array(n * 2); this.rgba = new Uint8Array(n * 4); }
    this.width = gw; this.height = gh; this.x0 = x0; this.y0 = y0;
    const L = this.buf, A = this.att, [sr, sg, sb] = env.sky;
    const rgba = this.rgba;
    // seed + transmittance
    for (let gy = 0; gy < gh; gy++) {
      const y = y0 + gy;
      for (let gx = 0; gx < gw; gx++) {
        const x = x0 + gx, wi = y * world.width + x, g = gy * gw + gx, id = world.tile[wi];
        let r = 0, gg = 0, b = 0, t;
        if (SOLID_TILE[id]) t = SOLID;
        else if (world.liq[wi] > 0 && world.liqType[wi] === 1) t = WATER;
        else if (world.wall[wi] !== 0) t = WALL_AIR;
        else t = AIR;
        const sky = y < world.skyTop[x];
        if (sky) { r = sr; gg = sg; b = sb; }
        const et = EMIT_TILE[id];
        if (et) { r = Math.max(r, et[0]); gg = Math.max(gg, et[1]); b = Math.max(b, et[2]); }
        const ew = world.wall[wi] ? EMIT_WALL[world.wall[wi]] : null;
        if (ew) { r = Math.max(r, ew[0]); gg = Math.max(gg, ew[1]); b = Math.max(b, ew[2]); }
        if (world.liq[wi] > 0) {
          const el = EMIT_LIQ[world.liqType[wi]];
          if (el) { r = Math.max(r, el[0]); gg = Math.max(gg, el[1]); b = Math.max(b, el[2]); }
        }
        L[g * 3] = r; L[g * 3 + 1] = gg; L[g * 3 + 2] = b;
        A[g * 2] = t; A[g * 2 + 1] = t ** DIAGONAL;
        rgba[g * 4 + 3] = sky ? 255 : 0;
      }
    }
    for (const l of env.lights ?? []) {
      const gx = Math.floor(l.x) - x0, gy = Math.floor(l.y) - y0;
      if (gx < 0 || gy < 0 || gx >= gw || gy >= gh) continue;
      const g = gy * gw + gx;
      L[g * 3] = Math.max(L[g * 3], l.r); L[g * 3 + 1] = Math.max(L[g * 3 + 1], l.g); L[g * 3 + 2] = Math.max(L[g * 3 + 2], l.b);
    }
    for (let round = 0; round < SWEEP_ROUNDS; round++) { this.sweep(gw, gh, 1); this.sweep(gw, gh, -1); }
    const boost = env.boost ?? 0;
    for (let g = 0; g < n; g++) {
      rgba[g * 4] = Math.min(255, (L[g * 3] + boost) * 255);
      rgba[g * 4 + 1] = Math.min(255, (L[g * 3 + 1] + boost) * 255);
      rgba[g * 4 + 2] = Math.min(255, (L[g * 3 + 2] + boost) * 255);
    }
  }

  /** Command. One sweep over the grid: dir 1 goes top-left to bottom-right pulling from W, NW, N, NE; dir -1 the reverse pulling from E, SE, S, SW. */
  sweep(gw, gh, dir) {
    const L = this.buf, A = this.att;
    const yStart = dir > 0 ? 0 : gh - 1, yEnd = dir > 0 ? gh : -1, xStart = dir > 0 ? 0 : gw - 1, xEnd = dir > 0 ? gw : -1;
    for (let y = yStart; y !== yEnd; y += dir) {
      for (let x = xStart; x !== xEnd; x += dir) {
        const g = y * gw + x, a = A[g * 2], ad = A[g * 2 + 1];
        let r = L[g * 3], gg = L[g * 3 + 1], b = L[g * 3 + 2];
        for (let k = 0; k < 4; k++) {
          // neighbours behind in sweep order: (-dir, 0), (0, -dir), (-dir, -dir), (+dir, -dir)
          const nx = k === 0 ? x - dir : k === 1 ? x : k === 2 ? x - dir : x + dir;
          const ny = k === 0 ? y : y - dir;
          if (nx < 0 || nx >= gw || ny < 0 || ny >= gh) continue;
          const ni = (ny * gw + nx) * 3, f = k < 2 ? a : ad;
          const nr = L[ni] * f, ng = L[ni + 1] * f, nb = L[ni + 2] * f;
          if (nr > r) r = nr;
          if (ng > gg) gg = ng;
          if (nb > b) b = nb;
        }
        if (r < CUTOFF) r = 0;
        if (gg < CUTOFF) gg = 0;
        if (b < CUTOFF) b = 0;
        L[g * 3] = r; L[g * 3 + 1] = gg; L[g * 3 + 2] = b;
      }
    }
  }

  /** Query. Light [r, g, b] (0..1) at a tile, or [0, 0, 0] outside the field. */
  at(x, y) {
    const gx = x - this.x0, gy = y - this.y0;
    if (gx < 0 || gy < 0 || gx >= this.width || gy >= this.height) return [0, 0, 0];
    const i = (gy * this.width + gx) * 4;
    return [this.rgba[i] / 255, this.rgba[i + 1] / 255, this.rgba[i + 2] / 255];
  }

  /** Query. Brightness 0..1 (the brightest channel) at a tile. */
  brightness(x, y) {
    const [r, g, b] = this.at(x, y);
    return Math.max(r, g, b);
  }
}
