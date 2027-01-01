/**
 * The world's side of a hunter's errand (actor/hunt.js): what a villager's eyes reach (sight.js: near enough, lit, nothing opaque between), where a search leg can walk to, and the walk steps to a creature.
 * The errand itself asks for nothing but these readers, so it runs on the real game or on a test world alike. Every figure here is invented, not approved by owner.
 */
import {canSee} from "./sight.js";
import {readLight} from "./lightread.js";
import {standLevels} from "./walk.js";
import {nearMobStep, standSpotAmong} from "./actorwork.js";
import {OPAQUE} from "../../blocks.js";
import {REACH} from "../../blockwork.js";
import {mobReachOf} from "../../mobwork.js";
import {rangeOf} from "./huntrange.js";
import {blockedBetween, eyeOf, aimPointOf} from "../../actor/reach.js";

/** The creature kinds a hunter shoots. */
export const GAME_KINDS = ["deer"];
/** Blocks one leg of the search walks. Not approved by owner. */
export const SEARCH_LEG = 24;
/** Blocks below and above the hunter's feet that a search leg's end may lie (a slope; the body layer's own routes do the walking). */
const LEG_BELOW = 6, LEG_ABOVE = 3;
/** The directions a leg is tried in when the first is not standable: eight, a quarter turn apart each side (the compass). */
const COMPASS = 8;

/**
 * Query. The world's light 0..1 at a cell, with no floor: a cell in the dark is dark (the Frontier's `acts.lightAt` keeps a minimum so props are drawn; a hunter's eyes must not).
 *
 * @param {{world: {getLight: Function}, mobs: {skyScale: number}}} g - the game
 * @returns {(x: number, y: number, z: number) => number}
 *
 * @example lightOf({world: {getLight: () => ({sky: 15, block: 0})}, mobs: {skyScale: 1}})(0, 0, 0) // 1
 * @example lightOf({world: {getLight: () => ({sky: 15, block: 0})}, mobs: {skyScale: 0.1}})(0, 0, 0) // 0.1 (night)
 */
export const lightOf = g => (x, y, z) => { const l = readLight(g.world, Math.floor(x), Math.floor(y), Math.floor(z)); return l ? Math.max(l.sky * g.mobs.skyScale, l.block) / 15 : null; } // null: unknown (lightread.js);

/**
 * Query. Whether a villager's eyes reach a creature now (sight.js canSee on the cell of the middle of its body).
 *
 * @param {{getBlock: Function}} world
 * @param {(x: number, y: number, z: number) => number} lightAt
 * @returns {(actor, mob) => boolean}
 *
 * @example sightOf(world, () => 1)({body: {x: 0.5, y: 40, z: 0.5}}, {body: {x: 20.5, y: 40, z: 0.5, h: 1.2}}) // true on open ground by day
 */
export const sightOf = (world, lightAt) => (a, mob) => {
  const b = mob.body, hole = [Math.floor(b.x), Math.floor(b.y + b.h / 2), Math.floor(b.z)];
  return canSee({x: a.body.x, y: a.body.y, z: a.body.z}, hole, lightAt, (x, y, z) => OPAQUE[world.getBlock(x, y, z)] === 1);
};

/**
 * Query. Where a search leg walks to: a standing place SEARCH_LEG blocks from the hunter along a heading; when that cell has none, the next heading round the compass, either side. Null when none.
 *
 * @param {{getBlock: Function}} world
 * @param {number} [leg]
 * @returns {(actor, heading: number) => {x: number, y: number, z: number}|null}
 *
 * @example searchSpotOf(world)({feet: [0.5, 40, 0.5], body: {y: 40}}, 0) // {x: 24.5, y: 40, z: 0.5}
 */
export const searchSpotOf = (world, leg = SEARCH_LEG) => (a, heading) => {
  for (let k = 0; k < COMPASS; k++) {
    const turn = (k % 2 ? -1 : 1) * Math.ceil(k / 2) * (2 * Math.PI / COMPASS), h = heading + turn;
    const x = Math.floor(a.body.x + Math.cos(h) * leg), z = Math.floor(a.body.z + Math.sin(h) * leg);
    const levels = standLevels(world, x, z, a.body.y - LEG_BELOW, a.body.y + LEG_ABOVE);
    if (levels.length) return {x: x + 0.5, y: levels.sort((p, q) => Math.abs(p - a.body.y) - Math.abs(q - a.body.y))[0], z: z + 0.5};
  }
  return null;
};

/** Blocks within which a standing place is looked for near a point (where a wounded creature was last seen). */
const NEAR_POINT = 3;

/**
 * Query. A standing place within NEAR_POINT blocks of a point (at its y when it has one, else at the body's height), nearest to the body, or null.
 *
 * @param {{getBlock: Function}} world
 * @returns {(actor, point: {x: number, z: number}) => {x: number, y: number, z: number}|null}
 */
export const goNearOf = world => (a, point) => standSpotAmong(world, {
  column: {x: Math.floor(point.x), y: Math.floor(point.y ?? a.body.y), z: Math.floor(point.z)}, nearestTo: () => [point.x, (point.y ?? a.body.y) + 1, point.z], range: NEAR_POINT, from: a.feet, // a point that has a height (a remembered place, a spiral point) is looked for at that height, not at the body's
});

/**
 * Query. The tools of one hunter's errand (actor/hunt.js huntSteps) on a world.
 *
 * @param {object} o
 * @param {{getBlock: Function}} o.world
 * @param {(x: number, y: number, z: number) => number} o.lightAt
 * @param {{list: object[]}} o.mobs - the creatures
 * @param {{near: Function, onto: Function}} o.walks - the walk-step makers (ActorWork.near, ActorWork.onto)
 * @param {{x: number, y: number, z: number}} o.crate
 * @param {() => boolean} o.dusk - whether the hunter's day is over
 * @param {Array<{dist: number, hit: boolean}>} [o.record] - the hunter's own record of shots: the range he closes in to is read from it (huntrange.js rangeOf), no fixed number @param {string[]} [o.kinds]
 * @returns {object} the `tools` of huntSteps
 */
export function huntTools({world, lightAt, mobs, walks, crate, dusk, record = [], kinds = GAME_KINDS}) {
  return {
    crate, record, range: () => rangeOf(record), dusk, near: walks.near, onto: walks.onto,
    prey: () => mobs.list.filter(m => kinds.includes(m.kind) && !m.removed && m.health > 0),
    sees: sightOf(world, lightAt),
    clear: (a, mob) => !blockedBetween((x, y, z) => world.getBlock(x, y, z), eyeOf(a.body), aimPointOf(mob)),
    closeIn: (mob, r) => nearMobStep(world, mob, () => r),
    reachCarcass: mob => nearMobStep(world, mob, a => mobReachOf(REACH.survival, a.held), true), // the walk to a carcass, to within the hand's reach
    searchSpot: searchSpotOf(world),
    goNear: goNearOf(world),
  };
}

