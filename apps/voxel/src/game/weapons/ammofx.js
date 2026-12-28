/**
 * What special ammo does to a creature it hits, beyond plain damage (military/guns.js `hitMob` calls `applyAmmoEffects`, `update` calls `updateChilled`).
 * The effects are fields of the ammo row (military/data.js AMMO, weapons/batch6.js): `blast` (explosive), `shock` (chain lightning), `chill` (frost),
 * `burn` (seconds of fire, with `fire`) and `breach` (how hard a block a piercing round passes, military/guns.js trace).
 */

/** Chain lightning: it jumps to this many creatures within this many blocks of the hit. */
const CHAIN_COUNT = 2, CHAIN_RADIUS = 5;
/** A chilled creature keeps this share of its sideways speed each 1/60 second, and shows blue specks. */
const CHILL_KEEP = 0.93, CHILL_FRAME = 60, CHILL_RGB = [0.6, 0.85, 1];
/** Colour of a chain spark, and the knock back (blocks per second) of a jump. */
const CHAIN_RGB = [0.55, 0.8, 1], CHAIN_KNOCK = 0.5;

/**
 * Pure function. The creatures a chain jumps to: the nearest ones to the hit point within the radius, not the creature already struck.
 *
 * @param {number[]} point - [x, y, z]
 * @param {Array<{body: {x: number, y: number, z: number, h: number}, health: number}>} mobs
 * @param {object} struck - the creature that was hit
 * @param {number} count
 * @param {number} radius
 * @returns {object[]}
 *
 * @example chainTargets([0, 0, 0], [{body: {x: 9, y: 0, z: 0, h: 1}, health: 5}, {body: {x: 3, y: 0, z: 0, h: 1}, health: 5}], null, 1, 5).length // 1
 * @example chainTargets([0, 0, 0], [{body: {x: 9, y: 0, z: 0, h: 1}, health: 5}], null, 2, 5) // []
 */
export function chainTargets(point, mobs, struck, count, radius) {
  const dist = m => Math.hypot(m.body.x - point[0], m.body.y + m.body.h / 2 - point[1], m.body.z - point[2]);
  return mobs.filter(m => m !== struck && m.health > 0 && dist(m) <= radius).sort((a, b) => dist(a) - dist(b)).slice(0, count);
}

/**
 * Command (mutates `guns.chilled`; hurts creatures; makes a blast, particles and tracers). The effects of one hit.
 *
 * @param {object} guns - military/guns.js Guns (g, fx, chilled)
 * @param {object} mob - the creature hit
 * @param {number[]} point - where it was hit
 * @param {number} damage - what the bullet did
 * @param {object} ammo - AMMO row
 */
export function applyAmmoEffects(guns, mob, point, damage, ammo) {
  const g = guns.g;
  if (ammo.blast) g.explode(point[0], point[1], point[2], ammo.blast, {owner: "player", damage});
  if (ammo.shock) {
    for (const t of chainTargets(point, g.mobs.list, mob, CHAIN_COUNT, CHAIN_RADIUS)) {
      const at = [t.body.x, t.body.y + t.body.h / 2, t.body.z];
      g.damageMob(t, damage * ammo.shock, point, CHAIN_KNOCK);
      guns.fx.tracer(point, at, CHAIN_RGB);
    }
  }
  if (ammo.chill) guns.chilled.set(mob, ammo.chill);
}

/**
 * Command (mutates `guns.chilled` and the creatures' speed). One frame of frost: chilled creatures lose sideways speed until their time runs out.
 *
 * @param {object} guns - military/guns.js Guns
 * @param {number} dt
 */
export function updateChilled(guns, dt) {
  const keep = CHILL_KEEP ** (dt * CHILL_FRAME);
  for (const [mob, left] of [...guns.chilled]) {
    if (mob.health <= 0 || mob.removed || left - dt <= 0) { guns.chilled.delete(mob); continue; }
    guns.chilled.set(mob, left - dt);
    mob.body.vx *= keep; mob.body.vz *= keep;
    const b = mob.body;
    if (Math.random() < dt * 20) guns.g.particles.add([b.x + (Math.random() - 0.5) * b.w, b.y + Math.random() * b.h, b.z + (Math.random() - 0.5) * b.w], [0, 0.4, 0], CHILL_RGB, 0.07, 0.5, 0);
  }
}
