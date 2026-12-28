/**
 * Sun and moon for Penguin Weather, on top of suncalc (v2: every angle in degrees, azimuth clockwise from north,
 * altitudes apparent, i.e. refraction-corrected).
 *
 * Time: as in forecast.js, the app keeps the place's wall-clock times as "naive ms" (local time parsed as UTC). A real
 * instant is naive ms minus the place's UTC offset. suncalc takes and returns real instants; functions that take a day
 * (`dayNaiveMs`, local midnight in naive ms) return naive ms, ready for `clockTime`.
 *
 * Every function here is pure: suncalc is deterministic and keeps no state.
 */
import {getMoonIllumination, getMoonPosition, getMoonTimes, getPosition, getTimes} from "suncalc";
import {clockTime} from "./forecast.js";

export const MINUTE_MS = 60e3;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;
const SYNODIC_MONTH_DAYS = 29.530588853;  // mean new moon to new moon (Meeus ch. 49); only turns a phase into days
const PRINCIPAL_PHASE_WINDOW_DAYS = 1;  // "Full moon" etc. within a day of the exact instant: the disc barely changes then, and a 1/8-of-a-month bin would call a visibly gibbous moon "full"
const PHASE_SEARCH_STEP_MS = 6 * HOUR_MS;  // a phase changes by 1/118 of a cycle in 6 h, so no crossing is skipped
const PHASE_SEARCH_TOLERANCE_MS = MINUTE_MS;  // bisection stops here: far finer than the "within an hour" the panel needs
const PHASE_SEARCH_SPAN_MS = 31 * DAY_MS;  // longer than a synodic month (29.5 d): every phase occurs within it
const PRINCIPAL_PHASES = [["newMoon", 0], ["firstQuarter", 0.25], ["fullMoon", 0.5], ["lastQuarter", 0.75]];
const PHASE_NAMES = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];
// Sun altitude thresholds (geometric degrees), the ones suncalc's getTimes uses, so the bands agree with its times.
const SUNRISE_ALTITUDE = -0.833;  // upper limb on the horizon: refraction 0.567° + semi-diameter 0.267°
const CIVIL_ALTITUDE = -6;  // civil twilight ends
const GOLDEN_ALTITUDE = 6;  // golden hour: the sun below 6°
// suncalc's refraction (Meeus 16.4), in radians with h in radians; it holds the horizon value for negative altitudes.
const REFRACTION_SCALE = 0.0002967, REFRACTION_OFFSET = 0.00312536, REFRACTION_SHIFT = 0.08901179;
const RAD = Math.PI / 180;

/**
 * Pure function. Naive ms (place wall clock) to a real instant.
 *
 * @param {number} naiveMs
 * @param {number} utcOffsetMs - The place's offset east of UTC
 * @returns {number} Real ms since the epoch
 *
 * @example toInstant(Date.UTC(2026, 11, 21, 12), 3600e3) // Date.UTC(2026, 11, 21, 11): 12:00 in Oslo is 11:00 UTC
 */
export function toInstant(naiveMs, utcOffsetMs) {
  return naiveMs - utcOffsetMs;
}

/**
 * Pure function. A real instant to naive ms (place wall clock); null stays null.
 *
 * @param {number|Date|null|undefined} instant
 * @param {number} utcOffsetMs
 * @returns {number|null}
 *
 * @example toNaive(Date.UTC(2026, 11, 21, 11), 3600e3) // Date.UTC(2026, 11, 21, 12)
 * @example toNaive(null, 3600e3)                       // null
 */
export function toNaive(instant, utcOffsetMs) {
  return instant == null ? null : +instant + utcOffsetMs;
}

/**
 * Pure function. Wraps x into [-0.5, 0.5): the signed distance of a cycle fraction from 0.
 *
 * @param {number} x - Fraction of a cycle
 * @returns {number}
 *
 * @example wrapHalf(0.9)  // -0.1 (approximately)
 * @example wrapHalf(-0.3) // -0.3
 * @example wrapHalf(1.25) // 0.25
 */
export function wrapHalf(x) {
  return x - Math.floor(x + 0.5);
}

/**
 * Pure function. suncalc's apparent altitude for a geometric one (Meeus 16.4 refraction, held at its horizon value
 * below the horizon), so a getTimes threshold can be compared with a getPosition altitude.
 *
 * @param {number} geometricDeg
 * @returns {number} Apparent degrees
 *
 * @example apparentAltitude(-6)  // -5.516 (approximately): 0.484° of horizon refraction
 * @example apparentAltitude(6)   // 6.140 (approximately)
 * @example apparentAltitude(45)  // 45.016 (approximately)
 */
export function apparentAltitude(geometricDeg) {
  const h = Math.max(0, geometricDeg * RAD);
  return geometricDeg + REFRACTION_SCALE / Math.tan(h + REFRACTION_OFFSET / (h + REFRACTION_SHIFT)) / RAD;
}

/**
 * Pure function. The sun's apparent position.
 *
 * @param {number} instantMs - Real ms
 * @param {number} lat - Degrees north
 * @param {number} lon - Degrees east
 * @returns {{altitude: number, azimuth: number}} Degrees (suncalc v2: azimuth clockwise from north)
 *
 * @example sunPosition(Date.UTC(2026, 5, 21, 12), 51.48, 0) // {altitude: 62.0, azimuth: 179.5} (approximately; Greenwich, June solstice noon)
 */
export function sunPosition(instantMs, lat, lon) {
  const {altitude, azimuth} = getPosition(new Date(instantMs), lat, lon);
  return {altitude, azimuth};
}

/**
 * Pure function. Name of a moon phase. The four principal names hold within PRINCIPAL_PHASE_WINDOW_DAYS of their exact
 * instant; between them the moon is a crescent or gibbous.
 *
 * @param {number} phase - 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter
 * @returns {string}
 *
 * @example moonPhaseName(0.01) // "New moon" (0.3 days after)
 * @example moonPhaseName(0.2)  // "Waxing crescent"
 * @example moonPhaseName(0.48) // "Full moon"
 * @example moonPhaseName(0.62) // "Waning gibbous"
 * @example moonPhaseName(0.9)  // "Waning crescent"
 * @example moonPhaseName(0.97) // "New moon" (0.9 days before the instant)
 */
export function moonPhaseName(phase) {
  for (let index = 0; index < 4; index++) {
    if (Math.abs(wrapHalf(phase - index / 4)) * SYNODIC_MONTH_DAYS < PRINCIPAL_PHASE_WINDOW_DAYS) return PHASE_NAMES[2 * index];
  }
  return PHASE_NAMES[2 * Math.floor((((phase % 1) + 1) % 1) * 4) + 1];
}

/**
 * Pure function. The instant nearest after (direction 1) or before (direction -1) `fromMs` at which the moon's phase
 * equals `target`: steps PHASE_SEARCH_STEP_MS until the phase passes the target, then bisects to a minute.
 *
 * @param {number} fromMs - Real ms
 * @param {number} target - Phase 0..1
 * @param {1|-1} [direction]
 * @returns {number} Real ms
 *
 * @example new Date(phaseInstant(Date.UTC(2026, 11, 21), 0.5)).toISOString() // "2026-12-24T01:2…Z" (December 2026 full moon)
 * @example new Date(phaseInstant(Date.UTC(2026, 11, 21), 0, -1)).toISOString() // "2026-12-09T00:5…Z" (the new moon before)
 */
export function phaseInstant(fromMs, target, direction = 1) {
  const offset = ms => wrapHalf(getMoonIllumination(new Date(ms)).phase - target);
  for (let step = 0; step * PHASE_SEARCH_STEP_MS < PHASE_SEARCH_SPAN_MS; step++) {
    const near = fromMs + direction * step * PHASE_SEARCH_STEP_MS, far = near + direction * PHASE_SEARCH_STEP_MS;
    let [early, late] = direction > 0 ? [near, far] : [far, near];
    const before = offset(early), after = offset(late);
    if (!(before < 0 && after >= 0 && after - before < 0.5)) continue;  // passing 0, not the ±0.5 wrap on the far side
    while (late - early > PHASE_SEARCH_TOLERANCE_MS) {
      const middle = (early + late) / 2;
      if (offset(middle) < 0) early = middle; else late = middle;
    }
    return Math.round((early + late) / 2);
  }
  throw new Error(`No moon phase ${target} within ${PHASE_SEARCH_SPAN_MS / DAY_MS} days of ${new Date(fromMs).toISOString()}`);
}

/**
 * Pure function. The next instant of each principal phase after `instantMs`.
 *
 * @param {number} instantMs - Real ms
 * @returns {{newMoon: number, firstQuarter: number, fullMoon: number, lastQuarter: number}} Real ms
 *
 * @example // nextPhases(Date.UTC(2026, 11, 21)) // {fullMoon: 2026-12-24T01:28Z, lastQuarter: 2026-12-30T19:00Z, newMoon: 2027-01-07T20:24Z, firstQuarter: 2027-01-15T20:34Z}
 */
export function nextPhases(instantMs) {
  return Object.fromEntries(PRINCIPAL_PHASES.map(([name, target]) => [name, phaseInstant(instantMs, target)]));
}

/**
 * Pure function. The moon at an instant: phase, how lit, where in the sky, and its age since the last new moon.
 *
 * @param {number} instantMs - Real ms
 * @param {number} lat - Degrees north
 * @param {number} lon - Degrees east
 * @returns {{phase: number, fraction: number, angle: number, waxing: boolean, altitude: number, azimuth: number,
 *   phaseName: string, age: number}} phase 0..1; fraction lit 0..1; angle: position angle of the bright limb, degrees
 *   east of north; altitude/azimuth degrees; age in days
 *
 * @example // moonInfo(Date.UTC(2026, 11, 21, 12), 69.65, 18.96) // {phase: 0.40, fraction: 0.90, phaseName: "Waxing gibbous", age: 12.46, altitude: 11.4, …}
 */
export function moonInfo(instantMs, lat, lon) {
  const date = new Date(instantMs);
  const {phase, fraction, angle, waxing} = getMoonIllumination(date);
  const {altitude, azimuth} = getMoonPosition(date, lat, lon);
  const age = (instantMs - phaseInstant(instantMs, 0, -1)) / DAY_MS;
  return {phase, fraction, angle, waxing, altitude, azimuth, phaseName: moonPhaseName(phase), age};
}

/**
 * Pure function. Moonrise and moonset on a local calendar day.
 *
 * @param {number} dayNaiveMs - Local midnight, naive ms
 * @param {number} utcOffsetMs
 * @param {number} lat
 * @param {number} lon
 * @returns {{rise: number|null, set: number|null, alwaysUp: boolean, alwaysDown: boolean}} Naive ms; null when the
 *   event falls on another day (once a month each) or the moon stays up or down all day
 *
 * @example // moonTimes(Date.UTC(2026, 11, 21), 3600e3, 59.91, 10.75) // {rise: 12:21, set: 06:20, alwaysUp: false, alwaysDown: false} (naive ms, Oslo clock)
 */
export function moonTimes(dayNaiveMs, utcOffsetMs, lat, lon) {
  const times = getMoonTimes(new Date(toInstant(dayNaiveMs + DAY_MS / 2, utcOffsetMs)), lat, lon, utcOffsetMs / MINUTE_MS);
  return {rise: toNaive(times.rise, utcOffsetMs), set: toNaive(times.set, utcOffsetMs), alwaysUp: !!times.alwaysUp, alwaysDown: !!times.alwaysDown};
}

/**
 * Pure function. Intervals of [start, end) during which a quantity is above a threshold, from its state at `start` and
 * its crossings. A rise always means above and a set below (not a toggle), so a missing event cannot invert the rest.
 *
 * @param {boolean} startsAbove
 * @param {{t: number, rising: boolean}[]} events - Any order; those outside [start, end) are ignored
 * @param {number} start
 * @param {number} end
 * @returns {{start: number, end: number}[]}
 *
 * @example intervalsAbove(false, [{t: 7, rising: true}, {t: 17, rising: false}], 0, 24) // [{start: 7, end: 17}]
 * @example intervalsAbove(true, [{t: 2, rising: false}, {t: 23, rising: true}], 0, 24)  // [{start: 0, end: 2}, {start: 23, end: 24}]
 * @example intervalsAbove(true, [], 0, 24)                                             // [{start: 0, end: 24}]
 */
export function intervalsAbove(startsAbove, events, start, end) {
  const out = [];
  let from = startsAbove ? start : null;
  for (const {t, rising} of [...events].filter(event => event.t >= start && event.t < end).sort((a, b) => a.t - b.t)) {
    if (rising && from === null) from = t;
    if (!rising && from !== null) { if (t > from) out.push({start: from, end: t}); from = null; }
  }
  if (from !== null && end > from) out.push({start: from, end});
  return out;
}

/**
 * Pure function. The parts of intervals `a` not covered by intervals `b` (each list sorted and non-overlapping).
 *
 * @param {{start: number, end: number}[]} a
 * @param {{start: number, end: number}[]} b
 * @returns {{start: number, end: number}[]}
 *
 * @example subtractIntervals([{start: 6, end: 18}], [{start: 8, end: 16}]) // [{start: 6, end: 8}, {start: 16, end: 18}]
 * @example subtractIntervals([{start: 6, end: 18}], [])                    // [{start: 6, end: 18}]
 */
export function subtractIntervals(a, b) {
  return a.flatMap(piece => {
    const out = [];
    let cursor = piece.start;
    for (const cut of b) {
      if (cut.end <= cursor || cut.start >= piece.end) continue;
      if (cut.start > cursor) out.push({start: cursor, end: cut.start});
      cursor = Math.max(cursor, cut.end);
    }
    if (cursor < piece.end) out.push({start: cursor, end: piece.end});
    return out;
  });
}

/**
 * Pure function. Total length of intervals.
 *
 * @param {{start: number, end: number}[]} intervals
 * @returns {number}
 *
 * @example totalLength([{start: 0, end: 2}, {start: 23, end: 24}]) // 3
 */
export function totalLength(intervals) {
  return intervals.reduce((sum, {start, end}) => sum + end - start, 0);
}

/**
 * Pure function. The sun's day: named times from suncalc's getTimes and the intervals of daylight, golden hour and
 * civil twilight within the local calendar day. Intervals that touch midnight continue into the next or previous day.
 *
 * @param {number} dayNaiveMs - Local midnight, naive ms
 * @param {number} utcOffsetMs
 * @param {number} lat
 * @param {number} lon
 * @returns {{dawn: number|null, sunrise: number|null, solarNoon: number, sunset: number|null, dusk: number|null,
 *   noonAltitude: number, state: "normal"|"polar-night"|"midnight-sun", daylight: {start: number, end: number}[],
 *   golden: {start: number, end: number}[], civil: {start: number, end: number}[], dayLengthMs: number}}
 *   Times naive ms (null when they do not occur that day); noonAltitude apparent degrees
 *
 * @example // sunEvents(Date.UTC(2026, 11, 21), 3600e3, 69.65, 18.96) // Tromsø, winter solstice:
 * //   {state: "polar-night", sunrise: null, sunset: null, dawn: 09:31, dusk: 13:53, noonAltitude: -2.6, civil: [{09:31–13:53}], golden: [], dayLengthMs: 0, …}
 * @example // sunEvents(Date.UTC(2026, 5, 21), 3600e3, 51.48, 0)          // London (BST), summer solstice:
 * //   {state: "normal", sunrise: 04:43, sunset: 21:21, dayLengthMs: 16h 38m, golden: [{04:43–05:37}, {20:27–21:21}], …}
 */
export function sunEvents(dayNaiveMs, utcOffsetMs, lat, lon) {
  const dayStart = toInstant(dayNaiveMs, utcOffsetMs), dayEnd = dayStart + DAY_MS;
  const times = getTimes(new Date(dayStart + DAY_MS / 2), lat, lon, 0, utcOffsetMs / MINUTE_MS);
  const startAltitude = getPosition(new Date(dayStart), lat, lon).altitude;
  /** Pure function. Real-ms intervals of the day with the sun above a getTimes threshold. @example // above(-6, "dawn", "dusk") // [{start, end}] */
  const above = (threshold, riseName, setName) => intervalsAbove(startAltitude > apparentAltitude(threshold),
    [{t: times[riseName], rising: true}, {t: times[setName], rising: false}].filter(event => event.t != null).map(event => ({...event, t: +event.t})), dayStart, dayEnd);
  const daylight = above(SUNRISE_ALTITUDE, "sunrise", "sunset");
  const golden = subtractIntervals(daylight, above(GOLDEN_ALTITUDE, "goldenHourEnd", "goldenHour"));
  const civil = subtractIntervals(above(CIVIL_ALTITUDE, "dawn", "dusk"), daylight);
  const toDay = intervals => intervals.map(({start, end}) => ({start: toNaive(start, utcOffsetMs), end: toNaive(end, utcOffsetMs)}));
  const dayLengthMs = totalLength(daylight);
  return {
    dawn: toNaive(times.dawn, utcOffsetMs), sunrise: toNaive(times.sunrise, utcOffsetMs), solarNoon: toNaive(times.solarNoon, utcOffsetMs),
    sunset: toNaive(times.sunset, utcOffsetMs), dusk: toNaive(times.dusk, utcOffsetMs), noonAltitude: getPosition(times.solarNoon, lat, lon).altitude,
    state: dayLengthMs === 0 ? "polar-night" : dayLengthMs === DAY_MS ? "midnight-sun" : "normal",
    daylight: toDay(daylight), golden: toDay(golden), civil: toDay(civil), dayLengthMs,
  };
}

/**
 * Pure function. The sun's apparent altitude through a local day, sampled every `stepMs` (both ends included).
 *
 * @param {number} dayNaiveMs - Local midnight, naive ms
 * @param {number} utcOffsetMs
 * @param {number} lat
 * @param {number} lon
 * @param {number} stepMs
 * @returns {{t: number, altitude: number}[]} t naive ms; altitude degrees
 *
 * @example // altitudeCurve(Date.UTC(2026, 11, 21), 0, 0, 0, 6 * HOUR_MS).map(p => Math.round(p.altitude)) // [-66, 1, 67, 0, -66] (equator, Greenwich; refraction lifts the horizon values)
 */
export function altitudeCurve(dayNaiveMs, utcOffsetMs, lat, lon, stepMs) {
  const count = Math.round(DAY_MS / stepMs);
  return Array.from({length: count + 1}, (_, index) => {
    const t = dayNaiveMs + index * stepMs;
    return {t, altitude: getPosition(new Date(toInstant(t, utcOffsetMs)), lat, lon).altitude};
  });
}

/**
 * Pure function. SVG path of the lit part of a moon disc: the bright limb is a half circle, the terminator a half
 * ellipse whose horizontal radius is r·|1 − 2·fraction| (a crescent bulges toward the lit side, a gibbous away).
 *
 * @param {number} fraction - Lit fraction 0..1
 * @param {boolean} litRight - Bright limb on the right (waxing seen from the northern hemisphere)
 * @param {number} cx
 * @param {number} cy
 * @param {number} r
 * @returns {string} Path data ("" when nothing is lit)
 *
 * @example moonDiscPath(0.5, true, 10, 10, 10)  // "M 10 0 A 10 10 0 0 1 10 20 A 0 10 0 0 1 10 0 Z" (first quarter: right half)
 * @example moonDiscPath(0.25, true, 10, 10, 10) // "M 10 0 A 10 10 0 0 1 10 20 A 5 10 0 0 0 10 0 Z" (crescent)
 * @example moonDiscPath(0.75, false, 10, 10, 10) // "M 10 0 A 10 10 0 0 0 10 20 A 5 10 0 0 0 10 0 Z" (waning gibbous, lit left)
 */
export function moonDiscPath(fraction, litRight, cx, cy, r) {
  if (fraction <= 0) return "";
  const round = value => Math.round(value * 1000) / 1000;
  const limbSweep = litRight ? 1 : 0;
  const crescent = fraction < 0.5;
  const terminatorSweep = (crescent ? 0 : 1) ^ (litRight ? 0 : 1);
  const rx = round(r * Math.abs(1 - 2 * fraction));
  return `M ${round(cx)} ${round(cy - r)} A ${round(r)} ${round(r)} 0 0 ${limbSweep} ${round(cx)} ${round(cy + r)} A ${rx} ${round(r)} 0 0 ${terminatorSweep} ${round(cx)} ${round(cy - r)} Z`;
}

/**
 * Pure function. A signed change of duration, for day length vs the day before.
 *
 * @param {number} ms
 * @returns {string}
 *
 * @example signedDuration(133e3)   // "+2m 13s"
 * @example signedDuration(-65e3)   // "−1m 05s"
 * @example signedDuration(3725e3)  // "+1h 02m"
 * @example signedDuration(400)     // "±0s"
 */
export function signedDuration(ms) {
  const seconds = Math.round(Math.abs(ms) / 1000);
  if (seconds === 0) return "±0s";
  const sign = ms > 0 ? "+" : "−", hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds / 60) % 60;
  if (hours) return `${sign}${hours}h ${String(minutes).padStart(2, "0")}m`;
  return minutes ? `${sign}${minutes}m ${String(seconds % 60).padStart(2, "0")}s` : `${sign}${seconds}s`;
}

/**
 * Pure function. Time left until an event, in its two largest units.
 *
 * @param {number} ms - Positive
 * @returns {string}
 *
 * @example untilText(2.55 * DAY_MS) // "2d 13h"
 * @example untilText(5 * HOUR_MS + 20 * MINUTE_MS) // "5h 20m"
 * @example untilText(42 * MINUTE_MS) // "42m"
 */
export function untilText(ms) {
  const minutes = Math.round(ms / MINUTE_MS), hours = Math.floor(minutes / 60), days = Math.floor(hours / 24);
  if (days) return `${days}d ${hours % 24}h`;
  return hours ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m` : `${minutes}m`;
}

/**
 * Pure function. A day's intervals as clock-time spans. A span that runs through midnight (it touches both ends of
 * the day) reads as one evening-to-morning span, listed last; a span covering the whole day reads "All day".
 *
 * @param {{start: number, end: number}[]} intervals - Naive ms, sorted, within the day
 * @param {number} dayNaiveMs - Local midnight
 * @param {string} clock - "24" or "12"
 * @returns {string[]} [] when there are none
 *
 * @example intervalsText([{start: D + 4.7 * HOUR_MS, end: D + 5.6 * HOUR_MS}, {start: D + 20.45 * HOUR_MS, end: D + 21.35 * HOUR_MS}], D, "24") // ["04:42–05:36", "20:27–21:21"] (D: a midnight)
 * @example intervalsText([{start: D, end: D + 3.5 * HOUR_MS}, {start: D + 21.75 * HOUR_MS, end: D + DAY_MS}], D, "24") // ["21:45–03:30"]
 * @example intervalsText([{start: D, end: D + DAY_MS}], D, "12") // ["All day"]
 * @example intervalsText([], D, "24") // []
 */
export function intervalsText(intervals, dayNaiveMs, clock) {
  const dayEnd = dayNaiveMs + DAY_MS;
  if (intervals.length === 1 && intervals[0].start <= dayNaiveMs && intervals[0].end >= dayEnd) return ["All day"];
  const wraps = intervals.length > 1 && intervals[0].start <= dayNaiveMs && intervals.at(-1).end >= dayEnd;
  const spans = wraps ? [...intervals.slice(1, -1), {start: intervals.at(-1).start, end: intervals[0].end}] : intervals;
  return spans.map(({start, end}) => `${clockTime(start, clock)}–${clockTime(end, clock)}`);
}
