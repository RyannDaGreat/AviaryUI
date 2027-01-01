/**
 * Work rounds: what a worker does with their hands during a working stretch of the day, as a list of stops. A round is some steps done once (`pre`: dig bait) and some
 * done again and again until the stretch ends (`loop`: cast, wait, reel). Where the worker is at any second is a pure function of the seconds since the stretch began, so
 * nothing is simulated, a jump in time shows the same picture as watching it, and speed x1 and x100 agree. The sim decides that the town has fishers (or farmers, ...); this
 * file only lays their working hours out as walking and doing. Every duration here is invented and not approved by owner.
 *
 * Glossary: step = {at: [x, z], face: [x, z], act, dur, carry?}: stand at `at`, face `face`, do `act` for `dur` seconds, holding `carry` (a good or prop name or null);
 * timeline = the steps with the walks between them worked out (a path of waypoints and its length); loop = the part of the round that repeats.
 */
import {WALK_SPEED} from "./walkspeed.js";
import {walkAlong} from "./pathfind.js";

/** Walking pace (blocks per second) of a worker on their round: the town's one walking speed (walkspeed.js). */
export const ROUND_WALK_SPEED = WALK_SPEED;

/**
 * Pure function. The timeline of a round: every step with the walk to it (from where the previous step left off; the first from `from`).
 *
 * @param {{pre: object[], loop: object[]}} round @param {number[]} from - [x, z] where the stretch begins
 * @param {(a: number[], b: number[]) => number[][]} pathOf - waypoints after a up to and including b (life.js: the town's path finding)
 * @param {number} [speed] - blocks per second
 * @returns {{segs: object[], preCount: number, preSeconds: number, loopSeconds: number}} segs: {kind: "walk", from, path, len, seconds, carry} and {kind: "act", step, seconds};
 *   preCount = how many segs are the once-only part; loopSeconds = 0 when the round has no loop
 * @example roundTimeline({pre: [], loop: [{at: [10, 0], face: [20, 0], act: "cast", dur: 20}]}, [0, 0], (a, b) => [b], 2).segs.map(s => s.kind + ":" + s.seconds) // ["walk:5", "act:20"]
 */
export function roundTimeline(round, from, pathOf, speed = ROUND_WALK_SPEED) {
  const segs = [];
  let at = from;
  const walkTo = step => {
    const path = step.via ? [...pathOf(at, step.via[0]), ...step.via.slice(1), step.at] : pathOf(at, step.at), len = lengthOf(at, path); // via: waypoints to pass first (a gate into a fenced place)
    if (len > 0) segs.push({kind: "walk", from: at, path, len, seconds: len / speed, carry: step.carry ?? null});
    at = step.at;
  };
  const doStep = step => { walkTo(step); segs.push({kind: "act", step, seconds: step.dur}); };
  round.pre.forEach(doStep);
  if (round.loop.length) walkTo(round.loop[0]); // the walk into the loop is done once: the loop itself starts on its first act
  const preCount = segs.length, preSeconds = segs.reduce((a, s) => a + s.seconds, 0);
  round.loop.forEach((step, i) => { if (i === 0) segs.push({kind: "act", step, seconds: step.dur}); else doStep(step); });
  if (round.loop.length) walkTo(round.loop[0]); // and back to the first act for the next lap
  return {segs, preCount, preSeconds, loopSeconds: segs.slice(preCount).reduce((a, s) => a + s.seconds, 0)};
}

/** Pure function. The length of a path of waypoints from a point. @example lengthOf([0, 0], [[3, 4]]) // 5 */
export const lengthOf = (from, path) => { let at = from, len = 0; for (const p of path) { len += Math.hypot(p[0] - at[0], p[1] - at[1]); at = p; } return len; };

/**
 * Pure function. How many laps of the loop are finished `seconds` into the stretch: the timeline alone says (a live step is not asked: asking it for a time that is not now would move the crew's record of the worker).
 * @param {object} timeline - roundTimeline result @param {number} seconds - since the stretch began @returns {number}
 * @example const tl = roundTimeline({pre: [], loop: [{at: [10, 0], face: [20, 0], act: "cast", dur: 20}]}, [0, 0], (a, b) => [b], 2); lapsAt(tl, 25 + 20) // 2
 * @example lapsAt(tl, 3) // 0
 */
export function lapsAt({preSeconds, loopSeconds}, seconds) {
  return seconds >= preSeconds && loopSeconds > 0 ? Math.floor((seconds - preSeconds) / loopSeconds) : 0;
}

/**
 * Pure function. Where the worker is `seconds` into the stretch, and what they do: the segment they are in, the position, the way they face, whether they walk, the act and the
 * seconds into it, what they hold, and how many laps of the loop they have finished.
 *
 * @param {object} timeline - roundTimeline result @param {number} seconds - since the stretch began (0 or more) @param {number} [left] - seconds the stretch has left (a live step plans its work by it)
 * @returns {{x: number, z: number, dx: number, dz: number, moving: boolean, act: string|null, t: number, carry: string|null, laps: number, step: object|null}}
 * @example const tl = roundTimeline({pre: [], loop: [{at: [10, 0], face: [20, 0], act: "cast", dur: 20}]}, [0, 0], (a, b) => [b], 2); roundAt(tl, 5).act // "cast" (arrived at second 5)
 * @example roundAt(tl, 10).t // 5 (five seconds into the cast)
 * @example roundAt(tl, 25 + 20).laps // 2
 */
export function roundAt(timeline, seconds, left = Infinity) {
  const {segs, preCount, preSeconds, loopSeconds} = timeline;
  let s = Math.max(0, seconds), laps = 0, list = segs;
  if (s >= preSeconds && loopSeconds > 0) { laps = Math.floor((s - preSeconds) / loopSeconds); s = (s - preSeconds) % loopSeconds; list = segs.slice(preCount); } // past the once-only part: lap after lap
  let carry = null;
  for (const seg of list) {
    if (s < seg.seconds || seg === list.at(-1)) {
      const k = Math.min(s, seg.seconds);
      if (seg.kind === "walk") { const w = walkAlong(seg.from, seg.path, k * (seg.len / seg.seconds)); return {x: w.x, z: w.z, dx: w.dx, dz: w.dz, moving: !w.done, act: null, t: 0, carry: seg.carry, laps, step: null}; }
      const {at, face} = seg.step;
      if (seg.step.live) { const now = seg.step.live(k, left); return {...now, carry: now.carry ?? seg.step.carry ?? null, laps, step: seg.step}; } // a live step may carry something itself (a woodcutter with a log) // a step whose place and act follow the world (workview.js): {x, z, dx, dz, moving, act, t}
      return {x: at[0], z: at[1], dx: face[0] - at[0], dz: face[1] - at[1], moving: false, act: seg.step.act, t: k, carry: seg.step.carry ?? null, doing: seg.step.doing, laps, step: seg.step};
    }
    s -= seg.seconds; carry = seg.kind === "walk" ? seg.carry : seg.step.carry ?? null;
  }
  return {x: 0, z: 0, dx: 0, dz: 1, moving: false, act: null, t: 0, carry, laps, step: null};
}
