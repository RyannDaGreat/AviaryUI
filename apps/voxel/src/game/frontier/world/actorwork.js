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
import {eyeOf, distance, blockedBetween, nearestPoint, nearestPointOnBody} from "../../actor/reach.js";
import {mobReachOf} from "../../mobwork.js";
import {pickable, PICKUP_RADIUS, PICKUP_BODY_HEIGHT} from "../../droplist.js";
import {standLevels, BODY} from "./walk.js";
import {statsSince, splits} from "./bodies.js";
import {TradeErrands} from "./tradeerrands.js";
import {HuntErrands} from "./huntrun.js";
import {PitErrands} from "./pitdig.js";
import {ARRIVED_GAP} from "./bodies.js";
import {PLAYER} from "../../player.js";
import {MendErrands} from "./mendrun.js";
import {TORCH_KEY} from "./torchchain.js";
import {guarded, reportLoudly} from "./systems.js";

/**
 * Pure function. How far up a ladder ride (0..1) is after dt more seconds at the player's climbing speed (player.js PLAYER.climb).
 * @param {{y0: number, y1: number, u: number}} climb @param {number} dt @returns {number}
 * @example climbedTo({y0: 36, y1: 41, u: 0}, 1) // 0.68 (3.4 blocks a second up a 5 block ladder)
 * @example climbedTo({y0: 41, y1: 36, u: 0.9}, 1) // 1
 */
export const climbedTo = ({y0, y1, u}, dt) => Math.min(1, u + dt * PLAYER.climb / Math.abs(y1 - y0));

/**
 * Pure function. The seconds of dt a ladder ride did not need: those past the top (0 while it goes on).
 * @param {{y0: number, y1: number, u: number}} climb @param {number} dt @returns {number}
 * @example climbSpare({y0: 36, y1: 41, u: 0.9}, 1) // 0.853 (0.5 blocks left take 0.147 s at 3.4 blocks a second: the rest of the second is spare)
 * @example climbSpare({y0: 36, y1: 41, u: 0}, 1) // 0
 */
export const climbSpare = ({y0, y1, u}, dt) => Math.max(0, dt - (1 - u) * Math.abs(y1 - y0) / PLAYER.climb);

/** Blocks sideways a bare soil cell may be from a villager's feet to be picked as the cell to work (within the player's reach, actor/reach.js). Not approved by owner. */
const SOIL_SEARCH = 3;

/** Blocks of the player's reach kept in hand when a spot is picked: the body arrives within 0.6 blocks of the point (bodies.js GO_WITHIN) and the eye is above the feet, so the spot must not be at the very edge of the reach. Not approved by owner. */
const ARRIVE_SLACK = 1.2;
/** Blocks below and above a cell to look for a place to stand (a step down or a hop up). */
const STAND_BELOW = 3, STAND_ABOVE = 1;
/** Blocks off the middle of a cell the body may stand and still take a drop lying anywhere in that cell: the pickup radius less the farthest a drop can be from the middle (a corner, 0.707 across, and the cell's floor, PICKUP_BODY_HEIGHT above the feet). */
const IN_CELL_PICKUP = PICKUP_RADIUS - Math.hypot(Math.SQRT1_2, PICKUP_BODY_HEIGHT);

/** Game seconds in one step of the villagers' errands in a frame (the farm's own ERRAND_STEP, fieldwork.js): a frame at x10 is many game seconds and the jobs, arrows and drops of the actors are stepped in pieces of at most this. Not approved by owner. */
const ACTOR_STEP = 0.5;
/** Game seconds a villager whose part of the pass threw waits before his owner tries him again (not approved by the owner: so a fault is not met again every frame). */
export const FAULT_RETRY_SECONDS = 30;

/**
 * Query. Where a body can stand to touch a cell: the standable point (walk.js `standLevels`: the real collision boxes) near the cell that is within the player's reach
 * (less ARRIVE_SLACK) of it and sees it, nearest to where the body is. Null when there is none (the caller says "no place to stand").
 *
 * @param {{getBlock: Function}} world
 * @param {{x: number, y: number, z: number}} cell - the block to touch
 * @param {number[]} from - [x, y, z] the body's feet now
 * @param {Array<{x: number, y: number, z: number}>} [keepClear] - more cells the body must not stand in (a hole it is to mend: it is no floor to walk to)
 * @returns {{x: number, y: number, z: number}|null} the feet position to walk to
 *
 * @example standSpotFor(world, {x: 5, y: 40, z: 5}, [0.5, 40, 0.5]) // {x: 3.5, y: 40, z: 4.5}
 */
export const standSpotFor = (world, cell, from, keepClear = []) => standSpotAmong(world, {
  column: cell, nearestTo: eye => nearestPoint(cell, eye), range: REACH.survival - ARRIVE_SLACK, from, except: [cell],
  skip: spot => [cell, ...keepClear].some(c => insideCell(spot, c)),
});

/**
 * Pure function. Whether a standing point is inside a cell: the same column and the feet from one block below its floor to its top.
 * @param {{x: number, y: number, z: number}} spot - feet @param {{x: number, y: number, z: number}} cell
 * @example insideCell({x: 5.5, y: 40, z: 5.5}, {x: 5, y: 40, z: 5}) // true
 * @example insideCell({x: 6.5, y: 40, z: 5.5}, {x: 5, y: 40, z: 5}) // false (the next column)
 */
export const insideCell = (spot, cell) => Math.floor(spot.x) === cell.x && Math.floor(spot.z) === cell.z && spot.y <= cell.y + 1 && spot.y > cell.y - 1;

/**
 * Query. Where a body can stand to pick up a drop: a standable point (walk.js `standLevels`) in the 3 x 3 columns round the drop from where the player's own pick-up (droplist.js `pickable`) takes it,
 * nearest to where the body is, never inside a cell of `keepClear` (a drop that lies in a hole is picked up from beside the hole, not from inside it). Null when there is none.
 * @param {{getBlock: Function}} world @param {{x: number, y: number, z: number}} drop - the drop's body @param {number[]} from - [x, y, z] the body's feet now
 * @param {Array<{x: number, y: number, z: number}>} [keepClear] @returns {{x: number, y: number, z: number}|null}
 * @example standSpotForDrop(world, {x: 5.5, y: 40.3, z: 5.5}, [0.5, 40, 0.5], [{x: 5, y: 40, z: 5}]) // {x: 4.5, y: 40, z: 5.5}
 */
export function standSpotForDrop(world, drop, from, keepClear = []) {
  const found = [], cx = Math.floor(drop.x), cz = Math.floor(drop.z);
  for (let x = cx - 1; x <= cx + 1; x++) for (let z = cz - 1; z <= cz + 1; z++) for (const y of standLevels(world, x, z, Math.floor(drop.y) - STAND_BELOW, Math.floor(drop.y) + STAND_ABOVE)) {
    const spot = {x: x + 0.5, y, z: z + 0.5};
    if (keepClear.some(c => insideCell(spot, c)) || !pickable({age: Infinity, body: drop}, [spot.x, spot.y, spot.z])) continue;
    const within = PICKUP_RADIUS - Math.hypot(spot.x - drop.x, spot.y + PICKUP_BODY_HEIGHT - drop.y, spot.z - drop.z); // how far off the spot the body may stand and still take the drop: the walk arrives within this (the pick-up that follows takes no time)
    found.push({spot: {...spot, within, inRadius: true}, d: Math.hypot(spot.x - from[0], spot.z - from[2], (spot.y - from[1]) * 2)});
  }
  return found.length ? found.sort((p, q) => p.d - q.d)[0].spot : null;
}

/**
 * Query. The walk step to a drop (a drop of the DropList: `{body, removed?}`): the standing place of standSpotForDrop (a level a body can stand at, from which the player's pick-up takes the drop, whether the drop lies on the ground, on a
 * heap of logs a block up, or is still falling), worked out again whenever the drop has moved REPLAN_AFTER blocks; the walk ends as soon as the body is within the pickup radius of it (the player picks a drop up on his way past).
 * Refuses ("no place to stand within reach", by the errand) when no standing place takes the drop.
 * @param {{getBlock: Function}} world @param {{body: {x: number, y: number, z: number}, removed?: boolean}} drop @param {{x: number, y: number, z: number}} cell - the cell the drop lies in (the label)
 * @returns {Array<{label: string, walk: Function, reached: Function, respot: Function}>}
 * @example dropStep(world, {body: {x: 5.5, y: 42.5, z: 5.5}}, {x: 5, y: 42, z: 5})[0].label // "walk onto 5,42,5"
 */
export function dropStep(world, drop, cell) {
  let at = [drop.body.x, drop.body.y, drop.body.z]; // where the drop was when the spot was last worked out
  const spotFor = a => { at = [drop.body.x, drop.body.y, drop.body.z]; return standSpotForDrop(world, drop.body, a.feet); };
  return [{
    label: `walk onto ${cell.x},${cell.y},${cell.z}`, walk: spotFor,
    reached: a => !drop.removed && pickable({age: Infinity, body: drop.body}, a.feet),
    respot: a => (Math.hypot(drop.body.x - at[0], drop.body.y - at[1], drop.body.z - at[2]) >= REPLAN_AFTER ? spotFor(a) : null),
  }];
}

/**
 * Query. The general form of `standSpotFor`: the standable point (walk.js `standLevels`) round a column of cells whose eye is within `range` of the nearest point of the thing to touch
 * and sees that point, nearest to where the body is. Null when there is none.
 *
 * @param {{getBlock: Function}} world
 * @param {{column: {x: number, y: number, z: number}, nearestTo: (eye: number[]) => number[], range: number, from: number[], except?: Array, skip?: (spot) => boolean}} what - `column`: the cell the search is centred on; `nearestTo(eye)`: the point of the thing nearest to an eye; `range`: blocks the eye may be from it; `except`: cells the sight line may cross; `skip(spot)`: spots not to stand on
 * @returns {{x: number, y: number, z: number}|null}
 *
 * @example standSpotAmong(world, {column: {x: 5, y: 40, z: 5}, nearestTo: eye => [5.5, 40.5, 5.5], range: 2, from: [0.5, 40, 0.5]}) // {x: 3.5, y: 40, z: 5.5}
 */
export function standSpotAmong(world, {column, nearestTo, range, from, except = [], skip = () => false, span = Math.ceil(range)}) {
  const found = [];
  for (let dx = -span; dx <= span; dx++) for (let dz = -span; dz <= span; dz++) {
    const x = column.x + dx, z = column.z + dz;
    for (const y of standLevels(world, x, z, column.y - STAND_BELOW, column.y + STAND_ABOVE)) {
      const spot = {x: x + 0.5, y, z: z + 0.5}, eye = eyeOf(spot), seen = nearestTo(eye);
      if (skip(spot)) continue;
      if (distance(eye, seen) > range || blockedBetween((bx, by, bz) => world.getBlock(bx, by, bz), eye, seen, except)) continue;
      found.push({spot, d: Math.hypot(spot.x - from[0], spot.z - from[2], (spot.y - from[1]) * 2)});
    }
  }
  return found.length ? found.sort((p, q) => p.d - q.d)[0].spot : null;
}

/** Blocks a creature may move from where a stand spot was worked out before the spot is worked out again (the body layer is asked afresh each time). Not approved by owner. */
const REPLAN_AFTER = 1;
/**
 * Blocks either side of the middle of the search for a stand spot near a creature. A hard reason: the search looks at every cell of a square and sends a sight line from each, so its cost grows with the
 * square of its side; for a creature far off (a bow's range) the square is centred on the line from the creature to the body, at the range, not round the creature.
 */
const SEARCH_BAND = 4;

/**
 * Query. The walk step that brings a body within reach of a CREATURE and keeps up with it: the spot is a standable point within `reachOf(actor)` (less ARRIVE_SLACK) of the nearest point of its body
 * with a clear line of sight (as the actor's own `mustTouchMob` asks); while the body walks the spot is worked out again whenever the creature has moved REPLAN_AFTER blocks; and the walk ends as soon
 * as the creature is within reach and in sight, wherever the body is (a creature that walks up to it needs no more walking). It does not catch a creature that outruns the body: the walk's patience
 * (errands.js walkPatience) runs out and the errand says so.
 *
 * @param {{getBlock: Function}} world
 * @param {{body: {x: number, y: number, z: number, w: number, h: number}, removed?: boolean, health: number}} mob
 * @param {(actor) => number} reachOf - blocks the actor's hand reaches a creature (the player's mobReachOf for what it holds), or how near the caller wants it
 * @param {boolean} [carcass] - the creature is dead and lies there (carcass.js): the walk ends beside it, health or no
 * @returns {{label: string, walk: Function, reached: Function, respot: Function}}
 *
 * @example nearMobStep(world, deer, a => 3).label // "walk to within reach of the deer"
 */
export function nearMobStep(world, mob, reachOf, carcass = false) {
  let at = [mob.body.x, mob.body.z]; // where the creature was when the spot was last worked out; before the first spot it is where it is now (a creature already in reach at the first look has no spot, and respot read null: TypeError)
  const spotFor = (a, from) => {
    at = [mob.body.x, mob.body.z];
    const range = reachOf(a) - ARRIVE_SLACK, b = mob.body, away = Math.hypot(from[0] - b.x, from[2] - b.z), back = Math.min(away, Math.max(0, range - SEARCH_BAND));
    const centre = (y) => ({x: Math.floor(b.x + (from[0] - b.x) / (away || 1) * back), y: Math.floor(y), z: Math.floor(b.z + (from[2] - b.z) / (away || 1) * back)});
    const ask = y => standSpotAmong(world, {
      column: centre(y), nearestTo: eye => nearestPointOnBody(b, eye), range, from, span: Math.min(Math.ceil(range), SEARCH_BAND),
      skip: spot => Math.abs(spot.x - b.x) < (b.w + BODY.w) / 2 && Math.abs(spot.z - b.z) < (b.w + BODY.w) / 2, // not inside the creature
    });
    return ask(b.y) ?? (back > 0 ? ask(from[1]) : null); // far from it the ground may lie at the hunter's level, not the creature's
  };
  const inReach = a => {
    const eye = eyeOf(a.body), point = nearestPointOnBody(mob.body, eye);
    return distance(eye, point) <= reachOf(a) - ARRIVE_SLACK && !blockedBetween((x, y, z) => world.getBlock(x, y, z), eye, point);
  };
  return {
    label: "walk to within reach of the creature", at: mob,
    walk: a => inReach(a) ? {x: a.body.x, y: a.body.y, z: a.body.z} : spotFor(a, a.feet),
    reached: a => !mob.removed && (carcass || mob.health > 0) && inReach(a),
    respot: a => (Math.hypot(mob.body.x - at[0], mob.body.z - at[1]) >= REPLAN_AFTER ? spotFor(a, a.feet) : null),
  };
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
  return {step(actor, spot, dt = 0, late = 0) {
    if (asked !== spot) {
      asked = spot; entry.goResult = null; entry.goTo = {x: spot.x, z: spot.z, y: spot.y, ...(entry.goTo?.doing !== undefined && {doing: entry.goTo.doing}) /* the card keeps the errand's words across the new request (hold sets them each frame) */, ...(spot.within !== undefined && {within: spot.within}), ...(spot.inRadius && {inRadius: true}), ...(spot.climb && {climb: {...spot.climb, u: 0}})};
      return {arrived: false, blocked: false};
    }
    const r = entry.goResult, climb = entry.goTo?.climb;
    let spare = Math.max(0, dt + (r?.idle ?? 0) - late);
    if (climb) { // a ladder: once the body stands at it (the body layer's own rule) it rides it at the player's climbing speed
      spare = 0;
      if (r?.gap <= ARRIVED_GAP) { spare = climbSpare(climb, dt); climb.u = climbedTo(climb, dt); } // the ride ended inside this frame: what is left of the frame is the next step's
      if (climb.u < 1) return {arrived: false, blocked: !!r?.blocked, reason: r?.reason, code: r?.code};
    }
    if (r?.arrived) return {arrived: true, blocked: false, spare}; // the request stays: the body stands at the spot while the jobs that follow run. The body moved in the frame that has passed since the last call (the errands run before the bodies): its idle seconds, this whole frame, less what had passed before the walk was asked, are the next step's
    return {arrived: false, blocked: !!r?.blocked, reason: r?.reason, code: r?.code};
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
    /** Frames run (update calls), and per actor the seconds its last errand left unused and the frame it ended in: the next errand of the actor is given them (start). */
    this.frameNo = 0; this.spares = new Map();
    /** Causes of villager faults already reported (guard: one report per villager and cause) and how many faults there were in all (the page and the tests read the count). */
    this.faults = new Set(); this.faultCount = 0;
    /** Person id -> the clock second until which his run that threw (guardEach) is not started again (cooling). */
    this.retryAt = new Map();
    /**
     * THE SWITCH, off. While off no errand can start and update() does nothing, so no villager in the real game is driven by the
     * actor layer (acts2's farm crew keeps the farm). Whoever merges the two sets `rt.actors.enabled = true`. Tests and the browser run set it.
     */
    this.enabled = false;
    /** The jobs whose working stretches are errands of the player's verbs (tradeerrands.js) instead of the rig's drawn plans, while `enabled`. Mutated by `enable`. */
    this.jobs = new Set();
    /** @type {Map<number, import("../../actor/actor.js").Actor>} a person's actor (its pack lasts when the creature is made again) */
    this.byPerson = new Map();
    this.trades = new TradeErrands(this);
    this.hunts = new HuntErrands(this);
    this.pits = new PitErrands(this);
    /** A hole in a house is mended by its household with the player's verbs (mendrun.js): not behind the switch, the default game does it. */
    this.mends = new MendErrands(this);
    if (globalThis.__frontierActors) this.enable(true, globalThis.__frontierActors); // a test or browser run with the switch on from the start (set before the world is made): the jobs' sites are read once, as the rounds are made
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

  /**
   * Command. Switches the actor layer on or off and says which jobs work by errands. Mutates this. Switch it on BEFORE the town's villagers are made (the rounds and the woods are read once).
   * @param {boolean} on @param {string[]} [jobs] @example rt.actors.enable(true, ["woodcutter"])
   */
  enable(on, jobs = []) { this.enabled = on; this.jobs = new Set(jobs); }

  /** Query. Whether a job's stretches are errands of the actor layer now. @param {string} job @example rt.actors.converted("woodcutter") // false until enabled for it */
  converted(job) { return this.enabled && this.jobs.has(job); }

  /**
   * Query. Whether a villager's pack holds a light he could place as a player would (a torch). The day layer reads it: too dark to work is not the end of the work for a person who holds one (day/emergent.js after).
   * @param {number} personId @returns {boolean}
   * @example rt.actors.holdsLight(654) // true when the miner's pack has a torch, false for a person with no actor
   */
  holdsLight(personId) { return (this.byPerson.get(personId)?.count(TORCH_KEY) ?? 0) > 0; }

  /**
   * Command. The actor of a villager (their pack lasts through the creature being dropped and made again, the actor takes the body of the creature they have now).
   * @param {{person: {id: number}, mob: {body: object}}} entry - the villager's entry (life.js) @param {Array<[string, number?]>} [pack] - given at the first ask @returns {import("../../actor/actor.js").Actor}
   */
  actorOfPerson(entry, pack = []) {
    const id = entry.person.id;
    const fresh = !this.byPerson.has(id), conjure = !this.rt.packsOn; // a sim with pack commands conjures no kit: the trade tools come from the person's store (packdesk.js issueKit), other kit items are not given
    if (fresh) {
      const inventory = new Inventory();
      if (conjure) pack.forEach(([key, n = 1], i) => { inventory.slots[i] = newStack(ITEM[key], n); });
      this.byPerson.set(id, new Actor({realm: this.realm, body: entry.mob.body, inventory}));
    }
    const actor = this.byPerson.get(id);
    actor.body = entry.mob.body; actor.yaw = entry.mob.yaw ?? actor.yaw;
    this.rt.packs?.watch(actor, id, entry.person.home?.head ?? id); // packdesk.js: a sim with pack commands hears what this body carries (asked every time: the first state may come after the actor)
    if (fresh) this.rt.packs?.issueKit(actor, pack);
    return actor;
  }

  /**
   * Command. Runs one villager's part of the actor pass so that a fault stays his. A throw (a bug, a crate that is not there) is counted (faultCount), reported loudly once per villager and cause (the console, the
   * page's error handler, a red line on the panel) and handed to `fallback`; the pass goes on for everybody else. Before this a throwing PitErrands.begin ended the whole pass every frame: no errand of any villager advanced.
   *
   * @param {string} name - who and what, for the report ("pit miner Vera Underhill (724)") @param {() => any} run @param {(error: Error) => any} fallback - what the villager's part does instead (see `fault`)
   * @returns {any} what run returned, or what fallback returned
   */
  guard(name, run, fallback) {
    return guarded(name, () => run(), this.faults, error => { this.faultCount++; return fallback(error); }, (n, error) => { reportLoudly(n, error); this.rt.hud?.systemFailed(n, error); });
  }

  /**
   * Command. What a villager's part does when it threw: his errand (if any) is stopped and its walk released, he tries again after FAULT_RETRY_SECONDS (`s.retryAt`, honoured by the three owners), his card says why and the town log
   * says so once per cause. Mutates the errands set, his state `s`, his card and the town log.
   * @param {object} e - his avatar entry @param {{errand: object|null, retryAt?: number}} s - his state in his errand owner @param {Error} error
   */
  fault(e, s, error) {
    if (s.errand) { this.cancel(s.errand); s.errand = null; }
    s.retryAt = this.rt.clock + FAULT_RETRY_SECONDS;
    this.bookFault(e, error);
  }

  /**
   * Command. Puts a fault on the villager's card ("cannot work: why") and books it once per person and cause in the town log (kind "stuck"). Mutates his card and the town log.
   * @param {object} e - his avatar entry @param {Error} error
   */
  bookFault(e, error) {
    const rt = this.rt, why = error?.message ?? String(error);
    if (e.goTo) e.goTo.doing = `cannot work: ${why}`;
    const key = `${e.person.id}:fault:${why}`;
    if (this.faults.has(key)) return;
    this.faults.add(key);
    rt.events.push({kind: "stuck", day: rt.state?.snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text: `${e.person.name} cannot do his work: ${why}`, body: true});
  }

  /**
   * Command. Steps every run of an owner's map (id -> {errand, e, ...}) so that a run that throws ends ALONE: before, one throw in a mend, a firing or an unfed errand ended `update` for every villager every frame (and these
   * loops run before the trades, pits and hunts start). The throw is reported loudly once per person and cause (guard: the console, the page's error handler, the red panel line), the run's errand (and `bring`) is released,
   * the run leaves its map, his card says "cannot work: why", the town log says it once, and he is not started again for FAULT_RETRY_SECONDS (`cooling`, read by the owners' starts). This isolates a fault; it does not fix it.
   * Mutates the map, the person's card, his actor's job, `retryAt`, the town log.
   *
   * @param {string} label - the kind of run, for the report ("mend") @param {Map<number, {errand: object, e: object}>} runs - the owner's map; iterated over a copy
   * @param {(id: number, run: object) => void} step - one frame of one run @param {(id: number, run: object) => void} [onFault] - the owner's own cleanup, called before the run leaves the map
   * @example work.guardEach("mend", mends.running, (id, run) => mends.follow(id, run, dt)) // a run that throws leaves mends.running, the others are still followed
   */
  guardEach(label, runs, step, onFault = null) {
    for (const [id, run] of [...runs]) {
      this.guard(`${label} ${run.e.person.name} (${id})`, () => step(id, run), error => {
        onFault?.(id, run);
        for (const errand of [run.errand, run.bring]) if (errand) { errand.walker?.release?.(); errand.actor.job = null; }
        runs.delete(id); this.rt.avatars.notes?.delete(id);
        this.retryAt.set(id, this.rt.clock + FAULT_RETRY_SECONDS);
        this.bookFault(run.e, error);
      });
    }
  }

  /** Query. Whether a villager's run threw less than FAULT_RETRY_SECONDS ago (guardEach): the owners do not start him again yet. @param {number} id @example work.cooling(724) // true for 30 s after his mend threw */
  cooling(id) { return (this.retryAt.get(id) ?? 0) > this.rt.clock; }

  /** Command. Stops an errand now (its walk is released, the job under way is dropped) and removes it from the list. Mutates the errand and this. @param {Errand} errand */
  cancel(errand) { errand.walker?.release?.(); errand.actor.job = null; this.errands.delete(errand); }

  /**
   * Command. Ends the errand of every villager in a desk's `states` who is no longer one of the desk's jobs (his job changed while an errand was under way): the desk's tick looks only at its own jobs, so nobody would ever follow that
   * errand again, and the person's actor would stay mid-step with `actor.job` set ("is busy" for every other system, the steps[-1] crash that stopped fieldwork on the page). Cancels the errand and asks the desk to finish it (a cut, not a failure). Mutates the errands and what `finish` mutates.
   * @param {Map<number, {errand: object|null}>} states - the desk's state by person id @param {(e: object) => boolean} isMine - whether the villager's entry is still one of the desk's @param {(e: object, s: object, why: null, cut: string) => void} finish - the desk's finish
   * @example work.releaseFormer(desk.states, e => e.person.job === "woodcutter", (e, s, why, cut) => desk.finish(e, s, why, cut)) // a woodcutter turned farmer loses his axe errand and his actor is free
   */
  releaseFormer(states, isMine, finish) {
    for (const [id, s] of states) {
      const e = this.rt.avatars.entries.get(id);
      if (!s.errand || !e || isMine(e)) continue;
      this.cancel(s.errand);
      finish(e, s, null, "his job changed: the errand ended");
    }
  }

  /**
   * Command. Puts the errand's words on the card of a villager the errand owns, and keeps his body where it stands until the errand's first walk. Before the first walk (a step that makes or notes something, no walk yet) the body has no request,
   * so the day sends it to its own place and the card says the day's word ("heading to the market stall") while the hands work; with a request at his own spot he stays and the card says what he does. Mutates `e.goTo` (made if there is none).
   * @param {object} e - the villager's entry (with a creature) @param {string} doing - the card's words
   * @example work.hold(entry, "is making a crate by hand") // entry.goTo = {x: 801.5, z: 303.5, y: 41, doing: "is making a crate by hand"} when it had none
   */
  hold(e, doing) {
    const b = e.mob.body;
    e.goTo ??= {x: b.x, z: b.z, y: b.y};
    e.goTo.doing = doing;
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
    const last = this.spares.get(actor); this.spares.delete(actor);
    if (this.restarting) errand.restartedIn = this.frameNo; // started in the frame the last one ended in: the frame's seconds are not given again (the credit is what the last one left of this frame)
    if (last && this.frameNo - last.frame <= 1) errand.credit = last.spare - (this.restarting ? this.dt : 0); // the actor's last errand ended in the frame just run and did not need all of it: this one starts where that stopped, so the seconds of work between errands do not depend on the frame length
    errand.bodyStart = {...entry?.bd?.stats}; // the body's account of its seconds when the errand began: bodySeconds reads the difference
    this.errands.add(errand);
    return errand;
  }

  /**
   * Query. The game seconds the villager's body spent moving, standing, blocked (no route) and resting since this errand began: moving and waiting are separate. Zeros for an errand without a body.
   * @param {Errand} errand @returns {{moving: number, standing: number, blocked: number, resting: number}}
   * @example rt.actors.bodySeconds(errand) // {moving: 41.2, standing: 6.5, blocked: 0, resting: 0}
   */
  bodySeconds(errand) { return statsSince(errand.entry?.bd?.stats, errand.bodyStart); }

  /** Query. The walk steps that put a body within reach of a cell (standSpotFor on the real world), for `cropSteps(..., {near})`. `keepClear`: more cells the body must not stand in. */
  near = (cell, keepClear = []) => [{label: `walk to within reach of ${cell.x},${cell.y},${cell.z}`, at: cell, walk: a => standSpotFor(this.rt.g.world, cell, a.feet, keepClear), can: a => a.touchProblem(cell) === null}];

  /** Query. The walk step that puts a body where it picks up a drop (standSpotForDrop on the real world); no place is a refusal (errands.js startWalk). `keepClear`: cells the body must not stand in. */
  nextToDrop = (drop, keepClear = []) => [{label: `walk to the drop at ${Math.floor(drop.x)},${Math.floor(drop.y)},${Math.floor(drop.z)}`, walk: a => standSpotForDrop(this.rt.g.world, drop, a.feet, keepClear)}];

  /**
   * Query. The walk steps that put a body within the reach of a CREATURE (the actor's hand: 3 blocks bare, the held item's reach otherwise, never more than a block's) and keep up with it while it moves
   * (nearMobStep). Given a creature (a mob with a body) it follows that creature; given a cell (farm1's first form) it is the walk to a creature standing still there: the cell's reach, as `near`.
   * @param {object} target - a mob, or a cell {x, y, z}
   * @example rt.actors.nearMob(hen) // [{label: "walk to within reach of the creature", walk, reached, respot}]
   */
  nearMob = target => target.body
    ? [nearMobStep(this.rt.g.world, target, a => mobReachOf(REACH.survival, a.held))]
    : [{label: `walk to within reach of ${target.x},${target.y},${target.z}`, at: target, walk: a => standSpotAmong(this.rt.g.world, {
      column: target, nearestTo: eye => nearestPoint(target, eye), range: mobReachOf(REACH.survival, a.held) - ARRIVE_SLACK, from: a.feet}) }];

  /**
   * Query. The walk steps that put a body where a harvest lies, for `cropSteps(..., {onto})` and `fellSteps`: with the DROP given (a drop that lies, or still falls, in the cell) the body walks to a place it can stand on
   * from which the player's pick-up takes the drop (dropStep); without it, onto the cell's column, arriving within IN_CELL_PICKUP of the middle (the pick-up that follows takes no time).
   */
  onto = (cell, drop = null) => drop ? dropStep(this.rt.g.world, drop, cell) : [{label: `walk onto ${cell.x},${cell.y},${cell.z}`, walk: () => ({x: cell.x + 0.5, y: cell.y, z: cell.z + 0.5, within: IN_CELL_PICKUP, inRadius: true})}];

  /**
   * Command. One frame of the real clock at a game speed: the actors live in GAME seconds (dt * speed, as the bodies do in life.js), taken in steps of at most ACTOR_STEP. Calls `update` for each; the same town does the same work per game day at x1, x2, x5 and x10.
   * @param {number} dt - real seconds of the frame @param {number} speed - the game speed (rt.speed: 1, 2, 5, 10; 0 is paused)
   * @example work.frame(0.1, 10) // update(0.5), update(0.5)
   */
  frame(dt, speed) { const {n, h} = splits(dt * speed, ACTOR_STEP); for (let i = 0; i < n; i++) this.update(h); }

  /** Command. The owners of errands (trades, hunts, pits) look at their villagers: one whose errand is over is given the next. Mutates the errands set (start). */
  startNext(dt) { this.trades.tick(dt, this.restarting); this.hunts.tick(); this.pits.tick(); }

  /**
   * Command. One frame: advances every errand under way by dt seconds (a finished or refused one is dropped from the list; the caller holds it to read its log or `failed`).
   * An errand that ends inside the frame is followed AT ONCE by the next of its owner (startNext), which is updated in the same frame with the seconds the first left: the body walks on in this frame's body step, so the next errand does not wait for the next frame (a whole frame lost for every errand: 0.5 s at tick 0.5). The next errand of an errand started this way waits for the next frame (one hop, so a refusing owner cannot spin a frame).
   * @param {number} dt - game seconds of the frame
   */
  update(dt) {
    this.realm.tick?.(dt); // the look of what is under way (bobbers) goes on while the errands are off, so a line never stays out
    this.mends.update(dt);
    this.rt.bakes?.stepFirings(dt); // the baker's fired batch (switch kilnFire; homebake.js)
    this.rt.unfed?.update(dt); // the hungry unfed pick wild food with their hands (day/unfed.js step E): like a mend, not behind the switch
    if (!this.enabled) return;
    this.startNext(dt);
    this.frameNo++; this.dt = dt;
    for (const errand of this.errands) {
      const who = errand.entry?.person;
      this.guard(`errand of ${who?.job} ${who?.name} (${who?.id})`, () => errand.update(dt), error => { errand.walker?.release?.(); errand.actor.job = null; errand.failed ??= {label: "the errand", why: `a fault: ${error.message}`}; }); // a fault ends only this errand, with the reason in `failed` (his owner puts it on his card)
      if (!errand.over) continue;
      this.errands.delete(errand); this.spares.set(errand.actor, {frame: this.frameNo, spare: errand.spare});
      if (errand.restartedIn !== this.frameNo) { this.restarting = true; this.startNext(dt); this.restarting = false; }
    }
  }
}
