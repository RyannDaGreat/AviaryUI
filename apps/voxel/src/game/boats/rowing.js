/**
 * Rowing: how a rowboat moves. Pure functions only (no world, no scene), so the physics is tested on its own (tests/boats.mjs).
 *
 * The way boats work in Minecraft and in other games that have them:
 *   - W and S pull both oars forward and back, A and D turn: the oar on the far side pulls (D: the left oar), so the bow swings that way;
 *   - the boat has momentum: it glides between strokes and coasts to a stop in a few seconds, it does not stop when you let go;
 *   - the keel holds it on its heading (sideways slip is damped hard), so it turns more than it skids;
 *   - the water carries it: a current moves an empty boat and a rowed one alike.
 * A stroke is a cycle: the oars catch the water (a dip and a splash), pull (the push), lift out and swing back. The push is the pull half of the
 * cycle, so a boat gains speed in surges. One clock `phase` (0..1) drives both oars; the oar that is not pulling stays out of the water.
 */

/** Hull of the rowboat in blocks: length along the heading and width. */
export const HULL = {length: 2.6, width: 1.1};
/** Seconds of one full stroke at a steady row. */
export const STROKE_SECONDS = 0.85;
/** Where the pull ends in the stroke (0..1): the oars are in the water from the catch (0) to here, and out of it for the rest. */
export const PULL_END = 0.5;
/** Phase at which a fresh stroke starts: not at 0, so the first push comes at once instead of a quarter stroke later. */
export const FIRST_PHASE = 0.08;
/** Peak acceleration of the pull, blocks per second squared; a steady row averages 1 / pi of this (the mean of the pull's half sine over the whole stroke). */
export const PULL_ACCEL = 9.0;
/** Rowing backwards pulls with this share of the force of rowing forwards (backing water is weaker). */
export const BACK_SHARE = 0.55;
/** Water drag on the way along the hull, per second: the speed halves in ln 2 / this seconds when nobody rows. A steady row settles at PULL_ACCEL / pi / this blocks per second. */
export const DRAG_ALONG = 0.65;
/** Water drag on sideways slip, per second: the keel kills a slide in a fraction of a second. */
export const DRAG_ACROSS = 4.0;
/** Turning: peak angular acceleration of one oar's pull (radians per second squared) and the angular drag per second. A turn is never faster than TURN_ACCEL / pi / TURN_DRAG. */
export const TURN_ACCEL = 10.0, TURN_DRAG = 2.2;
/** How much of the water's current the hull takes up: the rest slips past (windage, draft). */
export const DRIFT_SHARE = 0.85;
/** Below this speed (blocks per second) and turn rate (radians per second) with nobody rowing, the boat counts as still and its state snaps to rest. */
export const REST_SPEED = 0.02, REST_TURN = 0.01;

/**
 * Pure function. The force of one stroke at a phase: the half sine of the pull, nothing while the oars are out of the water.
 *
 * @param {number} phase - 0..1 of the stroke
 * @returns {number} 0..1
 *
 * @example pull(0.25) // 1: the middle of the pull
 * @example pull(0.75) // 0: the oars are out
 * @example pull(0) // 0: the catch, before the push
 */
export function pull(phase) { return phase < PULL_END ? Math.sin(Math.PI * phase / PULL_END) : 0; }

/**
 * Pure function. What each oar is asked to do for the keys held: W is both oars forward, S both back. With a turn key the far oar pulls forward
 * (D: the left oar, so the bow swings right) and the near oar rests; when backing, the near oar backs water instead (the bow still swings the
 * way of the key). A and D together, or W and S together, cancel before this is called.
 *
 * @param {number} forward - 1 for W, -1 for S, 0 for none
 * @param {number} turn - 1 for D (turn right), -1 for A (turn left), 0 for none
 * @returns {{left: number, right: number}} each -1 (back), 0 (rest) or 1 (forward)
 *
 * @example oarsFor(1, 0) // {left: 1, right: 1}
 * @example oarsFor(0, 1) // {left: 1, right: 0}: D: the left oar pulls, the boat swings right
 * @example oarsFor(1, -1) // {left: 0, right: 1}: forward and left: the right oar carries on, the left rests
 * @example oarsFor(-1, 1) // {left: 0, right: -1}: backing and turning right: the right oar backs water
 */
export function oarsFor(forward, turn) {
  if (!turn) return {left: forward, right: forward};
  const far = forward < 0 ? 0 : 1, near = forward < 0 ? -1 : 0;
  return turn > 0 ? {left: far, right: near} : {left: near, right: far};
}

/**
 * Pure function. The strokes advance one step: the clock runs while an oar is asked to move and finishes its cycle after the keys are let go
 * (the oars come out of the water and swing back before they rest).
 *
 * @param {number} phase - 0..1, 0 at rest
 * @param {boolean} rowing - an oar is asked to move
 * @param {number} dt - seconds
 * @returns {{phase: number, caught: boolean}} the new phase; `caught` is true when a stroke begins this step (the oars dip: the sound and the wake)
 *
 * @example strokeStep(0, true, 0.1) // {phase: 0.19..., caught: true}: a row starts, the oars dip at once
 * @example strokeStep(0.6, false, 0.1) // {phase: 0.717..., caught: false}: the keys are up, the stroke finishes
 * @example strokeStep(0.99, true, 0.1) // {phase: 0.0..., caught: true}: the next stroke catches the water
 */
export function strokeStep(phase, rowing, dt) {
  if (phase === 0 && !rowing) return {phase: 0, caught: false};
  if (phase === 0) return {phase: FIRST_PHASE + dt / STROKE_SECONDS, caught: true};
  const next = phase + dt / STROKE_SECONDS;
  if (next < 1) return {phase: next, caught: false};
  return rowing ? {phase: next - 1, caught: true} : {phase: 0, caught: false};
}

/**
 * Pure function. One step of a boat. The state is a plain object; the result is a new one (the input is not changed).
 *
 * @param {{x: number, z: number, yaw: number, vx: number, vz: number, omega: number, phase: number}} s - position (blocks), heading (radians, 0 faces -z),
 *   velocity (blocks per second), turn rate (radians per second, positive turns the bow left, like yaw), stroke phase
 * @param {{forward: number, turn: number, power?: number}} cmd - W/S as 1/-1/0 and D/A as 1/-1/0; power scales the pull and the turn (1: the rowboat's two oars; a heavy hull has less per oar, more oars have more)
 * @param {{x: number, z: number}} current - the water's own velocity here, blocks per second
 * @param {number} dt - seconds
 * @returns {{state: object, caught: boolean, oars: {left: number, right: number}}}
 *
 * @example stepBoat({x: 0, z: 0, yaw: 0, vx: 0, vz: 0, omega: 0, phase: 0}, {forward: 1, turn: 0}, {x: 0, z: 0}, 0.1).state.vz < 0 // true: W rows toward -z at yaw 0
 * @example stepBoat({x: 0, z: 0, yaw: 0, vx: 0, vz: 0, omega: 0, phase: 0}, {forward: 1, turn: 0, power: 2}, {x: 0, z: 0}, 0.1).state.vz < stepBoat({x: 0, z: 0, yaw: 0, vx: 0, vz: 0, omega: 0, phase: 0}, {forward: 1, turn: 0}, {x: 0, z: 0}, 0.1).state.vz // true: twice the power pulls harder
 * @example stepBoat({x: 0, z: 0, yaw: 0, vx: 0, vz: -3, omega: 0, phase: 0}, {forward: 0, turn: 0}, {x: 0, z: 0}, 1).state.vz > -3 // true: it glides but slows
 */
export function stepBoat(s, cmd, current, dt) {
  const oars = oarsFor(cmd.forward, cmd.turn), rowing = oars.left !== 0 || oars.right !== 0;
  const {phase, caught} = strokeStep(s.phase, rowing, dt);
  const force = pull(phase);
  // the heading and its right-hand side, in x and z (yaw 0 faces -z; positive yaw turns toward -x)
  const hx = -Math.sin(s.yaw), hz = -Math.cos(s.yaw), rx = -hz, rz = hx;
  // velocity relative to the water the hull is carried by
  const dragX = current.x * DRIFT_SHARE, dragZ = current.z * DRIFT_SHARE;
  let relX = s.vx - dragX, relZ = s.vz - dragZ;
  let along = relX * hx + relZ * hz, across = relX * rx + relZ * rz;
  const push = (oars.left + oars.right) / 2;
  const power = cmd.power ?? 1;
  along += (push > 0 ? push : push * BACK_SHARE) * PULL_ACCEL * power * force * dt;
  along *= Math.exp(-DRAG_ALONG * dt); across *= Math.exp(-DRAG_ACROSS * dt);
  // D pulls the left oar: the bow swings right, which is a negative omega (positive yaw turns left)
  let omega = s.omega - (oars.left - oars.right) / 2 * TURN_ACCEL * power * force * dt;
  omega *= Math.exp(-TURN_DRAG * dt);
  relX = hx * along + rx * across; relZ = hz * along + rz * across;
  let vx = relX + dragX, vz = relZ + dragZ;
  const idle = !rowing && !cmd.sailing; // a hull under sail keeps its slow way on
  if (idle && Math.hypot(relX, relZ) < REST_SPEED) { vx = dragX; vz = dragZ; }
  if (idle && Math.abs(omega) < REST_TURN) omega = 0;
  return {state: {x: s.x + vx * dt, z: s.z + vz * dt, yaw: s.yaw + omega * dt, vx, vz, omega, phase}, caught, oars};
}

/** Oar pose: the sweep of a stroke to each side of the middle (radians), the angle of an oar at rest (aft), how far the blade lifts (radians; negative dips it) in the pull, the recovery and at rest. */
export const OAR_SWEEP = 0.55, OAR_REST_SWEEP = 0.5, OAR_LIFT_IN = -0.08, OAR_LIFT_OUT = 0.5, OAR_REST_LIFT = 0.35;

/**
 * Pure function. The pose of one oar: how far it sweeps about the vertical axis and how far its blade lifts, for a stroke phase. An oar that is part of the stroke (`k` is 1)
 * sweeps from the catch back through the pull, lifts out and swings forward again; `k` 0 is shipped (angled aft, blade up); between them the pose is blended.
 *
 * @param {number} side - -1 for the left oar, 1 for the right one
 * @param {number} phase - stroke phase 0..1 (0 is at rest)
 * @param {number} k - 0..1, how far the oar takes part in the stroke (eased by the caller)
 * @param {number} dir - 1 when the oar pulls forward, -1 when it backs water
 * @returns {{sweep: number, lift: number}} the oar pivot's rotation.y and rotation.z
 *
 * @example oarAngles(1, 0, 0, 1) // {sweep: -0.5, lift: 0.35}: right oar shipped
 * @example oarAngles(-1, 0.25, 1, 1).sweep > 0 // true: the left oar is mid-pull
 */
export function oarAngles(side, phase, k, dir) {
  const pulling = phase > 0 && phase < PULL_END, t = pulling ? phase / PULL_END : (phase - PULL_END) / (1 - PULL_END);
  const stroke = dir * (pulling ? -OAR_SWEEP + 2 * OAR_SWEEP * t : OAR_SWEEP - 2 * OAR_SWEEP * t);
  const strokeLift = pulling ? OAR_LIFT_IN : OAR_LIFT_OUT;
  return {sweep: -side * (OAR_REST_SWEEP + (stroke - OAR_REST_SWEEP) * k), lift: side * (OAR_REST_LIFT + (strokeLift - OAR_REST_LIFT) * k)};
}

/** How fast an oar's pose eases between rest and the stroke (per second). */
export const OAR_EASE = 10;

/** One pair of oars: remembers which oars take part in the stroke and which way each pulls (so a stroke finishes after the keys are let go), and eases each toward its pose. */
export class OarPair {
  constructor() {
    this.k = {left: 0, right: 0}; // eased 0..1: how far each oar is in the stroke (0 shipped at rest)
    this.active = {left: false, right: false}; this.dir = {left: 1, right: 1};
  }

  /**
   * Command. Advances the pair by dt and gives each oar's pose.
   *
   * @param {number} dt - seconds
   * @param {{left: number, right: number}} asked - what each oar is asked this step (-1 back, 0 rest, 1 forward; from `oarsFor`)
   * @param {number} phase - stroke phase 0..1
   * @returns {{left: {sweep: number, lift: number}, right: {sweep: number, lift: number}}}
   */
  step(dt, asked, phase) {
    const rowing = asked.left !== 0 || asked.right !== 0, out = {};
    for (const [name, side] of [["left", -1], ["right", 1]]) {
      if (rowing) { this.active[name] = asked[name] !== 0; if (asked[name]) this.dir[name] = asked[name]; }
      const engaged = phase > 0 && this.active[name] ? 1 : 0;
      this.k[name] += (engaged - this.k[name]) * Math.min(1, dt * OAR_EASE);
      out[name] = oarAngles(side, phase, this.k[name], this.dir[name]);
    }
    return out;
  }
}
