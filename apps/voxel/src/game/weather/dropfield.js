/**
 * Where the falling rain and sand drops are, as the one definition shared by the vertex shader (`DROP_GLSL`) and the tests (the JS functions).
 *
 * Drops live in a box that follows the camera, but they belong to the world: a drop falls through the same world spot whatever the camera does.
 * Three things used to break that, and all three are fixed here by doing the large numbers on the CPU in float64 and handing the shader only small ones:
 *   1. The drift was `clock * velocity` in the shader. The wind changes every frame (gusts), so with a clock of thousands of seconds a change of
 *      0.001 in the wind moved every drop sideways by metres: all drops jumped to new random places every frame and the rain read as static.
 *      Now the CPU adds up the distance travelled (`advanceDrift`), so a change of wind only changes the speed from now on.
 *   2. `clock * speed` in float32 is a big number that has lost its fraction. Now the CPU keeps the drift wrapped to a few hundred blocks.
 *   3. The box corner (camera minus half a box) was subtracted in float32 at the camera's world position: far out (1/16 block at x = 1e6) the drop
 *      positions lost their fraction. Now the CPU passes the corner modulo the box (`lowMod`), and the shader works in box and camera-relative numbers.
 *
 * Each drop has its own fall speed, one of SPEED_STEPS steps (so the drift can be wrapped exactly: a drop whose speed is j / DRIFT_WRAP times the
 * drift moves a whole number of boxes when the drift moves DRIFT_WRAP boxes).
 */

/** Number of per-drop speed steps, the slowest and the step between them (1 / DRIFT_WRAP: the speeds are whole numbers over DRIFT_WRAP). */
export const SPEED_STEPS = 7, SPEED_MIN = 0.85, DRIFT_WRAP = 20;

/**
 * Pure function. x modulo m, always in [0, m) (JS `%` keeps the sign of x).
 *
 * @example wrap(-1, 44) // 43
 * @example wrap(90, 44) // 2
 */
export const wrap = (x, m) => ((x % m) + m) % m;

/**
 * Pure function. The speed factor of a drop from its random number: SPEED_MIN + j / DRIFT_WRAP for j = 0..SPEED_STEPS-1.
 *
 * @param {number} w - random number in [0, 1)
 * @example speedFactor(0) // 0.85
 * @example speedFactor(0.999) // 1.15
 */
export const speedFactor = w => SPEED_MIN + Math.min(Math.floor(w * SPEED_STEPS), SPEED_STEPS - 1) / DRIFT_WRAP;

/**
 * Pure function. The drift after moving `velocity` for `dt` seconds, wrapped to DRIFT_WRAP boxes per axis (the wrap changes no drop's place).
 *
 * @param {number[]} drift - [x, y, z] drift in blocks
 * @param {number[]} velocity - [x, y, z] blocks per second
 * @param {number} dt - seconds, 0 or more
 * @param {number[]} box - [x, y, z] box size in blocks
 * @returns {number[]} new drift
 *
 * @example advanceDrift([0, 0, 0], [1, -27, 0], 2, [44, 30, 44]) // [2, 546, 0]  (-54 wrapped to 600 - 54)
 */
export const advanceDrift = (drift, velocity, dt, box) => drift.map((d, i) => wrap(d + velocity[i] * dt, DRIFT_WRAP * box[i]));

/**
 * Pure function. The box corner modulo the box: what the shader subtracts so that drops keep their world places.
 *
 * @param {number[]} centre - [x, y, z] camera position in blocks (float64)
 * @param {number[]} box - [x, y, z]
 * @returns {number[]} (centre - box / 2) modulo box, per axis
 *
 * @example cornerMod([1000000, 50, 0], [44, 30, 44]) // [34, 5, 22]
 */
export const cornerMod = (centre, box) => centre.map((c, i) => wrap(c - box[i] / 2, box[i]));

/**
 * Pure function. Where a drop is inside the box (0..box on each axis, measured from the box corner), from its seed spot, speed factor and the drift.
 * What the vertex shader computes, in float64.
 *
 * @param {number[]} seed - [x, y, z] random numbers in [0, 1)
 * @param {number} k - speed factor (`speedFactor`)
 * @param {number[]} drift - from `advanceDrift`
 * @param {number[]} lowMod - from `cornerMod`
 * @param {number[]} box
 * @returns {number[]} [x, y, z] inside the box
 *
 * @example boxSpot([0.5, 0.5, 0.5], 1, [0, 0, 0], [0, 0, 0], [44, 30, 44]) // [22, 15, 22]
 */
export const boxSpot = (seed, k, drift, lowMod, box) => seed.map((s, i) => wrap(s * box[i] - drift[i] * k - lowMod[i], box[i]));

/** GLSL for the rain vertex shader: `boxSpot(seed, k, drift, lowMod, box)` and `speedFactor(w)` as above. */
export const DROP_GLSL = `
float speedFactor(float w) { return ${SPEED_MIN.toFixed(2)} + min(floor(w * ${SPEED_STEPS}.0), ${SPEED_STEPS - 1}.0) / ${DRIFT_WRAP}.0; }
vec3 boxSpot(vec3 seed, float k, vec3 drift, vec3 lowMod, vec3 box) { return mod(seed * box - drift * k - lowMod, box); }`;
