/**
 * The second rider of a Toboggan: a friend (a dog or a tamed wolf, animals.js COMPANION) that follows the player hops on behind when the player sits down, rides
 * facing forward with its sitting pose, and hops off beside the toboggan when the player gets off. The rules that choose it are here (pure); the Sleds manager
 * (index.js) moves it.
 */
import {COMPANION} from "../animals.js";

/** A friend this close to the toboggan (blocks, flat distance) when the player sits down climbs on. A following friend keeps close, so this is a few strides, not the whole world. */
export const JOIN_RANGE = 8;

/**
 * Pure function. Whether a creature can ride along: a friend of a companion kind that is following (not told to sit and stay) and not busy as someone's mount, a puppet or a held thing.
 *
 * @param {object} m - a mob
 * @returns {boolean}
 *
 * @example canRide({kind: "dog", friend: true}) // true
 * @example canRide({kind: "dog", friend: true, sit: true}) // false: it was told to stay
 * @example canRide({kind: "dog", friend: false}) // false: a wild dog does not climb on
 * @example canRide({kind: "deer", friend: true}) // false: not a companion kind
 */
export const canRide = m => !!m.friend && !!COMPANION[m.kind] && !m.sit && !m.removed && !m.held && !m.ridden && !m.puppet;

/**
 * Pure function. The passenger for a toboggan: the nearest creature that `canRide` within `range` blocks (flat distance) of the toboggan's middle.
 *
 * @param {object[]} list - mobs (each with `body: {x, z}`)
 * @param {{x: number, z: number}} at - the toboggan's middle
 * @param {number} [range]
 * @returns {object|null}
 *
 * @example pickPassenger([{kind: "dog", friend: true, body: {x: 5, z: 0}}, {kind: "wolf", friend: true, body: {x: 2, z: 0}}], {x: 0, z: 0}).kind // "wolf": the nearer friend
 * @example pickPassenger([{kind: "dog", friend: true, body: {x: 30, z: 0}}], {x: 0, z: 0}) // null: too far to hop on
 * @example pickPassenger([], {x: 0, z: 0}) // null
 */
export function pickPassenger(list, at, range = JOIN_RANGE) {
  let best = null, bestDist = range;
  for (const m of list) {
    if (!canRide(m)) continue;
    const d = Math.hypot(m.body.x - at.x, m.body.z - at.z);
    if (d <= bestDist) { best = m; bestDist = d; }
  }
  return best;
}
