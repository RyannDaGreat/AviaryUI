/**
 * Camera modes: first person, third person behind the player, third person in front looking back.
 * The third-person camera is pulled back along the view line and stops before it reaches a solid block, so it is never inside a wall.
 */

/** The camera modes in the order F5 (or V) cycles them. `id` is what the settings store. */
export const CAMERA_MODES = [
  {id: 0, key: "first", label: "First person"},
  {id: 1, key: "behind", label: "Third person, behind"},
  {id: 2, key: "front", label: "Third person, front"},
];

/** How far behind (or in front of) the eye the third-person camera sits when nothing is in the way, in blocks. */
export const CAMERA_DISTANCE = 4;
/** Step (blocks) along the view line when looking for a wall: a block is 1, so no wall is skipped. */
const MARCH_STEP = 0.1;
/** Clearance (blocks) kept between the camera and a wall; a smaller one is used when the eye itself is that close to a wall (the camera never starts inside one). */
const WALL_CLEARANCE = 0.25, TIGHT_CLEARANCE = 0.05;
/** How fast the camera returns to full distance after a wall let go of it (1 / seconds). Moving in is instant, so a wall never cuts through the view. */
const CAMERA_RETURN_RATE = 6;

/**
 * Pure function. The next camera mode.
 *
 * @param {number} mode - 0 first person, 1 behind, 2 front
 * @returns {number}
 *
 * @example nextCameraMode(0) // 1
 * @example nextCameraMode(2) // 0
 */
export const nextCameraMode = mode => (mode + 1) % CAMERA_MODES.length;

/**
 * Pure function. Where the third-person camera looks from, before walls are considered.
 *
 * @param {number} mode - 1 behind, 2 front
 * @param {number} yaw - radians, 0 looks toward -z
 * @param {number} pitch - radians, positive looks up
 * @returns {{away: number[], yaw: number, pitch: number}} `away` is the unit vector from the eye to the camera; yaw and pitch are the camera's own
 *
 * @example thirdPersonView(1, 0, 0) // {away: [0, -0, 1], yaw: 0, pitch: 0}: behind a player who looks toward -z, the camera sits at +z
 * @example thirdPersonView(2, 0, 0.3).pitch // -0.3: in front, it looks back and down at the face
 */
export function thirdPersonView(mode, yaw, pitch) {
  const look = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
  if (mode === 2) return {away: look, yaw: yaw + Math.PI, pitch: -pitch};
  return {away: look.map(c => -c), yaw, pitch};
}

/**
 * Pure function. How far along a line the camera can go from the eye before a wall (zero when the eye is boxed in).
 *
 * @param {(point: number[], radius: number) => boolean} blockedAt - whether a ball of that radius at a point touches a solid block
 * @param {number[]} eye - [x, y, z]
 * @param {number[]} away - unit direction from the eye
 * @param {number} wanted - the distance asked for, blocks
 * @returns {number} distance in blocks, 0..wanted
 *
 * @example clearDistance(() => false, [0, 0, 0], [0, 0, 1], 4) // 4: open air
 * @example clearDistance(p => p[2] > 2, [0, 0, 0], [0, 0, 1], 4) // 1.9: a wall at z = 2 stops the camera a little short of it (the test here ignores the ball radius)
 */
export function clearDistance(blockedAt, eye, away, wanted) {
  const radius = blockedAt(eye, WALL_CLEARANCE) ? TIGHT_CLEARANCE : WALL_CLEARANCE;
  let best = 0;
  for (let t = MARCH_STEP; t <= wanted + 1e-9; t += MARCH_STEP) {
    if (blockedAt([eye[0] + away[0] * t, eye[1] + away[1] * t, eye[2] + away[2] * t], radius)) return best;
    best = Math.min(t, wanted);
  }
  return best;
}

/**
 * Pure function. Moves the shown camera distance toward the clear distance: in at once (a wall must never cut through the view), out smoothly.
 *
 * @param {number} shown - the distance used last frame
 * @param {number} clear - the distance the walls allow now
 * @param {number} dt - seconds
 * @returns {number}
 *
 * @example easeDistance(4, 1, 0.016) // 1: a wall moves the camera in at once
 * @example easeDistance(1, 4, 0.1) // about 2.1: it comes back out smoothly
 */
export const easeDistance = (shown, clear, dt) => clear <= shown ? clear : shown + (clear - shown) * Math.min(1, CAMERA_RETURN_RATE * dt);
