/**
 * The pure rules of the Clockwork Ruins at run time (clockwork/runtime.js, clockwork/lock.js): which ruins to wake, the pendulum's blocks and where its bob is, when it hits you,
 * and what the lock does when a dial is pressed. The shape of the ruin itself is deep/biomes/clockwork_geom.js.
 */
import {PENDULUM, press} from "../deep/biomes/clockwork_geom.js";

/** A ruin wakes when the player is this close to its heart (blocks across) and within WAKE_HEIGHT up or down of its lens middle; it is let go past UNLOAD_RADIUS (further, so it does not flicker). */
export const LOAD_RADIUS = 110, UNLOAD_RADIUS = 150, WAKE_HEIGHT = 90;
/** Seconds between scans for ruins near the player. */
export const SCAN_PERIOD = 1;
/** The bob hurts when the player's middle is within the bob's radius plus this much (blocks); then it cannot hurt again for HIT_COOLDOWN seconds. It does `HIT_DAMAGE` and pushes `HIT_KNOCK` blocks per second. */
export const HIT_MARGIN = 0.4, HIT_COOLDOWN = 1.5, HIT_DAMAGE = 4, HIT_KNOCK = 9;

/**
 * Pure function. Whether a ruin should be awake: within LOAD_RADIUS to start, within UNLOAD_RADIUS to stay (a hysteresis), and not far above or below.
 *
 * @param {number} across - blocks across from the player to the heart @param {number} up - the player's height over the lens middle @param {boolean} awake - whether it is awake now
 * @returns {boolean}
 * @example shouldWake(100, 0, false) // true
 * @example shouldWake(120, 0, false) // false
 * @example shouldWake(120, 0, true) // true
 * @example shouldWake(60, 200, false) // false (the player is on the surface far above)
 */
export const shouldWake = (across, up, awake) => across < (awake ? UNLOAD_RADIUS : LOAD_RADIUS) && Math.abs(up) < WAKE_HEIGHT;

/**
 * Pure function. The blocks of the pendulum in its own frame, the pivot at the corner (0, 0, 0) of the cells: two cells of rod over the pivot (they reach the roof), the rod of chain
 * hanging `length` cells down, and the bob: a ball of brass plate of radius PENDULUM.bob round the cell at the rod's end.
 *
 * @param {{chain: number, bob: number}} ids - block ids @param {number} length - blocks from the pivot to the bob's middle
 * @returns {{x: number, y: number, z: number, id: number}[]}
 * @example pendulumBlocks({chain: 1, bob: 2}, 10).filter(c => c.id === 1).length > 10 // true
 * @example pendulumBlocks({chain: 1, bob: 2}, 10).filter(c => c.id === 2).length > 30 // true (the ball)
 * @example pendulumBlocks({chain: 1, bob: 2}, 10).every(c => c.y > -14) // true
 */
export function pendulumBlocks({chain, bob}, length) {
  const out = [], reach = Math.ceil(PENDULUM.bob), end = -Math.round(length);
  for (let y = 1; y > end; y--) out.push({x: 0, y, z: 0, id: chain});
  for (let y = -reach; y <= reach; y++) for (let z = -reach; z <= reach; z++) for (let x = -reach; x <= reach; x++) if (Math.hypot(x, y, z) <= PENDULUM.bob) out.push({x, y: end + y, z, id: bob});
  return out;
}

/**
 * Pure function. Where the bob's middle is for a swing angle: the pivot with the rod turned about the x axis (the bob swings along z).
 *
 * @param {number[]} pivot - [x, y, z] world @param {number} length - rod length (blocks) @param {number} angle - radians off the vertical
 * @returns {number[]} [x, y, z]
 * @example bobAt([0, 50, 0], 10, 0) // [0, 40, 0]
 * @example bobAt([0, 50, 0], 10, Math.PI / 2).map(Math.round) // [0, 50, -10]
 */
export const bobAt = ([x, y, z], length, angle) => [x, y - length * Math.cos(angle), z - length * Math.sin(angle)];

/**
 * Pure function. Whether the bob strikes a player: the distance from the bob's middle to the player's middle is under the bob's radius, the player's half width and HIT_MARGIN.
 *
 * @param {number[]} bob - [x, y, z] @param {{x: number, y: number, z: number, w: number, h: number}} body - feet position, width, height
 * @returns {boolean}
 * @example bobHits([0, 5, 0], {x: 1, y: 4, z: 0, w: 0.6, h: 1.8}) // true
 * @example bobHits([0, 5, 0], {x: 6, y: 4, z: 0, w: 0.6, h: 1.8}) // false
 */
export const bobHits = (bob, body) => Math.hypot(bob[0] - body.x, bob[1] - (body.y + body.h / 2), bob[2] - body.z) < PENDULUM.bob + body.w / 2 + HIT_MARGIN;

/**
 * Pure function. The turn of a gear assembly to set: the gear's angle (atan2 convention, the way it points) as a yaw (a turn about +y, which maps a point at angle a to a - yaw).
 *
 * @param {number} angle - radians @returns {number}
 * @example gearYaw(0.5) // -0.5
 */
export const gearYaw = angle => -angle;

/**
 * Pure function. What pressing dial `i` does: the lock after the press, and whether it is now open (every dial at the first position).
 *
 * @param {number[]} state - the dials, 0 to DIAL_STATES - 1 @param {number} i
 * @returns {{state: number[], open: boolean}}
 * @example pressDial([1, 0, 0], 0) // {state: [2, 3, 0], open: false}
 * @example pressDial([1, 3, 1], 1) // {state: [0, 0, 0], open: true}
 */
export function pressDial(state, i) {
  const next = press(state, i);
  return {state: next, open: next.every(s => s === 0)};
}

/**
 * Pure function. How many presses the lock was out of true by: the sum of the dial positions, an easy number to say in words ("two dials are off").
 *
 * @param {number[]} state @returns {number} dials not at the first position
 * @example dialsOff([0, 2, 3]) // 2
 */
export const dialsOff = state => state.filter(s => s !== 0).length;
