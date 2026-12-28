/**
 * Fireworks shows of the towns, as a schedule: which nights a town has one, when it starts, and every shell in it. All pure functions of
 * (world seed, town place, day), so every client sees the same show at the same moment and a reload does not change it.
 */
import {hash3, rng} from "../../noise.js";
import {PALETTES, RISE, SHELL_KINDS} from "./shells.js";

/** Every FESTIVAL_EVERY-th night (the last night of each week) is a festival night: every town holds a show. */
export const FESTIVAL_EVERY = 7;
/** Share of the other nights (percent) on which one town holds a show. A show is rare on purpose. */
const SHOW_PERCENT = 9;
/** Time of day (0..1, 0.75 is midnight) a show starts: a window of the early night. */
const START_WINDOW = [0.57, 0.66];
/** Shells in a show: base and spread, on an ordinary night and on a festival night. */
const SHELLS = {ordinary: [14, 5], festival: [30, 8]};
/** Seconds between launches in the quiet start and in the busy middle; the finale fires this many shells at once. */
const GAP_START = 4.2, GAP_BUSY = 2.1, FINALE_SHELLS = 9, FINALE_SPREAD = 2.4;
/** Radius around the plaza the shells are launched from, in blocks; the sideways drift of a burst from its launch. */
const LAUNCH_RADIUS = 9, DRIFT = 10;
/** Salts of the hashes. */
const SALT_SHOW = 9101, SALT_START = 9102, SALT_PLAN = 9103, SALT_PALETTE = 9104;

/**
 * Pure function. Whether a day's night is a festival night.
 *
 * @example festivalNight(6) // true
 * @example festivalNight(7) // false
 * @example festivalNight(13) // true
 */
export const festivalNight = day => day % FESTIVAL_EVERY === FESTIVAL_EVERY - 1;

/** Time of day a visitor arrives on a festival day: shortly before the earliest show start (START_WINDOW). */
export const FESTIVAL_EVE_TIME = 0.55;

/**
 * Pure function. The first festival day after a day.
 *
 * @example nextFestivalDay(0) // 6
 * @example nextFestivalDay(6) // 13
 * @example nextFestivalDay(8) // 13
 */
export const nextFestivalDay = day => (Math.floor(day / FESTIVAL_EVERY) + (festivalNight(day) ? 1 : 0)) * FESTIVAL_EVERY + FESTIVAL_EVERY - 1;

/**
 * Pure function. The plan of a town's show on one night, or null for a quiet night.
 *
 * @param {number} seed - world seed
 * @param {number} x @param {number} z - the town's plaza
 * @param {number} day - day number
 * @returns {null|{festival: boolean, startTod: number, length: number, shells: Array<{t: number, kind: string, dx: number, dz: number, drift: number[], rise: number, height: number, seed: number, colours: number[][]}>}}
 * t is seconds after the start; dx, dz is the launch point relative to the plaza; drift is the sideways move of the burst (blocks).
 *
 * @example showPlan(1, 100, 100, 6).festival // true
 * @example showPlan(1, 100, 100, 6).shells.length >= 22 // true
 * @example showPlan(1, 100, 100, 6).shells[0].t // 0
 * @example showPlan(1, 100, 100, 6).startTod >= 0.57 // true
 * @example [0, 1, 2, 3, 4, 5].filter(d => showPlan(1, 100, 100, d)).length < 3 // true (most ordinary nights are quiet)
 */
export function showPlan(seed, x, z, day) {
  const festival = festivalNight(day);
  if (!festival && hash3(seed, x, z, SALT_SHOW + day * 7) % 100 >= SHOW_PERCENT) return null;
  const r = rng(hash3(seed, x, z, SALT_PLAN + day * 13)), [base, spread] = SHELLS[festival ? "festival" : "ordinary"];
  const count = Math.round(base + (r() - 0.5) * spread), startTod = START_WINDOW[0] + (hash3(seed, x, z, SALT_START + day) % 1000) / 1000 * (START_WINDOW[1] - START_WINDOW[0]);
  const palettes = Object.keys(PALETTES), palette = PALETTES[palettes[hash3(seed, x, z, SALT_PALETTE + day) % palettes.length]];
  const shells = [];
  let t = 0;
  for (let i = 0; i < count; i++) {
    const finale = i >= count - FINALE_SHELLS, busy = i > count * 0.3;
    const kind = i === 0 ? "peony" : finale ? SHELL_KINDS[i % SHELL_KINDS.length] : SHELL_KINDS[Math.floor(r() * SHELL_KINDS.length)];
    const colours = [palette[Math.floor(r() * palette.length)], palette[Math.floor(r() * palette.length)]];
    const a = r() * 2 * Math.PI, d = r() * LAUNCH_RADIUS;
    shells.push({
      t, kind, dx: Math.cos(a) * d, dz: Math.sin(a) * d, drift: [(r() - 0.5) * 2 * DRIFT, (r() - 0.5) * 2 * DRIFT],
      rise: RISE.time[0] + (r() - 0.5) * RISE.time[1], height: RISE.height[0] + (finale ? RISE.height[1] : r() * RISE.height[1]), seed: Math.floor(r() * 0x7fffffff), colours,
    });
    t += finale ? r() * FINALE_SPREAD / FINALE_SHELLS : busy ? GAP_BUSY * (0.6 + r() * 0.8) : GAP_START * (0.8 + r() * 0.4);
  }
  const last = shells[shells.length - 1];
  return {festival, startTod, length: last.t + last.rise + 6, shells};
}

/**
 * Pure function. The shells of a plan that launch in a window of the show's own time, with their absolute times.
 *
 * @param {object} plan - from showPlan
 * @param {number} startClock - world clock (seconds) the show starts at
 * @param {number} from @param {number} to - world clock window (exclusive from, inclusive to)
 * @returns {Array<{shell: object, launch: number, burst: number}>} launch and burst times in world clock seconds
 *
 * @example shellsBetween({shells: [{t: 0, rise: 1.5}, {t: 5, rise: 1.5}]}, 100, 99, 102).length // 1
 * @example shellsBetween({shells: [{t: 0, rise: 1.5}, {t: 5, rise: 1.5}]}, 100, 99, 106)[1].burst // 106.5
 */
export function shellsBetween(plan, startClock, from, to) {
  return plan.shells.map(shell => ({shell, launch: startClock + shell.t, burst: startClock + shell.t + shell.rise})).filter(s => s.launch > from && s.launch <= to);
}
