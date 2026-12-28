/**
 * Street traffic rules, as plain data and plain numbers (no three.js, no world): the lane network of a Lantern City district (structures/city.js) and the
 * rules one car follows on it. `traffic.js` owns the cars' assemblies and feeds these functions the player and the walkers.
 *
 * The network: every street of the district is a ONE-WAY lane down the middle of its three paved cells, and the direction flips from one street to the next
 * (like the avenues of a big grid city), so two cars never meet head on and a lane only needs to be as wide as one car. A crossing is a `box` (3 by 3 cells): at most
 * one car owns a box at a time; a car reserves it a few blocks before it, brakes to a stop at the edge while someone else holds it (or the player stands in it), and lets
 * it go once its tail is out. At a box a car goes straight on or turns onto the crossing street (which can only be turned into, one-way) on a quarter circle.
 * Cars keep a gap to the car ahead and stop for any obstacle (the player, walkers on the road) in front of them. All of it is braking by `brakeSpeed`: the fastest
 * speed from which a car can still stop in the room it has.
 *
 * Coordinates are WORLD blocks. Heading is a unit vector (hx, hz); yaw 0 faces -z (the vehicles' convention). Nothing here allocates once a network is built.
 */
import {PITCH, STREET_HALF} from "../structures/city.js";

/** Cars are this long and wide (half sizes, blocks): `models.js carBlocks` is 3 wide and 5 long. */
export const CAR_HALF_LEN = 2.5, CAR_HALF_WID = 1.5;
/** A crossing box is 3 cells square (the road is 2 * STREET_HALF - 1 cells wide), so its half size is this. */
export const BOX_HALF = STREET_HALF - 0.5;
/** Cruise speed range of cars (blocks per second; a jeep tops 15), speed in a turn, acceleration and braking (blocks per second squared). */
export const CRUISE = [6, 9], TURN_SPEED = 3.2, ACCEL = 3.5, BRAKE = 6;
/** Room kept to the car ahead and to an obstacle when stopped (blocks), and how far before a box a car tries to reserve it (more than the stopping distance from top speed, CRUISE[1]^2 / (2 * BRAKE) = 6.75, plus the stop gap). */
export const MIN_GAP = 1.6, STOP_GAP = 1.2, RESERVE_DISTANCE = 11;
/** A walker or the player this far (blocks) beside the lane centre line is in the car's way (half the car plus a margin); this far ahead (blocks) is looked at. */
export const OBSTACLE_SIDE = CAR_HALF_WID + 0.9, OBSTACLE_LOOK = 40;
/** Obstacles this far (blocks) above or below the car are not in its way. */
export const OBSTACLE_HEIGHT = 2.5;
/** Cars leave the district this far (blocks) before the end of a street (the paving stops with the plateau). */
export const EXIT_MARGIN = 4;
/** Seconds without moving before a car that nobody is near counts as stuck (traffic.js removes it: a one-way grid can gridlock when every street of a block is full). */
export const STUCK_SECONDS = 25;
/** Arc of a turn: radius (the lane centre to the box centre) and length (blocks). */
const TURN_RADIUS = BOX_HALF, ARC_LENGTH = TURN_RADIUS * Math.PI / 2;
/** Room (blocks) a turning car needs free on the street it turns into, past the box: one car and the gap. */
const TURN_ROOM = 2 * CAR_HALF_LEN + MIN_GAP + 2;

/**
 * Pure function. The fastest speed (blocks per second) from which a car can still stop within `gap` blocks at braking `BRAKE`.
 *
 * @example brakeSpeed(0) // 0
 * @example brakeSpeed(3) // 6 (v * v = 2 * BRAKE * gap)
 */
export const brakeSpeed = gap => Math.sqrt(2 * BRAKE * Math.max(0, gap));

/**
 * Pure function. The fastest speed that keeps a car out of the back of a car ahead that brakes as hard as it can: it must stop in the gap plus what the leader needs.
 *
 * @example followSpeed(0, 0) // 0
 * @example followSpeed(3, 0) // 6 (a stopped leader: as brakeSpeed)
 * @example followSpeed(0, 5) // 5 (touching, the leader at 5: no faster than the leader)
 */
export const followSpeed = (gap, leaderSpeed) => Math.sqrt(leaderSpeed * leaderSpeed + 2 * BRAKE * Math.max(0, gap));

/**
 * Pure function. The offsets (blocks from the district middle) of the street centre lines inside `reach`: the streets run every PITCH blocks, half a pitch off the middle.
 *
 * @example lineOffsets(77) // [-55, -33, -11, 11, 33, 55]
 */
export function lineOffsets(reach) {
  const out = [], last = Math.ceil(reach / PITCH);
  for (let k = -last; k <= last; k++) { const c = k * PITCH + PITCH / 2; if (Math.abs(c) < reach) out.push(c); }
  return out;
}

/**
 * Pure function. The direction (+1 or -1 along the axis) of the one-way street at offset `c`: it flips from one street to the next.
 *
 * @example [-33, -11, 11, 33].map(laneDirection) // [1, -1, 1, -1]
 */
export const laneDirection = c => (Math.round((c - PITCH / 2) / PITCH) % 2 === 0 ? 1 : -1);

/**
 * Pure function. Yaw (radians, 0 faces -z) of a heading.
 *
 * @example yawOf(0, -1) // 0
 * @example yawOf(1, 0) // -Math.PI / 2
 */
export const yawOf = (hx, hz) => Math.atan2(-hx, -hz) || 0;

/**
 * Pure function. The pose of a car `p` (0..1) of the way round a quarter turn in a crossing box: middle (bx, bz), entering along (ax, az), leaving along (ex, ez).
 * Writes [x, z, hx, hz] into `out` (no allocation) and returns it.
 *
 * @example turnPose(0, 0, 0, -1, 1, 0, 0, []).map(v => +v.toFixed(3)) // [0, 1.5, 0, -1] (the entry: lane centre, 1.5 before the middle)
 * @example turnPose(0, 0, 0, -1, 1, 0, 1, []).map(v => +v.toFixed(3)) // [1.5, 0, 1, 0] (the exit)
 */
export function turnPose(bx, bz, ax, az, ex, ez, p, out) {
  const phi = p * Math.PI / 2, s = Math.sin(phi), c = Math.cos(phi);
  const ox = bx - TURN_RADIUS * ax + TURN_RADIUS * ex, oz = bz - TURN_RADIUS * az + TURN_RADIUS * ez; // arc centre
  out[0] = ox + TURN_RADIUS * (-ex * c + ax * s); out[1] = oz + TURN_RADIUS * (-ez * c + az * s);
  out[2] = ax * c + ex * s; out[3] = az * c + ez * s;
  return out;
}

/**
 * Pure function. The lane network of a district whose middle cell is (cx, cz): `lines` (one per street) and `boxes` (the crossings).
 * A line: {axis: "x"|"z" (the axis cars move along), c (offset of the street), dir, half (cars run for s in [-half, half] from the middle `mid`), lane (the world
 * coordinate across the line), hx, hz, cars: [], crossings: [{s, box, other}]} where s is the world coordinate along the axis, in travel order of increasing s.
 * A box: {x, z (world middle), owner: null}.
 *
 * @param {number} cx @param {number} cz - integer middle of the district
 * @param {number} reach - blocks from the middle that the streets reach (city.js `(RADIUS_BLOCKS + 0.5) * PITCH`)
 * @returns {{lines: object[], boxes: object[]}}
 *
 * @example const n = buildNetwork(0, 0, 77); [n.lines.length, n.boxes.length] // [12, 32]
 */
export function buildNetwork(cx, cz, reach) {
  const lines = [], boxes = [];
  for (const axis of ["x", "z"]) for (const c of lineOffsets(reach)) {
    const dir = laneDirection(c), centre = axis === "x" ? cx : cz;
    lines.push({axis, c, dir, centre, half: Math.sqrt(reach * reach - c * c), lane: (axis === "x" ? cz : cx) + c + 0.5, hx: axis === "x" ? dir : 0, hz: axis === "z" ? dir : 0, cars: [], crossings: []});
  }
  const xLines = lines.filter(l => l.axis === "x"), zLines = lines.filter(l => l.axis === "z");
  for (const lx of xLines) for (const lz of zLines) {
    if (Math.hypot(lx.c, lz.c) > reach - EXIT_MARGIN) continue; // the paving ends before the box
    const box = {x: lz.lane, z: lx.lane, owner: null};
    boxes.push(box);
    lx.crossings.push({s: box.x, box, other: lz});
    lz.crossings.push({s: box.z, box, other: lx});
  }
  for (const line of lines) line.crossings.sort((a, b) => a.s - b.s);
  return {lines, boxes};
}

/** Pure function. The world coordinate of a box along a line's axis. */
const boxAlong = (box, line) => (line.axis === "x" ? box.x : box.z);

/**
 * Pure function. World x and z of the point `s` along a line, written into `out` (no allocation).
 *
 * @example const line = buildNetwork(0, 0, 77).lines.find(l => l.axis === "z"); lanePoint(line, 10, []) // [line.lane, 10]
 */
export function lanePoint(line, s, out) {
  if (line.axis === "x") { out[0] = s; out[1] = line.lane; } else { out[0] = line.lane; out[1] = s; }
  return out;
}

/**
 * Pure function. The index in `line.crossings` of the first crossing whose middle is ahead of a car at `s` (in the line's direction), or -1 when there is none.
 *
 * @example const l = buildNetwork(0, 0, 77).lines.find(l => l.axis === "x" && l.dir > 0); l.crossings[firstAhead(l, 0)].s > 0 // true
 */
export function firstAhead(line, s) {
  const {crossings, dir} = line;
  if (dir > 0) { for (let i = 0; i < crossings.length; i++) if (crossings[i].s > s) return i; return -1; }
  for (let i = crossings.length - 1; i >= 0; i--) if (crossings[i].s < s) return i;
  return -1;
}

/**
 * Pure function. Whether a point (world x, z) is inside a box, widened by `reach` blocks all round (default: a little roomy, so a walker at the kerb counts).
 * A body can ask for more room: a walker about to cross carries a `reach` that covers the swing of a turning car.
 * @example inBox({x: 0, z: 0}, 1, 1) // true
 * @example inBox({x: 0, z: 0}, 5, 0) // false
 * @example inBox({x: 0, z: 0}, 3.5, 2, BOX_HALF + 2.6) // true (a walker waiting at the corner)
 */
export const inBox = (box, x, z, reach = BOX_HALF + 0.6) => Math.abs(x - box.x) < reach && Math.abs(z - box.z) < reach;

/**
 * Query. Whether any obstacle stands inside a box.
 * @param {{x: number, z: number, reach?: number}[]} obstacles
 */
export function boxBlocked(box, obstacles) {
  for (let i = 0; i < obstacles.length; i++) if (inBox(box, obstacles[i].x, obstacles[i].z, obstacles[i].reach)) return true;
  return false;
}

/**
 * Pure function. A new car on a line, ready to be pushed on `line.cars`. All the state of a car is plain numbers (traffic.js adds the assembly).
 *
 * @param {object} line @param {number} s - place along the line @param {number} cruise - blocks per second
 * @example const c = newCar(buildNetwork(0, 0, 77).lines[0], 5, 7); [c.speed, c.turn] // [7, false]
 */
export function newCar(line, s, cruise) {
  const car = {line, s, x: 0, z: 0, y: 0, hx: line.hx, hz: line.hz, speed: cruise, cruise, halfLen: CAR_HALF_LEN, next: firstAhead(line, s),
    holds: null, holdS: 0, via: null, advance: false, turn: false, p: 0, still: 0, asm: null, stamp: 0};
  lanePoint(line, s, POSE); car.x = POSE[0]; car.z = POSE[1];
  return car;
}
const POSE = [0, 0, 0, 0];

/**
 * Query. The speed a new car may start at on a line at `s`, or 0 when it cannot be put there: not inside a crossing, not on or too near another car, and with room to
 * stop for the car ahead and for the next crossing (a car appears already rolling, so it must be able to brake from where it is).
 *
 * @param {object} line @param {number} s - place along the line @param {number} cruise - the speed it would like
 * @returns {number} blocks per second, 0 for "not here"
 *
 * @example const l = buildNetwork(0, 0, 77).lines[0]; spawnSpeed(l, l.centre - l.dir * 70, 8) // 8 (open street, far from a crossing)
 * @example const l = buildNetwork(0, 0, 77).lines[0]; spawnSpeed(l, l.crossings[2].s, 8) // 0 (in a crossing)
 */
export function spawnSpeed(line, s, cruise) {
  const dir = line.dir, room = 2 * CAR_HALF_LEN + MIN_GAP;
  let speed = cruise;
  for (const cr of line.crossings) if (Math.abs(cr.s - s) < BOX_HALF + CAR_HALF_LEN + MIN_GAP) return 0;
  for (const o of line.cars) {
    const d = (o.s - s) * dir;
    if (Math.abs(d) < room) return 0;
    if (d > 0) speed = Math.min(speed, followSpeed(d - room, o.speed)); // (d - room is the bumper gap less MIN_GAP)
  }
  const i = firstAhead(line, s);
  if (i >= 0) speed = Math.min(speed, brakeSpeed((line.crossings[i].s - s) * dir - BOX_HALF - CAR_HALF_LEN - STOP_GAP));
  return speed;
}

/** Query. Gap (blocks, bumper to bumper) to the nearest car ahead on the car's line (Infinity when none), and that car's speed, in the returned shared record. */
const AHEAD = {gap: Infinity, speed: 0};
function carAhead(car) {
  const {line} = car, dir = line.dir;
  AHEAD.gap = Infinity; AHEAD.speed = 0;
  for (let i = 0; i < line.cars.length; i++) {
    const o = line.cars[i], gap = (o.s - car.s) * dir - o.halfLen - car.halfLen;
    if (o !== car && (o.s - car.s) * dir > 0 && gap < AHEAD.gap) { AHEAD.gap = gap; AHEAD.speed = o.speed; }
  }
  return AHEAD;
}

/**
 * Query. The speed that lets a car stop before the nearest obstacle in its way, or Infinity when the way is clear.
 *
 * @param {object} car @param {{x: number, y: number, z: number}[]} obstacles
 */
export function obstacleSpeed(car, obstacles) {
  let best = Infinity;
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i], dx = o.x - car.x, dz = o.z - car.z, f = dx * car.hx + dz * car.hz;
    if (f <= 0 || f > OBSTACLE_LOOK || Math.abs(dx * car.hz - dz * car.hx) > OBSTACLE_SIDE || Math.abs(o.y - car.y) > OBSTACLE_HEIGHT) continue;
    best = Math.min(best, brakeSpeed(f - car.halfLen - STOP_GAP));
  }
  return best;
}

/**
 * Query. Whether a turning car has room on the street it turns into: no car between the box edge and TURN_ROOM blocks past it.
 * @param {object} crossing - the crossing on the street the car is on (`other` is the street it would turn into)
 */
function turnRoom(crossing) {
  const to = crossing.other, dir = to.dir, from = boxAlong(crossing.box, to) + dir * BOX_HALF;
  for (let i = 0; i < to.cars.length; i++) {
    const o = to.cars[i], t = (o.s - from) * dir;
    if (t + o.halfLen > 0 && t - o.halfLen < TURN_ROOM) return false;
  }
  return true;
}

/**
 * Command. Lets go of the box a car holds (a car that is removed, or whose tail is out of it).
 * @param {object} car
 */
export function releaseBox(car) {
  if (car.holds) { car.holds.owner = null; car.holds = null; car.via = null; car.advance = false; }
}

/**
 * Query. Whether another car on the same street stands between a car and the far side of a box (its tail has not cleared the box yet): the car behind it must queue
 * and must not reserve the box, or it would hold the box for a leader that waits for it.
 */
function carBeforeBox(car, cr) {
  const {line} = car, dir = line.dir;
  for (let i = 0; i < line.cars.length; i++) {
    const o = line.cars[i];
    if (o !== car && (o.s - car.s) * dir > 0 && (o.s - dir * o.halfLen - cr.s) * dir <= BOX_HALF) return true;
  }
  return false;
}

/** Command. The car's nose is in reach of the next box: reserves it when it is free (deciding at once whether to turn), else brakes to stop before it. Returns the speed limit. */
function reserve(car, cr, ctx) {
  const entry = (cr.s - car.s) * car.line.dir - BOX_HALF - car.halfLen; // room from the nose to the box edge
  if (entry > RESERVE_DISTANCE) return Infinity;
  if (cr.box.owner || carBeforeBox(car, cr) || boxBlocked(cr.box, ctx.obstacles)) return brakeSpeed(entry - STOP_GAP);
  cr.box.owner = car; car.holds = cr.box; car.holdS = cr.s;
  car.via = ctx.roll() < ctx.turnChance && turnRoom(cr) ? cr : null; // via: the crossing to turn at, or null to go straight
  car.advance = !car.via; // a car that goes straight points at the next crossing once it is out (a turner is handed over by joinLine)
  return Infinity;
}

/** Command. The car has left its street for the crossing street: it is on that line's list now, at the box exit, pointing at the crossing after. */
function joinLine(car) {
  const from = car.line, to = car.via.other, crossing = to.crossings.find(c => c.other === from);
  from.cars.splice(from.cars.indexOf(car), 1);
  to.cars.push(car);
  car.line = to; car.s = crossing.s + to.dir * BOX_HALF; car.turn = false; car.holdS = crossing.s; car.via = null; car.advance = false;
  car.next = to.crossings.indexOf(crossing) + to.dir;
  car.hx = to.hx; car.hz = to.hz;
  lanePoint(to, car.s, POSE); car.x = POSE[0]; car.z = POSE[1];
}

/** Command. Moves a turning car along its arc by its speed; a finished turn hands it to the other street. */
function turnStep(car, dt) {
  const box = car.holds, line = car.line, to = car.via.other;
  car.p += car.speed * dt / ARC_LENGTH;
  if (car.p >= 1) return joinLine(car);
  turnPose(box.x, box.z, line.hx, line.hz, to.hx, to.hz, car.p, POSE);
  car.x = POSE[0]; car.z = POSE[1]; car.hx = POSE[2]; car.hz = POSE[3];
  car.s = line.axis === "x" ? car.x : car.z; // projected on the old street: cars behind keep their gap to the turner
}

/**
 * Command. One step of one car (see the file header): reserve and release crossing boxes, turn, keep the gap, stop for obstacles, accelerate. It writes the car's
 * x, z, hx, hz and speed, and moves it to the other street's list after a turn. The caller removes a car for which it returns false (it reached the end of its street).
 *
 * @param {object} car - from newCar
 * @param {number} dt - seconds
 * @param {{obstacles: {x: number, y: number, z: number}[], turnChance: number, roll: () => number}} ctx - `roll` gives a random number in [0, 1)
 * @returns {boolean} whether the car stays
 */
export function stepCar(car, dt, ctx) {
  const line = car.line, dir = line.dir, cr = car.next >= 0 && car.next < line.crossings.length ? line.crossings[car.next] : null;
  let target = car.cruise;
  if (car.turn) target = TURN_SPEED;
  else {
    if (cr && !car.holds) target = Math.min(target, reserve(car, cr, ctx));
    const toArc = cr ? (cr.s - car.s) * dir - BOX_HALF : Infinity; // blocks until the arc begins
    if (car.via && toArc <= 0) { // the car is at the box middle line minus the radius: begin the arc, keeping what the step overshot
      car.turn = true; car.p = -toArc / ARC_LENGTH;
      target = TURN_SPEED;
    } else {
      if (car.via) target = Math.min(target, Math.sqrt(TURN_SPEED * TURN_SPEED + 2 * BRAKE * toArc)); // slow to the turning speed by the arc
      const a = carAhead(car);
      if (a.gap < Infinity) target = Math.min(target, followSpeed(a.gap - MIN_GAP, a.speed));
    }
  }
  target = Math.min(target, obstacleSpeed(car, ctx.obstacles));
  car.speed = Math.max(0, car.speed + Math.max(-BRAKE * dt, Math.min(ACCEL * dt, target - car.speed)));
  car.still = car.speed < 0.05 ? car.still + dt : 0;
  if (car.turn) turnStep(car, dt);
  else { car.s += dir * car.speed * dt; lanePoint(line, car.s, POSE); car.x = POSE[0]; car.z = POSE[1]; }
  const now = car.line;
  if (car.holds && !car.turn && (car.s - now.dir * car.halfLen - car.holdS) * now.dir > BOX_HALF) { // the tail is out of the box
    const advance = car.advance;
    releaseBox(car);
    if (advance) car.next += dir;
  }
  return now.dir * car.s < now.half - EXIT_MARGIN + now.dir * now.centre;
}

/**
 * Pure function. A place along a line in the ring round a point (the player): at least `rMin` and at most `rMax` blocks from it (as the crow flies), on the line's
 * paved stretch, away from either end. Picks the radius and the side from two random numbers. NaN when the line does not come into the ring.
 *
 * @param {object} line @param {number} px @param {number} pz - the point
 * @param {number} rMin @param {number} rMax
 * @param {number} r1 @param {number} r2 - random numbers in [0, 1)
 * @returns {number} s along the line, or NaN
 *
 * @example const l = buildNetwork(0, 0, 77).lines.find(l => l.axis === "z" && l.c === 11); Math.round(ringSpot(l, l.lane, 0, 30, 60, 0, 0)) // -30
 * @example const l = buildNetwork(0, 0, 77).lines.find(l => l.axis === "z" && l.c === 11); ringSpot(l, l.lane + 200, 0, 30, 60, 0, 0) // NaN (too far from the street)
 */
export function ringSpot(line, px, pz, rMin, rMax, r1, r2) {
  const across = (line.axis === "x" ? pz : px) - line.lane, along = line.axis === "x" ? px : pz;
  if (Math.abs(across) >= rMax) return NaN;
  const lo = Math.sqrt(Math.max(0, rMin * rMin - across * across)), hi = Math.sqrt(rMax * rMax - across * across);
  const s = along + (r2 < 0.5 ? -1 : 1) * (lo + r1 * (hi - lo)), end = line.half - EXIT_MARGIN - 2 * CAR_HALF_LEN;
  return Math.abs(s - line.centre) < end ? s : NaN;
}

/**
 * Pure function. How many blocks of a street lie within `radius` of a point (the stretch of the line inside the circle, cut to the paving).
 *
 * @example const l = buildNetwork(0, 0, 77).lines.find(l => l.axis === "z" && l.c === 11); Math.round(visibleLength(l, l.lane, 0, 20)) // 40
 * @example const l = buildNetwork(0, 0, 77).lines.find(l => l.axis === "z" && l.c === 11); visibleLength(l, l.lane + 50, 0, 20) // 0
 */
export function visibleLength(line, px, pz, radius) {
  const across = (line.axis === "x" ? pz : px) - line.lane, along = (line.axis === "x" ? px : pz) - line.centre;
  if (Math.abs(across) >= radius) return 0;
  const reach = Math.sqrt(radius * radius - across * across);
  return Math.max(0, Math.min(line.half, along + reach) - Math.max(-line.half, along - reach));
}
