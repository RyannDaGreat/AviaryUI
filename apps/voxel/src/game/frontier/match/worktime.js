/**
 * MEASURED work time, by source. Every column of the match table that says "work seconds" names where the number comes from:
 *   rig events  = the plan's blows and hand events that landed while the body stood at the step's standing place (workview.js workDone); seconds = the spans between such events (below)
 *   task list   = mind1's per-person-day outcome record `seconds.work` (day/emergent.js `outcomes`); only when the emergent switch is on for the job
 *   actor layer = the `seconds` of the records the player's verbs return (actor/actor.js report); only trades that use the actor layer (builders today)
 * The plan's own label "works" is NOT a source: a body's share of it equals the plan's by construction.
 * Glossary: stand event = a rig event (hit, close, open) with the body at the stand; run = stand events at most EVENT_GAP_SECONDS apart; span = first to last event of a run.
 */
import {Actor} from "../../actor/actor.js";
import {DAY_SECONDS} from "../../weather/model.js";

/** Longest wait (game seconds) between two stand events that still counts as one run of work: a plan's blows come every 0.5 to 1.5 s and a hand event follows its walk within a few seconds. Invented, not approved by owner. */
export const EVENT_GAP_SECONDS = 6;

/**
 * Pure function. Seconds of work in a list of event times: the runs of events at most `gap` apart each count first to last (a single event counts 0).
 * @param {number[]} times - game seconds, ascending @param {number} [gap] @returns {number}
 * @example workSecondsOf([0, 1, 2, 3]) // 3
 * @example workSecondsOf([0, 1, 100, 101.5]) // 2.5 (two runs: 1 s and 1.5 s)
 * @example workSecondsOf([5]) // 0
 */
export function workSecondsOf(times, gap = EVENT_GAP_SECONDS) {
  let total = 0, start = null, last = null;
  for (const t of times) {
    if (last !== null && t - last > gap) { total += last - start; start = t; } else if (start === null) start = t;
    last = t;
  }
  return last === null ? 0 : total + last - start;
}

/**
 * Pure function. One row of measured work time for a job from its people's records.
 * @param {Array<{job: string, work: {events: number, atStand: number, standTimes: number[]}}>} records @param {string} job @param {number} days
 * @returns {{workers: number, events: number, atStand: number, rigSecondsPerWorkerDay: number|null}} null per-day seconds when the job has no workers
 * @example workRow([{job: "smith", work: {events: 4, atStand: 2, standTimes: [10, 11]}}], "smith", 1) // {workers: 1, events: 4, atStand: 2, rigSecondsPerWorkerDay: 1}
 */
export function workRow(records, job, days) {
  const mine = records.filter(r => r.job === job);
  if (!mine.length) return {workers: 0, events: 0, atStand: 0, rigSecondsPerWorkerDay: null};
  return {workers: mine.length, events: mine.reduce((s, r) => s + r.work.events, 0), atStand: mine.reduce((s, r) => s + r.work.atStand, 0), rigSecondsPerWorkerDay: mine.reduce((s, r) => s + workSecondsOf(r.work.standTimes), 0) / mine.length / days};
}

/**
 * Pure function. Task-list work seconds per worker-day of a job from mind1's outcomes (null when the job has no outcome: the switch is off for it).
 * @param {Array<{id: number, seconds: {work: number}}>} outcomes @param {Map<number, string>|Object<number, string>} jobOf - person id -> job @param {string} job @param {number} workers @param {number} days
 * @returns {number|null}
 * @example outcomeWorkPerWorkerDay([{id: 1, seconds: {work: 600}}], {1: "woodcutter"}, "woodcutter", 2, 1) // 300
 * @example outcomeWorkPerWorkerDay([], {}, "woodcutter", 2, 1) // null
 */
export function outcomeWorkPerWorkerDay(outcomes, jobOf, job, workers, days) {
  const get = id => (jobOf instanceof Map ? jobOf.get(id) : jobOf[id]), mine = outcomes.filter(o => get(o.id) === job);
  return mine.length && workers ? mine.reduce((s, o) => s + (o.seconds.work ?? 0), 0) / workers / days : null;
}

/**
 * Command (replaces Actor.prototype.report for the rest of the process, counting through: the call goes on unchanged; installing again starts a new tally). Counts the `seconds` of every ok record the actors' verbs return, by verb.
 * @returns {{seconds: Object<string, number>, records: number}} the tally that fills as the actors work
 */
export function installActorSeconds() {
  const proto = Actor.prototype, original = proto.report.original ?? proto.report, tally = {seconds: {}, records: 0};
  const counted = function (run) { const rec = original.call(this, run); if (rec.ok) { tally.seconds[rec.verb] = (tally.seconds[rec.verb] ?? 0) + rec.seconds; tally.records++; } return rec; };
  counted.original = original;
  proto.report = counted;
  return tally;
}

export {DAY_SECONDS};
