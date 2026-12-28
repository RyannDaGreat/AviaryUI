/**
 * The pilot brain: steers a plane nobody sits in. It is a thin layer over the same controller the player flies (plane.js): each tenth of a second it
 * chooses an aim (yaw, pitch), a throttle and whether to fire, and the controller does the flying, so an AI plane obeys the same stall, turn and crash
 * rules as yours. Cheap by design: one decision per plane per THINK_PERIOD, no pathfinding, a few ray reads for the ground.
 *
 * A "tow" brain flies a biplane that tows a glider up (see plane.js TOW). Roles: "raider" (an enemy: hunts the player's side, strafes the player on foot, circles the anchorage otherwise), "wing" (a wingman: obeys the
 * squadron order in `fleet.order`: follow, cover, hold, attack) and "route" (flies a list of waypoints at a steady speed, then circles the anchor: a convoy plane).
 */
import {angleDiff} from "../space/flight.js";
import {noseDir, lockTarget} from "./combat.js";
import {planeType, TOW} from "./plane.js";

/** Seconds between two decisions of a brain. */
const THINK_PERIOD = 0.1;
/** A target is fired on when the nose is within this angle (radians) of it and it is within FIRE_RANGE blocks. */
const FIRE_CONE = 0.1, FIRE_RANGE = 150;
/** A raider that gets this close (blocks) to its target breaks off for BREAK_SECONDS, climbing and turning away, then comes round again. */
const TOO_CLOSE = 28, BREAK_SECONDS = 2.5, BREAK_PITCH = 0.5, BREAK_YAW = 1.6;
/** A raider hunts a plane or the player within this range (blocks); an idle one circles this far from its anchor at this height over the sea. */
const HUNT_RANGE = 700, STRAFE_RANGE = 360, CIRCLE_RADIUS = 260, CIRCLE_HEIGHT = 110;
/** Ground avoidance: look this many seconds ahead; keep this many blocks over the ground ahead; pitch up this much when too low. */
const LOOK_AHEAD = 1.6, CLEARANCE = 30, PULL_UP = 0.6;
/** Wingmen: formation slot lateral spacing and back spacing (blocks), engagement range of "cover", search range of "attack". */
const SLOT_LATERAL = 15, SLOT_BACK = 14, SLOT_ROW = 8, COVER_RANGE = 450, ATTACK_RANGE = 1500;
/** Hold and circle orders orbit this far from their point (blocks) at the order's height. */
const HOLD_RADIUS = 120;
/** A helicopter stops and hovers when it is this close (blocks) to what it hunts. */
const HOVER_RANGE = 70;
/** A gunship fires in volleys (seconds on, seconds off): a long stream of 20 bullets a second would be a death sentence, and a volley is something to run from. */
const VOLLEY = {on: 0.6, off: 2.4};
/** A route plane reaches a waypoint within this many blocks and flies at this speed (blocks per second; over every type's stall speed). */
const ROUTE_REACH = 70, ROUTE_SPEED = 38;
/** A tug circles the field at this radius (blocks) while it climbs with its glider; it lets go within this many blocks of the height; a free tug is done when this close (blocks) to the field and at most this high over it. */
const TOW_RADIUS = 150, TOW_RELEASE_BELOW = 8, TOW_HOME = 60, TOW_HOME_HEIGHT = 50;
/** A tug climbs at most this steeply (radians): a biplane holds it at full throttle (plane.js CLIMB_DRAG), so it never stalls with the glider behind it. */
const TOW_CLIMB = 0.3;
/** Throttle choice: fly flat out when farther than this from the aim point, ease off when nearer. */
const CATCH_UP = 70;

/**
 * Pure function. The yaw and pitch from one point to another, and the distance (yaw 0 faces -z, positive pitch climbs).
 *
 * @param {number[]} from - [x, y, z] @param {number[]} to - [x, y, z]
 * @returns {{yaw: number, pitch: number, dist: number}}
 * @example bearing([0, 0, 0], [0, 0, -10]) // {yaw: 0, pitch: 0, dist: 10}
 * @example Math.round(bearing([0, 0, 0], [-10, 10, 0]).pitch * 100) / 100 // 0.79
 */
export function bearing(from, to) {
  const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2], flat = Math.hypot(dx, dz);
  return {yaw: flat < 1e-6 ? 0 : Math.atan2(-dx, -dz), pitch: Math.atan2(dy, flat), dist: Math.hypot(dx, dy, dz)};
}

/**
 * Pure function. The slot of a wingman in a formation behind a leader: left and right in turn, back in rows.
 *
 * @param {number} index - 0 based wingman number @param {number[]} lead - leader [x, y, z] @param {number} leadYaw
 * @returns {number[]} world point
 * @example formationSlot(0, [0, 50, 0], 0) // [-15, 50, 14]
 * @example formationSlot(1, [0, 50, 0], 0) // [15, 50, 14]
 */
export function formationSlot(index, lead, leadYaw) {
  const side = index % 2 ? 1 : -1, row = Math.floor(index / 2), lateral = side * (SLOT_LATERAL + row * SLOT_ROW), back = SLOT_BACK + row * SLOT_BACK;
  const s = Math.sin(leadYaw), c = Math.cos(leadYaw);
  return [lead[0] + lateral * c + back * s, lead[1], lead[2] - lateral * s + back * c];
}

/**
 * Pure function. Waypoints round a ring, counter-clockwise (the direction the circling raiders fly), starting at an angle.
 *
 * @param {number[]} centre - [x, z] @param {number} radius @param {number} count - waypoints @param {number} height - y of every point @param {number} [start] - first angle (radians)
 * @returns {number[][]} [x, y, z] points
 * @example ringRoute([0, 0], 100, 4, 50).map(p => p.map(Math.round)) // [[100, 50, 0], [0, 50, 100], [-100, 50, 0], [0, 50, -100]]
 */
export function ringRoute(centre, radius, count, height, start = 0) {
  return Array.from({length: count}, (_, i) => { const a = start + i / count * Math.PI * 2; return [centre[0] + Math.cos(a) * radius, height, centre[1] + Math.sin(a) * radius]; });
}

/** The brain of one plane. */
export class PlaneBrain {
  /** @param {{role: "raider"|"wing"|"route"|"tow", anchor: number[], index?: number, route?: number[][]}} o - anchor: [x, y, z] the raider circles; index: the wingman's formation number; route: waypoints of a route plane */
  constructor({role, anchor, index = 0, route = []}) {
    this.role = role; this.anchor = anchor; this.index = index; this.route = route; this.leg = 0;
    this.clock = Math.random() * THINK_PERIOD; this.breakLeft = 0; this.target = null; this.state = "idle";
  }

  /** Command. Called every step by the controller; decides every THINK_PERIOD. Sets the controller's keys and aim. */
  think(dt, asm, c) {
    this.clock -= dt; this.breakLeft = Math.max(0, this.breakLeft - dt);
    if (this.clock > 0 || c.dying) return;
    this.clock = THINK_PERIOD;
    const g = asm.manager.g, goal = this.choose(asm, c, g, g.fleet);
    let {yaw, pitch} = goal;
    const rotor = planeType(c.type).rotor;
    if (rotor) return this.thinkRotor(asm, c, goal);
    if (c.landed) pitch = c.speed > 24 ? 0.45 : 0; // a ground roll: straight ahead, nose up once fast
    else pitch = Math.max(pitch, this.groundGuard(g, asm, c));
    c.aim = {yaw, pitch};
    c.keys.throttle = goal.slow ? (c.speed > goal.slow ? -1 : 1) : 1;
    c.keys.boost = goal.boost ? 1 : 0;
    c.keys.bomb = goal.fire && !c.landed && planeType(c.type).ordnance === "missile" && lockTarget(g.fleet.planes(), asm) ? 1 : 0; // a missile plane fires when it has a lock
    c.keys.fire = goal.fire && Math.abs(angleDiff(yaw, c.yaw)) < FIRE_CONE && Math.abs(pitch - c.pitch) < FIRE_CONE && goal.dist < FIRE_RANGE ? 1 : 0;
  }

  /**
   * Command. A helicopter's decision: fly toward the goal (forward until near it, then hover), climb or descend to the goal's height (never lower than
   * CLEARANCE over the ground ahead), turn the body and the door gun to the goal, and fire when the target is in range (the gun follows the aim, no cone).
   */
  thinkRotor(asm, c, goal) {
    const g = asm.manager.g, near = Number.isFinite(goal.dist) && goal.dist < HOVER_RANGE, wantY = Number.isFinite(goal.dist) ? asm.pos[1] + Math.sin(goal.pitch) * Math.min(goal.dist, 300) : asm.pos[1];
    const ahead = noseDir(c.yaw, 0), reach = (Math.abs(c.speed) + 10) * LOOK_AHEAD, ground = g.world.topY(Math.floor(asm.pos[0] + ahead[0] * reach), Math.floor(asm.pos[2] + ahead[2] * reach));
    const low = asm.pos[1] < ground + CLEARANCE / 2, climb = low ? 1 : Math.max(-1, Math.min(1, (wantY - asm.pos[1]) / 12));
    c.aim = {yaw: goal.yaw, pitch: goal.pitch};
    c.keys.throttle = near || !Number.isFinite(goal.dist) && !goal.slow ? 0 : 1;
    c.keys.climb = c.landed && c.keys.throttle === 0 && !goal.fire ? (wantY > asm.pos[1] + 5 ? 1 : 0) : climb;
    c.keys.boost = goal.boost ? 1 : 0; c.keys.turn = 0; c.keys.bomb = 0;
    c.aimAt = goal.at ?? null; // the door gun aims from its own muzzle at the target (combat.js fireGuns)
    this.volley = (this.volley ?? 0) + THINK_PERIOD;
    const cycle = VOLLEY.on + VOLLEY.off, inVolley = this.volley % cycle < VOLLEY.on;
    c.keys.fire = goal.fire && goal.dist < FIRE_RANGE && inVolley ? 1 : 0;
  }

  /** Query. How high the nose must be to clear the ground a moment ahead (a negative number when there is room). */
  groundGuard(g, asm, c) {
    const reach = (c.speed + 10) * LOOK_AHEAD, d = noseDir(c.yaw, 0);
    const x = asm.pos[0] + d[0] * reach, z = asm.pos[2] + d[2] * reach, ground = g.world.topY(Math.floor(x), Math.floor(z));
    return asm.pos[1] < ground + CLEARANCE ? PULL_UP : -Infinity;
  }

  /** Query. The goal this tick: {yaw, pitch, dist, fire, slow?, boost?}. */
  choose(asm, c, g, fleet) {
    if (c.landed && !planeType(c.type).rotor) return {yaw: c.yaw, pitch: 0, dist: Infinity, fire: false};
    if (this.role === "route") return this.followRoute(asm);
    if (this.role === "tow") return this.tow(asm, c);
    return this.role === "raider" ? this.raider(asm, c, g, fleet) : this.wing(asm, c, g, fleet);
  }

  /**
   * Query. A tug's goal: circle over the field climbing at tow speed until it is TOW.height over it, let go of the glider there, then fly back down to the field (`finished` is true when it is there).
   * @param {object} asm @param {object} c - the tug's controller
   */
  tow(asm, c) {
    const [ax, ay, az] = this.anchor, glider = c.towing;
    if (glider && asm.pos[1] >= ay + TOW.height - TOW_RELEASE_BELOW) glider.controller.unhitch(asm.manager.g, glider);
    if (c.towing) { const goal = this.circle(asm, this.anchor, TOW_RADIUS, ay + TOW.height); return {...goal, pitch: Math.min(goal.pitch, TOW_CLIMB), slow: TOW.speed}; }
    return {...bearing(asm.pos, [ax, ay + TOW_HOME_HEIGHT / 2, az]), fire: false, slow: TOW.speed};
  }

  /** Query. Whether a tug has let its glider go and come back to its field. @param {object} asm */
  finished(asm) {
    const [ax, ay, az] = this.anchor;
    return this.role === "tow" && !asm.controller.towing && Math.hypot(asm.pos[0] - ax, asm.pos[2] - az) < TOW_HOME && asm.pos[1] < ay + TOW_HOME_HEIGHT;
  }

  /** Query. A route plane's goal: the next waypoint; after the last it circles the anchor (`done` is true). */
  followRoute(asm) {
    const wp = this.route[this.leg];
    if (!wp) return {...this.circle(asm, this.anchor, CIRCLE_RADIUS, CIRCLE_HEIGHT), slow: ROUTE_SPEED};
    const b = bearing(asm.pos, wp);
    if (b.dist < ROUTE_REACH) this.leg++;
    return {...b, fire: false, slow: ROUTE_SPEED};
  }

  /** Query. Whether a route plane has flown its whole route. */
  get done() { return this.leg >= this.route.length; }

  /** Query. A raider's goal: break off after a pass, else hunt the nearest target, else circle the anchor. */
  raider(asm, c, g, fleet) {
    const target = fleet.nearestFoe(asm.pos, c.team, HUNT_RANGE, STRAFE_RANGE);
    if (this.breakLeft > 0 && this.target) return {yaw: c.yaw + this.breakSide * BREAK_YAW, pitch: BREAK_PITCH, dist: Infinity, fire: false};
    if (!target) return this.circle(asm, this.anchor, CIRCLE_RADIUS, CIRCLE_HEIGHT);
    const b = bearing(asm.pos, target.pos);
    if (b.dist < TOO_CLOSE) { this.breakLeft = BREAK_SECONDS; this.breakSide = Math.random() < 0.5 ? -1 : 1; }
    this.target = target;
    return {...b, fire: true, at: target.pos, boost: b.dist > CATCH_UP * 3};
  }

  /** Query. A wingman's goal from the squadron order. */
  wing(asm, c, g, fleet) {
    const order = fleet.squadron.order, lead = fleet.leaderState();
    if (order.kind === "hold") return this.circle(asm, order.at, HOLD_RADIUS, order.at[1]);
    const range = order.kind === "attack" ? ATTACK_RANGE : COVER_RANGE;
    const foe = order.kind === "recall" ? null : fleet.nearestFoe(lead.pos, c.team, range, 0, order.kind === "attack" ? asm.pos : undefined);
    if (foe) {
      const b = bearing(asm.pos, foe.pos);
      if (b.dist < TOO_CLOSE) { this.breakLeft = BREAK_SECONDS; this.breakSide = Math.random() < 0.5 ? -1 : 1; }
      if (this.breakLeft > 0) return {yaw: c.yaw + this.breakSide * BREAK_YAW, pitch: BREAK_PITCH, dist: Infinity, fire: false};
      return {...b, fire: true, at: foe.pos, boost: b.dist > CATCH_UP * 3};
    }
    if (order.kind === "recall") return {...bearing(asm.pos, fleet.deckPoint()), fire: false};
    const slot = lead.flying ? formationSlot(this.index, lead.pos, lead.yaw) : [lead.pos[0] + Math.cos(this.index * 2.4) * 70, lead.pos[1] + 45, lead.pos[2] + Math.sin(this.index * 2.4) * 70];
    const b = bearing(asm.pos, slot);
    return {...b, fire: false, boost: b.dist > CATCH_UP * 2, slow: b.dist < CATCH_UP ? lead.speed : 0};
  }

  /** Query. A goal that circles a point: aim at the point on the ring a little ahead of the plane (counter-clockwise). */
  circle(asm, centre, radius, height) {
    const a = Math.atan2(asm.pos[2] - centre[2], asm.pos[0] - centre[0]) + 0.5;
    return {...bearing(asm.pos, [centre[0] + Math.cos(a) * radius, height, centre[2] + Math.sin(a) * radius]), fire: false};
  }
}
