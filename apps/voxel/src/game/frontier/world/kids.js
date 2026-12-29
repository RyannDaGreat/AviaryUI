/**
 * What the Frontier's children do instead of work: they chase, play ball and hide in groups on the square (siblings of one household and children of a like age play together), splash
 * at the pond when the town has one, tag along and watch a parent at the workshop, do a few chores at home, and go to lessons in the library (schedule.js reads those). Which of these a
 * child does is chosen by a hash of the child, the sim day and the half of the working day, so a day differs from the next and the same day is the same on any run.
 * The sim keeps no record of play: this is picture, built on the sim's families (v7 household head) and ages. Every game, weight and number here is invented, not approved by owner.
 *
 * Glossary: option = one thing a child may do, {kind, weight, place}; place = a schedule.js whereIn result; group = the children who play together that day; orbit = a place that
 * moves (the chase runs round a centre: life.js moves the figure from the clock).
 */
import {hash01} from "./hash.js";

/** Age (years) from which a child goes to lessons, and from which it does chores (the sim has neither; WORK_AGE is 16). */
export const SCHOOL_AGE = 6, CHORE_AGE = 10;
/** Children play in this many groups per age bracket (years) when the sim names no family, and brackets are this wide. */
const GROUPS_PER_BRACKET = 4, BRACKET_YEARS = 3;
/** Blocks: radius of the chase's circle, half the distance of two ball players. */
const CHASE_RADIUS = 1.3, BALL_HALF_GAP = 1.2;
/** Share of a child's pick that each game has, by kind (children under SCHOOL_AGE are drawn to the parent more, older ones to chores). */
const WEIGHT = {chase: 3, ball: 3, hide: 2, pond: 2, watch: 2, chores: 3};

/**
 * Pure function. The number that names the group a child plays in on a day: its household's head (siblings play together) or its age bracket and a hash bucket (friends of a like age).
 * @param {{id: number, age: number, home?: {head?: number|null}}} person @param {number} day @returns {number}
 * @example groupKey({id: 4, age: 7, home: {head: 2}}, 10) === groupKey({id: 5, age: 11, home: {head: 2}}, 10) // true (sisters and brothers)
 */
export const groupKey = (person, day) => (person.home?.head != null ? 1e6 + person.home.head : Math.floor(person.age / BRACKET_YEARS) * GROUPS_PER_BRACKET + Math.floor(hash01(person.id, day + 500) * GROUPS_PER_BRACKET));

/**
 * Pure function. The things a child may do in the working day, with where, for one half of a day.
 *
 * @param {object} c - what the town and the child give: id, age, day, half (0 morning, 1 afternoon), group (groupKey), fire [x, z], ring (blocks from the fire the group plays at), home [x, z] (own doorstep),
 *   hide [x, z]|null (a corner of some building), pond {spot: [x, z], target: [x, z], route?: number[][]}|null, watch {spot: [x, z], target: [x, z], job: string}|null (the parent's workshop door and what it faces),
 *   chores [x, z] (outside the own door), homeTarget [x, z] (what they face there: the house)
 * @returns {Array<{kind: string, weight: number, place: object}>}
 * @example kidOptions({id: 1, age: 8, day: 3, half: 0, group: 2, fire: [0, 0], ring: 3, home: [5, 5], hide: null, pond: null, watch: null, chores: [5, 6], homeTarget: [6, 6]}).map(o => o.kind).join() // "chase,ball"
 * @example kidOptions({id: 1, age: 12, day: 3, half: 0, group: 2, fire: [0, 0], ring: 3, home: [5, 5], hide: [9, 9], pond: null, watch: {spot: [7, 7], target: [8, 8], job: "smith"}, chores: [5, 6], homeTarget: [6, 6]}).map(o => o.kind).join() // "chase,ball,hide,watch,chores"
 */
export function kidOptions(c) {
  const angle = hash01(c.group, c.day * 3 + c.half) * 2 * Math.PI, centre = [c.fire[0] + 0.5 + Math.cos(angle) * c.ring, c.fire[1] + 0.5 + Math.sin(angle) * c.ring];
  const turn = hash01(c.id, 77) < 0.5 ? 1 : -1, a0 = hash01(c.id, 78) * 2 * Math.PI;
  const out = [
    {kind: "chase", place: {spot: [centre[0] + Math.cos(a0) * CHASE_RADIUS, centre[1] + Math.sin(a0) * CHASE_RADIUS], hidden: false, doing: "chases the other children", orbit: {c: centre, r: CHASE_RADIUS, a0}}},
    {kind: "ball", place: {spot: [centre[0] + Math.cos(angle) * BALL_HALF_GAP * turn, centre[1] + Math.sin(angle) * BALL_HALF_GAP * turn], hidden: false, doing: "plays ball with the other children", target: centre}},
  ];
  if (c.hide) out.push({kind: "hide", place: {spot: c.hide, hidden: false, doing: "is hiding"}});
  if (c.pond) out.push({kind: "pond", place: {spot: c.pond.spot, hidden: false, doing: "splashes at the pond", target: c.pond.target, route: c.pond.route}});
  if (c.watch) out.push({kind: "watch", place: {spot: c.watch.spot, hidden: false, doing: `watches the ${c.watch.job} work`, target: c.watch.target}});
  if (c.age >= CHORE_AGE) out.push({kind: "chores", place: {spot: c.chores, hidden: false, doing: "helps with the chores at home", target: c.homeTarget}});
  return out.map(o => ({...o, weight: WEIGHT[o.kind]}));
}

/**
 * Pure function. The option a child does: a weighted pick by the hash of the child, the day and the half.
 * @param {Array<{weight: number}>} options @param {number} id @param {number} day @param {number} half @returns {object} an option
 * @example kidPick([{kind: "a", weight: 1}, {kind: "b", weight: 1}], 7, 3, 0).kind // "a" or "b", the same every time
 */
export function kidPick(options, id, day, half) {
  let r = hash01(id, day * 2 + half + 900) * options.reduce((s, o) => s + o.weight, 0);
  for (const o of options) { r -= o.weight; if (r < 0) return o; }
  return options.at(-1);
}

/**
 * Pure function. Where a child that plays the chase is `seconds` into it: on its circle, moving, facing along it.
 * @param {{c: number[], r: number, a0: number}} orbit @param {number} seconds @param {number} [speed] - blocks per second @returns {{x: number, z: number, dx: number, dz: number}}
 * @example kidOrbit({c: [0, 0], r: 2, a0: 0}, 0).x // 2
 */
export function kidOrbit({c, r, a0}, seconds, speed = 2.4) {
  const a = a0 + seconds * speed / r;
  return {x: c[0] + Math.cos(a) * r, z: c[1] + Math.sin(a) * r, dx: -Math.sin(a), dz: Math.cos(a)};
}
