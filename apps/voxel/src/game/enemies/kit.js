/**
 * Shared helpers of the enemy files: model part shorthands, aiming and shooting, melee strikes, particle puffs.
 * An AI step receives `a` = {mobs, m, dt, ctx, dist, toP, water, walk, wanderHome, flee, idleSound, face} (see mobs.js `think`).
 * `ctx.player` carries {x, y, z, yaw, dead}; `ctx.day` is daylight 0..1 and `ctx.lamp` the light the player carries (game.js).
 */
import {part} from "../animals.js";
import {clamp} from "../noise.js";
import {moveBody} from "../physics.js";
import {contactDistance} from "../contact.js";
import {safeSpeed, traitsOf} from "../hazards.js";

export {part};
/** Pure function. A part whose pivot and middle coincide at `at`. @example blk("a", "root", [1, 1, 1], [0, 1, 0], "#fff").pivot // [0, 1, 0] */
export const blk = (name, parent, size, at, hex, o = {}) => part(name, parent, size, at, [0, 0, 0], hex, o);
/** Pure function. A limb: pivot at its top, the box hangs below it. @example limb("a", "root", [1, 2, 1], [0, 2, 0], "#fff").offset // [0, -1, 0] */
export const limb = (name, parent, size, at, hex, o = {}) => part(name, parent, size, at, [0, -size[1] / 2, 0], hex, o);
/** Pure function. A part whose pivot is at its bottom (stalks, spikes). @example stalk("a", "root", [1, 2, 1], [0, 0, 0], "#fff").offset // [0, 1, 0] */
export const stalk = (name, parent, size, at, hex, o = {}) => part(name, parent, size, at, [0, size[1] / 2, 0], hex, o);

/** Seconds a player is eye height above the feet when something aims at them. */
export const AIM_HEIGHT = 1.1;
/** Gravity of hostile projectiles when the shot does not say (game.js default). */
export const SHOT_GRAVITY = 9;

/** Pure function. Whether the player is alive and within a range (blocks, horizontal). @example inRange({dist: 5, ctx: {player: {dead: false}}}, 8) // true */
export const inRange = (a, range) => a.dist < range && !a.ctx.player.dead;

/** Blocks past the touching point (contact.js: the bodies' edges meet) within which a creature counts as touching, whatever its stated reach. */
const TOUCH_SLACK = 0.15;

/**
 * Pure function. Whether the player stands within `reach` blocks horizontally and `dy` blocks vertically of the creature. The bodies never
 * overlap (contact.js), so a reach shorter than the distance at which they touch still counts as touching: an attack always lands on a body it can reach.
 * @example touching({dist: 0.8, m: {body: {y: 0, w: 0.9}}, ctx: {player: {y: 0, w: 0.6, dead: false}}}, 0.5) // true (0.75 apart is touching)
 */
export function touching(a, reach, dy = 1.7) {
  const {m, ctx} = a;
  return !ctx.player.dead && a.dist < Math.max(reach, contactDistance(m.body, ctx.player) + TOUCH_SLACK) && Math.abs(ctx.player.y - m.body.y) < dy;
}

/** Pure function. Whether a creature has come up against the player's body (no closer is possible). A charge that has arrived ends there instead of pressing on. */
export const arrived = a => a.dist <= contactDistance(a.m.body, a.ctx.player) + TOUCH_SLACK;

/**
 * Command. Hurts the player from the creature's position. Does nothing when the player is not a target (`ctx.player.dead`: creative, spectator, dead): a swing
 * already under way when the player went creative finds nobody.
 * @param {number} knock - horizontal knock in blocks per second (see game.hurtPlayer)
 */
export function hurtPlayer(a, damage, knock, tag) {
  if (a.ctx.player.dead) return;
  const b = a.m.body;
  a.mobs.hooks.hurtPlayer(damage, b.x, b.z, knock, tag);
}

/**
 * Command. Hurts the player but pulls them toward the creature (the knock pushes away from a point on the far side of the player). Does nothing when the player is not a target.
 */
export function yankPlayer(a, damage, knock, tag) {
  const b = a.m.body, p = a.ctx.player;
  if (p.dead) return;
  a.mobs.hooks.hurtPlayer(damage, 2 * p.x - b.x, 2 * p.z - b.z, knock, tag);
}

/**
 * Pure function. Velocity [vx, vy, vz] that makes a projectile fired at `speed` from `from` reach `to` against gravity `g`.
 *
 * @example aim([0, 0, 0], [10, 0, 0], 10, 0)[0] // 10
 */
export function aim(from, to, speed, g = 0, spread = [0, 0, 0]) {
  const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2], len = Math.hypot(dx, dy, dz) || 1;
  return [dx / len * speed + spread[0], dy / len * speed + 0.5 * g * len / speed + spread[1], dz / len * speed + spread[2]];
}

/**
 * Command. Fires one hostile projectile at the player. Does nothing when the player is not a target.
 *
 * @param {object} o - {from: [x, y, z], speed, damage, look (projectile look in combat.js), gravity, spread: [x, y, z] velocity jitter, blast?: radius in blocks of the explosion where it lands}
 */
export function shootAtPlayer(a, o) {
  const p = a.ctx.player, g = o.gravity ?? SHOT_GRAVITY;
  if (p.dead) return;
  const at = a.aimAt ?? [p.x, p.y + AIM_HEIGHT, p.z]; // a smart enemy aims at where it saw or heard the player (smart/brain.js sets `a.aimAt`), never at the true position
  const v = aim(o.from, at, o.speed, g, o.spread);
  a.mobs.hooks.shoot({x: o.from[0], y: o.from[1], z: o.from[2], vx: v[0], vy: v[1], vz: v[2], damage: o.damage, kind: o.look, gravity: g, by: a.m.kind, blast: o.blast});
}

/** Command. A burst of coloured particles at a height fraction of the creature's body. */
export function puff(a, rgb, n, speed = 1.6, size = 0.1, life = 0.8, gravity = -0.5, at = 0.5) {
  const b = a.m.body;
  a.mobs.hooks.particles.burst([b.x, b.y + b.h * at, b.z], rgb, n, speed, size, life, gravity);
}

/** Command. Sound at the creature. */
export function say(a, name, volume) {
  const b = a.m.body;
  a.mobs.hooks.sound(name, b.x, b.y + 0.6, b.z, volume ? {volume} : undefined);
}

/** Pure function. Eased 0..1 progress of a countdown timer: 0 when it starts (`timer` = `total`), 1 when it is out. @example progress(0.25, 1) // 0.75 */
export const progress = (timer, total) => clamp(1 - timer / total, 0, 1);

/** Pure function. Smooth bump: 0 at the ends of 0..1 and 1 in the middle. @example bump(0.5) // 1 */
export const bump = u => Math.sin(clamp(u, 0, 1) * Math.PI);

/** Gravity and fall speed limit of walkers (blocks per second squared / per second): the same numbers as mobs.js steering. */
export const GRAVITY = 26, TERMINAL = 45;
/** A walker in water rises toward this speed (blocks per second), pulled at this rate: the numbers of mobs.js `think`, so every kind floats up to breathe. */
const WATER_RISE = 2.2, WATER_PULL = 20;
/** Ground and air acceleration of walkers toward their wanted speed (blocks per second squared), as in mobs.js. */
const GROUND_ACCEL = 22, AIR_ACCEL = 5, FLY_ACCEL = 6;
/** Jump speed that clears a one block step. */
export const STEP_JUMP = 7.4;

/** Command. Sets the state name and how long it lasts (mobs.js `think` counts `m.timer` down each frame). */
export function go(m, state, seconds) { m.state = state; m.timer = seconds; }

/** Command. Marks a telegraph: the model blinks bright for `seconds` (see enemies/index.js `enemyTint`). */
export function warn(m, seconds) { m.tell = seconds; m.tellMax = seconds; }

/**
 * Command. A hop or leap: turns the body to the heading AT ONCE (a hop is over in a fraction of a second: the eased turn of `a.face` would leave
 * the body side-on while it flies), sets the speed along the heading and launches. Owner msg 282: the rabbit hopped sideways.
 *
 * @param {object} m - the creature (m.body, m.dir, m.yaw)
 * @param {number} yaw - heading (yaw 0 faces -z)
 * @param {number} speed - horizontal blocks per second
 * @param {number} up - launch speed upward
 */
export function hopTo(m, yaw, speed, up) {
  const b = m.body;
  m.dir = m.yaw = yaw;
  b.vx = -Math.sin(yaw) * speed; b.vz = -Math.cos(yaw) * speed; b.vy = up; b.onGround = false;
}


/**
 * Command. Accelerates the horizontal velocity toward `speed` along heading `yaw` (yaw 0 faces -z) and turns the body that way.
 * @param {number} speed - blocks per second; 0 brakes
 */
export function steer(a, yaw, speed, {fly = false, face = true} = {}) {
  const {m, dt} = a, b = m.body;
  if (!fly) speed = safeSpeed(a.mobs.world, m, yaw, speed, a.dist); // it does not walk off a cliff or into lava of its own will (hazards.js)
  const accel = (fly ? FLY_ACCEL : b.onGround ? GROUND_ACCEL : AIR_ACCEL) * dt;
  b.vx += clamp(-Math.sin(yaw) * speed - b.vx, -accel, accel);
  b.vz += clamp(-Math.cos(yaw) * speed - b.vz, -accel, accel);
  if (speed > 0 && face) a.face(yaw);
}

/**
 * Command. Moves the body by its velocity this frame (gravity, drag, step-up, optional wall hop) and records the speed for the
 * walk cycle. Returns true so an AI can end with `return drive(a, ...)` and skip the default steering of mobs.js.
 *
 * @param {object} o - {gravity (blocks/s^2, 0 for fliers), drag (share of velocity lost per second), noclip (pass through blocks), jump (vy for a wall hop; 0 for none), step (ledge height)}
 */
export function drive(a, {gravity = GRAVITY, drag = 0, noclip = false, jump = STEP_JUMP, step = 0.6} = {}) {
  const {m, dt, mobs} = a, b = m.body;
  const floats = a.water && traitsOf(m.kind, m.def).drowns;
  if (gravity && floats) b.vy += clamp(WATER_RISE - b.vy, -WATER_PULL * dt, WATER_PULL * dt); // a walker that breathes air floats up in water, as in mobs.js think (a golem, a gilled or an amphibious creature keeps to the bed)
  else if (gravity) b.vy = Math.max(b.vy - gravity * dt, -TERMINAL);
  if (drag) { const k = Math.max(0, 1 - drag * dt); b.vx *= k; b.vz *= k; if (!gravity) b.vy *= k; }
  b.noclip = noclip; // contact.js moves a ghost out of the player's body straight through blocks too
  if (noclip) { b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.onGround = false; b.hitWall = false; }
  else {
    if (jump && b.hitWall && (b.onGround || floats) && Math.hypot(b.vx, b.vz) > 0.2) { b.vy = jump; b.onGround = false; }
    moveBody(mobs.world, b, b.vx * dt, b.vy * dt, b.vz * dt, {step});
    if (b.hitWall) { b.vx *= 0.5; b.vz *= 0.5; }
  }
  m.speedNow = Math.hypot(b.vx, b.vz);
  return true;
}

/** Command. Fliers: eases the vertical velocity toward the height `y` (blocks per second per block of error, capped at `max`). */
export function hover(a, y, {gain = 2, max = 3} = {}) { const b = a.m.body; b.vy += (clamp((y - b.y) * gain, -max, max) - b.vy) * Math.min(1, a.dt * 4); }

/** Query. Whether no block lies on the straight line from a point to the player's chest (a shot or a stare would arrive). */
export function sees(a, from) {
  const p = a.ctx.player, d = [p.x - from[0], p.y + AIM_HEIGHT - from[1], p.z - from[2]], len = Math.hypot(...d) || 1;
  return !a.mobs.world.raycast(from, d.map(v => v / len), len);
}

/** Query. Eye point of the creature: its feet plus a share of its height. @example eye({m: {body: {x: 1, y: 2, z: 3, h: 2}}}, 0.5) // [1, 3, 3] */
export const eye = (a, share = 0.75) => { const b = a.m.body; return [b.x, b.y + b.h * share, b.z]; };

/** Pure function. Heading (yaw, 0 faces -z) of a horizontal vector. @example heading(0, -1) // 0 */
export const heading = (dx, dz) => Math.atan2(-dx, -dz);

/**
 * Command. Idle wandering around the home point: walk 1.5 to 4.5 s in a random heading (back toward home when beyond `radius`),
 * then rest. Uses `m.state` "walk" / "idle".
 * @param {number} speed - blocks per second while walking; @param {number[]} rest - [min, extra] seconds of rest
 */
export function wander(a, radius, speed, rest = [1.5, 3]) {
  const {m} = a, b = m.body;
  if (m.timer <= 0) {
    if (m.state === "walk") go(m, "idle", rest[0] + Math.random() * rest[1]);
    else {
      go(m, "walk", 1.5 + Math.random() * 3);
      m.dir = Math.hypot(b.x - m.home[0], b.z - m.home[1]) > radius ? heading(m.home[0] - b.x, m.home[1] - b.z) : Math.random() * Math.PI * 2;
    }
  }
  steer(a, m.dir, m.state === "walk" ? speed : 0);
}

/* ---------- facing: where the player looks, so attackers come from the front ---------- */

/** Pure function. Angle difference a - b wrapped to [-PI, PI]. @example angleDiff(0.1, 2 * Math.PI) // 0.1 (a full turn apart is no difference) */
export const angleDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

/**
 * Pure function. How far (radians, 0..PI) a point is from the middle of the player's view, seen from above. 0 is dead ahead, PI is right behind.
 * The player's `yaw` uses the creature convention (0 looks toward -z); mobs.js passes it in `ctx.player`.
 *
 * @param {{x: number, z: number, yaw: number}} player
 * @param {{x: number, z: number}} point
 * @returns {number}
 * @example offView({x: 0, z: 0, yaw: 0}, {x: 0, z: -5}) // 0 (straight ahead)
 * @example offView({x: 0, z: 0, yaw: 0}, {x: 0, z: 5}) // Math.PI (behind)
 * @example offView({x: 0, z: 0, yaw: 0}, {x: -5, z: 0}) // Math.PI / 2 (to the left)
 */
export function offView(player, point) {
  if (typeof player.yaw !== "number") throw new Error("kit.offView: the player has no yaw (mobs.update needs ctx.player.yaw)");
  return Math.abs(angleDiff(heading(point.x - player.x, point.z - player.z), player.yaw));
}

/**
 * Pure function. A point on a circle around the player, `step` radians at most from `bearing` toward the player's view direction: repeated each
 * frame, a flyer that follows it arcs round to the front and stays there instead of circling behind.
 *
 * @param {{x: number, z: number, yaw: number}} player
 * @param {number} bearing - heading from the player to the flyer now
 * @param {number} radius - blocks
 * @param {number} step - largest turn toward the front (radians)
 * @param {number} [side] - offset from dead ahead (radians), so a flock spreads across the view
 * @returns {{x: number, z: number}}
 * @example frontSpot({x: 0, z: 0, yaw: 0}, 0, 4, 1) // {x: -0, z: -4} (already in front: straight ahead)
 * @example frontSpot({x: 0, z: 0, yaw: 0}, Math.PI, 4, 1).x // -3.37 (from behind, it moves one radian round toward the front)
 */
export function frontSpot(player, bearing, radius, step, side = 0) {
  const want = bearing + clamp(angleDiff(player.yaw + side, bearing), -step, step);
  return {x: player.x - Math.sin(want) * radius, z: player.z - Math.cos(want) * radius};
}

/**
 * Command. The one fight plan of every small hostile flyer (glintswarm, pagefly, wardrone, nightkite). It flies to a spot in front of the player,
 * hovers there and winds up where the player can see it (blinks, plays `T.warnSound`), then strikes in a straight line that a side step dodges,
 * backs off to the front spot, and goes again. It never circles behind the player: the approach arcs toward the front, and a wind-up ends at
 * once when the player turns away. After `T.giveUp` seconds of fighting, or when drawn more than `T.leash` blocks from home, it gives up: it
 * flies home (or away, with `T.away`) and ignores the player for `T.ignore` seconds unless hit again.
 *
 * States: "close" (to the front spot), "wind", "strike", "back" (rest at the front spot), "leave"; any other state (wander's "walk" and
 * "idle") is roaming near home.
 *
 * @param {object} T - {sight, ring, height, speed, wind, strikeSpeed, strike, reach, damage, knock, rest, giveUp, ignore, leash, cone, spread, tag,
 *   warnSound, hitSound, away}; distances in blocks, speeds in blocks per second, times in seconds, `cone` and `spread` in radians
 * @returns {true} (end an AI with `return pester(a, T)`)
 */
export function pester(a, T) {
  const {m, dt} = a, b = m.body, p = a.ctx.player;
  const fighting = m.state === "close" || m.state === "wind" || m.state === "strike" || m.state === "back";
  m.ignore = Math.max(0, (m.ignore ?? 0) - dt);
  if (m.provoked > 0 && m.provoked > (m.lastProvoked ?? 0)) m.ignore = 0; // a fresh hit brings it back
  m.lastProvoked = m.provoked;
  const fromHome = Math.hypot(b.x - m.home[0], b.z - m.home[1]);
  if (fighting) {
    m.fought = (m.fought ?? 0) + dt;
    if (m.fought > T.giveUp || fromHome > T.leash || p.dead) { go(m, "leave", 0); m.ignore = T.ignore; m.fought = 0; }
  }
  const chest = [p.x, p.y + AIM_HEIGHT, p.z];
  const front = ring => frontSpot(p, heading(b.x - p.x, b.z - p.z), ring, ARC_STEP, ((m.id % 3) - 1) * (T.spread ?? 0));
  const flyTo = (x, z, y, speed) => { steer(a, heading(x - b.x, z - b.z), Math.min(speed, Math.hypot(x - b.x, z - b.z) * 2), {fly: true, face: false}); hover(a, y); };
  if (m.state === "leave") {
    if (T.away) { steer(a, heading(b.x - p.x, b.z - p.z), T.speed, {fly: true}); hover(a, b.y + 2); }
    else flyTo(m.home[0], m.home[1], m.homeY ?? b.y, T.speed);
    if (m.ignore <= 0) go(m, "idle", 1); // rested, or hit again
    return drive(a, {gravity: 0, drag: 0.5, jump: 0});
  }
  if (!fighting) {
    m.homeY ??= b.y;
    if (inRange(a, T.sight) && m.ignore <= 0 && fromHome < T.leash) { go(m, "close", 0); m.fought = 0; }
    else { wander(a, 6, T.speed * 0.5); hover(a, m.homeY + Math.sin(m.age + m.id) * 0.4); return drive(a, {gravity: 0, drag: 1, jump: 0}); }
  }
  a.face(heading(p.x - b.x, p.z - b.z));
  const seen = offView(p, b) < T.cone;
  if (m.state === "close" || m.state === "back") {
    const s = front(m.state === "back" ? T.ring * BACK_OFF : T.ring); // after a strike it keeps farther off
    flyTo(s.x, s.z, p.y + T.height, T.speed);
    const there = Math.hypot(s.x - b.x, s.z - b.z) < SPOT_NEAR;
    if (m.state === "back" && m.timer <= 0) go(m, "close", 0);
    else if (m.state === "close" && there && seen && m.timer <= 0 && !attackerNear(a)) { go(m, "wind", T.wind); warn(m, T.wind); say(a, T.warnSound); }
  } else if (m.state === "wind") {
    steer(a, 0, 0, {fly: true, face: false}); hover(a, p.y + T.height);
    if (!seen) go(m, "close", 0); // the player looked away: no strike from out of sight
    else if (m.timer <= 0) {
      const d = [chest[0] - b.x, chest[1] - (b.y + b.h / 2), chest[2] - b.z], len = Math.hypot(...d) || 1;
      m.aim = d.map(v => v / len); go(m, "strike", T.strike);
    }
  } else if (m.state === "strike") {
    b.vx = m.aim[0] * T.strikeSpeed; b.vy = m.aim[1] * T.strikeSpeed; b.vz = m.aim[2] * T.strikeSpeed;
    const past = (chest[0] - b.x) * m.aim[0] + (chest[2] - b.z) * m.aim[2] < 0; // missed: the player is behind it now
    const hit = touching(a, T.reach, 1.7) && m.cooldown <= 0;
    if (hit) { m.cooldown = T.rest; hurtPlayer(a, T.damage, T.knock, T.tag); say(a, T.hitSound); }
    if (hit || past || arrived(a) || m.timer <= 0 || b.hitWall) { // recoil back the way it came, so it stays in front instead of flying on past the player
      b.vx = -m.aim[0] * T.speed; b.vy = -m.aim[1] * T.speed; b.vz = -m.aim[2] * T.speed;
      go(m, "back", T.rest);
    }
    return drive(a, {gravity: 0, jump: 0});
  }
  return drive(a, {gravity: 0, drag: 0.5, jump: 0});
}
/** pester: the largest turn (radians) of the front spot per frame (see frontSpot), and how close (blocks) to it counts as there. */
const ARC_STEP = 1, SPOT_NEAR = 1.5;
/** pester: after a strike the flyer rests this many times farther out than its usual ring. */
const BACK_OFF = 1.6;
/** pester: flyers within this many blocks of the player take turns: one winds up, strikes and rests while the others wait in view. */
const TURN_RANGE = 24;

/** Query. Whether another flyer near the player is in its attack turn (wind-up, strike or rest), so this one waits: hits never stack. */
function attackerNear(a) {
  const {m, mobs} = a, p = a.ctx.player;
  return mobs.list.some(o => o !== m && o.def.fly && (o.state === "wind" || o.state === "strike" || o.state === "back") && Math.hypot(o.body.x - p.x, o.body.z - p.z) < TURN_RANGE);
}
