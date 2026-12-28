/**
 * How a sled slides. Pure functions only (no world, no scene), so the physics is tested on its own (tests/sleds.mjs).
 *
 *   - gravity pulls it down the slope: the horizontal part of gravity on a slope with gradient g (rise over run) is G * g / (1 + g^2);
 *   - the runners rub on the surface with Coulomb friction (mu times the weight pressing on the slope), so a sled that is slower than the friction takes
 *     away stops, and a sled on a gentle slope with grippy ground never starts. Ice and snow are slick, grass and dirt drag, sand and mud stop it;
 *   - the runners keep it on its heading: the sideways part of its speed dies fast on grippy ground and slowly on ice, so on ice it drifts through a turn;
 *   - A and D lean it round (slower at speed), S drags the rider's feet (brake), W kicks along with a foot, but only while it is slow.
 */

/** Gravity on a slope (blocks per second squared): the same pull the player falls with (player.js PLAYER.gravity). */
export const SLIDE_GRAVITY = 30;
/** Friction coefficient of each surface material (sfx/materials.js `materialOfDef`): the share of the weight pressing on the slope that drags against the motion. Unlisted materials use DEFAULT_FRICTION. */
export const FRICTION = {ice: 0.012, snow: 0.045, glass: 0.06, crystal: 0.06, grass: 0.22, leaves: 0.25, cloth: 0.3, wood: 0.18, stone: 0.2, brick: 0.2, clay: 0.25, metal: 0.15, dirt: 0.35, gravel: 0.45, bone: 0.25, mushroom: 0.3, sand: 0.6, mud: 0.8, water: 1.5, lava: 1.5};
/** Friction of a surface not in FRICTION. */
export const DEFAULT_FRICTION = 0.3;
/** How fast the sideways speed dies (per second) on each surface: the runners bite. Ice and snow let the sled drift, the rest grip. */
export const GRIP = {ice: 0.8, snow: 2.5};
/** Grip of a surface not in GRIP. */
export const DEFAULT_GRIP = 7;
/** Air and runner drag on top of friction: the speed loses DRAG times its square per second, so a long steep run tops out instead of speeding up for ever. */
export const DRAG = 0.015;
/** The brake (S): dragging feet slow the sled by this much (blocks per second squared) on any surface. */
export const BRAKE = 11;
/** The kick (W): a push along the heading (blocks per second squared) that works only while the sled is slower than KICK_SPEED, since a foot cannot push faster than the sled moves. */
export const KICK_ACCEL = 4.5, KICK_SPEED = 3.5;
/** Steering: the turn rate at rest (radians per second) and the speed at which it has halved (blocks per second). A rider at speed cannot spin the sled round. */
export const TURN_RATE = 2.4, TURN_HALVED_AT = 10;
/** Below this speed (blocks per second) with nothing pushing it, a sled counts as still. */
export const REST_SPEED = 0.05;

/**
 * Pure function. Friction coefficient of a surface material.
 *
 * @param {string} material - `materialOfDef` of the block under the sled ("ice", "snow", "grass"...)
 * @returns {number}
 *
 * @example frictionOf("ice") // 0.012
 * @example frictionOf("sand") // 0.6
 * @example frictionOf("unheard_of") // 0.3
 */
export const frictionOf = material => FRICTION[material] ?? DEFAULT_FRICTION;

/**
 * Pure function. Sideways grip of a surface material (per second).
 *
 * @example gripOf("snow") // 2.5
 * @example gripOf("dirt") // 7
 */
export const gripOf = material => GRIP[material] ?? DEFAULT_GRIP;

/**
 * Pure function. The horizontal acceleration gravity gives on a slope: down the slope, G * g / (1 + g^2) in the direction of steepest descent.
 *
 * @param {number} gx - slope in x: how many blocks the ground rises per block moved along +x
 * @param {number} gz - slope in z
 * @param {number} [gravity]
 * @returns {number[]} [ax, az] in blocks per second squared
 *
 * @example slopeAccel(0, 0) // [0, 0]: flat
 * @example slopeAccel(0.5, 0) // [-12, 0]: the ground rises toward +x, so the sled is pulled toward -x
 * @example slopeAccel(0, -1) // [0, 15]: a 45 degree slope falling toward +z gives half of gravity
 */
export function slopeAccel(gx, gz, gravity = SLIDE_GRAVITY) {
  const k = gravity / (1 + gx * gx + gz * gz);
  return [-gx * k || 0, -gz * k || 0];
}

/**
 * Pure function. Turn rate for a speed: TURN_RATE at rest, half of it at TURN_HALVED_AT.
 *
 * @example turnRate(0) // 2.4
 * @example turnRate(10) // 1.2
 */
export const turnRate = speed => TURN_RATE / (1 + speed / TURN_HALVED_AT);

/**
 * Pure function. One step of a sled's motion over the ground (heading, velocity); where it ends up is the caller's business (walls, ledges).
 *
 * @param {{yaw: number, vx: number, vz: number}} s - heading (0 faces -z, positive turns left, like boats) and velocity in blocks per second
 * @param {{forward: number, turn: number}} cmd - W/S as 1/-1/0 and D/A as 1/-1/0 (D turns right)
 * @param {{gx: number, gz: number, friction: number, grip: number}} ground - slope under the sled (rise over run in x and z), friction coefficient, sideways grip
 * @param {number} dt - seconds
 * @returns {{yaw: number, vx: number, vz: number}}
 *
 * @example slideStep({yaw: 0, vx: 0, vz: 0}, {forward: 0, turn: 0}, {gx: 0, gz: 0.3, friction: 0.045, grip: 2.5}, 0.1).vz < 0 // true: the ground rises toward +z, so it slides toward -z (downhill)
 * @example slideStep({yaw: 0, vx: 0, vz: 0}, {forward: 0, turn: 0}, {gx: 0, gz: 0.3, friction: 0.35, grip: 7}, 0.1).vz // 0: dirt holds a gentle slope
 * @example slideStep({yaw: 0, vx: 0, vz: -5}, {forward: 0, turn: 1, }, {gx: 0, gz: 0, friction: 0.012, grip: 0.8}, 0.1).yaw < 0 // true: D turns right (negative yaw)
 * @example slideStep({yaw: 0, vx: 0, vz: -8}, {forward: 0, turn: 0}, {gx: 0, gz: 0, friction: 0.012, grip: 0.8}, 1).vz > -8 // true: ice still slows it a little
 * @example slideStep({yaw: 0, vx: 0, vz: -8}, {forward: -1, turn: 0}, {gx: 0, gz: 0, friction: 0.012, grip: 0.8}, 1).vz // 0: the brake stops it within a second
 */
export function slideStep(s, cmd, ground, dt) {
  const yaw = s.yaw - cmd.turn * turnRate(Math.hypot(s.vx, s.vz)) * dt;
  const hx = -Math.sin(yaw), hz = -Math.cos(yaw), rx = -hz, rz = hx; // heading and its right-hand side
  const [ax, az] = slopeAccel(ground.gx, ground.gz);
  let vx = s.vx + ax * dt, vz = s.vz + az * dt;
  // the runners keep the heading: the sideways part dies, the speed along it is kept (less the sideways part's energy, which goes into the snow)
  let along = vx * hx + vz * hz, across = vx * rx + vz * rz;
  across *= Math.exp(-ground.grip * dt);
  if (cmd.forward > 0 && along < KICK_SPEED) along = Math.min(KICK_SPEED, along + KICK_ACCEL * dt);
  vx = hx * along + rx * across; vz = hz * along + rz * across;
  // friction, drag and the brake all work against the motion and never reverse it
  const speed = Math.hypot(vx, vz);
  const normal = 1 / Math.sqrt(1 + ground.gx * ground.gx + ground.gz * ground.gz); // the share of weight pressing on the slope
  const slow = (ground.friction * SLIDE_GRAVITY * normal + DRAG * speed * speed + (cmd.forward < 0 ? BRAKE : 0)) * dt;
  if (speed <= slow) return {yaw, vx: 0, vz: 0};
  const keep = (speed - slow) / speed;
  return {yaw, vx: vx * keep, vz: vz * keep};
}
