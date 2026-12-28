/**
 * The tide of Low Tide as pure functions of the cycle clock. One number for the whole planet: the level (world y of the sea surface).
 *
 * The cycle is eight days: the Ebb (days 1-5, the sea drains, the deepest trenches last, on day 5), the Turn (day 6, slack water) and the
 * Flood (days 7-8, the water rises through the trenches, then the plains, then the ridges). The clock `s` is game seconds since the start
 * of the cycle. A day runs dawn to dawn (timeOfDay 0 = dawn, game convention). The Calm Seas setting stretches the five Ebb days.
 *
 * Between the keys the level is linear: a straight rise or fall per segment, so the rate shown on the tide clock is honest and constant
 * within a segment (no easing invents a pause the sea does not take).
 */
import {TIDE_LOW, TIDE_HIGH} from "./age.js";

/** Default cycle length in real minutes (the premise: about 2 hours 40 minutes) and the default Calm Seas factor (1 = off). */
export const DEFAULT_TIDE = {cycleMinutes: 160, calm: 1};
/** Days of each phase. */
export const EBB_DAYS = 5, TURN_DAYS = 1, FLOOD_DAYS = 2, CYCLE_DAYS = EBB_DAYS + TURN_DAYS + FLOOD_DAYS;

/**
 * Level keys [day position, level]: the Flood's peak at dawn of day 1 runs out in the first morning, the Ebb drains slowly to day 5, which
 * empties the deep trenches, day 6 lies at slack water and creeps up at its end, day 7 floods the trenches and the plains, day 8 the ridges.
 */
export const TIDE_KEYS = [[0, TIDE_HIGH], [0.2, 30], [1, 27], [2, 24], [3, 21], [4, 17], [5, TIDE_LOW], [5.8, TIDE_LOW], [6, TIDE_LOW + 2], [7, 36], [8, TIDE_HIGH]];

/** Phase names, as the tide clock shows them. */
export const PHASE_NAMES = {ebb: "The Ebb", turn: "The Turn", flood: "The Flood"};

/**
 * Pure function. Game seconds of one Low Tide day for a config (a real minute is a game minute: the game clock runs in real seconds).
 *
 * @param {{cycleMinutes: number}} config
 * @returns {number}
 * @example daySeconds({cycleMinutes: 160}) // 1200
 */
export const daySeconds = config => config.cycleMinutes * 60 / CYCLE_DAYS;

/**
 * Pure function. Game seconds of a whole cycle: the Ebb days stretched by `calm`, the rest at day length.
 *
 * @param {{cycleMinutes: number, calm: number}} config
 * @returns {number}
 * @example cycleSeconds({cycleMinutes: 160, calm: 1}) // 9600
 * @example cycleSeconds({cycleMinutes: 160, calm: 2}) // 15600
 */
export const cycleSeconds = config => daySeconds(config) * (EBB_DAYS * config.calm + TURN_DAYS + FLOOD_DAYS);

/**
 * Pure function. Day position 0..8 of a clock time: whole days done plus the share of the current day (0 = dawn of day 1).
 *
 * @param {number} s - game seconds since the cycle began (wraps)
 * @param {{cycleMinutes: number, calm: number}} config
 * @returns {number}
 * @example dayPosition(600, {cycleMinutes: 160, calm: 1}) // 0.5
 * @example dayPosition(6000 + 600, {cycleMinutes: 160, calm: 1}) // 5.5
 * @example dayPosition(2400, {cycleMinutes: 160, calm: 2}) // 1 (a calm Ebb day lasts twice as long)
 */
export function dayPosition(s, config) {
  const day = daySeconds(config), ebb = EBB_DAYS * day * config.calm, cyc = cycleSeconds(config);
  const t = ((s % cyc) + cyc) % cyc;
  return t < ebb ? t / (day * config.calm) : EBB_DAYS + (t - ebb) / day;
}

/**
 * Pure function. The tide level at a day position: linear between the keys.
 *
 * @param {number} d - day position 0..8
 * @returns {number} world y of the water surface
 * @example tideAt(0) // 62
 * @example tideAt(5.5) // 4
 * @example tideAt(6.5) // 21
 */
export function tideAt(d) {
  const keys = TIDE_KEYS;
  for (let i = 1; i < keys.length; i++) {
    const [d1, l1] = keys[i];
    if (d <= d1) { const [d0, l0] = keys[i - 1]; return l0 + (l1 - l0) * (d - d0) / (d1 - d0); }
  }
  return keys[keys.length - 1][1];
}

/**
 * Pure function. Rate of the tide in blocks per game second at a clock time (positive: rising).
 *
 * @param {number} s @param {{cycleMinutes: number, calm: number}} config
 * @returns {number}
 * @example Math.round(tideRate(6 * 1200 + 10, {cycleMinutes: 160, calm: 1}) * 1200) // 30 (day 7: 30 blocks in a day)
 */
export function tideRate(s, config) {
  const ds = 1, d0 = dayPosition(s, config), d1 = dayPosition(s + ds, config);
  return d1 < d0 ? 0 : (tideAt(d1) - tideAt(d0)) / ds;
}

/**
 * Pure function. Phase id of a day position.
 * @param {number} d
 * @returns {"ebb"|"turn"|"flood"}
 * @example phaseOf(2.4) // "ebb"
 * @example phaseOf(5.1) // "turn"
 * @example phaseOf(7.9) // "flood"
 */
export const phaseOf = d => d < EBB_DAYS ? "ebb" : d < EBB_DAYS + TURN_DAYS ? "turn" : "flood";

/**
 * Pure function. Day number 1..8 of a day position.
 * @example dayNumber(0) // 1
 * @example dayNumber(5.99) // 6
 */
export const dayNumber = d => Math.min(CYCLE_DAYS, Math.floor(d) + 1);

/**
 * Pure function. Game time of day (0 dawn, 0.25 noon, 0.5 dusk, 0.75 midnight) of a day position: each Low Tide day runs dawn to dawn.
 * @example timeOfDayAt(3.25) // 0.25
 */
export const timeOfDayAt = d => d - Math.floor(d);

/**
 * Pure function. Clock seconds of the next dawn after `s` (sleeping on the blanket skips to it).
 *
 * @param {number} s @param {{cycleMinutes: number, calm: number}} config
 * @returns {number}
 * @example nextDawn(700, {cycleMinutes: 160, calm: 1}) // 1200
 * @example nextDawn(6000 + 100, {cycleMinutes: 160, calm: 1}) // 7200
 */
export function nextDawn(s, config) {
  const day = daySeconds(config), ebb = EBB_DAYS * day * config.calm, cyc = cycleSeconds(config);
  const base = Math.floor(s / cyc) * cyc, t = s - base;
  if (t < ebb) { const len = day * config.calm; return base + (Math.floor(t / len) + 1) * len; }
  const k = Math.floor((t - ebb) / day) + 1;
  return ebb + k * day >= cyc ? base + cyc : base + ebb + k * day;
}

/**
 * Pure function. Whole cycles done at a clock time (the Flood's end starts the next cycle).
 * @example cycleIndex(9600 * 2 + 5, {cycleMinutes: 160, calm: 1}) // 2
 */
export const cycleIndex = (s, config) => Math.floor(s / cycleSeconds(config));

/**
 * Pure function. Clock seconds at which a day position of the current cycle falls (the demos start at a chosen hour of the cycle).
 *
 * @param {number} d - day position 0..8
 * @param {{cycleMinutes: number, calm: number}} config
 * @returns {number}
 * @example clockAt(5.5, {cycleMinutes: 160, calm: 1}) // 6600
 * @example dayPosition(clockAt(2.25, {cycleMinutes: 160, calm: 2}), {cycleMinutes: 160, calm: 2}) // 2.25
 */
export function clockAt(d, config) {
  const day = daySeconds(config);
  return d < EBB_DAYS ? d * day * config.calm : EBB_DAYS * day * config.calm + (d - EBB_DAYS) * day;
}

/**
 * Pure function. A short line of the tide clock: day, phase and whether the water rises or falls.
 *
 * @param {number} d - day position
 * @param {number} rate - blocks per second
 * @returns {string}
 * @example tideLine(2.5, -0.002) // "Day 3 of 8 · The Ebb · falling"
 * @example tideLine(5.2, 0) // "Day 6 of 8 · The Turn · slack"
 */
export function tideLine(d, rate) {
  const trend = rate > 1e-4 ? "rising" : rate < -1e-4 ? "falling" : "slack";
  return `Day ${dayNumber(d)} of ${CYCLE_DAYS} · ${PHASE_NAMES[phaseOf(d)]} · ${trend}`;
}
