/**
 * The pilot's pin: while the player holds the helm of a craft (plane, helicopter, shuttle, airship, balloon, boat, vehicle), the body is NOT simulated. It is put each step at the
 * seat of the craft, computed from the craft's own position and orientation and the seat's offset in the craft's frame. Nothing else (riding a moving deck, a push out of a block, a
 * step, a fall when the craft climbs fast) can move the pilot to another part of the craft, because nothing else runs on the body: `Player.step` returns early for a seated body.
 * The pin is the ordinary seat pin (`player.seat`, furniture/sit.js) with `helm: true`.
 */
import {quatToMatrix, mulMat} from "./math.js";

/** The eye of a helm pin is at the standing eye height (a seated eye drops by SEAT_EYE_DROP, furniture/sit.js). */
export const HELM_EYE_DROP = 0;

/**
 * Pure function. The world pose of a seat: the craft's position plus its rotation applied to the seat's offset, and the view yaw after the craft turned.
 * The view turns with the craft by its yaw change, except for a craft the mouse steers (`steered`: the craft turns toward the look, so the look must stay where the player put it).
 *
 * @param {{pos: number[], quat: number[]}} craft - position of local (0, 0, 0) [x, y, z] and rotation [x, y, z, w]
 * @param {number[]} local - the seat's feet point in the craft's frame [x, y, z]
 * @param {{yaw?: number, yawDelta?: number, steered?: boolean}} [view] - view yaw now, the craft's yaw change in the last step, whether the mouse steers the craft
 * @returns {{x: number, y: number, z: number, yaw: number}}
 *
 * @example seatPose({pos: [10, 40, 5], quat: [0, 0, 0, 1]}, [0.5, 1, -1.5]) // {x: 10.5, y: 41, z: 3.5, yaw: 0}
 * @example seatPose({pos: [0, 0, 0], quat: [0, Math.SQRT1_2, 0, Math.SQRT1_2]}, [0, 0, -2]).x // -2 (turned a quarter to the left, the nose that was at -z points to -x)
 * @example seatPose({pos: [0, 0, 0], quat: [0, 0, 0, 1]}, [0, 0, 0], {yaw: 1, yawDelta: 0.25}).yaw // 1.25
 * @example seatPose({pos: [0, 0, 0], quat: [0, 0, 0, 1]}, [0, 0, 0], {yaw: 1, yawDelta: 0.25, steered: true}).yaw // 1
 */
export function seatPose(craft, local, {yaw = 0, yawDelta = 0, steered = false} = {}) {
  const r = mulMat(quatToMatrix(craft.quat), local);
  return {x: craft.pos[0] + r[0], y: craft.pos[1] + r[1], z: craft.pos[2] + r[2], yaw: steered ? yaw : yaw + yawDelta};
}

/**
 * Pure function. Where a pilot sits: the craft's own seat when its controller names one (`controller.seat`, a feet point in the craft's frame), else where the player stood
 * when the helm was taken (the airship and the boats: a helm block on a deck).
 *
 * @param {{seat?: number[]}|null} controller @param {number[]} standing - the player's feet in the craft's frame
 * @returns {number[]}
 *
 * @example pilotSeat({seat: [0.5, 1, -1.5]}, [3, 1, 2]) // [0.5, 1, -1.5]
 * @example pilotSeat({}, [3, 1, 2]) // [3, 1, 2]
 */
export const pilotSeat = (controller, standing) => controller?.seat ?? standing;

/**
 * Pure function. Unit view directions on an even grid of looks: yaw (0 looks toward -z, positive turns left) and pitch (positive looks up), as `Player.dir` reads them.
 *
 * @param {[number, number]} yaws - from, to, radians @param {[number, number]} pitches - from, to, radians @param {number} [n] - steps per axis (n x n directions)
 * @returns {number[][]} [x, y, z] unit vectors
 *
 * @example viewDirs([0, 0], [0, 0], 1) // [[-0, 0, -1]]: straight ahead
 * @example viewDirs([-1, 1], [0, 0], 3).length // 9
 */
export function viewDirs(yaws, pitches, n = 7) {
  const at = ([a, b], i) => n === 1 ? (a + b) / 2 : a + (b - a) * i / (n - 1), out = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const yaw = at(yaws, i), pitch = at(pitches, j);
    out.push([-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)]);
  }
  return out;
}

/** The step (blocks) a sight ray marches by: under a block, so a thin wall is never skipped. */
const SIGHT_STEP = 0.1;

/**
 * Pure function. The share of the given sight rays from an eye that reach `reach` blocks without entering an opaque cell: how much of that view is open to the outside.
 * A glass block is not opaque, a solid hull block is. The cells are those of the craft in its own frame (integer cell (x, y, z) fills the cube x..x+1, y..y+1, z..z+1).
 *
 * @param {(x: number, y: number, z: number) => boolean} opaqueAt - whether a cell blocks sight
 * @param {number[]} eye - [x, y, z] in the craft's frame @param {number[][]} dirs - unit directions @param {number} [reach] - blocks
 * @returns {number} 0..1
 *
 * @example clearShare(() => false, [0, 0, 0], [[0, 0, -1]]) // 1
 * @example clearShare((x, y, z) => z === -3, [0.5, 0.5, 0.5], [[0, 0, -1], [0, 0, 1]]) // 0.5: a wall of cells at z = -3 blocks the forward ray only
 */
export function clearShare(opaqueAt, eye, dirs, reach = 40) {
  let clear = 0;
  for (const d of dirs) {
    let open = true;
    for (let t = SIGHT_STEP; t <= reach && open; t += SIGHT_STEP) open = !opaqueAt(Math.floor(eye[0] + d[0] * t), Math.floor(eye[1] + d[1] * t), Math.floor(eye[2] + d[2] * t));
    if (open) clear++;
  }
  return clear / dirs.length;
}

/** How near an opaque cell may come to the eye before the camera's near plane cuts into it (the camera's near plane is 0.06 blocks: render.js). */
export const EYE_CLEARANCE = 0.1;

/**
 * Pure function. Whether the eye is in the open: no opaque cell within EYE_CLEARANCE of it on any side (a camera inside or against a solid block sees only that block).
 *
 * @param {(x: number, y: number, z: number) => boolean} opaqueAt @param {number[]} eye - [x, y, z] in the craft's frame
 * @returns {boolean}
 *
 * @example eyeInOpen((x, y, z) => y < 0, [0.5, 1.5, 0.5]) // true: a floor under the feet
 * @example eyeInOpen((x, y, z) => y >= 1, [0.5, 1.5, 0.5]) // false: the eye is inside a solid cell
 */
export const eyeInOpen = (opaqueAt, eye) => [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
  .every(o => !opaqueAt(Math.floor(eye[0] + o[0] * EYE_CLEARANCE), Math.floor(eye[1] + o[1] * EYE_CLEARANCE), Math.floor(eye[2] + o[2] * EYE_CLEARANCE)));
