/** First-person walking. The player is a camera that follows the ground; it never collides with tiles (it pushes them on purpose). */
import {PLAYER} from "./constants.js";

const STEP_UP = 0.55;  // tallest step walked up without a jump
const FALL_GRAVITY = 30;
const LOOK_SPEED = 0.0024;  // radians per pixel of mouse movement
const PITCH_LIMIT = Math.PI / 2 - 0.05;  // looking straight up or down flips the camera over
const SPAWN_BACK = 6;  // spawn this far behind the layout's centre line

/**
 * Pure function. Unit move direction on the ground for held keys and a yaw (0 faces +Z).
 *
 * @param {Set<string>} keys - lower-case key codes held: "w", "a", "s", "d"
 * @returns {[number, number]} [dx, dz], length 1 or 0
 *
 * @example moveVector(new Set(["w"]), 0) // [0, 1]
 * @example moveVector(new Set(["d"]), 0) // [-1, 0]
 */
export function moveVector(keys, yaw) {
  const [forward, right] = [(keys.has("w") ? 1 : 0) - (keys.has("s") ? 1 : 0), (keys.has("d") ? 1 : 0) - (keys.has("a") ? 1 : 0)];
  if (!forward && !right) return [0, 0];
  const [fx, fz, rx, rz] = [Math.sin(yaw), Math.cos(yaw), -Math.cos(yaw), Math.sin(yaw)];  // right = forward x up
  const [dx, dz] = [fx * forward + rx * right, fz * forward + rz * right], length = Math.hypot(dx, dz);
  return [dx / length, dz / length];
}

export class Player {
  /** Command. Stands at (x, z) looking along `yaw`. */
  constructor(x = 0, z = -SPAWN_BACK, yaw = 0) {
    Object.assign(this, {x, z, y: 0, yaw, pitch: -0.15, vy: 0});
    this.keys = new Set();
  }

  /** Command. Turns by a mouse movement in pixels. */
  look(dx, dy) {
    this.yaw -= dx * LOOK_SPEED;
    this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.pitch - dy * LOOK_SPEED));
  }

  /**
   * Command. Walks for dt seconds. A step taller than STEP_UP blocks the move (a wall), a lower one is walked up.
   *
   * @param {number} dt
   * @param {(x: number, y: number, z: number) => number} groundAt - surface height straight below (x, y, z); returns y itself when inside a solid
   */
  update(dt, groundAt) {
    const speed = this.keys.has("shift") ? PLAYER.sprint : PLAYER.walk, [dx, dz] = moveVector(this.keys, this.yaw);
    for (const [mx, mz] of [[dx, dz], [dx, 0], [0, dz]]) {
      if (!mx && !mz) continue;
      const [nx, nz] = [this.x + mx * speed * dt, this.z + mz * speed * dt], top = this.y + STEP_UP;
      if (groundAt(nx, top, nz) < top - 1e-4) { this.x = nx; this.z = nz; break; }
    }
    const ground = groundAt(this.x, this.y + STEP_UP, this.z);
    this.vy -= FALL_GRAVITY * dt;
    this.y += this.vy * dt;
    if (this.y <= ground) { this.y = ground; this.vy = 0; }
  }

  /** Query. The camera pose: eye position, yaw and pitch. */
  get pose() { return {x: this.x, y: this.y + PLAYER.eye, z: this.z, yaw: this.yaw, pitch: this.pitch}; }

  /** Query. Unit vector the player looks along. */
  get direction() {
    const c = Math.cos(this.pitch);
    return [Math.sin(this.yaw) * c, Math.sin(this.pitch), Math.cos(this.yaw) * c];
  }
}
