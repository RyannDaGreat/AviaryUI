/**
 * A birth of the sim ("born": baby, mother, father), acted out in daylight on the day the sim writes it down (the sim records the day, not the hour): the mother stands at her own door with the newborn in
 * her arms and the household beside her, and through the morning the kin and close friends the sim has for them (the mother's friends, her parents and siblings, the father's parents and siblings, who live in the
 * town) come to the door one at a time, look at the child and go. A pure function of the event and the clock: a jump over it shows nothing, a jump into it shows it part way, and x1 and x1000 agree.
 *
 * The sim records no midwife and the world has no recorded sound of a baby (see agents/.scratchpad/stage2/sim_records_needed.txt), so there is neither. Every number here is invented, not approved by owner.
 * Seconds, blocks. Glossary: gather = the spot in front of the door where the mother stands; side spot = where a household member stands beside her; visit spot = where a visitor stands in the lane in front of her;
 * visitor = a relative or friend who comes to see the child.
 */
import {sceneStart, secondsInto, eventBaseDay} from "./clock.js";
import {lengthOf, pointOn, yawOf} from "./lines.js";
import {findPath} from "../pathfind.js";

/** Time of day the scene starts (0 sunrise, 0.5 sunset): the morning. */
export const BIRTH_TOD = 0.12;
/** Seconds: the first visitor sets out, each next one this much later, a visitor stays at the door this long; the walking pace (blocks per second). */
export const FIRST_VISIT = 20, VISIT_GAP = 25, VISIT_STAY = 14, WALK = 1.4;
/** Blocks: from the front of the door the mother stands out in the lane, the household stands this far to each side of her (and this much further back for each next pair), and a visitor stands this far out in front of her. */
export const GATHER_OUT = 0.8, SIDE_SPOT = 1.1, SIDE_BACK = 0.7, VISIT_OUT = 1.9;
/** Seconds the scene goes on after the last visitor has left. */
export const AFTER_LAST = 20;
/** Scenes are looked at while the player is within this many blocks of the town's centre beyond its reach. */
const SCENE_RANGE = 140;

/**
 * Pure function. The spot household member number `k` stands at beside the mother at `gather` (the house is behind `out` reversed): the pairs left and right of her, each next pair a step further back.
 * @param {number[]} gather - [x, z] @param {number[]} out - unit [dx, dz] away from the house @param {number} k - 0, 1, 2 ...
 * @returns {number[]} [x, z]
 * @example sideSpot([0, 0], [0, 1], 0) // [-1.1, 0]
 * @example sideSpot([0, 0], [0, 1], 1) // [1.1, 0]
 */
export function sideSpot(gather, out, k) {
  const side = [-out[1], out[0]], sign = k % 2 === 0 ? 1 : -1, back = Math.floor(k / 2) * SIDE_BACK;
  return [gather[0] + side[0] * SIDE_SPOT * sign - out[0] * back, gather[1] + side[1] * SIDE_SPOT * sign - out[1] * back];
}

/**
 * Pure function. A walker's timeline: out of sight (null: the town's own avatar) until `startAt`, walking along `path`, standing at its end facing `stand`; with `stay` they go back along the path after standing
 * that long (then null again), without it they stand on.
 * @param {number} startAt @param {number[][]} path - [[x, z], ...] @param {number} stand - yaw @param {number|null} stay - seconds
 * @returns {{endAt: number, at: (t: number) => object|null}} at(t) -> {x, z, yaw, moving}
 * @example walkerOf(0, [[0, 0], [14, 0]], 0, null).at(5).x // 7
 * @example walkerOf(0, [[0, 0], [14, 0]], 0, 4).at(20) // null (back where they were)
 */
export function walkerOf(startAt, path, stand, stay) {
  const total = lengthOf(path) / WALK, back = [...path].reverse(), end = path.at(-1), leaveAt = startAt + total + (stay ?? 0);
  return {endAt: stay === null ? startAt + total : leaveAt + total, at: t => {
    if (t < startAt || (stay !== null && t >= leaveAt + total)) return null;
    if (t < startAt + total) { const p = pointOn(path, (t - startAt) * WALK); return {x: p.x, z: p.z, yaw: yawOf(p.dx, p.dz), moving: true}; }
    if (stay === null || t < leaveAt) return {x: end[0], z: end[1], yaw: stand, moving: false};
    const p = pointOn(back, (t - leaveAt) * WALK); return {x: p.x, z: p.z, yaw: yawOf(p.dx, p.dz), moving: true};
  }};
}

/**
 * Pure function. The birth day, as the plan of the mother, the household and the visitors.
 * @param {object} i - inputs
 * @param {number[]} i.front - [x, z] in front of the door @param {number[]} i.out - unit [dx, dz] away from the house
 * @param {number[]} i.mother - [x, z] where the mother is when the scene starts @param {number[][]} i.household - [x, z] each other member of the house starts at @param {number[][]} i.visitors - [x, z] each visitor starts at
 * @param {(a: number[], b: number[]) => number[][]} i.pathTo - the walk from a to b as points (a first)
 * @returns {{gather: number[], duration: number, mother: {at: Function}, household: Array<{at: Function}>, visitors: Array<{at: Function}>}}
 * @example planBirth({front: [0, 3], out: [0, 1], mother: [0, -2], household: [], visitors: [[9, 9]], pathTo: (a, b) => [a, b]}).gather // [0, 3.8]
 */
export function planBirth({front, out, mother, household, visitors, pathTo}) {
  const gather = [front[0] + out[0] * GATHER_OUT, front[1] + out[1] * GATHER_OUT], faceOut = yawOf(out[0], out[1]), visitSpot = [gather[0] + out[0] * VISIT_OUT, gather[1] + out[1] * VISIT_OUT];
  const mom = walkerOf(0, pathTo(mother, gather), faceOut, null);
  const home = household.map((from, k) => { const spot = sideSpot(gather, out, k); return walkerOf(0, pathTo(from, spot), yawOf(gather[0] - spot[0], gather[1] - spot[1]), null); });
  const visits = visitors.map((from, k) => walkerOf(FIRST_VISIT + k * VISIT_GAP, pathTo(from, visitSpot), yawOf(gather[0] - visitSpot[0], gather[1] - visitSpot[1]), VISIT_STAY));
  return {gather, duration: Math.max(mom.endAt, ...home.map(h => h.endAt), ...visits.map(v => v.endAt)) + AFTER_LAST, mother: {at: mom.at}, household: home.map(h => ({at: h.at})), visitors: visits.map(v => ({at: v.at}))};
}

/**
 * Query (reads the runtime's events and clock). The events of the sim that pass `test` and are on now or yet to come today in a town near the player: [{event, town, start}], start = clock days the scene begins at `tod`.
 * @param {object} rt - the FrontierRuntime @param {{x: number, z: number}} player - the player's body @param {(e: object) => boolean} test @param {number} tod - time of day the scene starts
 * @returns {Array<{event: object, town: object, start: number}>} newest first
 */
export function eventsOn(rt, player, test, tod) {
  const snap = rt.state?.snap, out = [];
  if (!snap) return out;
  const base = eventBaseDay(snap.daysPerYear);
  for (let i = rt.events.length - 1; i >= 0; i--) {
    const e = rt.events[i];
    if (e.day - base + 1 < rt.clock - 1) break; // events are in order: nothing earlier can still be on
    if (!test(e) || e.day - base > rt.clock) continue;
    const town = rt.plan.towns.find(t => t.id === e.town);
    if (!town || Math.hypot(player.x - town.cx, player.z - town.cz) > SCENE_RANGE + town.reach) continue;
    out.push({event: e, town, start: sceneStart(e, base, tod)});
  }
  return out;
}

/**
 * Pure function. The live log's words for a birth: whom the child is born to.
 * @param {{actors: number[], text: string}} e - the sim's "born" event (actors: baby, mother, father) @param {Array<{id: number, name: string}>} people - the town's people
 * @returns {string}
 * @example bornText({actors: [9, 2, 3], text: "Sven Carter was born in Coldfield"}, [{id: 2, name: "Ada Carter"}, {id: 3, name: "Bo Carter"}]) // "A child is born to Ada Carter and Bo Carter: Sven Carter was born in Coldfield"
 * @example bornText({actors: [9, 2, 3], text: "Sven Carter was born in Coldfield"}, []) // "Sven Carter was born in Coldfield"
 */
export function bornText(e, people) {
  const name = id => people.find(p => p.id === id)?.name, parents = [name(e.actors[1]), name(e.actors[2])].filter(Boolean);
  return parents.length ? `A child is born to ${parents.join(" and ")}: ${e.text}` : e.text;
}

export class Births {
  /** @param {object} rt - the FrontierRuntime */
  constructor(rt) { this.rt = rt; this.g = rt.g; this.cache = new Map(); this.roles = new Map(); }

  /**
   * Query. The births of the sim that are on now or yet to come today, near the player: [{event, town, start (clock days)}].
   * @returns {Array<{event: object, town: object, start: number}>}
   */
  active() { return eventsOn(this.rt, this.g.player.body, e => e.kind === "born", BIRTH_TOD); }

  /**
   * Query (reads the avatars' entries). The plan of a birth day, or null when the mother is not in the town's list or has no house door. The visitors are the relatives and friends of the mother and the father
   * who live in the town and are not of the house.
   * @returns {{plan: object, ids: {mother: number, household: number[], visitors: number[]}}|null}
   */
  build(event, town) {
    const rt = this.rt, av = rt.avatars, people = rt.state.people[town.id] ?? [], [babyId, motherId, fatherId] = event.actors, mother = people.find(p => p.id === motherId);
    if (!mother) return null;
    const homeIn = av.entry(mother, town).places.homeIn;
    if (!homeIn) return null;
    const [front, door] = homeIn, open = av.openOf(town), tod = BIRTH_TOD, here = new Set(people.map(p => p.id));
    const sameDoor = p => av.entry(p, town).places.homeIn?.[1].join() === door.join(), free = p => !rt.wayfarers.hides(p.id) && !p.away;
    const household = people.filter(p => p.id !== motherId && p.id !== babyId && sameDoor(p) && free(p));
    const father = people.find(p => p.id === fatherId), kinIds = p => p ? [p.kin?.mother?.id, p.kin?.father?.id, ...(p.kin?.sibs ?? []).map(s => s.id)] : [];
    const askedIds = [...(mother.friends ?? []), ...kinIds(mother), ...(father?.friends ?? []), ...kinIds(father)];
    const visitors = [...new Set(askedIds)].map(id => people.find(p => p.id === id)).filter(p => p && here.has(p.id) && !sameDoor(p) && free(p) && p.age >= 1 && p.id !== babyId);
    const spotOf = p => { const e = av.entry(p, town), w = av.placeNormal(e, tod); return w.hidden ? e.places.homeIn[0] : [w.x, w.z]; };
    const reach = p => findPath(open, spotOf(p), front) !== null; // someone with no walkable way to the door does not come (their way is not drawn as a jump)
    const pathTo = (a, b) => { const p = findPath(open, a, b); if (!p) throw new Error(`frontier births: no walkable way from ${a} to ${b}`); return [a, ...p]; };
    if (!reach(mother)) return null;
    const len = Math.hypot(front[0] - door[0], front[1] - door[1]) || 1, comers = list => list.filter(reach), kin = comers(household), guests = comers(visitors);
    const plan = planBirth({front, out: [(front[0] - door[0]) / len, (front[1] - door[1]) / len], mother: spotOf(mother), household: kin.map(spotOf), visitors: guests.map(spotOf), pathTo});
    return {plan, ids: {mother: motherId, household: kin.map(p => p.id), visitors: guests.map(p => p.id)}, who: {mother: mother.name, father: father?.name}};
  }

  /** Command. One frame: the clock's second in each birth near the player, and who is where. Call before the avatars' update. */
  update() {
    const rt = this.rt, daySeconds = this.g.ages.daySeconds, roles = new Map();
    for (const {event, town, start} of this.active()) {
      let s = this.cache.get(event.index);
      if (!s || s.version !== rt.avatars.version) { s = {...this.build(event, town), version: rt.avatars.version, start}; this.cache.set(event.index, s); }
      if (!s.plan || secondsInto(rt.clock, start, s.plan.duration, daySeconds) === null) continue;
      roles.set(s.ids.mother, {at: s.plan.mother.at, start, kind: "mother", who: s.who});
      s.ids.household.forEach((id, k) => roles.set(id, {at: s.plan.household[k].at, start, kind: "household", who: s.who}));
      s.ids.visitors.forEach((id, k) => roles.set(id, {at: s.plan.visitors[k].at, start, kind: "visitor", who: s.who}));
    }
    this.roles = roles;
  }

  /**
   * Query. Where a resident is when the birth day acts on them, and what they say they are doing; null for anyone else (the town's own avatar).
   * @param {{person: {id: number}}} e - the avatar entry @returns {object|null}
   */
  placeOf(e) {
    const role = this.roles.get(e.person.id);
    if (!role) return null;
    const w = role.at((this.rt.clock - role.start) * this.g.ages.daySeconds);
    if (!w) return null;
    const baby = `the new baby of ${role.who.mother}`, doing = {
      mother: w.moving ? "comes to the door with the newborn" : "shows her newborn at the door", household: w.moving ? "goes to the new baby" : "stands by the new baby",
      visitor: w.moving ? "goes to see " + baby : "looks at " + baby}[role.kind];
    return {x: w.x, z: w.z, dx: -Math.sin(w.yaw), dz: -Math.cos(w.yaw), moving: !!w.moving, hidden: false, doing, lift: 0};
  }
}
