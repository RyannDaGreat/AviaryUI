/**
 * Where the plowland's people and ox are, as pure functions of the cycle day (rules.js). Everything is in the field's own frame: `x` along a row
 * (cells 0..LENGTH), `v` across the rows (row r is centred at r + 0.5), the gate on the v = ROWS + 4 side. scenes.js turns these into world points.
 */
import {alongPolyline, cumulative} from "../finds/motion.js";
import {ROWS, LENGTH, CYCLE_DAYS, HARVEST, PLOW, SOW, PLOWMAN_BEHIND, PASS_FILL, WORK_HOURS, passPosition} from "./rules.js";

/** The ox rests at the head of row 0, facing along the row. */
export const OX_REST = {x: 0, v: 0.5};
/** The way back for the ox after the last row: round the west headland to the head of row 0, and its walking speed (blocks per second). */
const OX_RETURN = [[0, ROWS + 0.5], [-1.5, ROWS + 0.5], [-1.5, 0.5], [0, 0.5]], OX_WALK = 1.2;
/** Days (of the 0..1 day) a worker takes to walk in from the gate before the working hours and back after them. */
export const COMMUTE = 0.012;
/** Step (in passes' own units, 0..1 of a row) used to read a heading off a position. */
const HEADING_STEP = 0.01;
/** Days before a pass the farmer sets off for its start from wherever the stroll has taken him (about 9 seconds at 720 s a day). */
const WALK_LEAD = 0.012;
/** Seconds a stroll along the rows and back takes while the farmer tends. */
const TEND_PERIOD = 90;
/** The passes in the order they run in a cycle, each with its name. */
const PASSES = [["harvest", HARVEST], ["plow", PLOW], ["sow", SOW]];

/** Pure function. Days a pass takes. @example passEnd(PLOW) // 0.22 */
export const passEnd = p => p.start + ROWS * p.per;

/**
 * Pure function. The position and heading of a worker on a pass at a cycle day (the start and end of the pass clamp).
 *
 * @param {{start: number, per: number}} pass @param {number} c - cycle day
 * @returns {{x: number, v: number, dx: number, dv: number}} heading (dx, dv) is a unit vector in the field frame
 *
 * @example onPass(PLOW, PLOW.start + PLOW.per * 0.4) // {x: 4.8, v: 0.5, dx: 1, dv: 0}
 */
export function onPass(pass, c) {
  const k = Math.min(ROWS - 1e-9, Math.max(0, (c - pass.start) / pass.per)), row = Math.floor(k), u = k - row;
  const here = passPosition({row, u}), ahead = u + HEADING_STEP < 1 ? passPosition({row, u: u + HEADING_STEP}) : here, back = passPosition({row, u: Math.max(0, u - HEADING_STEP)});
  const [a, b] = ahead === here ? [back, here] : [here, ahead], dx = b.x - a.x, dv = b.v - a.v, len = Math.hypot(dx, dv) || 1;
  return {x: here.x, v: here.v, dx: dx / len, dv: dv / len};
}

/**
 * Pure function. The ox: at the head of row 0 resting, pulling the plow along the rows during the plow pass, and walking back round the headland
 * after the last row.
 *
 * @param {number} c - cycle day @param {number} daySeconds
 * @returns {{x: number, v: number, dx: number, dv: number, state: "rest"|"plow"|"return"}}
 *
 * @example oxAt(0.5, 720).state // "rest"
 * @example oxAt(0.15, 720).state // "plow"
 */
export function oxAt(c, daySeconds) {
  if (c >= PLOW.start && c < passEnd(PLOW)) return {...onPass(PLOW, c), state: "plow"};
  const cum = cumulative(OX_RETURN), back = (c - passEnd(PLOW)) * daySeconds * OX_WALK;
  if (c >= passEnd(PLOW) && back < cum[cum.length - 1]) {
    const p = alongPolyline(OX_RETURN, cum, back);
    return {x: p.x, v: p.z, dx: p.dx, dv: p.dz, state: "return"};
  }
  return {...OX_REST, dx: 1, dv: 0, state: "rest"};
}

/**
 * Pure function. The farmer: walks the rows cutting, behind the plow, and sowing, tending a spot between passes and walking to the next pass's
 * start in time to begin it.
 *
 * @param {number} c - cycle day @param {number} daySeconds
 * @returns {{x: number, v: number, dx: number, dv: number, state: "harvest"|"plow"|"sow"|"walk"|"tend"}}
 *
 * @example farmerAt(0.05, 720).state // "harvest"
 * @example farmerAt(0.5, 720).state // "tend"
 */
export function farmerAt(c, daySeconds) {
  for (const [name, pass] of PASSES) {
    if (c >= pass.start && c < workEnd(name, pass)) return {...(name === "plow" ? plowman(c, daySeconds) : onPass(pass, c)), state: name};
  }
  const cycle = PASSES.map(([name, pass]) => ({name, pass, start: pass.start, end: workEnd(name, pass)}));
  const k = cycle.findIndex(t => t.start > c), idx = k < 0 ? 0 : k, next = cycle[idx], last = cycle[(idx + cycle.length - 1) % cycle.length];
  const nextStart = next.start + (k < 0 ? CYCLE_DAYS : 0), lastEnd = last.end + (k === 0 ? -CYCLE_DAYS : 0), to = startPoint(next, daySeconds);
  const tend = day => tendAt(day - lastEnd, daySeconds, endPoint(last));
  const depart = Math.max(lastEnd, nextStart - WALK_LEAD);
  if (c < depart) return {...tend(c), state: "tend"};
  const from = tend(depart), dist = Math.hypot(to.x - from.x, to.v - from.v) || 1, t = (c - depart) / (nextStart - depart);
  return {x: from.x + (to.x - from.x) * t, v: from.v + (to.v - from.v) * t, dx: (to.x - from.x) / dist, dv: (to.v - from.v) / dist, state: "walk"};
}

/**
 * Pure function. The farmer's tending between passes: a slow stroll along the south edge of the rows and back, starting from where the last pass
 * ended (so the walk into it is continuous).
 *
 * @param {number} days - days since the last pass ended @param {number} daySeconds @param {{x: number, v: number}} from
 * @returns {{x: number, v: number, dx: number, dv: number}}
 *
 * @example tendAt(0, 720, {x: 0, v: 6.5}).x // 0
 */
export function tendAt(days, daySeconds, from) {
  const phase = (days * daySeconds / TEND_PERIOD) % 1, tri = phase < 0.5 ? phase * 2 : 2 - phase * 2;
  return {x: from.x + (LENGTH - from.x) * tri, v: from.v, dx: phase < 0.5 ? 1 : -1, dv: 0};
}

/** Pure function. When the farmer is done with a pass: the plowman follows the plow in after its last row. */
const workEnd = (name, pass) => passEnd(pass) + (name === "plow" ? PLOWMAN_BEHIND / (LENGTH / (PASS_FILL * PLOW.per)) : 0);
/** Pure function. Where a pass ends (the worker is there when it is over). */
const endPoint = t => { const p = onPass(t.pass, passEnd(t.pass)); return {x: p.x, v: p.v}; };
/** Pure function. Where a pass starts for its worker: the plowman starts behind the ox. */
const startPoint = (t, daySeconds) => { const p = t.name === "plow" ? plowman(t.start, daySeconds) : onPass(t.pass, t.start); return {x: p.x, v: p.v}; };

/**
 * Pure function. The plowman: where the ox was PLOWMAN_BEHIND blocks of the way ago (by time), and straight behind the ox at the start of row 0.
 *
 * @example plowman(PLOW.start, 720).x // -4.1
 */
export function plowman(c, daySeconds) {
  const blocksPerDay = LENGTH / (PASS_FILL * PLOW.per), lag = PLOWMAN_BEHIND / blocksPerDay, ox = onPass(PLOW, c);
  if (c - lag < PLOW.start) return {...ox, x: ox.x - PLOWMAN_BEHIND * ox.dx, v: ox.v - PLOWMAN_BEHIND * ox.dv};
  return onPass(PLOW, c - lag);
}

/**
 * Pure function. How far a worker is along the walk from the gate (0) to the field (1) at a time of day: they come in before the working hours
 * and go out after, and are away (null) the rest of the night.
 *
 * @param {number} tod - time of day 0..1
 * @returns {number|null} 0..1 while walking in or out (1 is at work), null when away
 *
 * @example commuteAt(0.2) // 1
 * @example commuteAt(WORK_HOURS[0] - COMMUTE / 2) // 0.5
 * @example commuteAt(0.7) // null
 */
export function commuteAt(tod) {
  const [open, close] = WORK_HOURS;
  if (tod >= open && tod < close) return 1;
  if (tod >= open - COMMUTE && tod < open) return (tod - (open - COMMUTE)) / COMMUTE;
  if (tod >= close && tod < close + COMMUTE) return 1 - (tod - close) / COMMUTE;
  return null;
}
