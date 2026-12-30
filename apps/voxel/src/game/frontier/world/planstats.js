/**
 * Per-stretch counters of a rig plan, for headless measuring (no rendering needed): how many units the plan makes (strike steps that change the work: a tree felled, a cell reaped, ploughed or sown, a block dug), how many it
 * carries to their place (puts that end a carry: a log, a sheaf, a basket tipped, a piece laid on a heap or counter), the seconds it spends fetching and hanging back tools, and the seconds it spends walking. The plans are
 * the ones the crews play (woodplans.js, farmplans.js, mineplans.js, shopplans.js, stallkeep.js): a plan is a pure function of the sim's amounts and the time, so these counters are too.
 *
 * Glossary: stretch = one working leg of the day; made = units the plan works; carried = units it brings to their place.
 */
import {lineOf} from "./rigplan.js";

/** The counters of nothing (the start of a sum). */
export const ZERO_STATS = Object.freeze({made: 0, carried: 0, fetchSeconds: 0, walkSeconds: 0, seconds: 0});

/** Tags of the strike steps that make a unit (woodplans.js "fell", farmplans.js strikes by op, mineplans.js "dig"). */
const MAKE_TAGS = new Set(["fell", "cut", "dig", "reap", "plough", "sow"]);
/** Tags of the put steps that bring a unit to its place (a log laid on the rick, a sheaf on the town's pile, a basket tipped, a piece set down on a heap or a counter). */
const CARRY_TAGS = new Set(["drop", "deliver", "tip", "stall_put"]);
/** Tags of the steps that take a tool from its place and hang it back. */
const FETCH_TAGS = new Set(["fetch", "stow"]);

/**
 * Pure function. The counters of a plan up to a time: a unit counts when its step is over, walking and fetching seconds count as far as they have been played.
 *
 * @param {{start: object, steps: object[], objects: object}} plan - rigplan.js shape @param {number} [upTo] - seconds into the plan (default: all of it)
 * @returns {{made: number, carried: number, fetchSeconds: number, walkSeconds: number, seconds: number}} seconds = the plan's length up to its last hold, or upTo when that is less
 * @example planStats({start: {x: 0, z: 0, yaw: 0}, objects: {}, steps: [{kind: "walk", path: [[0, -4]], speed: 2}, {kind: "hold", st: {x: 0, z: -4, yaw: 0}}]}).walkSeconds // 2
 * @example planStats({start: {x: 0, z: 0, yaw: 0}, objects: {}, steps: [{kind: "walk", path: [[0, -4]], speed: 2}, {kind: "hold", st: {x: 0, z: -4, yaw: 0}}]}, 0.5).walkSeconds // 0.5
 */
export function planStats(plan, upTo = Infinity) {
  const line = lineOf(plan), out = {made: 0, carried: 0, fetchSeconds: 0, walkSeconds: 0, seconds: Math.min(upTo, line.at(-1).start)};
  for (const {step, start, dur} of line.slice(0, -1)) {
    const played = Math.max(0, Math.min(dur, upTo - start)), over = start + dur <= upTo;
    if (step.kind === "walk") out.walkSeconds += played;
    else if (over && step.kind === "strike" && MAKE_TAGS.has(step.tag ?? step.op)) out.made++;
    else if (over && step.kind === "put" && CARRY_TAGS.has(step.tag)) out.carried++;
    if (FETCH_TAGS.has(step.tag)) out.fetchSeconds += played;
  }
  return out;
}

/**
 * Pure function. The sum of the counters of several plans (a chain of plans, or the stretches of a day).
 * @param {Array<ReturnType<typeof planStats>>} all @returns {ReturnType<typeof planStats>}
 * @example sumStats([{made: 1, carried: 0, fetchSeconds: 2, walkSeconds: 3, seconds: 5}, {made: 2, carried: 1, fetchSeconds: 0, walkSeconds: 1, seconds: 4}]).made // 3
 */
export const sumStats = all => all.reduce((a, s) => Object.fromEntries(Object.keys(a).map(k => [k, a[k] + s[k]])), {...ZERO_STATS});
