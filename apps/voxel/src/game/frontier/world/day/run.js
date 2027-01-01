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
/** The account a kind of task is counted under: setting a pack down and picking it up are carrying (`pack`). */
const SECONDS_OF = {set: "pack", pick: "pack"};
/** What a body has said about a task it was not yet sent to. */
const NO_SENSE = {arrived: false, blocked: false, interrupt: null};

/** Pure function. An empty outcome record for a person's routine day. @example newOutcome(7, 3).seconds.walk // 0 */
export const newOutcome = (id, k) => ({id, personId: id, day: k, eaten: [], events: {}, startedAt: null, seconds: {walk: 0, eat: 0, table: 0, work: 0, sleep: 0, stay: 0, pack: 0, wait: 0, blocked: 0}, items: {}, skippedMeals: [], stretches: [], blocksPlaced: {}, blocksBroken: {}, dropped: [], past: [], skipped: [], stopped: [], endedAt: null});

/**
 * Command. A run of a routine day: tasks, the person's start delay and the time now (seconds into the routine day). Tasks whose deadline has already passed were done by the aggregate (the person was far
 * away): they are listed in `outcome.past`, not dropped. Mutates nothing outside the result.
 * @param {{id: number, k: number, tasks: object[], now: number, delay: number}} o
 * @returns {object} run
 * @example newRun({id: 1, k: 0, tasks: [{id: "a:go", kind: "go", deadline: 5}, {id: "a:stay", kind: "stay", deadline: 5, total: Infinity}], now: 6, delay: 0}).i // 2
 */
export function newRun({id, k, tasks, now, delay}) {
  const run = {id, k, tasks, i: 0, t: 0, now, delay, waitUntil: 0, blockedFor: 0, over: false, outcome: newOutcome(id, k), carry: null, fed: 0};
  while (run.i < tasks.length && tasks[run.i].deadline <= now) run.outcome.past.push(tasks[run.i++].id);
  if (run.i >= tasks.length) run.over = true;
  return run;
}

/**
 * Command. A run joined mid-day by someone who stands at the place of the task now (the aggregate had them there): the walk is done, and the act has been going on for `elapsed` seconds; an act whose
 * own length is already used up is past too. Mutates run.
 * @param {object} run - newRun @param {number} elapsed - seconds the act has been going
 * @example (() => { const r = newRun({id: 1, k: 0, tasks: [{id: "a:go", kind: "go", deadline: 50}, {id: "a:eat", kind: "eat", deadline: 50, total: 10}], now: 20, delay: 0}); joinAt(r, 4); return r.t; })() // 4
 */
export function joinAt(run, elapsed) {
  if (run.over) return;
  if (run.tasks[run.i].kind === "go") { run.outcome.past.push(run.tasks[run.i].id); run.i++; }
  const act = run.tasks[run.i];
  if (!act) { run.over = true; return; }
  if (elapsed >= act.total) { run.outcome.past.push(act.id); run.i++; run.over = run.i >= run.tasks.length; return; }
  run.t = Math.max(0, elapsed);
}

/** Pure function. The task now, or null when the day is over. @example currentOf({tasks: [{id: "a"}], i: 0}).id // "a" */
export const currentOf = run => run.tasks[run.i] ?? null;

/** Command. Moves to the next task and starts its clock; `by` says how the one before ended ("arrived", "done" or "deadline"), which decides whether the next walk waits the person's start delay. Mutates run. */
function next(run, by) {
  const ended = run.tasks[run.i];
  if (ended.kind === "eat" && !ended.account && by !== "dropped") { if (!ended.record) run.outcome.eaten.push({task: ended.id, seconds: run.t, item: ended.item ?? null}); else ended.record.seconds = run.t; } // a skipped meal is a record without an item; how long the meal took (its own timeline seconds); the record itself is made when the meal begins (emergent.js decideMeal)
  run.i++; run.t = 0; run.blockedFor = 0; run.winding = null;
  if (ended.kind === "eat") run.fed = run.now; // the body's hunger starts from the end of its last meal (tasks.js workStop)
  run.waitUntil = by === "deadline" && ended.kind !== "go" ? ended.deadline + run.delay : 0; // the town does not set off as one: a stretch that ended by the bell starts a moment apart for each person
  if (run.i >= run.tasks.length) run.over = true;
}

/** Name of the leg a person who is too tired (or has no meal left today) goes to after work: the walk home (schedule.js LEGS). */
const HOME_LEG = "home";

/**
 * Command. Work ended by need: the tasks between now and where the need sends the person are not done (listed in `outcome.skipped`), the day goes on from there. Hungry or dark: the go of the next meal's leg
 * (a tired body with nothing to eat goes home); tired: the walk home. Nothing to skip to: the day goes on with the next task. Mutates run.
 * @param {object} run @param {string} why - "hungry" | "dark" | "tired"
 * @example (() => { const r = newRun({id: 1, k: 0, tasks: [{id: "m:go", kind: "go", leg: 0, deadline: 9}, {id: "m:stay", kind: "stay", leg: 0, deadline: 9}, {id: "l:go", kind: "go", leg: 1, deadline: 19}, {id: "l:eat", kind: "eat", leg: 1, deadline: 19}], now: 0, delay: 0}); skipAfterStop(r, "hungry"); return r.i + " " + r.outcome.skipped.join(); })() // "2 m:go,m:stay"
 */
export function skipAfterStop(run, why) {
  run.outcome.stopped.push({why, at: run.now});
  run.hungerWork = null;
  if (why === "hungry") { const work = run.tasks[run.i - 1], go = run.tasks[run.i - 2]; if (work?.kind === "work" && work.until) run.hungerWork = go?.kind === "go" && go.leg === work.leg ? [go, work] : [work]; } // the stretch the hunger ended (its walk too): taken up again if the meal he went home for is not there (resumeWork)
  const wanted = t => (why === "tired" ? t.id.startsWith(HOME_LEG + ":") : t.kind === "eat");
  let at = run.tasks.findIndex((t, i) => i >= run.i && wanted(t));
  if (at < 0 && why !== "tired") at = run.tasks.findIndex((t, i) => i >= run.i && t.id.startsWith(HOME_LEG + ":"));
  if (at < 0) return;
  while (at > run.i && run.tasks[at - 1].leg === run.tasks[at].leg) at--; // the whole leg: its walk first
  run.outcome.skipped.push(...run.tasks.slice(run.i, at).map(t => t.id));
  run.i = at; run.t = 0; run.blockedFor = 0; run.waitUntil = 0;
}

/**
 * Command. A hunger stop sent the person home for a meal and the meal is not there (the household's food was eaten by others while he walked): the work stretch the hunger ended, and its walk, are put in again after the meal task
 * now under way, so he goes back to work and does not stand at home till evening (Ashglade, v9, 3 days: 44 of 44 hungry adults at home from 11:00 were on the evening stay with a skipped meal "no food"). The walk's deadline is the stretch's.
 * Invented, not approved by the owner. Mutates run.
 * @param {object} run @returns {boolean} whether work was put back
 * @example (() => { const r = newRun({id: 1, k: 0, tasks: [{id: "w:go", kind: "go", leg: 1, deadline: 9}, {id: "w:work", kind: "work", leg: 1, deadline: 90, until: true, total: Infinity}, {id: "s:go", kind: "go", leg: 2, deadline: 99}, {id: "s:eat", kind: "eat", leg: 2, deadline: 99, total: 5}], now: 0, delay: 0}); r.i = 2; skipAfterStop(r, "hungry"); r.i = 3; resumeWork(r); return r.tasks.map(t => t.id).join(); })() // "w:go,w:work,s:go,s:eat,w:go:again,w:work:again"
 */
export function resumeWork(run) {
  const back = run.hungerWork; run.hungerWork = null;
  if (!back || run.over) return false;
  const bell = back[back.length - 1].deadline;
  run.tasks.splice(run.i + 1, 0, ...back.map(t => ({...t, id: t.id + ":again", deadline: bell})));
  return true;
}

/** Command. Drops the task now and, for a go, the act of its leg after it (an act at a place the body never reached cannot be done). Records why. Mutates run; returns the dropped task ids. */
function drop(run, why) {
  const ids = [run.tasks[run.i].id];
  if (run.tasks[run.i].kind === "go") ids.push(run.tasks[run.i + 1]?.id);
  const {place} = run.tasks[run.i], spot = Array.isArray(place?.spot) ? [...place.spot] : null; // where the walk was going (a place made by a function has no spot to compare)
  run.outcome.dropped.push(...ids.filter(Boolean).map(id => ({kind: id, why, at: run.now, spot})));
  if (run.tasks[run.i].kind === "go") run.i++; // the act after it
  next(run, "dropped");
  return ids;
}

/** Why expire() drops a go whose deadline passed: the walk came too late, the place itself may be fine (refusedPlace ignores it). */
const LATE = "late";

/**
 * Pure function. Whether a walk to this place was dropped lately because the body found no way to it (a go that cannot reach its spot, drop): the same task id, the same spot, less than `retrySeconds` of the run's clock ago.
 * A duty offered again at once is dropped again at once (RIG town 2, miner Wren Wright, 3 days: 1339 walks "to the stall" dropped "no place to stand at the spot", 4830 go trips, 0 h of work); the day does not offer it again until the retry.
 * @param {{now: number, outcome: {dropped: object[]}}} run @param {string} id - the task id of the go (`stall:go`) @param {number[]|null} spot - [x, z] now asked for @param {number} retrySeconds
 * @returns {boolean}
 * @example refusedPlace({now: 100, outcome: {dropped: [{kind: "stall:go", why: "no place to stand at the spot", at: 90, spot: [3, 3]}]}}, "stall:go", [3, 3], 30) // true
 * @example refusedPlace({now: 100, outcome: {dropped: [{kind: "stall:go", why: "no place to stand at the spot", at: 90, spot: [3, 3]}]}}, "stall:go", [4, 3], 30) // false (another spot)
 * @example refusedPlace({now: 200, outcome: {dropped: [{kind: "stall:go", why: "no place to stand at the spot", at: 90, spot: [3, 3]}]}}, "stall:go", [3, 3], 30) // false (the retry is due)
 * @example refusedPlace({now: 100, outcome: {dropped: [{kind: "stall:go", why: "late", at: 90, spot: [3, 3]}]}}, "stall:go", [3, 3], 30) // false (late is not a refusal of the place)
 */
export const refusedPlace = (run, id, spot, retrySeconds) => !!spot && run.outcome.dropped.some(d => d.kind === id && d.why !== LATE && d.spot?.join() === spot.join() && run.now - d.at < retrySeconds);

/**
 * Command. Ends the tasks whose deadline the clock has passed: an act is cut where it stands, a go still walking has missed the leg (it and its act are dropped as "late"). Used after the clock moved
 * without the body (the person was called away by an alarm). Mutates run. @param {object} run @returns {Array<{type: string, task: string, why?: string}>} events
 * @example (() => { const r = newRun({id: 1, k: 0, tasks: [{id: "a:go", kind: "go", deadline: 5}, {id: "a:stay", kind: "stay", deadline: 5}, {id: "b:go", kind: "go", deadline: 9}], now: 0, delay: 0}); r.now = 6; return expire(r).length; })() // 2
 */
export function expire(run) {
  const events = [];
  while (!run.over && run.now >= run.tasks[run.i].deadline - EPS) {
    const task = run.tasks[run.i];
    if (task.kind === "go") events.push(...drop(run, LATE).map(id => ({type: "dropped", task: id, why: LATE})));
    else { events.push({type: "done", task: task.id, by: "deadline"}); next(run, "deadline"); }
  }
  return events;
}

/**
 * Command. Advances a run by `dt` game seconds. Returns the events of the step: {type: "done"|"dropped", task, why?}.
 * A go ends when the body says it arrived (the time left of that frame is spent: the arrival is only known at the end of a frame); an act spends the time on itself and ends by its own total or its deadline.
 *
 * @param {object} run - newRun @param {number} dt - game seconds @param {{arrived: boolean, blocked: boolean, final?: boolean, landWait?: boolean, interrupt: object|null, lagging?: boolean, idle?: boolean}} sense - what the body did this frame (landWait: blocked because the land to walk on is not loaded yet: the wait does not run down BLOCK_WAIT; final: blocked and the body searched the whole window, only a changed block could help: the go is dropped at once, not after BLOCK_WAIT; lagging: not yet where the act's figure stands: the act's clock waits; idle: the crew has nothing due, the seconds of a work act are `wait`, not work)
 * @returns {Array<{type: string, task: string, why?: string}>} events
 * @example (() => { const r = newRun({id: 1, k: 0, tasks: [{id: "w:go", kind: "go", deadline: 50}, {id: "w:work", kind: "work", deadline: 50, total: Infinity}], now: 0, delay: 0}); return stepRun(r, 1, {arrived: true}).map(e => e.type); })() // ["done"]
 */
export function stepRun(run, dt, senseNow) {
  const events = [], seconds = run.outcome.seconds;
  const first = run.i; // what the body did this frame is the answer to the task it was sent to: a task that starts in the same step has not been answered yet
  let left = dt;
  while (left > 1e-9 && !run.over) {
    const task = run.tasks[run.i], sense = run.i === first ? senseNow : NO_SENSE;
    if (run.now >= task.deadline - EPS) { events.push(...expire(run)); continue; }
    if (task.kind === "go") {
      if (run.now < run.waitUntil) { const used = Math.min(left, run.waitUntil - run.now, task.deadline - run.now); seconds.wait += used; run.now += used; left -= used; continue; }
      const used = Math.min(left, task.deadline - run.now);
      run.now += used; left -= used;
      if (sense.arrived) { seconds.walk += used; events.push({type: "done", task: task.id, by: "arrived"}); next(run, "arrived"); left = 0; continue; }
      if (sense.blocked) { seconds.blocked += used; if (!sense.landWait) run.blockedFor += used; /* land not loaded yet: waiting for it is not a way that is shut; only the go's deadline ends the wait */ if (sense.final || run.blockedFor >= BLOCK_WAIT) { const ids = drop(run, sense.final ? "no place to stand at the spot" : "no way through the blocks"); events.push(...ids.map(id => ({type: "dropped", task: id, why: "cannot reach"}))); } } else { seconds.walk += used; run.blockedFor = 0; }
      continue;
    }
    if (sense.final) { events.push(...drop(run, "no place to stand at the spot").map(id => ({type: "dropped", task: id, why: "cannot reach"}))); continue; } // an act at a spot the body can never reach (inside a wall): dropped at once, the day goes on with its next task
    const used = Math.min(left, task.deadline - run.now, task.total - run.t);
    run.now += used; left -= used;
    if (sense.interrupt) seconds.blocked += used; else if (sense.lagging) seconds[sense.blocked ? "blocked" : "walk"] += used; // the body is walking to where the act's figure stands: the act's clock waits for it
    else if (sense.idle && task.kind === "work") seconds.wait += used; // the crew has nothing due (the sim has no work for the stand now): the person waits at their post, and no work is credited for it
    else { run.t += used; seconds[task.account ?? SECONDS_OF[task.kind] ?? task.kind] += used; } // (task.account: a supper sat at without eating is "table", not "eat") an interrupted act does not advance: its work is not done
    if (run.t >= task.total - 1e-9) { events.push({type: "done", task: task.id, by: "done"}); next(run, "done"); } else if (task.until && (sense.stop || run.winding) && (run.winding ??= sense.stop) && sense.windDone) { const why = run.winding; events.push({type: "done", task: task.id, by: why}); next(run, why); skipAfterStop(run, why); } // a need ended the work: the figure winds up first (the crew's own way back: out of the pit, the tool on its peg) and the act ends where it rests (sense.windDone)
    else if (run.now >= task.deadline - EPS) events.push(...expire(run)); // the bell rang in this step
  }
  return events;
}
