/**
 * Errands: a list of steps an Actor does one after the other, each a Job of the actor (actor.js), with the clock of the game. A step that is refused stops the
 * errand and says which step and why (`failed`): it is never skipped. The trades (farmer, builder, miner, smith) are errands made of the player's verbs.
 */
import {ActorRefusal} from "./actor.js";
import {PICKUP_DELAY, pickWait} from "../droplist.js";

/** Seconds past the player's pickup delay an actor waits for a harvest to settle before it picks it up (a drop flies out and lands first). Not approved by owner. */
export const SETTLE_SLACK = 0.1;

/**
 * A walk that has not arrived after (straight distance / WALK_SLOWEST x WALK_DETOUR + WALK_GRACE) seconds fails. A hard reason: the body layer has no timeout (a spot it can reach
 * horizontally but never "arrives" at, such as one far above or below the ground, would hold the body and the errand for ever). The figures are invented, not approved by owner:
 * the slowest pace of a walker (blocks per second), how many times the straight way a route may be at most, and the seconds of grace for turning and doors.
 */
const WALK_SLOWEST = 1, WALK_DETOUR = 3, WALK_GRACE = 10;
/** Blocks within a stand spot the body must come when the act cannot be done from where it stopped (a step's `can`): the spot is a cell centre chosen with reach and sight from it, and the body layer's own arrival (0.6) can leave it at the wall corner of a one-block tunnel with the target out of sight. Not approved by owner. */
const EXACT_WITHIN = 0.1;

/**
 * Pure function. Seconds a walk of a given straight distance is given before it fails.
 *
 * @example walkPatience(10) // 40
 */
export const walkPatience = distance => distance / WALK_SLOWEST * WALK_DETOUR + WALK_GRACE;

/**
 * A step is `{label, job: (actor) => Job}`, or an expansion `{label, steps: (actor) => [step]}` (replaced by the steps it returns when its turn comes), or a walk `{label, walk: (actor) => {x, y, z}}` (the feet position to stand at; the errand asks its walker to take the
 * body there and goes on when it has arrived; a walk toward something that moves may also have `reached(actor)` (true: stop walking, the thing is near enough) and `respot(actor, spot)` (a new spot, or null)). A step marked `optional: true` that is refused is logged as `skipped` with the reason, and the errand goes on; any other refusal ends it. The errand starts the next step when the actor is idle, and the step's effect lands when its seconds are up.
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
    /** Seconds of the frame in which the last step ended that the errand did not need (set when it is over); `credit`: seconds the errand is given on top of its first frame (the spare of the actor's last errand, set by ActorWork.start). */
    this.spare = 0; this.credit = 0;
  }

  /** Query. Whether every step has been done. */
  get done() { return this.index >= this.steps.length && !this.actor.job && !this.walking; }

  /** Query. Whether the errand has stopped (done or refused). */
  get over() { return this.done || this.failed !== null; }

  /** Query. The label of the step under way, or null (also null before this errand has begun a step: the actor's job may be another errand's, and `steps[-1]` does not exist). */
  get now() { return this.index > 0 && (this.actor.job || this.walking) ? this.steps[this.index - 1].label : null; }

  /**
   * Command. Advances the clock by dt seconds: lets the job under way run, and starts the next step when the actor is idle. A refusal is recorded in `failed`
   * (anything else is a bug and is thrown).
   *
   * @param {number} dt
   */
  update(dt) {
    if (this.over) return;
    let left = dt + this.credit; // the seconds of this frame not yet used: a step that ends in the frame hands the rest to the next (a job of no time takes none), so the work goes at the pace of its own seconds at any frame length
    this.credit = 0;
    try {
      while (!this.over) {
        if (this.walking) {
          const spare = this.walkOn(dt, Math.max(0, dt - left)); // the body's walk is its own physics (the body layer runs after the errands in a frame): the walker says on arrival how many seconds it leaves for what comes next
          if (this.walking) break;
          left = spare;
        }
        if (this.actor.job) {
          const finished = this.actor.update(left);
          if (!finished) break;
          this.log.push({label: this.stepOfFinished(finished).label, ...finished});
          left = finished.verb === "shoot" ? 0 : this.actor.spare; // a shot arrow flies on from the end of the frame (arrows.js update runs after the errand): no time is handed on past it
        }
        while (this.steps[this.index]?.steps && !this.actor.job) { this.at = this.steps[this.index]; this.steps.splice(this.index, 1, ...this.at.steps(this.actor)); } // a step that works out its steps when its turn comes (what lies to gather is known only then)
        if (this.index >= this.steps.length) break;
        const step = this.at = this.steps[this.index++];
        if (step.walk) this.startWalk(step); else this.actor.begin(step.job(this.actor));
      }
    } catch (e) {
      if (!(e instanceof ActorRefusal)) throw e;
      if (this.at?.optional) { // a step marked optional (picking up an arrow that fell out of reach): its refusal is LOGGED as skipped, with the reason, and the errand goes on
        this.log.push({label: this.at.label, verb: "skipped", why: e.message});
        this.actor.job = null; this.walking = null; this.at = null;
      } else this.failed = {label: this.at?.label ?? "the errand", why: e.message, code: e.code};
    }
    if (this.over) { this.spare = this.failed ? 0 : left; this.walker?.release?.(); } // done or refused: the body goes back to the schedule; the seconds of the frame the errand did not need go to the next errand of the actor (ActorWork)
  }

  /**
   * Query. The step of this errand whose job the actor just finished. Throws (a fault, not a refusal) when this errand began no job yet: the job was begun by someone else.
   *
   * @param {{verb: string}} finished - what the actor's update returned
   * @returns {{label: string}}
   * @example errand.stepOfFinished({verb: "mine"}) // errand at index 1: its step 0; at index 0: throws "errand "walk" at step 0 (Wren Tanner, miner): the actor finished a job (verb mine) that this errand did not begin"
   */
  stepOfFinished(finished) {
    const step = this.steps[this.index - 1];
    if (step) return step;
    const who = this.entry?.person;
    throw new Error(`errand "${this.steps[0]?.label}" at step ${this.index}${who ? ` (${who.name}, ${who.job})` : ""}: the actor finished a job (verb ${finished.verb}) that this errand did not begin`);
  }

  /** Command. Begins a walk step: finds the spot. Refuses when there is no walker or no spot. */
  startWalk(step) {
    if (!this.walker) throw new ActorRefusal("has no way to walk (the errand has no walker)");
    const spot = step.walk(this.actor);
    if (!spot) throw new ActorRefusal("there is no place to stand within reach");
    const b = this.actor.body;
    this.walking = {spot, step, label: step.label, left: walkPatience(Math.hypot(spot.x - b.x, spot.z - b.z)), halted: false};
  }

  /**
   * Command. A walk toward something that moves (a walk step with `reached(actor)` and `respot(actor, spot)`): once the thing is within reach (`reached`) the body is told to stand where it is,
   * and until then, when `respot` gives a new spot (the thing has moved on) the body is sent there. The patience of the walk is NOT renewed by a new spot: a chase that never catches up fails.
   */
  followOn() {
    const w = this.walking, {reached, respot} = w.step;
    if (w.halted || !(reached || respot)) return;
    if (reached?.(this.actor)) { const b = this.actor.body; w.spot = {x: b.x, y: b.y, z: b.z}; w.halted = true; return; }
    const next = respot?.(this.actor, w.spot);
    if (next) w.spot = next;
  }

  /**
   * Command. One frame of a walk: the walker moves the body; arrived ends the step (logged), blocked refuses (a route that does not reach is a failure, not a teleport).
   * @param {number} dt - the frame's seconds @param {number} late - seconds of this frame that had passed before the walk was asked (the body could not start before)
   * @returns {number} on arrival, the seconds the walker leaves for the next step (0 when it does not say); 0 while on the way
   */
  walkOn(dt, late = 0) {
    this.followOn();
    const {spot, label} = this.walking, {arrived, blocked, reason, code, spare = 0} = this.walker.step(this.actor, spot, dt, late);
    if (!arrived && (this.walking.left -= dt) < 0) throw new ActorRefusal(`did not arrive at ${spot.x.toFixed(1)},${spot.y},${spot.z.toFixed(1)} in time`);
    if (blocked) throw new ActorRefusal(`cannot walk to ${spot.x.toFixed(1)},${spot.y},${spot.z.toFixed(1)}${reason ? `: ${reason}` : ""}`, code ?? null);
    if (arrived && this.walking.step.can && spot.within !== EXACT_WITHIN && !this.walking.step.can(this.actor)) { this.walking.spot = {...spot, within: EXACT_WITHIN}; return 0; } // arrived by the body layer's rule but the act cannot be done from here: on to the exact spot (the act then refuses with its own reason if it still cannot)
    if (arrived) { this.log.push({label, verb: "walk", result: {spot}}); this.walking = null; }
    return arrived ? spare : 0;
  }
}

/** The step job that picks up what lies within the player's pickup radius of the actor: no time, as the player's walk over a drop, but a drop that has not lain the pickup delay yet is waited for (the player cannot take it before: the errand never relies on a frame passing). */
export const pickUp = a => ({verb: "pickUp", seconds: pickWait(a.realm.drops.list, a.feet), finish: () => ({got: a.collect()})});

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
 * Query. The drop nearest to a point that `isWork` accepts (the drops that lay there when the work began, or that have grown since), as the cell it lies in, or null. With no radius: every drop the work
 * produced counts, wherever it flew or the tree fell. (A drop of the same item that merged into one that was already lying there is that old drop and is not seen as new.)
 *
 * @param {{list: Array<{body: {x: number, y: number, z: number}}>}} drops - the realm's DropList
 * @param {{x: number, y: number, z: number}} from
 * @param {(drop) => boolean} isWork - whether a drop is the work's (not one that lay there before)
 * @returns {{x: number, y: number, z: number}|null}
 *
 * @example dropCellNear({list: [{body: {x: 2.4, y: 5.1, z: 3.9}}]}, {x: 0, y: 5, z: 0}, () => true) // {x: 2, y: 5, z: 3}
 */
export function dropCellNear(drops, from, isWork) {
  const best = dropNear(drops, from, isWork)?.body;
  return best ? {x: Math.floor(best.x), y: Math.floor(best.y), z: Math.floor(best.z)} : null; // null, as documented (972442b8b made it undefined when no drop is the work's)
}

/**
 * Query. The drop itself (not its cell) that `dropCellNear` looks for: the nearest one, sideways, that `isWork` accepts, or null. The drop is the list's own object, so a caller sees it move (a drop still falling).
 * @param {{list: Array<{body: {x: number, y: number, z: number}}>}} drops @param {{x: number, z: number}} from @param {(drop) => boolean} isWork
 * @returns {object|null}
 * @example dropNear({list: [{body: {x: 2.4, y: 5.1, z: 3.9}}]}, {x: 0, z: 0}, () => true).body.y // 5.1
 */
export function dropNear(drops, from, isWork) {
  let best = null, bestD = Infinity;
  for (const d of drops.list) {
    if (!isWork(d)) continue;
    const dist = Math.hypot(d.body.x - from.x, d.body.z - from.z);
    if (dist < bestD) { best = d; bestD = dist; }
  }
  return best;
}

/**
 * Pure function. Which drops the work made: a drop that was not there at the start, or one that has grown since (a new drop of the same item merged into an old one).
 *
 * @param {Map<object, number>} before - drop -> its count at the start
 * @returns {(drop: {stack: {n: number}}) => boolean}
 *
 * @example const old = {stack: {n: 1}}; const made = madeSince(new Map([[old, 1]])); made(old) // false; old.stack.n = 2; made(old) // true (it grew)
 */
export const madeSince = before => d => !before.has(d) || d.stack.n > before.get(d);

/** What the game's felling says when a cut does not bring a tree down, in plain words (nature/felling.js severedTree). */
const FELL_WHY = {
  "no logs": "there is no log to cut", held: "a log of the tree still stands on the ground", "too big": "the tree is too big to come down",
  "no leaves": "it has no leaves, so it is not a tree", built: "the tree touches a built block",
};

/**
 * Pure function. The plain words for a felling refusal.
 *
 * @param {{why: string}|null} tried - what the last axe cut said (actor.lastFellTry)
 * @returns {string}
 *
 * @example fellWhy({why: "built"}) // "the tree touches a built block"
 * @example fellWhy(null) // "the cut was not a log cut with an axe"
 */
export const fellWhy = tried => !tried ? "the cut was not a log cut with an axe" : FELL_WHY[tried.why] ?? tried.why;

/**
 * Pure function. The steps of felling one tree the player's way: take the axe in hand, cut every log of its foot (one for a thin trunk, four for a 2x2 one: the last cut severs
 * it), wait while it tips and lands (the seconds the cut said) and for the drops to settle, walk onto each drop that the work made (not those that lay there before) and pick it up until none is left, and put the logs in a chest (when `chest` is null they stay in the pack).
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
  let before = new Map(), packBefore = 0; // what lay there when the work began (drop -> its count), and the logs in the pack
  const gather = {label: "gather what fell", steps: a => {
    const drop = dropNear(a.realm.drops, {x: a.body.x, z: a.body.z}, madeSince(before)), b = drop?.body; // the drop is handed to `onto`: a body walks to a place it can stand on to take it, not to the cell the drop floats in
    return drop ? [...onto({x: Math.floor(b.x), y: Math.floor(b.y), z: Math.floor(b.z)}, drop), {label: "pick it up", job: pickUp}, gather] : [];
  }};
  return [
    {label: "take the axe in hand", job: a => ({verb: "hold", seconds: 0, finish: () => { a.hold(axe); a.lastFelled = a.lastFellTry = null; before = new Map(a.realm.drops.list.map(d => [d, d.stack.n])); packBefore = a.count(goods); return {}; }})},
    ...foot.flatMap(log => [...near(log), {label: `cut the log at ${log.x},${log.y},${log.z}`, job: a => a.breakJob(log)}]),
    {label: "see that the tree came down", job: a => ({verb: "check", seconds: 0, finish: () => {
      if (!a.lastFelled) throw new ActorRefusal(`the tree did not come down: ${fellWhy(a.lastFellTry)}`);
      return {};
    }})},
    {label: "wait for the tree to land", job: a => ({verb: "wait", seconds: a.lastFelled.seconds + PICKUP_DELAY + SETTLE_SLACK, finish: () => ({})})},
    gather,
    {label: "count the logs", job: a => ({verb: "check", seconds: 0, finish: () => { // by items, not drops: the cut said how many logs came down, and each foot log dropped itself
      const expected = foot.length + a.lastFelled.logs, got = a.count(goods) - packBefore;
      if (got < expected) throw new ActorRefusal(`picked up ${got} of the ${expected} logs the work made`);
      return {};
    }})},
    ...(chest ? [...near(chest), {label: "put the logs in the chest", job: a => a.putJob(chest, goods, a.count(goods))}] : []), // no chest: the logs stay in the pack (the cutter fells the next tree before walking to the chest)
  ];
}
