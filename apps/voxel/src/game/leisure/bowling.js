/**
 * Ten-pin bowling as pure functions: the scoring (strikes, spares, the three balls of the tenth frame), who rolls next, and the physics of one roll
 * (a ball, ten pins, a lane with gutters and a pit). Nothing here touches the world or the DOM; leisure/runtime.js draws it.
 *
 * Coordinates are deck-local: `u` runs from the front edge of the pin deck block toward the back wall (the lane behind it has negative u), `v` is
 * across the lane, 0 on its middle line (leisure/frame.js). Units are blocks and seconds.
 *
 * The roll is a fixed-step simulation that uses only + - * / and sqrt, so every player who runs the same launch gets the same pins (the shot
 * is sent over the network as its launch numbers, leisure/match.js).
 */
import {quantize} from "./frame.js";

export const PIN_COUNT = 10, FRAMES = 10;
/** The playable lane is 12 sixteenths wide (the gutters are the two sixteenths on each side); a ball that leaves it runs down the gutter at GUTTER_V. */
export const LANE_HALF = 0.375, GUTTER_V = 0.44;
/** Where the lane ends and the pit starts (u): a ball or pin that gets there is gone. */
export const PIT_U = 0.75;
/** Radius of the ball and of a pin (blocks): a toy-sized alley, so ten pins fit in the one block of the pin deck. */
export const BALL_R = 0.07, PIN_R = 0.045;
/** Rows of the triangle: the head pin's u, the gap between rows, and the gap between neighbours in a row. */
const HEAD_U = 0.14, ROW_GAP = 0.12, PIN_GAP = 0.14;
/** The speed of every throw (blocks per second): skill is the aim. */
export const BALL_SPEED = 5.5;
/** Masses, the bounce of a hit, and how fast a pin must be hit to fall (slower and it only rocks, the ball bounces off). */
const BALL_MASS = 2, PIN_MASS = 1, BOUNCE = 0.3, KNOCK_SPEED = 0.4;
/** Slowing down (blocks per second squared) of the ball on the lane and of a pin lying on the deck; below STOP_SPEED a thing stops. */
const BALL_DRAG = 0.12, PIN_DRAG = 6, STOP_SPEED = 0.02;
/** The fixed step of the roll (seconds). The same step on every machine is what keeps the players' pins the same. */
export const ROLL_STEP = 1 / 240;

/** Modes of a pin, and of the ball. */
export const PIN = {standing: 0, knocked: 1, gone: 2, absent: 3};
export const BALL = {rolling: 0, gutter: 1, gone: 2};

/**
 * Pure function. The ten pin spots [u, v], numbered the usual way: 1 at the front, then rows of 2, 3 and 4.
 *
 * @example pinSpots()[0] // [0.14, 0]
 * @example pinSpots().length // 10
 */
export function pinSpots() {
  const spots = [];
  for (let row = 0; row < 4; row++) for (let k = 0; k <= row; k++) spots.push([quantize(HEAD_U + row * ROW_GAP, 1e6), quantize((k - row / 2) * PIN_GAP, 1e6)]);
  return spots;
}
export const SPOTS = pinSpots();

/* ---------------------------------------------------------------- scoring ---------------------------------------------------------------- */

/**
 * Pure function. The rolls of every started frame, with the cumulative score of each frame that is settled (null while a strike or spare still waits
 * for its bonus balls), and the score so far.
 *
 * @param {number[]} rolls - pins knocked by each ball of one player, in order
 * @returns {{frames: {rolls: number[], score: number|null}[], total: number}}
 *
 * @example scoreGame([10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10]).total // 300
 * @example scoreGame([5, 5, 3, 0]).frames.map(f => f.score) // [13, 16]
 * @example scoreGame([10, 3]).frames.map(f => f.score) // [null, null]  (the strike waits for one more ball)
 * @example scoreGame(Array(20).fill(0)).total // 0
 */
export function scoreGame(rolls) {
  const frames = [];
  let i = 0, running = 0, known = true;
  for (let f = 0; f < FRAMES && i < rolls.length; f++) {
    const last = f === FRAMES - 1, a = rolls[i], b = rolls[i + 1];
    const strike = a === PIN_COUNT, spare = !strike && b !== undefined && a + b === PIN_COUNT;
    const take = last ? (strike || spare ? 3 : 2) : strike ? 1 : 2, bonus = last ? 0 : strike ? 2 : spare ? 1 : 0;
    const own = rolls.slice(i, i + take);
    known = known && own.length === take && rolls.length >= i + take + bonus; // a strike or spare waits for its bonus balls
    if (known) running += rolls.slice(i, i + take + bonus).reduce((sum, n) => sum + n, 0);
    frames.push({rolls: own, score: known ? running : null});
    i += take;
  }
  return {frames, total: running};
}

/**
 * Pure function. What a player rolls next: the frame (1 to 10), the ball of it (1 to 3), whether the pins are a fresh rack before it,
 * and whether the game is over for this player.
 *
 * @param {number[]} rolls
 * @returns {{frame: number, ball: number, fresh: boolean, over: boolean}}
 *
 * @example nextBall([]) // {frame: 1, ball: 1, fresh: true, over: false}
 * @example nextBall([7]) // {frame: 1, ball: 2, fresh: false, over: false}
 * @example nextBall([10]) // {frame: 2, ball: 1, fresh: true, over: false}
 * @example nextBall([10, 10, 10, 10, 10, 10, 10, 10, 10, 10]) // {frame: 10, ball: 2, fresh: true, over: false}
 * @example nextBall([10, 10, 10, 10, 10, 10, 10, 10, 10, 6, 4]) // {frame: 10, ball: 3, fresh: true, over: false}
 * @example nextBall([10, 10, 10, 10, 10, 10, 10, 10, 10, 6, 3]).over // true
 */
export function nextBall(rolls) {
  let i = 0;
  for (let f = 0; f < FRAMES - 1; f++) {
    if (i >= rolls.length) return {frame: f + 1, ball: 1, fresh: true, over: false};
    if (rolls[i] === PIN_COUNT) { i += 1; continue; }
    if (i + 1 >= rolls.length) return {frame: f + 1, ball: 2, fresh: false, over: false};
    i += 2;
  }
  const tenth = rolls.slice(i);
  if (tenth.length === 0) return {frame: FRAMES, ball: 1, fresh: true, over: false};
  if (tenth.length === 1) return {frame: FRAMES, ball: 2, fresh: tenth[0] === PIN_COUNT, over: false};
  const [a, b] = tenth;
  if (tenth.length === 2) {
    if (a === PIN_COUNT || a + b === PIN_COUNT) return {frame: FRAMES, ball: 3, fresh: a + b === PIN_COUNT || b === PIN_COUNT, over: false};
    return {frame: FRAMES, ball: 3, fresh: false, over: true};
  }
  return {frame: FRAMES, ball: 3, fresh: false, over: true};
}

/**
 * Pure function. The mark of one frame on a score card: X for a strike, 7/ for a spare, 72 for an open frame, - for no pins.
 *
 * @example frameMark([10]) // "X"
 * @example frameMark([7, 3]) // "7/"
 * @example frameMark([7, 2]) // "72"
 * @example frameMark([0, 9]) // "-9"
 * @example frameMark([10, 10, 5]) // "XX5"
 */
export function frameMark(rolls) {
  let out = "", rack = 0; // pins already down in the rack being bowled at
  for (const n of rolls) {
    if (n === PIN_COUNT && rack === 0) out += "X";
    else if (rack + n === PIN_COUNT) { out += "/"; rack = 0; continue; }
    else { out += n === 0 ? "-" : String(n); rack += n; continue; }
    rack = 0;
  }
  return out;
}

/* ---------------------------------------------------------------- the game of one or two players ---------------------------------------------------------------- */

/** Pure function. A fresh rack: ten standing pins. @example freshRack().length // 10 */
export const freshRack = () => Array(PIN_COUNT).fill(true);
/** Pure function. How many pins stand. @example countStanding([true, false, true]) // 2 */
export const countStanding = rack => rack.reduce((n, up) => n + (up ? 1 : 0), 0);

/**
 * Pure function. The start of a game for `players` people (1 or 2): no rolls, a fresh rack, the first player to roll.
 *
 * @example newGame(2) // {players: 2, rolls: [[], []], standing: [true, true, true, true, true, true, true, true, true, true], turn: 0, over: false, last: null}
 */
export const newGame = players => ({players, rolls: Array.from({length: players}, () => []), standing: freshRack(), turn: 0, over: false, last: null});

/**
 * Pure function. What happened with one ball, in words: Strike, Spare, Gutter ball or the number of pins.
 *
 * @param {number} before - pins standing before the ball @param {number} knocked - pins it knocked down
 *
 * @example describeRoll(10, 10) // "Strike!"
 * @example describeRoll(4, 4) // "Spare!"
 * @example describeRoll(10, 0) // "Gutter ball"
 * @example describeRoll(10, 7) // "7 pins"
 * @example describeRoll(2, 1) // "1 pin"
 */
export function describeRoll(before, knocked) {
  if (knocked === PIN_COUNT && before === PIN_COUNT) return "Strike!";
  if (knocked === before && before < PIN_COUNT) return "Spare!";
  if (knocked === 0) return "Gutter ball";
  return `${knocked} ${knocked === 1 ? "pin" : "pins"}`;
}

/**
 * Pure function. The game after one ball: `standingAfter` is the rack when the ball and the pins have come to rest. Records the ball, passes the turn
 * when the player's frame is over, and sets the next rack (a fresh one at the start of a frame, after a strike or a spare in the tenth, else what is left).
 *
 * @param {object} game - from newGame @param {boolean[]} standingAfter
 * @returns {object} the next game; `last` is {player, knocked, text}
 *
 * @example let g = newGame(1); for (let k = 0; k < 12; k++) g = applyRoll(g, freshRack().map(() => false)); scoreGame(g.rolls[0]).total // 300
 * @example applyRoll(newGame(2), [false, false, false, false, false, false, false, true, true, true]).turn // 0 (seven pins down: same player, second ball)
 * @example applyRoll(newGame(2), freshRack().map(() => false)).turn // 1 (a strike ends the frame)
 */
export function applyRoll(game, standingAfter) {
  const p = game.turn, before = countStanding(game.standing), knocked = before - countStanding(standingAfter);
  const rolls = game.rolls.map((r, i) => i === p ? [...r, knocked] : r);
  const was = nextBall(game.rolls[p]), now = nextBall(rolls[p]);
  const frameEnded = now.over || now.frame !== was.frame;
  const over = rolls.every(r => nextBall(r).over);
  const turn = frameEnded && !over ? (p + 1) % game.players : p;
  const standing = frameEnded || over || now.fresh ? freshRack() : standingAfter;
  return {players: game.players, rolls, standing, turn, over, last: {player: p, knocked, text: describeRoll(before, knocked)}};
}

/**
 * Pure function. The lines of the score board: a row per player with the marks of every started frame and the total.
 *
 * @param {object} game @param {string[]} names
 *
 * @example scoreLines(applyRoll(newGame(1), freshRack().map(() => false)), ["Ann"]) // ["Ann  X   = 0"]
 */
export function scoreLines(game, names) {
  return game.rolls.map((r, i) => {
    const s = scoreGame(r);
    return `${names[i].padEnd(6)}${s.frames.map(f => frameMark(f.rolls).padEnd(3)).join(" ")} = ${s.total}`;
  });
}

/**
 * Pure function. The result of a finished game in words: every total, and who won.
 *
 * @example resultLine(applyRoll(newGame(1), freshRack().map(() => false)), ["You"]) // "You 0"
 * @example resultLine({players: 2, rolls: [[10, 10, 10], [3, 4]]}, ["Ann", "Bo"]) // "Ann 30, Bo 7. Ann wins"
 * @example resultLine({players: 2, rolls: [[3, 4], [3, 4]]}, ["Ann", "Bo"]) // "Ann 7, Bo 7. A tie"
 */
export function resultLine(game, names) {
  const totals = game.rolls.map(r => scoreGame(r).total), best = Math.max(...totals), winners = totals.flatMap((t, i) => t === best ? [i] : []);
  const tally = names.map((n, i) => `${n} ${totals[i]}`).join(", ");
  if (game.players === 1) return tally;
  return winners.length === 1 ? `${tally}. ${names[winners[0]]} wins` : `${tally}. A tie`;
}

/* ---------------------------------------------------------------- a throw ---------------------------------------------------------------- */

/**
 * Pure function. The launch of a ball released at (u0, v0) toward the point (ua, va) of the lane: a position and a velocity, rounded so that every
 * player gets the same numbers. The ball is released on the lane (v0 is kept inside it). Returns null when the target is not ahead of the ball.
 *
 * @example launchToward(-3, 0, 0.5, 0) // {u: -3, v: 0, du: 5.5, dv: 0}
 * @example launchToward(-3, 0, -4, 0) // null (behind)
 * @example launchToward(-3, 0.9, 0.5, 0).v // 0.375
 */
export function launchToward(u0, v0, ua, va) {
  const v = Math.max(-LANE_HALF, Math.min(LANE_HALF, v0)), du = ua - u0, dv = va - v;
  if (du <= 0) return null;
  const length = Math.sqrt(du * du + dv * dv);
  return {u: quantize(u0, 1e4), v: quantize(v, 1e4), du: quantize(du / length * BALL_SPEED, 1e4), dv: quantize(dv / length * BALL_SPEED, 1e4)};
}

/**
 * Pure function. A roll about to start: the ball at its launch and the pins that stand (a boolean per spot).
 *
 * @param {boolean[]} standing @param {{u: number, v: number, du: number, dv: number}} launch
 * @returns {object} the roll: typed arrays x (u), z (v), vx, vz of 11 bodies (0 is the ball, 1 to 10 the pins), `mode` of the pins, `ball` mode, `hit` (the number of the first pin touched, 0 for none)
 */
export function makeRoll(standing, launch) {
  const x = new Float64Array(11), z = new Float64Array(11), vx = new Float64Array(11), vz = new Float64Array(11), mode = new Uint8Array(11);
  x[0] = launch.u; z[0] = launch.v; vx[0] = launch.du; vz[0] = launch.dv;
  SPOTS.forEach(([u, v], i) => { x[i + 1] = u; z[i + 1] = v; mode[i + 1] = standing[i] ? PIN.standing : PIN.absent; });
  return {x, z, vx, vz, mode, ball: BALL.rolling, hit: 0, time: 0};
}

/** Command. Slows body `i` by drag over `dt` and stops it below STOP_SPEED. Mutates the roll. */
function slow(s, i, drag, dt) {
  const speed = Math.sqrt(s.vx[i] * s.vx[i] + s.vz[i] * s.vz[i]);
  if (speed === 0) return;
  const next = speed - drag * dt;
  if (next < STOP_SPEED) { s.vx[i] = 0; s.vz[i] = 0; return; }
  s.vx[i] *= next / speed; s.vz[i] *= next / speed;
}

/** Command. The contact of bodies a and b (a circle each): pushes them apart and trades momentum; a hard enough hit knocks a standing pin. Mutates the roll. */
function touch(s, a, b) {
  const ra = a === 0 ? BALL_R : PIN_R, rb = b === 0 ? BALL_R : PIN_R, dx = s.x[b] - s.x[a], dz = s.z[b] - s.z[a], d2 = dx * dx + dz * dz, reach = ra + rb;
  if (d2 >= reach * reach || d2 === 0) return;
  const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, approach = -((s.vx[b] - s.vx[a]) * nx + (s.vz[b] - s.vz[a]) * nz);
  if (a === 0 && s.hit === 0) s.hit = b;
  for (const k of [a, b]) if (s.mode[k] === PIN.standing && approach >= KNOCK_SPEED) s.mode[k] = PIN.knocked;
  const ia = s.mode[a] === PIN.standing ? 0 : 1 / (a === 0 ? BALL_MASS : PIN_MASS), ib = s.mode[b] === PIN.standing ? 0 : 1 / (b === 0 ? BALL_MASS : PIN_MASS), sum = ia + ib;
  if (sum === 0) return;
  const overlap = reach - d;
  s.x[a] -= nx * overlap * ia / sum; s.z[a] -= nz * overlap * ia / sum; s.x[b] += nx * overlap * ib / sum; s.z[b] += nz * overlap * ib / sum;
  if (approach <= 0) return;
  const j = (1 + BOUNCE) * approach / sum;
  s.vx[a] -= j * ia * nx; s.vz[a] -= j * ia * nz; s.vx[b] += j * ib * nx; s.vz[b] += j * ib * nz;
}

/**
 * Command. Advances a roll by `dt` seconds (use ROLL_STEP): the ball rolls and drops into the gutter or the pit, hit pins fall and slide, pins knock
 * pins. Mutates `s`.
 *
 * @param {object} s - from makeRoll @param {number} dt
 */
export function stepRoll(s, dt) {
  s.time += dt;
  if (s.ball !== BALL.gone) {
    slow(s, 0, BALL_DRAG, dt);
    s.x[0] += s.vx[0] * dt; s.z[0] += s.vz[0] * dt;
    if (s.ball === BALL.rolling && (s.z[0] > LANE_HALF || s.z[0] < -LANE_HALF)) { // over the edge: it runs down the gutter, straight on, at the speed it had
      s.ball = BALL.gutter; s.vx[0] = Math.sqrt(s.vx[0] * s.vx[0] + s.vz[0] * s.vz[0]); s.vz[0] = 0; s.z[0] = s.z[0] > 0 ? GUTTER_V : -GUTTER_V;
    }
    if (s.x[0] >= PIT_U || (s.vx[0] === 0 && s.vz[0] === 0)) s.ball = BALL.gone;
  }
  for (let i = 1; i <= PIN_COUNT; i++) {
    if (s.mode[i] !== PIN.knocked) continue;
    slow(s, i, PIN_DRAG, dt);
    s.x[i] += s.vx[i] * dt; s.z[i] += s.vz[i] * dt;
    if (s.x[i] >= PIT_U || s.z[i] > LANE_HALF || s.z[i] < -LANE_HALF) s.mode[i] = PIN.gone;
  }
  if (s.ball === BALL.rolling) for (let i = 1; i <= PIN_COUNT; i++) if (s.mode[i] === PIN.standing || s.mode[i] === PIN.knocked) touch(s, 0, i);
  for (let i = 1; i <= PIN_COUNT; i++) {
    if (s.mode[i] !== PIN.knocked) continue;
    for (let j = 1; j <= PIN_COUNT; j++) if (j !== i && (s.mode[j] === PIN.standing || (s.mode[j] === PIN.knocked && j > i))) touch(s, i, j);
  }
}

/** Query. Whether the roll is over: the ball is gone and no pin is still sliding. @param {object} s @returns {boolean} */
export function isSettled(s) {
  if (s.ball !== BALL.gone) return false;
  for (let i = 1; i <= PIN_COUNT; i++) if (s.mode[i] === PIN.knocked && (s.vx[i] !== 0 || s.vz[i] !== 0)) return false;
  return true;
}

/** Query. The rack after a roll: a pin stands if it stood at the start and was never knocked. @param {object} s @returns {boolean[]} */
export const standingAfter = s => Array.from({length: PIN_COUNT}, (_, i) => s.mode[i + 1] === PIN.standing);

/**
 * Command. Runs a whole roll with the fixed step. Used by the tests and by a player's client to find the end of a shot at once.
 *
 * @param {boolean[]} standing @param {object} launch @returns {object} the settled roll
 */
export function playRoll(standing, launch) {
  const s = makeRoll(standing, launch);
  while (!isSettled(s)) stepRoll(s, ROLL_STEP);
  return s;
}
