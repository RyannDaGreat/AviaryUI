/**
 * The geometry of the locator (locate/index.js): where a target stands on the screen and how far and which way it is. Pure functions; no DOM, no three.js.
 * The world's axes: -z is north, +x is east, y is up. Yaw 0 looks toward -z and increasing yaw turns left (camera.js).
 */

/** A rise or drop of at least this many blocks between you and the target is called "up" or "down" (less is a hill or a flight of steps). */
export const HEIGHT_HINT = 8;
/** The target counts as reached when you stand within this many blocks of it on the ground plane (a house, a tower or a station is bigger than this, so you are at it). */
export const ARRIVE_RADIUS = 14;
/** ... and within this many blocks of its height (so a mine entrance far above or below a cave floor is not "reached" from the wrong level). */
export const ARRIVE_HEIGHT = 24;

/**
 * Pure function. The compass arrow angle of a target for the HUD pill: radians, 0 straight ahead, positive turns the arrow to the LEFT (the same sign as the Compass item's
 * `pointerInfo`, which the HUD rotates by `-bearing`).
 *
 * @param {number} yaw - where the player looks (radians, 0 looks toward -z)
 * @param {number} dx - east is positive @param {number} dz - south is positive
 * @returns {number}
 *
 * @example bearingOf(0, 0, -10) // 0
 * @example bearingOf(0, 10, 0) // -1.5707963267948966
 * @example bearingOf(Math.PI / 2, 0, -10) // -1.5707963267948966
 */
export const bearingOf = (yaw, dx, dz) => Math.atan2(-dx, -dz) - yaw;

/**
 * Pure function. "up", "down" or "" for a height difference.
 *
 * @param {number} dy - target height minus your height
 * @example heightHint(30) // "up"
 * @example heightHint(-9) // "down"
 * @example heightHint(3) // ""
 */
export const heightHint = dy => dy >= HEIGHT_HINT ? "up" : dy <= -HEIGHT_HINT ? "down" : "";

/**
 * Pure function. Whether a point is reached: close on the ground plane and near your height.
 *
 * @param {number} dx @param {number} dy @param {number} dz - from you to the point
 * @example reached(3, 0, 4) // true
 * @example reached(40, 0, 0) // false
 * @example reached(0, 60, 0) // false
 */
export const reached = (dx, dy, dz) => Math.hypot(dx, dz) <= ARRIVE_RADIUS && Math.abs(dy) <= ARRIVE_HEIGHT;

/**
 * Pure function. Where a point appears on the screen of a first-person view. A point in view gives its place on the screen; a point out of view (beside you or behind you)
 * is put on the screen edge in the direction it lies, so a marker can show which way to turn.
 *
 * @param {{yaw: number, pitch: number, fov: number, aspect: number}} view - yaw 0 looks toward -z, increasing yaw turns left; pitch positive looks up (radians); fov is the vertical field of view in degrees; aspect is width / height
 * @param {number[]} d - [dx, dy, dz] from the eye to the point, in blocks
 * @param {number} [margin] - how far in from the screen edge an off-screen marker sits, as a share of half the screen (0 is on the edge)
 * @returns {{x: number, y: number, inView: boolean, angle: number}} `x` and `y` are shares of the screen width (from the left) and height (from the top), 0..1; `angle` is radians from straight up, clockwise, the way from the middle of the screen to the point
 *
 * @example screenOf({yaw: 0, pitch: 0, fov: 90, aspect: 1}, [0, 0, -10]) // {"x": 0.5, "y": 0.5, "inView": true, "angle": 0}
 * @example screenOf({yaw: 0, pitch: 0, fov: 90, aspect: 1}, [5, 0, -10]).x // 0.75
 * @example screenOf({yaw: 0, pitch: 0, fov: 90, aspect: 1}, [10, 0, 0]).inView // false  (to your right, beside the view)
 * @example screenOf({yaw: 0, pitch: 0, fov: 90, aspect: 1}, [10, 0, 0]).x // 1  (so it sits on the right edge)
 * @example screenOf({yaw: Math.PI, pitch: 0, fov: 90, aspect: 1}, [0, 0, 10]).inView // true  (turned round, now looking at +z)
 */
export function screenOf({yaw, pitch, fov, aspect}, [dx, dy, dz], margin = 0) {
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
  const right = dx * cy - dz * sy, up = dx * sy * sp + dy * cp + dz * cy * sp, depth = -dx * sy * cp + dy * sp - dz * cy * cp;
  const halfV = Math.tan(fov * Math.PI / 360), halfH = halfV * aspect;
  const inFront = depth > 0, nx = inFront ? right / depth / halfH : right / halfH, ny = inFront ? up / depth / halfV : up / halfV;
  const inView = inFront && Math.abs(nx) <= 1 && Math.abs(ny) <= 1;
  const [vx, vy] = !nx && !ny ? [0, inView ? 1 : -1] : [nx, ny]; // dead ahead: no turn; dead behind: show it at the bottom
  const reach = 1 - margin, edge = inView ? 1 : reach / Math.max(Math.abs(vx), Math.abs(vy));
  const px = inView ? nx : vx * edge, py = inView ? ny : vy * edge;
  return {x: (px + 1) / 2, y: (1 - py) / 2, inView, angle: Math.atan2(vx, vy)};
}

/**
 * Pure function. A distance for the pill and the marker: whole blocks, and thousands as "1.2k".
 *
 * @param {number} blocks
 * @example distanceText(340.6) // "341"
 * @example distanceText(1234) // "1.2k"
 * @example distanceText(0) // "0"
 */
export const distanceText = blocks => blocks >= 1000 ? `${(blocks / 1000).toFixed(1)}k` : `${Math.round(blocks)}`;
