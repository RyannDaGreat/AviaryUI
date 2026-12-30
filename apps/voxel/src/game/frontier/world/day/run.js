/**
 * The runner of a villager's day: walks the task list (tasks.js) by GAME seconds, never by frames, so x1 and x100 give the same day. What ends a task is the body (arrived) or the act (its own seconds
 * done); the clock supplies only the deadlines. Lateness chains: a task that ends late starts the next one late; an act is cut at its deadline; a go that is still walking at its deadline is dropped
 * with its act; a body that cannot get anywhere is dropped after BLOCK_WAIT. While the body is interrupted (the block its act works at is gone, or it is dark) the act's own clock stands still, so
 * the act never finishes by the clock and nobody is credited with work nobody did.
 * Glossary: run = the state of one villager's day {tasks, i, t, now, outcome}; sense = what the body says this frame {arrived, blocked, interrupt}; outcome = the one record per person per day the sim is given.
 */

/** Game seconds a body that has no way to its task's place waits before the task (and the act at that place) is dropped. A wait needs a reason: a door held by someone or a hop in progress clears within seconds. Not approved by owner. */
export const BLOCK_WAIT = 60;
/** Game seconds of rounding slack when a clock reaches a deadline (floating point sums of many steps). */
const EPS = 1e-9;

/** Pure function. An empty outcome record for a person's routine day. @example newOutcome(7, 3).seconds.walk // 0 */
export const newOutcome = (id, k) => ({id, day: k, seconds: {walk: 0, eat: 0, work: 0, sleep: 0, stay: 0, wait: 0, blocked: 0}, items: {}, blocksPlaced: {}, blocksBroken: {}, dropped: [], past: [], endedAt: null});

/**
 * Command. A run of a routine day: tasks, the person's start delay and the time now (seconds into the routine day). Tasks whose deadline has already passed were done by the aggregate (the person was far
 * away): they are listed in `outcome.past`, not dropped. Mutates nothing outside the result.
 * @param {{id: number, k: number, tasks: object[], now: number, delay: number}} o
 * @returns {object} run
 * @example newRun({id: 1, k: 0, tasks: [{id: "a:go", kind: "go", deadline: 5}, {id: "a:stay", kind: "stay", deadline: 5, total: Infinity}], now: 6, delay: 0}).i // 2
 */
export function newRun({id, k, tasks, now, delay}) {
  const run = {id, k, tasks, i: 0, t: 0, now, delay, waitUntil: 0, blockedFor: 0, over: false, outcome: newOutcome(id, k), carry: null};
  while (run.i < tasks.length && tasks[run.i].deadline <= now) run.outcome.past.push(tasks[run.i++].id);
  if (run.i >= tasks.length) run.over = true;
  return run;
}

/** Pure function. The task now, or null when the day is over. @example currentOf({tasks: [{id: "a"}], i: 0}).id // "a" */
export const currentOf = run => run.tasks[run.i] ?? null;

/** Command. Moves to the next task and starts its clock; `by` says how the one before ended ("arrived", "done" or "deadline"), which decides whether the next walk waits the person's start delay. Mutates run. */
function next(run, by) {
  const ended = run.tasks[run.i];
  run.i++; run.t = 0; run.blockedFor = 0;
  run.waitUntil = by === "deadline" && ended.kind !== "go" ? ended.deadline + run.delay : 0; // the town does not set off as one: a stretch that ended by the bell starts a moment apart for each person
  if (run.i >= run.tasks.length) run.over = true;
}

/** Command. Drops the task now and, for a go, the act of its leg after it (an act at a place the body never reached cannot be done). Records why. Mutates run; returns the dropped task ids. */
function drop(run, why) {
  const ids = [run.tasks[run.i].id];
  if (run.tasks[run.i].kind === "go") ids.push(run.tasks[run.i + 1]?.id);
  run.outcome.dropped.push(...ids.filter(Boolean).map(id => ({kind: id, why})));
  if (run.tasks[run.i].kind === "go") run.i++; // the act after it
  next(run, "dropped");
  return ids;
}

/**
 * Command. Ends the tasks whose deadline the clock has passed: an act is cut where it stands, a go still walking has missed the leg (it and its act are dropped as "late"). Used after the clock moved
 * without the body (the person was called away by an alarm). Mutates run. @param {object} run @returns {Array<{type: string, task: string, why?: string}>} events
 * @example (() => { const r = newRun({id: 1, k: 0, tasks: [{id: "a:go", kind: "go", deadline: 5}, {id: "a:stay", kind: "stay", deadline: 5}, {id: "b:go", kind: "go", deadline: 9}], now: 0, delay: 0}); r.now = 6; return expire(r).length; })() // 2
 */
export function expire(run) {
  const events = [];
  while (!run.over && run.now >= run.tasks[run.i].deadline - EPS) {
    const task = run.tasks[run.i];
    if (task.kind === "go") events.push(...drop(run, "late").map(id => ({type: "dropped", task: id, why: "late"})));
    else { events.push({type: "done", task: task.id, by: "deadline"}); next(run, "deadline"); }
  }
  return events;
}

/**
 * Command. Advances a run by `dt` game seconds. Returns the events of the step: {type: "done"|"dropped", task, why?}.
 * A go ends when the body says it arrived (the time left of that frame is spent: the arrival is only known at the end of a frame); an act spends the time on itself and ends by its own total or its deadline.
 *
 * @param {object} run - newRun @param {number} dt - game seconds @param {{arrived: boolean, blocked: boolean, interrupt: object|null}} sense - what the body did this frame
 * @returns {Array<{type: string, task: string, why?: string}>} events
 * @example (() => { const r = newRun({id: 1, k: 0, tasks: [{id: "w:go", kind: "go", deadline: 50}, {id: "w:work", kind: "work", deadline: 50, total: Infinity}], now: 0, delay: 0}); return stepRun(r, 1, {arrived: true}).map(e => e.type); })() // ["done"]
 */
export function stepRun(run, dt, sense) {
  const events = [], seconds = run.outcome.seconds;
  let left = dt;
  while (left > 1e-9 && !run.over) {
    const task = run.tasks[run.i];
    if (run.now >= task.deadline - EPS) { events.push(...expire(run)); continue; }
    if (task.kind === "go") {
      if (run.now < run.waitUntil) { const used = Math.min(left, run.waitUntil - run.now, task.deadline - run.now); seconds.wait += used; run.now += used; left -= used; continue; }
      const used = Math.min(left, task.deadline - run.now);
      run.now += used; left -= used;
      if (sense.arrived) { seconds.walk += used; events.push({type: "done", task: task.id, by: "arrived"}); next(run, "arrived"); left = 0; continue; }
      if (sense.blocked) { seconds.blocked += used; run.blockedFor += used; if (run.blockedFor >= BLOCK_WAIT) { const ids = drop(run, "no way through the blocks"); events.push(...ids.map(id => ({type: "dropped", task: id, why: "cannot reach"}))); } } else { seconds.walk += used; run.blockedFor = 0; }
      continue;
    }
    const used = Math.min(left, task.deadline - run.now, task.total - run.t);
    run.now += used; left -= used;
    if (sense.interrupt) seconds.blocked += used; else { run.t += used; seconds[task.kind] += used; } // an interrupted act does not advance: its work is not done
    if (run.t >= task.total - 1e-9) { events.push({type: "done", task: task.id, by: "done"}); next(run, "done"); } else if (run.now >= task.deadline - EPS) events.push(...expire(run)); // the bell rang in this step
  }
  return events;
}
