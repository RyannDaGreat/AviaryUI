/**
 * Particles: small coloured squares (and glows) with velocity, gravity and fade. Structure-of-arrays for speed; no allocation per particle.
 * DOM-free (the renderer draws them through `draw(batch)`).
 */
import {parseColor} from "../art/pixel.js";

const CAPACITY = 6000;  // typed-array size: a fixed pool; when full, the oldest slot is reused
const STRIDE = 14;  // x y vx vy life maxLife size grav drag r g b a flags(add|glow) shrink

export class Particles {
  constructor() {
    this.d = new Float32Array(CAPACITY * STRIDE);
    this.alive = new Uint8Array(CAPACITY);
    this.cursor = 0;
    this.count = 0;
  }

  /**
   * Command. Emit one particle.
   *
   * @param {{x: number, y: number, vx?: number, vy?: number, life?: number, size?: number, grav?: number, drag?: number, color?: string|number[], add?: boolean, glow?: boolean, shrink?: boolean}} p
   *   x, y world px; vx, vy px/s; life seconds; size px; grav px/s^2; drag per second 0..1; color "#rrggbb" or [r, g, b, a]; add additive blend; glow draws a soft glow sprite; shrink size falls to zero
   */
  emit(p) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % CAPACITY;
    if (!this.alive[i]) this.count++;
    this.alive[i] = 1;
    const [r, g, b, a] = parseColor(p.color ?? "#ffffff");
    const o = i * STRIDE, d = this.d, life = p.life ?? 0.6;
    d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.vx ?? 0; d[o + 3] = p.vy ?? 0; d[o + 4] = life; d[o + 5] = life; d[o + 6] = p.size ?? 2;
    d[o + 7] = p.grav ?? 0; d[o + 8] = p.drag ?? 0; d[o + 9] = r / 255; d[o + 10] = g / 255; d[o + 11] = b / 255; d[o + 12] = a / 255;
    d[o + 13] = (p.add ? 1 : 0) + (p.glow ? 2 : 0) + (p.shrink ? 4 : 0);
  }

  /** Command. Emit a burst of n particles from a point with random directions. `speed` px/s, `spread` radians around `angle` (default a full circle). */
  burst(x, y, n, o = {}) {
    const speed = o.speed ?? 80, spread = o.spread ?? Math.PI * 2, angle = o.angle ?? 0;
    for (let k = 0; k < n; k++) {
      const a = angle + (Math.random() - 0.5) * spread, s = speed * (0.4 + Math.random() * 0.6);
      const colors = o.colors;
      this.emit({x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (o.lift ?? 0), life: (o.life ?? 0.6) * (0.6 + Math.random() * 0.8), size: o.size ?? 2, grav: o.grav ?? 0, drag: o.drag ?? 0,
        color: colors ? colors[(Math.random() * colors.length) | 0] : o.color ?? "#ffffff", add: o.add, glow: o.glow, shrink: o.shrink ?? true});
    }
  }

  /** Command. Advance all particles by dt seconds. */
  update(dt) {
    const d = this.d;
    let n = 0;
    for (let i = 0; i < CAPACITY; i++) {
      if (!this.alive[i]) continue;
      const o = i * STRIDE;
      d[o + 4] -= dt;
      if (d[o + 4] <= 0) { this.alive[i] = 0; continue; }
      d[o + 3] += d[o + 7] * dt;
      const drag = Math.max(0, 1 - d[o + 8] * dt);
      d[o + 2] *= drag; d[o + 3] *= drag;
      d[o] += d[o + 2] * dt; d[o + 1] += d[o + 3] * dt;
      n++;
    }
    this.count = n;
  }

  /** Command. Queue every live particle on a sprite batch. */
  draw(batch) {
    const d = this.d;
    for (let i = 0; i < CAPACITY; i++) {
      if (!this.alive[i]) continue;
      const o = i * STRIDE, flags = d[o + 13], t = d[o + 4] / d[o + 5];
      const size = d[o + 6] * (flags & 4 ? t : 1), alpha = d[o + 12] * Math.min(1, t * 2.5);
      const color = [d[o + 9], d[o + 10], d[o + 11], alpha];
      if (flags & 2) batch.glow(d[o], d[o + 1], size * 3, color);
      else batch.rect(d[o] - size / 2, d[o + 1] - size / 2, size, size, color, {add: !!(flags & 1), emit: !!(flags & 1)});
    }
  }
}
