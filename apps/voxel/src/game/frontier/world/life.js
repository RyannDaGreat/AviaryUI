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
import {LEGS, hash01, legAt, placesOf, whereIn, dayCtx, visitsOn, townOpen, workFaceOf, spreadOut, separate, UNSNAPPED_PLACES, ownTime, alarmOf, alarmOn, alarmPlace, backSince, responseSince, lotsOf, homeOf, callsOf, outsideDoor, KID_AGE, doorRoute, hasWork} from "./schedule.js";
import {seatPeople} from "./seating.js";
import {PLAYER} from "../../player.js";
import {classOf, parentOf, parentsFromEvents} from "./ages.js";
import {kidOrbit} from "./kids.js";
import {episodeOf, wetDoing, wetKind, OUTDOOR_JOBS, LOOK_STEP} from "./shelter.js";
import {eventBaseDay, clockFractionOf} from "./scenes/clock.js";
import {findPath, walkAlong, nearestOpen} from "./pathfind.js";
import {standLevel, squareSpots} from "./paint.js";
import {JOB_ROLE} from "./goods.js";
import {figureAppearance} from "../../people/index.js";
import {Activities} from "./activities.js";
import {Bodies, goIntent, goResult, startSpot} from "./bodies.js";
import {Performances, PLAYS_DOING} from "./performances.js";
import {occasionOn, attends, ringAround, OCCASION_DOING, DANCING_DOING, WATCHING_DOING, FACING} from "./occasions.js";
import {pickGround, bestField, pairUnits, launchSpot, roofFree, programOf, phaseAt, dances, occasionTime, EVENING_LEG, LIGHT_REACH} from "./gathering.js";
import {venueFloor, placesOf as lotPlacesOf} from "./places.js";
import {wordsOfBody, standingWord} from "./peoplecard.js";
import {Evening} from "./evening.js";
import {songFor} from "../../performers/repertoire.js";
import {FestivalSky} from "./festivalsky.js";
import {WALK_SPEED} from "./walkspeed.js";
import {roundTimeline, roundAt, lapsAt, ROUND_WALK_SPEED} from "./rounds.js";
import {planOfTimeline} from "./farmplans.js";
import {homeSite} from "./meals/homesite.js";
import {mealRound, householdArrivals, standIntervals, arrivalOrder, bitesOf, soloMealSeconds, stepOf, MEAL_S} from "./meals/script.js";
import {mealKind, MEAL_KINDS} from "./meals/choice.js";
import {packKindOf, ringCentres, ringSlots, roomSlots, picnicSteps, setDownSteps, pickUpStep, takeStep, putBackStep, secondsToEnd, PACK_S} from "./meals/pack.js";
import {doorOf} from "./paint.js";
import {START_TIME} from "./calendar.js";
import {standNear, swimsAt} from "./stand.js";
import {dishFor, COOKED} from "./dishfx.js";
import {EmergentDays} from "./day/emergent.js";
import {Deaths} from "./deaths.js";
import {townIsNear} from "./near.js"; // the one rule of which towns are near (also workview.js)
import {guarded, reportLoudly} from "./systems.js";
import {edgeBodiesOn, rangeOf} from "./edgebodies.js"; // edge1: the loaded land is the radius of the near (switch edgeBodies, default 0)
import {entryPerson} from "./bakerwork.js";

/** The one walking speed (blocks per second at pace 1: walkspeed.js), and the longest a resident waits at the start of a leg before setting off (seconds), so a town does not move as one. */
export {WALK_SPEED};
export const MAX_START_DELAY = 25;
/** When the bell rings for the dead: the residents leave at once (the share of their usual start delay, so each still starts a moment apart) and run (times the walking pace). Invented, not approved by owner. */
const PANIC_DELAY_SHARE = 0.12, FLEE_PACE = 2;
/** Seconds after the meal hour begins that a household starts its meal, all together (a household does not set out one by one like workers do): up to this, by the house. Not approved by owner. */
const MAX_MEAL_DELAY = 6;
/** Seconds of the dance cycle that one guest's steps are moved on by (their own hash): the crowd keeps the song's time and is not a machine; salt of the hash and the spread (the dance cycle is 3.2 s: activities.js CYCLE.dance; invented, not approved by owner). */
const DANCE_PHASE_SALT = 53, DANCE_PHASE_SPREAD = 0.4;
/** A resident gets a creature within SHOW_RADIUS blocks of the player and loses it past HIDE_RADIUS (performance: each is an animated model; the gap stops flicker at the edge). */
export const SHOW_RADIUS = 90, HIDE_RADIUS = 110;
/** Health a resident's creature gets, so a swing does not kill them (the sim cannot hear about it). */
const HEALTH = 1e9;
/** A resident stops walking when the player is closer than this (blocks), so they never walk through the player. */
const PLAYER_ROOM = 1.3;

/**
 * Pure function. Whether the player stands in a resident's room, so the resident stops rather than walk through him: within PLAYER_ROOM blocks on the ground plane AND overlapping in height (feet within the player's height of each other). A player flying 20 blocks above
 * a villager does not hold him (v9page: a farmer stood 305 s on one cell with the player's flying body 20 blocks over his head).
 * @param {{x: number, y: number, z: number}} player - the player's body (feet) @param {{x: number, y: number, z: number}} body - the resident's body (feet) @returns {boolean}
 * @example inPlayersRoom({x: 0, y: 60, z: 0}, {x: 0.5, y: 40, z: 0}) // false (20 blocks overhead)
 * @example inPlayersRoom({x: 0, y: 40, z: 0}, {x: 0.5, y: 40, z: 0}) // true
 * @example inPlayersRoom({x: 0, y: 40, z: 0}, {x: 3, y: 40, z: 0}) // false (3 blocks away)
 */
export const inPlayersRoom = (player, body) => Math.hypot(player.x - body.x, player.z - body.z) < PLAYER_ROOM && Math.abs(player.y - body.y) < PLAYER.height;
/** Seconds a creature shows the red flash of a blow (mobs.js sets 0.22). */
const HURT_FLASH = 0.22;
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
 * Pure function. Seconds a person on a round takes to walk a path (rounds.js speed).
 * @param {number[][]} path - [x, z] points, the start first @returns {number}
 * @example walkSeconds([[0, 0], [3.4, 0]]) // 2
 * @example walkSeconds([[0, 0]]) // 0
 */
export const walkSeconds = path => path.slice(1).reduce((t, p, i) => t + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0) / ROUND_WALK_SPEED;

/**
 * Pure function (given a fixed walkable test). The points of the walk from a place to a spot: out of the place's building when it has a route (the way in reversed), then the town's path. Reads the walkable test `open`.
 * @param {(x: number, z: number) => boolean} open @param {{spot: number[], route?: number[][]}} place - whereIn result @param {number[]} to - [x, z] @returns {number[][]} points, the start first
 * @example pathHome(() => true, {spot: [0.5, 0.5]}, [4.5, 0.5]) // [[0.5, 0.5], [4.5, 0.5]]
 * @example pathHome(() => true, {spot: [2.5, 2.5], route: [[1.5, 0.5], [1.5, 1.5], [2.5, 2.5]]}, [9.5, 0.5]).length // 4
 */
export const pathHome = (open, place, to) => (place.route
  ? [place.spot, ...place.route.slice(0, -1).reverse(), ...(findPath(open, place.route[0], to) ?? [to])]
  : [place.spot, ...(findPath(open, place.spot, to) ?? [to])]);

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
 * Pure function. What the body layer checks under the feet of a farmer or a woodcutter (bodies.js `w.needs`): their act works on open ground, so the ground block under the plan's spot must be there.
 * Other trades name their own need (a ladder, the ground under a thing taken or put); a person with no plan on the rig has none.
 * @param {{x: number, z: number, needs?: object, rig?: {act: string, mode: string}|null}} w - the intent @param {number} floorY - the soles' level at the spot (standY)
 * @returns {{cell: number[], kind: "at", solid: true}|null}
 * @example standNeeds({x: 10.5, z: 20.5, rig: {act: "fell", mode: "fell"}}, 41) // {cell: [10, 40, 20], kind: "at", solid: true}
 * @example standNeeds({x: 10.5, z: 20.5, rig: null}, 41) // null
 */
export function standNeeds(w, floorY) {
  if (!w.rig || (w.rig.mode !== "farm" && w.rig.act !== "fell")) return null;
  return {cell: [Math.floor(w.x), floorY - 1, Math.floor(w.z)], kind: "at", solid: true};
}

/**
 * Pure function. How fast a resident walks compared with the standard pace (WALK_SPEED): children run, old people shuffle (ages.js). A baby is carried, so it never walks (1 keeps the sum sane).
 * @param {{age: number}} person @returns {number}
 * @example paceOf({age: 8}) // 1.2
 * @example paceOf({age: 70}) // 0.6
 */
export const paceOf = person => classOf(person.age).walk || 1;

/** LEGS indexes of the two working stretches of the day (schedule.js LEGS): the morning one and the afternoon one. */
const MORNING_LEG = 1, MARKET_LEG = 2, LUNCH_LEG = 3, AFTERNOON_LEG = 4, SUPPER_LEG = 5;
/** The word of the carry phase (meals/mealpose.js, meals/packpose.js) for what a walker holds on a stretch of the meal timeline. */
const CARRY_PHASE = {dish: "carry", dish_empty: "carry_empty", pack: "carry_pack", pack_empty: "carry_pack_empty"};
/** How many cells outward from the tool post a workmates' ring is tried at before one fits on open ground (the search must end). */
const RING_CENTRES = 8;

/** Blocks across which walkers keep to their own side of a path (a door is one block wide: the sides stay inside it). */
const LANE_WIDTH = 0.6;

/** Rounds of spreading apart and snapping back to walkable ground (settle). */
const SETTLE_PASSES = 4;

/** How many cells inside the front door a resident stands once they have gone indoors (past the door leaf, out of the doorway). */
const INSIDE_CELLS = 2;
/** Blocks from that cell at which a resident who walked in is gone from view (the walls and the closed door hide them). */
const INSIDE_REACHED = 0.5;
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

/**
 * Pure function. Whether two entries of one resident stand in the same places (what a plan change must compare before it throws an entry away).
 *
 * @param {{places: object, workFace: *}} a - the entry he has
 * @param {{places: object, workFace: *}} b - a fresh entry made from the plan now
 * @returns {boolean}
 * @example samePlaces({places: {home: [1, 2]}, workFace: null}, {places: {home: [1, 2]}, workFace: null}) // true
 * @example samePlaces({places: {home: [1, 2]}, workFace: null}, {places: {home: [1, 3]}, workFace: null}) // false
 */
export const samePlaces = (a, b) => JSON.stringify([a.places, a.workFace]) === JSON.stringify([b.places, b.workFace]);

export class Avatars {
  /** @param {object} rt - the FrontierRuntime (plan, state, clock, ground, game) */
  constructor(rt) {
    this.rt = rt; this.g = rt.g;
    this.entries = new Map(); // resident id -> entry
    this.notes = new Map(); // resident id -> words that replace what they are doing (news of damage on its way, mend.js)
    this.opens = new Map(); // town id -> open(x, z) of the live plan
    this.selectT = 0; this.version = 0; this.settled = new Map();
    /** The farmers' seats by town id: Map(town id -> Map(person id -> index of the field he holds)), kept while this object lives (the town going far and near again leaves it alone). A save and load does NOT keep it: the sim world carries no seat yet, so a load seats once in id order (seating.js). */
    this.seated = new Map();
    this.acts = new Activities(rt);
    this.evening = new Evening(this); // the evening at the house lot: the lantern, the bench (evening.js)
    this.bodies = new Bodies(rt); // the real bodies of the shown residents (bodies.js)
    this.emergent = new EmergentDays(this); // the day as tasks the body carries out (day/emergent.js); off until switched on
    this.edgeBodies = edgeBodiesOn(); // edge1 (not approved by the owner): on, a resident has a body wherever the land is loaded (no SHOW_RADIUS / HIDE_RADIUS), walks a leg to unloaded land as far as the edge and is handed over there (edgebodies.js)
    this.deaths = new Deaths(this, HIDE_RADIUS); // a body whose person the sim logged dead falls and lies, its pack beside it (deaths.js)
    this.kept = new Map(); this.pass = 0; // resident id -> where the body was when it was dropped (and in which select pass): a body made again in that pass starts there
    this.perf = new Performances(rt);
    this.occasions = new Map(); // town id -> {key, occasion}
    this.evenings = new Map(); // town id -> {key, evening}: the program of the occasion of the day (eveningOf)
    this.sky = new FestivalSky(rt, town => this.eveningOf(town));
    this.reported = new Set(); // ids of residents already reported by reportNoCreature
    this.passing = false; this.deferred = []; this.faults = new Set(); // drops that wait for the end of the update pass (drop); causes of resident faults already reported (update)
    this.failedPlaces = new Set(); this.report = reportLoudly; // causes of residents whose day could not be worked out, already reported (placeAt); how a new cause is reported (tests replace it)
    this.wx = new Map(); // town id -> {step, alarm}: the weather episode of a town at one look step
    this.homes = new Map(); // town id -> {key, map}: who lives in each house (householdsOf)
    this.bornAt = -1; this.bornMap = new Map(); // parents of the babies, from the sim's birth events (rebuilt when events came)
    this.stands = new Map(); // "x,z,floor" of a plan spot -> where a body stands for it (stand.js standNear) or null; emptied when any block changes
    this.noBody = new Set(); // ids of residents already told to the town as having no body (no place for their feet in the world)
    this.noStand = new Set(); // ids of residents already told to the town as having a spot with nowhere to stand
    this.openDoors = (x, y, z) => !!this.bodies.doorAt(x, y, z); // a door leaf is no block to stand in: the body opens it on its way (walk.js standLevels skip)
    this.g.world.on?.("block", () => this.stands.clear());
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
    const occasion = occasionOn(town, this.rt.events, this.rt.clock, eventBaseDay(snap.daysPerYear), this.rt.state.people[town.id] ?? []);
    this.occasions.set(town.id, {key, occasion});
    return occasion;
  }


  /** Query. The walkable test of a town of the live plan (cached until the plan changes). */
  openOf(town) {
    if (!this.opens.has(town.id)) this.opens.set(town.id, townOpen(town, this.rt.goods, (x, z) => !!this.rt.ground.road(x, z)));
    return this.opens.get(town.id);
  }

  /** Query. A resident's entry, made on first need; it is made again (the creature goes) when the resident's job changed, the plan did or the builder's muster did; when only the town's crowd changed the places are made again and the creature and the day under way stay. */
  entry(person, town) {
    let e = this.entries.get(person.id);
    const musterKey = person.job === "builder" ? this.rt.sitecrews?.musterKey(town, person.id) ?? "" : ""; // a builder's day follows the town's work: it changes when they are given work or lose it
    const crowd = this.rt.state.people[town.id].length;
    let remade = !e || e.person.job !== person.job || e.musterKey !== musterKey, fresh = null;
    if (e && !remade && (e.planVersion !== this.version || e.crowd !== crowd)) { // the plan or the crowd changed: his places are made again and compared; only a resident whose own places differ loses his entry
      fresh = this.freshEntry(person, town, crowd, musterKey);
      if (samePlaces(e, fresh)) Object.assign(e, {crowd, planVersion: this.version}); // nothing of his changed: body, day, paths and meal plans stay
      else if (e.planVersion !== this.version) remade = true;
      else Object.assign(e, {crowd, places: fresh.places, workFace: fresh.workFace, paths: fresh.paths}); // the town grew or shrank: the houses are shared out anew, the body and the day under way carry on
    }
    if (remade) {
      const bar = e?.bar; // his hunger is his body's, not his job's or the plan's: a fresh entry has none and the day's begin() would make it full (mind14: a job change at the day step filled the bar of 20 of 44 Glenrock adults in 7 days at hunger rate 3)
      if (e) this.drop(e);
      e = fresh ?? this.freshEntry(person, town, crowd, musterKey);
      if (bar) e.bar = bar;
      this.entries.set(person.id, e);
    }
    e.person = entryPerson(this.rt, person); // a baker's wheat want is capped at his plan, read live (bakerwork.js)
    e.town = town; // a working baker's wheat want is capped at his plan (bakerwork.js viewOf); age and trips change daily; the places do not
    return e;
  }

  /**
   * Command (writes `seated`, the same result for the same people). The seats of a town's farmers: the field each holds (seating.js seatPeople, from the seats held before: nobody who keeps his field moves when another farmer joins or leaves).
   * @param {object} town - plan town @returns {Map<number, number>} person id -> field index (the town's `workplace:farmer` lots in order)
   */
  farmSeats(town) {
    const crew = (this.rt.state.people[town.id] ?? []).filter(p => p.job === "farmer" && hasWork(town, p)).map(p => p.id), fields = town.lots.filter(l => l.kind === "workplace:farmer").length;
    const seats = seatPeople(this.seated.get(town.id) ?? new Map(), crew, fields);
    this.seated.set(town.id, seats);
    return seats;
  }

  /** Query. A new entry of a resident: their places in the town, no creature yet. @param {object} person @param {object} town @param {number} crowd - the town's people now @param {string} musterKey @returns {object} entry */
  freshEntry(person, town, crowd, musterKey) {
    const open = this.openOf(town), places = Object.fromEntries(Object.entries(placesOf(town, person, this.rt.state.people[town.id], this.born, this.rt.sitesOf(town), this.farmSeats(town))).map(([k, spot]) => [k, UNSNAPPED_PLACES.test(k) ? spot : spot && nearestOpen(open, spot)]));
    return {crowd, person, town, places, workFace: workFaceOf(town, person), paths: new Map(), mob: null, delay: hash01(person.id, 9) * MAX_START_DELAY, planVersion: this.version, musterKey};
  }

  /**
   * Query. A place with the resident's standing spot moved clear of the others who stand in the same leg (personal space): places with a route (field, library, bed) are single
   * spots already and keep theirs. The spots of a town's leg are worked out once a sim day and kept (they depend on who lives there and who is away).
   * The town is the one the caller holds NOW (the live plan's), never the `town` an entry remembers: the entry of a resident not looked at since the plan changed keeps the lots of the old plan, and a table
   * worked out from those lots (and shared by everyone for the day) put spots deep inside lots that stand there now ("frontier pathfind: no open cell within 3 blocks").
   * @param {object} town - the live plan's town @param {{id: number}} person - the resident whose spot is wanted @param {{spot: number[], hidden: boolean, route?: number[][]}} place - whereIn result @param {string} leg - leg name @returns {object} place
   */
  settle(town, person, place, leg) {
    if (place.route || place.hidden || place.round) return place;
    const group = place.doing.includes("home") ? "home" : leg; // heading home and the evening at home are the same doorsteps: one table
    const key = `${town.id}|${group}|${this.version}|${this.rt.state.snap.day}`;
    if (!this.settled.has(key)) {
      const open = this.openOf(town), who = [], spots = [];
      const people = this.rt.state.people[town.id], seats = this.farmSeats(town);
      for (const one of people) { // from the plan and the people alone (never from the entries, which exist only for those near the player): the same on any run
        const places = placesOf(town, one, people, this.born, this.rt.sitesOf(town), seats), p = whereIn(places, group === "home" ? "home" : leg, one.away, visitsOn(one, this.rt.state.snap.day), dayCtx(this.rt.state.snap.day, LEGS.find(l => l.name === leg)));
        if (!p.route && !p.hidden) { who.push(one.id); spots.push(p.spot); }
      }
      let pts = spots;
      for (let pass = 0; pass < SETTLE_PASSES; pass++) pts = spreadOut(pts).map(s => nearestOpen(open, s)); // pushing apart can push into a wall; snapping back can undo it: a few passes of both settle it
      const table = new Map(pts.map((s, i) => [who[i], s]));
      this.settled.set(key, table);
      for (const k of this.settled.keys()) if (!k.endsWith(`|${this.version}|${this.rt.state.snap.day}`)) this.settled.delete(k); // older days and plans
    }
    return {...place, spot: this.settled.get(key).get(person.id) ?? place.spot};
  }

  /** Command. The lots of the live plan changed (not just its numbers): residents get new places and paths, and walkable tests are made again. */
  planChanged() { this.version++; this.opens.clear(); }

  /**
   * Query. Where a resident is at a time of day: position, heading, whether they walk, and whether they are indoors. A pure function of
   * the resident's places and the time (paths are cached).
   * @returns {{x: number, z: number, dx: number, dz: number, moving: boolean, hidden: boolean, doing: string, lift: number}} lift = blocks above the ground (a sleeper on a bed)
   */
  placeAt(e, tod, alarm) {
    const w = guarded(`avatar ${e.person.job}`, () => this.dayPlace(e, tod, alarm ?? this.alarmOf(e.town)), this.failedPlaces, error => this.stayPlace(e, error), this.report);
    return this.standable(e, w);
  }

  /**
   * Query (fills the `stands` cache; tells the town once through `rt.events` when a spot has nowhere to stand: mutates `noStand`). The plan place with its spot moved to where a body can stand: a person who works at the forge
   * stands at the forge, not in it (stand.js standNear). Left as the plan gave it: a place not stood at (hidden, carried, on a ladder, a rest pose on a bed or bench) and a place whose column is not loaded.
   * @param {object} e - entry @param {object} w - placeAt-shaped result @returns {object} w, or a copy with x and z of the stand
   * @example avatars.standable(smithEntry, {x: 596.6, z: 465.0, moving: false, doing: "works"}) // {x: 596.5, z: 466.5, ...}: the forge's cell is a block, the nearest cell to stand in
   */
  standable(e, w) {
    if (w.hidden || w.parent || w.climb || w.carrier || (w.lift ?? 0) > 0) return w;
    if (!this.bodies.loaded(w.x, 0, w.z)) return w; // a chunk is loaded whole: its lowest block says so
    const floorY = this.standY(e, w.x, w.z), world = this.g.world, key = `${Math.floor(w.x)},${Math.floor(w.z)},${floorY}`;
    if (!this.stands.has(key)) this.stands.set(key, standNear(world, w.x, w.z, floorY, undefined, this.openDoors));
    const stand = this.stands.get(key);
    if (!stand) { if (!swimsAt(world, Math.floor(w.x), Math.floor(w.z), floorY)) this.tellNoStand(e, w); return w; } // a spot in a lake is swum to: no news
    return stand.moved ? {...w, x: stand.x, z: stand.z} : w;
  }

  /** Command. Tells the town, once for each resident, that a place of their day has nowhere to stand (inside a wall) within reach: a town-log line with what they do there. Mutates `noStand` and `rt.events`. @param {object} e @param {object} w */
  tellNoStand(e, w) {
    if (this.noStand.has(e.person.id)) return;
    this.noStand.add(e.person.id);
    const round = v => Math.round(v * 10) / 10, snap = this.rt.state?.snap;
    this.rt.events.push({kind: "stuck", day: snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text: `${e.person.name} has nowhere to stand within reach of the place the day sends them (${w.doing}): the place is inside a block`, body: true, at: {spot: [round(w.x), round(w.z)]}});
  }

  /**
   * Query. Where a resident stands whose day could not be worked out (their place threw; placeAt has reported it): where their body is, or out of sight when they have none yet. One resident's fault never
   * stops the others' day. @param {object} e - entry @returns {{x: number, z: number, dx: number, dz: number, moving: false, hidden: boolean, doing: string, lift: 0}}
   */
  stayPlace(e, error) { // `error` is what threw (a test replaces this method to rethrow it, so a resident whose day cannot be worked out still fails the test)
    const m = e.mob, [x, z] = m ? [m.body.x, m.body.z] : [e.town.cx, e.town.cz];
    return {x, z, dx: m ? -Math.sin(m.yaw) : 0, dz: m ? -Math.cos(m.yaw) : 1, moving: false, hidden: !m, doing: "waits (their day could not be worked out)", lift: 0};
  }

  /** Query. Where a resident is at a time of the day (the day's own plan: scenes, a baby carried, the alarm, the occasion, the packs, the ordinary day). @param {object} e - entry @param {number} tod @param {object|null} alarm */
  dayPlace(e, tod, alarm) {
    const acted = this.rt.scenes?.placeOf(e) ?? this.rt.births?.placeOf(e) ?? this.rt.honours?.placeOf(e); // a scene the sim's event is acted out in (scenes/stage.js) puts its victim and guards where it needs them
    if (acted) return acted;
    if (classOf(e.person.age).name === "baby") return this.carried(e, tod, alarm);
    const weather = !!alarm?.weather; // a fire, zombies or a storm of the sim call everybody; rain does not: the guests of an occasion stay (under the hall's roof when it rains at the start)
    const packLife = weather && this.isFar(e) ? this.placeNormal(e, tod) : null; // a worker with a pack finishes with it in the hand or in the lap before the rain sends them in: a pack is never left in the air
    if (packLife?.meal?.kind === "pack") return packLife;
    return (alarm && !weather ? this.inAlarm(e, tod, alarm) : null) ?? this.inOccasion(e, tod) ?? (alarm && weather ? this.inAlarm(e, tod, alarm) : null) ?? packLife ?? this.placeNormal(e, tod);
  }

  /**
   * Query. The evening of a town's occasion today as one program (gathering.js): where each guest stands and when they get there, the song, the shells, when they go home. Worked out once a day from the
   * plan, the people's own walks and the weather at the start, kept until the day, the plan, the town's size or a forced weather changes. Null on an ordinary day.
   * @param {object} town @returns {object|null} {occasion, program (gathering.js programOf), guests: Map id -> guest, stage, launch, middle, song, lead, indoors}
   */
  eveningOf(town) {
    const occasion = this.occasionOf(town);
    if (!occasion) return null;
    const people = this.rt.state.people[town.id] ?? [], key = `${occasion.id}|${this.version}|${people.length}|${this.g.weather?.forced}`, kept = this.evenings.get(town.id);
    if (kept?.key === key) return kept.evening;
    const evening = this.buildEvening(town, occasion, people);
    this.evenings.set(town.id, {key, evening});
    return evening;
  }

  /**
   * Query. A guest's walk from their doorstep at the start of the evening to their spot: the waypoints after the start, the seconds it takes, and where along it (blocks) a performer picks up their instrument.
   * @param {(x: number, z: number) => boolean} open @param {number[]} start - [x, z] @param {{spot: number[], route?: number[][]}} dest @param {number[]|null} via - [x, z] a place to call at first (the instrument's post)
   * @param {number} pace - the walker's pace (paceOf) @returns {{path: number[][], seconds: number, viaAt: number|null}}
   */
  walkTo(open, start, dest, via, pace) {
    const leg1 = via ? findPath(open, start, via) ?? [via] : [], from2 = via ?? start, leg2 = routeBetween(open, {spot: from2}, dest), path = [...leg1, ...leg2];
    const lengthOf = (from, pts) => pts.reduce((sum, p, i) => sum + Math.hypot(p[0] - (i ? pts[i - 1][0] : from[0]), p[1] - (i ? pts[i - 1][1] : from[1])), 0);
    return {path, seconds: lengthOf(start, path) / (WALK_SPEED * pace), viaAt: via ? lengthOf(start, leg1) : null};
  }

  /**
   * Query. Builds the evening of an occasion (see eveningOf): who goes, the ground they stand on (outdoors, clear of roofs; the hall's floor when it rains at the start; a ring round a grave), each guest's walk and
   * arrival, the performer's song and instrument, and the program of gathering.js from those arrivals. Every guest sets off from their doorstep when the evening leg begins (after supper) plus their own delay.
   * SEMANTIC BINDING: festival-evening (the set-off time is EVENING_LEG.from + the entry's delay: the same two numbers inOccasion walks with)
   */
  buildEvening(town, occasion, people) {
    const daySeconds = this.g.ages.daySeconds, from = occasionTime(EVENING_LEG.from), open = this.openOf(town), {site} = occasion, hall = lotsOf(town, "venue")[0];
    const fields = this.rt.weatherAt?.(town, Math.floor(this.rt.clock) + clockFractionOf(EVENING_LEG.from)), wet = !!fields && !!wetKind(fields);
    const indoors = wet && site.kind === "hall", floor = indoors ? venueFloor(hall) : null;
    const performers = hall && site.kind !== "grave" ? people.filter(p => p.performer && !p.away).sort((a, b) => a.id - b.id) : [], lead = performers[0] ?? null;
    const goers = people.filter(p => !p.away && (p.id === lead?.id || attends(p, occasion)));
    const entries = new Map(goers.map(p => [p.id, this.entry(p, town)])), starts = new Map(goers.map(p => [p.id, this.whereAt(entries.get(p.id), EVENING_LEG.from).spot]));
    const crowdIds = goers.filter(p => p.id !== lead?.id).sort((a, b) => Math.hypot(...[0, 1].map(i => starts.get(a.id)[i] - (site.stage ?? site.spot)[i])) - Math.hypot(...[0, 1].map(i => starts.get(b.id)[i] - (site.stage ?? site.spot)[i])) || a.id - b.id).map(p => p.id);
    const ground = indoors || site.kind === "grave" ? null : this.groundOf(town, occasion, open, crowdIds, people), stage = indoors ? floor.at(-1).spot : ground?.stage ?? site.stage ?? null, facing = ground?.facing ?? null, note = indoors ? "It rains, so the town gathers under the hall's roof and there are no fireworks." : site.kind === "grave" ? "The town stands round the newest grave to bury its dead." : ground?.why ?? null;
    let spotOf; // guest id -> {spot, route?}
    if (site.kind === "grave") spotOf = id => ({spot: nearestOpen(open, ringAround(site.spot, id, occasion.id))});
    else if (indoors) { const slots = new Map(crowdIds.map((id, i) => [id, floor[Math.min(i, floor.length - 1)]])); spotOf = id => slots.get(id) ?? floor.at(-1); }
    else spotOf = id => ({spot: ground.spots.get(id)});
    const lit = lead ? songFor(lead.id, "tavern", EVENING_LEG.from) : null, song = occasion.kind === "funeral" ? null : lit;
    const guests = new Map();
    for (const p of goers) {
      const e = entries.get(p.id), start = starts.get(p.id), isLead = p.id === lead?.id, dest = isLead ? (indoors ? floor.at(-1) : {spot: nearestOpen(open, stage)}) : spotOf(p.id);
      const post = isLead && song?.tool && e.places.homeLot ? lotPlacesOf(e.places.homeLot).tool : null, out = post && FACING[e.places.homeLot.face], via = post ? [post.x + out[0], post.z + out[1]] : null; // the instrument hangs at the house's tool post by the door
      const walk = this.walkTo(open, start, dest, via, paceOf(p)), leaveAt = from + e.delay / daySeconds;
      guests.set(p.id, {start, dest, path: walk.path, viaAt: walk.viaAt, prop: post ? song.tool : null, leaveAt, arrive: leaveAt + walk.seconds / daySeconds, pace: paceOf(p), lead: isLead});
    }
    const program = programOf({kind: occasion.kind, from, daySeconds, arrivals: [...guests.values()].map(g => g.arrive), performer: lead ? guests.get(lead.id).arrive : null, song, shells: occasion.shells ?? 0, dry: !wet});
    const spots = crowdIds.map(id => guests.get(id).dest.spot), middle = spots.length ? [0, 1].map(i => spots.reduce((sum, s) => sum + s[i], 0) / spots.length) : stage ?? site.spot;
    const launch = occasion.kind === "festival" && !indoors && stage ? launchSpot({open, clear: this.clearOf(town), stage, facing, spots, salt: occasion.id}) : null;
    return {occasion, program, guests, stage: stage ?? site.spot, facing, middle, launch, song, lead: lead?.id ?? null, indoors, hall, note, ground: ground && {name: ground.name, reach: ground.reach}};
  }

  /**
   * Query. The test "no roof over this point" of a town (gathering.js roofFree): its buildings' eaves and the awnings of the market stalls (paint.js paintStall: over the counter, the seller's row and the customer's row).
   * @param {object} town @returns {(x: number, z: number) => boolean}
   */
  clearOf(town) {
    const awnings = squareSpots(town, Object.keys(town.stock)).stalls.flatMap(st => { const [[, cz]] = st.counter, behind = st.stand[0][1], toward = Math.sign(behind - cz); return st.counter.flatMap(([x]) => [cz - toward, cz, behind].map(z => [x, z])); });
    return roofFree(town.lots, awnings);
  }

  /**
   * Query. Where an occasion's crowd gathers outdoors: the first of the hall's (or the couple's house's) forecourt and the market square with room for everyone (gathering.js pickGround: every guest within
   * WIDE_REACH of the stage, nobody in a lane or under a roof, a body's room round each guest, friends and couples side by side), preferring the one a real light stands at (the square's fire and lamps, a
   * tavern veranda's lanterns).
   * @param {object} town @param {{id: number, site: object}} occasion @param {(x: number, z: number) => boolean} open @param {number[]} crowdIds - guests but the singer, nearest the stage first @param {object[]} people
   * @returns {{name: string, stage: number[], facing: number[]|null, spots: Map<number, number[]>, reach: number, why: string}}
   */
  groundOf(town, occasion, open, crowdIds, people) {
    const {site} = occasion, clear = this.clearOf(town), byId = new Map(people.map(p => [p.id, p])), units = pairUnits(crowdIds, id => callsOf(byId.get(id)).map(([m]) => m));
    const sq = squareSpots(town, Object.keys(town.stock)), lights = [sq.fire, ...sq.lamps].map(([x, z]) => [x + 0.5, z + 0.5]), hall = lotsOf(town, "venue")[0];
    const veranda = lot => lot?.kind === "venue:tavern" ? [outsideDoor(lot)] : []; // a tavern's veranda hangs a lantern either side of its door (buildings.js veranda)
    const litAt = (stage, extra) => [...lights, ...extra].some(([x, z]) => Math.hypot(x - stage[0], z - stage[1]) <= LIGHT_REACH);
    const candidates = [];
    if (site.kind === "hall" || site.kind === "house") candidates.push({name: site.kind === "hall" ? "the hall's forecourt" : "the couple's door", stage: site.stage, facing: site.facing, lit: litAt(site.stage, site.kind === "hall" ? veranda(hall) : [])});
    const square = site.square ?? {stage: site.stage, facing: null};
    candidates.push({name: "the market square", stage: square.stage, facing: null, lit: litAt(square.stage, [])});
    const around = [town.cx + 0.5, town.cz + 0.5], field = bestField({open, clear, around, units, salt: occasion.id, lights}); // the square is lined with stalls: the best open ground beside them
    if (field) { const dx = field.stage[0] - around[0], dz = field.stage[1] - around[1], side = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? "east" : "west") : dz > 0 ? "south" : "north"; candidates.push({name: `the open ground ${side} of the market square`, stage: field.stage, facing: null, lit: field.lit}); }
    return pickGround(candidates.map(c => ({...c, open, clear})), units, occasion.id);
  }

  /**
   * Query. A guest's place in the evening of their town's occasion, or null when the ordinary day has them (they do not go, or the evening has not begun for them: it begins when they set off). A pure function
   * of the program, the guest's walk and the time: they walk to their spot, stand there and (by the phase of gathering.js) wait, dance while the song is heard near them, look up at the shells, then walk home.
   * @param {object} e - entry @param {number} tod @returns {object|null} placeAt result, with `act`/`actT`/`target`/`song` where the phase gives them
   */
  inOccasion(e, tod) {
    const t = occasionTime(tod);
    if (t < occasionTime(EVENING_LEG.from)) return null; // before the evening leg: supper, the ordinary day
    const evening = this.eveningOf(e.town), g = evening?.guests.get(e.person.id);
    if (!g) return null;
    const {program, occasion} = evening, daySeconds = this.g.ages.daySeconds, setOff = (t - g.leaveAt) * daySeconds;
    if (setOff <= 0) return null; // still at their door: the ordinary day has them there
    const away = (t - program.leave - (g.leaveAt - program.from)) * daySeconds; // seconds since they set off for home
    const there = {spot: g.dest.spot, hidden: false, doing: OCCASION_DOING[occasion.kind], route: g.dest.route, target: evening.stage};
    if (away > 0) { // home again: the walk back to where the day has them when the others leave (one fixed time: the path is cached, so it must not depend on when it is first asked for) (the instrument goes back with its owner)
      const back = this.walkPlace(e, `home${occasion.id}`, there, this.whereAt(e, program.leave % 1), away, true);
      return back && (g.prop ? {...back, carry: {prop: g.prop, count: 1}} : back);
    }
    const blocks = setOff * WALK_SPEED * g.pace, walked = walkAlong(g.start, g.path, blocks); // blocks = how far along their walk they are
    const carry = g.prop && (g.viaAt === null || blocks >= g.viaAt) ? {prop: g.prop, count: 1} : null;
    if (!walked.done) { const side = (hash01(e.person.id, 71) - 0.5) * LANE_WIDTH; return {x: walked.x - walked.dz * side, z: walked.z + walked.dx * side, dx: walked.dx, dz: walked.dz, moving: true, hidden: false, doing: "is walking", lift: 0, carry}; }
    const phase = phaseAt(program, t), dist = Math.hypot(walked.x - evening.stage[0], walked.z - evening.stage[1]);
    const watching = phase === "watch" && evening.launch, face = watching ? evening.launch : g.lead ? evening.middle : evening.stage; // the singer faces the crowd
    const base = {x: walked.x, z: walked.z, dx: face[0] - walked.x, dz: face[1] - walked.z, moving: false, hidden: false, lift: 0, exact: true, carry, target: face, note: evening.note};
    if (g.lead && phase === "song") return {...base, doing: PLAYS_DOING, song: {row: evening.song, seconds: (t - program.songFrom) * daySeconds}};
    if (g.lead) return {...base, doing: OCCASION_DOING[occasion.kind]};
    if (dances(phase, dist)) return {...base, doing: DANCING_DOING, act: "dance", actT: (t - program.songFrom) * daySeconds + hash01(e.person.id, DANCE_PHASE_SALT) * DANCE_PHASE_SPREAD};
    if (watching) return {...base, doing: WATCHING_DOING, act: "watch_sky", actT: (t - program.watchFrom) * daySeconds};
    return {...base, doing: OCCASION_DOING[occasion.kind]};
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
    const pe = this.entries.get(parent.id), p = this.placeAt(pe ?? this.entry(parent, e.town), tod, alarm), len = Math.hypot(p.dx, p.dz) || 1;
    // the parent's own act, goods, round and rig plan are the parent's (a baby posed on the farm plan failed "no hold of a sheaf (two_hands) is within reach of this body": tests/frontier_babyrig.mjs): a baby only lies in the arms (it must not repeat the parent's swing on top of them)
    return {...p, x: p.x + p.dx / len * CARRY_REACH, z: p.z + p.dz / len * CARRY_REACH, moving: false, doing: "is carried", lift: (p.lift || CARRY_LIFT), parent: parent.name, act: undefined, actT: undefined, carry: null, laps: 0, round: false, farm: null, rig: null, carrier: pe?.mob ? {body: pe.mob.body, reach: CARRY_REACH} : null}; // carrier: the parent's own body, when it has one: the baby's body rides it (bodies.js ride)
  }

  /** Query. The alarm a town is in now (schedule.js alarmOf, from the sim's events and the one clock), or null. */
  alarmOf(town) {
    const snap = this.rt.state?.snap;
    return snap ? alarmOf(town, this.rt.events, this.rt.clock, eventBaseDay(snap.daysPerYear)) ?? this.weatherAlarm(town) : null; // the sim's own alarms first, then the weather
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
    const there = {...post, spot: post.hidden || post.route ? post.spot : snapOpen(post.spot)}, flee = alarm.kind === "zombies" && post.hidden, secs = d => d * this.g.ages.daySeconds - (flee ? e.delay * PANIC_DELAY_SHARE : e.delay);
    if (e.alarmId !== alarm.id) { for (const k of [...e.paths.keys()]) if (/^(alarm|back)/.test(k)) e.paths.delete(k); e.alarmId = alarm.id; } // paths of an earlier alarm are not this one's
    if (alarmOn(alarm)) return this.walkPlace(e, `alarm${alarm.id}`, from, there, secs(responseSince(alarm)) * (flee ? FLEE_PACE : 1), undefined, flee);
    return this.walkPlace(e, `back${alarm.id}`, there, this.whereAt(e, tod), secs(backSince(alarm)), true);
  }

  /** Query. Whether a resident calls on kin or a friend this evening (schedule.js visitsOn, from the sim day). @param {object} e - entry @returns {boolean} */
  visits(e) { return visitsOn(e.person, this.rt.state.snap.day); }

  /** Query. The place (whereIn result, settled) a resident's day has them at a time of day. */
  whereAt(e, tod) {
    return this.whereLeg(e, LEGS.indexOf(legAt(ownTime(e.person, tod))));
  }

  /**
   * Query. The place of a leg of a resident's day (whereIn, settled), except that a far worker with a pack today (packDay) stays out: they keep working through the market leg and the lunch leg is the picnic
   * at their workplace (meals/pack.js). Nobody is brought home to eat at midday if their walk would eat the break.
   * @param {object} e - entry @param {number} idx - LEGS index @param {object} [town] - the live plan's town (settle: never the one a stale entry remembers; default: the entry's own, right for the caller's own entry) @returns {object} place (whereIn shape; `picnic: true` for the picnic)
   */
  whereLeg(e, idx, town = e.town) {
    const day = this.rt.state.snap.day, at = i => { const name = this.emergent.legName(e, LEGS[i].name); return this.settle(town, e.person, whereIn(e.places, name, e.person.away, this.visits(e), dayCtx(day, LEGS[i])), name); }; // the clock's walk home after dark is not part of an emergent day (emergent.js legName)
    const pk = idx === MARKET_LEG || idx === LUNCH_LEG ? this.packDay(e) : null;
    if (!pk) return at(idx);
    return idx === MARKET_LEG ? at(MORNING_LEG) : {spot: pk.put.at, hidden: false, doing: MEAL_KINDS.picnic.doing, meal: true, picnic: true};
  }

  /** Query. A resident's leg, the one before, and the places of both (whereLeg). @returns {{leg: object, prev: object, was: object, now: object}} */
  legPlaces(e, idx) {
    const prevIdx = (idx + LEGS.length - 1) % LEGS.length;
    return {leg: LEGS[idx], prev: LEGS[prevIdx], now: this.whereLeg(e, idx), was: this.whereLeg(e, prevIdx)};
  }

  /**
   * Query. Whether a resident's work is so far from their house that the walk home and back takes longer than the meal itself (soloMealSeconds); they then stay out through midday and eat out of a pack (packDay). Not approved by owner: the rule is mine, from "the road must not cost more than the table gives".  Kept on the entry.
   * @param {object} e - entry @returns {boolean}
   */
  isFar(e) {
    if (e.far !== undefined) return e.far;
    const work = whereIn(e.places, LEGS[MORNING_LEG].name, false), site = e.places.homeLot && work.doing === "works" ? homeSite(e.places.homeLot) : null; // far means they work, so a child at play or a reader is never far
    e.far = !!site && 2 * walkSeconds(pathHome(this.openOf(e.town), work, site.out)) / paceOf(e.person) > soloMealSeconds();
    return e.far;
  }

  /**
   * Query. What a resident's house gives them at meals today: the house, its site, the household that sits at its table, their seat and the dish the town can serve them. Kept for the sim day.
   * @param {object} e - entry @returns {{lot: object|null, site: object|null, dish: string|null, members: object[], rank: number, hasSeat: boolean, seated: number}}
   */
  homeFacts(e) {
    const day = this.rt.state.snap.day, key = "mealfactsd" + day;
    if (e.paths.has(key)) return e.paths.get(key);
    const lot = e.places.homeLot, site = lot ? homeSite(lot) : null, dish = dishFor(e.person, e.town.stock);
    const members = (lot ? this.householdsOf(e.town).get(lot) ?? [] : []).filter(p => !p.away && classOf(p.age).name !== "baby").sort((a, b) => a.id - b.id); // the table seats everyone at home but a baby (carried)
    const rank = members.findIndex(p => p.id === e.person.id), seated = site ? Math.min(members.length, site.seats.length) : 0;
    const facts = {lot, site, dish, members, rank, seated, hasSeat: rank >= 0 && rank < seated};
    e.paths.set(key, facts);
    return facts;
  }

  /** Query. The entry of another resident as it is (entry() would remake a stale one and drop its creature in the middle of the update pass). */
  entryOf(person, town) { return this.entries.get(person.id) ?? this.entry(person, town); }

  /**
   * Query. A resident's midday pack today, or null: it exists only when their work is far (isFar), their house has a seat for them and the town has food in store to put in it. The workmates of one workshop who
   * have a pack sit in a ring on open ground by the workshop's tool post (meals/pack.js ringSlots); in rain, the workers of a roofed workshop sit in a row inside it. Kept for the sim day.
   * @param {object} e - entry @returns {{kind: string, dish: string, dry: object, roof: object|null, put: object, wet: boolean}|null} dry: where the pack is set down in the morning; put: where the empty one is left
   */
  packDay(e) {
    const shift = ownTime(e.person, 0), td = Math.floor(START_TIME + this.rt.clock + shift), key = `packd${td}s${this.rt.state.snap.day}`; // the pack's day runs from midnight to midnight of their own time (breakfast to sleep), not from the sim's day change, which falls in the middle of breakfast; it is planned from the sim's stock, so a new sim day plans it again
    if (e.paths.has(key)) return e.paths.get(key);
    for (const k of [...e.paths.keys()]) if (k.startsWith("packd") && k !== key) e.paths.delete(k);
    let pack = null;
    const lot = e.places.workLot, eligible = (p, ep) => !p.away && this.isFar(ep) && this.homeFacts(ep).hasSeat && !!this.homeFacts(ep).dish;
    if (lot && eligible(e.person, e)) {
      const peers = this.rt.state.people[e.town.id].filter(p => p.id !== e.person.id ? this.entryOf(p, e.town).places.workLot === lot && eligible(p, this.entryOf(p, e.town)) : true).sort((a, b) => a.id - b.id), mine = peers.findIndex(p => p.id === e.person.id);
      const {door, out} = doorOf(lot), tool = lotPlacesOf(lot, e.person.job).tool, free = this.openOf(e.town), away = [out[0] - door[0], out[1] - door[1]], face = away.map(v => -v);
      const anchor = whereIn(this.entryOf(peers[0], e.town).places, LEGS[MORNING_LEG].name, false), spot = anchor.round && !anchor.route ? anchor.spot : null; // work out in the landscape (the shore): the workmates sit where the work is, not at the shed
      let dry = null;
      for (const c of ringCentres(spot, [tool.x, tool.z], away, RING_CENTRES)) { dry = ringSlots(c, peers.length, free)?.[mine] ?? null; if (dry) break; }
      if (dry) {
        const wet = !!this.rt.weatherAt && !!wetKind(this.rt.weatherAt(e.town, td - START_TIME - shift + LEGS[LUNCH_LEG].from));
        const route = doorRoute(lot, [0, 0]).slice(0, 3), inside = route[2], deeper = inside.map((v, k) => v + (inside[k] - (door[k] + 0.5))), room = wet ? roomSlots([inside, deeper], peers.length, face.map(v => -v))[mine] : null;
        const roof = room ? {...room, via: route} : null, dish = this.homeFacts(e).dish;
        pack = {kind: packKindOf(e.person, dish), dish, dry, roof, put: roof ?? dry, wet};
      }
    }
    e.paths.set(key, pack);
    return pack;
  }

  /**
   * Query. Where a resident is `seconds` into a walk from one place to another (paths cached per `key`): on the way, or at the destination.
   * @returns {object} placeAt result @param {object} e @param {string} key @param {object} was @param {object} now @param {number} seconds @param {object} [after] - what to give once they have arrived (default: the place's own look)
   * @param {boolean} [panic] - they run with their arms up (the "flee" act) while they are on the way
   */
  walkPlace(e, key, was, now, seconds, after, panic = false) {
    if (seconds <= 0) return {x: was.spot[0], z: was.spot[1], dx: 0, dz: 1, moving: false, hidden: was.hidden, doing: was.doing, lift: liftOf(was)};
    if (!e.paths.has(key)) e.paths.set(key, routeBetween(this.openOf(e.town), was, now));
    const w = walkAlong(was.spot, e.paths.get(key), seconds * WALK_SPEED * paceOf(e.person));
    if (!w.done) return {x: w.x - w.dz * (hash01(e.person.id, 71) - 0.5) * LANE_WIDTH, z: w.z + w.dx * (hash01(e.person.id, 71) - 0.5) * LANE_WIDTH, dx: w.dx, dz: w.dz, moving: true, hidden: false, doing: panic ? "runs from the dead" : "is walking", lift: 0, ...(panic ? {act: "flee", actT: seconds} : {})};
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
    return {prop: was.round.carryOut, count: lapsAt(tl, Math.max(0, ends))};
  }

  /**
   * Query. What a farmer's day needs to be planned (farmround.js byDay): the seconds each of their working stretches has (the morning's walk from the door and a pack's set-down are not work time; with a pack the work
   * leg and the market leg are one stretch, as the clock reads them), where each begins.
   * @param {object} e - entry @param {object|null} pk - the pack of the day, if any @returns {{budgets: number[], froms: Array<number[]|undefined>}} stretches: work, market, afternoon
   */
  farmDay(e, pk) {
    const m = pk ? this.morningRun(e) : null, seconds = i => this.legSeconds(i) - e.delay;
    const morning = m ? this.legSeconds(MORNING_LEG) + this.legSeconds(MARKET_LEG) - m.delay - m.total : seconds(MORNING_LEG);
    return {budgets: [morning, m ? 0 : seconds(MARKET_LEG), seconds(AFTERNOON_LEG)], froms: [pk ? pk.dry.at : this.whereLeg(e, 0).spot, undefined, this.whereLeg(e, LUNCH_LEG).spot]};
  }

  /** Query. The cached timeline (rounds.js) of a worker's round in a working stretch: it starts from where they were in the stretch before. */
  roundTimelineOf(e, idx, was, from = null) {
    // The round of the place he is on: the town grew or shrank under a day under way and his places were made again (entry(): crowd changed), a farmer's new places may hold no round, and his stretch goes on with the one it began with (Dunfell, page v9 sim, day 5: TypeError reading null.byDay).
    const rounds = was.round ?? e.places.workRound, day = this.rt.state.snap.day, pk = idx === MORNING_LEG || idx === MARKET_LEG ? this.packDay(e) : null, key = "round" + idx + (from ? "e" : "") + (pk ? "pk" : "") + (rounds.byDay ? "d" + day : ""); // a round with byDay (a farmer's) is the work of that sim day
    if (rounds.byDay) for (const k of [...e.paths.keys()]) if (k.startsWith("round") && /d\d+$/.test(k) && !k.endsWith("d" + day)) e.paths.delete(k); // the days before are over
    if (!e.paths.has(key)) {
      const before = from ? {spot: from} : pk ? {spot: pk.dry.at} : this.whereLeg(e, (idx + LEGS.length - 1) % LEGS.length), open = this.openOf(e.town); // a worker with a pack begins the morning's round where they set it down
      const parts = rounds.byDay ? rounds.byDay(day, this.farmDay(e, pk)) : rounds, part = idx === MORNING_LEG || idx === MARKET_LEG ? (parts.market && !pk && idx === MARKET_LEG ? "market" : "morning") : "afternoon"; // the market leg carries on the morning work (a worker without a stall does not go home between); a farmer's market leg takes on the tasks the morning had no time for
      const round = parts[part], timeline = roundTimeline(round, before.spot, (a, b) => findPath(open, a, b) ?? [b], ROUND_WALK_SPEED);
      if (rounds.byDay) timeline.plan = {...planOfTimeline(timeline), who: round.who, base: round.base, day}; // a farmer's stretch is one plan of the rig (farmplans.js)
      e.paths.set(key, timeline);
    }
    return e.paths.get(key);
  }

  /**
   * Query. Where a worker on a round is `elapsed` seconds into a working stretch: walking, or doing an act (rounds.js roundAt), with what they carry and the laps they have done.
   * @returns {object} placeAt result with `act`, `actT` (seconds into the act), `carry` ({prop, count}|null) and `round` (true)
   */
  roundPlace(e, idx, now, elapsed, left, from = null) {
    const timeline = this.roundTimelineOf(e, idx, now, from), r = roundAt(timeline, elapsed, left);
    const carry = r.carry ? {prop: r.carry, count: r.laps} : null;
    const rig = timeline.plan ? {plan: timeline.plan, t: elapsed, act: r.act ?? "farm", mode: "farm"} : r.rig ?? null; // needs and climb: what the body layer checks each frame (bodies.js): the ladder of a miner, the ground a tool or a thing stands on
    return {needs: r.needs, climb: r.climb, x: r.x, z: r.z, dx: r.dx, dz: r.dz, moving: r.moving, hidden: false, doing: r.moving ? "is walking" : r.doing ?? "works", lift: r.lift ?? 0, act: r.act, actT: r.t, carry, laps: r.laps, round: true, rig,
      farm: now.round.byDay ? {key: `${this.rt.state.snap.day}|${idx}`, timeline, elapsed, step: r.step} : null}; // farm: what the field's work needs of this frame (farmfx.js progress)
  }

  /** Query. The people who live in each house of a town (by lot), from the sim's own homes (schedule.js homeOf); kept for the sim day, the plan and the town's size. @param {object} town @returns {Map<object, object[]>} lot -> people */
  householdsOf(town) {
    const people = this.rt.state.people[town.id], key = `${this.version}|${people.length}|${this.rt.state.snap.day}`, hit = this.homes.get(town.id);
    if (hit?.key === key) return hit.map;
    const houses = lotsOf(town, "house").filter(l => l.kind === "house"), map = new Map();
    for (const p of people) { const h = homeOf(houses, p, people); if (h) { if (!map.has(h.lot)) map.set(h.lot, []); map.get(h.lot).push(p); } }
    this.homes.set(town.id, {key, map});
    return map;
  }

  /**
   * Query. When housemates of ANOTHER shift (ownTime: the baker's day runs ahead) hold the larder stand during the meal of `e` in leg `idx`. A housemate who starts a meal earlier (by the clock, no wrap: so nobody waits on
   * someone who waits on them) is at the stand in his own plan; the later starter's takes and put-backs wait for it. Housemates of the same shift and leg are in one round (mealRound queues them) and are not listed.
   * @param {object} e - entry @param {number} idx - LEGS index of the meal leg @param {object} f - homeFacts of e
   * @returns {number[][]} [from, to] seconds from the start of e's meal
   */
  standBusy(e, idx, f) {
    const secs = this.g.ages.daySeconds, startOf = (p, m) => (LEGS[m].from - ownTime(p, 0) + 1) % 1, mine = startOf(e.person, idx), busy = [];
    for (const q of f.members) {
      if (q.id === e.person.id) continue;
      const eq = this.entryOf(q, e.town);
      LEGS.forEach((leg, m) => {
        const s = startOf(q, m);
        if (s > mine || (s === mine && (m === idx || q.id > e.person.id)) || !this.whereLeg(eq, m, e.town).meal) return;
        const plan = this.mealPlan(eq, m);
        if (plan?.site && plan.timeline) for (const [a, b] of standIntervals(plan.timeline)) busy.push([a + (s - mine) * secs, b + (s - mine) * secs]);
      });
    }
    return busy;
  }

  /**
   * Query. How a resident takes a meal in a leg (meals/choice.js), with the timeline of it: at the table of their house with the household (meals/script.js), or the picnic with the workmates when
   * their work keeps them out (packDay). No meal is cut to fit a window: a meal starts when the resident gets there and lasts as long as it lasts (`total`); the next leg waits for it (lagOf).
   * Kept for the sim day: it depends on the household, the town's food in store and where the resident was.
   * @param {object} e - entry @param {number} idx - LEGS index of the meal leg
   * @returns {{kind: string, doing: string, why: string, timeline: object|null, total: number, site: object|null, lot: object|null, seat: number, dish: string|null, delay: number, packKind: string|null}}
   */
  mealPlan(e, idx, from = null) {
    const day = this.rt.state.snap.day, key = `meal${from ? "e" : ""}${idx}d${day}`;
    for (const k of [...e.paths.keys()]) if (k.startsWith("meal") && !k.endsWith("d" + day)) e.paths.delete(k); // meals of the days before are over
    if (e.paths.has(key)) return e.paths.get(key);
    const {was: wasLeg, now} = this.legPlaces(e, idx), was = from ? {spot: from, hidden: false, doing: "is walking"} : wasLeg, f = this.homeFacts(e), pk = this.packDay(e), open = this.openOf(e.town), pathOf = (a, b) => findPath(open, a, b) ?? [b], prevIdx = (idx + LEGS.length - 1) % LEGS.length;
    const exit = was.route && idx !== 0 ? [...was.route.slice(0, -1)].reverse() : [], exitStep = exit.length ? [stepOf("exit", exit.at(-1), exit.at(-1), 0, {via: exit})] : []; // a worker comes out of their workshop first
    let timeline = null, delay = hash01(f.lot ? f.lot.x0 * 7 + f.lot.z0 : e.person.id, 9) * MAX_MEAL_DELAY;
    const meal = pk && {kind: "pack", dish: pk.dish, packKind: pk.kind};
    if (now.picnic) {
      const lot = e.places.workLot;
      delay = hash01(lot.x0 * 7 + lot.z0, 9) * MAX_MEAL_DELAY; // workmates sit down together
      timeline = roundTimeline({pre: [...exitStep, ...picnicSteps(pk, meal, bitesOf(e.person.id)).steps], loop: []}, was.spot, pathOf);
    } else if (f.site && f.dish && f.hasSeat) {
      const occupied = arrivalOrder(f.site).filter(i => i < f.seated), pool = f.members.filter(p => !this.isFar(this.entryOf(p, e.town)));
      const cook = pool.find(p => p.job === "baker") ?? pool.find(p => p.age >= KID_AGE) ?? pool[0] ?? f.members[0], cooked = f.members.some(p => COOKED.has(dishFor(p, e.town.stock)));
      const startOf = (p, seatIx) => { // how a member of the household starts the meal, the same for the person and the others: the arrival at the larder is worked out from this
        const ep = this.entryOf(p, e.town), own = p.id === e.person.id, w = own ? was : this.whereLeg(ep, prevIdx, e.town), pkp = idx === SUPPER_LEG && !(own && from) ? this.packDay(ep) : null; // a packer first picks the empty pack up from where it lies
        return {seatIx, cooks: p.id === cook.id, from: w.spot, fromBed: !!w.route && idx === 0, bedWay: w.route && idx === 0 ? w.route.slice(3, -1).reverse() : [], exit: w.route && idx !== 0 ? [...w.route.slice(0, -1)].reverse() : [],
          pack: pkp ? {before: [pickUpStep(pkp.put, {kind: "pack", dish: pkp.dish, packKind: pkp.kind})], carryIn: "pack_empty"} : idx === SUPPER_LEG && this.packDay(ep) ? {carryIn: "pack_empty"} : {}};
      };
      const arrivals = householdArrivals({site: f.site, cooked, pathOf, members: occupied.map(s => startOf(f.members[s], s))}); // the real arrivals: each member's own walk, so nobody's take falls into another's turn at the larder stand
      const larder = f.site.larder, anyPack = f.members.some(m => this.packDay(this.entryOf(m, e.town))), mine = !pk ? {} : idx === 0 ? {after: [takeStep(larder, meal)], carryOut: "pack"} : idx === SUPPER_LEG ? {...(from ? {} : {before: [pickUpStep(pk.put, meal)]}), carryIn: "pack_empty", atLarder: [putBackStep(larder, meal)]} : {};
      const pack = {...mine, ...(anyPack && idx === 0 ? {leaveGap: PACK_S.take} : {}), ...(anyPack && idx === SUPPER_LEG ? {takeGap: PACK_S.put_back} : {})}; // the household leaves the larder more slowly when someone takes a pack there, and takes more slowly when one puts a pack back
      const round = mealRound({site: f.site, seatIx: f.rank, order: occupied.indexOf(f.rank), cooks: cook.id === e.person.id, cooked, bites: bitesOf(e.person.id), people: occupied.length, arrivals, from: was.spot, fromBed: !!was.route && idx === 0, bedWay: was.route && idx === 0 ? was.route.slice(3, -1).reverse() : [], exit, end: now.spot, pathOf, pack, busy: this.standBusy(e, idx, f)});
      timeline = roundTimeline(round, was.spot, pathOf);
    }
    const total = timeline ? timeline.segs.reduce((t, s) => t + s.seconds, 0) : 0;
    const plan = {...mealKind({dish: now.picnic ? pk.dish : f.dish, hasHouse: !!f.lot || !!now.picnic, hasSeat: f.hasSeat || !!now.picnic, packed: !!now.picnic}), timeline, total, site: now.picnic ? null : f.site, lot: now.picnic ? null : f.lot, seat: f.rank, dish: now.picnic ? pk.dish : f.dish, delay, packKind: pk?.kind ?? null};
    e.paths.set(key, plan);
    return plan;
  }

  /**
   * Query. The meal of the leg before, when it is still going on at the start of this leg: {lag, plan, now, prevIdx}, or null. A meal is never hurried to fit its leg: whoever is still at it stays in it,
   * and their next leg starts when the meal ends (the walk to the workshop begins after the dishes are back).
   * @param {object} e - entry @param {number} idx - LEGS index of the leg that follows the meal @returns {{lag: number, plan: object, now: object, prevIdx: number}|null} lag = seconds into this leg the meal runs on
   */
  lagOf(e, idx) {
    const day = this.rt.state.snap.day, key = `meallag${idx}d${day}`;
    if (e.paths.has(key)) return e.paths.get(key);
    let lag = null, offset = 0;
    for (let k = 1; k < LEGS.length && !lag; k++) { // back to the nearest meal leg: its meal may run on through more than one leg
      const m = (idx - k + LEGS.length) % LEGS.length, now = this.whereLeg(e, m), plan = m === MORNING_LEG ? this.morningRun(e) : now.meal ? this.mealPlan(e, m) : null; // a morning with a pack runs like a meal
      offset += this.legSeconds(m);
      if (!plan) continue;
      const over = plan.timeline ? plan.delay + plan.total - offset : 0;
      lag = over > 0 ? {lag: over, plan, now, prevIdx: m, offset} : {lag: 0};
    }
    lag = lag?.lag > 0 ? lag : null;
    e.paths.set(key, lag);
    return lag;
  }

  /** Query. Seconds a leg lasts. @param {number} idx - LEGS index @returns {number} */
  legSeconds(idx) { return (LEGS[idx].to - LEGS[idx].from) * this.g.ages.daySeconds; }

  /**
   * Query. The walk of a worker with a pack from the door of their house to the pack's place at work, and setting it down: what their morning starts with. It may run on past the end of the morning leg (a far
   * walk is long): then they are still at it in the next one (lagOf). Kept on the pack record for the pack's day.
   * @param {object} e - entry @returns {{timeline: object, total: number, setEnd: number, slot: object, lot: null, site: null, dish: string, packKind: string, seat: number, delay: number, doing: string}|null} delay = seconds into the morning leg it starts
   */
  morningRun(e) {
    const pk = this.packDay(e);
    if (!pk) return null;
    if (!pk.morning) {
      const open = this.openOf(e.town), timeline = roundTimeline({pre: setDownSteps(pk.dry, {kind: "pack", dish: pk.dish, packKind: pk.kind}), loop: []}, this.whereLeg(e, 0).spot, (a, b) => findPath(open, a, b) ?? [b]);
      pk.morning = {timeline, total: timeline.segs.reduce((t, s) => t + s.seconds, 0), setEnd: secondsToEnd(timeline.segs, "set_pack"), slot: pk.dry, lot: null, site: null, dish: pk.dish, packKind: pk.kind, seat: 0, delay: Math.max(e.delay, this.lagOf(e, MORNING_LEG)?.lag ?? 0), doing: "is walking"};
    }
    return pk.morning;
  }

  /**
   * Query. Where a resident is `elapsed` seconds into a timeline of a meal or of the pack's walk: walking, or at a step (meals/script.js, meals/pack.js), with the record the figure and the dish or pack
   * follow (mealfx.js, packfx.js).
   * @param {object} plan - mealPlan or morningRun result @param {number} elapsed @param {object} now - the leg's place @returns {object} placeAt result with `meal`, `act` (stir) and `exact` (indoors: nobody pushes them)
   */
  planPlace(plan, elapsed, now, e) {
    const r = roundAt(plan.timeline, elapsed), over = plan.kind === "picnic" && elapsed >= plan.total; // the picnic is over: the pack lies on the ground, the hands are empty, and the workmates rest until the leg ends
    if (over) return {x: r.x, z: r.z, dx: r.dx, dz: r.dz, moving: false, hidden: false, doing: MEAL_KINDS.picnic.after, lift: 0, exact: false, act: null, actT: 0, meal: null};
    const step = r.step, phase = step ? step.meal?.phase ?? null : CARRY_PHASE[r.carry] ?? null;
    const isPack = step?.meal?.kind === "pack" || /pack/.test(phase ?? ""); // leave_pack and the carries are the pack's, whatever record they come in
    const meal = phase ? {...(step?.meal ?? {seat: plan.seat}), phase, dur: step?.dur ?? 0, lot: plan.lot, dish: plan.dish, ...(isPack ? {kind: "pack", packKind: plan.packKind} : {})} : null;
    const side = r.moving && !plan.site?.contains(r.x, r.z) ? (hash01(e.person.id, 71) - 0.5) * LANE_WIDTH : 0; // out of doors each walks a little to one side of the path, like every other walker
    return {x: r.x - r.dz * side, z: r.z + r.dx * side, dx: r.dx, dz: r.dz, moving: r.moving, hidden: false, doing: standingWord(plan.doing ?? now.doing, r.moving, step?.meal?.phase), lift: 0, exact: !!plan.site?.contains(r.x, r.z), act: step?.act === "stir" ? "stir" : null, actT: r.t, meal};
  }

  /**
   * Query. Where a resident's pack lies on the ground at a time of day, or null when it is in the larder or in a hand (then the figure draws it): {slot, full}. Read from the pack's plan and the time alone,
   * so a jump in time leaves it where it lies: full by the workshop from the morning's set-down to the picnic, empty from the picnic to the supper pick-up.
   * @param {object} e - entry @param {number} tod @returns {{slot: object, full: boolean}|null}
   */
  packOnGround(e, tod) {
    const emergent = this.emergent.packOnGround(e); // undefined: not an emergent day (the clock says); null or a place: the runner's state says
    if (emergent !== undefined) return emergent;
    const pk = this.isFar(e) ? this.packDay(e) : null;
    if (!pk) return null;
    tod = ownTime(e.person, tod);
    let idx = LEGS.indexOf(legAt(tod)), raw = ((tod < LEGS[0].from ? tod + 1 : tod) - LEGS[idx].from) * this.g.ages.daySeconds;
    const held = this.lagOf(e, idx), lying = (slot, full) => ({slot, full}), startOf = plan => plan.delay + secondsToEnd(plan.timeline.segs, "pick_pack") - PACK_S.pick_up; // seconds into its leg the crouch for the pack begins
    if (held && raw < held.lag) { raw += held.offset; idx = held.prevIdx; }
    switch (idx) {
      case MORNING_LEG: { const m = this.morningRun(e); return raw - m.delay >= m.setEnd ? lying(pk.dry, true) : null; }
      case MARKET_LEG: return lying(pk.dry, true);
      case LUNCH_LEG: { const plan = this.mealPlan(e, LUNCH_LEG); return raw < startOf(plan) ? lying(pk.dry, true) : raw >= plan.delay + secondsToEnd(plan.timeline.segs, "put_pack") ? lying(pk.put, false) : null; }
      case LUNCH_LEG + 1: return lying(pk.put, false);
      case SUPPER_LEG: return raw < startOf(this.mealPlan(e, SUPPER_LEG)) ? lying(pk.put, false) : null;
      default: return null;
    }
  }

  /** Query. Where a resident is at a time of day by their ordinary day (no alarm). */
  placeNormal(e, tod) {
    const emergent = this.emergent.placeOf(e); // a day the body carries out, when switched on for this resident (day/emergent.js)
    if (emergent) return emergent;
    tod = ownTime(e.person, tod);
    const idx = LEGS.indexOf(legAt(tod)), prevIdx = (idx + LEGS.length - 1) % LEGS.length, {leg, prev, was: was0, now: now0} = this.legPlaces(e, idx);
    let now = now0, was = was0;
    const t = tod < LEGS[0].from ? tod + 1 : tod, raw = (t - leg.from) * this.g.ages.daySeconds, held = this.lagOf(e, idx);
    if (held && raw < held.lag) return this.planPlace(held.plan, held.offset + raw - held.plan.delay, held.now, e); // still at the meal of the leg before
    const evening = this.evening.place(e, idx, raw); // the evening at the house lot (evening.js): null when the sim's old ways of the evening hold
    if (evening) return evening;
    let elapsed = raw - Math.max(e.delay, held?.lag ?? 0);
    if (idx === AFTERNOON_LEG && !held) { const early = this.earlyBack(e); if (early > 0) elapsed = raw + early; } // the afternoon work began in the lunch leg when the meal was over
    const carry = this.carryOf(e, prevIdx, was); // a worker leaving a round takes their basket along
    const stand = () => ({x: was.spot[0], z: was.spot[1], dx: 0, dz: 1, moving: false, hidden: was.hidden, doing: was.doing, lift: liftOf(was), carry});
    if (now.meal) { // a meal hour: at the table of their house, the picnic at work, at the door, on the spot or hungry (meals/choice.js)
      const plan = this.mealPlan(e, idx), mealElapsed = raw - plan.delay;
      if (plan.timeline) {
        if (mealElapsed <= 0) return stand();
        const back = idx === LUNCH_LEG && mealElapsed >= plan.total ? this.backToWork(e, mealElapsed - plan.total, raw) : null; // the meal is over: the afternoon's work starts now, not when the leg ends
        return back ?? this.planPlace(plan, mealElapsed, now, e);
      }
      now = {...now, doing: plan.doing, meal: undefined, spot: plan.kind === "hand" && !was.route && !was.hidden ? was.spot : now.spot};
    }
    const morning = idx === MORNING_LEG || idx === MARKET_LEG ? this.morningRun(e) : null; // a worker with a pack sets it down at the workshop first, then goes on to the work from there
    if (morning) {
      const since = (idx === MORNING_LEG ? 0 : this.legSeconds(MORNING_LEG)) + raw - morning.delay; // seconds since their morning began (the next leg carries on from the one before)
      if (since <= 0) { const waiting = this.planPlace(morning, 0, now, e); return {...waiting, moving: false, doing: standingWord(waiting.doing, false, null)}; } // waiting to set off with the pack in the hand: the word says so (the plan's "is walking" was shown for the whole start delay)
      if (since < morning.total) return this.planPlace(morning, since, now, e);
      elapsed = since - morning.total; was = {spot: morning.slot.at, hidden: false, doing: "is walking"};
    } else if (elapsed <= 0) return stand();
    if (now.round) return this.roundPlace(e, idx, now, elapsed, this.legSeconds(idx) - raw); // the last argument: seconds the leg still has (the round winds up before it ends)
    return this.arrive(e, prev.name + ">" + leg.name + (morning ? "pk" : ""), was, now, elapsed);
  }

  /**
   * Query. Where a resident is `elapsed` seconds into the walk from one place of their day to the next: on the way (a little to one side of the path), or at the place, facing its work (paths cached per `key`).
   * @param {object} e - entry @param {string} key - cache key of the path @param {object} was @param {object} now @param {number} elapsed @returns {object} placeAt result
   */
  arrive(e, key, was, now, elapsed) {
    if (!e.paths.has(key)) e.paths.set(key, routeBetween(this.openOf(e.town), was, now));
    const w = walkAlong(was.spot, e.paths.get(key), elapsed * WALK_SPEED * paceOf(e.person));
    if (!w.done) { const side = (hash01(e.person.id, 71) - 0.5) * LANE_WIDTH; return {x: w.x - w.dz * side, z: w.z + w.dx * side, dx: w.dx, dz: w.dz, moving: true, hidden: false, doing: "is walking", lift: 0}; } // each walks a little to one side of the path
    const face = now.target ? {dx: now.target[0] - w.x, dz: now.target[1] - w.z} : faceOf(e, now, w); // at a work or reading spot they face the work; a sleeper lies on their back facing the door
    return {x: w.x, z: w.z, ...face, moving: false, hidden: now.hidden, doing: now.doing, lift: liftOf(now), orbit: now.orbit};
  }

  /**
   * Query. The seconds before the end of the lunch leg that a resident's midday meal is over (the dish or pack put away, and for the table the walk out to the door done), when their afternoon is work: they do not wait
   * for the leg to end, the afternoon starts when the meal does (so the work leg is entered that many seconds in). 0 when the meal runs to the end of the leg or past it, or the afternoon is not work.
   * @param {object} e - entry @returns {number}
   */
  earlyBack(e) {
    if (this.whereLeg(e, AFTERNOON_LEG).doing !== "works" || !this.whereLeg(e, LUNCH_LEG).meal) return 0;
    const plan = this.mealPlan(e, LUNCH_LEG);
    return plan.timeline ? Math.max(0, this.legSeconds(LUNCH_LEG) - plan.delay - plan.total) : 0;
  }

  /**
   * Query. Where a resident is `since` seconds after their midday meal ended, still inside the lunch leg: already on the way back to the work of the afternoon (the work round, or the walk to the place), or null
   * when their afternoon is not work (then they stay where the meal left them).
   * @param {object} e - entry @param {number} since @param {number} raw - seconds into the lunch leg @returns {object|null} placeAt result
   */
  backToWork(e, since, raw) {
    const now = this.whereLeg(e, AFTERNOON_LEG);
    if (now.doing !== "works") return null;
    if (now.round) return this.roundPlace(e, AFTERNOON_LEG, now, since, this.legSeconds(LUNCH_LEG) - raw + this.legSeconds(AFTERNOON_LEG));
    return this.arrive(e, LEGS[LUNCH_LEG].name + ">" + LEGS[AFTERNOON_LEG].name, this.whereLeg(e, LUNCH_LEG), now, since);
  }

  /**
   * Query. The y a resident's feet stand at over (x, z): one above the ground block of the lot, square or lane the cell lies in (paint.js standLevel).
   * @param {{town: {id: number}}} e - a resident entry @param {number} x @param {number} z @returns {number}
   */
  standY(e, x, z) { return standLevel(this.rt.plan.towns.find(t => t.id === e.town.id), this.rt.ground, x, z) + 1; }

  /**
   * Query. The y a new body's feet start at over (x, z): a level the world really has there (walk.js standLevels through stand.js standNear), nearest the plan's floor (standY), never inside the ground.
   * The plan's floor alone is not enough: a lot only the live plan has is levelled to the median natural height under it, and the land there was never built to that level. A cell in a lake keeps the plan's floor
   * (bodies swim there). Null when the world has no level to stand at the cell.
   * @param {object} e - entry @param {{x: number, z: number}} at @returns {number|null}
   * @example avatars.spawnY(entry, {x: 808.5, z: 447.5}) // 41 over flat ground whose top block is at y 40; null over a column the plan levels at 38 and the world raised to 42
   */
  spawnY(e, at) {
    const floorY = this.standY(e, at.x, at.z), world = this.g.world, stand = standNear(world, at.x, at.z, floorY, 0, this.openDoors); // radius 0: this cell only (the place was already moved to a stand by `standable`)
    if (stand) return stand.y;
    return swimsAt(world, Math.floor(at.x), Math.floor(at.z), floorY) ? floorY : null;
  }

  /** Command. Tells the town, once for each resident, that they have no body because the world has no place for their feet where the day puts them: a town-log line. Mutates `noBody` and `rt.events`. @param {object} e @param {{x: number, z: number}} at */
  tellNoBody(e, at) {
    if (this.noBody.has(e.person.id)) return;
    this.noBody.add(e.person.id);
    const round = v => Math.round(v * 10) / 10, snap = this.rt.state?.snap;
    this.rt.events.push({kind: "stuck", day: snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text: `${e.person.name} has no body: the world has no place to stand at ${round(at.x)},${round(at.z)} where the day puts them (the plan's floor there is not in the land), so they stay with the far side`, body: true, at: {spot: [round(at.x), round(at.z)]}});
  }

  /** Command. Gives an entry its creature, drawn at the resident's age (ages.js): the figure of the class's look, sized by the class, and remembered in `e.cls` so growing up draws it again. */
  show(e, where) {
    const p = e.person, mobs = this.g.mobs, cls = classOf(p.age), ages = [cls.look];
    const kept = this.kept.get(p.id), inside = e.indoors ? this.indoorCell(e) : null, at = startSpot(where, kept?.pass === this.pass ? kept : inside ? {x: inside[0], z: inside[1]} : where); // a carried child starts in its carrier's arms (bodies.js startSpot); made again in the same pass it was dropped in (the plan changed): where the body was; coming out of the house: just inside its door
    const feetY = at.y ?? this.spawnY(e, at);
    if (feetY === null) { this.tellNoBody(e, at); return; } // no place of the resident's is in the world: no body (they stay with the far side)
    e.indoors = false;
    const m = mobs.spawn("gnome", at.x, feetY, at.z, {home: [at.x, at.z], spawnKey: "frontier:" + p.id, ages, appearance: workerAppearance(p.job, p.id, ages)});
    m.puppet = true; m.job = null; m.health = HEALTH; m.gnomeName = p.name; m.frontier = {id: p.id, town: e.town.id};
    if (cls.scale !== 1) m.model.group.scale.setScalar(cls.scale); // motion.js applyScale leaves a scale that is not 1 to its owner
    e.mob = m; e.cls = cls.name;
  }

  /**
   * Command. Takes an entry's creature out of the world. While the update pass walks its list of shown residents the drop waits for the end of the pass (flushDrops): the pass lists a resident with a creature at its top, and every
   * later part of the pass (a day that asks another resident's place, a remade entry) may ask for a drop; a drop in the middle left the listed resident with no creature (page 2.3.x: 72 "listed as shown ... has no creature" at once, then a stop of the whole avatars pass).
   * Mutates `this.deferred` while a pass runs, else the entry and the world's creatures.
   * @param {object} e - the entry
   */
  drop(e) {
    if (this.passing) { this.deferred.push(e); return; }
    this.dropNow(e);
  }

  /** Command. The drops the pass waited for (drop), made now that the pass is over. Mutates the entries, `this.deferred`. */
  flushDrops() { for (const e of this.deferred.splice(0)) this.dropNow(e); }

  /** Command. Takes an entry's creature out of the world now (drop says when). Mutates the entry, the kept places, the world's creatures. @param {object} e */
  dropNow(e) {
    this.perf.stop(e);
    if (!e.mob) return;
    this.evening.release(e); // a lantern in the pack goes back to its crate (evening.js)
    if (!e.indoors) this.emergent.handOver(e); // the rest of the day goes to the aggregate (a resident gone in at their door keeps their day)
    const b = e.mob.body; this.kept.set(e.person.id, {x: b.x, y: b.y, z: b.z, pass: this.pass});
    this.g.mobs.remove(e.mob); e.mob = null; e.bd = null;
  }

  /**
   * Command. A resident's creature was drawn by something else (the builders' crew, crew.js) and is given back: when the avatar is made again at the next pass it stands where that body was, not
   * where the plan has it (nobody jumps). Mutates `this.kept`.
   * @param {number} personId @param {{x: number, y: number, z: number}} body
   */
  adopt(personId, body) { this.kept.set(personId, {x: body.x, y: body.y, z: body.z, pass: this.pass + 1}); }

  /** Query. Whether a resident's day can send them indoors by walking in: they have a house with a door (a person who is away on the road does not). @param {object} e @param {{doing: string}} where @returns {boolean} */
  canEnter(e, where) { return !!e.places.homeLot && where.doing !== "is away on the road"; }

  /**
   * Query. The cell two blocks inside the front door of a resident's house (past the door leaf), the centre [x, z]: where they stand when they have gone in and where they come out from.
   * @param {object} e - entry with a house @returns {number[]}
   */
  indoorCell(e) {
    const {door, out} = doorOf(e.places.homeLot), dx = door[0] - out[0], dz = door[1] - out[1];
    return [door[0] + dx * INSIDE_CELLS + 0.5, door[1] + dz * INSIDE_CELLS + 0.5];
  }

  /**
   * Query. The intent of a resident the day sends indoors: to the cell inside their door. Their body walks there through the door.
   * @param {object} e @param {object} w - placeAt result (hidden) @returns {object} placeAt-shaped result, not hidden, `entering`
   */
  intoHouse(e, w) {
    const [x, z] = this.indoorCell(e), {door, out} = doorOf(e.places.homeLot);
    return {...w, x, z, dx: door[0] - out[0], dz: door[1] - out[1], moving: true, hidden: false, lift: 0, entering: true};
  }

  /** Command. Removes every creature (leaving the world). */
  clear() { for (const e of this.entries.values()) this.drop(e); this.acts.dispose(); }

  /** Command. Picks which residents of the near towns get a creature, and removes the ones that left the circle. */
  select() {
    const rt = this.rt, b = this.g.player.body, tod = rt.timeOfDay(), live = new Set();
    this.pass++;
    for (const town of rt.plan.towns) {
      if (!townIsNear(b.x, b.z, town)) continue;
      for (const person of rt.state.people[town.id] ?? []) {
        const e = this.entry(person, town), where = this.placeAt(e, tod), d = Math.hypot(b.x - where.x, b.z - where.z);
        this.evening.sync(e, where);
        live.add(person.id);
        const crewHidden = rt.wayfarers.hides(person.id) || rt.roadcrews.hides(person.id) || rt.sitecrews.hides(person.id), hidden = where.hidden || crewHidden; // an escort or a household on the road is drawn there (wayfarers.js)
        const dBody = e.mob ? Math.hypot(b.x - e.mob.body.x, b.z - e.mob.body.z) : Infinity; // a body that has not caught up with the plan is drawn while it is near, wherever the plan has it (a body is never made to vanish in view: bodies.js)
        const walksIn = !!e.mob && !!where.hidden && !crewHidden && !e.indoors && this.canEnter(e, where) && Math.min(d, dBody) <= rangeOf(this.edgeBodies, HIDE_RADIUS); // the day sends them indoors: they walk in at the door and are gone behind it (update), not at once where they stand
        if (e.mob && ((hidden && !walksIn) || Math.min(d, dBody) > rangeOf(this.edgeBodies, HIDE_RADIUS) || !this.bodies.loaded(e.mob.body.x, e.mob.body.y, e.mob.body.z) || e.cls !== classOf(person.age).name)) this.drop(e); // a body whose column left the world's memory is given back to the plan (it is not set to a spot: bodies.js) // a resident who has grown into the next age class is drawn again at the new age
        else if (!e.mob && !hidden && d < rangeOf(this.edgeBodies, SHOW_RADIUS) && !this.emergent.heldNow(e) && this.bodies.loaded(where.x, this.standY(e, where.x, where.z), where.z)) this.show(e, where); // no body where the world has no column: a body there could not stand
      }
    }
    this.release(live);
  }

  /**
   * Command. The residents that are not in `live` (the pass saw no such person in a near town) go: a resident the sim logged dead keeps their body, which falls where it stands (deaths.js); any other leaves the circle (creature removed). Mutates the entries.
   * @param {Set<number>} live - ids of the people the pass saw
   */
  release(live) {
    for (const e of this.entries.values()) {
      if (live.has(e.person.id) || e.dying) continue;
      if (e.mob && this.deaths.diedIn(e.person.id)) this.deaths.begin(e); else this.drop(e);
    }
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

  /**
   * Command. Draws the midday packs that lie on the ground (packOnGround) within SHOW_RADIUS of the player: nothing a resident carries to work is ever missing from the world while it is not in a hand or the larder.
   * @param {number} tod - time of day
   */
  showPacks(tod) {
    const b = this.g.player.body, packs = this.acts.meals.packs;
    for (const e of this.entries.values()) {
      if (e.dying) continue;
      const lie = this.packOnGround(e, tod);
      if (!lie || Math.hypot(b.x - lie.slot.pack[0], b.z - lie.slot.pack[1]) > SHOW_RADIUS) continue;
      const [x, z] = lie.slot.pack, y = this.standY(e, x, z), pk = this.emergent.pkOf(e); // the pack of the day the pack lies in: an emergent day keeps the one it began with (packDay is asked again when the sim day turns, and may then have no dish: null)
      packs.draw(e.person.id, {kind: pk.kind, dish: pk.dish}, {at: [x, y, z], open: false, portion: lie.full ? 1 : 0, visible: true}, this.acts.lightAt(x, y, z), Math.atan2(-lie.slot.face[0], -lie.slot.face[1]));
    }
  }

  /** Command. One game step: selects now and then, and moves (from the clock's schedule) and animates (by `rt.animStep`) every shown resident. @param {number} dt real seconds */
  update(dt) {
    const rt = this.rt, game = rt.animStep(dt);
    this.acts.tick(game);
    this.deaths.update(game);
    this.selectT -= dt;
    if (this.selectT <= 0) { this.selectT = SELECT_EVERY; this.select(); }
    this.passing = true; // from here to the end of the pass nothing drops a listed resident's creature (drop)
    try { this.walkShown(dt, game); } finally { this.passing = false; this.flushDrops(); }
  }

  /**
   * Command. The pass over the shown residents of one update: their places, the day's words, the shows and every body's step. A resident whose step throws is reported loudly (named, once per cause) and the others go on.
   * @param {number} dt - real seconds @param {number} game - the animation step (rt.animStep)
   */
  walkShown(dt, game) {
    const rt = this.rt, tod = rt.timeOfDay(), p = this.g.player.body, shown = [];
    for (const e of this.entries.values()) {
      if (!e.mob || e.dying) continue; // a dying body is deaths.js's
      const w = e.chat ? {...e.chat, moving: false, doing: `is talking with ${e.chat.with.person.name}`} : this.placeAt(e, tod);
      this.evening.sync(e, w); shown.push({e, w});
    }
    for (const s of shown) if (s.e.goTo) s.w = goIntent(s.w, s.e.goTo); // asked to go somewhere (an errand, a task list): the request is the intent while it is set, BEFORE anything reads the day's meal, door or orbit (an errand has no meal frame)
    for (const s of shown) if (s.w.hidden && this.canEnter(s.e, s.w)) s.w = this.intoHouse(s.e, s.w); // the day sends them indoors (hidden): they walk in at the door (select keeps their creature until they are in)
    for (const s of shown) { // outdoor workers carry on in the rain: wet, so slower (activities.js reads e.wet)
      const wet = s.e.chat ? null : (this.alarmOf(s.e.town)?.weather ? this.alarmOf(s.e.town).wetKind : null);
      s.e.wet = !!wet && OUTDOOR_JOBS.has(s.e.person.job) && s.w.doing === "works";
      s.w = {...s.w, doing: wetDoing(s.w.doing, s.e.person.job, wet)};
    }
    for (const s of shown) if (s.w.orbit && !s.e.chat) s.w = {...s.w, ...kidOrbit(s.w.orbit, rt.clock * this.g.ages.daySeconds + hash01(s.e.person.id, 79)), moving: true}; // the chase runs round its circle
    for (const s of shown) if (s.w.meal) s.w = this.acts.meals.frameOf(s.e, s.w, this.standY(s.e, s.w.x, s.w.z)); // a meal at the table: the pose, the lift onto the seat and the dish (mealfx.js)
    const apart = separate(shown.map(s => s.w)); // nobody's body overlaps another's: whoever walks steps aside
    shown.forEach((s, i) => { if (!s.w.scene) s.w = {...s.w, x: apart[i][0], z: apart[i][1]}; }); // a scene's actors stand where the scene puts them (the contact is measured there)
    this.showPacks(tod); // the packs that lie on the ground (a figure that holds one draws it after this, over it)
    this.sky.update(tod, p, dt, town => this.occasionOf(town), rt.speed); // the fireworks of a festival (festivalsky.js), played on the clock at its speed
    this.perf.update(shown, tod, game); // the shows of the performers the sim has (performances.js): the song of the occasion's program, or an ordinary evening's
    const full = dt * rt.speed; // the bodies live in game time: at x100 a frame is many seconds of walking (bodies.js takes it in sub-steps), where the animations are capped at `game`
    this.bodies.frame(full);
    for (const e of this.entries.values()) if (!e.mob) this.emergent.idle(e, full); // a sleeper behind their door has no creature but their day goes on
    shown.sort((a, b) => !!a.w.carrier - !!b.w.carrier); // the carriers step first: a carried child rides the body that has already moved this frame
    for (const s of shown) guarded(`avatar ${s.e.person.name} (${s.e.person.id})`, () => this.stepShown(s, p, full, game), this.faults, () => null);
  }

  /**
   * Command. One shown resident's step: the body's walk to the day's place, the words, the figure and the pose. Mutates the body, the creature and the entry.
   * @param {{e: object, w: object}} s - the entry and its intent @param {object} p - the player's body @param {number} full - game seconds @param {number} game - animation seconds
   */
  stepShown({e, w}, p, full, game) {
    const rt = this.rt;
    const m = e.mob;
    if (!m) { this.reportNoCreature(e, "update"); return; } // listed with a creature at the top of the frame, none now: skipped so the frame goes on, and reported
    if (w.farm && !rt.fieldwork.works(e)) { rt.farm.progress(e, w.farm.key, w.farm.timeline, w.farm.elapsed); rt.work?.farmers.note(w); } // the cells the farmer has worked by now are worked (farmfx.js)
    const near = inPlayersRoom(p, m.body), floorY = this.standY(e, w.x, w.z);
    const r = w.scene ? this.bodies.place(e, w, full) : this.bodies.step(e, {...w, needs: w.needs ?? standNeeds(w, floorY)}, full, paceOf(e.person), this.emergent.walkSpeed(w, WALK_SPEED), near, floorY); // the body is real (bodies.js): the day's place is its intent
    if (e.goTo) e.goResult = goResult(r, r.y, e.goTo); // the answer to the request: arrived / blocked (bodies.js goResult)
    this.emergent.after(e, w, r, full); // the body's result ends or does not end the task
    const said = wordsOfBody(w, {x: r.x, z: r.z, moving: r.moving, resting: !!e.bd?.resting}, !!e.goTo, r.interrupt, r.stuckReason); // the words follow the body: a body still on its way to the plan's place is walking, never "eating at home" 40 blocks away (peoplecard.js)
    w = {...w, x: r.x, z: r.z, dx: r.dx, dz: r.dz, moving: r.moving}; // what the figure does is done where the body is
    m.body.moving = r.moving; // by displacement (bodies.js step): the card words read it (peoplecard.js bodyDoing); the body's velocity says "moving" for a body that pushes at a wall
    m.yaw = Math.atan2(-w.dx, -w.dz); m.state = w.moving ? "wander" : "idle";
    m.doing = this.notes.get(e.person.id) ?? said; // a resident carrying news of damage says so (mend.js)
    m.flash = w.scene?.flash ? HURT_FLASH : 0; // the blow's red flash, on the frame the scene says
    this.g.mobs.animate(m, game);
    const lift = m.model.group.position.y - m.body.y; // the figure's own offset over its body (squash, lying)
    if (w.scene) rt.scenes.pose(e, w); else this.acts.apply(e, w, game);
    if (!w.scene) { Object.assign(m.body, {x: r.x, y: r.y, z: r.z}); m.model.group.position.set(r.x, r.y + lift, r.z); } // the rig poses the limbs from the plan but the PLACE is the body's: it must not carry a body through blocks (rigstage.js apply writes the plan's place)
    if (w.entering && Math.hypot(r.x - w.x, r.z - w.z) < INSIDE_REACHED) { e.indoors = true; this.drop(e); } // gone in: out of view behind the door
  }
}
