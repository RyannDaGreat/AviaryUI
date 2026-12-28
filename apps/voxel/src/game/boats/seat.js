/**
 * Where the rider of a rowboat sits. One pure answer, computed from the boat's pose (middle, heading, pitch, roll) and the seat's place in the hull's own frame,
 * so boarding puts the player in the same place from the shore, from above, from beside and from under the water (boats/index.js `pin`).
 *
 * Frame of the hull: forward is -z (the bow), +x is the right-hand side, y is up from the water surface at the boat's middle. Pitch is positive when the bow is up, roll is
 * positive when the left side is up (both as boat.js measures them from the water surface). The model (boats/boat.js placeModel) turns the hull about its own x by pitch and
 * z by -roll (XYZ order: the roll is applied first), and the boat group about y by yaw.
 */

/** The seat board in the hull's frame: how far toward the stern (positive z) its middle sits, and how high its top is over the water surface (the thwart's top voxel, model.js). */
export const SEAT_Z = 0.25, SEAT_TOP = 0.32;
/** The top of the seat in the hull's frame: [x, y, z]. */
export const SEAT_LOCAL = [0, SEAT_TOP, SEAT_Z];
/** How high a rider's eye sits over the seat surface (blocks); the body is pinned so its eye lands here (boats/index.js, net/avatar.js). */
export const SEAT_EYE = 0.85;

/**
 * Pure function. A point of the hull's frame in world coordinates: roll about z, then pitch about x (the hull), then the heading about y (the boat group), then the boat's place.
 *
 * @param {{x: number, y: number, z: number, yaw: number, pitch?: number, roll?: number}} pose - the water surface under the boat's middle (x, y, z), heading (0 faces -z, positive turns left), pitch (bow up is positive), roll (left side up is positive)
 * @param {number[]} local - [x, y, z] in the hull's frame
 * @returns {number[]} [x, y, z] in the world
 *
 * @example hullPoint({x: 10, y: 5, z: 20, yaw: 0}, [0, 0.32, 0.25]) // [10, 5.32, 20.25]: the seat of a level boat facing -z is 0.25 toward the stern
 * @example hullPoint({x: 0, y: 0, z: 0, yaw: Math.PI / 2}, [0, 0, 0.2]).map(v => +v.toFixed(3)) // [0.2, 0, 0]: facing -x, the stern is toward +x
 * @example hullPoint({x: 0, y: 0, z: 0, yaw: 0, roll: Math.PI / 2}, [-1, 0, 0]).map(v => +v.toFixed(3)) // [0, 1, 0]: rolled a quarter turn, the left-hand side points up
 * @example hullPoint({x: 0, y: 0, z: 0, yaw: 0, pitch: Math.PI / 2}, [0, 0, -1]).map(v => +v.toFixed(3)) // [0, 1, 0]: bow up a quarter turn, the bow points up
 */
export function hullPoint(pose, local) {
  const {yaw, pitch = 0, roll = 0} = pose, [lx, ly, lz] = local;
  const rz = -roll; // a positive three.js turn about z lifts the right side, so a left side up is a turn by -roll
  const x1 = Math.cos(rz) * lx - Math.sin(rz) * ly, y1 = Math.sin(rz) * lx + Math.cos(rz) * ly;
  const rx = pitch; // a positive three.js turn about x lifts the -z end (the bow)
  const y2 = Math.cos(rx) * y1 - Math.sin(rx) * lz, z2 = Math.sin(rx) * y1 + Math.cos(rx) * lz;
  const x3 = Math.cos(yaw) * x1 + Math.sin(yaw) * z2, z3 = -Math.sin(yaw) * x1 + Math.cos(yaw) * z2; // heading about y
  return [pose.x + x3, pose.y + y2, pose.z + z3];
}

/**
 * Pure function. The top of the seat in world coordinates for a boat's pose.
 *
 * @param {{x: number, y: number, z: number, yaw: number, pitch?: number, roll?: number}} pose - as for `hullPoint`
 * @returns {number[]} [x, y, z]
 *
 * @example seatWorld({x: 3, y: 62, z: -4, yaw: 0}) // [3, 62.32, -3.75]
 */
export const seatWorld = pose => hullPoint(pose, SEAT_LOCAL);

/**
 * Pure function. Where to pin a rider's body so its eye is SEAT_EYE over the seat: the seat point, lowered by the share of the standing eye height that is not SEAT_EYE.
 * The result does not depend on where the player was or what it was doing (swimming, standing, flying) before it boarded.
 *
 * @param {{x: number, y: number, z: number, yaw: number, pitch?: number, roll?: number}} pose - as for `hullPoint`
 * @param {number} standingEye - eye height over the feet of a standing player (player.js PLAYER.eye)
 * @returns {{x: number, y: number, z: number}} the body's feet
 *
 * @example riderBody({x: 0, y: 10, z: 0, yaw: 0}, 1.62) // {x: 0, y: 9.55, z: 0.25}: feet 0.45 under the seat (the hull is around them), eye 1.17 over the water
 */
export function riderBody(pose, standingEye) {
  const [x, y, z] = seatWorld(pose);
  return {x, y: y + SEAT_EYE - standingEye, z};
}
