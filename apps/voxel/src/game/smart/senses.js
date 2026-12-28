/**
 * Fair senses for smart enemies. An enemy knows only what it saw (line of sight, inside its view cone and sight range, after a human reaction delay),
 * heard (a gunshot or loud sound on the hearing bus, quick footsteps) or felt (a hit). It remembers where: `mind.lkp` is the last known position, with an
 * `unc` (blocks of doubt). When the player breaks line of sight the enemy goes to the last known spot and searches; it never aims through a wall and never
 * reads the player's true position unless it sees the player right now.
 *
 * Data per enemy lives in `m.mind` (made once by `mindOf`, no allocation afterwards): see `newMind`.
 */
import {INTEL_TIERS} from "./tiers.js";

/** Seconds between two sight checks of one enemy (a ray costs; 6 Hz is quicker than a human can react). Staggered by id. */
export const SENSE_PERIOD = 0.16;
/** Heights over the player's feet that count as visible: chest, head. A peeking head is seen. */
export const BODY_POINTS = [1.1, 1.6];
/** Footsteps are heard above this speed (blocks per second, a jog) within FOOT_RANGE blocks, with FOOT_UNC blocks of doubt. */
export const FOOT_SPEED = 3.5, FOOT_RANGE = 10, FOOT_UNC = 2.5;
/** Doubt (blocks) added per block of distance to a heard sound, and the smallest doubt. */
export const HEAR_UNC_PER_BLOCK = 0.12, HEAR_UNC_MIN = 1;
/** A sound counts as the player's when its place is this near the player (the bus does not record who made it); an enemy's own shots do not fool the others. */
export const PLAYER_SOUND_NEAR = 4;
/** An enemy that saw the player within REACQUIRE_WINDOW seconds knows what it is looking for: its reaction time is this share of the full one. */
export const REACQUIRE_WINDOW = 6, REACQUIRE_SHARE = 0.4;
/** A hit tells the victim roughly where it came from: doubt in blocks. */
export const HIT_UNC = 3;

/** Pure function. A number 0..1 from two integers (deterministic, no allocation). @example hash01(1, 2) === hash01(1, 2) // true */
export const hash01 = (a, b) => { let h = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15, 0x85ebca6b); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296; };

/** Pure function. Angle difference a - b wrapped to [-PI, PI]. @example angleDelta(0.1, 2 * Math.PI) // 0.1 */
export const angleDelta = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

/**
 * Pure function. Whether a point lies inside a view cone: `fov` is the whole angle, `yaw` the facing (0 faces -z, as the creatures).
 * @example inCone(0, 0, 0, 0, -5, 2) // true (dead ahead)
 * @example inCone(0, 0, 0, 0, 5, 2) // false (behind)
 * @example inCone(0, 0, 0, -5, 0, Math.PI) // true (90 degrees to the left is the edge of a 180 degree cone)
 */
export const inCone = (x, z, yaw, px, pz, fov) => Math.abs(angleDelta(Math.atan2(-(px - x), -(pz - z)), yaw)) <= fov / 2 + 1e-9;

/**
 * Pure function. The reaction delay of an enemy at its n-th sighting, from the tier's range.
 * @example reactionDelay({react: [0.2, 0.4]}, 3, 1) >= 0.2 // true
 */
export const reactionDelay = (tier, id, n) => tier.react[0] + (tier.react[1] - tier.react[0]) * hash01(id, n);

/**
 * Pure function. How well a heard sound is placed: [x, z] of where the enemy thinks it came from (the truth plus a doubt that grows with distance, in a
 * fixed direction per enemy and sound) and the doubt in blocks.
 * @example placeSound(10, 0, 5, 3, 0)[2] // 1.2 (10 blocks away: 1.2 blocks of doubt)
 */
export function placeSound(x, z, id, n, dist) {
  const unc = Math.max(HEAR_UNC_MIN, dist * HEAR_UNC_PER_BLOCK), a = hash01(id, n) * Math.PI * 2, r = hash01(n, id) * unc;
  return [x + Math.cos(a) * r, z + Math.sin(a) * r, unc];
}

/**
 * Pure function. A fresh mind record.
 * @example newMind().mode // "post"
 */
export const newMind = () => ({
  mode: "post", modeT: 0, nextSense: 0, sightings: 0, seeing: false, noticed: false, noticeAt: 0, seenT: -1e9, evidenceT: -1e9,
  lkp: [0, 0, 0], lkpUnc: 0, hasLkp: false, vel: [0, 0], heardT: -1e9, lastX: 0, lastZ: 0, lastT: 0,
  slide: 1, cover: null, coverAt: -1e9, coverFor: [0, 0], peekT: 0, hideT: 0, strafeDir: 1, strafeT: 0, dodgeT: 0, dodgeDir: 1,
  aim: [0, 0, 0], dodgeAt: -1e9, hiding: false, pointAt: 0, patientT: 0, stillFor: 0, told: false, searchN: 0, searchT: 0, searchPt: [0, 0], healT: 0, healed: -1e9, barkT: 0, role: "none", plan: "none", planT: 0, flankSpot: null, hurtT: -1e9,
});

/** Query. The mind of a creature, made on first use. */
export const mindOf = m => (m.mind ??= newMind());

const DIR = [0, 0, 0];
/** Query. Whether no block lies on the straight line between two points (reuses one direction array: no allocation). */
export function clearLine(world, from, to) {
  const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2], len = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (len < 0.01) return true;
  DIR[0] = dx / len; DIR[1] = dy / len; DIR[2] = dz / len;
  return !world.raycast(from, DIR, len);
}

/** Scratch points for sight rays (no allocation per check). */
const EYE = [0, 0, 0], BODY = [0, 0, 0];

/**
 * Command. Notes a sign of the player at (x, z): sets the last known position and the doubt, and the time. `seen` marks a real sighting (not a sound).
 */
function note(mind, x, y, z, unc, now) {
  mind.lkp[0] = x; mind.lkp[1] = y; mind.lkp[2] = z; mind.lkpUnc = unc; mind.hasLkp = true; mind.evidenceT = now;
}

/**
 * Command. One sensing step of an enemy, no more often than SENSE_PERIOD. Fills `mind.seeing` (the player is in view now), `mind.noticed` (seen for longer
 * than its reaction delay), the last known position and its doubt, and `mind.vel` (the player's velocity as the enemy has watched it).
 *
 * @param {object} env - {world (getBlock, raycast), bus (hearing events or null), now (seconds), playerSpeed (blocks per second)}
 * @param {object} m - the creature (body, yaw, id)
 * @param {{x: number, y: number, z: number, dead: boolean}} p - the player (feet)
 * @param {object} tier - an INTEL_TIERS row
 * @returns {object} `m.mind`
 */
export function sense(env, m, p, tier) {
  const mind = mindOf(m), now = env.now, b = m.body;
  if (now < mind.nextSense) return mind;
  const dt = Math.max(1e-3, now - mind.lastT);
  mind.nextSense = now + SENSE_PERIOD * (0.7 + 0.6 * hash01(m.id, mind.sightings));
  EYE[0] = b.x; EYE[1] = b.y + b.h * 0.9; EYE[2] = b.z;
  const dx = p.x - b.x, dz = p.z - b.z, dist = Math.sqrt(dx * dx + dz * dz);
  let sees = false;
  if (!p.dead && dist <= tier.sight && inCone(b.x, b.z, m.yaw, p.x, p.z, tier.fov)) {
    for (const h of BODY_POINTS) { BODY[0] = p.x; BODY[1] = p.y + h; BODY[2] = p.z; if (clearLine(env.world, EYE, BODY)) { sees = true; break; } }
  }
  if (sees) {
    if (!mind.seeing) { mind.seeing = true; mind.noticeAt = now + reactionDelay(tier, m.id, ++mind.sightings) * (now - mind.seenT < REACQUIRE_WINDOW ? REACQUIRE_SHARE : 1); }
    if (now >= mind.noticeAt) {
      if (mind.noticed) { mind.vel[0] += ((p.x - mind.lastX) / dt - mind.vel[0]) * 0.5; mind.vel[1] += ((p.z - mind.lastZ) / dt - mind.vel[1]) * 0.5; } // what it has watched: a smoothed velocity
      mind.noticed = true; mind.seenT = now; note(mind, p.x, p.y, p.z, 0, now);
    }
    mind.lastX = p.x; mind.lastZ = p.z; mind.lastT = now;
  } else {
    mind.seeing = false; mind.noticed = false; mind.vel[0] *= 0.6; mind.vel[1] *= 0.6; mind.lastT = now;
  }
  if (!p.dead && env.bus) hear(env, mind, m, p, tier, now);
  return mind;
}

/** Command. Hearing: the newest loud sound the player made within reach, and quick footsteps close by. Sets the last known position with its doubt. */
function hear(env, mind, m, p, tier, now) {
  const b = m.body;
  for (const e of env.bus.events) {
    if (e.t <= mind.heardT) continue;
    const ex = e.x - b.x, ez = e.z - b.z, d = Math.sqrt(ex * ex + ez * ez);
    if (d > e.radius * tier.hear) continue;
    const px = e.x - p.x, pz = e.z - p.z;
    if (px * px + pz * pz > PLAYER_SOUND_NEAR * PLAYER_SOUND_NEAR) continue; // not the player's shot
    mind.heardT = e.t;
    const at = placeSound(e.x, e.z, m.id, Math.floor(e.t * 10), d);
    if (!mind.seeing) note(mind, at[0], e.y, at[1], at[2], now);
  }
  const fx = p.x - b.x, fz = p.z - b.z, fd = Math.sqrt(fx * fx + fz * fz);
  if (env.playerSpeed > FOOT_SPEED && fd < FOOT_RANGE && !mind.seeing && now - mind.evidenceT > SENSE_PERIOD * 2) {
    const at = placeSound(p.x, p.z, m.id, Math.floor(now * 3), fd);
    note(mind, at[0], p.y, at[1], Math.max(FOOT_UNC, at[2]), now);
  }
}

/**
 * Command. Tells another enemy where the player was last known (a shout, a squad call): copies the last known position when it is fresher than the listener's.
 * The doubt is at least SHARED_DOUBT.
 */
export function shareLkp(from, to) {
  const t = mindOf(to);
  if (!from.hasLkp || from.evidenceT <= t.evidenceT) return;
  t.lkp[0] = from.lkp[0]; t.lkp[1] = from.lkp[1]; t.lkp[2] = from.lkp[2]; t.lkpUnc = Math.max(from.lkpUnc, SHARED_DOUBT); t.hasLkp = true; t.evidenceT = from.evidenceT; t.told = true;
}
/** Blocks of doubt of a position told by another enemy. */
const SHARED_DOUBT = 2;

/**
 * Command. A hit tells the victim roughly where it came from (a blow from `fromX, fromZ`). Called from mobs.js hurt.
 */
export function feelHit(m, fromX, fromZ, now) {
  const mind = mindOf(m), at = placeSound(fromX, fromZ, m.id, Math.floor(now * 10), HIT_UNC / 0.12);
  note(mind, at[0], m.body.y, at[1], HIT_UNC, now); mind.hurtT = now;
}

/**
 * Pure function. How long ago the last sign of the player was, against the tier's patience: whether the enemy still searches.
 * @example stillSearching({evidenceT: 10}, {forget: 25}, 30) // true
 * @example stillSearching({evidenceT: 10}, {forget: 25}, 40) // false
 */
export const stillSearching = (mind, tier, now) => now - mind.evidenceT < tier.forget;

export {INTEL_TIERS};
