/**
 * A bandit raid on a caravan, as pure functions of the sim's record (the "raid" event: the caravan, the good, the share carried and taken, the bandits, whether an escort rode with it) and the
 * road: where the party is stopped, the bandits who step out of the camp and stand across the road, the crates they take off the cart and carry to the camp where they are set down, and when the
 * party may walk on. No three.js here; stage code is raids.js. Time is seconds into the scene; the party reaches the ambush point at `lead` and is held there for `hold` seconds.
 *
 * Glossary: ambush point = the point of the road nearest the camp; lead = seconds before the party arrives that the first bandit leaves the camp (so the last one is in place as it arrives);
 * hold = seconds the party stands at the ambush point; formation = the line the bandits stand in across the road, ahead of the party's leader; job = one crate: walk to the cart, lift it, carry it
 * to its place at the camp, set it down.
 * Every number here is invented, not approved by owner.
 */
import {lengthOf, yawOf} from "./lines.js";

/** Blocks per second a bandit walks out to the road and back, and walks with a crate on their back. */
const RUN_PACE = 2.6, CARRY_PACE = 2.0;
/** Seconds between one bandit leaving the camp and the next. */
const STEP_OUT = 0.6;
/** Blocks ahead of the party's leader the formation stands, and blocks between two bandits of it. */
const FORMATION_AHEAD = 4, FORMATION_SPACING = 1.4;
/** Seconds the bandits stand across the road facing the party before the first one goes for a crate; seconds a crate takes to lift (they carry it from the end of it); seconds after the last crate is off the cart that the party is let go. */
const DEMAND_SECONDS = 3, LIFT_SECONDS = 1, RELEASE_SECONDS = 1.5;
/** Seconds the bandits stay at the camp, and the crates stay set down, after the last one is home (the scene's tail). */
const TAIL_SECONDS = 8;
/** Blocks behind the leader the cart's load is (wayfarers.js CART_BEHIND less half the cart) and across the road from the leader a bandit takes a crate from. */
const LOAD_BEHIND = 1.5, LOAD_SIDE = 0.8;
/** The camp's own spots (camps.js Bandits.update: a bandit i stands at (i % 3 - 1) * 2, (floor(i / 3) - 0.5) * 3 from the camp's cell) and the spacing of the loot beside the fire. */
const CAMP_COLUMNS = 3, CAMP_COLUMN_GAP = 2, CAMP_ROW_GAP = 3, LOOT_SPACING = 0.7, LOOT_BESIDE = 2.5;

/**
 * Pure function. The nearest point of a polyline to a point, and how far along the polyline it is.
 * @param {number[][]} pts - [[x, z], ...] @param {number[]} p - [x, z]
 * @returns {{s: number, x: number, z: number}} s = blocks from the start of the polyline
 * @example projectOnPath([[0, 0], [10, 0]], [4, 3]) // {s: 4, x: 4, z: 0}
 * @example projectOnPath([[0, 0], [10, 0], [10, 10]], [12, 7]) // {s: 17, x: 10, z: 7}
 */
export function projectOnPath(pts, p) {
  let best = null, base = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz || 1;
    const u = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - az) * dz) / len2)), x = ax + dx * u, z = az + dz * u, d = Math.hypot(p[0] - x, p[1] - z);
    if (!best || d < best.d) best = {d, s: base + Math.sqrt(len2) * u, x, z};
    base += Math.sqrt(len2);
  }
  return {s: best.s, x: best.x, z: best.z};
}

/**
 * Pure function. The first moment (days into a leg) a walker whose distance along the leg is the non-decreasing function `distanceAt(t)` has reached `s`. Bisection.
 * @param {(t: number) => number} distanceAt @param {number} days - the leg's days @param {number} s
 * @returns {number} days since the leg began
 * @example crossingTime(t => 100 * t, 5, 250) // 2.5
 */
export function crossingTime(distanceAt, days, s) {
  let lo = 0, hi = days;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (distanceAt(mid) >= s) hi = mid; else lo = mid; }
  return hi;
}

/**
 * Pure function. The distance along the road a held-up party has at a time: where the sim's walk has it before the ambush; at the ambush point while held; after, it walks on from there at its own
 * pace (never past where the sim's walk has it, so it arrives when the sim says or a little after).
 * @param {{s: number, tc: number, hold: number, speed: number}} h - s = the ambush distance, tc = the time the walk reaches it, hold = days held, speed = blocks per day
 * @param {number} walked - the sim walk's distance at the time @param {number} t - the time (days, the same clock as tc)
 * @returns {{s: number, held: boolean, catching: boolean}} catching = walking on to catch up with the sim's walk
 * @example heldDistance({s: 100, tc: 2, hold: 0.1, speed: 1000}, 130, 2.05) // {s: 100, held: true, catching: false}
 * @example heldDistance({s: 100, tc: 2, hold: 0.1, speed: 1000}, 180, 2.15) // {s: 150, held: false, catching: true}
 * @example heldDistance({s: 100, tc: 2, hold: 0.1, speed: 1000}, 90, 1.9) // {s: 90, held: false, catching: false}
 */
export function heldDistance({s, tc, hold, speed}, walked, t) {
  if (t < tc) return {s: walked, held: false, catching: false};
  if (t < tc + hold) return {s, held: true, catching: false};
  const own = s + speed * (t - tc - hold);
  return own < walked ? {s: own, held: false, catching: true} : {s: walked, held: false, catching: false};
}

/**
 * Pure function. Where a bandit is on a track of timed straight walks and stands.
 * @param {Array<{t0: number, t1: number, from: number[], to: number[], carry: boolean}>} track - in time order; a stand has from == to
 * @param {number[]} first - where they are before the first segment @param {number} t
 * @returns {{x: number, z: number, yaw: number, moving: boolean, carry: boolean}}
 * @example trackAt([{t0: 0, t1: 2, from: [0, 0], to: [4, 0], carry: false}], [0, 0], 1) // {x: 2, z: 0, yaw: -Math.PI / 2, moving: true, carry: false} (yaw as lines.js yawOf)
 */
export function trackAt(track, first, t) {
  let at = first, yaw = 0, carry = false;
  for (const seg of track) {
    const dx = seg.to[0] - seg.from[0], dz = seg.to[1] - seg.from[1], walks = dx !== 0 || dz !== 0;
    if (walks) yaw = yawOf(dx, dz);
    if (t < seg.t0) break;
    carry = seg.carry;
    if (t < seg.t1) { const u = (t - seg.t0) / (seg.t1 - seg.t0); return {x: seg.from[0] + dx * u, z: seg.from[1] + dz * u, yaw, moving: walks, carry}; }
    at = seg.to;
  }
  return {x: at[0], z: at[1], yaw, moving: false, carry};
}

/** Pure function. The camp spot of the i-th bandit (the one camps.js stands them at) and the place of the k-th crate set down beside the fire. @example campSpot([50, 80], 0) // [48.5, 79] */
export const campSpot = (camp, i) => [camp[0] + 0.5 + (i % CAMP_COLUMNS - 1) * CAMP_COLUMN_GAP, camp[1] + 0.5 + (Math.floor(i / CAMP_COLUMNS) - 0.5) * CAMP_ROW_GAP];
/** @example lootSpot([50, 80], 1) // [53.7, 83] */
export const lootSpot = (camp, k) => [camp[0] + 0.5 + LOOT_BESIDE + (k % 3) * LOOT_SPACING, camp[1] + 0.5 + LOOT_BESIDE + Math.floor(k / 3) * LOOT_SPACING];
/** Blocks beside a bandit's camp spot (x, z) the club of the camp leans: the bandit takes it from there by hand when they set out and puts it back when they are home. The sim gives camps no weapons: this one is the scene's. */
const CLUB_BESIDE = [1, 0.3];
/** Seconds a bandit takes to take the club up, or to put it back. */
const CLUB_SECONDS = 0.8;
/** Pure function. Where the club of the i-th bandit leans in the camp. @example clubSpot([50, 80], 0) // [49.5, 79.3] */
export const clubSpot = (camp, i) => { const s = campSpot(camp, i); return [s[0] + CLUB_BESIDE[0], s[1] + CLUB_BESIDE[1]]; };

/**
 * Pure function. The whole raid: the bandits' tracks, the crates taken (when each leaves the cart and when it is set down at the camp), the hold of the party and the sounds.
 * A bandit takes up their club from where it leans in the camp, walks out and stands across the road facing the party with the club (the threat: a shout and the club up), goes for a crate, carries it to
 * the camp and sets it down, and when the party is let go walks home and puts the club back.
 *
 * @param {{leader: {x: number, z: number, dx: number, dz: number}, camp: number[], bandits: number, crates: number}} input - leader = the party leader's spot at the ambush point and the unit road heading
 *   there; camp = [x, z] of the camp; bandits = how many step out (the sim's list); crates = how many crates the sim took off the cart
 * @returns {{lead: number, hold: number, duration: number, bandits: Array<{at: (t: number) => object}>, crates: Array<{liftAt: number, dropAt: number, from: number[], to: number[], by: number}>, clubs: Array<{at: number[], takenAt: number[], putAt: number[]}>, cues: object[], formation: number[][]}}
 *   lead = the second the party arrives; hold = seconds the party is held from then; crates[k].liftAt = the second crate k is off the cart (the bandit lifts it), dropAt = set down at `to`;
 *   bandits[i].at(t) = {x, z, yaw, moving, carry, armed, here, threat}; clubs[i] = where it leans and the second it is taken and the second it is put back
 * @example planRaid({leader: {x: 0, z: 0, dx: 1, dz: 0}, camp: [0, 12], bandits: 2, crates: 3}).crates.length // 3
 * @example planRaid({leader: {x: 0, z: 0, dx: 1, dz: 0}, camp: [0, 12], bandits: 2, crates: 0}).hold // DEMAND_SECONDS + RELEASE_SECONDS
 */
export function planRaid({leader, camp, bandits, crates}) {
  const perp = [-leader.dz, leader.dx], ahead = [leader.x + leader.dx * FORMATION_AHEAD, leader.z + leader.dz * FORMATION_AHEAD];
  const formation = Array.from({length: bandits}, (_, i) => [ahead[0] + perp[0] * (i - (bandits - 1) / 2) * FORMATION_SPACING, ahead[1] + perp[1] * (i - (bandits - 1) / 2) * FORMATION_SPACING]);
  const home = formation.map((_, i) => campSpot(camp, i)), rack = formation.map((_, i) => clubSpot(camp, i));
  const tracks = formation.map(() => []), takenAt = [], arrive = [];
  formation.forEach((f, i) => { // take the club, walk out
    const t0 = i * STEP_OUT, t1 = t0 + lengthOf([home[i], rack[i]]) / RUN_PACE, t2 = t1 + CLUB_SECONDS, t3 = t2 + lengthOf([rack[i], f]) / RUN_PACE;
    tracks[i].push({t0, t1, from: home[i], to: rack[i], carry: false}, {t0: t1, t1: t2, from: rack[i], to: rack[i], carry: false}, {t0: t2, t1: t3, from: rack[i], to: f, carry: false});
    takenAt.push(t1 + CLUB_SECONDS / 2); arrive.push(t3);
  });
  const lead = Math.max(0, ...arrive);
  const spot = formation.map(f => f), freeAt = arrive.slice(), free = arrive.map(() => lead + DEMAND_SECONDS); // where each bandit is, when they stopped walking, and when they may start their next job
  const load = [leader.x - leader.dx * LOAD_BEHIND + perp[0] * LOAD_SIDE, leader.z - leader.dz * LOAD_BEHIND + perp[1] * LOAD_SIDE];
  const taken = [];
  for (let k = 0; k < crates; k++) {
    const j = k % bandits, to = lootSpot(camp, k), walkIn = lengthOf([spot[j], load]) / RUN_PACE, walkOut = lengthOf([load, to]) / CARRY_PACE;
    const t0 = free[j], reach = t0 + walkIn, liftAt = reach + LIFT_SECONDS, dropAt = liftAt + walkOut;
    tracks[j].push({t0: freeAt[j], t1: t0, from: spot[j], to: spot[j], carry: false}, {t0, t1: reach, from: spot[j], to: load, carry: false}, {t0: reach, t1: liftAt, from: load, to: load, carry: false}, {t0: liftAt, t1: dropAt, from: load, to, carry: true});
    spot[j] = to; free[j] = dropAt; freeAt[j] = dropAt;
    taken.push({liftAt, dropAt, from: load, to, by: j});
  }
  const release = Math.max(lead + DEMAND_SECONDS, ...taken.map(c => c.liftAt)) + RELEASE_SECONDS;
  const putAt = [];
  let end = release;
  formation.forEach((_, j) => { // everyone goes home to their club and puts it back
    const t0 = Math.max(release, freeAt[j]), t1 = t0 + lengthOf([spot[j], rack[j]]) / RUN_PACE, t2 = t1 + CLUB_SECONDS;
    tracks[j].push({t0: freeAt[j], t1: t0, from: spot[j], to: spot[j], carry: false}, {t0, t1, from: spot[j], to: rack[j], carry: false}, {t0: t1, t1: t2, from: rack[j], to: rack[j], carry: false});
    putAt.push(t1 + CLUB_SECONDS / 2); end = Math.max(end, t2);
  });
  const threat = (j, t) => t >= arrive[j] && t < release; // standing across the road with the club up while the party is held
  const cues = [...taken.flatMap(c => [{t: c.liftAt, name: "crate_thump", at: c.from, volume: 0.7}, {t: c.dropAt, name: "crate_thump", at: c.to, volume: 0.7}]), ...formation.map((f, j) => ({t: arrive[j], name: "bst_bandit_shout", at: f, volume: 0.9}))].sort((a, b) => a.t - b.t);
  return {lead, hold: release - lead, duration: end + TAIL_SECONDS, formation, crates: taken, cues,
    bandits: tracks.map((track, i) => ({at: t => ({...trackAt(track, home[i], t), here: true, armed: t >= takenAt[i] && t < putAt[i], threat: threat(i, t)})})),
    clubs: rack.map((at, i) => ({at, takenAt: takenAt[i], putAt: putAt[i]}))};
}
