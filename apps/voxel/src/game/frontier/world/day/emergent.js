/**
 * Emergent days: a villager of a converted job lives a day as a list of tasks (tasks.js) that their real body carries out (run.js). life.js asks `placeOf` for the INTENT of the task now (the body walks
 * there on the real blocks: bodies.js) and tells `after` what the body did, which ends the task or not. The places still come from life.js (whereLeg: where the leg of the day is) and the choreography of
 * an act still comes from the existing plans (meal timeline, work round), started from the moment the act begins. Not near the player a person has no day of their own: they are left to the clock's
 * placeAt (the aggregate), and take their day up again from the clock when a creature is made.
 * Switch: `enabled` (off by default) and `jobs` (the converted jobs; everyone else keeps placeAt, so a mixed town works). Tested by tests/frontier_emergent.mjs.
 * Glossary: intent = the placeAt-shaped place the body is sent to; handOver = the person leaves the near radius: the rest of the day is the aggregate's; outcome = the record of the day's seconds per kind (run.js).
 * Every number here is invented, not approved by owner.
 */
import {LEGS, ownTime} from "../schedule.js";
import {classOf} from "../ages.js";
import {START_TIME} from "../calendar.js";
import {tasksOf, placeFor, routineOf} from "./tasks.js";
import {CATCHUP} from "../bodies.js";
import {newRun, currentOf, stepRun, expire} from "./run.js";

/** Blocks from the indoor cell at which a villager sent indoors counts as gone in (life.js INSIDE_REACHED, same value). */
const INSIDE_REACHED = 0.5;
/** A far-away stand-in for "the whole walk is done": seconds into a walk after which `arrive` gives the final pose (life.js arrive). */
const WALK_DONE = 1e9;

export class EmergentDays {
  /** @param {object} av - the Avatars (life.js) */
  constructor(av) { this.av = av; this.enabled = false; this.jobs = new Set(["farmer"]); this.outcomes = []; }

  /** Command. Switches emergent days on or off; `jobs` (optional) replaces the converted jobs. Mutates this. @example av.emergent.enable(true, ["farmer"]) */
  enable(on = true, jobs = null) { this.enabled = on; if (jobs) this.jobs = new Set(jobs); }

  /** Query. Whether a resident lives an emergent day: the switch is on, their job is converted, they are not a baby (carried) and not a far worker with a pack (their day is the pack's). @param {object} e @returns {boolean} */
  covers(e) { return this.enabled && this.jobs.has(e.person.job) && classOf(e.person.age).name !== "baby" && !this.av.isFar(e); }

  /**
   * Pure function. The walking speed to give the body for an intent: a body chasing the clock's plan may run at CATCHUP times its pace to catch up; one walking to a task's place walks at its own pace (nothing to catch up with).
   * @param {{emergent?: boolean}} w - intent @param {number} base - blocks per second at pace 1 @returns {number}
   * @example new EmergentDays(null).walkSpeed({emergent: true}, 1.7) // 1.1333 (bodies.js multiplies by CATCHUP 1.5: the body walks at 1.7)
   * @example new EmergentDays(null).walkSpeed({}, 1.7) // 1.7
   */
  walkSpeed(w, base) { return w.emergent ? base / CATCHUP : base; }

  /** Query. The person's own time in days since the world began (their trade's hours are ahead of the clock: schedule.js ownTime). @param {object} e @returns {number} */
  ownDays(e) { return START_TIME + this.av.rt.clock + ownTime(e.person, 0); }

  /** Command. Makes the day's task list for a resident from now (dawn of their routine day, or the moment a creature was made): tasks whose deadline has passed were the aggregate's. Mutates `e.day`. @param {object} e */
  begin(e) {
    const av = this.av, DS = av.g.ages.daySeconds, {k, rel} = routineOf(this.ownDays(e), LEGS[0].from);
    const mealOf = (idx, place) => (place.meal ? av.mealPlan(e, idx, this.mealFrom(e, idx)) : null);
    const tasks = tasksOf(LEGS, idx => av.whereLeg(e, idx), DS, (idx, place) => { const plan = mealOf(idx, place); return plan?.timeline ? plan.total : Infinity; });
    e.day = newRun({id: e.person.id, k, tasks, now: rel * DS, delay: e.delay});
  }

  /** Query. Where a meal timeline starts: inside the door for breakfast (they got up inside), the doorstep for the others (they come from work). Null when the house has no table. @param {object} e @param {number} idx @returns {number[]|null} */
  mealFrom(e, idx) {
    const site = this.av.homeFacts(e).site;
    return !site ? null : idx === 0 ? this.av.indoorCell(e) : site.out;
  }

  /**
   * Query. The place of a task as the day would have it were the body already there: the pose at the START of an act's own plan (so a go ends where the act begins).
   * @param {object} e @param {object} task @param {number} left - seconds to the deadline @returns {object} placeAt-shaped
   */
  poseOf(e, task, left, t = 0) {
    const av = this.av, idx = task.leg, place = placeFor(task, e.mob?.body);
    if (place.meal) { const plan = av.mealPlan(e, idx, this.mealFrom(e, idx)); if (plan.timeline) return av.planPlace(plan, t, place, e); }
    if (place.round) return av.roundPlace(e, idx, place, t, left, place.spot);
    const prev = (idx + LEGS.length - 1) % LEGS.length;
    return av.arrive(e, LEGS[prev].name + ">" + LEGS[idx].name, av.whereLeg(e, prev), place, WALK_DONE);
  }

  /**
   * Query (settles the run: a person called away by an alarm comes back to find the deadlines that passed). The intent of a resident's task now, or null when they live the clock's day (not covered, or no creature).
   * @param {object} e - entry @returns {object|null} placeAt-shaped, marked `emergent`
   */
  placeOf(e) {
    if (!this.covers(e)) { if (e.day) this.handOver(e); return null; }
    if (!e.mob && !e.day?.inside) { if (e.day) this.handOver(e); return null; }
    if (e.mob && e.day?.inside) e.day.inside = false; // they came out: a body again
    if (!e.day || e.day.over) { if (e.day) this.finish(e); this.begin(e); }
    const run = e.day;
    this.report(e, expire(run));
    if (run.over) return this.placeOf(e);
    const task = currentOf(run), left = task.deadline - run.now, b = e.mob?.body;
    run.lastPlace = task.kind === "go" ? run.lastPlace : task.place;
    if (task.kind === "go") {
      if (run.now < run.waitUntil && b) return {...this.standing(e, run, b), emergent: true};
      const pose = this.poseOf(e, task, left);
      run.targetHidden = !!pose.hidden;
      return {...pose, moving: true, doing: "is walking", lift: 0, meal: undefined, act: undefined, rig: undefined, carry: undefined, emergent: true, task: task.id};
    }
    return {...this.poseOf(e, task, left, run.t), emergent: true, task: task.id};
  }

  /** Query. The intent of a person waiting to set off (their start delay): they stand where the body is, as they were. @returns {object} */
  standing(e, run, b) { return {x: b.x, z: b.z, dx: 0, dz: 1, moving: false, hidden: false, doing: run.lastPlace?.doing ?? "is at home", lift: 0}; }

  /**
   * Command. What the body did this frame: ends or does not end the task (run.js stepRun). A frame in which the day's place was not ours (an alarm, a festival) only moves the clock.
   * Mutates the run, `rt.events` and `this.outcomes`.
   * @param {object} e @param {object} w - the intent the body was sent to (the converted one: `entering` when sent indoors) @param {object} r - Bodies.step result @param {number} dt - game seconds
   */
  after(e, w, r, dt) {
    const run = e.day;
    if (!run) return;
    if (!w.emergent) { run.now += dt; return; }
    const task = currentOf(run);
    const indoors = task?.kind === "go" && run.targetHidden && !this.av.canEnter(e, {doing: ""}), enters = !!w.entering && Math.hypot(r.x - w.x, r.z - w.z) < INSIDE_REACHED;
    const sense = {arrived: r.arrived || enters || indoors, blocked: r.blocked, interrupt: r.interrupt};
    const events = stepRun(run, dt, sense);
    if (events.some(ev => ev.type === "done" && ev.by === "arrived") && (run.targetHidden)) run.inside = true; // gone in at the door: the sleeper's creature goes, the day stays
    this.report(e, events);
    if (run.over) this.finish(e, r);
  }

  /** Command. The day of a person without a creature who has gone indoors goes on (the clock does: sleeping behind the door). @param {object} e @param {number} dt */
  idle(e, dt) {
    const run = e.day;
    if (!run?.inside) return;
    this.report(e, stepRun(run, dt, {arrived: false, blocked: false, interrupt: null}));
    if (run.over) this.finish(e);
  }

  /** Command. The person left the near radius: the day's outcome so far is recorded, with the tasks left to the aggregate. Mutates `e.day`, `this.outcomes`. @param {object} e */
  handOver(e) {
    const run = e.day;
    if (!run) return;
    run.outcome.aggregate = run.tasks.slice(run.i).map(t => t.id);
    this.record(e, run);
    e.day = null;
  }

  /** Command. The routine day is over: its one outcome record is kept. Mutates `e.day`. @param {object} e @param {object} [r] - the body's last result */
  finish(e, r = null) {
    const run = e.day, b = r ?? e.mob?.body;
    if (b) run.outcome.endedAt = [b.x, b.z];
    this.record(e, run);
    e.day = null;
  }

  /** Command. Adds an outcome to the list the sim is told (`outcomes`; the command to the sim is the sim lead's). @param {object} e @param {object} run */
  record(e, run) { this.outcomes.push({...run.outcome, town: e.town.id, simDay: this.av.rt.state?.snap?.day}); }

  /** Command. Tells the town log, once for each person and task, a task dropped because the body could not get there. @param {object} e @param {Array} events */
  report(e, events) {
    const rt = this.av.rt;
    for (const ev of events) if (ev.type === "dropped" && ev.why === "cannot reach") rt.events.push({kind: "stuck", day: rt.state?.snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text: `${e.person.name} gave up on ${ev.task}: no way through the blocks`, body: true});
  }
}
