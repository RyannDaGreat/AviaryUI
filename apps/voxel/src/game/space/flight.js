/**
 * The spaceship's flight model: pure functions of the state, the keys and the time step. Two regimes:
 * - In the air (inside a world, chart frame): the hull stays level (riders need a level floor, see assembly/airship.js), yaw only. Thrusters hover
 *   it with no keys held; W and S push along the nose, Space and Shift climb and sink, A and D turn. The thinner the air (the higher), the faster
 *   it may go, so a climb out of the atmosphere takes about half a minute and not an hour.
 * - In space (belt frame): full 3D orientation. A and D turn (yaw), Space and Shift pitch, W and S thrust along the nose. Speed is capped by the
 *   distance to the nearest surface, so the ship is easy to steer near a world and still crosses the belt in seconds.
 * Keys: {fwd: -1..1, turn: -1..1 (left positive), climb: -1..1, boost: 0|1}.
 */
import {qmul, qaxis, qrot, qnorm, vdot, vcross, add, sub, scale, len, norm, bodyById, bodyCentre, bodyQuat, overBody, rayBody, BODIES} from "./belt.js";
import {NORMALS} from "./cube.js";
import {smoothstep} from "../noise.js";
import {SPECTATOR_EASE} from "../spectator.js";

/** Air: cruise speed at the ground (blocks per second), the height over which the top speed doubles, the boost factor, the acceleration time. */
export const AIR = {speed: 24, doubling: 300, boost: 3, accelTime: 1.6};
/**
 * Air: climb speed at the ground (blocks per second) and its growth per block of height; its ceiling (a long climb through thinning air: at this
 * speed the sky takes about half a minute to go from blue to black, long enough to watch it, where a speed that kept doubling crossed the whole
 * change in three seconds); turn rate (radians per second); easing rate of the controls.
 */
export const CLIMB = {base: 14, perBlock: 0.08, cap: 400, turn: 0.9, ease: 2.5};
/**
 * Steering by the mouse. In the air the ship turns toward the look at (gain per second of the angle between them) at most turnRate radians per
 * second, eased at rate ease; the nose pitch is the look's pitch, so thrust goes where you look; the left and right keys slide the ship sideways
 * (strafe: share of the top speed). In space the mouse turns the belt about the ship, smoothed over smooth seconds; the left and right keys roll it
 * (radians per second) and the climb keys thrust up and down (share of the top speed).
 */
export const STEER = {gain: 4, turnRate: 2.2, ease: 8, strafe: 0.6, smooth: 0.12, roll: 1.1, strafeSpace: 0.5};
/**
 * Take-off and landing. Spool: seconds the engines take to come up to full power from the ground (the ship lifts off heavy, not at once) and to wind
 * down. Landing: the descent rate of the landing assist is this share of the height per second (so it eases off toward the ground), never under the
 * touchdown rate (blocks per second) and never over the climb speed.
 */
export const FLIGHT = {spoolUp: 2.4, spoolDown: 1.2, landShare: 0.6, touchdown: 3};
/** Space: turn and pitch rates (radians per second), thrust acceleration time (seconds to top speed), damping per second with no thrust. */
export const SPACE = {turn: 0.8, pitch: 0.8, accelTime: 2.5, damping: 0.7};
/**
 * Space: top speed as a share of the distance to the nearest surface per second, with a floor and a ceiling (blocks per second); boost raises the
 * ceiling only, so near a world the ship is as slow with boost as without.
 * The ceiling keeps one frame's step (at 30 frames per second) under the distance at which the descent into a world is checked (BODY_ENTRY_MARGIN in
 * space/index.js would otherwise be overshot near a world).
 */
export const SPACE_SPEED = {share: 0.25, min: 60, max: 6000, boost: 5};

/**
 * The cruise drive (the navigation computer, nav.js): the ship turns to its target at `turnRate` (radians per second), and its top speed is `share`
 * of the distance to the nearest surface per second, between `min` and `max` (blocks per second). Leaving a world the speed grows by itself the
 * farther the ship gets, and near a world it drops by itself, so open space takes seconds and the ship cannot overshoot: one frame (a tenth of a
 * second at worst) moves it at most a tenth of the distance to the nearest surface. `ease` is how fast the velocity follows its target (per
 * second); `aligned` the range of the cosine between nose and target over which thrust comes in (no thrust sideways while turning); `cancelLook`
 * the mouse turn in one step (radians) that counts as steering and ends the cruise. A world in the way is flown round (`cruiseAim`): it counts as
 * a cube that reaches `clearance` times its entry height beyond its surface (the ship keeps off it: no world but the target takes a cruising ship in,
 * `landingWorld`, so the air over a world on the way is no obstacle, only its cube); `sideMin` is how much of the course must be across
 * the world's outward direction to go that way (else the ship's own right is used), `rise` how much outward to add while going round.
 */
export const CRUISE = {share: 0.8, min: 400, max: 90000, turnRate: 1.4, ease: 1.2, aligned: [0.6, 0.97], cancelLook: 0.004, clearance: 0.1, sideMin: 0.2, rise: 0.25};

/**
 * Pure function. The world that may take a ship in at this place: while the cruise drive flies to a target, only the target (the Moon sits inside the
 * air of the home world, so a nearest-world rule landed every cruise from the yard back at home); otherwise the nearest world.
 *
 * @param {string|null} cruise - id of the cruise target, or null when the pilot flies by hand
 * @param {number[]} pos - ship, belt space
 * @param {number} t - belt time
 * @param {{body: object, h: number}} near - from nearestBody
 * @returns {{body: object, h: number, face: number, u: number, v: number}}
 * @example landingWorld(null, [0, 40000, 0], 0, nearestBody([0, 40000, 0], 0)).body.id // "home"
 * @example landingWorld("moon", [0, 40000, 0], 0, nearestBody([0, 40000, 0], 0)).body.id // "moon"
 */
export function landingWorld(cruise, pos, t, near) {
  if (!cruise) return near;
  const body = bodyById(cruise);
  return {body, ...overBody(body, pos, t)};
}

/**
 * How a ship in space comes to enter a world by hand (`enteredWorld`). `margin`: blocks under a world's entry height the ship must sink before it is taken in (the
 * ship leaves the air at the entry height itself, so it is not taken straight back). `closing`: the share of the ship's speed that must point at the world's face (a
 * grazing pass is under this; 0.17 is about ten degrees below the horizon). `still`: relative speeds under this (blocks per second) have no course. `lookahead`: seconds a
 * body's velocity is measured over (orbits are smooth).
 */
export const ENTRY = {margin: 20, closing: 0.17, still: 0.5, lookahead: 0.5};

/**
 * Pure function. The belt velocity of a body (the Moon goes round the home world; the others stand still).
 * @example bodyVelocity(bodyById("home"), 0) // [0, 0, 0]
 */
export const bodyVelocity = (body, t) => scale(sub(bodyCentre(body, t + ENTRY.lookahead), bodyCentre(body, t)), 1 / ENTRY.lookahead);

/**
 * Pure function. The world a ship flown by hand enters, or null while it enters none. A world takes a ship in when it has sunk under the world's entry height AND its
 * course closes on the world's face (a pass that grazes through the air of a world loads nothing). Entry heights nest (the Moon's whole 1200 high shell lies inside the
 * 13000 high one of the home world, whose height is measured to the cube's nearest face plane), so of the worlds that could take the ship the one with the lowest entry
 * height (the innermost) comes first, and a world is passed over while the course meets the entry shell of a world with a lower entry height before its own face (the way to the Moon crosses
 * the home world's air: the Moon, not home, is where the ship goes). A cruise (the navigation computer) enters its target alone, wherever it comes from.
 *
 * @param {string|null} cruise - id of the cruise target, or null when the pilot flies by hand
 * @param {number[]} pos - ship, belt space
 * @param {number[]} vel - ship velocity, belt space
 * @param {number} t - belt time
 * @returns {{body: object, h: number, face: number, u: number, v: number}|null} same as nearestBody
 * @example enteredWorld(null, [0, 20000, 0], [0, 0, 0], 0) // null
 * @example enteredWorld(null, [0, 26000, 0], [0, -100, 0], 0)?.body.id // "home" (sunk to 9616 over the top face, falling toward it)
 * @example enteredWorld(null, [0, 26000, 0], [100, 0, 0], 0) // null (the same height but flying level: it only grazes)
 */
export function enteredWorld(cruise, pos, vel, t) {
  const open = body => { const o = overBody(body, pos, t); return {body, ...o, enters: o.h < body.entry - ENTRY.margin}; };
  if (cruise) { const w = open(bodyById(cruise)); return w.enters ? w : null; }
  const speed = len(vel), shell = b => ({...b, N: b.N + 2 * b.entry});
  const worlds = BODIES.map(open).filter(w => w.enters).sort((a, b) => a.body.entry - b.body.entry);
  return worlds.find(w => {
    const rel = sub(vel, bodyVelocity(w.body, t)), relSpeed = len(rel); // closing is measured against the world's own motion (the Moon is carried round the home world)
    if (relSpeed < ENTRY.still) return false;
    const n = qrot(bodyQuat(w.body, t), NORMALS[w.face]), closing = -vdot(rel, n) / relSpeed;
    if (closing < ENTRY.closing) return false;
    const dir = speed >= ENTRY.still ? scale(vel, 1 / speed) : scale(rel, 1 / relSpeed), face = rayBody(w.body, pos, dir, t)?.distance ?? Infinity;
    return !BODIES.some(b => b.entry < w.body.entry && (overBody(b, pos, t).h < b.entry || (rayBody(shell(b), pos, dir, t)?.distance ?? Infinity) < face)); // inside an inner shell: that world is the one to enter
  }) ?? null;
}

/**
 * Pure function. Top cruise speed at a distance from the nearest surface.
 * @example cruiseTopSpeed(1000) // 800
 * @example cruiseTopSpeed(1e7) // 90000
 */
export const cruiseTopSpeed = distance => Math.min(CRUISE.max, Math.max(CRUISE.min, distance * CRUISE.share));

/**
 * Pure function. A quaternion turned so its nose (local -z) comes toward a direction, by at most an angle, the short way.
 *
 * @param {number[]} q - orientation (quaternion)
 * @param {number[]} dir - unit direction to face
 * @param {number} maxAngle - radians
 * @returns {number[]} the new orientation
 * @example qrot(turnToward([0, 0, 0, 1], [1, 0, 0], 10), [0, 0, -1]).map(Math.round) // [1, 0, 0] (enough angle: it faces the target)
 * @example Math.acos(qrot(turnToward([0, 0, 0, 1], [1, 0, 0], 0.5), [0, 0, -1])[2] * -1).toFixed(2) // "0.50" (half a radian of the way)
 */
export function turnToward(q, dir, maxAngle) {
  const nose = qrot(q, [0, 0, -1]), angle = Math.acos(Math.max(-1, Math.min(1, vdot(nose, dir))));
  if (angle < 1e-9) return q;
  const axis = vcross(nose, dir), l = len(axis), about = l < 1e-9 ? qrot(q, [0, 1, 0]) : scale(axis, 1 / l); // facing away: turn about the ship's own up
  return qnorm(qmul(qaxis(about, Math.min(angle, maxAngle)), q));
}

/**
 * Pure function. The direction the cruise drive flies at: straight at the target, or round a world that is in the way (a ship whose target lies behind
 * the planet it left would otherwise fly into it). A world blocks when the course meets its shell (the world's cube grown by CRUISE.clearance
 * of its entry height) before the target, or when the ship is inside the shell and the course points into the world. Far from a blocking world the
 * course turns just far enough to graze the sphere round its shell (a small turn: flying across the world's outward direction from far away swerved a
 * quarter of the sky); near it, or inside its shell, the ship flies along the world (across its outward direction, with a little outward). The nearest
 * blocking world is dealt with first and the new course is checked again, so a detour round one world that points into another is turned aside too.
 *
 * @param {number[]} pos - ship, belt space
 * @param {number[]} target - the target's centre
 * @param {object[]} bodies - the BODIES rows that must be avoided (every one but the target)
 * @param {number} t - belt time
 * @param {number[]} right - the ship's right (unit), used when the course goes straight through the world
 * @returns {number[]} unit direction
 * @example cruiseAim([0, 0, 50000], [0, 0, -50000], [], 0, [1, 0, 0]) // [0, 0, -1] (nothing in the way)
 * @example cruiseAim([0, 0, 50000], [0, 0, -50000], [bodyById("home")], 0, [1, 0, 0])[0] // 0.61 (the home world is in the way: a turn that just grazes its sphere)
 */
export function cruiseAim(pos, target, bodies, t, right) {
  const rel = sub(target, pos), dist = len(rel);
  let dir = scale(rel, 1 / dist);
  for (let pass = 0; pass < bodies.length; pass++) {
    let block = null;
    for (const b of bodies) {
      const shell = {...b, N: b.N + 2 * b.entry * CRUISE.clearance}, inside = overBody(shell, pos, t).h < 0, hit = inside ? null : rayBody(shell, pos, dir, t);
      const toBody = sub(bodyCentre(b, t), pos), d = len(toBody), away = scale(toBody, -1 / d), reach = inside ? (vdot(dir, away) < 0 ? 0 : Infinity) : hit && hit.distance < dist ? hit.distance : Infinity;
      if (reach < (block?.reach ?? Infinity)) block = {away, reach, d, R: shell.N / 2 * Math.sqrt(3)};
    }
    if (!block) return dir;
    if (block.d > block.R) { // outside the sphere round the shell: turn from the body's direction to the sphere's edge, on the side the course already leans to
      const u = scale(block.away, -1);
      let w = sub(dir, scale(u, vdot(dir, u)));
      if (len(w) < CRUISE.sideMin * CRUISE.sideMin) w = sub(right, scale(u, vdot(right, u)));
      const a = Math.asin(block.R / block.d);
      dir = norm(add(scale(u, Math.cos(a)), scale(norm(w), Math.sin(a))));
      continue;
    }
    let side = sub(dir, scale(block.away, vdot(dir, block.away)));
    if (len(side) < CRUISE.sideMin) side = sub(right, scale(block.away, vdot(right, block.away)));
    dir = norm(add(norm(side), scale(block.away, CRUISE.rise)));
  }
  return dir;
}

/**
 * Pure function. Whether the pilot is steering (a cruise ends): the mouse turned more than CRUISE.cancelLook this step, or a turn, climb or back key is held.
 *
 * @param {{fwd: number, turn: number, climb: number}} k - keys
 * @param {{yaw: number, pitch: number}|null} look - the mouse turn of this step (radians)
 * @example pilotSteering({fwd: 1, turn: 0, climb: 0}, {yaw: 0, pitch: 0}) // false (W alone is no steering)
 * @example pilotSteering({fwd: 0, turn: 1, climb: 0}, null) // true
 * @example pilotSteering({fwd: 0, turn: 0, climb: 0, side: 1}, null) // true (a spectator's sideways key)
 * @example pilotSteering({fwd: 1, turn: 0, climb: 0}, {yaw: 0.02, pitch: 0}) // true
 */
export const pilotSteering = (k, look) => k.turn !== 0 || k.climb !== 0 || k.fwd < 0 || (k.side ?? 0) !== 0 || (!!look && Math.hypot(look.yaw, look.pitch) > CRUISE.cancelLook);

/**
 * Pure function. Easing toward a target at a rate (1/s).
 * @example ease(0, 10, 2, 0.25) // 5
 */
export const ease = (value, target, rate, dt) => value + (target - value) * Math.min(1, rate * dt);

/**
 * Pure function. Top air speed at a height over the ground.
 * @example airTopSpeed(0, 0) // 24
 * @example airTopSpeed(300, 0) // 48
 */
export const airTopSpeed = (height, boost) => AIR.speed * (1 + Math.max(0, height) / AIR.doubling) * (boost ? AIR.boost : 1);

/**
 * Pure function. Top climb speed at a height over the ground.
 * @example climbSpeed(0) // 14
 * @example climbSpeed(1000) // 94
 */
export const climbSpeed = (height, boost = 0) => Math.min(CLIMB.cap, CLIMB.base + CLIMB.perBlock * Math.max(0, height)) * (boost ? AIR.boost : 1);

/**
 * Pure function. The signed angle (radians, -pi..pi) from b to a.
 * @example angleDiff(0.1, 2 * Math.PI) // 0.1
 * @example angleDiff(-3, 3) // 0.28318530717958623 (the short way round)
 */
export const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/**
 * Pure function. The key value (-1..0) of the landing assist: the descent that brings a ship down to the ground gently.
 * @example landingKey(1000, 0) // -1 (fast while high)
 * @example landingKey(10, 0) // -0.41 (6 blocks per second of the 14.8 the climb speed allows)
 * @example landingKey(0, 0) // -0.21 (the touchdown rate, 3 of 14)
 */
export const landingKey = (height, boost = 0) => {
  const top = climbSpeed(height, boost), rate = Math.min(top, Math.max(FLIGHT.touchdown, FLIGHT.landShare * Math.max(0, height)));
  return -rate / top;
};

/**
 * Pure function. How much of full power the engines give toward a goal: eases up over FLIGHT.spoolUp, down over FLIGHT.spoolDown.
 * @example spoolStep(0, true, 1.2) // 0.5
 * @example spoolStep(1, false, 0.6) // 0.5
 */
export const spoolStep = (spool, wants, dt) => Math.max(0, Math.min(1, spool + (wants ? dt / FLIGHT.spoolUp : -dt / FLIGHT.spoolDown)));

/**
 * Pure function. One step of air flight.
 *
 * @param {{yaw: number, speed: number, climb: number, turn: number, spool?: number, lateral?: number}} s - heading (radians), forward speed, vertical speed (blocks per second), turn rate, engine power 0..1 (0 when missing), sideways speed (right positive)
 * @param {{fwd: number, turn: number, climb: number, boost: number, aim?: {yaw: number, pitch: number}}} k - keys; with `aim` (the look: world yaw and pitch) the mouse steers: the ship turns toward the yaw, thrust goes along the pitch, and `turn` slides sideways
 * @param {number} height - blocks over the ground under the ship
 * @param {number} dt - seconds
 * @returns {{yaw: number, speed: number, climb: number, turn: number, spool: number, lateral: number, vel: number[]}} vel: chart velocity [vx, vy, vz]
 * @example airStep({yaw: 0, speed: 0, climb: 0, turn: 0}, {fwd: 1, turn: 0, climb: 0, boost: 0, aim: {yaw: 0, pitch: 1.2}}, 0, 10).climb > 20 // true (looking up and thrusting climbs)
 * @example airStep({yaw: 0, speed: 0, climb: 0, turn: 0}, {fwd: 1, turn: 0, climb: 0, boost: 0}, 0, 10).vel.map(Math.round) // [0, 0, -24]
 */
export function airStep(s, k, height, dt) {
  const top = airTopSpeed(height, k.boost), steer = !!k.aim, pitch = steer ? k.aim.pitch : 0, cs = climbSpeed(height, k.boost);
  const speed = ease(s.speed, k.fwd * top * Math.cos(pitch), (k.fwd ? 1 : 2) / AIR.accelTime, dt);
  const spool = spoolStep(s.spool ?? 0, k.climb > 0 || k.fwd !== 0, dt), lift = k.climb > 0 ? spool * spool : 1; // a climb starts slowly: the engines come up first
  const nose = steer ? k.fwd * top * Math.sin(pitch) * spool * spool : 0; // thrust along a raised nose climbs
  const climb = ease(s.climb, Math.max(-cs, Math.min(cs, k.climb * cs * lift + nose)), CLIMB.ease, dt);
  const turnTarget = steer ? Math.max(-STEER.turnRate, Math.min(STEER.turnRate, angleDiff(k.aim.yaw, s.yaw) * STEER.gain)) : k.turn * CLIMB.turn;
  const turn = ease(s.turn, turnTarget, steer ? STEER.ease : CLIMB.ease, dt);
  const yaw = s.yaw + turn * dt, lateral = ease(s.lateral ?? 0, steer ? -k.turn * top * STEER.strafe : 0, CLIMB.ease, dt);
  return {yaw, speed, climb, turn, spool, lateral, vel: [-Math.sin(yaw) * speed + Math.cos(yaw) * lateral, climb, -Math.cos(yaw) * speed - Math.sin(yaw) * lateral]};
}

/**
 * Pure function. An orientation turned by the mouse of one step: yaw about its own up (left positive), then pitch about its own right (up positive).
 *
 * @param {number[]} q - orientation (quaternion)
 * @param {{yaw: number, pitch: number}} look - radians turned this step
 * @returns {number[]} the new orientation
 * @example qrot(lookTurn([0, 0, 0, 1], {yaw: Math.PI / 2, pitch: 0}), [0, 0, -1]).map(Math.round) // [-1, 0, 0] (a quarter turn to the left)
 */
export function lookTurn(q, look) {
  return qmul(qmul(q, qaxis([0, 1, 0], look.yaw)), qaxis([1, 0, 0], look.pitch));
}

/**
 * Pure function. One step of a spectator's flight in space (the ghost ship, space/ghost.js): the mouse turns the view as it turns a ship, and the
 * keys move it along its own axes with the spectator's feel (spectator.js): forward along the look, left and right level with it, up and down along its up,
 * a diagonal no faster, the velocity easing to the keys in about a tenth of a second and stopping when they are let go (there is no drift).
 *
 * @param {{pos: number[], vel: number[], quat: number[]}} s - belt position, belt velocity, belt orientation
 * @param {{fwd: number, side: number, climb: number, look?: {yaw: number, pitch: number}}} k - keys (side: right positive, climb: up positive) and the mouse turn of this step
 * @param {number} top - blocks per second at full keys (spectator.js spectatorSpaceSpeed)
 * @param {number} dt - seconds
 * @returns {{pos: number[], vel: number[], quat: number[]}}
 * @example freeStep({pos: [0, 0, 0], vel: [0, 0, 0], quat: [0, 0, 0, 1]}, {fwd: 1, side: 0, climb: 0}, 100, 1).vel.map(Math.round) // [0, 0, -100]
 * @example freeStep({pos: [0, 0, 0], vel: [0, 0, -100], quat: [0, 0, 0, 1]}, {fwd: 0, side: 0, climb: 0}, 100, 1).vel.map(Math.round) // [0, 0, 0]
 */
export function freeStep(s, k, top, dt) {
  const q = qnorm(k.look ? lookTurn(s.quat, k.look) : s.quat);
  const axes = [qrot(q, [0, 0, -1]), qrot(q, [1, 0, 0]), qrot(q, [0, 1, 0])], want = [k.fwd, k.side, k.climb];
  const push = axes.reduce((sum, a, i) => add(sum, scale(a, want[i])), [0, 0, 0]), l = len(push), target = scale(push, (l > 1 ? 1 / l : 1) * top);
  const vel = s.vel.map((v, i) => ease(v, target[i], SPECTATOR_EASE, dt));
  return {pos: add(s.pos, scale(vel, dt)), vel, quat: q};
}

/**
 * Pure function. Top speed in space at a distance from the nearest surface.
 * @example spaceTopSpeed(1000, 0) // 250
 * @example spaceTopSpeed(1e7, 1) // 30000
 */
export const spaceTopSpeed = (distance, boost) => Math.min(SPACE_SPEED.max * (boost ? SPACE_SPEED.boost : 1), Math.max(SPACE_SPEED.min, distance * SPACE_SPEED.share));

/**
 * Pure function. One step of space flight.
 *
 * @param {{pos: number[], vel: number[], quat: number[]}} s - belt position, belt velocity, belt orientation
 * @param {{fwd: number, turn: number, climb: number, boost: number, look?: {yaw: number, pitch: number}, cruise?: {dir: number[]}}} k - keys (climb pitches here); with `look` (radians turned this step, by the mouse) the mouse turns the ship, `turn` rolls it and `climb` thrusts up and down; with `cruise` (fwd 1) the cruise drive turns the nose toward the unit belt direction `dir` and flies at cruiseTopSpeed
 * @param {number} distance - blocks to the nearest surface
 * @param {number} dt - seconds
 * @returns {{pos: number[], vel: number[], quat: number[]}}
 * @example spaceStep({pos: [0, 0, 0], vel: [0, 0, 0], quat: [0, 0, 0, 1]}, {fwd: 1, turn: 0, climb: 0, boost: 0}, 1e6, 100).vel.map(Math.round) // [0, 0, -6000]
 */
export function spaceStep(s, k, distance, dt) {
  let q = s.quat;
  if (k.look) {
    q = lookTurn(q, k.look);
    if (k.turn) q = qmul(q, qaxis([0, 0, 1], -k.turn * STEER.roll * dt)); // the left key banks left
  } else {
    if (k.turn) q = qmul(q, qaxis([0, 1, 0], k.turn * SPACE.turn * dt)); // about the ship's own up
    if (k.climb) q = qmul(q, qaxis([1, 0, 0], k.climb * SPACE.pitch * dt)); // nose up about the ship's own right
  }
  if (k.cruise) q = turnToward(q, k.cruise.dir, CRUISE.turnRate * dt);
  q = qnorm(q);
  const top = k.cruise ? cruiseTopSpeed(distance) : spaceTopSpeed(distance, k.boost), fwd = qrot(q, [0, 0, -1]);
  const align = k.cruise ? smoothstep(CRUISE.aligned[0], CRUISE.aligned[1], vdot(fwd, k.cruise.dir)) : 1; // no thrust sideways while the nose is still coming round
  const push = k.look ? add(scale(fwd, k.fwd), scale(qrot(q, [0, 1, 0]), k.climb * STEER.strafeSpace)) : scale(fwd, k.fwd);
  let vel = s.vel;
  if (k.fwd || (k.look && k.climb)) {
    const target = scale(push, top * align), rate = k.cruise ? CRUISE.ease : 1 / SPACE.accelTime;
    vel = vel.map((v, i) => ease(v, target[i], rate, dt));
  } else vel = scale(vel, Math.exp(-SPACE.damping * dt));
  const speed = len(vel);
  if (speed > top) vel = scale(vel, top / speed); // nearing a world slows the ship down
  return {pos: add(s.pos, scale(vel, dt)), vel, quat: q};
}
