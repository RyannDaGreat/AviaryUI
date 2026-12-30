/**
 * The bodies of the Frontier's villagers. A villager's creature is a real body in the block world: it stands on the top block under it, falls when the ground goes, cannot be inside a solid
 * block (the game's own moveBody, physics.js: the same collision, step and fall as every other creature), walks a route found on the blocks that are there now (walk.js), and opens and closes the doors
 * on its way. The schedule (life.js placeAt, which stays the sim's INTENT) says where the villager should be now; the body decides how and whether it gets there. When the body cannot (the player
 * walled it in, dug a pit) it stays where it is, in view, and the fact is reported once in the town's log; nothing here ever moves a body through blocks.
 *
 * Time: a body lives in game time, so at x100 it walks, falls and times its doors 100 times as fast (taken in sub-steps), and keeps pace with the plan. Catch-up rule: a body is moved without walking only when neither where it is nor where the plan has it is within the draw radius of the player (life.js: past HIDE_RADIUS the creature does not
 * exist at all, and is made again on the plan's spot when the player comes near). Within it, a body that falls behind the plan (the clock runs at x100, a long detour) keeps walking.
 * Every number here is invented, not approved by owner.
 *
 * Glossary: intent = the place life.js placeAt gives (x, z, heading, lift: where the day wants the villager now); body = the creature's physics box (mob.body); route = waypoints over real blocks
 * from the body to the intent; blocked = no complete route exists, so the body waits (and the town log says so once); rest pose = a place with a lift (asleep on a bed, on a bench).
 */
import {moveBody, boxesIn} from "../../physics.js";
import {blocks} from "../../blocks.js";
import {findRoute, lineWalkable, levelNear, fitsAtPoint, HOP_RISE, BODY} from "./walk.js";

/** Gravity of the game's creatures (mobs.js) and the fastest a body falls (blocks per second); the hop speed that clears a one-block step (mobs.js: 7.4). */
const GRAVITY = 26, FALL_MAX_SPEED = 45, HOP_SPEED = 7.4;
/** Share of its own pace a body may add to catch up with the plan, and the fastest a body ever runs (blocks per second): a body is a walker, not a teleporter. Not approved by owner. */
export const CATCHUP = 1.5;
const RUN_MAX = 5;
/** Blocks from the plan's spot at which a body is on it (it follows the plan exactly from there), and the blocks ahead a straight walk is checked before the route search is asked. */
const ARRIVED = 0.02, LOOKAHEAD = 3;
/** Blocks from the plan's spot within which the nearest place a route reaches counts as being at the spot (the spot lies in a fence, a pile or a piece of furniture). */
const NEAR_ENOUGH = 1.5;
/** Blocks a waypoint is reached at, and how far the plan's spot may move from a route's goal before the route is found again. */
const WAYPOINT_REACHED = 0.3, GOAL_SHIFT = 1.2;
/** The fraction of the distance to the goal the goal may move before the route to it is found again (a walker's plan spot moves on along the road the route already follows), and the game seconds between two searches of one body (a search costs a few milliseconds). */
const GOAL_SHIFT_RATIO = 0.25, SEARCH_SPACING = 0.5;
/** Seconds without moving toward the plan (and the blocks that count as moving) before a body counts as stuck, and seconds a blocked body waits before it looks for a route again. */
const STUCK_AFTER = 1.2, STUCK_PROGRESS = 0.15, RETRY_AFTER = 2;
/** Blocks from a rest pose's spot within which a body lowers itself onto it (sits, lies down): the step onto a seat or into a bed. */
const REST_REACH = 0.7;
/** Blocks above the plan's rest height (floor + lift) the surface of a rest may be, and blocks the box looked for the surface is wide (the spot's own point, with a hair of room). The plan's lift is only where to look: the body rests on what is really there. */
const REST_ABOVE = 0.3, REST_PROBE = 0.05;
/** Blocks of headroom a rest pose needs over the surface: the height of a body lying down (a bed under a loft or a low roof; the standing box is 1.25 high and would not fit). */
const REST_CLEARANCE = 0.5;
/**
 * Cells the route searches of one frame may take off their open lists in all (walk.js findRoute `expanded`; a search that starts under the budget runs to its end), and the frames between two searches of one body. A hard limit of the frame
 * budget, counted in WORK not time so that a run does not depend on the machine or its load (match1: the same town run twice differed for most villagers with a clock budget): 400 cells = 4 ms of a 16 ms frame at the measured 8.5 to 10 microseconds
 * a cell (agents/.scratchpad/body2/bench_nodes.mjs, three trips of 25 to 104 blocks over rolling ground with houses). The bodies that get no search wait their turn, standing or walking straight (the body collides, it never passes a block).
 */
const SEARCH_BUDGET_NODES = 400, SEARCH_FRAMES = 8;
/**
 * Blocks ahead of the body, toward the intent, a long trip is searched to (a stretch at a time): about a house and its yard (a running body crosses it in 5 s), so the search stays small and a block that
 * changes further along the trip does not matter yet. When no route to that point exists, the whole way is searched. Invented, not approved by owner.
 */
const SEARCH_AHEAD = 24;
/** Game seconds in one sub-step of a body: the step the collision was proven at (a running body moves RUN_MAX * SUBSTEP = 1.25 blocks, moveBody sweeps each axis against the boxes, so nothing is tunnelled). Not a speed cap: a longer frame is several sub-steps. */
const SUBSTEP = 0.25;
/** Blocks ahead of a walking body at which a closed door is opened, a door is shut again when nobody is within DOOR_HOLD blocks of it for DOOR_CLOSE_AFTER seconds. */
const DOOR_REACH = 1.4, DOOR_HOLD = 1.8, DOOR_CLOSE_AFTER = 1.2;
/** Blocks from the intent at which a body has arrived (a body is a walker: it is never on the exact point of a plan that moves). */
export const ARRIVED_GAP = 0.3;
/** A "go there" request (`entry.goTo`) is met within this many blocks sideways and this many up (the errand's own figures: a standing spot beside a block it works on, reach 1.1 up). */
const GO_WITHIN = 0.6, GO_RISE = 1.1;
/** Seconds between two looks at whether the doors this class opened can be shut. */
const DOOR_LOOK_EVERY = 0.4;

/**
 * Pure function. The horizontal velocity [vx, vz] of a body that closes a gap in one step without overshooting, at most `vmax`.
 * @param {number} gx @param {number} gz - the gap to the target (blocks) @param {number} dt - seconds @param {number} vmax - blocks per second @returns {number[]}
 * @example closeGap(3, 4, 1, 10) // [3, 4] (5 blocks in one second at 5 blocks per second is under the cap)
 * @example closeGap(6, 8, 1, 5) // [3, 4] (capped to 5 blocks per second)
 * @example closeGap(0, 0, 0.1, 5) // [0, 0]
 */
export function closeGap(gx, gz, dt, vmax) {
  const d = Math.hypot(gx, gz);
  if (d < 1e-9) return [0, 0];
  const v = Math.min(vmax, d / dt);
  return [gx / d * v, gz / d * v];
}

/**
 * Pure function. Splits `total` game seconds into equal steps of at most `max`.
 * @param {number} total @param {number} max @returns {{n: number, h: number}} n steps of h seconds (n 0 for no time)
 * @example splits(1.7, 0.25) // {n: 7, h: 0.2428...}
 * @example splits(0.1, 0.25) // {n: 1, h: 0.1}
 * @example splits(0, 0.25) // {n: 0, h: 0}
 */
export function splits(total, max) {
  const n = Math.ceil(total / max);
  return {n, h: n ? total / n : 0};
}

/**
 * Pure function. The intent of a body that was asked to go somewhere (`entry.goTo = {x, z, y?, within?, doing?}`): the day's intent with its place replaced, walking, with nothing it stands on or works at (the errand owns the body until it clears `goTo`).
 * @param {object} w - the day's intent @param {{x: number, z: number, doing?: string}} go @returns {object}
 * @example goIntent({x: 1, z: 2, moving: false, lift: 0.6, doing: "sleeps"}, {x: 9, z: 4}) // {x: 9, z: 4, moving: true, lift: 0, doing: "sleeps", needs: null, climb: null, ...}
 */
export function goIntent(w, go) { return {...w, x: go.x, z: go.z, moving: true, lift: 0, hidden: false, needs: null, climb: null, parent: null, meal: null, doing: go.doing ?? w.doing}; }

/**
 * Pure function. The answer to a "go there" request after a step: `{arrived, blocked, reason, gap, dy}`. arrived is the body's own: the horizontal gap is within `go.within` (0.6) and, when the request gave a height, the body is within 1.1 of it.
 * @param {{gap?: number, blocked?: boolean}} r - the step's result @param {number} bodyY @param {{x: number, z: number, y?: number, within?: number}} go
 * @returns {{arrived: boolean, blocked: boolean, reason: string|null, gap: number|null, dy: number|null}}
 * @example goResult({gap: 0.2, blocked: false}, 41, {x: 9, z: 4, y: 41}) // {arrived: true, blocked: false, reason: null, gap: 0.2, dy: 0}
 * @example goResult({gap: 7, blocked: true}, 41, {x: 9, z: 4}) // {arrived: false, blocked: true, reason: "no way through the blocks to the place", gap: 7, dy: null}
 */
export function goResult(r, bodyY, go) {
  const gap = r.gap ?? null, dy = go.y === undefined ? null : Math.abs(bodyY - go.y);
  return {arrived: gap !== null && gap <= (go.within ?? GO_WITHIN) && (dy === null || dy <= GO_RISE), blocked: !!r.blocked, reason: r.blocked ? "no way through the blocks to the place" : null, gap, dy};
}

/**
 * Pure function. Whether a block id is a thing that is there (not air, not unloaded, not a liquid): what an act needs under or at its place (an anvil's slab, a stump, a bed, a ladder rung).
 * @param {number} id - world.getBlock result @returns {boolean}
 * @example blockThere(0) // false (air)
 * @example blockThere(-1) // false (not loaded: the caller checks loaded() first)
 * @example blockThere(1) // true (any solid block id of the registry that is not a liquid)
 */
export function blockThere(id) { return id > 0 && !blocks[id]?.liquid; }

/**
 * Pure function. The height of a climber on a ladder: y0 + (y1 - y0) * u, u clamped to 0..1 by the caller's plan (a number outside it is the plan's fault and shows).
 * @param {{y0: number, y1: number, u: number}} climb @returns {number}
 * @example climbY({y0: 36, y1: 41, u: 0.4}) // 38
 * @example climbY({y0: 41, y1: 36, u: 1}) // 36 (going down)
 */
export function climbY({y0, y1, u}) { return y0 + (y1 - y0) * u; }

export class Bodies {
  /** @param {object} rt - the FrontierRuntime (g, state) */
  constructor(rt) {
    this.rt = rt; this.g = rt.g;
    this.clock = 0; this.searchNodes = 0; this.frameDt = 0; this.opened = new Map(); this.doorT = 0; this.told = new Set();
    this.doorAt = (x, y, z) => { const c = this.g.mb?.constructAt(x, y, z); return c?.kind.moves ? c : null; };
    this.speedAt = null; // (x, z) -> relative walking speed of the cell: made paths (the sim's paths field), set by the runtime when the sim gives it
  }

  /** Query. Whether the world has the cell under (x, z) loaded: a column that is not loaded reads as solid, so a body there is left on the plan. @param {number} x @param {number} y @param {number} z @returns {boolean} */
  loaded(x, y, z) { return this.g.world.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)) !== -1; }

  /** Command. Starts a frame: the route searches of the frame are counted again, and the doors this class opened are shut once nobody is near them. @param {number} dt - seconds */
  frame(dt) {
    this.clock += dt; this.searchNodes = 0; this.frameDt = dt;
    this.doorT -= dt;
    if (this.doorT > 0) return;
    this.doorT = DOOR_LOOK_EVERY;
    const bodies = [this.g.player.body, ...this.g.mobs.list.map(m => m.body)];
    for (const [key, d] of this.opened) {
      const [x, y, z] = d.at, near = bodies.some(b => Math.abs(b.y - y) < 2 && Math.hypot(b.x - (x + 0.5), b.z - (z + 0.5)) < DOOR_HOLD);
      if (near) { d.since = this.clock; continue; }
      if (this.clock - d.since < DOOR_CLOSE_AFTER) continue;
      const c = this.g.mb.constructAt(x, y, z);
      if (!c || !c.open || this.g.mb.toggle(c, 0)) this.opened.delete(key); // closed (or gone); refused while somebody stands in it: tried again next look
    }
  }

  /**
   * Command. Opens the closed door a walking body is about to meet: the first door cell within DOOR_REACH blocks ahead, at the feet or the head. The door is remembered and shut later (frame).
   * @param {object} b - the body @param {number} dx @param {number} dz - unit heading
   */
  openAhead(b, dx, dz) {
    for (let reach = 0.5; reach <= DOOR_REACH; reach += 0.45) {
      const x = Math.floor(b.x + dx * reach), z = Math.floor(b.z + dz * reach);
      for (const y of [Math.floor(b.y + 0.1), Math.floor(b.y + 1.1)]) {
        const c = this.doorAt(x, y, z);
        if (!c) continue;
        const key = c.anchor.join(",");
        if (c.open) { const d = this.opened.get(key); if (d) d.since = this.clock; continue; }
        if (this.g.mb.toggle(c, 1)) this.opened.set(key, {at: c.anchor, since: this.clock});
      }
    }
  }

  /**
   * Command. One step of a villager's body toward its intent. Sets the creature's body position and velocity (physics, gravity, doors); returns what the figure shows.
   *
   * @param {object} e - the entry (a creature in `e.mob`; its state lives on `e.bd`) @param {{x: number, z: number, dx: number, dz: number, lift?: number, moving: boolean}} w - intent
   * @param {number} dt - game seconds @param {number} pace - the villager's pace (life.js paceOf), 1 = standard @param {number} walkSpeed - blocks per second at pace 1 @param {boolean} still - something (the player's room) keeps the body where it is
   * @param {number} floorY - the plan's floor level under the intent (a rest pose is lifted from it)
   * @returns {{x: number, y: number, z: number, dx: number, dz: number, moving: boolean, blocked: boolean, interrupt: object|null, gap: number, arrived: boolean}} gap = blocks left to the intent, arrived = gap within ARRIVED_GAP; y is the body's own height: the rig takes it as its ground height; interrupt = {act, why, cell} while the block the act needs is gone
   */
  step(e, w, dt, pace, walkSpeed, still, floorY) {
    const m = e.mob, b = m.body, st = e.bd ??= {route: null, goal: null, since: 0, ref: null, refT: 0, blocked: null, retryAt: 0};
    if (!this.loaded(b.x, b.y, b.z)) { b.x = w.x; b.z = w.z; return {x: b.x, y: b.y, z: b.z, dx: w.dx, dz: w.dz, moving: false, blocked: false}; } // the column is not loaded: left on the plan until it is
    const met = this.checkNeeds(e, st, w);
    if (w.climb && met) return this.climb(e, st, w); // on a real ladder: the body rides its cell
    const gx = w.x - b.x, gz = w.z - b.z, gap = Math.hypot(gx, gz);
    const restTop = (w.lift ?? 0) > 0 && !w.moving && gap <= REST_REACH ? this.restTop(e, w, still ? b.x : w.x, still ? b.z : w.z, floorY) : null; // the real surface under a rest pose (null: no rest pose, or nothing to rest on)
    if (restTop !== null) { // a rest pose (asleep on the bed, on a seat): lowered onto the real top from within REST_REACH
      if (!still) { b.x = w.x; b.z = w.z; } // beside the player a figure keeps its own place (it sits down where it stands)
      Object.assign(b, {y: restTop, vx: 0, vy: 0, vz: 0, onGround: true}); st.route = null; st.resting = true; this.count(st, dt, "resting");
      return {x: b.x, y: b.y, z: b.z, dx: w.dx, dz: w.dz, moving: false, blocked: false, interrupt: st.interrupt ?? null, gap, arrived: gap <= ARRIVED_GAP};
    }
    st.resting = false;
    const {n, h} = splits(dt, SUBSTEP); // the body lives in game time: at x100 a frame holds many seconds of walking, taken in steps the collision can resolve
    let v = {vx: 0, vz: 0, speed: 0};
    for (let i = 0; i < n; i++) v = this.advance(e, st, w, h, pace, walkSpeed, still);
    const moved = Math.hypot(b.x - (st.lastX ?? b.x), b.z - (st.lastZ ?? b.z)); st.lastX = b.x; st.lastZ = b.z;
    const moving = moved / dt > 0.1, gapNow = Math.hypot(w.x - b.x, w.z - b.z);
    this.count(st, dt, moving ? "moving" : st.blocked ? "blocked" : "standing");
    return {x: b.x, y: b.y, z: b.z, dx: v.speed > 0.05 ? v.vx : w.dx, dz: v.speed > 0.05 ? v.vz : w.dz, moving, blocked: !!st.blocked, interrupt: st.interrupt ?? null, gap: gapNow, arrived: gapNow <= ARRIVED_GAP};
  }

  /**
   * Command. Adds game seconds to a body's account of what it did: `e.bd.stats = {moving, standing, blocked, resting}` (seconds since the creature was made; what the layer that decides when a villager's next activity starts reads).
   * @param {object} st - `e.bd` @param {number} dt - game seconds @param {"moving"|"standing"|"blocked"|"resting"} what
   */
  count(st, dt, what) { st.stats ??= {moving: 0, standing: 0, blocked: 0, resting: 0}; st.stats[what] += dt; }

  /**
   * Command. Looks at the real block an act needs (`w.needs = {cell: [x, y, z], kind, solid}`: the intent of a trade at a place). When it is gone, sets `e.bd.interrupt = {act, why, cell}` (the rig side stops the act)
   * and tells the town once for each villager and cell; the body then stands or falls as physics says. The interrupt is cleared when `needs.cell` changes or the block is back. Mutates `st.interrupt`, `rt.events`, `this.told`.
   * @param {object} e @param {object} st - `e.bd` @param {{needs?: {cell: number[], kind: string, solid: boolean}, act?: string, doing: string}} w - intent @returns {boolean} whether the needed block is there (true when the intent needs none)
   */
  checkNeeds(e, st, w) {
    const need = w.needs;
    if (!need) { st.interrupt = null; return true; }
    const [x, y, z] = need.cell;
    if (blockThere(this.g.world.getBlock(x, y, z))) { st.interrupt = null; return true; }
    if (st.interrupt && st.interrupt.cell.join() === need.cell.join()) return false;
    const act = w.rig?.act ?? w.act ?? w.doing;
    st.interrupt = {act, why: need.kind === "climb" ? "the ladder is gone" : "what the act works at is gone", cell: [...need.cell]};
    this.reportInterrupt(e, st.interrupt);
    return false;
  }

  /** Command. Tells the town, once for each villager and cell, that an act stopped because the block it needs is gone: a town-log line. Mutates `rt.events` and `this.told`. @param {object} e @param {{act: string, why: string, cell: number[]}} it */
  reportInterrupt(e, it) {
    const key = `${e.person.id}:need:${it.cell.join()}`;
    if (this.told.has(key)) return;
    this.told.add(key);
    this.rt.events.push({kind: "stuck", day: this.rt.state?.snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text: `${e.person.name} had to stop (${it.act}): ${it.why}`, body: true, at: {cell: it.cell}});
  }

  /**
   * Command. A body on a real ladder (the ladder block is there): kinematic on its cell, x and z at the ladder, y = y0 + (y1 - y0) * u, no gravity. Sets the body's place and zeroes its velocity.
   * @param {object} e @param {object} st @param {{climb: {x: number, z: number, y0: number, y1: number, u: number}, dx: number, dz: number}} w @returns {{x: number, y: number, z: number, dx: number, dz: number, moving: boolean, blocked: boolean}}
   */
  climb(e, st, w) {
    const b = e.mob.body, c = w.climb;
    Object.assign(b, {x: c.x, z: c.z, y: climbY(c), vx: 0, vy: 0, vz: 0, onGround: true}); st.route = null; st.resting = false; st.lastX = b.x; st.lastZ = b.z;
    return {x: b.x, y: b.y, z: b.z, dx: w.dx, dz: w.dz, moving: false, blocked: false, interrupt: null, gap: 0, arrived: true}; // on the ladder the climb is the plan's: the body is where it should be
  }

  /**
   * Command. One sub-step of `h` game seconds of the body's chase of the intent: route, door, hop, fall, collide. Mutates the body (`e.mob.body`) and `e.bd`.
   * @param {object} e @param {object} st - `e.bd` @param {object} w - intent @param {number} h - game seconds (at most SUBSTEP) @param {number} pace @param {number} walkSpeed @param {boolean} still
   * @returns {{vx: number, vz: number, speed: number}} the horizontal velocity of the sub-step
   */
  advance(e, st, w, h, pace, walkSpeed, still) {
    const b = e.mob.body, dt = h, gx = w.x - b.x, gz = w.z - b.z, gap = Math.hypot(gx, gz), vmax = Math.min(RUN_MAX, walkSpeed * pace * CATCHUP);
    let aim = [w.x, w.z], hop = false;
    if (still || gap < ARRIVED) { aim = [b.x, b.z]; st.route = null; }
    else {
      if (st.goal && Math.hypot(st.goal[0] - w.x, st.goal[1] - w.z) > Math.max(GOAL_SHIFT, gap * GOAL_SHIFT_RATIO)) { st.route = null; st.blocked = null; st.goal = null; } // the day moved on: a new goal
      if (!st.route) {
        if (st.blocked && this.clock < st.retryAt) aim = [b.x, b.z]; // no way to the goal, and at the nearest the blocks allow: waits where it is
        else if (gap > NEAR_ENOUGH && !this.openLine(b, w)) this.findRouteFor(e, st, b, w); // within NEAR_ENOUGH the last steps are straight (the body collides, nothing is passed through)
      }
      if (st.route) { const wp = st.route.points[0]; aim = [wp[0], wp[2]]; hop = wp[1] > b.y + 0.6; if (Math.hypot(wp[0] - b.x, wp[2] - b.z) < WAYPOINT_REACHED && Math.abs(wp[1] - b.y) < HOP_RISE + 0.1) { st.route.points.shift(); if (!st.route.points.length) st.route = null; } }
    }
    const [vx, vz] = closeGap(aim[0] - b.x, aim[1] - b.z, dt, vmax), speed = Math.hypot(vx, vz);
    if (speed > 0) this.openAhead(b, vx / speed, vz / speed);
    b.vx = vx; b.vz = vz;
    b.vy = Math.max(b.vy - GRAVITY * (this.g.world.terrain?.gravityScale ?? 1) * dt, -FALL_MAX_SPEED);
    if ((b.hitWall || hop) && b.onGround && speed > 0.2 && this.canHop(b, vx, vz)) { b.vy = HOP_SPEED; b.onGround = false; }
    const pre = this.faults ? [b.x, b.y, b.z] : null;
    moveBody(this.g.world, b, b.vx * dt, b.vy * dt, b.vz * dt, {step: 0.6});
    if (this.faults && !fitsAtPoint(this.g.world, b.x, b.y, b.z, (x, y, z) => !!this.doorAt(x, y, z)) && this.faults.length < 12) this.faults.push({id: e.person.name, pre, post: [b.x, b.y, b.z], v: [vx, b.vy, vz], dt, hit: b.hitWall, hop, doing: w.doing});
    this.watchProgress(e, st, b, w, gap, dt);
    return {vx, vz, speed};
  }

  /**
   * Command. A body of a scene's actor (a raid, a birth, an honour: scenes/) stands where the scene puts it, on the real ground there: gravity and collision still hold, nothing walks.
   * @param {object} e @param {{x: number, z: number, dx: number, dz: number}} w - where the scene puts the actor @param {number} dt - game seconds @returns {{x: number, y: number, z: number, dx: number, dz: number, moving: boolean, blocked: boolean}}
   */
  place(e, w, dt) {
    const b = e.mob.body;
    if (!this.loaded(b.x, b.y, b.z)) { b.x = w.x; b.z = w.z; return {x: b.x, y: b.y, z: b.z, dx: w.dx, dz: w.dz, moving: !!w.moving, blocked: false}; }
    const moved = Math.hypot(w.x - b.x, w.z - b.z);
    b.x = w.x; b.z = w.z; b.vx = b.vz = 0; // a scene measures its contacts at its own points: the actor is put there (it is the scene's act, not the body's walk)
    const {n, h} = splits(dt, SUBSTEP);
    for (let i = 0; i < n; i++) { b.vy = Math.max(b.vy - GRAVITY * h, -FALL_MAX_SPEED); moveBody(this.g.world, b, 0, b.vy * h, 0, {step: 0.6}); }
    return {x: b.x, y: b.y, z: b.z, dx: w.dx, dz: w.dz, moving: !!w.moving || moved / dt > 0.1, blocked: false};
  }

  /**
   * Query (reports once when nothing is there: mutates `e.bd.noRest` and `rt.events`). The height the body rests at for a rest pose: the highest top of a block box at the spot between the floor and the
   * plan's rest height (floor + lift, a little above) with room for the body over it; a carried child (and a figure at a meal, whose pose has its own lift) rests at the plan's height. Null when there is nothing to lie or sit on (the bed
   * or seat is gone): the body then stays on the floor like anybody, and the town log says so once.
   * @param {object} e @param {{x: number, z: number, lift: number, doing: string, parent?: string}} w @param {number} x @param {number} z - the spot @param {number} floorY - the plan's floor under it @returns {number|null}
   */
  restTop(e, w, x, z, floorY) {
    if (w.parent || w.meal) return floorY + w.lift; // in somebody's arms; at a meal the rig's sitting pose has its own lift (meals/mealpose.js sinks the hips onto the seat's top)
    const lo = floorY + REST_PROBE * 2, hi = floorY + w.lift + REST_ABOVE, p = REST_PROBE;
    const tops = boxesIn(this.g.world, [x - p, floorY - 1, z - p], [x + p, hi, z + p], [], null).map(box => box[4]).filter(t => t >= lo && t <= hi && fitsAtPoint(this.g.world, x, t, z, null, {w: BODY.w, h: REST_CLEARANCE})).sort((a, c) => c - a);
    if (tops.length) { if (e.bd) e.bd.noRest = false; return tops[0]; }
    const st = e.bd; if (st && !st.noRest) { st.noRest = true; this.reportNoRest(e, w, x, z, floorY); }
    return null;
  }

  /** Command. Tells the town, once for each villager, that the day's rest has nothing under it (the bed or seat the sim has them on is gone): a town-log line. Mutates `rt.events` and `this.told`. @param {object} e @param {object} w @param {number} x @param {number} z @param {number} floorY */
  reportNoRest(e, w, x, z, floorY) {
    const key = e.person.id + ":rest";
    if (this.told.has(key)) return;
    this.told.add(key);
    const snap = this.rt.state?.snap, round = v => Math.round(v * 10) / 10;
    this.rt.events.push({kind: "stuck", day: snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text: `${e.person.name} has no bed or seat where the day puts them (${w.doing}): they stay on the floor`, body: true, at: {spot: [round(x), round(floorY), round(z)]}});
  }

  /** Query. Whether the straight walk from the body toward the intent is open for the next LOOKAHEAD blocks on the body's level (a short walk to the intent itself too). */
  openLine(b, w) {
    const gap = Math.hypot(w.x - b.x, w.z - b.z), k = Math.min(1, LOOKAHEAD / gap), to = [b.x + (w.x - b.x) * k, b.z + (w.z - b.z) * k];
    return lineWalkable(this.g.world, [b.x, b.z], to, b.y, (x, y, z) => !!this.doorAt(x, y, z));
  }

  /** Query. Whether a hop clears the step the body walks into: the cell ahead has a level at most a hop up. */
  canHop(b, vx, vz) {
    const s = Math.hypot(vx, vz) || 1, x = Math.floor(b.x + vx / s * 0.6), z = Math.floor(b.z + vz / s * 0.6), level = levelNear(this.g.world, x, z, b.y, (cx, cy, cz) => !!this.doorAt(cx, cy, cz));
    return level !== null && level > b.y + 0.3 && fitsAtPoint(this.g.world, b.x, b.y + HOP_RISE, b.z);
  }

  /** Command. Looks for a route from the body to the intent on the blocks there now (a few searches a frame) and keeps it on the entry; a route that does not reach makes the body blocked. */
  findRouteFor(e, st, b, w) {
    if (st.blocked && this.clock < st.retryAt) return;
    if (this.searchNodes >= SEARCH_BUDGET_NODES || this.clock < (st.searchAt ?? 0)) return;
    st.searchAt = this.clock + Math.max(SEARCH_SPACING, SEARCH_FRAMES * this.frameDt);
    const gap = Math.hypot(w.x - b.x, w.z - b.z), opts = {doorAt: this.doorAt, speedAt: this.speedAt ?? undefined};
    let route = gap > SEARCH_AHEAD ? findRoute(this.g.world, b, [b.x + (w.x - b.x) * SEARCH_AHEAD / gap, b.z + (w.z - b.z) * SEARCH_AHEAD / gap], opts) : null; // the stretch ahead: the next search starts where it ends
    let spent = route?.expanded ?? 0;
    if (!route?.complete) { route = findRoute(this.g.world, b, [w.x, w.z], opts); spent += route.expanded; }
    this.searchNodes += spent; // work, not time: the same on every machine and load
    st.route = route.points.length ? route : null; st.goal = [w.x, w.z];
    if (route.complete) { st.blocked = null; return; }
    const end = route.points.at(-1) ?? [b.x, b.y, b.z], short = Math.hypot(end[0] - w.x, end[2] - w.z);
    st.blocked = {since: this.clock, near: short <= NEAR_ENOUGH}; st.retryAt = this.clock + RETRY_AFTER; // a plan spot inside a fence or a pile: the nearest standing place is the spot, near enough
    if (!st.blocked.near) this.reportBlocked(e, w, b, end);
  }

  /** Command. Counts a body that wants to move but does not (against a wall the route did not know of): it looks for a route again. @param {object} e @param {object} st @param {object} b @param {object} w @param {number} gap @param {number} dt */
  watchProgress(e, st, b, w, gap, dt) {
    if (gap < WAYPOINT_REACHED || st.blocked) { st.ref = null; return; }
    if (!st.ref) { st.ref = [b.x, b.z]; st.refT = this.clock; return; }
    if (Math.hypot(b.x - st.ref[0], b.z - st.ref[1]) > STUCK_PROGRESS) { st.ref = [b.x, b.z]; st.refT = this.clock; return; }
    if (this.clock - st.refT < STUCK_AFTER) return;
    st.ref = null; st.route = null; st.retryAt = 0; st.searchAt = 0; // stuck: the route (or the straight walk) is wrong now, find one from here
    this.findRouteFor(e, st, b, w);
    if (!st.route) st.blocked ??= {since: this.clock};
  }

  /**
   * Command. Tells the town, once for each villager, that their body cannot get where the day sends them: a line in the sim's event list (the town log) with the villager, what the day wanted, and the sim
   * result that has to wait on the body (the sim recorded the day as if it happened). Mutates `rt.events` and `e.bd.told`.
   * @param {object} e @param {{doing: string, x: number, z: number}} w @param {object} b - the body @param {number[]} end - [x, y, z] the nearest place the route reaches
   */
  reportBlocked(e, w, b, end) {
    if (this.told.has(e.person.id)) return;
    this.told.add(e.person.id); // once for each villager (their creature may be made again; this is kept)
    const snap = this.rt.state?.snap, round = v => Math.round(v * 10) / 10;
    this.rt.events.push({kind: "stuck", day: snap?.day ?? 0, town: e.town.id, actors: [e.person.id], text: `${e.person.name} cannot get to where the day sends them (${w.doing}): no way through the blocks, so they wait where they are`, body: true, at: {body: [b.x, b.y, b.z].map(round), goal: [w.x, w.z].map(round), reach: end.map(round)}});
  }
}
