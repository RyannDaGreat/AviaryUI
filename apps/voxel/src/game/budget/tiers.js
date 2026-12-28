/**
 * The steps the memory governor (governor.js) takes, in order, when the ledger nears its budget. Each tier caps more than the one before it, cheapest loss to the player first:
 * workers and caches nobody sees, then the picture's extra passes, then the picture's size and the view. A tier only caps: the player's own settings stay as they are (they are what
 * is saved) and come back when the pressure goes. Order and numbers come from what the ledger measured (agents/reports/oom295.md): world workers 183 to 311 MiB each were the
 * biggest category by far; a column costs about 2.6 MiB at view distance 4; render targets cost little on the Phone preset and more at a high pixel ratio.
 */
import {FAR_VIEW_STEPS} from "../settings.js";

/** No cap. */
const NONE = Infinity;

/**
 * The tiers. Caps: `workers` world workers, `plannerIdleMs` (planner worker stops after this long unused), `assemblyWorkers`, `keepRing` (columns round the eye that keep their mesh copies),
 * `audioIdleSeconds` (a sound group not played for this long is freed), `pixelRatio` (drawing buffer pixels per CSS pixel), `view` (columns), `far` (blocks), `graphics` (0 fast .. 2 fancy),
 * `shadows` (0 off .. 2), `rays`, `ssr` (screen-space reflections), `clouds` (volumetric), `surfaceDetail`, `particles`, `weather` (rain and snow particle share).
 */
export const TIERS = [
  {name: "full", workers: NONE, plannerIdleMs: NONE, assemblyWorkers: 2, keepRing: 4, audioIdleSeconds: 300, pixelRatio: NONE, view: NONE, far: NONE, graphics: 2, shadows: 2, rays: true, ssr: true, clouds: true, surfaceDetail: true, particles: true, weather: 1},
  {name: "lean", workers: 3, plannerIdleMs: 10000, assemblyWorkers: 1, keepRing: 2, audioIdleSeconds: 60},
  {name: "light", workers: 2, keepRing: 1, graphics: 0, shadows: 0, rays: false, ssr: false, clouds: false, surfaceDetail: false, weather: 0.5},
  {name: "small", pixelRatio: 1.25, view: 3, far: 128, particles: false, weather: 0.25, audioIdleSeconds: 20},
  {name: "minimal", workers: 1, pixelRatio: 1, view: 2, far: 128, weather: 0, keepRing: 0},
].reduce((all, tier) => [...all, {...(all.at(-1) ?? {}), ...tier}], []);

/** The last tier: beyond it only refusing new load is left. */
export const LAST_TIER = TIERS.length - 1;

/** The tier a phone-class device starts at at least: world workers 2 and no extra picture passes, the most the measured ledger fits in the phone budget (agents/reports/oom295.md). */
export const PHONE_FLOOR_TIER = 2;

/**
 * Pure function. The settings the game runs with: the player's settings with the tier's caps applied. Nothing is raised: a cap above the setting does nothing.
 *
 * @param {object} settings - the player's settings (settings.js)
 * @param {object} caps - a TIERS entry
 * @returns {object} a new settings object
 *
 * @example effective({viewDistance: 7, farDistance: 512, graphics: 2, shadows: 2, rays: true, reflections: 1}, TIERS[3]).viewDistance // 3
 * @example effective({viewDistance: 7, farDistance: 512, graphics: 2, shadows: 2, rays: true, reflections: 1}, TIERS[3]).shadows // 0
 * @example effective({viewDistance: 2, farDistance: 0}, TIERS[4]).farDistance // 0 (off stays off)
 * @example effective({viewDistance: 7, farDistance: 512}, TIERS[0]).viewDistance // 7
 */
export function effective(settings, caps) {
  const s = {...settings};
  s.viewDistance = Math.min(s.viewDistance, caps.view);
  if (s.farDistance > 0) s.farDistance = Math.min(s.farDistance, FAR_VIEW_STEPS.filter(f => f > 0 && f <= caps.far).at(-1) ?? s.farDistance);
  s.graphics = Math.min(s.graphics, caps.graphics);
  s.shadows = Math.min(s.shadows, caps.shadows);
  s.rays = s.rays && caps.rays;
  if (!caps.ssr && s.reflections === 1) s.reflections = 0;
  s.volumetricClouds = s.volumetricClouds && caps.clouds;
  s.surfaceDetail = s.surfaceDetail && caps.surfaceDetail;
  s.particles = s.particles && caps.particles;
  s.weatherParticles = Math.min(s.weatherParticles, caps.weather);
  return s;
}

/**
 * The drawing buffer's share of the budget, and what a pixel of it costs with every pass on (the buffer 12 bytes, the half-float scene and copy targets 20, the smaller bloom, occlusion and shaft targets about 8):
 * the picture size follows the budget, not the screen, so a phone at a high Resolution setting (the buffer is pixel ratio squared times the screen) cannot take the memory the world needs.
 */
export const DRAWING_SHARE = 0.12, TARGET_BYTES_PER_PIXEL = 40;

/**
 * Pure function. The largest pixel ratio the drawing buffer may have for a budget and a screen size.
 *
 * @param {number} budget - bytes (Infinity: no limit)
 * @param {number} cssWidth - canvas width in CSS pixels
 * @param {number} cssHeight
 * @returns {number} Infinity when there is no budget
 *
 * @example maxPixelRatio(1400 * 2 ** 20, 393, 852).toFixed(2) // "3.63" (an iPhone: its own ratio 3 fits)
 * @example maxPixelRatio(1400 * 2 ** 20, 1024, 1366).toFixed(2) // "1.77" (an iPad has four times the pixels: the budget allows less than its ratio 2)
 * @example maxPixelRatio(Infinity, 1280, 720) // Infinity
 */
export const maxPixelRatio = (budget, cssWidth, cssHeight) => Math.sqrt(budget * DRAWING_SHARE / TARGET_BYTES_PER_PIXEL / (cssWidth * cssHeight));

/** Seconds the ledger must stay over the soft limit before the next step down, the least time between two steps (the ledger has to see the last step's effect: workers end, garbage is collected), and the seconds it must stay low before a step is given back. */
export const OVER_HOLD_S = 3, SETTLE_S = 8, UNDER_HOLD_S = 20;
/** Seconds at the last tier and over the budget before the governor refuses new load. */
export const REFUSE_AFTER_S = 5;

/** How far the budget a step back must leave: a step back is taken only when the pressure plus what the tier saved stays this far under the soft limit (a step back that would at once step down again flaps the picture). */
export const RELAX_MARGIN = 0.05;
/** What a tier is assumed to have saved before it has been measured (the step down has not happened in this run: a floor tier), and the least it is ever taken to have saved (a step that freed nothing still costs something to undo). Fractions of the budget. */
export const UNKNOWN_DROP = 0.15, LEAST_DROP = 0.02;

/**
 * Pure function. The governor's state after `dt` seconds with the ledger at `pressure` (total over budget). The tier steps down (a higher number) when the ledger has been over the soft limit for
 * OVER_HOLD_S, at once when it is over the budget, and steps back when the pressure plus what that tier saved (`drops`, measured SETTLE_S after the step: the pressure before minus the pressure
 * after) would still be under the soft limit by RELAX_MARGIN for UNDER_HOLD_S. Workers and caches that were stopped do not come back with a tier, so what a tier saved is measured, not assumed.
 *
 * @param {{tier: number, over: number, under: number, since: number, full: number, drops?: Object<number, number>, pending?: {tier: number, from: number}|null}} state - `over`/`under` seconds spent over the soft limit / able to step back, `since` seconds since the last change, `full` seconds over budget at the last tier, `drops` what each tier saved, `pending` the step whose saving is not measured yet
 * @param {number} pressure - ledger total / budget (0 when there is no budget)
 * @param {number} dt - seconds since the last call
 * @param {number} floor - the lowest tier allowed (the device's, or what a killed session set)
 * @param {{soft: number}} limits - the soft limit, a fraction of the budget
 * @returns {{tier: number, over: number, under: number, since: number, full: number, drops: Object<number, number>, pending: object|null, refusing: boolean}}
 *
 * @example nextState({tier: 0, over: 2.9, under: 0, since: 99, full: 0}, 0.9, 0.2, 0, {soft: 0.85}).tier // 1 (over for 3 s: one step)
 * @example nextState({tier: 1, over: 5, under: 0, since: 2, full: 0}, 0.9, 0.2, 0, {soft: 0.85}).tier // 1 (the last step is too recent)
 * @example nextState({tier: 1, over: 0.2, under: 0, since: 2, full: 0}, 1.05, 0.2, 0, {soft: 0.85}).tier // 2 (over the budget: at once)
 * @example nextState({tier: 2, over: 0, under: 19.9, since: 99, full: 0, drops: {2: 0.1}}, 0.6, 0.2, 0, {soft: 0.85}).tier // 1 (0.6 + 0.1 is under 0.85 - 0.05 for 20 s: a step back)
 * @example nextState({tier: 2, over: 0, under: 19.9, since: 99, full: 0, drops: {2: 0.3}}, 0.6, 0.2, 0, {soft: 0.85}).tier // 2 (the step back would cost 0.3: not yet)
 * @example nextState({tier: 2, over: 0, under: 19.9, since: 99, full: 0}, 0.2, 0.2, 2, {soft: 0.85}).tier // 2 (not below the floor)
 */
export function nextState(state, pressure, dt, floor, {soft}) {
  let {tier, over, under, since, full, drops = {}, pending = null} = state;
  since += dt;
  if (pending && since >= SETTLE_S) { drops = {...drops, [pending.tier]: Math.max(LEAST_DROP, pending.from - pressure)}; pending = null; }
  over = pressure > soft ? over + dt : 0;
  under = tier > floor && pressure + (drops[tier] ?? UNKNOWN_DROP) < soft - RELAX_MARGIN ? under + dt : 0;
  full = tier === LAST_TIER && pressure > 1 ? full + dt : 0;
  tier = Math.max(tier, floor);
  const urgent = pressure > 1; // already over the budget: no waiting
  if (((over >= OVER_HOLD_S && since >= SETTLE_S) || urgent) && tier < LAST_TIER) { tier++; over = 0; since = 0; pending = {tier, from: pressure}; }
  else if (under >= UNDER_HOLD_S && since >= SETTLE_S && tier > floor) { tier--; under = 0; since = 0; pending = null; }
  return {tier, over, under, since, full, drops, pending, refusing: full >= REFUSE_AFTER_S};
}
