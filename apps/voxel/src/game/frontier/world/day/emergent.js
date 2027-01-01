/**
 * Emergent days: a villager of a converted job lives a day as a list of tasks (tasks.js) that their real body carries out (run.js). life.js asks `placeOf` for the INTENT of the task now (the body walks
 * there on the real blocks: bodies.js) and tells `after` what the body did, which ends the task or not. The places still come from life.js (whereLeg: where the leg of the day is) and the choreography of
 * an act still comes from the existing plans (meal timeline, work round), started from the moment the act begins. Not near the player a person has no day of their own: they are left to the clock's
 * placeAt (the aggregate), and take their day up again from the clock when a creature is made.
 * Switch: `enabled` (off by default) and `jobs` (the converted jobs; everyone else keeps placeAt, so a mixed town works). Tested by tests/frontier_emergent.mjs.
 * Glossary: intent = the placeAt-shaped place the body is sent to; handOver = the person leaves the near radius: the rest of the day is the aggregate's; outcome = the record of the day's seconds per kind (run.js).
 * Every number here is invented, not approved by owner.
 */
import {LEGS, ownTime, callsOf, legAt} from "../schedule.js";
import {classOf} from "../ages.js";
import {START_TIME} from "../calendar.js";
import {tasksOf, packTasksOf, placeFor, routineOf, untilNeeded, workStop, destinationOf, collapseWork, needStop, untilFarm, tooDark, DARK_SHARE} from "./tasks.js";
import {newBar, burn, canEat, eat, kindOfDish, serving, pointsPerUnit, hungerRate} from "./hunger.js";
import {eatFromPack, mealFor, toldMeals} from "./packmeal.js";
import {seesSky, feltHour} from "./felt.js";
import {readLight} from "../lightread.js";
import {joinChance, storeLevelOf, daysOfNeed} from "./supper.js";
import {hash01} from "../hash.js";
import {AWAKE_DAY_SHARE, WORKER_BLOCKS, WORKER_JUMPS, drainPoints} from "../../v9/data.js";
import {dishFor} from "../dishfx.js";
import {servable, SPRINT_BLOCKED} from "./hunger.js"; // (a second import of hunger.js: kept apart from the first so a change of that line by another landing does not collide)
import {routeSeconds} from "./walktime.js";
import {EAT_AS} from "../../v9/meals.js";
import {roundTimeline} from "../rounds.js";
import {setDownSteps, pickUpStep, secondsToEnd, PACK_S} from "../meals/pack.js";
import {findPath} from "../pathfind.js";
import {BLOCK, CATCHUP, NEAR_ENOUGH, ARRIVED_GAP, lightLevel, seesToWork} from "../bodies.js";
import {newRun, currentOf, stepRun, expire, joinAt, resumeWork, refusedPlace} from "./run.js";
import {edgeFor, holdOf, isHeld} from "../edgebodies.js"; // edge1: a leg to unloaded land is walked to the edge of the loaded land and handed over there

/** Blocks from the indoor cell at which a villager sent indoors counts as gone in (life.js INSIDE_REACHED, same value). */
const INSIDE_REACHED = 0.5;
/** The record of a pack carried in the hand while walking (meals/script and mealfx read it): phase by what the hand holds (life.js CARRY_PHASE). */
const CARRY_PHASE = {pack: "carry_pack", pack_empty: "carry_pack_empty"};
/** The modes of a crew's figure (rig.mode: minecrew, woodcrew, shopcrew, fishcrew) in which it has nothing in its hands and stands at its rest: "done"; a field round is a pose only ("farm"). */
const WOUND_UP = new Set(["done", "farm"]);
/** The crew mode in which the figure rests at its post with nothing due (the same word as in WOUND_UP; a field round's "farm" is a pose, not idleness). */
const IDLE_MODE = "done";
/** The ways a work stretch ends by need (run.js skipAfterStop, tasks.js needStop / workStop). */
const STOP_CAUSES = new Set(["home", "dark", "hungry", "tired"]);
/** No bedtime: the share of the day by which a person who works on by lamp instead of sitting at the table must be indoors. None (owner's rule, "the day ends by dark or need, not by a clock"): the work ends when the light at the work is gone (bodies.js "dark") or by need (the bar: needStop). Replaces the clock's 0.70 (schedule.js sleep leg), which was a stopgap. Switch back by setting it to that share. */
const NO_BEDTIME = Infinity;
/** Whether every villager lives the emergent day (body rule) unless a test sets globalThis.__frontierEmergent = "off". Main's ruling 12-30, not approved by the owner. THE ONE LINE: set it to false to give the clock's day back (only the farmers then). */
const EMERGENT_BY_DEFAULT = true;
/** The day rule used unless a test sets globalThis.__frontierDayRule: "light" ends work by the real light at the work and budgets the walk home against the real dark (DARK_SHARE), so people are indoors at dusk; "body" budgets it against the sunset, 0.024 of a day later, and Coldfield people walked home in the dark. Not approved by the owner. */
const DEFAULT_RULE = "light";
/** The clock's name for the supper leg (the table of the household). */
const SUPPER_LEG = "supper", HOME_LEG = "home", BED_LEG = "sleep";
/** Game seconds a duty whose walk was dropped (the body found no way to its spot) waits before it is offered again for the same spot: the blocks may change (a door opened, a block placed). Same as pitdig.js RETRY_SECONDS (30). Not approved by the owner. */
const DUTY_RETRY_SECONDS = 30;
/** The draw of the supper choice: a person's id plus this many per routine day, hashed with the salt (a draw of its own, apart from the other hash01 draws). */
const SUPPER_DAY_STRIDE = 7919, SUPPER_SALT = 83;
/** The word of a person at the meal's place when nothing is eaten (a household table with no bite booked): life.js and peoplecard.js already say "is at home" for a person at the door or inside. */
const NOT_EATING = "is at home";
const EVENING_LEG = LEGS.findIndex(l => l.name === "evening");
const HOME_EVENING = "is at home for the evening"; // schedule.js whereIn: the evening of a person who calls on nobody and plays nowhere

/**
 * Pure function. Whether a place is an evening act that is done in the light: a call on someone (a visit) or a performance at the hall (schedule.js whereIn "evening"). Not approved by the owner (main's ruling 12-30: a visit
 * or a performance after dusk is a real evening act only if the light at the person's cell passes the test work uses).
 * @param {{doing?: string}|null} place @returns {boolean}
 * @example isEveningAct({doing: "is visiting kin"}) // true
 * @example isEveningAct({doing: "plays at the hall"}) // true
 * @example isEveningAct({doing: "is at home for the evening"}) // false
 */
export const isEveningAct = place => /^is visiting |^plays at the hall$/.test(place?.doing ?? "");
/** A far-away stand-in for "the whole walk is done": seconds into a walk after which `arrive` gives the final pose (life.js arrive). */
const WALK_DONE = 1e9;

export class EmergentDays {
  /** @param {object} av - the Avatars (life.js) */
  constructor(av) {
    this.av = av; this.enabled = EMERGENT_BY_DEFAULT; this.jobs = EMERGENT_BY_DEFAULT ? null : new Set(["farmer"]); this.outcomes = [];
    const rule = globalThis.__frontierDayRule ?? DEFAULT_RULE; // "light": the player's hunger and the real light decide the day (main's ruling 12-30, not approved by the owner): the real light at the work place and the walk home budgeted against the real dark (tasks.js DARK_SHARE) end the day's work; "clock": the earlier invented hunger/tiredness/meal-window clocks (tasks.js), kept to run old against new. The bare "body" rule (the sunset constant as the dusk) was removed: only tests reached it.
    if (rule !== "light" && rule !== "clock") throw new Error(`unknown day rule ${JSON.stringify(rule)}: use "light" or "clock" (globalThis.__frontierDayRule)`);
    this.light = rule === "light"; this.rule = this.light ? "body" : rule; // internal name: the light rule is the one body-driven day ("body" in the checks below)
    this.duskAt = DARK_SHARE; // share of the day by which a person who chooses the table must be indoors
    this.workEnds = NO_BEDTIME; // share of the day of the bell of a work stretch (the light rule: only the outer bound of a stretch lit by a lamp)
    this.handedOver = []; // edge1: one record {person, task, at: [x, z], k, leg} per hand-over at the edge of the loaded land (the rigs count them)
    this.baseSpeed = 0; // blocks per second at pace 1, as life.js gave it to the body last (walkSpeed): the walk home is estimated with it
    this.claimed = new Map(); // town id -> {day, counts}: the units of food the bodies of the town have eaten this sim day (the stock is the sim's: this layer only reads it and records what the bodies ate)
    this.duties = new Map(); // id -> duty: the one way to add a task to a person's day (addDuty)
    if (globalThis.__frontierEmergent === "off") this.enable(false); // the clock's day for everyone (to run old against new)
    else if (globalThis.__frontierEmergent) this.enable(true, globalThis.__frontierEmergent); // a test run with the switch on for everyone: node --import agents/.scratchpad/mind1/emergent_on.mjs tests/x.mjs (set before the world is made)
  }

  /** Command. Switches emergent days on or off; `jobs` (optional) replaces the converted jobs. Mutates this. @example av.emergent.enable(true, ["farmer"]) @example av.emergent.enable(true, "all") // every job */
  enable(on = true, jobs = null) { this.enabled = on; if (jobs) this.jobs = jobs === "all" ? null : new Set(jobs); }

  /** Query. Whether a resident lives an emergent day: the switch is on, their job is converted, they are not a baby (carried). A far worker with a midday pack has the pack's day (packTasksOf). @param {object} e @returns {boolean} */
  covers(e) { return this.enabled && (!this.jobs || this.jobs.has(e.person.job)) && classOf(e.person.age).name !== "baby"; }

  /**
   * Pure function. The walking speed to give the body for an intent: a body chasing the clock's plan may run at CATCHUP times its pace to catch up; one walking to a task's place walks at its own pace (nothing to catch up with).
   * @param {{emergent?: boolean}} w - intent @param {number} base - blocks per second at pace 1 @returns {number}
   * @example new EmergentDays(null).walkSpeed({emergent: true}, 1.7) // 1.1333 (bodies.js multiplies by CATCHUP 1.5: the body walks at 1.7)
   * @example new EmergentDays(null).walkSpeed({}, 1.7) // 1.7
   */
  walkSpeed(w, base) { this.baseSpeed = base; return w.emergent ? base / CATCHUP : base; }

  /** Query. The person's own time in days since the world began. The clock rule keeps their trade's hours ahead of the clock (schedule.js ownTime: the baker starts before dawn); the body rule has none: nobody works unseeing, so every day begins with the light (a baker who rose three hours before dawn found no light to work by and lost the day: Coldfield, work 0.41 of the daylight by the clock, 0.01 with the shift). @param {object} e @returns {number} */
  ownDays(e) { return START_TIME + this.av.rt.clock + (this.rule === "body" ? 0 : ownTime(e.person, 0)); }

  /** Command. Makes the day's task list for a resident from now (dawn of their routine day, or the moment a creature was made): tasks whose deadline has passed were the aggregate's. Mutates `e.day`. @param {object} e */
  begin(e) {
    const av = this.av, DS = av.g.ages.daySeconds, {k, rel} = routineOf(this.ownDays(e), LEGS[0].from);
    const body = this.rule === "body", pk = body ? null : this.packOf(e), site = av.homeFacts(e).site, place = idx => av.whereLeg(e, idx); // the body rule carries no clock-planned midday pack (a body eats by its bar)
    e.bar ??= newBar();
    const totalOf = (idx, p, tag) => { // seconds an act takes by itself: a meal's timeline, the set-down, the pick-up; none: to its deadline
      if (tag === "set") return this.setPlan(e, pk).total;
      if (tag === "pick") return this.pickPlan(e, pk).total;
      const plan = p.meal ? av.mealPlan(e, idx, this.mealFrom(e, idx)) : null;
      return plan?.timeline ? plan.total : Infinity;
    };
    const day = pk && site ? packTasksOf(LEGS, place, DS, totalOf, {dry: pk.dry, put: pk.put, door: site.out}) : tasksOf(LEGS, place, DS, totalOf);
    const tasks = body ? untilFarm(collapseWork(day, DS, t => this.duties.has("stall") && /sells|selling/.test(t.place?.doing ?? ""), this.workEnds, !!this.av.rt.fieldwork?.farms(e))) : untilNeeded(day, LEGS, DS); // a farmer's stretches (farm rounds) stay the clock's legs but the need stops apply to them like everyone's (main's ruling)
    const run = e.day = newRun({id: e.person.id, k, tasks, now: rel * DS, delay: e.delay});
    run.pk = pk; run.outcome.barStart = {...e.bar};
    if (e.mob) run.outcome.startedAt = [e.mob.body.x, e.mob.body.z]; // where the day was taken up (the person's cell)
    run.fed = Math.max(0, ...tasks.filter(t => t.kind === "eat" && LEGS[t.leg].from * DS <= run.now).map(t => Math.min(run.now, LEGS[t.leg].to * DS))); // a person made mid-day has eaten the meals whose legs have begun
    const where = this.clockPlace(e), task = currentOf(run);
    if (task && where && !where.hidden && !where.moving) joinAt(run, run.now - LEGS[task.leg].from * DS - e.delay); // the aggregate had them standing at the place, this far into the act: they are made there, not at the start of the act
  }

  /** Query. Where the clock's own day (the aggregate) has a resident now: life.js placeNormal with this layer set aside. @param {object} e @returns {object} placeAt-shaped */
  clockPlace(e) {
    this.suspended = true;
    const where = this.av.placeNormal(e, this.av.rt.timeOfDay());
    this.suspended = false;
    return where;
  }

  /** Query. Where a meal timeline starts: inside the door for breakfast (they got up inside), the doorstep for the others (they come from work). Null when the house has no table. @param {object} e @param {number} idx @returns {number[]|null} */
  mealFrom(e, idx) {
    const site = this.av.homeFacts(e).site, pk = this.pkOf(e);
    return !site ? null : idx === 0 ? this.av.indoorCell(e) : pk && LEGS[idx].name === "lunch" ? pk.dry.at : site.out; // the picnic starts at the slot the pack lies at
  }

  /** Query. The midday pack of a far worker today (life.js packDay), or null. @param {object} e @returns {object|null} */
  packOf(e) { return this.av.isFar(e) ? this.av.packDay(e) : null; }

  /** Query. The pack of the routine day the resident is living (kept on the run: life.js packDay turns over at their midnight, the routine day at 1.02). @param {object} e @returns {object|null} */
  pkOf(e) { return e.day ? e.day.pk : this.packOf(e); }

  /** Query. The timeline of setting the pack down at its slot, from the slot (the walk there is the task before): {timeline, total, setEnd, ...} in the shape life.js planPlace reads. Kept on the pack's record for its day. @param {object} e @param {object} pk @returns {object} */
  setPlan(e, pk) {
    return pk.emSet ??= this.packPlan(e, pk, setDownSteps(pk.dry, this.packMeal(pk)), pk.dry.at);
  }

  /** Query. The timeline of picking the empty pack up from where it was left (the walk there is the task before). Kept on the pack's record for its day. @param {object} e @param {object} pk @returns {object} */
  pickPlan(e, pk) {
    return pk.emPick ??= this.packPlan(e, pk, [pickUpStep(pk.put, this.packMeal(pk))], pk.put.at);
  }

  /** Pure function. The meal record of the pack in every step of its day (meals/pack.js). @param {{dish: string, kind: string}} pk @returns {{kind: string, dish: string, packKind: string}} @example new EmergentDays(null).packMeal({dish: "bread", kind: "cloth"}).kind // "pack" */
  packMeal(pk) { return {kind: "pack", dish: pk.dish, packKind: pk.kind}; }

  /** Query. A plan (life.js planPlace shape) from steps that begin where the body stands. @param {object} e @param {object} pk @param {object[]} steps @param {number[]} from @returns {object} */
  packPlan(e, pk, steps, from) {
    const open = this.av.openOf(e.town), timeline = roundTimeline({pre: steps, loop: []}, from, (a, b) => findPath(open, a, b) ?? [b]);
    return {timeline, total: timeline.segs.reduce((t, g) => t + g.seconds, 0), setEnd: secondsToEnd(timeline.segs, "set_pack"), slot: pk.dry, lot: null, site: null, dish: pk.dish, packKind: pk.kind, seat: 0, delay: 0, doing: "is walking"};
  }

  /**
   * Query. The place of a task as the day would have it were the body already there: the pose at the START of an act's own plan (so a go ends where the act begins).
   * @param {object} e @param {object} task @param {number} left - seconds to the deadline @returns {object} placeAt-shaped
   */
  poseOf(e, task, left, t = 0) {
    const av = this.av, idx = task.leg, place = placeFor(task, e.mob?.body);
    if (task.at) return {x: task.at[0], z: task.at[1], dx: 0, dz: 1, moving: false, hidden: false, doing: place.doing, lift: 0}; // a spot named by the task (the pack's slot, the doorstep)
    if (task.tag === "set") return av.planPlace(this.setPlan(e, this.pkOf(e)), t, place, e);
    if (task.tag === "pick") return av.planPlace(this.pickPlan(e, this.pkOf(e)), t, place, e);
    if (place.meal) { const plan = av.mealPlan(e, idx, this.mealFrom(e, idx)); if (plan.timeline) return av.planPlace(plan, t, place, e); }
    if (place.round) return av.roundPlace(e, idx, place, t, left, place.spot);
    const prev = (idx + LEGS.length - 1) % LEGS.length;
    const routeKey = LEGS[prev].name + ">" + LEGS[idx].name + (task.duty ? `@${task.duty}:${place.spot.map(Math.round)}` : ""); // a duty's place is its own route: the cache key of the leg pair alone gave the route to the place the leg had before (the duty's walk went to the old spot); the spot is in blocks, so a seller who moves a block makes a new route
    return av.arrive(e, routeKey, av.whereLeg(e, prev), place, WALK_DONE);
  }

  /**
   * Query (settles the run: a person called away by an alarm comes back to find the deadlines that passed). The intent of a resident's task now, or null when they live the clock's day (not covered, or no creature).
   * @param {object} e - entry @returns {object|null} placeAt-shaped, marked `emergent`
   */
  placeOf(e) {
    if (this.suspended) return null;
    if (!this.covers(e)) { if (e.day) this.handOver(e); return null; }
    if (!e.mob && !e.day?.inside) { if (e.day) this.handOver(e); return null; }
    if (e.mob && e.day?.inside) e.day.inside = false; // they came out: a body again
    if (!e.day || e.day.over) { if (e.day) this.finish(e); this.begin(e); }
    const run = e.day;
    this.report(e, expire(run));
    if (run.over) return this.placeOf(e);
    this.judgeEvening(e, run);
    const task = currentOf(run), left = task.deadline - run.now, b = e.mob?.body;
    run.lastPlace = task.kind === "go" ? run.lastPlace : task.place;
    if (task.kind === "go") {
      if (run.now < run.waitUntil && b) return {...this.standing(e, run, b), emergent: true};
      const base = this.poseOf(e, task, left), edge = this.edgeOf(e, base, b), pose = edge ? {...base, x: edge.x, z: edge.z, hidden: false} : base; // edge1: the leg's place is on unloaded land: the body is sent to the last loaded cell on the way and handed over there (after)
      run.targetHidden = !!pose.hidden;
      const meal = task.carry ? {seat: 0, phase: CARRY_PHASE[task.carry], dur: 0, lot: null, dish: this.pkOf(e).dish, kind: "pack", packKind: this.pkOf(e).kind} : undefined; // the pack is in the hand on the way
      return {...pose, moving: true, doing: "is walking", lift: 0, meal, act: undefined, rig: undefined, carry: undefined, emergent: true, task: task.id, edge: !!edge};
    }
    const pose = this.poseOf(e, task, run.winding ? 0 : left, run.t);
    return {...(this.sitsWithoutEating(task) ? {...pose, doing: NOT_EATING, meal: undefined} : pose), emergent: true, task: task.id}; // winding up (a need ended the work): no time left, the crew's figure goes back
  }

  /**
   * Command. Once per day, when the evening leg is first the task under way: a visit or a performance (isEveningAct) is kept only if the light at its spot passes the test work uses (bodies.js seesToWork over
   * the world's light and the game's sky scale); in the dark the person goes home for the evening (the walk and the stay both get the home place). Not approved by the owner (main's ruling 12-30).
   * Mutates `run.eveningJudged` and the `place` of the evening's tasks. Does nothing for a person with no evening act, or on a runtime with no world light.
   * @param {object} e @param {object} run
   */
  judgeEvening(e, run) {
    const task = currentOf(run);
    if (!task || task.leg !== EVENING_LEG || run.eveningJudged) return;
    const evening = run.tasks.slice(run.i).filter(t => t.leg === EVENING_LEG), act = evening.find(t => t.kind === "stay")?.place;
    if (!isEveningAct(act) || !act.spot) { run.eveningJudged = true; return; }
    const [x, z] = act.spot, l = readLight(this.av.g.world, Math.floor(x), this.av.standY(e, x, z), Math.floor(z));
    if (!l) return; // UNKNOWN light at the spot (lightread.js): the evening act stays as planned and is judged again on the next frame, when a job has lit the section
    run.eveningJudged = true;
    if (seesToWork(lightLevel(l, this.av.g.mobs.skyScale ?? 1))) return;
    const home = this.av.settle(e.town, e.person, {spot: e.places.home, hidden: false, doing: HOME_EVENING}, "evening");
    for (const t of evening) t.place = home;
    run.outcome.eveningHome = {was: act.doing, light: +lightLevel(l, this.av.g.mobs.skyScale ?? 1).toFixed(1)};
  }

  /**
   * Query. The `doing` of the place a resident's body is walking to by their day's tasks (the card's "heading to ..."), or null when they are not walking a task of a day of their own.
   * @param {object} e @returns {string|null} @example av.emergent.destinationOf(e) // "works" (walking to the pit)
   */
  destinationOf(e) { return e.day && !e.day.over ? destinationOf(e.day) : null; }

  /**
   * Query. Where a worker's midday pack lies, from the state of their day (not the clock): the task now says (tasks.js packAt), and the acts that put it down or take it up say by their own seconds.
   * @param {object} e @returns {undefined|null|{slot: object, full: boolean}} undefined: no emergent pack day (life.js asks the clock); null: in a hand or the larder; else the slot it lies at
   */
  packOnGround(e) {
    if (this.rule === "body" && this.covers(e)) return null; // the body rule plans no midday pack (begin: pk null; the body carries food by its bar), so the clock's pack plan must not put one on the ground: life.js showPacks read pkOf = null for it
    const run = e.day, task = run && currentOf(run);
    if (!run || run.over || !task || task.packAt === undefined) return undefined;
    const pk = this.pkOf(e), lying = (slot, full) => ({slot, full}), starts = plan => secondsToEnd(plan.timeline.segs, "pick_pack") - PACK_S.pick_up; // the crouch for the pack begins
    switch (task.packAt) {
      case "dry": return lying(pk.dry, true);
      case "put": return lying(pk.put, false);
      case "set": return run.t >= this.setPlan(e, pk).setEnd ? lying(pk.dry, true) : null;
      case "pick": return run.t < starts(this.pickPlan(e, pk)) ? lying(pk.put, false) : null;
      case "picnic": { const plan = this.av.mealPlan(e, task.leg, this.mealFrom(e, task.leg)); return run.t < starts(plan) ? lying(pk.dry, true) : run.t >= secondsToEnd(plan.timeline.segs, "put_pack") ? lying(pk.put, false) : null; }
      default: return null;
    }
  }

  /**
   * Query. Whether the person holds a light to place where it is too dark (the actor layer's pack, actorwork.js holdsLight): then the dark does not end their work, the trade's errand hangs it. False on a runtime with no actor layer.
   * @param {object} e @returns {boolean} @example new EmergentDays({rt: {actors: {holdsLight: () => true}}}).holdsLight({person: {id: 1}}) // true
   */
  holdsLight(e) { return !!this.av.rt.actors?.holdsLight(e.person.id); }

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
    if (!w.emergent) { run.now += dt; this.feel(e, run, dt); return; }
    const offered = this.rule === "body" && this.duties.size && this.offerDuties(e, run, r); // true: a duty was put in front of the task this frame, so what the body did this frame (it walked to the OLD place) says nothing about the duty's walk
    const task = currentOf(run);
    if (e.mob) this.av.rt.work?.watchWorker(e); // a person with a body is at their trade: their place is watched, their strokes are the work (workview.js)
    const indoors = task?.kind === "go" && run.targetHidden && !this.av.canEnter(e, {doing: ""}), enters = !!w.entering && Math.hypot(r.x - w.x, r.z - w.z) < INSIDE_REACHED;
    const nearEnough = r.blocked && r.gap <= (r.reach ?? NEAR_ENOUGH); // the spot lies in a fence, a pile or a piece of furniture: the nearest place the body can stand counts (bodies.js: a body pressed against the wall within NEAR_ENOUGH is blocked "near")
    const errandWalking = !!e.goTo && !e.goResult?.arrived; // an errand of the actor layer (actorwork.js) owns the body and it is walking to a spot: the seconds are walking, not the trade's work
    const lagging = task?.kind === "work" && (errandWalking || (r.gap > ARRIVED_GAP && !nearEnough)); // work only (a meal's or a set-down's figure stands where no body can: a seat, a crouch): the body is not where the act's choreography has its figure: the act's clock waits for the body (the strokes are the work, never struck by the clock while the body is elsewhere)
    e.bar = burn(e.bar ?? newBar(), dt, task?.kind !== "sleep"); // the player's hunger: the body pays the idle rate for every awake second (day/hunger.js)
    const carrier = this.av.rt.packsOn ? this.av.rt.actors?.byPerson.get(e.person.id) : null; // kernel6: a sim with packs: a hungry body eats the meal its pack holds (packmeal.js), before the next sim step
    if (carrier && this.rule === "body") e.bar = eatFromPack(carrier, e.bar, dt, toldMeals(this.av.rt.packs, carrier)); // only what the sim was told the pack holds: a keeper's stall goods in his pack are not his to eat here
    if (task?.kind === "eat" && !task.decided && this.rule === "body") this.decideMeal(e, run, task);
    const dark = tooDark(r, task?.kind === "work") && !this.holdsLight(e), DS = this.av.g.ages.daySeconds; // too dark ends the work only of a person with no light to place (acts15, main's ruling, not approved by the owner)
    const duty = task?.duty ? this.duties.get(task.duty) : null, dutyStop = duty?.stops(e, run, r) ?? null; // the duty's own reason to stop: its task ends where it is and the day goes back to what it interrupted
    if (dutyStop) { task.total = run.t; run.outcome.stretches.push({task: task.id, why: dutyStop, at: run.now, bar: {...e.bar}}); }
    const walkHome = this.rule === "clock" || !task?.until ? 0 : this.homeWalkSeconds(e, r), dusk = this.rule === "body" && !!task?.until && !task.duty && run.now + walkHome >= this.duskAt * DS;
    if (dusk && !run.supper) this.chooseSupper(e, run, task); // dusk: the table or carrying on (supper.js): decided once, by the person
    const stop = !task?.until ? null : this.stopRule(e, run, walkHome, dark, duty); // work ends by need, not the leg's bell (tasks.js): the light, the sunset, the bar
    const windDone = !w.round || e.person.job === "farmer" || WOUND_UP.has(w.rig?.mode) || (run.winding ?? stop) === "dark"; // in the dark the crew cannot wind up (the act it would finish cannot be seen to: its figure never rests): the person leaves the post as they are (a pit held a miner all night). // a round with a crew (pit, grove, workshop, lake): the figure rests only when the crew says so (a walk to or from the work has no mode: not yet); the crew's figure rests (its tool on the peg, out of the pit): a need may end the work now
    const idle = task?.kind === "work" && !lagging && w.rig?.mode === IDLE_MODE; // the crew's figure rests at its post because the sim calls for nothing (minecrew advance, woodcrew, shopcrew, fishcrew): standing there is waiting, not work
    const dutyArrived = !!duty?.reached?.(e); // a duty with a moving place (a door seller who walks on) says itself when the body is there: it never stands on the exact point of a plan that moves (stallbuy.js doorReached)
    const sense = {arrived: !offered && (r.arrived || enters || indoors || nearEnough || dutyArrived), blocked: !offered && r.blocked, final: !offered && !!r.stuckFinal, landWait: r.blockCode === BLOCK.UNLOADED, interrupt: r.interrupt, lagging, stop, windDone, idle};
    if ((lagging || r.interrupt) && task?.kind !== "go") this.av.rt.work?.hold(e.person.id, dt); // the crew's plan waits with the act (its clock is the activity clock, not the act's)
    const events = stepRun(run, dt, sense);
    if (w.edge && sense.arrived) this.edgeHandOver(e, run, task); // edge1: the body stands at the edge of the loaded land: the rest of the leg is the far day's
    this.feel(e, run, dt); // the run's clock moved by dt (a delayed start holds it still: stepRun): the body feels that much pass
    for (const ev of events) if (ev.type === "done" && STOP_CAUSES.has(ev.by)) run.outcome.stretches.push({task: ev.task, why: ev.by, at: run.now, bar: {...e.bar}}); // the stop cause of every work stretch, with the body's bar (spec 7.13 part E)
    if (events.some(ev => ev.type === "done" && ev.by === "arrived") && (run.targetHidden)) run.inside = true; // gone in at the door: the sleeper's creature goes, the day stays
    this.report(e, events);
    if (run.over) this.finish(e, r);
  }

  /**
   * Command. THE one way to add a task to a person's day (body rule). A duty is {id, wants(e, run) -> place|null, stops(e, run, r) -> why|null}: `wants` is the reason to start (a placeAt-shaped place the body goes to,
   * e.g. {doing: "is selling at the stall", spot: [x, z]}; null: nothing to do), `stops` the reason to stop (a word for the log; null: carry on). The day offers every duty each frame to a person who is at a work stretch or
   * standing about (the evening): the first duty that wants something puts a walk and the duty's work in front of the task under way; when `stops` answers, the duty ends where the body stands and the day goes on with
   * what it had under way. The dusk and the dark end a duty like any work (needStop). A duty named "stall" also takes the clock's market leg out of a seller's day. Mutates `this.duties`.
   * @param {{id: string, wants: Function, stops: Function}} duty @example av.emergent.addDuty({id: "mend", wants: e => wallToMend(e) && {doing: "is mending the wall", spot: wallStand(e)}, stops: e => (wallMended(e) ? "done" : null)})
   */
  addDuty(duty) { this.duties.set(duty.id, duty); }

  /**
   * Query. Why work ends now by the day's own rule, whoever's work it is: the light (`dark`), the sunset (the walk home takes `walkHome` seconds; a person who works on by lamp: the clock's bedtime), hunger. A homeward duty (its place is the
   * person's own house) is never ended by the sunset: going home is what the sunset asks; nor is a duty that looks for food (`feeds`) while the person's bar is at SPRINT_BLOCKED or under and his pack holds no meal (test frontier_feedsdusk). Clock rule: the old clock's stops.
   * @param {object} e @param {object} run @param {number} walkHome - seconds @param {boolean} dark @param {{homeward?: boolean}|null} duty - the duty the work is for, or null @returns {string|null} the cause ("dark", "home", "hungry", "tired") or null
   */
  stopRule(e, run, walkHome, dark, duty) {
    const DS = this.av.g.ages.daySeconds;
    if (this.rule === "clock") return workStop(run.now, run.fed, DS, LEGS[0].from, dark);
    const feeds = !!duty?.feeds || this.hasPackMeal(e) || (e.bar.hunger <= SPRINT_BLOCKED && !this.mealAtHome(e)); // hunger sends a body home only when there is a meal there to eat: with none (the town holds no whole serving of bread or fish) it works on, and the unfed duty (unfed.js) looks for food for him
    const looksForFood = !!duty?.feeds && e.bar.hunger <= SPRINT_BLOCKED && !this.hasPackMeal(e); // a hungry body with no meal in his pack, on a duty that looks for food (unfed, buying bread): the walk-home budget before dusk does not end it, going home is not what he needs (need2's K1: 250 blocks from home, dropped after 30 s, ate only after the night); the dark still does, unless he holds a light
    return needStop(this.hourOf(e, run), DS, walkHome, dark, e.bar, feeds, duty?.homeward || looksForFood ? Infinity : this.duskAt); // the hour HE knows (felt.js), not the world clock
  }

  /**
   * Query. The hour a person knows (felt.js): the true hour while he sees the sky, else the hour he last saw it plus the seconds felt since. A run that has not been felt yet (its first frame) is at the true hour.
   * @param {object} e @param {object} run @returns {number} seconds since the routine day's midnight, in the unit of run.now
   */
  hourOf(e, run) { return e.felt?.run === run ? e.felt.hour : run.now; }

  /**
   * Command. One frame of feeling the hour pass (felt.js): called after the run's clock moved by `dt`. A body with a cell in the world reads the sky light there (bodies.lightAt); one with no creature is indoors under a roof. Mutates `e.felt`.
   * @param {object} e @param {object} run @param {number} dt - game seconds
   */
  feel(e, run, dt) {
    const sees = e.mob ? seesSky(this.av.bodies.lightAt(e)) : false;
    const had = e.felt?.run === run ? e.felt : {hour: run.now - dt, now: run.now - dt}; // a run's first frame starts from the true hour as it was before the frame
    e.felt = {run, now: run.now, hour: feltHour(had.hour, sees, run.now, run.now - had.now)}; // the seconds felt are the seconds the run's clock really moved (a delayed start holds it still)
  }

  /**
   * Query. The name of the leg whose place the CLOCK's day (the aggregate: a person with no creature, or a body made at the clock's place) gives a person. The clock's "home" leg (0.62 to 0.70 of the day, about 3 game hours after dark)
   * has people walk to their door and stand there "heading home"; under the light rule they are home by dark, so the aggregate has them in bed from the end of the evening, not out again at the door
   * (playtest8: 46 of 59 on the page "heading home" or "called home at dusk" at 21:36, after 49 had been home at 20:38). Not approved by owner.
   * @param {object} e @param {string} name - a LEGS name @returns {string}
   * @example new EmergentDays(null).legName(entry, "home") // "sleep" for a person with an emergent day under the light rule, else "home"
   */
  legName(e, name) { return name === HOME_LEG && this.light && this.covers(e) ? BED_LEG : name; }


  /**
   * Query. Whether the person's pack holds a meal they can eat now (packmeal.js mealFor): then hunger is not a reason to stop work, eatFromPack feeds them where they stand. False on a sim with no packs.
   * @param {object} e @returns {boolean}
   */
  hasPackMeal(e) {
    const carrier = this.av.rt.packsOn ? this.av.rt.actors?.byPerson.get(e.person.id) : null;
    return !!carrier && mealFor(carrier, e.bar, toldMeals(this.av.rt.packs, carrier)) !== null;
  }

  /**
   * Command. Offers the duties to a person whose task now may be interrupted (a work stretch under way, the walk to one, or standing about): the first that wants something is put in front of it as a walk and its work. Mutates the run.
   * @param {object} e @param {object} run @returns {boolean} whether a duty was put in front (the body's result of this frame then belongs to the old place and is not read for the duty's walk)
   */
  offerDuties(e, run, r) {
    const task = currentOf(run), after = run.tasks[run.i + 1], onTheRoad = task?.kind === "go" && !!(after?.until || after?.kind === "stay"); // a walk to a work stretch or to a stay is as interruptible as the stretch (a farmer turns to his stall from the road when it pays: v9page saw him walk 52 blocks to his field first)
    if (!task || task.duty || !(task.until || task.kind === "stay" || onTheRoad)) return false;
    const walkHome = this.rule === "clock" ? 0 : this.homeWalkSeconds(e, r), dark = tooDark(r, task.kind === "work") && !this.holdsLight(e);
    for (const duty of this.duties.values()) {
      if (this.stopRule(e, run, walkHome, dark, duty)) continue; // the duty's work would end in the very next frame by the day's own rule (dusk, dark, hunger): it is not offered, so it is not offered and ended every frame
      const place = duty.wants(e, run);
      if (!place || refusedPlace(run, `${duty.id}:go`, place.spot ?? null, DUTY_RETRY_SECONDS)) continue; // a walk to this spot was just dropped (no way to it): the day goes on with its work and tries the duty again after the retry, not every frame
      const base = {leg: task.leg, deadline: duty.homeward || place.homeward ? Infinity : task.deadline, needs: null, duty: duty.id, place}; // a homeward duty (its place is the person's own house: the shopping put in the crate) is not cut by the host task's bell: it is one step from done
      run.tasks.splice(run.i, 0, {...base, id: `${duty.id}:go`, kind: "go"}, {...base, id: `${duty.id}:work`, kind: "work", total: Infinity, until: true});
      run.t = 0; run.blockedFor = 0;
      return true;
    }
    return false;
  }

  /**
   * Query (searches a route, remembers it on the entry). Seconds the walk home takes from where the body stands: the body's own route to its house door (walk search, the made paths faster: walktime.js routeSeconds)
   * at its own pace and speed. The route is searched again only when the body stands (not walking) and has moved a block since the last search; while it walks the last answer stands. A person with no house door has
   * no walk home (0); no route found counts as the straight line.
   * @param {object} e @param {{x: number, z: number, moving: boolean}} r - Bodies.step result @returns {number}
   */
  homeWalkSeconds(e, r) {
    const door = this.av.homeFacts(e).site?.out;
    if (!door || !this.baseSpeed) return 0;
    const had = e.homeRoute, moved = had ? Math.hypot(had.x - r.x, had.z - r.z) : Infinity;
    if (had && (r.moving || moved < 1)) return had.seconds;
    const route = findPath(this.av.openOf(e.town), [r.x, r.z], door) ?? [door], points = [[r.x, 0, r.z], ...route.map(p => [p[0], 0, p[1]])];
    const seconds = routeSeconds(points, (x, z) => this.av.bodies.speedAt(x, z), classOf(e.person.age).walk || 1, this.baseSpeed);
    e.homeRoute = {x: r.x, z: r.z, seconds};
    return seconds;
  }

  /**
   * Command. A meal begins: the body eats one real item only if the whole item fits in its bar (the player's "not hungry" refusal, day/hunger.js) and the household's stock has one the bodies of the town have not
   * eaten already today; else the meal is skipped (its seconds are 0) and the reason is recorded. Mutates the task (`decided`, `item`, `total`), `e.bar`, the claims and `run.outcome`.
   * @param {object} e @param {object} run @param {object} task
   */
  decideMeal(e, run, task) {
    task.decided = true;
    const supper = LEGS[task.leg].name === SUPPER_LEG;
    if (supper && !run.supper) this.chooseSupper(e, run, task);
    const meal = this.mealAtHome(e), why = !meal ? "no food" : !canEat(e.bar, meal.points) ? "not hungry" : null;
    if (why && supper && run.supper.joins && Number.isFinite(task.total)) { task.account = "table"; return; } // the household's table with nothing eaten (nobody here is hungry enough, or no food): the sit-down is the meal's own timeline, counted as "table" seconds
    if (why) { task.total = run.t; run.outcome.skippedMeals.push({task: task.id, why}); if (why === "no food") resumeWork(run); return; } // a hunger stop that found no meal at home: back to the work he left (run.js resumeWork)
    run.hungerWork = null; // he eats: the work the hunger ended stays ended
    const {kind, claim, points, units, house} = meal;
    if (house) { const rt = this.av.rt; if (rt.packs.eatFromHouse(rt.stalls.actorOf(e).inv, kind, units, e.person.id) !== units) throw new Error(`meal: ${e.person.name} was served ${units} ${kind} from the larder and the larder gave fewer`); } // the item leaves the larder and the sim books the eating (kernel13)
    else claim[kind] = (claim[kind] ?? 0) + units;
    e.bar = eat(e.bar, points);
    task.item = EAT_AS[kind].item ?? EAT_AS[kind].dish;
    run.outcome.items[task.item] = (run.outcome.items[task.item] ?? 0) + 1;
    task.record = {task: task.id, seconds: 0, item: task.item}; // the item is eaten now (bar and larder changed): its record exists now, run.js next() sets the seconds when the meal ends; a meal still going, or dropped after it began, is still a meal that ate its item
    run.outcome.eaten.push(task.record);
    run.outcome.eatenPoints = (run.outcome.eatenPoints ?? 0) + points;
  }

  /**
   * Command. A person's choice at dusk, made once a day: the table (home, with whoever is free) or carrying on (supper.js: theory4's measured levels by kindness, greed, the store and whether kin or friends are
   * there; one draw from a hash of the person and the day). A person who does not join keeps working while the light at the work lasts (bodies.js "dark": the real light, so a real lamp keeps the work going) until the
   * clock's bedtime; the supper they come home to is eaten alone, and only if they are hungry. Records `run.supper` / `outcome.supper`. Mutates the run, the work task's deadline.
   * @param {object} e @param {object} run @param {object} task - the work task at dusk, or the supper task
   */
  chooseSupper(e, run, task) {
    const traits = e.person.mind?.traits, town = e.town, DS = this.av.g.ages.daySeconds;
    if (!traits) throw new Error(`supper: person ${e.person.id} has no traits (person.mind.traits): the table cannot be chosen`);
    const {larder, householdSize} = e.person, need = drainPoints(AWAKE_DAY_SHARE * DS, WORKER_BLOCKS, WORKER_JUMPS, hungerRate());
    const days = larder ? daysOfNeed(larder, pointsPerUnit(), householdSize, need) : null; // a sim with no household stores (no goods) gives no larder: the store is then no reason either way, and the record says null
    const free = this.companyOf(e).filter(p => this.isFree(p)), chance = joinChance({kindness: traits.kind, greed: traits.greed, store: days === null ? "full" : storeLevelOf(days), friendsFree: free.length > 0});
    run.supper = run.outcome.supper = {joins: hash01(e.person.id + run.k * SUPPER_DAY_STRIDE, SUPPER_SALT) < chance, chance, days, friendsFree: free.length > 0, company: free.length, kindness: traits.kind, greed: traits.greed};
    if (!run.supper.joins && task.until) task.deadline = Math.max(task.deadline, NO_BEDTIME * DS);
  }

  /** Query. The living people of the town a person may sit with: kin, friends (the sim's ties, `person.friends`) and the household, not themselves. @param {object} e @returns {object[]} sim people */
  companyOf(e) {
    const ids = new Set([...callsOf(e.person).map(([id]) => id), ...this.av.homeFacts(e).members.map(p => p.id)]);
    ids.delete(e.person.id);
    return this.av.rt.state.people[e.town.id].filter(p => ids.has(p.id));
  }

  /**
   * Query. Whether a person of the town is free for company at dusk: alive and in town (the sim's people list), not away, and not one who chose to work on tonight. A person who has not chosen yet counts as
   * free (the choices are made one by one as the people reach dusk, so the first to choose sees the others undecided).
   * @param {object} p - sim person @returns {boolean}
   */
  isFree(p) { return !p.away && this.av.entries.get(p.id)?.day?.supper?.joins !== false; }

  /**
   * Pure function. Whether a meal task is one where the household sits at the table and nobody eats: decideMeal ran (`decided`) and booked no bite (no `item`). The card must not say "is eating at home" then (main's ruling 12-30: eating only when a bite is booked), and no dish is drawn.
   * @param {{kind: string, decided?: boolean, item?: string}} task @returns {boolean}
   * @example new EmergentDays(null).sitsWithoutEating({kind: "eat", decided: true}) // true (the supper table with nothing eaten)
   * @example new EmergentDays(null).sitsWithoutEating({kind: "eat", decided: true, item: "bread"}) // false
   * @example new EmergentDays(null).sitsWithoutEating({kind: "eat"}) // false (decideMeal has not run: the first frame of the meal)
   */
  sitsWithoutEating(task) { return task.kind === "eat" && !!task.decided && !task.item; }

  /**
   * Query. The meal a person would be served at home now: a food that is a real item (bread, fish; never grain) of which his household's larder (a person the bodies feed) or else the town's stock (the bodies' meals of today taken off) holds a whole serving (hunger.js servable), picked by the person's dish draw.
   * Null when there is none: then a meal is skipped and a hungry body has nothing to go home to. Reads the stock and today's claims; changes nothing.
   * @param {object} e @returns {{kind: string, claim: object, points: number, units: number}|null}
   * @example av.emergent.mealAtHome(e) // {kind: "bread", claim: {bread: 2}, points: 8, units: 1}; null with bread 0.97 and no fish
   */
  mealAtHome(e) {
    const claim = this.claimsOf(e.town.id, this.av.rt.state?.snap?.day), house = this.av.rt.packs?.houseFood(e.person.id) ?? null; // house: a person the bodies feed (near_eat): his household's real larder items (kernel13, packdesk.js houseFood); null: the sim feeds him, his meal is the far aggregate's and reads the town's stock
    const stock = house ? house.goods : Object.fromEntries(Object.entries(e.town.stock ?? {}).map(([k, n]) => [k, n - (claim[k] ?? 0)])); // the larder shrinks when the item is eaten (eatFromHouse), so no claim is taken off it
    const kind = kindOfDish(dishFor(e.person, servable(stock)));
    return kind ? {kind, claim, house: !!house, ...serving(kind)} : null;
  }

  /** Query. The units of food the bodies of a town have eaten on a sim day ({kind: n}); a new sim day starts a new count. @param {number} townId @param {number} day @returns {object} */
  claimsOf(townId, day) {
    let c = this.claimed.get(townId);
    if (!c || c.day !== day) this.claimed.set(townId, c = {day, counts: {}});
    return c.counts;
  }

  /** Command. The day of a person without a creature who has gone indoors goes on (the clock does: sleeping behind the door). @param {object} e @param {number} dt */
  idle(e, dt) {
    const run = e.day;
    if (!run?.inside) return;
    this.report(e, stepRun(run, dt, {arrived: false, blocked: false, interrupt: null}));
    this.feel(e, run, dt);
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

  /**
   * Query (reads the world). Where a body bound for a leg's place must stop because the land is not loaded there (edgebodies.js edgeFor); null with the switch off, or when the place is loaded.
   * @param {object} e @param {{x: number, z: number}} pose - the place of the leg @param {{x: number, y: number, z: number}|undefined} b - the body @returns {{x: number, z: number}|null}
   */
  edgeOf(e, pose, b) {
    if (!this.av.edgeBodies || !b) return null;
    return edgeFor((x, y, z) => this.av.g.world.getBlock(x, y, z), {x: b.x, z: b.z}, {x: pose.x, z: pose.z}, Math.floor(b.y));
  }

  /**
   * Query. Whether the far day still holds a person who was handed over at the edge inside the leg the clock is in now: he is not given a body again before the leg is over (no second hand-over inside one leg). Forgets a hold that has run out.
   * @param {object} e @returns {boolean}
   */
  heldNow(e) {
    if (!e.edgeHold) return false;
    const {k, leg} = this.clockLegOf(e);
    if (isHeld(e.edgeHold, k, leg)) return true;
    e.edgeHold = null;
    return false;
  }

  /**
   * Query. The routine day and leg index the CLOCK is in for a person: the leg a hold is made in and read in. Not the leg of his run's task: his run lags the clock, and a hold made with the task's leg never matched the clock's leg (unload1's rig: he was given a body again at once, 1014 hand-overs for 23 people).
   * @param {object} e @returns {{k: number, leg: number}}
   */
  clockLegOf(e) {
    return {k: routineOf(this.ownDays(e), LEGS[0].from).k, leg: LEGS.indexOf(legAt(this.av.rt.timeOfDay()))};
  }

  /**
   * Command. A body that reached the edge of the loaded land on a leg to unloaded land is handed to the far day there: the hold keeps the clock from giving him back inside this leg, the town log says so, and the body
   * is dropped (life.js drop: the day's rest goes to the aggregate, the near marks go off within a second). His pack and purse stay in his actor and the sim's pack: nothing is booked here. Mutates `e.edgeHold`, `this.handedOver`, the town log, the creature.
   * @param {object} e @param {object} run @param {object} task - the go task that reached the edge
   */
  edgeHandOver(e, run, task) {
    const rt = this.av.rt, b = e.mob.body;
    const {k, leg} = this.clockLegOf(e);
    e.edgeHold = holdOf(k, leg); // the clock's leg (heldNow reads the clock's), not task.leg
    this.handedOver.push({person: e.person.id, task: task.id, at: [b.x, b.z], k: run.k, leg: task.leg});
    rt.events.push({kind: "handover", day: rt.state?.snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text: `${e.person.name} walked to the edge of the loaded land at ${Math.floor(b.x)},${Math.floor(b.z)}: the rest of ${task.id} is the far day's`, body: true});
    this.av.drop(e);
  }

  /** Command. The routine day is over: its one outcome record is kept. Mutates `e.day`. @param {object} e @param {object} [r] - the body's last result */
  finish(e, r = null) {
    const run = e.day, b = r ?? e.mob?.body;
    if (b) run.outcome.endedAt = [b.x, b.z];
    this.record(e, run);
    e.day = null;
  }

  /** Command. Adds an outcome to the list the sim is told (`outcomes`; the command to the sim is the sim lead's). @param {object} e @param {object} run */
  record(e, run) { this.outcomes.push({...run.outcome, bar: e.bar ? {...e.bar} : null, town: e.town.id, simDay: this.av.rt.state?.snap?.day}); }

  /**
   * Command. Tells the town log a task dropped because the body could not get there: one line for each person and task and sim day, and a new one when the kind of reason (blocked.code) changes (the same drop offered and dropped again all day told 3421 lines for one person, realpage11).
   * Mutates `rt.events` and `this.gaveUp` (person:task -> {day, code} of the line last told).
   * @param {object} e @param {Array} events
   */
  report(e, events) {
    const rt = this.av.rt, day = rt.state?.snap?.day ?? 0;
    for (const ev of events) {
      if (ev.type !== "dropped" || ev.why !== "cannot reach") continue;
      const reason = e.bd?.blocked?.reason ?? "no way through the blocks", code = e.bd?.blocked?.code, key = `${e.person.id}:${ev.task}`, last = (this.gaveUp ??= new Map()).get(key);
      if (last?.day === day && last.code === code) continue; // the kind of reason, not its words: the words carry the body's place, which moves
      this.gaveUp.set(key, {day, code});
      rt.events.push({kind: "stuck", day, town: e.town.id, actors: [e.person.id], text: `${e.person.name} gave up on ${ev.task}: ${reason}`, body: true});
    }
  }
}
