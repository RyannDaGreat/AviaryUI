/**
 * What planes shoot and drop: machine guns (hitscan bullets from the nose, drawn as tracers), bombs (a falling blast), and the harm a plane takes.
 * Reused, nothing parallel: bullets use the game's shot ray (`g.rayShot`: world blocks and assembly blocks), creatures take `g.damageMob`, the player
 * takes `g.hurtPlayer`, blasts are `g.explode` (which also breaks assembly blocks), tracers are the guns' own (military/fx.js).
 */
import {requireFinite} from "../finite.js";
import {planeType} from "./plane.js";
import {crewTakesHit} from "../hijack/index.js";
import {SEA} from "../constants.js";
import {blocks} from "../blocks.js";

/** A plane's guns: seconds between shots, damage per bullet, range (blocks), spread (radians), tracer colour. */
export const GUN = {period: 0.05, damage: 1.5, range: 220, spread: 0.012, tracer: [1, 0.85, 0.35]};
/** A bomb: seconds it may fall, seconds between drops, fall acceleration (blocks per second squared), blast radius, harm to a plane within the radius. */
export const BOMB = {life: 40, period: 0.7, gravity: 22, radius: 7, planeDamage: 45};
/** The player standing in the open takes this much from a bullet that passes within PLAYER_RADIUS blocks of their middle. */
const PLAYER_HIT = {damage: 3, radius: 1.1};
/** A door gun shakes more than a nose gun (radians): the gunship fires hovering and aimed from a moving hull. Measured in the browser (agents/.scratchpad/combat293/heli_browser.cjs): with the base spread of 0.012 every bullet at 36 blocks hit. */
const DOOR_SPREAD = 0.05;
/** Where a bullet starts: this far in front of the nose, so it never meets its own plane (local cell, bow at z = -9 for the fighter). */
const MUZZLE_AHEAD = 3;
/** Bomb smoke: puff colour, size and life. */
/** Bombs of a salvo hang this far apart (blocks) across the plane. */
const SALVO_SPACING = 3;
/** A bomb ignores its own plane for this long after it drops (seconds). */
const OWN_PLANE_GRACE = 0.5;
/** A bomb that reaches the sea keeps this share of its speed as a depth charge (the water slows it; depth.js). */
const WATER_SHARE = 0.3;
const BOMB_RGB = [0.18, 0.18, 0.2], BOMB_SIZE = 0.9, BOMB_LIFE = 0.8;

/**
 * Pure function. The side a team fights on: the player and the allies are "friend", raiders are "enemy".
 *
 * @example sideOf("ally") // "friend"
 * @example sideOf("enemy") // "enemy"
 */
export const sideOf = team => team === "enemy" ? "enemy" : "friend";

/**
 * Pure function. The unit direction of a nose at a yaw and pitch (yaw 0 faces -z, positive pitch climbs).
 *
 * @example noseDir(0, 0) // [-0, 0, -1]
 * @example noseDir(Math.PI / 2, 0)[0] // -1
 */
export const noseDir = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];

/**
 * Pure function. Distance from a point to a ray (unit direction) up to `len`, or Infinity when the point is behind or beyond it.
 *
 * @example rayPointDistance([0, 0, 0], [0, 0, -1], 10, [0.5, 0, -5]) // 0.5
 * @example rayPointDistance([0, 0, 0], [0, 0, -1], 10, [0, 0, 5]) // Infinity
 */
export function rayPointDistance(o, d, len, p) {
  const v = [p[0] - o[0], p[1] - o[1], p[2] - o[2]], along = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
  if (along < 0 || along > len) return Infinity;
  return Math.hypot(v[0] - d[0] * along, v[1] - d[1] * along, v[2] - d[2] * along);
}

/**
 * Command. Harms a plane: its health falls; at zero it starts to die (the controller spins down and burns, then blows up when it hits something).
 *
 * @param {object} asm - plane assembly @param {number} amount
 */
export function hurtPlane(asm, amount) {
  const c = asm.controller;
  if (c.dying) return;
  c.hp -= amount;
  if (c.hp <= 0) c.startDying(asm); else { c.damaged(asm, amount); crewTakesHit(asm); } // a hostile pilot of a beaten plane bails out (hijack/index.js)
}

/**
 * Command. Harms a ship: its health falls; at zero it starts to sink. A submerged submarine takes no harm from anything but depth charges (`depth`).
 * @param {object} asm - ship assembly @param {number} amount @param {boolean} [depth] - the harm is a depth charge's
 */
export function hurtShip(asm, amount, depth = false) {
  const c = asm.controller;
  if (c.dying || (c.submerged && !depth)) return;
  c.hp -= amount;
  if (c.hp <= 0) c.startDying(asm); else crewTakesHit(asm); // a hostile crew of a beaten ship leaps overboard
}

/** Query. Whether an assembly is a plane or a ship (something with a team and health that guns and blasts harm). */
export const isCraft = asm => asm.kind === "plane" || asm.kind === "warship";
/** Command. Harms a plane or a ship. */
export const hurtCraft = (asm, amount) => asm.kind === "plane" ? hurtPlane(asm, amount) : hurtShip(asm, amount);

/**
 * Pure function. The yaw and pitch (noseDir's) from one point to another.
 *
 * @param {number[]} from - [x, y, z] @param {number[]} to - [x, y, z]
 * @returns {{yaw: number, pitch: number}}
 * @example anglesTo([0, 0, 0], [0, 0, -10]) // {yaw: 0, pitch: 0}
 * @example Math.round(anglesTo([0, 0, 0], [-10, 10, 0]).pitch * 100) / 100 // 0.79
 */
export function anglesTo(from, to) {
  const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2], flat = Math.hypot(dx, dz);
  return {yaw: flat < 1e-6 ? 0 : Math.atan2(-dx, -dz), pitch: Math.atan2(dy, flat)};
}

/**
 * Command. Fires a plane's guns for dt seconds: each period a bullet leaves the nose along the nose, and hits the first thing (block, plane, creature,
 * or the player when the shooter is hostile).
 *
 * @param {object} g - the game @param {object} asm - plane assembly @param {number} dt
 */
export function fireGuns(g, asm, dt) {
  requireFinite("fireGuns", dt); // the loop below fires once per GUN.period of dt: an infinite dt fires for ever
  const c = asm.controller;
  c.gunClock -= dt;
  const type = planeType(c.type), width = type.rotor ? DOOR_SPREAD : GUN.spread, spread = () => (Math.random() - 0.5) * 2 * width;
  while (c.gunClock <= 0) {
    c.gunClock += GUN.period;
    c.muzzle = !c.muzzle;
    for (const side of type.twin ? [0, 1] : [c.muzzle ? 0 : 1]) {
      const from = asm.toWorld(muzzleCell(type, side)), look = c.brain && c.aimAt ? anglesTo(from, c.aimAt) : {yaw: c.gunYaw ?? c.yaw, pitch: c.gunPitch ?? c.pitch}; // a door gun aims from its own muzzle: aimed from the hull's origin it missed by the offset (owner msg: gunships never hit)
      shoot(g, asm, from, noseDir(look.yaw + spread(), look.pitch + spread()));
    }
  }
}

/**
 * Pure function. The local cell a gun fires from: the type's own muzzles (a pair, left then right), else a pair on the wings, MUZZLE_AHEAD in front of the nose.
 *
 * @param {{muzzles?: number[][], nose: number}} type @param {number} side - 0 the left gun, 1 the right
 * @returns {number[]} local [x, y, z]
 * @example muzzleCell({nose: 9}, 0) // [-2.5, 1.5, -12]
 * @example muzzleCell({nose: 4, muzzles: [[-3, 1.5, -3.5], [3, 1.5, -3.5]]}, 1) // [3.5, 1.5, -3.5]
 */
export const muzzleCell = (type, side) => type.muzzles ? [0.5 + type.muzzles[side][0], type.muzzles[side][1], type.muzzles[side][2]] : [0.5 + (side ? 3 : -3), 1.5, -type.nose - MUZZLE_AHEAD];

/** Command. One bullet from a point along a direction: finds what it meets, harms it, draws the tracer. */
export function shoot(g, asm, from, dir) {
  const c = asm.controller, hit = g.rayShot(from, dir, GUN.range), reach = hit ? hit.t : GUN.range;
  const mobHit = sideOf(c.team) === "friend" ? g.mobs.rayHit(from, dir, reach) : null;
  let end = from.map((v, i) => v + dir[i] * reach);
  if (mobHit) { end = from.map((v, i) => v + dir[i] * mobHit.t); g.damageMob(mobHit.mob, GUN.damage * 2, from, 1); }
  else if (hit?.asm && isCraft(hit.asm)) hurtCraft(hit.asm, GUN.damage * (sideOf(hit.asm.controller.team) === sideOf(c.team) ? 0 : 1));
  else if (hit) g.particles.burst(end, [0.9, 0.8, 0.5], 3, 2.4, 0.06, 0.4, 6);
  if (sideOf(c.team) === "enemy") {
    const b = g.player.body, flying = g.assemblies.helm?.kind === "plane", centre = [b.x, b.y + b.h / 2, b.z];
    if (!flying && rayPointDistance(from, dir, reach, centre) < PLAYER_HIT.radius) g.hurtPlayer(PLAYER_HIT.damage, from[0], from[2], 0.5, "plane");
  }
  g.military.fx.tracer(from, end, GUN.tracer);
}

/** The bombs in the air: {pos, vel}. Owned by the fleet runtime, stepped each frame. */
export class Bombs {
  /** @param {object} game */
  constructor(game) { this.g = game; this.list = []; this.clock = 0; }

  /** Command. Drops a bomb from under a plane, carrying the plane's speed. */
  drop(asm) {
    if (this.clock > 0) return;
    this.clock = BOMB.period;
    const salvo = planeType(asm.controller.type).salvo;
    for (let i = 0; i < salvo; i++) {
      const pos = asm.toWorld([0.5 + (i - (salvo - 1) / 2) * SALVO_SPACING, -1.5, 0.5]);
      this.list.push({pos, vel: [...asm.vel], by: asm, age: 0});
    }
    this.g.sound("explosion_small", asm.pos[0], asm.pos[1], asm.pos[2], {volume: 0.25});
  }

  /** Command. One frame: bombs fall and blow up on the first block or plane they meet. */
  update(dt) {
    const g = this.g;
    this.clock = Math.max(0, this.clock - dt);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i];
      b.vel[1] -= BOMB.gravity * dt;
      const speed = Math.hypot(...b.vel), dir = b.vel.map(v => v / speed), len = speed * dt;
      if (b.pos[1] < SEA + 1 && blocks[g.world.getBlock(Math.floor(b.pos[0]), SEA, Math.floor(b.pos[2]))]?.liquid) { this.list.splice(i, 1); g.fleet.depth.add(b.pos, b.vel.map(v => v * WATER_SHARE), b.by); continue; } // a bomb that falls into the sea is a depth charge
      const hit = g.rayShot(b.pos, dir, len);
      b.age += dt;
      if (b.age > BOMB.life) { this.list.splice(i, 1); continue; } // over unloaded land a bomb would fall for ever
      if (!hit || (hit.asm === b.by && b.age < OWN_PLANE_GRACE)) {
        b.pos = b.pos.map((v, k) => v + b.vel[k] * dt);
        g.particles.add(b.pos, [0, 0, 0], BOMB_RGB, BOMB_SIZE, BOMB_LIFE, 0);
        continue;
      }
      const at = b.pos.map((v, k) => v + dir[k] * hit.t);
      this.list.splice(i, 1);
      this.blast(at);
    }
  }

  /** Command. A bomb goes off: the world's blast, and harm to planes near it. */
  blast(at) {
    const g = this.g;
    g.explode(at[0], at[1], at[2], BOMB.radius, {});
    for (const asm of g.assemblies.list) {
      if (asm.kind !== "plane") continue;
      const d = Math.hypot(asm.pos[0] - at[0], asm.pos[1] - at[1], asm.pos[2] - at[2]);
      if (d < BOMB.radius * 2) hurtPlane(asm, BOMB.planeDamage * (1 - d / (BOMB.radius * 2)));
    }
  }
}

/**
 * A rocket from a plane's pods: unguided, so it flies straight with a little drop. Speed (blocks per second), fall acceleration, seconds it may fly (over unloaded land it would fly
 * for ever: a technical limit), seconds between two salvos of one plane, harm to a plane in the blast, blast radius, and how far (blocks) the pods hang from the middle of the plane.
 */
export const ROCKET = {speed: 150, gravity: 4, life: 6, period: 2.2, planeDamage: 14, radius: 2.5, podSpacing: 1.4, podRoot: 1.5};
/** A rocket ignores its own plane for this long after it leaves the pod (seconds), and trails this smoke. */
const ROCKET_GRACE = 0.4, ROCKET_RGB = [1, 0.7, 0.3], ROCKET_SIZE = 0.35, ROCKET_SMOKE_LIFE = 0.45;

/**
 * Pure function. Where the pods of a plane hang: local x of each of `count` rockets, alternating left and right of the fuselage, starting at `root` and `spacing` apart.
 *
 * @param {number} count @param {number} [root] @param {number} [spacing]
 * @returns {number[]}
 * @example podOffsets(4) // [-1.5, 1.5, -2.9, 2.9]
 * @example podOffsets(1) // [-1.5]
 */
export const podOffsets = (count, root = ROCKET.podRoot, spacing = ROCKET.podSpacing) => Array.from({length: count}, (_, i) => (i % 2 ? 1 : -1) * +(root + Math.floor(i / 2) * spacing).toFixed(6));

/** The rockets in the air: {pos, vel, by, age}. Owned by the fleet runtime. */
export class Rockets {
  /** @param {object} game */
  constructor(game) { this.g = game; this.list = []; }

  /** Command. A salvo leaves the pods along the nose, carrying the plane's speed. @returns {boolean} whether a salvo left */
  fire(asm) {
    const c = asm.controller, type = planeType(c.type);
    if (c.rocketClock > 0 || !type.pods) return false;
    c.rocketClock = ROCKET.period;
    const nose = noseDir(c.yaw, c.pitch);
    for (const x of podOffsets(type.pods)) this.list.push({pos: asm.toWorld([x + 0.5, -0.5, -type.nose]), vel: nose.map((v, i) => v * ROCKET.speed + asm.vel[i]), by: asm, age: 0});
    this.g.sound("explosion_small", asm.pos[0], asm.pos[1], asm.pos[2], {volume: 0.3});
    return true;
  }

  /** Command. One frame: the rockets drop a little, fly on, and blow up on the first block, creature or plane they meet. */
  update(dt) {
    const g = this.g;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const r = this.list[i];
      r.age += dt; r.vel[1] -= ROCKET.gravity * dt;
      if (r.age > ROCKET.life) { this.list.splice(i, 1); continue; }
      const speed = Math.hypot(...r.vel), dir = r.vel.map(v => v / speed), len = speed * dt, hit = g.rayShot(r.pos, dir, len);
      if (hit && !(hit.asm === r.by && r.age < ROCKET_GRACE)) { this.list.splice(i, 1); this.blast(r.pos.map((v, k) => v + dir[k] * hit.t)); continue; }
      r.pos = r.pos.map((v, k) => v + r.vel[k] * dt);
      g.particles.add(r.pos, [0, 0, 0], ROCKET_RGB, ROCKET_SIZE, ROCKET_SMOKE_LIFE, 0);
    }
  }

  /** Command. A rocket goes off: the world's blast (which also hurts creatures and breaks assembly blocks), and harm to planes near it. */
  blast(at) {
    const g = this.g;
    g.explode(at[0], at[1], at[2], ROCKET.radius, {});
    for (const asm of g.assemblies.list) {
      if (asm.kind !== "plane") continue;
      const d = Math.hypot(asm.pos[0] - at[0], asm.pos[1] - at[1], asm.pos[2] - at[2]);
      if (d < ROCKET.radius * 2) hurtPlane(asm, ROCKET.planeDamage * (1 - d / (ROCKET.radius * 2)));
    }
  }
}

/**
 * A missile: speed (blocks per second), the most it turns (radians per second), seconds it flies (over unloaded land it would fly for ever: a technical
 * limit), seconds between two launches of one plane, harm to the plane it hits, blast radius, the cone (radians from the nose) and the range (blocks)
 * in which it finds a target when fired. Flares: a plane with a missile within FLARE_RANGE blocks pops flares by itself (every FLARE_COOLDOWN seconds)
 * and each missile that was chasing it is decoyed with chance FLARE_DECOY.
 */
export const MISSILE = {speed: 120, turn: 1.7, life: 9, period: 3, damage: 32, radius: 3, cone: 0.45, range: 650};
export const FLARE = {range: 90, cooldown: 4, decoy: 0.7, show: 1.2};
const MISSILE_RGB = [1, 0.75, 0.35], MISSILE_SIZE = 0.5, MISSILE_LIFE = 0.5, FLARE_RGB = [1, 0.9, 0.5], HIT_RADIUS = 5;

/**
 * Pure function. A missile's velocity after one step of homing: the heading turns toward the target by at most `maxTurn` radians (speed stays).
 *
 * @param {number[]} vel - [vx, vy, vz] @param {number[]} to - vector from the missile to the target @param {number} maxTurn - radians this step
 * @returns {number[]} the new velocity
 * @example steerToward([0, 0, -100], [0, 0, -50], 0.1) // [0, 0, -100]
 * @example Math.round(steerToward([0, 0, -100], [-50, 0, 0], 0.5)[0]) // -48
 */
export function steerToward(vel, to, maxTurn) {
  const speed = Math.hypot(...vel), tl = Math.hypot(...to);
  if (!speed || !tl) return vel;
  const a = vel.map(v => v / speed), b = to.map(v => v / tl);
  const cos = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])), angle = Math.acos(cos);
  if (angle < 1e-6) return vel;
  const k = Math.min(1, maxTurn / angle), mix = a.map((v, i) => v * (1 - k) + b[i] * k), ml = Math.hypot(...mix) || 1;
  return mix.map(v => v / ml * speed);
}

/**
 * Query. The living plane of the other side a plane can lock: nearest within MISSILE.range and MISSILE.cone of its nose. Stealth planes are found at 40% of the range.
 * @param {object[]} planes - plane assemblies @param {object} asm - the shooter
 * @returns {object|null}
 */
export function lockTarget(planes, asm) {
  const c = asm.controller, nose = noseDir(c.yaw, c.pitch);
  let best = null, bestD = Infinity;
  for (const o of planes) {
    if (o === asm || o.controller.dying || sideOf(o.controller.team) === sideOf(c.team)) continue;
    const v = [o.pos[0] - asm.pos[0], o.pos[1] - asm.pos[1], o.pos[2] - asm.pos[2]], d = Math.hypot(...v);
    if (d > MISSILE.range * (planeType(o.controller.type).stealth ? STEALTH_SHARE : 1)) continue;
    const cos = (v[0] * nose[0] + v[1] * nose[1] + v[2] * nose[2]) / (d || 1);
    if (Math.acos(Math.max(-1, Math.min(1, cos))) < MISSILE.cone && d < bestD) { best = o; bestD = d; }
  }
  return best;
}
/** How much of its range a stealth plane is seen at (radar, locks and raiders' hunting). */
export const STEALTH_SHARE = 0.4;

/** The missiles in the air: {pos, vel, target, by, age}. Owned by the fleet runtime, stepped each frame. */
export class Missiles {
  /** @param {object} game */
  constructor(game) { this.g = game; this.list = []; }

  /** Command. Launches a missile from under the wing, at the plane the nose is on (or straight ahead when none). @returns {boolean} whether one left */
  fire(asm) {
    const c = asm.controller;
    if (c.missileClock > 0) return false;
    c.missileClock = MISSILE.period;
    const nose = noseDir(c.yaw, c.pitch), from = asm.toWorld([0.5 + (this.list.length % 2 ? 4 : -4), -0.5, -planeType(c.type).nose]);
    const target = lockTarget(this.g.fleet.planes(), asm);
    this.list.push({pos: from, vel: nose.map((v, i) => v * MISSILE.speed + asm.vel[i] * 0.5), target, by: asm, age: 0, warned: false});
    this.g.sound("explosion_small", asm.pos[0], asm.pos[1], asm.pos[2], {volume: 0.3});
    return true;
  }

  /** Command. One frame: reload clocks, flares, homing, flight and hits. */
  update(dt) {
    const g = this.g;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const m = this.list[i];
      m.age += dt;
      if (m.age > MISSILE.life) { this.list.splice(i, 1); continue; }
      const tgt = m.target && !m.target.disposed && !m.target.controller.dying ? m.target : null;
      if (tgt) {
        const to = [tgt.pos[0] - m.pos[0], tgt.pos[1] - m.pos[1], tgt.pos[2] - m.pos[2]], d = Math.hypot(...to);
        if (!m.warned && tgt === g.assemblies.helm) { m.warned = true; g.say("Missile lock: flares pop by themselves, break hard"); }
        if (d < FLARE.range && m.decoyed === undefined) m.decoyed = this.flares(tgt) && Math.random() < FLARE.decoy; // once per missile
        if (m.decoyed) { m.target = null; continue; }
        m.vel = steerToward(m.vel, to, MISSILE.turn * dt);
        if (d < HIT_RADIUS) { this.list.splice(i, 1); this.detonate(m.pos, tgt); continue; }
      }
      const speed = Math.hypot(...m.vel), dir = m.vel.map(v => v / speed), len = speed * dt, hit = g.rayShot(m.pos, dir, len);
      if (hit && !(hit.asm === m.by && m.age < OWN_PLANE_GRACE)) { this.list.splice(i, 1); this.detonate(m.pos.map((v, k) => v + dir[k] * hit.t), hit.asm?.kind === "plane" ? hit.asm : null); continue; }
      m.pos = m.pos.map((v, k) => v + m.vel[k] * dt);
      g.particles.add(m.pos, [0, 0, 0], MISSILE_RGB, MISSILE_SIZE, MISSILE_LIFE, 0);
    }
  }

  /** Command. The plane pops flares when its cooldown allows. @returns {boolean} whether flares are burning now */
  flares(asm) {
    const c = asm.controller;
    if (!(c.flareClock > 0)) {
      c.flareClock = FLARE.cooldown;
      const at = asm.toWorld([0.5, -1, 4]);
      this.g.particles.burst(at, FLARE_RGB, 14, 6, 0.5, FLARE.show, 6);
      if (asm === this.g.assemblies.helm) this.g.say("Flares");
    }
    return c.flareClock > FLARE.cooldown - FLARE.show;
  }

  /** Command. A missile goes off: a small blast, and harm to the plane it hit. */
  detonate(at, plane) {
    this.g.explode(at[0], at[1], at[2], MISSILE.radius, {});
    if (plane) hurtPlane(plane, MISSILE.damage);
  }
}

/**
 * A ship's shell: speed (blocks per second), fall acceleration, seconds in the air (over unloaded water it would fall for ever: a technical limit), splash
 * look, and the hit radius on the player. A shell blows up on the first block, craft or water it meets; its blast hurts every craft of the other side within twice its radius.
 */
export const SHELL = {speed: 120, gravity: 20, life: 25, playerRadius: 6, playerDamage: 7};
const SPLASH_RGB = [0.85, 0.93, 1];

/**
 * Pure function. The gun elevation (radians) that lands a shell on a target at a horizontal distance and height difference (the low arc), or 45 degrees when out of reach.
 *
 * @param {number} dist - horizontal blocks @param {number} dy - target height minus muzzle height @param {number} speed @param {number} gravity
 * @returns {number} @example ballisticPitch(100, 0, 120, 20) > 0 // true  @example ballisticPitch(1e6, 0, 120, 20) // 0.7853981633974483
 */
export function ballisticPitch(dist, dy, speed, gravity) {
  const v2 = speed * speed, disc = v2 * v2 - gravity * (gravity * dist * dist + 2 * dy * v2);
  return disc < 0 || dist < 1e-6 ? Math.PI / 4 : Math.atan2(v2 - Math.sqrt(disc), gravity * dist);
}

/** The shells in the air: {pos, vel, by, age, gun}. Owned by the fleet runtime. */
export class Shells {
  /** @param {object} game */
  constructor(game) { this.g = game; this.list = []; }

  /** Command. A gun fires: the shell leaves the muzzle along `dir`, carrying the ship's speed. @param {object} by - the ship @param {number[]} from @param {number[]} dir @param {{damage: number, blast: number}} gun */
  fire(by, from, dir, gun) {
    this.list.push({pos: from, vel: dir.map((v, i) => v * SHELL.speed + by.vel[i]), by, age: 0, gun});
    this.g.sound("explosion_small", from[0], from[1], from[2], {volume: 0.5});
    this.g.particles.burst(from, [1, 0.8, 0.4], 8, 3, 0.4, 0.3, 0);
  }

  /** Command. One frame: shells fall and blow up on the first block, craft or water. */
  update(dt) {
    const g = this.g;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i];
      s.age += dt; s.vel[1] -= SHELL.gravity * dt;
      if (s.age > SHELL.life) { this.list.splice(i, 1); continue; }
      const speed = Math.hypot(...s.vel), dir = s.vel.map(v => v / speed), len = speed * dt, hit = g.rayShot(s.pos, dir, len);
      if (hit && !(hit.asm === s.by && s.age < OWN_SHIP_GRACE)) { this.list.splice(i, 1); this.blast(s, s.pos.map((v, k) => v + dir[k] * hit.t), false); continue; }
      s.pos = s.pos.map((v, k) => v + s.vel[k] * dt);
      if (s.pos[1] <= SEA + 1 && s.vel[1] < 0) { this.list.splice(i, 1); this.blast(s, s.pos, true); continue; }
      g.particles.add(s.pos, [0, 0, 0], BOMB_RGB, BOMB_SIZE * 0.7, BOMB_LIFE * 0.6, 0);
    }
  }

  /** Command. A shell lands: on water a splash (the blast still harms what is close), elsewhere the world's blast. Harms the other side's craft within twice the radius and the player on foot near an enemy shell. */
  blast(s, at, water) {
    const g = this.g, r = s.gun.blast, team = s.by.controller.team;
    if (water) g.particles.burst(at, SPLASH_RGB, 26, 5, 0.6, 1.1, 8); else g.explode(at[0], at[1], at[2], r, {});
    for (const asm of g.assemblies.list) {
      if (!isCraft(asm) || sideOf(asm.controller.team) === sideOf(team)) continue;
      const d = Math.hypot(asm.pos[0] - at[0], asm.pos[1] - at[1], asm.pos[2] - at[2]);
      if (d < r * 2) hurtCraft(asm, s.gun.damage * (1 - d / (r * 2)));
    }
    if (sideOf(team) === "enemy") {
      const b = g.player.body, d = Math.hypot(b.x - at[0], b.y - at[1], b.z - at[2]);
      if (d < SHELL.playerRadius) g.hurtPlayer(SHELL.playerDamage * (1 - d / SHELL.playerRadius), at[0], at[2], 3, "shell");
    }
  }
}
/** A shell ignores its own ship for this long after it leaves the gun (seconds). */
const OWN_SHIP_GRACE = 0.4;
