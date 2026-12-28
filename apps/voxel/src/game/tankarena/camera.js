/**
 * The Tank Arena's camera: it orbits your tank while you aim (the mouse turns it and the turret follows), watches a bot's turret while it
 * aims, chases a shell in flight, holds on the blast, then eases back. Every move is smoothed in world space, so the camera never jumps.
 */
import {aimDir} from "./ballistics.js";

/** Seconds a mode change takes to blend in (the follow rate rises from SLOW to FAST over it), and the follow rates (1/s). */
const BLEND_SECONDS = 0.9, SLOW = 2.5, FAST = 28;
/** Blocks the orbit keeps between the camera and the ground in its way (it moves in, never through). */
const WALL_GAP = 0.6;

/**
 * Pure function. The yaw and pitch that look from one point to another (yaw 0 looks toward -z).
 * @example lookAngles([0, 0, 0], [0, 0, -5]) // {yaw: 0, pitch: 0}
 * @example Math.round(lookAngles([0, 0, 0], [0, 5, -5]).pitch * 100) / 100 // 0.79
 */
export function lookAngles(from, to) {
  const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2];
  return {yaw: Math.atan2(-dx, -dz) + 0, pitch: Math.atan2(dy, Math.hypot(dx, dz))};
}

/**
 * Pure function. Exponential approach of a vector toward a target at `rate` per second.
 * @example ease([0, 0, 0], [10, 0, 0], 1e9, 1) // [10, 0, 0]
 */
export const ease = (v, to, rate, dt) => { const k = 1 - Math.exp(-rate * dt); return v.map((c, i) => c + (to[i] - c) * k); };

/**
 * Query. An orbit point round `focus` looking along (yaw, pitch) from `dist` back, pulled in short of solid ground.
 *
 * @param {(x: number, y: number, z: number) => boolean} solid
 * @returns {{pos: number[], look: number[]}}
 */
export function orbit(focus, yaw, pitch, dist, solid) {
  const d = aimDir(yaw, pitch);
  let reach = dist;
  for (let t = 1; t <= dist; t += 0.5) if (solid(focus[0] - d[0] * t, focus[1] - d[1] * t, focus[2] - d[2] * t)) { reach = Math.max(1, t - WALL_GAP); break; }
  return {pos: focus.map((c, i) => c - d[i] * reach), look: focus.map((c, i) => c + d[i] * 4)};
}

export class ArenaCamera {
  constructor() { this.pos = null; this.look = null; this.mode = null; this.since = 0; }

  /**
   * Command. Moves the camera toward what the current mode wants. Returns the view {position, yaw, pitch}.
   *
   * @param {number} dt
   * @param {{mode: string, pos: number[], look: number[], snap?: boolean}} want - mode: a name; a new name starts a blend
   */
  update(dt, want) {
    if (want.mode !== this.mode) { this.mode = want.mode; this.since = 0; }
    this.since += dt;
    if (!this.pos || want.snap) { this.pos = [...want.pos]; this.look = [...want.look]; }
    const rate = SLOW + (FAST - SLOW) * Math.min(1, this.since / BLEND_SECONDS) ** 2, held = want.rate ?? rate;
    this.pos = ease(this.pos, want.pos, held, dt); this.look = ease(this.look, want.look, held, dt);
    return {position: [...this.pos], ...lookAngles(this.pos, this.look)};
  }

  /** Command. Forgets the camera (the next update starts where it is asked to). */
  reset() { this.pos = null; this.look = null; this.mode = null; }
}
