/**
 * The least a jump can do in a heavy world. More gravity shortens a jump (height goes with v^2 / 2g), and in a heavy enough world the player could
 * not get up one block or over a gap any more. A take-off speed is raised just enough to keep the jump useful; the heavy pull still shows in a
 * shorter hang time, a faster fall and a harder landing. A world with normal or less gravity is never touched (the result is never under the base speed).
 */

/** Blocks a jump must clear at any gravity: one full block plus a margin, so a one block step is climbed with room to spare. */
export const MIN_CLEARANCE = 1.25;
/** Seconds a jump must stay in the air at any gravity: a sprint (6.6 blocks/s) then crosses a gap of 2 blocks with room to spare (measured by tests/jump_clearance.mjs). */
export const MIN_HANG = 0.34;

/**
 * Pure function. The take-off speed to use in a world with `scale` times the usual gravity: the base speed, or more if the base jump would clear
 * less than `MIN_CLEARANCE` blocks or hang less than `MIN_HANG` seconds. Only what the same creature could do at normal gravity is asked of it:
 * a jump that clears 0.9 blocks at normal gravity is held to 0.9 (a short-legged mount is not made into a high jumper). No upper limit: the
 * required speed grows with the gravity (sqrt(2 g h) for the height, g t / 2 for the hang).
 *
 * @param {number} speed - take-off speed at the base gravity (blocks per second)
 * @param {number} gravity - the base gravity of this body (blocks per second squared)
 * @param {number} scale - the world's gravity as a share of the usual (terrain.gravityScale)
 * @returns {number} take-off speed (blocks per second), never under `speed`
 *
 * @example takeoffSpeed(9.6, 30, 1)   // 9.6: normal gravity, unchanged
 * @example takeoffSpeed(9.6, 30, 0.3) // 9.6: the Moon, unchanged
 * @example takeoffSpeed(9.6, 30, 1.6) // 10.95: Titan, a jump of 1.25 blocks (it would be 0.96)
 * @example takeoffSpeed(7, 26, 1.6)   // 8.85: a mount that clears 0.94 blocks at normal gravity is held to 0.94, not to 1.25
 */
export function takeoffSpeed(speed, gravity, scale) {
  const g = gravity * scale;
  const usualHeight = speed * speed / (2 * gravity), usualHang = 2 * speed / gravity;
  const height = Math.min(usualHeight, MIN_CLEARANCE), hang = Math.min(usualHang, MIN_HANG);
  return Math.max(speed, Math.sqrt(2 * g * height), g * hang / 2);
}
