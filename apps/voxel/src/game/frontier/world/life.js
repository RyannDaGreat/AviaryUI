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
import {LEGS, hash01, legAt, placesOf, whereIn, dayCtx, visitsOn, townOpen, workFaceOf, spreadOut, separate, UNSNAPPED_PLACES, ownTime, alarmOf, alarmOn, alarmPlace, backSince, responseSince, lotsOf, homeOf, CHILD_AGE} from "./schedule.js";
import {classOf, parentOf, parentsFromEvents} from "./ages.js";
import {kidOrbit} from "./kids.js";
import {episodeOf, wetDoing, wetKind, OUTDOOR_JOBS, LOOK_STEP} from "./shelter.js";
import {eventBaseDay, clockFractionOf} from "./scenes/clock.js";
import {findPath, walkAlong, nearestOpen} from "./pathfind.js";
import {standLevel} from "./paint.js";
import {JOB_ROLE} from "./goods.js";
import {figureAppearance} from "../../people/index.js";
import {Activities} from "./activities.js";
import {Performances, PLAYS_DOING} from "./performances.js";
import {occasionOn, attends, ringAround, OCCASION_DOING, DANCING_DOING, WATCHING_DOING, FACING} from "./occasions.js";
import {crowdSpots, launchSpot, roofFree, programOf, phaseAt, dances, occasionTime, EVENING_LEG} from "./gathering.js";
import {venueFloor, placesOf as lotPlacesOf} from "./places.js";
import {songFor} from "../../performers/repertoire.js";
import {FestivalSky} from "./festivalsky.js";
import {roundTimeline, roundAt, ROUND_WALK_SPEED} from "./rounds.js";
import {homeSite} from "./meals/homesite.js";
import {mealRound, arrivalOrder, bitesOf} from "./meals/script.js";
import {mealKind} from "./meals/choice.js";
import {dishFor, COOKED} from "./dishfx.js";

/** Walking pace (blocks per second) and the longest a resident waits at the start of a leg before setting off (seconds), so a town does not move as one. */
const WALK_SPEED = 1.7, MAX_START_DELAY = 25;
/** When the bell rings for the dead: the residents leave at once (the share of their usual start delay, so each still starts a moment apart) and run (times the walking pace). Invented, not approved by owner. */
const PANIC_DELAY_SHARE = 0.12, FLEE_PACE = 2;
/** Seconds after the meal hour begins that a household starts its meal, all together (a household does not set out one by one like workers do): up to this, by the house. Not approved by owner. */
const MAX_MEAL_DELAY = 6;
const INSIDE_WALK = 4; // INSIDE_WALK: seconds from the door (or the bed) to the larder, invented
/** Seconds of the dance's cycle that one guest's steps are moved on by (their own hash), so the crowd does not step as one: salt of the hash and the spread (the dance cycle is 3.2 s: activities.js CYCLE.dance). */
const DANCE_PHASE_SALT = 53, DANCE_PHASE_SPREAD = 3.2;
/** A resident gets a creature within SHOW_RADIUS blocks of the player and loses it past HIDE_RADIUS (performance: each is an animated model; the gap stops flicker at the edge). */
const SHOW_RADIUS = 90, HIDE_RADIUS = 110;
/** Towns are looked at while the player is within this many blocks of their centre (their reach plus the show radius). */
const TOWN_REACH_PLUS = 140;
/** Health a resident's creature gets, so a swing does not kill them (the sim cannot hear about it). */
const HEALTH = 1e9;
/** A resident stops walking when the player is closer than this (blocks), so they never walk through the player. */
const PLAYER_ROOM = 1.3;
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
    this.notes = new Map(); // resident id -> words that replace what they are doing (news of damage on its way, mend.js)
    this.opens = new Map(); // town id -> open(x, z) of the live plan
    this.selectT = 0; this.version = 0; this.settled = new Map();
    this.acts = new Activities(rt);
    this.perf = new Performances(rt);
    this.occasions = new Map(); // town id -> {key, occasion}
    this.evenings = new Map(); // town id -> {key, evening}: the program of the occasion of the day (eveningOf)
    this.sky = new FestivalSky(rt, town => this.eveningOf(town));
    this.reported = new Set(); // ids of residents already reported by reportNoCreature
    this.wx = new Map(); // town id -> {step, alarm}: the weather episode of a town at one look step
    this.homes = new Map(); // town id -> {key, map}: who lives in each house (householdsOf)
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
    const occasion = occasionOn(town, this.rt.events, this.rt.clock, eventBaseDay(snap.daysPerYear), this.rt.state.people[town.id] ?? []);
    this.occasions.set(town.id, {key, occasion});
    return occasion;
  }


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
      const people = this.rt.state.people[e.town.id];
      for (const person of people) { // from the plan and the people alone (never from the entries, which exist only for those near the player): the same on any run
        const places = placesOf(e.town, person, people, this.born, this.rt.sitesOf(e.town)), p = whereIn(places, group === "home" ? "home" : leg, person.away, visitsOn(person, this.rt.state.snap.day), dayCtx(this.rt.state.snap.day, LEGS.find(l => l.name === leg)));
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
    const acted = this.rt.scenes?.placeOf(e); // a scene the sim's event is acted out in (scenes/stage.js) puts its victim and guards where it needs them
    if (acted) return acted;
    if (classOf(e.person.age).name === "baby") return this.carried(e, tod, alarm);
    const weather = !!alarm?.weather; // a fire, zombies or a storm of the sim call everybody; rain does not: the guests of an occasion stay (under the hall's roof when it rains at the start)
    return (alarm && !weather ? this.inAlarm(e, tod, alarm) : null) ?? this.inOccasion(e, tod) ?? (alarm && weather ? this.inAlarm(e, tod, alarm) : null) ?? this.placeNormal(e, tod);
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
    const performers = site.kind === "hall" ? people.filter(p => p.performer && !p.away).sort((a, b) => a.id - b.id) : [], lead = performers[0] ?? null;
    const goers = people.filter(p => !p.away && (p.id === lead?.id || attends(p, occasion)));
    const entries = new Map(goers.map(p => [p.id, this.entry(p, town)])), starts = new Map(goers.map(p => [p.id, this.whereAt(entries.get(p.id), EVENING_LEG.from).spot]));
    const stage = indoors ? floor.at(-1).spot : site.stage ?? null, facing = indoors ? null : site.facing ?? null, crowdIds = goers.filter(p => p.id !== lead?.id).sort((a, b) => Math.hypot(...[0, 1].map(i => starts.get(a.id)[i] - (stage ?? site.spot)[i])) - Math.hypot(...[0, 1].map(i => starts.get(b.id)[i] - (stage ?? site.spot)[i])) || a.id - b.id).map(p => p.id);
    let spotOf; // guest id -> {spot, route?}
    if (site.kind === "grave") spotOf = id => ({spot: nearestOpen(open, ringAround(site.spot, id, occasion.id))});
    else if (indoors) { const slots = new Map(crowdIds.map((id, i) => [id, floor[Math.min(i, floor.length - 1)]])); spotOf = id => slots.get(id) ?? floor.at(-1); }
    else { const ground = crowdSpots({open, clear: roofFree(town.lots), stage, facing, ids: crowdIds, salt: occasion.id}); spotOf = id => ({spot: ground.get(id)}); }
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
    const launch = occasion.kind === "festival" && !indoors && stage ? launchSpot({open, clear: roofFree(town.lots), stage, facing, spots, salt: occasion.id}) : null;
    return {occasion, program, guests, stage: stage ?? site.spot, middle, launch, song, lead: lead?.id ?? null, indoors, hall};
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
    const watching = phase === "watch" && evening.launch, face = watching ? evening.launch : evening.stage;
    const base = {x: walked.x, z: walked.z, dx: face[0] - walked.x, dz: face[1] - walked.z, moving: false, hidden: false, lift: 0, exact: true, carry, target: face};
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
    const p = this.placeAt(this.entries.get(parent.id) ?? this.entry(parent, e.town), tod, alarm), len = Math.hypot(p.dx, p.dz) || 1;
    // the parent's own act, goods and round are the parent's: a baby only lies in the arms (it must not repeat the parent's swing on top of them)
    return {...p, x: p.x + p.dx / len * CARRY_REACH, z: p.z + p.dz / len * CARRY_REACH, moving: false, doing: "is carried", lift: (p.lift || CARRY_LIFT), parent: parent.name, act: undefined, actT: undefined, carry: null, laps: 0, round: false, farm: null};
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
    const t = ownTime(e.person, tod), leg = legAt(t);
    return this.settle(e, whereIn(e.places, leg.name, e.person.away, this.visits(e), dayCtx(this.rt.state.snap.day, leg)), leg.name);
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
  roundPlace(e, idx, now, elapsed, left) {
    const timeline = this.roundTimelineOf(e, idx, now), r = roundAt(timeline, elapsed, left);
    const carry = r.carry ? {prop: r.carry, count: r.laps} : null;
    return {x: r.x, z: r.z, dx: r.dx, dz: r.dz, moving: r.moving, hidden: false, doing: r.moving ? "is walking" : "works", lift: r.lift ?? 0, act: r.act, actT: r.t, carry, laps: r.laps, round: true, rig: r.rig ?? null,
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
   * Query. How a resident takes a meal in a leg (meals/choice.js), with the timeline of it when it is at the table of their house (meals/script.js). Kept for the sim day: it depends on the household,
   * the town's food in store and where the resident was.
   * @param {object} e - entry @param {number} idx - LEGS index @param {{from: number, to: number}} leg @param {object} was - the place before @param {object} now - the meal place (whereIn)
   * @returns {{kind: string, doing: string, why: string, timeline: object|null, site: object|null, lot: object|null, seat: number, dish: string|null, delay: number}}
   */
  mealPlan(e, idx, leg, was, now) {
    const day = this.rt.state.snap.day, key = `meal${idx}d${day}`;
    for (const k of [...e.paths.keys()]) if (k.startsWith("meal") && !k.endsWith("d" + day)) e.paths.delete(k); // meals of the days before are over
    if (e.paths.has(key)) return e.paths.get(key);
    const lot = e.places.homeLot, site = lot ? homeSite(lot) : null, stock = e.town.stock, dish = dishFor(e.person, stock);
    const members = (lot ? this.householdsOf(e.town).get(lot) ?? [] : []).filter(p => !p.away && classOf(p.age).name !== "baby").sort((a, b) => a.id - b.id); // the table seats everyone at home but a baby (carried)
    const rank = members.findIndex(p => p.id === e.person.id), seated = site ? Math.min(members.length, site.seats.length) : 0, hasSeat = rank >= 0 && rank < seated;
    const delay = hash01(lot ? lot.x0 * 7 + lot.z0 : e.person.id, 9) * MAX_MEAL_DELAY;
    let timeline = null, total = Infinity;
    if (site && dish && hasSeat) {
      const occupied = arrivalOrder(site).filter(i => i < seated), cook = members.find(p => p.job === "baker") ?? members.find(p => p.age >= CHILD_AGE) ?? members[0];
      const cooked = members.some(p => COOKED.has(dishFor(p, stock))), open = this.openOf(e.town), pathOf = (a, b) => findPath(open, a, b) ?? [b], from = was.spot;
      // arrivalOf reads the entry of another member as it is: entry() would remake a stale one and drop its creature in the middle of the update pass
      const prevIdx = (idx + LEGS.length - 1) % LEGS.length, prev = LEGS[prevIdx], arrivalOf = p => { const ep = this.entries.get(p.id) ?? this.entry(p, e.town), w = this.settle(ep, whereIn(ep.places, prev.name, ep.person.away, this.visits(ep), dayCtx(day, prev)), prev.name); return INSIDE_WALK + (w.route || w.hidden ? 0 : walkSeconds([w.spot, ...(findPath(open, w.spot, site.out) ?? [site.out])])); };
      const arrivals = occupied.map(s => arrivalOf(members[s])), round = mealRound({site, seatIx: rank, order: occupied.indexOf(rank), cooks: cook.id === e.person.id, cooked, bites: bitesOf(e.person.id), people: occupied.length, arrivals, from, fromBed: !!was.route, end: now.spot, pathOf});
      timeline = roundTimeline(round, from, pathOf);
      total = timeline.segs.reduce((t, s) => t + s.seconds, 0);
    }
    const budget = (leg.to - leg.from) * this.g.ages.daySeconds - delay, plan = {...mealKind({dish, hasHouse: !!lot, hasSeat, fits: total <= budget}), timeline, site, lot, seat: rank, dish, delay};
    e.paths.set(key, plan);
    return plan;
  }

  /**
   * Query. Where a resident is `elapsed` seconds into a meal at the table of their house: walking, or at a step of the meal (meals/script.js), with the record the figure and the dish follow (mealfx.js).
   * @param {object} plan - mealPlan result of kind table @param {number} elapsed @param {object} now - the meal place @returns {object} placeAt result with `meal`, `act` (stir) and `exact` (indoors: nobody pushes them)
   */
  tablePlace(plan, elapsed, now) {
    const r = roundAt(plan.timeline, elapsed), step = r.step, phase = step?.meal.phase ?? (r.carry ? (r.carry === "dish" ? "carry" : "carry_empty") : null);
    const meal = phase ? {...(step?.meal ?? {seat: plan.seat}), phase, dur: step?.dur ?? 0, lot: plan.lot, dish: plan.dish} : null;
    return {x: r.x, z: r.z, dx: r.dx, dz: r.dz, moving: r.moving, hidden: false, doing: now.doing, lift: 0, exact: plan.site.contains(r.x, r.z), act: step?.act === "stir" ? "stir" : null, actT: r.t, meal};
  }

  /** Query. Where a resident is at a time of day by their ordinary day (no alarm). */
  placeNormal(e, tod) {
    tod = ownTime(e.person, tod);
    const idx = LEGS.indexOf(legAt(tod)), prevIdx = (idx + LEGS.length - 1) % LEGS.length, leg = LEGS[idx], prev = LEGS[prevIdx];
    const day = this.rt.state.snap.day;
    let now = this.settle(e, whereIn(e.places, leg.name, e.person.away, this.visits(e), dayCtx(day, leg)), leg.name), was = this.settle(e, whereIn(e.places, prev.name, e.person.away, this.visits(e), dayCtx(day, prev)), prev.name);
    const t = tod < LEGS[0].from ? tod + 1 : tod, elapsed = (t - leg.from) * this.g.ages.daySeconds - e.delay;
    const carry = this.carryOf(e, prevIdx, was); // a worker leaving a round takes their basket along
    if (now.meal) { // a meal hour: at the table of their house, at the door, on the spot or hungry (meals/choice.js)
      const plan = this.mealPlan(e, idx, leg, was, now), mealElapsed = (t - leg.from) * this.g.ages.daySeconds - plan.delay;
      if (plan.kind === "table") return mealElapsed <= 0 ? {x: was.spot[0], z: was.spot[1], dx: 0, dz: 1, moving: false, hidden: was.hidden, doing: was.doing, lift: liftOf(was), carry} : this.tablePlace(plan, mealElapsed, now);
      now = {...now, doing: plan.doing, meal: undefined, spot: plan.kind === "hand" && !was.route && !was.hidden ? was.spot : now.spot};
    }
    if (elapsed <= 0) return {x: was.spot[0], z: was.spot[1], dx: 0, dz: 1, moving: false, hidden: was.hidden, doing: was.doing, lift: liftOf(was), carry};
    if (now.round) return this.roundPlace(e, idx, now, elapsed, (leg.to - leg.from) * this.g.ages.daySeconds - e.delay - elapsed);
    const key = prev.name + ">" + leg.name;
    if (!e.paths.has(key)) e.paths.set(key, routeBetween(this.openOf(e.town), was, now));
    const w = walkAlong(was.spot, e.paths.get(key), elapsed * WALK_SPEED * paceOf(e.person));
    if (!w.done) { const side = (hash01(e.person.id, 71) - 0.5) * LANE_WIDTH; return {x: w.x - w.dz * side, z: w.z + w.dx * side, dx: w.dx, dz: w.dz, moving: true, hidden: false, doing: "is walking", lift: 0}; } // each walks a little to one side of the path
    const face = now.target ? {dx: now.target[0] - w.x, dz: now.target[1] - w.z} : faceOf(e, now, w); // at a work or reading spot they face the work; a sleeper lies on their back facing the door
    return {x: w.x, z: w.z, ...face, moving: false, hidden: now.hidden, doing: now.doing, lift: liftOf(now), orbit: now.orbit};
  }

  /**
   * Query. The y a resident's feet stand at over (x, z): one above the ground block of the lot, square or lane the cell lies in (paint.js standLevel).
   * @param {{town: {id: number}}} e - a resident entry @param {number} x @param {number} z @returns {number}
   */
  standY(e, x, z) { return standLevel(this.rt.plan.towns.find(t => t.id === e.town.id), this.rt.ground, x, z) + 1; }

  /** Command. Gives an entry its creature, drawn at the resident's age (ages.js): the figure of the class's look, sized by the class, and remembered in `e.cls` so growing up draws it again. */
  show(e, where) {
    const p = e.person, mobs = this.g.mobs, cls = classOf(p.age), ages = [cls.look];
    const m = mobs.spawn("gnome", where.x, this.standY(e, where.x, where.z), where.z, {home: [where.x, where.z], spawnKey: "frontier:" + p.id, ages, appearance: workerAppearance(p.job, p.id, ages)});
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
        const hidden = where.hidden || (rt.wayfarers.hides(person.id) || rt.roadcrews.hides(person.id) || rt.sitecrews.hides(person.id)); // an escort or a household on the road is drawn there (wayfarers.js)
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
    for (const s of shown) if (s.w.meal) s.w = this.acts.meals.frameOf(s.e, s.w); // a meal at the table: the pose, the lift onto the seat and the dish (mealfx.js)
    const apart = separate(shown.map(s => s.w)); // nobody's body overlaps another's: whoever walks steps aside
    shown.forEach((s, i) => { if (!s.w.scene) s.w = {...s.w, x: apart[i][0], z: apart[i][1]}; }); // a scene's actors stand where the scene puts them (the contact is measured there)
    this.sky.update(tod, p, dt, town => this.occasionOf(town)); // the fireworks of a festival (festivalsky.js)
    this.perf.update(shown, tod, game); // the shows of the performers the sim has (performances.js): the song of the occasion's program, or an ordinary evening's
    for (const {e, w} of shown) {
      const m = e.mob;
      if (!m) { this.reportNoCreature(e, "update"); continue; } // listed with a creature at the top of the frame, none now: skipped so the frame goes on, and reported
      if (w.farm) rt.farm.progress(e, w.farm.key, w.farm.timeline, w.farm.elapsed); // the cells the farmer has worked by now are worked (farmfx.js)
      const near = Math.hypot(p.x - w.x, p.z - w.z) < PLAYER_ROOM;
      if (!near) { m.body.x = w.x; m.body.z = w.z; m.body.y = this.standY(e, w.x, w.z) + (w.lift ?? 0); m.yaw = Math.atan2(-w.dx, -w.dz); m.state = w.moving ? "wander" : "idle"; }
      m.doing = this.notes.get(e.person.id) ?? w.doing; // a resident carrying news of damage says so (mend.js)
      m.body.vx = m.body.vy = m.body.vz = 0;
      m.flash = w.scene?.flash ? HURT_FLASH : 0; // the blow's red flash, on the frame the scene says
      this.g.mobs.animate(m, game);
      if (w.scene) rt.scenes.pose(e, w); else this.acts.apply(e, w, game);
    }
  }
}
