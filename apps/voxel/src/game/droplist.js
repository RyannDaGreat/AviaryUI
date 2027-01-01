/**
 * The list of dropped items lying in the world, with no drawing: what spawns, merges, ages, is picked up and removed. effects.js `Drops` adds the models
 * and the falling on top of it; the actors (actor/) and the tests use it as it is, so a villager picks up the very drops the game makes.
 */
import {items} from "./items.js";

/** A new drop joins a drop of the same item lying this close (blocks) instead of becoming a second one, as long as the stack limit allows. There is no cap on the drops: they merge. */
export const MERGE_RADIUS = 1;
/** The tag prefix of a drop that is the estate of a dead person (frontier/world/deaths.js): the tag names the dead (estateTag), so goods of two dead never merge (spawn merges by tag) and a pick-up knows whose they were (deadOfTag). */
export const ESTATE_TAG = "estate";

/**
 * Pure function. The tag of the drops of one dead person's estate.
 * @param {number} deadId @returns {string}
 * @example estateTag(12) // "estate:12"
 */
export const estateTag = deadId => `${ESTATE_TAG}:${deadId}`;

/**
 * Pure function. The dead person a drop's tag names, or null when the tag is not an estate's.
 * @param {string|null} tag @returns {number|null}
 * @example deadOfTag("estate:12") // 12
 * @example deadOfTag("field:3,4") // null
 */
export const deadOfTag = tag => (typeof tag === "string" && tag.startsWith(ESTATE_TAG + ":") ? Number(tag.slice(ESTATE_TAG.length + 1)) : null);
/** Seconds before a fresh drop can be picked up (so a dropped item is not instantly re-collected). */
export const PICKUP_DELAY = 0.6;
/** Radius in blocks within which something collects a drop, measured from the middle of a body PICKUP_BODY_HEIGHT above its feet. */
export const PICKUP_RADIUS = 1.35;
export const PICKUP_BODY_HEIGHT = 0.8;

/**
 * Pure function. Whether two item stacks can be one drop: the same item with the same extra fields (durability) and room for both counts.
 *
 * @param {{id: number, n: number, dur?: number}} a
 * @param {{id: number, n: number, dur?: number}} b
 * @returns {boolean}
 *
 * @example canMerge({id: 1, n: 10}, {id: 1, n: 5}) // true when item 1 stacks to 16 or more
 * @example canMerge({id: 1, n: 10}, {id: 2, n: 5}) // false: different items
 * @example canMerge({id: 1, n: 60}, {id: 1, n: 5}) // false for a 64 stack: 65 would not fit
 */
export function canMerge(a, b) {
  const {n: an, ...restA} = a, {n: bn, ...restB} = b;
  return a.id === b.id && JSON.stringify(restA) === JSON.stringify(restB) && an + bn <= items[a.id].stack;
}

/**
 * Pure function. Whether something whose feet are at `feet` can collect a drop now: the drop is old enough and within PICKUP_RADIUS.
 *
 * @param {{age: number, body: {x: number, y: number, z: number}}} drop
 * @param {number[]} feet - [x, y, z]
 *
 * @example pickable({age: 1, body: {x: 0, y: 0.5, z: 0}}, [0, 0, 0.5]) // true
 * @example pickable({age: 0.1, body: {x: 0, y: 0.5, z: 0}}, [0, 0, 0.5]) // false (just dropped)
 * @example pickable({age: 1, body: {x: 5, y: 0.5, z: 0}}, [0, 0, 0]) // false (too far)
 */
export function pickable(drop, feet) {
  const b = drop.body;
  return drop.age > PICKUP_DELAY && Math.hypot(feet[0] - b.x, feet[1] + PICKUP_BODY_HEIGHT - b.y, feet[2] - b.z) < PICKUP_RADIUS;
}

/**
 * Pure function. Whether a drop has lain past `lifetime` seconds and vanishes. A TAGGED drop never does (main's ruling, not approved by the owner): a tag says whose the drop is in the Frontier's books
 * (a villager's estate, a farmer's field), and the sim keeps those goods until somebody picks them up; deleting one at a timeout lost goods the sim still counts, with no booking. Only an untagged drop (the player's own) times out.
 *
 * @param {{age: number, tag?: string|null}} drop
 * @param {number} lifetime - seconds
 *
 * @example outlived({age: 301, tag: null}, 300) // true (the player's own drop)
 * @example outlived({age: 301, tag: "estate:12"}, 300) // false (a dead person's goods lie until picked up)
 * @example outlived({age: 10, tag: null}, 300) // false
 */
export const outlived = (drop, lifetime) => (drop.tag ?? null) === null && drop.age > lifetime;

/**
 * Pure function. The seconds something at `feet` has to wait before it can collect a drop that lies within its reach but is too young (the pickup delay): 0 when one can be collected now or none is near.
 * @param {Array<{age: number, body: object}>} drops @param {number[]} feet - [x, y, z]
 * @returns {number} game seconds
 * @example pickWait([{age: 0.1, body: {x: 0, y: 0.5, z: 0}}], [0, 0, 0]) // 0.5 (PICKUP_DELAY 0.6 less the 0.1 s it has lain)
 * @example pickWait([{age: 2, body: {x: 0, y: 0.5, z: 0}}], [0, 0, 0]) // 0
 */
export function pickWait(drops, feet) {
  if (drops.some(d => pickable(d, feet))) return 0;
  const waits = drops.filter(d => pickable({...d, age: Infinity}, feet)).map(d => PICKUP_DELAY - d.age);
  return waits.length ? Math.max(0, Math.min(...waits)) : 0;
}

/** The drops of a world. */
/** A thrown item leaves this far below the eye, at this speed (blocks per second) along the look, with this much lift added (the player's drop key, game.js dropHeld). */
export const THROW_DROP = 0.3, THROW_SPEED = 5, THROW_LIFT = 1.5;

/**
 * Pure function. Where a thrown item starts and how fast it goes: from just below the eye, along the look direction, with a little lift.
 *
 * @param {number[]} eye - [x, y, z]
 * @param {number[]} dir - unit look direction [x, y, z]
 * @returns {{pos: number[], vel: number[]}}
 *
 * @example throwOf([1, 41, 2], [0, -1, 0]) // {pos: [1, 40.7, 2], vel: [0, -3.5, 0]} (dropped straight down: it lands under the thrower)
 */
export const throwOf = (eye, dir) => ({pos: [eye[0], eye[1] - THROW_DROP, eye[2]], vel: [dir[0] * THROW_SPEED, dir[1] * THROW_SPEED + THROW_LIFT, dir[2] * THROW_SPEED]});

export class DropList {
  constructor() {
    this.list = [];
    /** Online sharing (net/sync.js DropSync) or null: told of every spawn, count change and removal. */
    this.net = null;
  }

  /**
   * Command. Spawns a drop. A drop of the same item (same durability, room in the stack) within MERGE_RADIUS blocks takes it in instead, so a heap of the same
   * block is one entity with a count and no drop ever vanishes to make room.
   *
   * @param {{id:number,n:number,dur?:number}} stack
   * @param {number[]} p - position [x, y, z]
   * @param {number[]} [v] - initial velocity
   * @param {string|null} [tag] - whose the drop is (a farmer's field id): drops of different tags never merge, and a picker given a tag takes only that tag's drops (pickableAt). null: nobody's, as for the player.
   */
  spawn(stack, p, v = [(Math.random() - 0.5) * 2, 2.5 + Math.random(), (Math.random() - 0.5) * 2], tag = null) {
    const near = this.list.find(d => (d.tag ?? null) === tag && canMerge(d.stack, stack) && Math.hypot(d.body.x - p[0], d.body.y - p[1], d.body.z - p[2]) <= MERGE_RADIUS);
    if (near) { near.stack.n += stack.n; near.age = 0; this.net?.changed(near); return; } // age 0: a fresh pickup delay, so the stack just dropped is not taken straight back
    const d = this.add(stack, p, v, tag);
    this.net?.spawned(d);
  }

  /** Command. Makes a drop and lists it (no merge, nothing sent). @returns {object} the drop */
  add(stack, p, v, tag = null) {
    const d = {stack: {...stack}, body: {x: p[0], y: p[1], z: p[2], w: 0.25, h: 0.25, vx: v[0], vy: v[1], vz: v[2], onGround: false}, age: 0, tag};
    this.list.push(d);
    return d;
  }

  /** Command. Removes a drop. Online, the others are told (net/sync.js `DropSync`). */
  remove(d) {
    this.list.splice(this.list.indexOf(d), 1);
    d.removed = true;
    this.net?.removed(d);
  }

  /** Command. Ages every drop by `dt` seconds (the game's Drops does this in its own update, with the falling). */
  age(dt) { for (const d of this.list) d.age += dt; }

  /** Query. The drops that something standing at `feet` can collect now (see `pickable`), nearest first. `tag` given (not null): only the drops of that tag (a farmer takes what fell from his own cells and leaves a neighbour's). */
  pickableAt(feet, tag = null) {
    const dist = d => Math.hypot(feet[0] - d.body.x, feet[1] - d.body.y, feet[2] - d.body.z);
    return this.list.filter(d => (tag === null || d.tag === tag) && pickable(d, feet)).sort((a, b) => dist(a) - dist(b));
  }
}
