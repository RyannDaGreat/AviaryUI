/**
 * A person reaching master rank (the sim's "plan_done" event with the words "became a master <job> (skill N)": recorded by sims v6, v7 and v8), acted out in daylight at their workplace on the day the sim
 * writes it down: the master stands at the spot they work at, and their fellow workers of the same trade in the town and the pupils who learn from them (the sim's apprentice plans) come to the spot, raise
 * their hands round them, and go back after a while. The live log names them. A pure function of the event and the clock (a jump over it shows nothing, a jump into it shows it part way).
 *
 * Every number here is invented, not approved by owner. Seconds, blocks. Glossary: spot = where the master works (their normal place at the scene's time of day); ring = the circle of fellow workers
 * and pupils round the spot; fellow = a person of the same trade in the town, or a pupil of the master.
 */
import {secondsInto} from "./clock.js";
import {walkerOf, eventsOn} from "./births.js";
import {yawOf} from "./lines.js";
import {findPath} from "../pathfind.js";
import {MASTER_WORDS} from "../storyview.js";

/** Time of day the scene starts (0 sunrise): the middle of the morning, when the trade is at work. */
export const HONOUR_TOD = 0.2;
/** Blocks from the master the ring stands, and seconds the ring stays raising their hands after the last has arrived. */
export const RING = 1.6, HONOUR_STAY = 18;
/** Seconds the scene goes on after the last fellow is back. */
const AFTER_LAST = 10;
/** Blocks round a spot searched for an open cell to stand on (a search has to stop somewhere; farms and fenced yards are a few blocks across). Invented, not approved by owner. */
const NEAR_OPEN = 6;

/**
 * Pure function. Where someone coming from `from` stands near `goal`, and the walk there: the open cell nearest the goal that is free (not in `taken`) and has a walkable way from `from`. A work place in a fenced field or a
 * pile is not itself open, or lies in a pocket nobody can walk into; the fellows stand at the nearest cell they can really reach.
 * @param {(x: number, z: number) => boolean} open - walkable cell test @param {number[]} from - [x, z] @param {number[]} goal - [x, z] @param {Set<string>} taken - "x,z" of cells already used
 * @returns {{stand: number[], path: number[][]}|null} the cell centre [x, z] and the waypoints after `from`, or null when no open cell within NEAR_OPEN blocks of the goal can be reached
 * @example standNear(() => true, [0.5, 0.5], [3.2, 2.7], new Set()).stand // [3.2, 2.7] (the goal itself is open)
 * @example standNear((x, z) => x !== 3, [0.5, 0.5], [3.5, 0.5], new Set()).stand // [2.5, 0.5] (the goal's cell is shut: the next one over)
 */
export function standNear(open, from, goal, taken) {
  const cx = Math.floor(goal[0]), cz = Math.floor(goal[1]), cells = [];
  for (let dz = -NEAR_OPEN; dz <= NEAR_OPEN; dz++) for (let dx = -NEAR_OPEN; dx <= NEAR_OPEN; dx++) if (open(cx + dx, cz + dz)) cells.push([dx === 0 && dz === 0 ? goal[0] : cx + dx + 0.5, dx === 0 && dz === 0 ? goal[1] : cz + dz + 0.5]);
  cells.sort((a, b) => Math.hypot(a[0] - goal[0], a[1] - goal[1]) - Math.hypot(b[0] - goal[0], b[1] - goal[1]));
  for (const stand of cells) {
    if (taken.has(stand.join())) continue;
    const path = findPath(open, from, stand);
    if (path) return {stand, path};
  }
  return null;
}

/**
 * Pure function. The spot number `k` of `n` on the ring round `spot`, the first straight out in front of the master's face and the rest evenly round.
 * @param {number[]} spot - [x, z] @param {number} k @param {number} n
 * @returns {number[]} [x, z]
 * @example ringSpot([0, 0], 0, 4) // [1.6, 0]
 * @example ringSpot([0, 0], 1, 4) // [0, 1.6]
 */
export function ringSpot(spot, k, n) {
  const a = 2 * Math.PI * k / n;
  return [spot[0] + RING * Math.cos(a), spot[1] + RING * Math.sin(a)];
}

/**
 * Pure function. The honouring as the plan of the master and each fellow.
 * @param {number[]} spot - [x, z] where the master works @param {number[][]} fellows - [x, z] where each fellow starts @param {(a: number[], b: number[]) => number[][]} pathTo - the walk from a to b as points (a first)
 * @returns {{duration: number, master: {at: Function}, fellows: Array<{at: Function}>}} at(t) -> {x, z, yaw, moving} or null (the town's own avatar)
 * @example planHonour([0, 0], [[9, 0]], (a, b) => [a, b]).fellows[0].at(1000) // null (back at their own place)
 */
export function planHonour(spot, fellows, pathTo) {
  const walkers = fellows.map((from, k) => { const at = ringSpot(spot, k, fellows.length); return walkerOf(0, pathTo(from, at), yawOf(spot[0] - at[0], spot[1] - at[1]), HONOUR_STAY); });
  const duration = Math.max(0, ...walkers.map(w => w.endAt)) + AFTER_LAST;
  return {duration, master: {at: t => (t >= 0 && t < duration ? {x: spot[0], z: spot[1], yaw: yawOf(1, 0), moving: false} : null)}, fellows: walkers.map(w => ({at: w.at}))};
}

export class Honours {
  /** @param {object} rt - the FrontierRuntime */
  constructor(rt) { this.rt = rt; this.g = rt.g; this.cache = new Map(); this.roles = new Map(); }

  /** Query. The master ranks of the sim on now or yet to come today near the player. @returns {Array<{event: object, town: object, start: number}>} */
  active() { return eventsOn(this.rt, this.g.player.body, e => e.kind === "plan_done" && MASTER_WORDS.test(e.text), HONOUR_TOD); }

  /**
   * Query (reads the avatars' entries). The plan of an honouring, or null when the master is not in the town's list or has no place to work. The fellows are the people of the same trade who are in town, and
   * the pupils whose apprentice plan names the master; those with no walkable way to the spot do not come.
   * @returns {{plan: object, ids: {master: number, fellows: number[]}, who: object}|null}
   */
  build(event, town) {
    const rt = this.rt, av = rt.avatars, people = rt.state.people[town.id] ?? [], master = people.find(p => p.id === event.actors[0]);
    if (!master) return null;
    const open = av.openOf(town), tod = HONOUR_TOD, me = av.entry(master, town), w = av.placeNormal(me, tod), spot = w.hidden ? me.places.work : [w.x, w.z];
    if (!spot) return null;
    const spotOf = p => { const e = av.entry(p, town), q = av.placeNormal(e, tod); return q.hidden ? (e.places.work ?? e.places.homeIn?.[0]) : [q.x, q.z]; };
    const fellows = people.filter(p => p.id !== master.id && p.age >= 1 && !p.away && !rt.wayfarers.hides(p.id) && (p.job === master.job || (p.mind?.plan?.kind === "apprentice" && p.mind.plan.master === master.id)) && spotOf(p) && standNear(open, spotOf(p), spot, new Set()) !== null);
    const taken = new Set(); // the cells the fellows already stand on
    const pathTo = (a, b) => { const r = standNear(open, a, b, taken); if (!r) throw new Error(`frontier honours: no walkable way from ${a} to ${b}`); taken.add(r.stand.join()); return [a, ...r.path]; };
    return {plan: planHonour(spot, fellows.map(spotOf), pathTo), ids: {master: master.id, fellows: fellows.map(p => p.id)}, who: {master: master.name, job: master.job}};
  }

  /** Command. One frame: the clock's second in each honouring near the player, and who is where. Call before the avatars' update. */
  update() {
    const rt = this.rt, daySeconds = this.g.ages.daySeconds, roles = new Map();
    for (const {event, town, start} of this.active()) {
      let s = this.cache.get(event.index);
      if (!s || s.version !== rt.avatars.version) { s = {...this.build(event, town), version: rt.avatars.version, start}; this.cache.set(event.index, s); }
      if (!s.plan || secondsInto(rt.clock, start, s.plan.duration, daySeconds) === null) continue;
      roles.set(s.ids.master, {at: s.plan.master.at, start, kind: "master", who: s.who});
      s.ids.fellows.forEach((id, k) => roles.set(id, {at: s.plan.fellows[k].at, start, kind: "fellow", who: s.who}));
    }
    this.roles = roles;
  }

  /**
   * Query. Where a resident is when the honouring acts on them, what they do and say; null for anyone else (the town's own avatar).
   * @param {{person: {id: number}}} e - the avatar entry @returns {object|null}
   */
  placeOf(e) {
    const role = this.roles.get(e.person.id);
    if (!role) return null;
    const t = (this.rt.clock - role.start) * this.g.ages.daySeconds, w = role.at(t);
    if (!w) return null;
    const cheering = role.kind === "fellow" && !w.moving, doing = role.kind === "master" ? `is honoured as a master ${role.who.job}` : w.moving ? `goes to honour ${role.who.master}, a new master ${role.who.job}` : `cheers ${role.who.master}, a new master ${role.who.job}`;
    return {x: w.x, z: w.z, dx: -Math.sin(w.yaw), dz: -Math.cos(w.yaw), moving: !!w.moving, hidden: false, doing, lift: 0, scene: {act: cheering ? "alarmed" : undefined, actT: t, flash: false}};
  }
}
