/**
 * Pool as pure functions: the table, the physics of the balls (2D discs with rolling drag, cushions, pockets and equal-mass collisions) and the rules
 * of "pot your colour, then the black": reds and yellows, the cue ball, the black ball 8. Nothing here touches the world or the DOM; leisure/runtime.js
 * draws it.
 *
 * Coordinates are table-local blocks (leisure/frame.js): `u` along the long side from 0 to 2, `v` across from 0 to 1 (the table is two blocks long and
 * one wide, the two halves of the pool table blocks). The cloth runs from RAIL to 2 - RAIL in u and from RAIL to 1 - RAIL in v.
 *
 * The balls use only + - * / and sqrt in a fixed step, so every player who runs the same shot from the same table gets the same result.
 *
 * Rules (a short pub game): the first player to pot a colour on an open table takes that colour. You keep the turn while you pot your colour. A foul (the cue
 * ball potted, no ball touched, or the wrong ball touched first) gives the turn to the other player and puts the cue ball back on the head spot. Pot the black
 * after all of your colour is down and you win; pot it earlier, or pot it with the cue ball, and you lose. On your own the same rules are a practice table.
 */
import {requireFinite} from "../finite.js";
import {quantize} from "./frame.js";

export const BALL_COUNT = 16, CUE = 0, BLACK = 8;
/** Length and width of the table and the width of the rail plus cushion on every side (3 sixteenths of a block). */
export const LENGTH = 2, WIDTH = 1, RAIL = 0.1875;
/** Radius of a ball. A little under 6 cm at one block per metre. */
export const BALL_R = 0.032;
/** Slowing down of a rolling ball (blocks per second squared); below STOP_SPEED a ball stops. */
const DRAG = 0.5, STOP_SPEED = 0.01;
/** How much speed a ball keeps when it bounces off a cushion, and off another ball. */
const CUSHION_KEEP = 0.75, BALL_KEEP = 0.95;
/** The hardest stroke (blocks per second). A hard technical reason: a ball must move less than its radius per step, or it can pass through another. */
export const MAX_SPEED = 4;
/** A stroke is the distance from the cue ball to the aim point times this (blocks per second per block of distance), up to MAX_SPEED. */
const STROKE_PER_BLOCK = 2.2;
/** The aim distance (blocks) from the cue ball at which a stroke is already the hardest: the aim line is drawn no longer than this. */
export const FULL_POWER_REACH = MAX_SPEED / STROKE_PER_BLOCK;
/** The fixed step of the simulation (seconds). */
export const POOL_STEP = 1 / 240;
/** Where the cue ball starts (the head spot) and where the apex of the triangle sits (the foot spot). */
export const HEAD = [0.5, 0.5], FOOT = [1.35, 0.5];
/** The pockets: [u, v, reach]. A ball whose centre comes within `reach` of the point is potted. Corners at the corners of the cloth, sides at the middle of the long rails. */
export const POCKETS = [
  [RAIL, RAIL, 0.19], [LENGTH - RAIL, RAIL, 0.19], [RAIL, WIDTH - RAIL, 0.19], [LENGTH - RAIL, WIDTH - RAIL, 0.19],
  [LENGTH / 2, RAIL, 0.13], [LENGTH / 2, WIDTH - RAIL, 0.13],
];
const CLOTH = {u0: RAIL + BALL_R, u1: LENGTH - RAIL - BALL_R, v0: RAIL + BALL_R, v1: WIDTH - RAIL - BALL_R};

/** Names of the two colours, by group number. */
export const GROUP_NAMES = ["Reds", "Yellows"];

/**
 * Pure function. The group of a ball: 0 for the reds (1 to 7), 1 for the yellows (9 to 15), 2 for the black, 3 for the cue ball.
 *
 * @example groupOf(3) // 0
 * @example groupOf(12) // 1
 * @example groupOf(8) // 2
 * @example groupOf(0) // 3
 */
export const groupOf = i => i === CUE ? 3 : i === BLACK ? 2 : i < BLACK ? 0 : 1;

/**
 * Pure function. The 15 spots of the triangle, row by row, apex first.
 *
 * @example rackSpots().length // 15
 * @example rackSpots()[0] // [1.35, 0.5]
 */
export function rackSpots() {
  const gap = 2 * BALL_R + 0.0005, row = gap * 0.866025403784, out = [];
  for (let r = 0; r < 5; r++) for (let k = 0; k <= r; k++) out.push([quantize(FOOT[0] + r * row, 1e6), quantize(FOOT[1] + (k - r / 2) * gap, 1e6)]);
  return out;
}

/**
 * Pure function. The balls at the start: the cue ball on the head spot, the black in the middle of the third row, reds and yellows alternating
 * round it. A ball that is off the table is null.
 *
 * @returns {(number[]|null)[]} 16 positions [u, v]
 * @example startBalls()[0] // [0.5, 0.5]
 * @example startBalls()[8] // the middle of the third row
 */
export function startBalls() {
  const spots = rackSpots(), balls = Array(BALL_COUNT).fill(null);
  balls[CUE] = [...HEAD];
  const black = 4; // the middle of the third row (spots 3, 4, 5)
  balls[BLACK] = spots[black];
  let red = 1, yellow = 9, next = 0;
  spots.forEach((spot, k) => { if (k === black) return; balls[next++ % 2 === 0 ? red++ : yellow++] = spot; });
  return balls;
}

/* ---------------------------------------------------------------- rules ---------------------------------------------------------------- */

/**
 * Pure function. A new game for `players` people (1 or 2): the balls racked, the table open, the first player to shoot.
 *
 * @example newGame(2).groups // [null, null]
 * @example newGame(1).players // 1
 */
export const newGame = players => ({players, balls: startBalls(), groups: [null, null], turn: 0, shots: 0, over: false, winner: -1, last: null});

/** Pure function. Whether all balls of a group are off the table. @example allDown({balls: startBalls()}, 0) // false */
export const allDown = (game, group) => game.balls.every((b, i) => b === null || groupOf(i) !== group);

/**
 * Pure function. Why a first touch is a foul, or null when it is fine: none at all, the black before your colour is down, the other colour, the black on an open table.
 *
 * @example firstTouchFoul(newGame(2), -1) // "no ball hit"
 * @example firstTouchFoul(newGame(2), 8) // "the black first"
 * @example firstTouchFoul(newGame(2), 3) // null (the table is open)
 */
export function firstTouchFoul(game, first) {
  if (first < 0) return "no ball hit";
  const mine = game.groups[game.turn], g = groupOf(first);
  if (mine === null) return g === 2 ? "the black first" : null;
  if (g === 2) return allDown(game, mine) ? null : "the black before your colour";
  return g === mine ? null : "the wrong colour first";
}

/**
 * Pure function. Where the cue ball goes back to after a foul: the head spot, or the first free place along the head line if a ball sits there.
 *
 * @param {(number[]|null)[]} balls
 * @example cueSpot(startBalls()) // [0.5, 0.5]
 */
export function cueSpot(balls) {
  const spot = [...HEAD];
  while (balls.some((b, i) => i !== CUE && b && (b[0] - spot[0]) ** 2 + (b[1] - spot[1]) ** 2 < (2 * BALL_R) ** 2)) spot[0] -= 2 * BALL_R;
  return spot;
}

/**
 * Pure function. The game after one shot has come to rest. `report` says what the sim saw: the first ball the cue ball touched (-1 for none), the balls
 * potted in order, and where every ball stopped.
 *
 * @param {object} game @param {{first: number, potted: number[], balls: (number[]|null)[]}} report @param {string[]} names
 * @returns {object} the next game; `last` holds `text` for the table and who shot
 *
 * @example const g = applyShot(newGame(2), {first: 1, potted: [], balls: newGame(2).balls}, ["Ann", "Bo"]); g.turn // 1 (nothing potted: the other player)
 * @example const r = newGame(2); const b = r.balls.map((p, i) => i === 3 ? null : p); applyShot(r, {first: 3, potted: [3], balls: b}, ["Ann", "Bo"]).groups // [0, 1]
 * @example applyShot(newGame(2), {first: 1, potted: [0], balls: newGame(2).balls}, ["Ann", "Bo"]).last.text // "Foul: cue ball potted. Bo to shoot"
 */
export function applyShot(game, report, names) {
  const p = game.turn, q = game.players === 2 ? 1 - p : p, who = names[p], s = who === "You" ? "" : "s"; // "You win", "Ann wins"
  const cuePotted = report.potted.includes(CUE), balls = report.balls.map(b => b && [...b]);
  const foul = cuePotted ? "cue ball potted" : firstTouchFoul(game, report.first);
  const down = report.potted.filter(i => i !== CUE);
  const base = {players: game.players, groups: [...game.groups], shots: game.shots + 1, over: false, winner: -1};
  if (down.includes(BLACK)) {
    if (game.shots === 0) { balls[BLACK] = rackSpots()[4]; } // the black on the break is put back on its spot
    else {
      const mine = game.groups[p], legal = !foul && mine !== null && allDown(game, mine);
      const winner = legal ? p : q, text = legal ? `${who} potted the black and win${s}!` : game.players === 2 ? `${who} lost the black${foul ? ` (${foul})` : " too soon"}. ${names[q]} wins!` : `The black went down too soon`;
      return {...base, balls, turn: p, over: true, winner: game.players === 2 || legal ? winner : -1, last: {player: p, text}};
    }
  }
  const groups = base.groups;
  if (!foul && groups[p] === null) {
    const first = down.find(i => groupOf(i) < 2);
    if (first !== undefined) { groups[p] = groupOf(first); if (game.players === 2) groups[q] = 1 - groups[p]; }
  }
  const keep = !foul && down.some(i => groupOf(i) === groups[p]);
  if (cuePotted) balls[CUE] = cueSpot(balls);
  const turn = foul || !keep ? q : p;
  const text = foul ? `Foul: ${foul}. ${game.players === 2 ? `${names[q]} to shoot` : "Try again"}`
    : keep ? `${who} potted ${down.length === 1 ? "a ball" : `${down.length} balls`}${groups[p] !== game.groups[p] ? ` and take${s} the ${GROUP_NAMES[groups[p]].toLowerCase()}` : ""}`
    : `Nothing potted. ${game.players === 2 ? `${names[q]} to shoot` : "Again"}`;
  return {...base, balls, groups, turn, last: {player: p, text}};
}

/**
 * Pure function. The lines of the board over the table: each player with their colour and balls left, and whose shot it is.
 *
 * @example poolLines(newGame(2), ["Ann", "Bo"]) // ["Ann: open table", "Bo: open table", "Ann to shoot"]
 */
export function poolLines(game, names) {
  const left = g => game.balls.filter((b, i) => b && groupOf(i) === g).length;
  const rows = names.map((name, i) => game.groups[i] === null ? `${name}: open table` : `${name}: ${GROUP_NAMES[game.groups[i]]}, ${left(game.groups[i])} left`);
  return [...rows, game.over ? (game.winner >= 0 ? `${names[game.winner]} wins` : "Game over") : `${names[game.turn]} to shoot`];
}

/* ---------------------------------------------------------------- a stroke ---------------------------------------------------------------- */

/**
 * Pure function. The stroke from the cue ball toward an aim point on the cloth: [vx, vz], rounded so every player gets the same numbers. The farther the
 * aim point, the harder the stroke, up to MAX_SPEED. Null when the aim point is on the cue ball.
 *
 * @param {number[]} cue - [u, v] @param {number[]} aim - [u, v]
 *
 * @example strokeToward([0.5, 0.5], [1.5, 0.5]) // [2.2, 0]
 * @example strokeToward([0.5, 0.5], [5.5, 0.5]) // [4, 0]
 * @example strokeToward([0.5, 0.5], [0.5, 0.5]) // null
 */
export function strokeToward(cue, aim) {
  const du = aim[0] - cue[0], dv = aim[1] - cue[1], d = Math.sqrt(du * du + dv * dv);
  if (d < 1e-6) return null;
  const speed = Math.min(MAX_SPEED, d * STROKE_PER_BLOCK);
  return [quantize(du / d * speed, 1e4), quantize(dv / d * speed, 1e4)];
}

/**
 * Pure function. The sim of a shot about to start: the balls where they lie and the cue ball moving at (vx, vz).
 *
 * @param {(number[]|null)[]} balls @param {number} vx @param {number} vz
 * @returns {object} typed arrays x (u), z (v), vx, vz and `on` (1 on the table) of 16 balls, `first` (the first ball the cue ball touched, -1 for none), `potted` (ball numbers in order) and `pots`
 */
export function makeShot(balls, vx, vz) {
  const s = {x: new Float64Array(BALL_COUNT), z: new Float64Array(BALL_COUNT), vx: new Float64Array(BALL_COUNT), vz: new Float64Array(BALL_COUNT), on: new Uint8Array(BALL_COUNT), first: -1, potted: new Int8Array(BALL_COUNT), pots: 0, time: 0};
  balls.forEach((b, i) => { if (b) { s.x[i] = b[0]; s.z[i] = b[1]; s.on[i] = 1; } });
  s.vx[CUE] = vx; s.vz[CUE] = vz;
  return s;
}

/** Command. Slows ball `i` by the drag of the cloth. Mutates the shot. */
function roll(s, i, dt) {
  const speed = Math.sqrt(s.vx[i] * s.vx[i] + s.vz[i] * s.vz[i]);
  if (speed === 0) return;
  const next = speed - DRAG * dt;
  if (next < STOP_SPEED) { s.vx[i] = 0; s.vz[i] = 0; return; }
  s.vx[i] *= next / speed; s.vz[i] *= next / speed;
}

/**
 * Command. Advances a shot by `dt` seconds (use POOL_STEP): balls roll, drop into pockets, bounce off cushions and off each other. Mutates `s`.
 *
 * @param {object} s - from makeShot @param {number} dt
 */
export function stepShot(s, dt) {
  s.time += dt;
  for (let i = 0; i < BALL_COUNT; i++) {
    if (!s.on[i]) continue;
    roll(s, i, dt);
    s.x[i] += s.vx[i] * dt; s.z[i] += s.vz[i] * dt;
    for (const [pu, pv, reach] of POCKETS) {
      const du = s.x[i] - pu, dv = s.z[i] - pv;
      if (du * du + dv * dv < reach * reach) { s.on[i] = 0; s.vx[i] = 0; s.vz[i] = 0; s.potted[s.pots++] = i; break; }
    }
    if (!s.on[i]) continue;
    if (s.x[i] < CLOTH.u0) { s.x[i] = CLOTH.u0; if (s.vx[i] < 0) s.vx[i] = -s.vx[i] * CUSHION_KEEP; } else if (s.x[i] > CLOTH.u1) { s.x[i] = CLOTH.u1; if (s.vx[i] > 0) s.vx[i] = -s.vx[i] * CUSHION_KEEP; }
    if (s.z[i] < CLOTH.v0) { s.z[i] = CLOTH.v0; if (s.vz[i] < 0) s.vz[i] = -s.vz[i] * CUSHION_KEEP; } else if (s.z[i] > CLOTH.v1) { s.z[i] = CLOTH.v1; if (s.vz[i] > 0) s.vz[i] = -s.vz[i] * CUSHION_KEEP; }
  }
  const reach = 2 * BALL_R;
  for (let i = 0; i < BALL_COUNT; i++) {
    if (!s.on[i]) continue;
    for (let j = i + 1; j < BALL_COUNT; j++) {
      if (!s.on[j]) continue;
      const dx = s.x[j] - s.x[i], dz = s.z[j] - s.z[i], d2 = dx * dx + dz * dz;
      if (d2 >= reach * reach || d2 === 0) continue;
      const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, push = (reach - d) / 2;
      s.x[i] -= nx * push; s.z[i] -= nz * push; s.x[j] += nx * push; s.z[j] += nz * push;
      if (i === CUE && s.first < 0) s.first = j;
      const approach = -((s.vx[j] - s.vx[i]) * nx + (s.vz[j] - s.vz[i]) * nz);
      if (approach <= 0) continue;
      const J = (1 + BALL_KEEP) * approach / 2;
      s.vx[i] -= J * nx; s.vz[i] -= J * nz; s.vx[j] += J * nx; s.vz[j] += J * nz;
    }
  }
}

/** Query. Whether every ball has stopped. @param {object} s @returns {boolean} */
export function isStill(s) {
  for (let i = 0; i < BALL_COUNT; i++) if (s.on[i] && (s.vx[i] !== 0 || s.vz[i] !== 0)) return false;
  return true;
}

/** Query. What a finished shot saw, for `applyShot`: the first ball the cue ball touched, the balls potted in order, and where every ball lies (rounded). @param {object} s */
export function shotReport(s) {
  return {first: s.first, potted: Array.from(s.potted.subarray(0, s.pots)), balls: Array.from({length: BALL_COUNT}, (_, i) => s.on[i] ? [quantize(s.x[i], 1e6), quantize(s.z[i], 1e6)] : null)};
}

/**
 * Command. Runs a whole shot with the fixed step and returns its report. Used by the tests and by watchers who join at the end of one.
 *
 * @param {(number[]|null)[]} balls @param {number} vx @param {number} vz
 */
export function playShot(balls, vx, vz) {
  requireFinite("playShot", vx, vz); // a NaN speed is never exactly 0: the table never comes to rest
  const s = makeShot(balls, vx, vz);
  while (!isStill(s)) stepShot(s, POOL_STEP);
  return shotReport(s);
}
