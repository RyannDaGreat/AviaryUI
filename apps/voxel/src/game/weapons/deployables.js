/**
 * Things you throw down and leave: the Sentry Turret (clings to a wall or the floor, shoots the nearest hostile creature it can see until its rounds or its time
 * run out) and the Ammo Drop (bursts open where it lands and spills ammo on the ground). Both are designs of weapons/thrown.js THROWN, run by arsenal/shots.js:
 * `turretStep` is called for a clinging turret every frame, `supply` is an effect of EFFECTS (thrown.js).
 */
import {ITEM} from "../items.js";

/** Seconds between looks for a target while the turret has none, and how high above its resting point the barrel is (blocks). */
const LOOK_EVERY = 0.2, BARREL_LIFT = 0.45;
/** A creature closer than this to the end of the line of sight does not count as hidden by the block the line ends in (blocks). */
const SIGHT_SLACK = 0.3;
/** Knock back (blocks per second) of a turret round, its tracer colour and its volume. */
const TURRET_KNOCK = 1.5, TURRET_TRACER = [1, 0.85, 0.4], TURRET_VOLUME = 0.6;
/** Grey puffs when a turret is spent, and the speed they leave at. */
const SPENT_PUFFS = 14, SPENT_SPEED = 2;

/**
 * Pure function. The nearest of some creatures to a point.
 *
 * @param {number[]} pos - [x, y, z]
 * @param {Array<{body: {x: number, y: number, z: number, h: number}}>} mobs
 * @returns {object|null}
 *
 * @example nearestMob([0, 0, 0], [{body: {x: 9, y: 0, z: 0, h: 2}}, {body: {x: 3, y: 0, z: 0, h: 2}}]).body.x // 3
 * @example nearestMob([0, 0, 0], []) // null
 */
export function nearestMob(pos, mobs) {
  let best = null, bestD = Infinity;
  for (const m of mobs) {
    const d = Math.hypot(m.body.x - pos[0], m.body.y + m.body.h / 2 - pos[1], m.body.z - pos[2]);
    if (d < bestD) { best = m; bestD = d; }
  }
  return best;
}

/**
 * Command (mutates the turret's shot: `life`, `rounds`, `cool`, `look`; hurts a creature, plays a sound and a tracer). One frame of a clinging turret.
 * Returns true when it is spent (no rounds or no time left) and the shot must be removed.
 *
 * @param {object} g - game (mobs, military.fx, particles, sound, damageMob, rayShot)
 * @param {object} s - the turret's shot (weapon.turret = {range, damage, every, rounds, life}, pos)
 * @param {number} dt
 * @returns {boolean}
 */
export function turretStep(g, s, dt) {
  const t = s.weapon.turret;
  s.life = (s.life ?? t.life) - dt; s.rounds ??= t.rounds; s.cool = (s.cool ?? 0) - dt;
  if (s.life <= 0 || s.rounds <= 0) {
    g.particles.burst(s.pos, [0.7, 0.7, 0.72], SPENT_PUFFS, SPENT_SPEED, 0.12, 0.8, 0);
    return true;
  }
  if (s.cool > 0) return false;
  const from = [s.pos[0], s.pos[1] + BARREL_LIFT, s.pos[2]];
  const hostile = g.mobs.near(from, t.range).filter(m => m.def.hostile && m.health > 0);
  const seen = hostile.filter(m => {
    const to = [m.body.x, m.body.y + m.body.h / 2, m.body.z], d = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const wall = g.rayShot(from, to.map((v, i) => (v - from[i]) / d), d);
    return !wall || wall.t >= d - SIGHT_SLACK;
  });
  const target = nearestMob(from, seen);
  if (!target) { s.cool = LOOK_EVERY; return false; }
  const at = [target.body.x, target.body.y + target.body.h / 2, target.body.z];
  g.damageMob(target, t.damage, from, TURRET_KNOCK);
  g.military.fx.tracer(from, at, TURRET_TRACER);
  g.sound("mil_smg", from[0], from[1], from[2], {volume: TURRET_VOLUME});
  s.rounds--; s.cool = t.every;
  return false;
}

/** Command. The Ammo Drop effect: spills its `supply` rows ([item key, count]) on the ground where it landed. */
export function supply(shots, s) {
  const g = shots.g;
  for (const [key, n] of s.weapon.supply) g.drops.spawn({id: ITEM[key], n}, s.pos);
  g.particles.burst(s.pos, [0.85, 0.75, 0.45], 16, 2.5, 0.1, 0.5, 2);
  g.sound("ars_tink", s.pos[0], s.pos[1], s.pos[2], {volume: 0.8, pitch: 0.9});
}
