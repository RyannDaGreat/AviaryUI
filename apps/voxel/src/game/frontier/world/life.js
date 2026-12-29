/**
 * The Frontier's walking people: the residents of the towns near the player, drawn as named gnome figures that follow their day (schedule.js)
 * along the town's lanes (pathfind.js). They are creatures in the game's one creature list (mobs.js), marked `puppet` so the game's own
 * gnome behaviour leaves them alone: this class moves them every frame and animates their legs from the distance they really walk. They
 * never decide anything; what they say and do is read from the sim (diagnose.js speechOf).
 *
 * Glossary: resident = a person of snapshot people (id, name, job, age, away); entry = our record of one resident (their places and the path
 * cache); shown = the entry has a creature in the world (residents far from the player, asleep or on a trip have none).
 * Every number here is invented, not approved by owner.
 */
import {LEGS, hash01, legAt, placesOf, whereIn, dayCtx, visitsOn, townOpen, workFaceOf, spreadOut, separate, UNSNAPPED_PLACES, ownTime, alarmOf, alarmOn, alarmPlace, backSince, responseSince} from "./schedule.js";
import {classOf, parentOf, parentsFromEvents} from "./ages.js";
import {kidOrbit} from "./kids.js";
import {episodeOf, wetDoing, OUTDOOR_JOBS, LOOK_STEP} from "./shelter.js";
import {DEMO} from "./age.js";
import {findPath, walkAlong, nearestOpen} from "./pathfind.js";
import {GROUND_Y} from "./paint.js";
import {JOB_ROLE} from "./goods.js";
import {figureAppearance} from "../../people/index.js";
import {Activities} from "./activities.js";
import {Performances} from "./performances.js";
import {occasionOn, gatheringFor} from "./occasions.js";
import {FestivalSky} from "./festivalsky.js";
import {roundTimeline, roundAt, ROUND_WALK_SPEED} from "./rounds.js";

/** Walking pace (blocks per second) and the longest a resident waits at the start of a leg before setting off (seconds), so a town does not move as one. */
const WALK_SPEED = 1.7, MAX_START_DELAY = 25;
/** A resident gets a creature within SHOW_RADIUS blocks of the player and loses it past HIDE_RADIUS (performance: each is an animated model; the gap stops flicker at the edge). */
const SHOW_RADIUS = 90, HIDE_RADIUS = 110;
/** Towns are looked at while the player is within this many blocks of their centre (their reach plus the show radius). */
const TOWN_REACH_PLUS = 140;
/** Health a resident's creature gets, so a swing does not kill them (the sim cannot hear about it). */
const HEALTH = 1e9;
/** A resident stops walking when the player is closer than this (blocks), so they never walk through the player. */
const PLAYER_ROOM = 1.3;
/** Seconds between looks at which residents to show (the per-frame work is only moving the shown ones). */
const SELECT_EVERY = 0.5;

/**
 * Pure function. The way a resident faces on arrival: a worker faces their workshop, everyone else keeps the heading they walked in on.
 * @param {{workFace: number[]|null}} e @param {{doing: string}} now - whereIn result @param {{x: number, z: number, dx: number, dz: number}} w - walkAlong result
 * @returns {{dx: number, dz: number}}
 * @example faceOf({workFace: [10, 0]}, {doing: "works"}, {x: 4, z: 0, dx: 0, dz: 1}) // {dx: 6, dz: 0}
 * @example faceOf({workFace: null}, {doing: "works"}, {x: 4, z: 0, dx: 0, dz: 1}) // {dx: 0, dz: 1}
 */
export const faceOf = (e, now, w) => (now.doing === "works" && e.workFace ? {dx: e.workFace[0] - w.x, dz: e.workFace[1] - w.z} : {dx: w.dx, dz: w.dz});

/**
 * Pure function. The appearance of a resident: the outfit of their job (everyday clothes when idle) without the outfit's hand tool, so only the animated prop of the act is seen.
 * @param {string} job - sim job id @param {string} id - person id (the seed) @param {string[]} ages - e.g. ["adult"] @returns {object} appearance record
 * @example workerAppearance("miner", "p1", ["adult"]).look.tool // "none"
 * @example workerAppearance("baker", "p1", ["adult"]).outfit // "baker"
 */
export function workerAppearance(job, id, ages) {
  const a = figureAppearance(JOB_ROLE[job] ?? "villager", id, {ages});
  return {...a, look: {...a.look, tool: "none"}};
}

/**
 * Pure function. How fast a resident walks compared with the standard pace (WALK_SPEED): children run, old people shuffle (ages.js). A baby is carried, so it never walks (1 keeps the sum sane).
 * @param {{age: number}} person @returns {number}
 * @example paceOf({age: 8}) // 1.2
 * @example paceOf({age: 70}) // 0.6
 */
export const paceOf = person => classOf(person.age).walk || 1;

/** LEGS indexes of the two working stretches of the day (schedule.js LEGS): the morning one and the afternoon one. */
const MORNING_LEG = 1;

/** Blocks across which walkers keep to their own side of a path (a door is one block wide: the sides stay inside it). */
const LANE_WIDTH = 0.6;

/** Rounds of spreading apart and snapping back to walkable ground (settle). */
const SETTLE_PASSES = 4;

/** Blocks a sleeper lies above the floor: the height of a bed block. */
const BED_LIFT = 1.25;
/** A carried baby is held this far in front of the parent and this high above the ground (blocks). */
const CARRY_REACH = 0.45, CARRY_LIFT = 0.85;
/** Blocks a bench seat is above the floor. */
const BENCH_LIFT = 0.45;

/** Pure function. Blocks above the floor a resident at a routed place is (a sleeper on a bed, an elder on a bench). @example liftOf({route: [[0, 0]], doing: "is asleep"}) // 1.25 */
export const liftOf = place => (place.route ? ({"is asleep": BED_LIFT, "sits on a bench": BENCH_LIFT})[place.doing] ?? 0 : 0);

/**
 * Pure function. The waypoints from one place to the next: over the town's open cells, and through the house door when the walker goes to bed (`now.route`) or gets up (`was.route`).
 *
 * @param {(x: number, z: number) => boolean} open - walkable test @param {{spot: number[], route?: number[][]}} was @param {{spot: number[], route?: number[][]}} now
 * @returns {number[][]} waypoints after `was.spot`, the last is `now.spot`
 * @example routeBetween(() => true, {spot: [0.5, 0.5]}, {spot: [9.5, 9.5]}) // [[9.5, 9.5]]
 * @example routeBetween(() => true, {spot: [0.5, 0.5]}, {spot: [4, 4], route: [[1.5, 0.5], [2.5, 0.5], [3.5, 0.5], [4, 4]]}).length // 4
 */
export function routeBetween(open, was, now) {
  if (now.route) return [...findPath(open, was.spot, now.route[0]) ?? [now.route[0]], ...now.route.slice(1)];
  if (was.route) return [...was.route.slice(0, -1).reverse(), ...findPath(open, was.route[0], now.spot) ?? [now.spot]];
  return findPath(open, was.spot, now.spot) ?? [now.spot];
}

export class Avatars {
  /** @param {object} rt - the FrontierRuntime (plan, state, clock, ground, game) */
  constructor(rt) {
    this.rt = rt; this.g = rt.g;
    this.entries = new Map(); // resident id -> entry
    this.opens = new Map(); // town id -> open(x, z) of the live plan
    this.selectT = 0; this.version = 0; this.settled = new Map();
    this.acts = new Activities(rt);
    this.perf = new Performances(rt);
    this.occasions = new Map(); // town id -> {key, occasion}
    this.sky = new FestivalSky(rt, town => this.occasionOf(town));
    this.reported = new Set(); // ids of residents already reported by reportNoCreature
    this.wx = new Map(); // town id -> {step, alarm}: the weather episode of a town at one look step
    this.bornAt = -1; this.bornMap = new Map(); // parents of the babies, from the sim's birth events (rebuilt when events came)
  }

  /** Query. Who the sim says the parents of each newborn are (ages.js parentsFromEvents), kept until the event list grows. */
  get born() {
    if (this.bornAt !== this.rt.events.length) { this.bornMap = parentsFromEvents(this.rt.events); this.bornAt = this.rt.events.length; }
    return this.bornMap;
  }

  /** Query. The occasion a town has today (occasions.js occasionOn, from the sim's events and the one clock), or null; kept until the day, the plan or the events change. */
  occasionOf(town) {
    const snap = this.rt.state.snap;
    if (!snap) return null;
    const key = `${Math.floor(this.rt.clock)}|${this.version}|${this.rt.events.length}`, kept = this.occasions.get(town.id);
    if (kept?.key === key) return kept.occasion;
    const occasion = occasionOn(town, this.rt.events, this.rt.clock, DEMO.years * snap.daysPerYear, this.rt.state.people[town.id] ?? []);
    this.occasions.set(town.id, {key, occasion});
    return occasion;
  }

  /** Query. Where the occasion of the day takes a resident this evening (occasions.js gatheringFor), or null. @param {object} e - entry */
  gather(e) { return gatheringFor(e.places, e.person, this.occasionOf(e.town)); }

  /** Query. The walkable test of a town of the live plan (cached until the plan changes). */
  openOf(town) {
    if (!this.opens.has(town.id)) this.opens.set(town.id, townOpen(town, this.rt.goods, (x, z) => !!this.rt.ground.road(x, z)));
    return this.opens.get(town.id);
  }

  /** Query. A resident's entry, made on first need; it is made again when the resident's job changed or the plan did (their places follow both). */
  entry(person, town) {
    let e = this.entries.get(person.id);
    if (!e || e.planVersion !== this.version || e.person.job !== person.job || e.crowd !== this.rt.state.people[town.id].length) {
      if (e) this.drop(e);
      const open = this.openOf(town), places = Object.fromEntries(Object.entries(placesOf(town, person, this.rt.state.people[town.id], this.born, this.rt.sitesOf(town))).map(([k, spot]) => [k, UNSNAPPED_PLACES.test(k) ? spot : spot && nearestOpen(open, spot)]));
      e = {crowd: this.rt.state.people[town.id].length, person, town, places, workFace: workFaceOf(town, person), paths: new Map(), mob: null, delay: hash01(person.id, 9) * MAX_START_DELAY, planVersion: this.version};
      this.entries.set(person.id, e);
    }
    e.person = person; e.town = town; // age and trips change daily; the places do not
    return e;
  }

  /**
   * Query. A place with the resident's standing spot moved clear of the others who stand in the same leg (personal space): places with a route (field, library, bed) are single
   * spots already and keep theirs. The spots of a town's leg are worked out once a sim day and kept (they depend on who lives there and who is away).
   * @param {object} e - entry @param {{spot: number[], hidden: boolean, route?: number[][]}} place - whereIn result @param {string} leg - leg name @returns {object} place
   */
  settle(e, place, leg) {
    if (place.route || place.hidden || place.round) return place;
    const group = place.doing.includes("home") ? "home" : leg; // heading home and the evening at home are the same doorsteps: one table
    const key = `${e.town.id}|${group}|${this.version}|${this.rt.state.snap.day}`;
    if (!this.settled.has(key)) {
      const open = this.openOf(e.town), who = [], spots = [];
      const people = this.rt.state.people[e.town.id], occasion = this.occasionOf(e.town);
      for (const person of people) { // from the plan and the people alone (never from the entries, which exist only for those near the player): the same on any run
        const places = placesOf(e.town, person, people, this.born, this.rt.sitesOf(e.town)), p = whereIn(places, group === "home" ? "home" : leg, person.away, visitsOn(person, this.rt.state.snap.day), dayCtx(this.rt.state.snap.day, LEGS.find(l => l.name === leg)), gatheringFor(places, person, occasion));
        if (!p.route && !p.hidden) { who.push(person.id); spots.push(p.spot); }
      }
      let pts = spots;
      for (let pass = 0; pass < SETTLE_PASSES; pass++) pts = spreadOut(pts).map(s => nearestOpen(open, s)); // pushing apart can push into a wall; snapping back can undo it: a few passes of both settle it
      const table = new Map(pts.map((s, i) => [who[i], s]));
      this.settled.set(key, table);
      for (const k of this.settled.keys()) if (!k.endsWith(`|${this.version}|${this.rt.state.snap.day}`)) this.settled.delete(k); // older days and plans
    }
    return {...place, spot: this.settled.get(key).get(e.person.id) ?? place.spot};
  }

  /** Command. The lots of the live plan changed (not just its numbers): residents get new places and paths, and walkable tests are made again. */
  planChanged() { this.version++; this.opens.clear(); }

  /**
   * Query. Where a resident is at a time of day: position, heading, whether they walk, and whether they are indoors. A pure function of
   * the resident's places and the time (paths are cached).
   * @returns {{x: number, z: number, dx: number, dz: number, moving: boolean, hidden: boolean, doing: string, lift: number}} lift = blocks above the ground (a sleeper on a bed)
   */
  placeAt(e, tod, alarm = this.alarmOf(e.town)) {
    if (classOf(e.person.age).name === "baby") return this.carried(e, tod, alarm);
    return (alarm && this.inAlarm(e, tod, alarm)) ?? this.placeNormal(e, tod);
  }

  /**
   * Query. A baby is in the arms of its parent (ages.js parentOf: the sim's birth event, or the household head): at the parent's place, held in front of the chest, lying like a swaddled bundle. Indoors when the
   * parent is. A baby whose town has no grown-up is out of sight.
   * @returns {object} placeAt result
   */
  carried(e, tod, alarm) {
    const people = this.rt.state.people[e.town.id], parent = parentOf(e.person, people, this.born);
    if (!parent) return {x: e.town.cx, z: e.town.cz, dx: 0, dz: 1, moving: false, hidden: true, doing: "is carried", lift: 0};
    // the parent's entry as it is: entry() rebuilds a stale one and would drop the parent's body in the middle of the frame
    const p = this.placeAt(this.entries.get(parent.id) ?? this.entry(parent, e.town), tod, alarm), len = Math.hypot(p.dx, p.dz) || 1;
    return {...p, x: p.x + p.dx / len * CARRY_REACH, z: p.z + p.dz / len * CARRY_REACH, moving: false, doing: "is carried", lift: (p.lift || CARRY_LIFT), parent: parent.name};
  }

  /** Query. The alarm a town is in now (schedule.js alarmOf, from the sim's events and the one clock), or null. */
  alarmOf(town) {
    const snap = this.rt.state?.snap;
    return snap ? alarmOf(town, this.rt.events, this.rt.clock, DEMO.years * snap.daysPerYear) ?? this.weatherAlarm(town) : null; // the sim's own alarms first, then the weather
  }

  /**
   * Query. The wet-weather episode a town is in now (shelter.js episodeOf over the game's weather model, runtime.js weatherAt), or null. Kept for one look step, since every resident of the town asks.
   * @returns {object|null} an alarm-shaped episode
   */
  weatherAlarm(town) {
    const step = Math.floor(this.rt.clock / LOOK_STEP), hit = this.wx.get(town.id);
    if (hit?.step === step) return hit.alarm;
    const alarm = this.rt.weatherAt ? episodeOf(c => this.rt.weatherAt(town, c), this.rt.clock) : null;
    this.wx.set(town.id, {step, alarm});
    return alarm;
  }

  /**
   * Query. A resident's place while an alarm is on or just over, or null when it does not touch them (then the ordinary day shows): they walk from where the day had them when it began to
   * their post (or home to shelter), stay there, and walk back to where the day has them by then. All from the alarm and the time, so the same at any speed.
   * @returns {object|null} placeAt result
   */
  inAlarm(e, tod, alarm) {
    const open = this.openOf(e.town), snapOpen = s => (s ? nearestOpen(open, s) : s);
    const from = this.whereAt(e, (((tod - alarm.since) % 1) + 1) % 1), post = alarmPlace(e.places, e.person, alarm, from.doing);
    if (!post) return null;
    const there = {...post, spot: post.hidden || post.route ? post.spot : snapOpen(post.spot)}, secs = d => d * this.g.ages.daySeconds - e.delay;
    if (e.alarmId !== alarm.id) { for (const k of [...e.paths.keys()]) if (/^(alarm|back)/.test(k)) e.paths.delete(k); e.alarmId = alarm.id; } // paths of an earlier alarm are not this one's
    if (alarmOn(alarm)) return this.walkPlace(e, `alarm${alarm.id}`, from, there, secs(responseSince(alarm)));
    return this.walkPlace(e, `back${alarm.id}`, there, this.whereAt(e, tod), secs(backSince(alarm)), true);
  }

  /** Query. Whether a resident calls on kin or a friend this evening (schedule.js visitsOn, from the sim day). @param {object} e - entry @returns {boolean} */
  visits(e) { return visitsOn(e.person, this.rt.state.snap.day); }

  /** Query. The place (whereIn result, settled) a resident's day has them at a time of day. */
  whereAt(e, tod) {
    const t = ownTime(e.person, tod), leg = legAt(t);
    return this.settle(e, whereIn(e.places, leg.name, e.person.away, this.visits(e), dayCtx(this.rt.state.snap.day, leg), this.gather(e)), leg.name);
  }

  /**
   * Query. Where a resident is `seconds` into a walk from one place to another (paths cached per `key`): on the way, or at the destination.
   * @returns {object} placeAt result @param {object} e @param {string} key @param {object} was @param {object} now @param {number} seconds @param {object} [after] - what to give once they have arrived (default: the place's own look)
   */
  walkPlace(e, key, was, now, seconds, after) {
    if (seconds <= 0) return {x: was.spot[0], z: was.spot[1], dx: 0, dz: 1, moving: false, hidden: was.hidden, doing: was.doing, lift: liftOf(was)};
    if (!e.paths.has(key)) e.paths.set(key, routeBetween(this.openOf(e.town), was, now));
    const w = walkAlong(was.spot, e.paths.get(key), seconds * WALK_SPEED * paceOf(e.person));
    if (!w.done) return {x: w.x - w.dz * (hash01(e.person.id, 71) - 0.5) * LANE_WIDTH, z: w.z + w.dx * (hash01(e.person.id, 71) - 0.5) * LANE_WIDTH, dx: w.dx, dz: w.dz, moving: true, hidden: false, doing: "is walking", lift: 0};
    if (after) return null; // arrived back: the ordinary day takes over
    const face = now.target ? {dx: now.target[0] - w.x, dz: now.target[1] - w.z} : faceOf(e, now, w);
    return {x: w.x, z: w.z, ...face, moving: false, hidden: now.hidden, doing: now.doing, lift: 0, orbit: now.orbit};
  }

  /**
   * Query. What a worker carries out of a working stretch that was a round (rounds.js) into the next leg: the job's basket with the catch of the laps finished by the stretch's end,
   * or null when the previous leg was not a round.
   * @param {object} e - entry @param {number} prevIdx - LEGS index of the stretch that ended @param {object} was - its place @returns {{prop: string, count: number}|null}
   */
  carryOf(e, prevIdx, was) {
    if (!was.round) return null;
    const tl = this.roundTimelineOf(e, prevIdx, was), ends = (LEGS[prevIdx].to - LEGS[prevIdx].from) * this.g.ages.daySeconds - e.delay;
    return {prop: was.round.carryOut, count: roundAt(tl, ends).laps};
  }

  /** Query. The cached timeline (rounds.js) of a worker's round in a working stretch: it starts from where they were in the stretch before. */
  roundTimelineOf(e, idx, was) {
    const rounds = e.places.workRound, day = this.rt.state.snap.day, key = "round" + idx + (rounds.byDay ? "d" + day : ""); // a round with byDay (a farmer's) is the work of that sim day
    if (rounds.byDay) for (const k of [...e.paths.keys()]) if (k.startsWith("round") && /d\d+$/.test(k) && !k.endsWith("d" + day)) e.paths.delete(k); // the days before are over
    if (!e.paths.has(key)) {
      const prev = LEGS[(idx + LEGS.length - 1) % LEGS.length], before = this.settle(e, whereIn(e.places, prev.name, e.person.away), prev.name), open = this.openOf(e.town);
      const round = (rounds.byDay ? rounds.byDay(day) : rounds)[idx === MORNING_LEG ? "morning" : "afternoon"];
      e.paths.set(key, roundTimeline(round, before.spot, (a, b) => findPath(open, a, b) ?? [b], ROUND_WALK_SPEED));
    }
    return e.paths.get(key);
  }

  /**
   * Query. Where a worker on a round is `elapsed` seconds into a working stretch: walking, or doing an act (rounds.js roundAt), with what they carry and the laps they have done.
   * @returns {object} placeAt result with `act`, `actT` (seconds into the act), `carry` ({prop, count}|null) and `round` (true)
   */
  roundPlace(e, idx, now, elapsed) {
    const timeline = this.roundTimelineOf(e, idx, now), r = roundAt(timeline, elapsed);
    const carry = r.carry ? {prop: r.carry, count: r.laps} : null;
    return {x: r.x, z: r.z, dx: r.dx, dz: r.dz, moving: r.moving, hidden: false, doing: r.moving ? "is walking" : "works", lift: 0, act: r.act, actT: r.t, carry, laps: r.laps, round: true,
      farm: now.round.byDay ? {key: `${this.rt.state.snap.day}|${idx}`, timeline, elapsed, step: r.step} : null}; // farm: what the field's work needs of this frame (farmfx.js progress)
  }

  /** Query. Where a resident is at a time of day by their ordinary day (no alarm). */
  placeNormal(e, tod) {
    tod = ownTime(e.person, tod);
    const idx = LEGS.indexOf(legAt(tod)), prevIdx = (idx + LEGS.length - 1) % LEGS.length, leg = LEGS[idx], prev = LEGS[prevIdx];
    const day = this.rt.state.snap.day, now = this.settle(e, whereIn(e.places, leg.name, e.person.away, this.visits(e), dayCtx(day, leg), this.gather(e)), leg.name), was = this.settle(e, whereIn(e.places, prev.name, e.person.away, this.visits(e), dayCtx(day, prev), this.gather(e)), prev.name);
    const t = tod < LEGS[0].from ? tod + 1 : tod, elapsed = (t - leg.from) * this.g.ages.daySeconds - e.delay;
    const carry = this.carryOf(e, prevIdx, was); // a worker leaving a round takes their basket along
    if (elapsed <= 0) return {x: was.spot[0], z: was.spot[1], dx: 0, dz: 1, moving: false, hidden: was.hidden, doing: was.doing, lift: liftOf(was), carry};
    if (now.round) return this.roundPlace(e, idx, now, elapsed);
    const key = prev.name + ">" + leg.name;
    if (!e.paths.has(key)) e.paths.set(key, routeBetween(this.openOf(e.town), was, now));
    const w = walkAlong(was.spot, e.paths.get(key), elapsed * WALK_SPEED * paceOf(e.person));
    if (!w.done) { const side = (hash01(e.person.id, 71) - 0.5) * LANE_WIDTH; return {x: w.x - w.dz * side, z: w.z + w.dx * side, dx: w.dx, dz: w.dz, moving: true, hidden: false, doing: "is walking", lift: 0}; } // each walks a little to one side of the path
    const face = now.target ? {dx: now.target[0] - w.x, dz: now.target[1] - w.z} : faceOf(e, now, w); // at a work or reading spot they face the work; a sleeper lies on their back facing the door
    return {x: w.x, z: w.z, ...face, moving: false, hidden: now.hidden, doing: now.doing, lift: liftOf(now), orbit: now.orbit};
  }

  /** Command. Gives an entry its creature, drawn at the resident's age (ages.js): the figure of the class's look, sized by the class, and remembered in `e.cls` so growing up draws it again. */
  show(e, where) {
    const p = e.person, mobs = this.g.mobs, cls = classOf(p.age), ages = [cls.look];
    const m = mobs.spawn("gnome", where.x, GROUND_Y + 1, where.z, {home: [where.x, where.z], spawnKey: "frontier:" + p.id, ages, appearance: workerAppearance(p.job, p.id, ages)});
    m.puppet = true; m.job = null; m.health = HEALTH; m.gnomeName = p.name; m.frontier = {id: p.id, town: e.town.id};
    if (cls.scale !== 1) m.model.group.scale.setScalar(cls.scale); // motion.js applyScale leaves a scale that is not 1 to its owner
    e.mob = m; e.cls = cls.name;
  }

  /** Command. Takes an entry's creature out of the world. */
  drop(e) { this.perf.stop(e); if (e.mob) { this.g.mobs.remove(e.mob); e.mob = null; } }

  /** Command. Removes every creature (leaving the world). */
  clear() { for (const e of this.entries.values()) this.drop(e); this.acts.dispose(); }

  /** Command. Picks which residents of the near towns get a creature, and removes the ones that left the circle. */
  select() {
    const rt = this.rt, b = this.g.player.body, tod = rt.timeOfDay(), live = new Set();
    for (const town of rt.plan.towns) {
      if (Math.hypot(b.x - town.cx, b.z - town.cz) > TOWN_REACH_PLUS + town.reach) continue;
      for (const person of rt.state.people[town.id] ?? []) {
        const e = this.entry(person, town), where = this.placeAt(e, tod), d = Math.hypot(b.x - where.x, b.z - where.z);
        live.add(person.id);
        const hidden = where.hidden || (rt.wayfarers.hides(person.id) || rt.roadcrews.hides(person.id)); // an escort or a household on the road is drawn there (wayfarers.js)
        if (e.mob && (hidden || d > HIDE_RADIUS || e.cls !== classOf(person.age).name)) this.drop(e); // a resident who has grown into the next age class is drawn again at the new age
        else if (!e.mob && !hidden && d < SHOW_RADIUS) this.show(e, where);
      }
    }
    for (const e of this.entries.values()) if (!live.has(e.person.id)) this.drop(e);
  }

  /**
   * Command. Reports (console.error, once per resident) a resident that was listed as shown but has no creature when the pass reaches it: something dropped it while it was still listed.
   * The pass skips it so one fault does not stop every frame; the report is how a release with no tester shows the fault (tests/frontier/stress.cjs fails on it). Mutates `this.reported`.
   * @param {{person: {id: number, name: string}}} e - the entry @param {string} pass - the calling pass, e.g. "update"
   */
  reportNoCreature(e, pass) {
    if (this.reported.has(e.person.id)) return;
    this.reported.add(e.person.id);
    console.error(`frontier: resident ${e.person.id} (${e.person.name}) was listed as shown in the "${pass}" pass but has no creature: something dropped it while it was still listed`);
  }

  /** Command. One game step: selects now and then, and moves (from the clock's schedule) and animates (by `rt.animStep`) every shown resident. @param {number} dt real seconds */
  update(dt) {
    const rt = this.rt, game = rt.animStep(dt);
    this.acts.tick(game);
    this.selectT -= dt;
    if (this.selectT <= 0) { this.selectT = SELECT_EVERY; this.select(); }
    const tod = rt.timeOfDay(), p = this.g.player.body, shown = [];
    for (const e of this.entries.values()) {
      if (!e.mob) continue;
      shown.push({e, w: e.chat ? {...e.chat, moving: false, doing: `is talking with ${e.chat.with.person.name}`} : this.placeAt(e, tod)});
    }
    for (const s of shown) { // outdoor workers carry on in the rain: wet, so slower (activities.js reads e.wet)
      const wet = s.e.chat ? null : (this.alarmOf(s.e.town)?.weather ? this.alarmOf(s.e.town).wetKind : null);
      s.e.wet = !!wet && OUTDOOR_JOBS.has(s.e.person.job) && s.w.doing === "works";
      s.w = {...s.w, doing: wetDoing(s.w.doing, s.e.person.job, wet)};
    }
    for (const s of shown) if (s.w.orbit && !s.e.chat) s.w = {...s.w, ...kidOrbit(s.w.orbit, rt.clock * this.g.ages.daySeconds + hash01(s.e.person.id, 79)), moving: true}; // the chase runs round its circle
    const apart = separate(shown.map(s => s.w)); // nobody's body overlaps another's: whoever walks steps aside
    shown.forEach((s, i) => { s.w = {...s.w, x: apart[i][0], z: apart[i][1]}; });
    this.sky.update(tod, p); // the fireworks of a festival (festivalsky.js)
    this.perf.update(shown.map(s => s.e), tod, game); // the evening shows of the performers the sim has (performances.js): songs and who plays
    for (const {e, w} of shown) {
      const m = e.mob;
      if (!m) { this.reportNoCreature(e, "update"); continue; } // listed with a creature at the top of the frame, none now: skipped so the frame goes on, and reported
      if (w.farm) rt.farm.progress(e, w.farm.key, w.farm.timeline, w.farm.elapsed); // the cells the farmer has worked by now are worked (farmfx.js)
      const near = Math.hypot(p.x - w.x, p.z - w.z) < PLAYER_ROOM;
      if (!near) { m.body.x = w.x; m.body.z = w.z; m.body.y = rt.ground.heightAt(Math.floor(w.x), Math.floor(w.z)) + 1 + (w.lift ?? 0); m.yaw = Math.atan2(-w.dx, -w.dz); m.state = w.moving ? "wander" : "idle"; }
      m.doing = w.doing;
      m.body.vx = m.body.vy = m.body.vz = 0;
      this.g.mobs.animate(m, game);
      this.acts.apply(e, w, game);
    }
  }
}
