/**
 * Errands: a list of steps an Actor does one after the other, each a Job of the actor (actor.js), with the clock of the game. A step that is refused stops the
 * errand and says which step and why (`failed`): it is never skipped. The trades (farmer, builder, miner, smith) are errands made of the player's verbs.
 */
import {ActorRefusal} from "./actor.js";
import {PICKUP_DELAY} from "../droplist.js";

/** Seconds past the player's pickup delay an actor waits for a harvest to settle before it picks it up (a drop flies out and lands first). Not approved by owner. */
const SETTLE_SLACK = 0.1;

/**
 * A walk that has not arrived after (straight distance / WALK_SLOWEST x WALK_DETOUR + WALK_GRACE) seconds fails. A hard reason: the body layer has no timeout (a spot it can reach
 * horizontally but never "arrives" at, such as one far above or below the ground, would hold the body and the errand for ever). The figures are invented, not approved by owner:
 * the slowest pace of a walker (blocks per second), how many times the straight way a route may be at most, and the seconds of grace for turning and doors.
 */
const WALK_SLOWEST = 1, WALK_DETOUR = 3, WALK_GRACE = 10;

/**
 * Pure function. Seconds a walk of a given straight distance is given before it fails.
 *
 * @example walkPatience(10) // 40
 */
export const walkPatience = distance => distance / WALK_SLOWEST * WALK_DETOUR + WALK_GRACE;

/**
 * A step is `{label, job: (actor) => Job}`, or an expansion `{label, steps: (actor) => [step]}` (replaced by the steps it returns when its turn comes), or a walk `{label, walk: (actor) => {x, y, z}}` (the feet position to stand at; the errand asks its walker to take the
 * body there and goes on when it has arrived). The errand starts the next step when the actor is idle, and the step's effect lands when its seconds are up.
 * A walker is `{step(actor, spot, dt) => {arrived, blocked, reason?}, release?()}`, called each frame: the first call with a new spot asks the body to go there; later calls say whether it has arrived (the body is HELD at the spot while the jobs after the walk run, so it does not wander off; `release` gives it back when the errand is over) (Frontier: actorwork.js bodyWalker over bodies.js `entry.goTo`).
 */
export class Errand {
  /**
   * @param {import("./actor.js").Actor} actor
   * @param {Array<{label: string, job?: (actor: import("./actor.js").Actor) => object, walk?: (actor: import("./actor.js").Actor) => object}>} steps
   * @param {{step: Function}} [walker] - needed by a walk step
   */
  constructor(actor, steps, walker = null) {
    this.actor = actor; this.steps = [...steps]; this.walker = walker; this.index = 0; // its own list: a step may be replaced by the steps it expands to
    /** The spot a walk step is taking the body to, or null. */
    this.walking = null;
    /** What each finished step gave: [{label, verb, result}] */
    this.log = [];
    /** {label, why} of the step that was refused, or null. */
    this.failed = null;
  }

  /** Query. Whether every step has been done. */
  get done() { return this.index >= this.steps.length && !this.actor.job && !this.walking; }

  /** Query. Whether the errand has stopped (done or refused). */
  get over() { return this.done || this.failed !== null; }

  /** Query. The label of the step under way, or null. */
  get now() { return this.actor.job || this.walking ? this.steps[this.index - 1].label : null; }

  /**
   * Command. Advances the clock by dt seconds: lets the job under way run, and starts the next step when the actor is idle. A refusal is recorded in `failed`
   * (anything else is a bug and is thrown).
   *
   * @param {number} dt
   */
  update(dt) {
    if (this.over) return;
    try {
      if (this.walking) { this.walkOn(dt); return; }
      const finished = this.actor.update(dt);
      if (finished) this.log.push({label: this.steps[this.index - 1].label, ...finished});
      while (this.steps[this.index]?.steps && !this.actor.job) this.steps.splice(this.index, 1, ...this.steps[this.index].steps(this.actor)); // a step that works out its steps when its turn comes (what lies to gather is known only then)
      if (!this.actor.job && this.index < this.steps.length) {
        const step = this.steps[this.index++];
        if (step.walk) this.startWalk(step); else this.actor.begin(step.job(this.actor));
      }
    } catch (e) {
      if (!(e instanceof ActorRefusal)) throw e;
      this.failed = {label: this.steps[Math.max(0, this.index - 1)].label, why: e.message};
    }
    if (this.over) this.walker?.release?.(); // done or refused: the body goes back to the schedule
  }

  /** Command. Begins a walk step: finds the spot. Refuses when there is no walker or no spot. */
  startWalk(step) {
    if (!this.walker) throw new ActorRefusal("has no way to walk (the errand has no walker)");
    const spot = step.walk(this.actor);
    if (!spot) throw new ActorRefusal("there is no place to stand within reach");
    const b = this.actor.body;
    this.walking = {spot, label: step.label, left: walkPatience(Math.hypot(spot.x - b.x, spot.z - b.z))};
  }

  /** Command. One frame of a walk: the walker moves the body; arrived ends the step (logged), blocked refuses (a route that does not reach is a failure, not a teleport). */
  walkOn(dt) {
    const {spot, label} = this.walking, {arrived, blocked, reason} = this.walker.step(this.actor, spot, dt);
    if (!arrived && (this.walking.left -= dt) < 0) throw new ActorRefusal(`did not arrive at ${spot.x.toFixed(1)},${spot.y},${spot.z.toFixed(1)} in time`);
    if (blocked) throw new ActorRefusal(`cannot walk to ${spot.x.toFixed(1)},${spot.y},${spot.z.toFixed(1)}${reason ? `: ${reason}` : ""}`);
    if (arrived) { this.log.push({label, verb: "walk", result: {spot}}); this.walking = null; }
  }
}

/** The step job that picks up what lies within the player's pickup radius of the actor (takes no time, as the player's walk over a drop). */
const pickUp = a => ({verb: "pickUp", seconds: 0, finish: () => ({got: a.collect()})});

/**
 * Pure function. The steps of one crop cell, the player's way: hoe the soil, sow the seed, (water it), and later cut the ripe crop, pick it up and put it in a chest.
 * The wait for growth is the game's own (sim.js): the caller runs the errand's two halves, `sow` then, when the crop block is ripe, `reap`.
 *
 * @param {{x: number, y: number, z: number}} soil - the block the crop grows on
 * @param {{x: number, y: number, z: number}} chest - a container to carry the harvest to
 * @param {{seed?: string, hoe?: string, near?: (cell) => Array, onto?: (cell) => Array}} [tools] - item keys of the seed and the hoe; `near(cell)` gives the walk steps that put the body within reach of a cell (none by default: the actor is already there); `onto(cell)` gives the walk steps that put the body ON the cell, where a harvest lies (the pickup radius is small)
 * @returns {{sow: Array, reap: Array}}
 *
 * @example cropSteps({x: 2, y: 0, z: 1}, {x: 1, y: 1, z: 3}).sow.map(s => s.label) // ["hoe the soil", "sow the seed"]
 * @example cropSteps({x: 2, y: 0, z: 1}, {x: 1, y: 1, z: 3}).reap.map(s => s.label) // ["cut the crop", "wait for the harvest to settle", "pick up the harvest", "put the harvest in the chest"]
 */
export function cropSteps(soil, chest, {seed = "wheat_seeds", hoe = "copper_hoe", near = () => [], onto = () => []} = {}) {
  const crop = {x: soil.x, y: soil.y + 1, z: soil.z};
  return {
    sow: [
      ...near(soil),
      {label: "hoe the soil", job: a => a.useJob(soil, hoe)},
      {label: "sow the seed", job: a => a.useJob(soil, seed)},
    ],
    reap: [
      ...near(crop),
      {label: "cut the crop", job: a => a.breakJob(crop)},
      {label: "wait for the harvest to settle", job: () => ({verb: "wait", seconds: PICKUP_DELAY + SETTLE_SLACK, finish: () => ({})})},
      ...onto(crop),
      {label: "pick up the harvest", job: pickUp},
      ...near(chest),
      {label: "put the harvest in the chest", job: a => a.putJob(chest, "wheat", a.count("wheat"))},
    ],
  };
}

/**
 * Query. The drop nearest to a point that is not in `before` (the drops that lay there when the work began), as the cell it lies in, or null. With no radius: every drop the work
 * produced counts, wherever it flew or the tree fell. (A drop of the same item that merged into one that was already lying there is that old drop and is not seen as new.)
 *
 * @param {{list: Array<{body: {x: number, y: number, z: number}}>}} drops - the realm's DropList
 * @param {{x: number, y: number, z: number}} from
 * @param {Set<object>} before - the drops that were there at the start
 * @returns {{x: number, y: number, z: number}|null}
 *
 * @example dropCellNear({list: [{body: {x: 2.4, y: 5.1, z: 3.9}}]}, {x: 0, y: 5, z: 0}, new Set()) // {x: 2, y: 5, z: 3}
 */
export function dropCellNear(drops, from, before) {
  let best = null, bestD = Infinity;
  for (const d of drops.list) {
    if (before.has(d)) continue;
    const dist = Math.hypot(d.body.x - from.x, d.body.z - from.z);
    if (dist < bestD) { best = d.body; bestD = dist; }
  }
  return best && {x: Math.floor(best.x), y: Math.floor(best.y), z: Math.floor(best.z)};
}

/**
 * Pure function. The steps of felling one tree the player's way: take the axe in hand, cut every log of its foot (one for a thin trunk, four for a 2x2 one: the last cut severs
 * it), wait while it tips and lands (the seconds the cut said) and for the drops to settle, walk onto each drop that the work made (not those that lay there before) and pick it up until none is left, and put the logs in a chest.
 * The tree comes down in the game's own way (nature/felling.js: it tips away from the cutter), so the logs lie where it fell.
 *
 * @param {Array<{x: number, y: number, z: number}>} foot - the logs standing on the ground, as cells (nature/fellwork.js footOf)
 * @param {{x: number, y: number, z: number}} chest
 * @param {{axe?: string, goods?: string, near?: (cell) => Array, onto?: (cell) => Array}} [options] - axe item key; `goods` the spec put in the chest; `near`, `onto` walk-step makers (none: the actor is already there)
 * @returns {Array} steps
 *
 * @example fellSteps([{x: 0, y: 1, z: 0}], {x: 3, y: 1, z: 3}).map(s => s.label)[0] // "take the axe in hand"
 */
export function fellSteps(foot, chest, {axe = "iron_hatchet", goods = "#log", near = () => [], onto = () => []} = {}) {
  let before = new Set(); // the drops that lay there when the work began
  const gather = {label: "gather what fell", steps: a => {
    const at = dropCellNear(a.realm.drops, {x: a.body.x, z: a.body.z}, before);
    return at ? [...onto(at), {label: "pick it up", job: pickUp}, gather] : [];
  }};
  return [
    {label: "take the axe in hand", job: a => ({verb: "hold", seconds: 0, finish: () => { a.hold(axe); a.lastFelled = null; before = new Set(a.realm.drops.list); return {}; }})},
    ...foot.flatMap(log => [...near(log), {label: `cut the log at ${log.x},${log.y},${log.z}`, job: a => a.breakJob(log)}]),
    {label: "wait for the tree to land", job: a => ({verb: "wait", seconds: a.lastFelled ? a.lastFelled.seconds + PICKUP_DELAY + SETTLE_SLACK : 0, finish: () => ({})})},
    gather,
    ...near(chest),
    {label: "put the logs in the chest", job: a => a.putJob(chest, goods, a.count(goods))},
  ];
}
