/**
 * The Frontier's villagers as actors (game/actor): a villager's creature body is the Actor's body, its pack is a real pack of game items, and what it does to the
 * world is done with the player's verbs (actor/actor.js) on the running game: the same world, simulation, drops and chests as the player's. This file only keeps the
 * actors and runs their errands on the frame clock; what a trade does is an errand of steps (actor/errands.js). Nothing else in the Frontier world writes blocks for a
 * villager's work through here yet: the painters (live.js and friends) still do, and are to be replaced trade by trade (see the actor layer's interface note).
 * Every number here is invented and not approved by owner.
 */
import {Actor} from "../../actor/actor.js";
import {Errand, cropSteps, fellSteps} from "../../actor/errands.js";
import {realmOfGame} from "../../actor/realm.js";
import {Inventory, newStack} from "../../inventory.js";
import {ITEM} from "../../items.js";
import {blocks} from "../../blocks.js";
import {REACH} from "../../blockwork.js";
import {eyeOf, distance, blockedBetween, nearestPoint} from "../../actor/reach.js";
import {standLevels} from "./walk.js";

/** Blocks sideways a bare soil cell may be from a villager's feet to be picked as the cell to work (within the player's reach, actor/reach.js). Not approved by owner. */
const SOIL_SEARCH = 3;

/** Blocks of the player's reach kept in hand when a spot is picked: the body arrives within 0.6 blocks of the point (bodies.js GO_WITHIN) and the eye is above the feet, so the spot must not be at the very edge of the reach. Not approved by owner. */
const ARRIVE_SLACK = 1.2;
/** Blocks below and above a cell to look for a place to stand (a step down or a hop up). */
const STAND_BELOW = 3, STAND_ABOVE = 1;

/**
 * Query. Where a body can stand to touch a cell: the standable point (walk.js `standLevels`: the real collision boxes) near the cell that is within the player's reach
 * (less ARRIVE_SLACK) of it and sees it, nearest to where the body is. Null when there is none (the caller says "no place to stand").
 *
 * @param {{getBlock: Function}} world
 * @param {{x: number, y: number, z: number}} cell - the block to touch
 * @param {number[]} from - [x, y, z] the body's feet now
 * @returns {{x: number, y: number, z: number}|null} the feet position to walk to
 *
 * @example standSpotFor(world, {x: 5, y: 40, z: 5}, [0.5, 40, 0.5]) // {x: 3.5, y: 40, z: 4.5}
 */
export function standSpotFor(world, cell, from) {
  const range = REACH.survival - ARRIVE_SLACK, span = Math.ceil(range), found = [];
  for (let dx = -span; dx <= span; dx++) for (let dz = -span; dz <= span; dz++) {
    const x = cell.x + dx, z = cell.z + dz;
    for (const y of standLevels(world, x, z, cell.y - STAND_BELOW, cell.y + STAND_ABOVE)) {
      const spot = {x: x + 0.5, y, z: z + 0.5}, eye = eyeOf(spot), seen = nearestPoint(cell, eye);
      if (x === cell.x && z === cell.z && y <= cell.y + 1 && y > cell.y - 1) continue; // inside the cell itself
      if (distance(eye, seen) > range || blockedBetween((x, y, z) => world.getBlock(x, y, z), eye, seen, [cell])) continue;
      found.push({spot, d: Math.hypot(spot.x - from[0], spot.z - from[2], (spot.y - from[1]) * 2)});
    }
  }
  return found.length ? found.sort((p, q) => p.d - q.d)[0].spot : null;
}

/**
 * Near-pure function (writes the entry's request). A walker (actor/errands.js) over a villager's entry (life.js): the ONE "go there" request of the body layer (bodies.js):
 * `entry.goTo = {x, z, y}` while the errand owns the body, `entry.goResult = {arrived, blocked, reason, gap, dy}` written by the body layer each frame. Arrival is the body's own
 * definition (within 0.6 blocks sideways and 1.1 up), not this file's. A new spot is a new request (the old answer is dropped, so a stale arrival is never read). The request stays while the errand's jobs run at the spot (the body would walk home otherwise) and `release` gives the body back to the schedule when the errand is over.
 *
 * @param {{goTo?: object|null, goResult?: object|null}} entry
 * @returns {{step: (actor, spot, dt) => {arrived: boolean, blocked: boolean, reason?: string}}}
 *
 * @example const entry = {}; bodyWalker(entry).step({}, {x: 1.5, y: 40, z: 2.5}); entry.goTo // {x: 1.5, z: 2.5, y: 40}
 */
export function bodyWalker(entry) {
  let asked = null;
  return {step(actor, spot) {
    if (asked !== spot) { asked = spot; entry.goResult = null; entry.goTo = {x: spot.x, z: spot.z, y: spot.y}; return {arrived: false, blocked: false}; }
    const r = entry.goResult;
    if (r?.arrived) return {arrived: true, blocked: false}; // the request stays: the body stands at the spot while the jobs that follow run
    return {arrived: false, blocked: !!r?.blocked, reason: r?.reason};
  }, release() { asked = null; entry.goTo = null; entry.goResult = null; }};
}

/**
 * Query. The cells of bare ground a hoe can till round a point, nearest first: grass, dirt or a path with open air above it, on the level just under the feet.
 *
 * @param {(x: number, y: number, z: number) => number} getBlock
 * @param {number[]} feet - [x, y, z]
 * @param {number} [radius] - blocks sideways
 * @returns {Array<{x: number, y: number, z: number}>} the soil blocks
 *
 * @example bareSoilNear(() => 0, [0.5, 41, 0.5]) // [] (no ground to till)
 */
export function bareSoilNear(getBlock, feet, radius = SOIL_SEARCH) {
  const fx = Math.floor(feet[0]), y = Math.floor(feet[1]) - 1, fz = Math.floor(feet[2]), found = [];
  for (let dx = -radius; dx <= radius; dx++) for (let dz = -radius; dz <= radius; dz++) {
    if (!dx && !dz) continue; // not the ground it stands on
    const id = getBlock(fx + dx, y, fz + dz), key = id > 0 ? blocks[id].key : null;
    if ((key === "grass" || key === "dirt" || key === "path") && getBlock(fx + dx, y + 1, fz + dz) === 0) found.push({x: fx + dx, y, z: fz + dz, d: dx * dx + dz * dz});
  }
  return found.sort((p, q) => p.d - q.d).map(({x, y: cy, z}) => ({x, y: cy, z}));
}

export class ActorWork {
  /** @param {object} rt - the FrontierRuntime (its `g` is the game) */
  constructor(rt) {
    this.rt = rt;
    this.realm = realmOfGame(rt.g);
    /** @type {Map<object, import("../../actor/actor.js").Actor>} a villager's creature -> its actor */
    this.actors = new Map();
    /** @type {Set<Errand>} */
    this.errands = new Set();
    /**
     * THE SWITCH, off. While off no errand can start and update() does nothing, so no villager in the real game is driven by the
     * actor layer (acts2's farm crew keeps the farm). Whoever merges the two sets `rt.actors.enabled = true`. Tests and the browser run set it.
     */
    this.enabled = false;
    /** The crop cell steps of actor/errands.js (hoe, sow; cut, wait, pick up, put in the chest), for whoever starts an errand. */
    this.cropSteps = cropSteps;
    /** The woodcutter's steps of actor/errands.js (axe, cut the foot, wait for the fall, gather what the work made, put the logs in a chest). */
    this.fellSteps = fellSteps;
  }

  /**
   * Command. The actor of a villager's creature: made on its first ask, on the creature's own body, with a pack of the given items.
   *
   * @param {{body: object}} mob - the villager's creature (mobs.js)
   * @param {Array<[string, number?]>} [pack] - [item key, count] given at the first ask
   * @returns {import("../../actor/actor.js").Actor}
   */
  actorOf(mob, pack = []) {
    if (!this.actors.has(mob)) {
      const inventory = new Inventory();
      pack.forEach(([key, n = 1], i) => { inventory.slots[i] = newStack(ITEM[key], n); });
      this.actors.set(mob, new Actor({realm: this.realm, body: mob.body, inventory}));
    }
    return this.actors.get(mob);
  }

  /** Query. The bare soil cells within a few blocks of a villager's feet, nearest first (bareSoilNear). */
  soilBeside(mob) { return bareSoilNear((x, y, z) => this.rt.g.world.getBlock(x, y, z), [mob.body.x, mob.body.y, mob.body.z]); }

  /**
   * Command. Starts an errand for a villager's actor. A walk step needs the villager's entry (life.js) so the body layer can walk it (bodyWalker: entry.goTo).
   * @param {import("../../actor/actor.js").Actor} actor @param {Array} steps @param {object} [entry] - the villager's entry, for walk steps @returns {Errand}
   */
  start(actor, steps, entry = null) {
    if (!this.enabled) throw new Error("the actor layer is off (rt.actors.enabled is false)");
    const errand = new Errand(actor, steps, entry ? bodyWalker(entry) : null);
    errand.entry = entry;
    this.errands.add(errand);
    return errand;
  }

  /** Query. The walk steps that put a body within reach of a cell (standSpotFor on the real world), for `cropSteps(..., {near})`. */
  near = cell => [{label: `walk to within reach of ${cell.x},${cell.y},${cell.z}`, walk: a => standSpotFor(this.rt.g.world, cell, a.feet)}];

  /** Query. The walk steps that put a body onto a cell's column (where a harvest lies), for `cropSteps(..., {onto})`. */
  onto = cell => [{label: `walk onto ${cell.x},${cell.y},${cell.z}`, walk: () => ({x: cell.x + 0.5, y: cell.y, z: cell.z + 0.5})}];

  /** Command. One frame: advances every errand under way by dt seconds (a finished or refused one is dropped from the list; the caller holds it to read its log or `failed`). */
  update(dt) {
    if (!this.enabled) return;
    for (const errand of this.errands) {
      errand.update(dt);
      if (errand.over) this.errands.delete(errand);
    }
  }
}
