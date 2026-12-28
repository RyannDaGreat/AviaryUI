/**
 * Full-size ten-pin bowling: the measures of one lane and the physics of one roll. A real lane is about 1.05 m wide and 18.3 m from the foul line to the head pin;
 * at one block to a metre the lane here is 3 blocks wide with a gutter of one block on each side, and the head pin stands 18 blocks from the foul line. The
 * pins and the ball are drawn about 2.9 times their real width so that a pin is a block tall and a child sees what hits what (the lane is not scaled up that far).
 * The rules (scoring, turns, tenth frame) are bowling.js; this file only replaces the toy-sized physics of the small lane blocks.
 *
 * Coordinates are lane-local: `u` runs from the foul line (0) toward the pit, `v` across the lane (0 on its middle line, leisure/frame.js). Units are blocks and
 * seconds. A shot is five numbers `[v, du, dv, spin, ball]`: where the ball is let go on the foul line, its velocity along and across the lane, its hook, and
 * which ball of BALLS it is. The roll is a fixed-step simulation that uses only + - * / and sqrt, so every player who runs the same shot gets the same pins.
 */
import {quantize} from "./frame.js";
import {PIN, BALL, PIN_COUNT, isSettled} from "./bowling.js";

/** Half the width of the boards (a ball whose middle is farther out is in the gutter), and the middle of a gutter. */
export const LANE_HALF = 1.5, GUTTER_V = 2;
/** Blocks from the foul line to the head pin, to where the lane ends and the pit starts, and to the middle of the pinsetter block (the middle of the first pit cell). */
export const HEAD_U = 18, PIT_U = 21, ANCHOR_U = PIT_U + 0.5;
/** Radius of the ball, and of a pin where it is widest (blocks). A pin is 1.09 blocks tall. */
export const BALL_R = 0.31, PIN_R = 0.17, PIN_H = 1.09;
/** Distance between neighbouring pins in a row, and between rows (12 inches point to point, times the scale of the pins). */
const PIN_GAP = 0.87, ROW_GAP = 0.755;
/** The slowest and the fastest throw (blocks per second) of a ball that moves at full speed (the lightest). A held ball only slows as it is heavier, `BALLS[i].speed`. */
export const MIN_SPEED = 6, MAX_SPEED = 14;
/** Masses of a pin and of the three weights of ball (light, medium, heavy); the bounce of a hit; how fast a pin must be hit to fall (slower and it only rocks). */
const PIN_MASS = 1, BOUNCE = 0.5, KNOCK_SPEED = 0.8;
/** Slowing down (blocks per second squared) of the ball on the boards and of a pin sliding; below STOP_SPEED a thing stops. */
const BALL_DRAG = 0.2, PIN_DRAG = 4, STOP_SPEED = 0.05;
/** The hook: sideways acceleration (blocks per second squared) of a ball with spin 1, which grows from nothing at HOOK_FROM to full at HOOK_FULL (blocks from the foul line), like oil that ends. */
const HOOK = 1.6, HOOK_FROM = 5, HOOK_FULL = 15;
/** How fast a ball that left the boards moves sideways into the gutter (blocks per second). */
const GUTTER_DROP = 3;
/** Bumpers (a kids' lane: rails that fill the gutters): the share of its sideways speed a ball keeps when it bounces off one. */
const BUMPER_BOUNCE = 0.65;
/** The fixed step of the roll (seconds). The same step on every machine is what keeps the players' pins the same. */
export const ALLEY_STEP = 1 / 240;

/**
 * The six balls of the rack: a name, a colour, and a weight tier (0 light, 1 medium, 2 heavy). `mass` is the ball's mass against a pin's, `speed` how much of the
 * top speed a child can give it.
 */
export const BALLS = [
  {key: "pink", name: "Pink", colour: 0xe86aa8, tier: 0, mass: 1.6, speed: 1},
  {key: "yellow", name: "Yellow", colour: 0xf0c93a, tier: 0, mass: 1.6, speed: 1},
  {key: "blue", name: "Blue", colour: 0x3d6fd6, tier: 1, mass: 2.6, speed: 0.92},
  {key: "green", name: "Green", colour: 0x3fa85c, tier: 1, mass: 2.6, speed: 0.92},
  {key: "red", name: "Red", colour: 0xd03a32, tier: 2, mass: 3.8, speed: 0.85},
  {key: "purple", name: "Purple", colour: 0x7c45b8, tier: 2, mass: 3.8, speed: 0.85},
];
/** Names of the weight tiers. */
export const TIER_NAMES = ["Light", "Medium", "Heavy"];

/**
 * Pure function. The ten pin spots [u, v], numbered the usual way: 1 at the front, then rows of 2, 3 and 4.
 *
 * @example pinSpots()[0] // [18, 0]
 * @example pinSpots()[9] // [20.265, 1.305]
 * @example pinSpots().length // 10
 */
export function pinSpots() {
  const spots = [];
  for (let row = 0; row < 4; row++) for (let k = 0; k <= row; k++) spots.push([quantize(HEAD_U + row * ROW_GAP, 1e6), quantize((k - row / 2) * PIN_GAP, 1e6)]);
  return spots;
}
export const SPOTS = pinSpots();

/**
 * Pure function. The ball of the rack a rack block at (x, y, z) holds: a row of six blocks along a wall shows every ball once.
 *
 * @example ballAt(3, 0, 5) // 2
 * @example [0, 1, 2, 3, 4, 5, 6].map(x => ballAt(x, 0, 0)) // [0, 1, 2, 3, 4, 5, 0]
 */
export const ballAt = (x, y, z) => ((x + y + z) % BALLS.length + BALLS.length) % BALLS.length;

/**
 * Pure function. The speed of a throw (blocks per second): `power` (0 to 1, how long the button was held) between the slowest and the fastest, less for a heavy ball.
 *
 * @example ballSpeed(0, 0) // 6
 * @example ballSpeed(1, 0) // 14
 * @example ballSpeed(1, 4) // 11.9
 */
export const ballSpeed = (power, ball) => (MIN_SPEED + (MAX_SPEED - MIN_SPEED) * Math.min(1, Math.max(0, power))) * BALLS[ball].speed;

/**
 * Pure function. A shot (five numbers, rounded so that every player gets the same ones) for a ball let go at `v` on the foul line, aimed `angle` radians to the side
 * of the lane's axis (positive toward +v), with the given power, spin and ball. Returns null when the ball would not go toward the pins.
 *
 * @example makeShot(0, 0, 0, 0, 0) // [0, 6, 0, 0, 0]
 * @example makeShot(0.5, 0, 1, -0.5, 2) // [0.5, 12.88, 0, -0.5, 2]
 * @example makeShot(0, Math.PI, 1, 0, 0) // null (backward)
 */
export function makeShot(v, angle, power, spin, ball) {
  const speed = ballSpeed(power, ball), du = Math.cos(angle) * speed, dv = Math.sin(angle) * speed;
  if (du <= 0) return null;
  return [quantize(v, 1e4), quantize(du, 1e4), quantize(dv, 1e4), quantize(spin, 1e4), ball];
}

/**
 * Pure function. A roll about to start: the ball let go at the foul line and the pins that stand (a boolean per spot). Same layout as bowling.js makeRoll: typed arrays
 * x (u), z (v), vx, vz, mass and `mode` of 11 bodies (0 is the ball, 1 to 10 the pins), `ball` mode, `hit` (the first pin touched, 0 for none) and `time`.
 *
 * @param {boolean[]} standing @param {number[]} shot - [v, du, dv, spin, ball]
 * @param {boolean} [bumpers] - rails fill the gutters (a kids' lane): the ball bounces off them and never drops into a gutter
 *
 * @example makeAlley(Array(10).fill(true), [0, 9, 0, 0, 2]).mass[0] // 3.8
 * @example makeAlley(Array(10).fill(true), [0, 9, 0, 0, 2], true).bumpers // true
 */
export function makeAlley(standing, shot, bumpers = false) {
  const [v, du, dv, spin, ball] = shot;
  const x = new Float64Array(11), z = new Float64Array(11), vx = new Float64Array(11), vz = new Float64Array(11), mass = new Float64Array(11).fill(PIN_MASS), mode = new Uint8Array(11);
  z[0] = v; vx[0] = du; vz[0] = dv; mass[0] = BALLS[ball].mass;
  SPOTS.forEach(([u, pv], i) => { x[i + 1] = u; z[i + 1] = pv; mode[i + 1] = standing[i] ? PIN.standing : PIN.absent; });
  return {x, z, vx, vz, mass, mode, spin, ball: BALL.rolling, hit: 0, time: 0, bumpers};
}

/** Command. Slows body `i` by drag over `dt` and stops it below STOP_SPEED. Mutates the roll. */
function slow(s, i, drag, dt) {
  const speed = Math.sqrt(s.vx[i] * s.vx[i] + s.vz[i] * s.vz[i]);
  if (speed === 0) return;
  const next = speed - drag * dt;
  if (next < STOP_SPEED) { s.vx[i] = 0; s.vz[i] = 0; return; }
  s.vx[i] *= next / speed; s.vz[i] *= next / speed;
}

/** Pure function. The hook's strength from 0 (before HOOK_FROM) to 1 (from HOOK_FULL) at `u` blocks from the foul line. @example hookRamp(10) // 0.5 */
const hookRamp = u => Math.min(1, Math.max(0, (u - HOOK_FROM) / (HOOK_FULL - HOOK_FROM)));

/**
 * Command. Moves the ball by `dt`: it slows, the hook bends it, and a ball whose middle is off the boards runs into the gutter and on to the pit. Mutates `s`.
 * Shared by the roll and the aim preview.
 */
function moveBall(s, dt) {
  slow(s, 0, BALL_DRAG, dt);
  if (s.ball === BALL.rolling) s.vz[0] += s.spin * HOOK * hookRamp(s.x[0]) * dt;
  s.x[0] += s.vx[0] * dt; s.z[0] += s.vz[0] * dt;
  if (s.bumpers && s.ball === BALL.rolling && Math.abs(s.z[0]) > LANE_HALF - BALL_R) { // a bumper: the ball is turned back at the rail
    const side = s.z[0] > 0 ? 1 : -1;
    s.z[0] = side * (LANE_HALF - BALL_R); s.vz[0] = -s.vz[0] * BUMPER_BOUNCE;
  }
  if (s.ball === BALL.rolling && (s.z[0] > LANE_HALF || s.z[0] < -LANE_HALF)) { // over the edge: it keeps its speed along the lane and drops into the gutter
    s.ball = BALL.gutter; s.vx[0] = Math.sqrt(s.vx[0] * s.vx[0] + s.vz[0] * s.vz[0]); s.vz[0] = s.z[0] > 0 ? GUTTER_DROP : -GUTTER_DROP;
  }
  if (s.ball === BALL.gutter) {
    const side = s.z[0] > 0 ? GUTTER_V : -GUTTER_V;
    if ((side > 0 && s.z[0] >= side) || (side < 0 && s.z[0] <= side)) { s.z[0] = side; s.vz[0] = 0; }
  }
  if (s.x[0] >= PIT_U || (s.vx[0] === 0 && s.vz[0] === 0)) s.ball = BALL.gone;
}

/** Command. The contact of bodies a and b (a circle each): pushes them apart and trades momentum; a hard enough hit knocks a standing pin. Mutates the roll. */
function touch(s, a, b) {
  const ra = a === 0 ? BALL_R : PIN_R, rb = PIN_R, dx = s.x[b] - s.x[a], dz = s.z[b] - s.z[a], d2 = dx * dx + dz * dz, reach = ra + rb;
  if (d2 >= reach * reach || d2 === 0) return;
  const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, approach = -((s.vx[b] - s.vx[a]) * nx + (s.vz[b] - s.vz[a]) * nz);
  if (a === 0 && s.hit === 0) s.hit = b;
  for (const k of [a, b]) if (s.mode[k] === PIN.standing && approach >= KNOCK_SPEED) s.mode[k] = PIN.knocked;
  const ia = s.mode[a] === PIN.standing ? 0 : 1 / s.mass[a], ib = s.mode[b] === PIN.standing ? 0 : 1 / s.mass[b], sum = ia + ib;
  if (sum === 0) return;
  const overlap = reach - d;
  s.x[a] -= nx * overlap * ia / sum; s.z[a] -= nz * overlap * ia / sum; s.x[b] += nx * overlap * ib / sum; s.z[b] += nz * overlap * ib / sum;
  if (approach <= 0) return;
  const j = (1 + BOUNCE) * approach / sum;
  s.vx[a] -= j * ia * nx; s.vz[a] -= j * ia * nz; s.vx[b] += j * ib * nx; s.vz[b] += j * ib * nz;
}

/**
 * Command. Advances a roll by `dt` seconds (use ALLEY_STEP): the ball rolls, hooks and drops into the gutter or the pit, hit pins fall and slide, pins knock pins.
 * Mutates `s`.
 *
 * @param {object} s - from makeAlley @param {number} dt
 */
export function stepAlley(s, dt) {
  s.time += dt;
  if (s.ball !== BALL.gone) moveBall(s, dt);
  for (let i = 1; i <= PIN_COUNT; i++) {
    if (s.mode[i] !== PIN.knocked) continue;
    slow(s, i, PIN_DRAG, dt);
    s.x[i] += s.vx[i] * dt; s.z[i] += s.vz[i] * dt;
    if (s.x[i] >= PIT_U || s.z[i] > LANE_HALF + PIN_R || s.z[i] < -LANE_HALF - PIN_R) s.mode[i] = PIN.gone; // into the pit or a gutter: down
  }
  if (s.ball === BALL.rolling) for (let i = 1; i <= PIN_COUNT; i++) if (s.mode[i] === PIN.standing || s.mode[i] === PIN.knocked) touch(s, 0, i);
  for (let i = 1; i <= PIN_COUNT; i++) {
    if (s.mode[i] !== PIN.knocked) continue;
    for (let j = 1; j <= PIN_COUNT; j++) if (j !== i && (s.mode[j] === PIN.standing || (s.mode[j] === PIN.knocked && j > i))) touch(s, i, j);
  }
}

/**
 * Query. Whether the roll is over: the ball is gone and no pin slides (bowling.js isSettled), or MAX_ROLL_S seconds have passed. The time limit has a hard reason:
 * a ball and a pin can touch forever with tiny pushes, and a shot that never ends would hold the lane for every player.
 *
 * @example alleySettled({time: 20, ball: 0, mode: new Uint8Array(11), vx: new Float64Array(11), vz: new Float64Array(11)}) // true
 */
export const alleySettled = s => s.time >= MAX_ROLL_S || isSettled(s);
/** Seconds after which a roll is over whatever is still moving. */
const MAX_ROLL_S = 15;

/**
 * Command. Runs a whole roll with the fixed step (tests, and the end of a shot a late player has to catch up with).
 *
 * @param {boolean[]} standing @param {number[]} shot @param {boolean} [bumpers] @returns {object} the settled roll
 */
export function playAlley(standing, shot, bumpers = false) {
  const s = makeAlley(standing, shot, bumpers);
  while (!alleySettled(s)) stepAlley(s, ALLEY_STEP);
  return s;
}

/**
 * Near-pure function (writes `out`). The path a ball would take with no pins in the way, as a flat list [u0, v0, u1, v1, ...] sampled every `dt` seconds until it reaches
 * the pit or stops, for the aim line. Returns how many points were written.
 *
 * @param {number[]} shot @param {number} dt @param {Float64Array} out - room for out.length / 2 points @param {boolean} [bumpers]
 * @returns {number} points written
 *
 * @example const out = new Float64Array(200); const n = previewBall([0, 9, 0, 0, 0], 0.05, out); [n > 10, out[0], out[1], out[2 * n - 2] >= 20] // [true, 0, 0, true]
 */
export function previewBall(shot, dt, out, bumpers = false) {
  const s = makeAlley(Array(PIN_COUNT).fill(false), shot, bumpers);
  let n = 0;
  while (n < out.length / 2 && s.ball !== BALL.gone) {
    out[2 * n] = s.x[0]; out[2 * n + 1] = s.z[0]; n++;
    moveBall(s, dt);
  }
  return n;
}

/** The patrons' throws: how far from the middle of the foul line they let go, how wide they miss the aim (blocks at the head pin), and their power range. */
const PATRON_V = 1.2, PATRON_MISS = 1.6, PATRON_POWER_MIN = 0.55, PATRON_POWER_RANGE = 0.45;
/** A share of the patrons' throws curve (a hook), and how hard. */
const PATRON_HOOK_SHARE = 0.3;

/**
 * Pure function. The shot of a patron bowling on a lane of the hall: let go anywhere on the foul line, aimed at the head pin with some miss, sometimes hooked, any ball.
 *
 * @param {() => number} rand - uniform in [0, 1)
 * @returns {number[]} makeShot numbers
 *
 * @example patronShot(() => 0.5) // [0, 11.224, 0, 0, 3]
 */
export function patronShot(rand) {
  const v = (rand() - 0.5) * 2 * PATRON_V, aim = Math.atan2(-v + (rand() - 0.5) * PATRON_MISS, HEAD_U);
  return makeShot(v, aim, PATRON_POWER_MIN + rand() * PATRON_POWER_RANGE, rand() < PATRON_HOOK_SHARE ? rand() - 0.5 : 0, Math.floor(rand() * BALLS.length));
}
