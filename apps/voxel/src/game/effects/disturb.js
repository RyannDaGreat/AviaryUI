/**
 * Disturbances: one small table of everything that moves through the air this frame (the player, creatures, vehicles, shots) plus the
 * short blasts. Light particles (leaves, petals, dust motes) ask it "which way does the air push me here?" and get a push (blocks per second
 * squared). Bodies register once per frame (`begin`, then `body`/`wash`), particles only read, so the cost is bodies + (reacting particles x bodies),
 * and a particle outside the box around all bodies costs four comparisons.
 *
 * Three kinds of push: a body moving through air pushes particles aside and drags them along (more when it is fast; a fast body reaches further,
 * which is also the slipstream of a plane); a rotor wash (helicopter) blows outward and down under the craft with a swirl; a blast blows radially for a moment.
 * A body that stands still pushes nothing, so particles settle again.
 */

/** Share of the body's speed (blocks per second) that counts as full push: a sprint (6.6) is about 80%, a car or plane saturates. */
const FULL_SPEED = 8;
/** Push (blocks/s^2) of a body at full speed right next to a particle, and the share of the body's own velocity it drags particles along with. */
const PUSH = 16, DRAG_ALONG = 0.7;
/** A body reaches this many blocks further per block per second of speed (a fast one throws particles further: the slipstream). */
const REACH_PER_SPEED = 0.25;
/** Upward share of the sideways push (a kicked leaf lifts a little). */
const LIFT = 0.35;
/** Rotor wash: outward push (blocks/s^2) at full throttle, the swirl share of it, the reach beyond the blade circle (times its radius), how far below the craft (blocks) it blows. */
const WASH_PUSH = 28, WASH_SWIRL = 0.6, WASH_REACH = 1.8, WASH_DEPTH = 16;
/** Blast: push (blocks/s^2) at the centre, the reach in radii of the blast, and how long it blows (seconds). */
const BLAST_PUSH = 140, BLAST_REACH = 3, BLAST_TIME = 0.3;
/** Floats per body in the table: x, y, z, reach, vx, vy, vz, gain. */
const STRIDE = 8;

/** Pure function. Smooth falloff: 1 at distance 0, 0 at `reach` and beyond. @example falloff(0, 4) // 1 @example falloff(2, 4) // 0.25 @example falloff(4, 4) // 0 */
export const falloff = (d, reach) => (d >= reach ? 0 : (1 - d / reach) ** 2);

export class Disturbances {
  constructor() {
    this.bodies = new Float64Array(STRIDE * 64); this.n = 0;
    this.washes = []; this.blasts = [];
    /** Box around all reach spheres: [minX, minY, minZ, maxX, maxY, maxZ]; a point outside it is never pushed. */
    this.box = [0, 0, 0, 0, 0, 0];
    this.active = false;
  }

  /** Command. Starts a frame: forgets last frame's bodies, ages the blasts. @param {number} dt - seconds */
  begin(dt) {
    this.n = 0; this.washes.length = 0;
    for (const b of this.blasts) b.t += dt;
    this.blasts = this.blasts.filter(b => b.t < BLAST_TIME);
    this.box.fill(0); this.active = false; this.boxed = false;
  }

  /** Command. Grows `box` to hold a sphere. */
  grow(x, y, z, r) {
    const k = this.box;
    if (!this.boxed) { k[0] = x - r; k[1] = y - r; k[2] = z - r; k[3] = x + r; k[4] = y + r; k[5] = z + r; this.boxed = true; }
    else { k[0] = Math.min(k[0], x - r); k[1] = Math.min(k[1], y - r); k[2] = Math.min(k[2], z - r); k[3] = Math.max(k[3], x + r); k[4] = Math.max(k[4], y + r); k[5] = Math.max(k[5], z + r); }
    this.active = true;
  }

  /**
   * Command. Registers a moving body for this frame.
   * @param {number} x @param {number} y @param {number} z - centre
   * @param {number} radius - blocks (half its width)
   * @param {number} vx @param {number} vy @param {number} vz - velocity, blocks per second
   * @param {number} [gain] - 1 for a person; more for a bulky thing
   */
  body(x, y, z, radius, vx, vy, vz, gain = 1) {
    const speed = Math.hypot(vx, vy, vz);
    if (speed < 0.05) return; // a body at rest pushes nothing
    const reach = radius + 0.9 + REACH_PER_SPEED * speed;
    if ((this.n + 1) * STRIDE > this.bodies.length) { const b = new Float64Array(this.bodies.length * 2); b.set(this.bodies); this.bodies = b; } // the table doubles when full
    this.bodies.set([x, y, z, reach, vx, vy, vz, gain], this.n * STRIDE); this.n++;
    this.grow(x, y, z, reach);
  }

  /** Command. Registers a rotor wash for this frame: a craft at (x, y, z) with blades of `radius` blocks and a throttle 0..1. */
  wash(x, y, z, radius, throttle) {
    this.washes.push({x, y, z, radius, throttle});
    const reach = radius * WASH_REACH;
    this.grow(x, y - WASH_DEPTH / 2, z, Math.max(reach, WASH_DEPTH / 2));
  }

  /** Command. A blast at a point: blows radially for BLAST_TIME seconds. */
  blast(x, y, z, radius) { this.blasts.push({x, y, z, radius, t: 0}); }

  /** Query. Whether a point can be pushed at all (inside the box, or a blast is blowing): the cheap test before `pushAt`. */
  covers(x, y, z) {
    if (this.blasts.length) return true;
    const k = this.box;
    return this.active && x > k[0] && x < k[3] && y > k[1] && y < k[4] && z > k[2] && z < k[5];
  }

  /**
   * Query. The push at a point, written into `out` (no allocation).
   * @param {number} x @param {number} y @param {number} z
   * @param {number[]} out - [ax, ay, az] blocks per second squared
   * @returns {number[]} out
   */
  pushAt(x, y, z, out) {
    let ax = 0, ay = 0, az = 0;
    const t = this.bodies;
    for (let i = 0; i < this.n; i++) {
      const o = i * STRIDE, dx = x - t[o], dy = y - t[o + 1], dz = z - t[o + 2], reach = t[o + 3];
      const d = Math.hypot(dx, dy, dz);
      if (d >= reach) continue;
      const vx = t[o + 4], vy = t[o + 5], vz = t[o + 6], speed = Math.hypot(vx, vy, vz);
      const f = falloff(d, reach), s = Math.min(1, speed / FULL_SPEED) * t[o + 7] * f;
      const inv = d > 1e-6 ? 1 / d : 0;
      ax += (dx * inv * PUSH + vx * DRAG_ALONG * 4) * s;
      ay += (dy * inv * PUSH + LIFT * PUSH + vy * DRAG_ALONG * 4) * s;
      az += (dz * inv * PUSH + vz * DRAG_ALONG * 4) * s;
    }
    for (const w of this.washes) {
      const dx = x - w.x, dz = z - w.z, below = w.y - y, h = Math.hypot(dx, dz), reach = w.radius * WASH_REACH;
      if (below < -1 || below > WASH_DEPTH || h >= reach + below * 0.25) continue;
      const f = falloff(h, reach + below * 0.25) * (1 - below / WASH_DEPTH) * w.throttle, inv = h > 1e-6 ? 1 / h : 0;
      ax += (dx * inv - dz * inv * WASH_SWIRL) * WASH_PUSH * f;
      az += (dz * inv + dx * inv * WASH_SWIRL) * WASH_PUSH * f;
      ay -= WASH_PUSH * 0.5 * f;
    }
    for (const b of this.blasts) {
      const dx = x - b.x, dy = y - b.y, dz = z - b.z, reach = b.radius * BLAST_REACH, d = Math.hypot(dx, dy, dz);
      if (d >= reach) continue;
      const s = (1 - d / reach) * (1 - b.t / BLAST_TIME) * BLAST_PUSH, inv = d > 1e-6 ? 1 / d : 0;
      ax += dx * inv * s; ay += dy * inv * s; az += dz * inv * s;
    }
    out[0] = ax; out[1] = ay; out[2] = az;
    return out;
  }
}

/** Frame time (seconds, smoothed) above which the reactive effects drop one level, and the factor below which they come back (hysteresis: no flicker at the edge). */
const SLOW = [1 / 30, 1 / 20], RECOVER = 0.8;

/**
 * Pure function. The level of the reactive effects (0 full, 1 player and vehicles only, 2 off) for a smoothed frame time, with the current level as memory.
 * The effects are decoration: on a slow machine they must be the first thing to go, never a reason for a slow frame.
 *
 * @param {number} frameSeconds - smoothed time per frame
 * @param {number} level - the current level
 * @returns {number}
 *
 * @example reactiveLevel(1 / 60, 0) // 0: a fast frame keeps everything
 * @example reactiveLevel(1 / 25, 0) // 1: slower than 30 fps drops the creatures and shots
 * @example reactiveLevel(1 / 15, 1) // 2: slower than 20 fps turns it off
 * @example reactiveLevel(1 / 28, 1) // 1: still above 30 fps * 0.8, so it stays down
 * @example reactiveLevel(1 / 60, 2) // 0: recovers
 */
export function reactiveLevel(frameSeconds, level) {
  let l = level;
  while (l < SLOW.length && frameSeconds > SLOW[l]) l++;
  while (l > 0 && frameSeconds < SLOW[l - 1] * RECOVER) l--;
  return l;
}
