/**
 * Runs a head town's villagers for game days: each tick every person gets the place the day gives (life.js placeAt, the plan), the body walks toward it on the real blocks (bodies.js), and the second is
 * counted by what the body did and by what the plan said (timeshares.js). Mirrors the per-person part of life.js update, without drawing.
 * Glossary: tick = `dt` game seconds in which every body moves once; plan gap = blocks between the body and the plan's spot; walked = blocks the body moved.
 */
import {syncBuilders} from "./builders.js";
import {spawnBody, dropBody, paceOf, WALK_SPEED, refresh, readSim} from "./headtown.js";
import {classOf, emptyTally} from "./timeshares.js";
import {eventsBetween, runOf} from "../world/rigplan.js";
import {standNeeds} from "../world/life.js";

/** Game seconds of one tick: bodies.js splits it into its own 0.25 s sub-steps, so a tick of a second costs the same physics as four of 0.25 but one look at the day's plan. */
export const TICK = 1;
/** Blocks from the indoor cell at which a villager who is sent indoors counts as gone in (life.js INSIDE_REACHED). */
const INSIDE_REACHED = 0.5;

/** Blocks per second above `pace x WALK_SPEED` at which a body counts as running (it catches up with the plan: bodies.js CATCHUP 1.5), with a little slack for sub-step rounding. */
const RUN_SLACK = 1.02;
/** The fastest a body may ever move (bodies.js RUN_MAX, blocks per second): a move longer than this over a tick is not a walk. A COPY of bodies.js RUN_MAX. */
const RUN_MAX = 5;

/** Pure function. An empty walk account. @example emptyWalk().jumps // 0 */
export const emptyWalk = () => ({planBlocks: 0, bodyBlocks: 0, planMoving: 0, bodyMoving: 0, both: 0, planOnly: 0, bodyOnly: 0, running: 0, runBlocks: 0, jumps: 0, jumpBlocks: 0, planJumps: 0, planJumpBlocks: 0});

/**
 * Command. Adds one tick to a walk account: how far the plan's spot and the body moved, who was moving, whether the body ran (faster than its pace: the catch-up) and whether anything moved faster than a body can (a jump).
 * @param {object} walk - emptyWalk @param {number[]|undefined} lastPlan - plan spot last tick [x, z] @param {number[]} plan - plan spot now @param {boolean} planMoving @param {boolean} bodyMoving @param {number} moved - blocks the body moved @param {number} dt @param {number} paceSpeed - blocks per second at the person's pace
 * @example (() => { const w = emptyWalk(); tallyWalk(w, [0, 0], [1.7, 0], true, true, 1.7, 1, 1.7); return w.both; })() // 1
 */
export function tallyWalk(walk, lastPlan, plan, planMoving, bodyMoving, moved, dt, paceSpeed) {
  const planMoved = lastPlan ? Math.hypot(plan[0] - lastPlan[0], plan[1] - lastPlan[1]) : 0;
  walk.planBlocks += planMoving ? planMoved : 0; walk.bodyBlocks += moved;
  if (planMoving) walk.planMoving += dt; if (bodyMoving) walk.bodyMoving += dt;
  if (planMoving && bodyMoving) walk.both += dt; else if (planMoving) walk.planOnly += dt; else if (bodyMoving) walk.bodyOnly += dt;
  if (moved / dt > paceSpeed * RUN_SLACK) { walk.running += dt; walk.runBlocks += moved; }
  if (moved / dt > RUN_MAX * RUN_SLACK) { walk.jumps++; walk.jumpBlocks += moved; }
  if (!planMoving && planMoved > 1) { walk.planJumps++; walk.planJumpBlocks += planMoved; } // the plan's own spot moved more than a block in a tick without walking: the plan teleports (a leg change)
}

/**
 * Command. An empty record for one person: tallies of the body's seconds and the plan's seconds, blocks walked, the plan gap, and what the body could not do.
 * @param {object} e - Avatars entry @returns {object}
 */
export const newRecord = e => ({id: e.person.id, name: e.person.name, job: e.person.job, age: e.person.age, body: emptyTally(), plan: emptyTally(), walked: 0, gapSum: 0, gapMax: 0, samples: 0, seconds: 0, events: {}, walk: emptyWalk(), lastPlan: undefined});

/**
 * Pure function. The key an event of a rig plan is counted under: what happened and with what ("hit:axe", "close:log", "open:log").
 * @example eventKey({type: "hit", step: {tool: "axe"}}, {objects: {}}) // "hit:axe"
 * @example eventKey({type: "open", step: {id: "l1"}}, {objects: {l1: {thing: "log"}}}) // "open:log"
 */
export const eventKey = (ev, plan) => ev.type + ":" + (ev.step.tool ?? plan.objects[ev.step.id]?.thing ?? ev.step.kind);

/**
 * Command. What activities.js playRig does for a plan, without a figure: the events of the plan since the last look go to the work view (blows land, hands close and open: the sim-side counts of the trade follow) and are counted in the record.
 * Mutates `e.rigSeen`, `rec.events` and the work view.
 * @param {object} head @param {object} e @param {{plan: object, t: number, act?: string}} rig @param {object} rec
 */
export function playRigEvents(head, e, rig, rec) {
  const prev = e.rigSeen?.run === runOf(rig.plan) ? e.rigSeen.t : 0, events = eventsBetween(rig.plan, prev, rig.t);
  e.rigSeen = {run: runOf(rig.plan), t: rig.t};
  head.rt.work.seen(e, rig.act);
  for (const ev of events) {
    head.rt.work.rigEvent(e, ev, e.mob ?? {body: {x: 0, y: 0, z: 0}});
    const k = eventKey(ev, rig.plan); rec.events[k] = (rec.events[k] ?? 0) + 1;
  }
}

/**
 * Command. One tick of one person: place, body step, tally. Mutates `rec`, the entry's body and the stand-in world's doors/events.
 * @param {object} head @param {object} e - entry @param {object} rec - newRecord @param {number} dt - game seconds
 */
export function tickPerson(head, e, rec, dt) {
  const {rt, av} = head, tod = rt.timeOfDay();
  if (!e.mob) av.emergent.idle(e, dt); // a sleeper behind the door: their emergent day goes on (day/emergent.js)
  let w = av.placeAt(e, tod);
  if (w.hidden && av.canEnter(e, w)) w = av.intoHouse(e, w); // the day sends them indoors: they walk in at the door
  const planClass = classOf(w, w.moving);
  rec.plan[planClass] += dt; rec.seconds += dt;
  if (w.rig && rt.work) playRigEvents(head, e, w.rig, rec);
  if (w.hidden && !w.entering) { dropBody(head, e); rec.body[classOf(w, false)] += dt; return; } // indoors and out of the picture (asleep or in the house): no body to walk
  spawnBody(head, e, e.mob ? w : (av.kept.get(e.person.id) ?? w));
  const b = e.mob.body, x0 = b.x, z0 = b.z, floorY = av.standY(e, w.x, w.z);
  const r = av.bodies.step(e, {...w, needs: w.needs ?? standNeeds(w, floorY)}, dt, paceOf(e.person), av.emergent.walkSpeed(w, WALK_SPEED), false, floorY);
  av.emergent.after(e, w, r, dt); // what the body did ends the task or not (day/emergent.js)
  const moved = Math.hypot(b.x - x0, b.z - z0), gap = Math.hypot(w.x - b.x, w.z - b.z);
  rec.walked += moved; rec.gapSum += gap; rec.gapMax = Math.max(rec.gapMax, gap); rec.samples++;
  rec.body[classOf({...w, hidden: false}, r.moving)] += dt;
  tallyWalk(rec.walk, rec.lastPlan, [w.x, w.z], w.moving, r.moving, moved, dt, paceOf(e.person) * WALK_SPEED);
  rec.lastPlan = w.emergent ? undefined : [w.x, w.z]; // an emergent day has no spot of its own that moves with the clock: its goal changes with the task, which is not a jump of the plan
  if (w.entering && Math.hypot(b.x - w.x, b.z - w.z) < INSIDE_REACHED) dropBody(head, e); // gone in
}

/**
 * Command. Starts a new game day: the sim runs the day that just passed (as the runtime does when the clock crosses a whole day), the stand-in runtime takes the new state, and the work view the new amounts owed.
 * @param {object} head
 */
export function newDay(head) {
  head.sim.step(1);
  readSim(head);
  head.rt.work?.take(head.rt.state.snap);
  if (head.rt.sitecrews) syncBuilders(head);
  refresh(head);
}

/**
 * Command. Runs every person of a head town for `days` game days from the clock now, a tick at a time. The sim steps one day each time the clock crosses a whole day (like the runtime), so the trades have amounts owed.
 * @param {object} head - makeHeadTown result @param {number} days @param {{tick?: number, onTick?: Function, onDay?: Function, afterWork?: Function}} [options] onDay: called after each new day state is taken; afterWork: after the work view updated each tick (demand.js keepBacklog)
 * @returns {Map<number, object>} person id -> record (people who appear later, born or arrived, get a record when first seen)
 */
export function runDays(head, days, {tick = TICK, onTick, onDay, afterWork} = {}) {
  const {rt, av} = head, records = new Map(), end = rt.clock + days, recOf = e => records.get(e.person.id) ?? records.set(e.person.id, newRecord(e)).get(e.person.id);
  while (rt.clock < end - 1e-9) {
    const dayBefore = Math.floor(rt.clock);
    av.acts.tick(tick); av.bodies.frame(tick); rt.work?.update(tick); rt.sitecrews?.update(tick); afterWork?.(head);
    for (const e of head.entries) tickPerson(head, e, recOf(e), tick);
    rt.clock += tick / head.rt.g.ages.daySeconds;
    if (Math.floor(rt.clock + 1e-9) > dayBefore) { newDay(head); onDay?.(head); }
    onTick?.(head);
  }
  return records;
}


