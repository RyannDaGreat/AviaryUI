/**
 * Meteor storms: a rare night event where many meteors fall on one local patch of the world for a few minutes. Plain maths only (no THREE, no game state), so the
 * node test runs it.
 *
 * Nothing is saved or sent. A storm comes from the world clock and a hash, so every player standing near it sees the same storm at the same time:
 *  - the world is cut into square CELLS; each cell-night has a storm with chance 1 / STORM_ONE_IN;
 *  - the storm has a centre in its cell, a start (late evening), a warning time before it, and a length;
 *  - its impacts are numbered: impact k lands in the k-th INTERVAL of the storm, at a hashed spot inside the storm's radius.
 *
 * The clock is absolute seconds: online the wall clock, offline `day * DAY + timeOfDay * DAY` (runtime.js `clockSeconds`).
 */
import {hash3, rand01} from "../noise.js";

/** Side of one storm cell (blocks). A storm centre is hashed inside its cell, so no player stands more than one cell from a possible storm. */
export const CELL = 768;
/** One cell-night in this many has a storm: about one night in ten for a player near a cell centre. */
export const STORM_ONE_IN = 10;
/** The storm's radius (blocks): every impact lands inside it. */
export const RADIUS = 56;
/** Seconds of the storm, of the warning before it, and between one impact and the next (on average one impact per interval). */
export const DURATION_S = 180, WARN_S = 45, INTERVAL_S = 1.5;
/** Time of day (0..1) a storm starts: late evening, so the sky is dark (earliest, and the spread after it). The storm must end the same night: START + SPREAD + DURATION / day < 1. */
const START_TOD = 0.6, START_SPREAD = 0.06;
/** Seconds a meteor is in the sky before it lands, and how far away (blocks) it starts. */
export const FALL_S = 1.7, FALL_FROM = 150;
/** Crater radius of an impact (blocks): at least, and the spread over it. */
const CRATER_MIN = 1.8, CRATER_SPREAD = 1.6;
/** Chance that an impact leaves an asteroid chunk, and the chance that a chunk is a cluster (up to CLUSTER_MAX chunks). */
export const CHUNK_CHANCE = 0.4, CLUSTER_CHANCE = 0.25, CLUSTER_MAX = 3;
/** Salts that keep the hashes of the different choices apart. */
const SALT = {storm: 1, x: 2, z: 3, start: 4, angle: 5, radius: 6, jitter: 7, size: 8, chunk: 9, cluster: 10, heading: 11};

/** Pure function. A float in [0, 1) from a salt and three integers. */
const hashF = (salt, a, b, c) => rand01(hash3(salt * 6151 + a, b, c, salt + 100));

/**
 * Pure function. The storm of a cell on a day, or null.
 *
 * @param {number} ix @param {number} iz - the cell (floor(x / CELL), floor(z / CELL))
 * @param {number} day - whole days since the world began (the same number for every player)
 * @param {number} daySeconds - seconds of one day
 * @returns {{id: string, x: number, z: number, start: number, end: number, warn: number}|null} x, z the centre (blocks); start, end and warn in absolute seconds
 *
 * @example stormOf(0, 0, 0, 720) === stormOf(0, 0, 0, 720) // true (same object shape, same numbers)
 * @example Object.keys(stormOf(...firstStorm)).sort().join() // "day,end,id,start,warn,x,z"
 */
export function stormOf(ix, iz, day, daySeconds) {
  if (hashF(SALT.storm, ix, iz, day) >= 1 / STORM_ONE_IN) return null;
  const x = (ix + 0.15 + 0.7 * hashF(SALT.x, ix, iz, day)) * CELL, z = (iz + 0.15 + 0.7 * hashF(SALT.z, ix, iz, day)) * CELL;
  const start = (day + START_TOD + START_SPREAD * hashF(SALT.start, ix, iz, day)) * daySeconds;
  return {id: `${ix},${iz},${day}`, day, x, z, start, end: start + DURATION_S, warn: start - WARN_S};
}

/**
 * Pure function. The storms of a day whose centre is within `reach` blocks of a point.
 *
 * @param {number} x @param {number} z - the point (blocks)
 * @param {number} day @param {number} daySeconds @param {number} reach - blocks
 * @returns {object[]} storms (stormOf)
 * @example stormsNear(0, 0, 3, 720, 1e9).length >= 0 // true
 */
export function stormsNear(x, z, day, daySeconds, reach) {
  const out = [];
  for (let ix = Math.floor((x - reach) / CELL); ix <= Math.floor((x + reach) / CELL); ix++)
    for (let iz = Math.floor((z - reach) / CELL); iz <= Math.floor((z + reach) / CELL); iz++) {
      const s = stormOf(ix, iz, day, daySeconds);
      if (s && Math.hypot(s.x - x, s.z - z) <= reach) out.push(s);
    }
  return out;
}

/**
 * Pure function. Impact k of a storm: when, where, how big, and whether it leaves chunks.
 *
 * @param {{id: string, x: number, z: number, start: number}} storm
 * @param {number} k - 0, 1, 2 ...
 * @returns {{k: number, t: number, x: number, z: number, crater: number, chunks: number, heading: number}} t absolute seconds; x, z the block column; crater the radius (blocks); chunks how many asteroid chunks; heading the fall direction (radians)
 * @example impactOf({id: "0,0,1", x: 100, z: 100, start: 0}, 5).t // between 7.5 and 9 (impact 5 lands in the sixth 1.5 s slot)
 */
export function impactOf(storm, k) {
  const h = (salt, extra = 0) => hashF(salt, k, storm.x | 0, (storm.z | 0) + extra);
  const angle = h(SALT.angle) * Math.PI * 2, r = RADIUS * Math.sqrt(h(SALT.radius)); // sqrt: even over the disc, not bunched at the centre
  const makes = h(SALT.chunk) < CHUNK_CHANCE;
  return {
    k, t: storm.start + (k + h(SALT.jitter)) * INTERVAL_S,
    x: Math.floor(storm.x + Math.cos(angle) * r), z: Math.floor(storm.z + Math.sin(angle) * r),
    crater: CRATER_MIN + CRATER_SPREAD * h(SALT.size),
    chunks: makes ? (h(SALT.cluster) < CLUSTER_CHANCE ? 2 + Math.floor(h(SALT.cluster, 1) * (CLUSTER_MAX - 1)) : 1) : 0,
    heading: h(SALT.heading) * Math.PI * 2,
  };
}

/**
 * Pure function. The impacts of a storm that land in (from, to] seconds.
 *
 * @param {object} storm @param {number} from @param {number} to - absolute seconds
 * @returns {object[]} impactOf records, earliest first
 * @example impactsBetween({id: "0,0,1", x: 0, z: 0, start: 0}, 0, 3).length // 2 (about one every 1.5 s)
 */
export function impactsBetween(storm, from, to) {
  const out = [], last = Math.floor(DURATION_S / INTERVAL_S) - 1;
  for (let k = Math.max(0, Math.floor((from - storm.start) / INTERVAL_S) - 1); k <= Math.min(last, Math.floor((to - storm.start) / INTERVAL_S)); k++) {
    const i = impactOf(storm, k);
    if (i.t > from && i.t <= to) out.push(i);
  }
  return out.sort((a, b) => a.t - b.t);
}

/**
 * Pure function. Where a falling meteor is, `left` seconds before it lands: on a straight slanted line down to the impact.
 *
 * @param {{x: number, z: number, heading: number}} impact @param {number} y - the impact height @param {number} left - seconds until it lands (0 .. FALL_S)
 * @returns {number[]} [x, y, z]
 * @example fallPosition({x: 10, z: 20, heading: 0}, 50, 0) // [10, 50, 20]
 */
export function fallPosition(impact, y, left) {
  const away = FALL_FROM * left / FALL_S;
  return [impact.x + 0.5 + Math.cos(impact.heading) * away * 0.5, y + away, impact.z + 0.5 + Math.sin(impact.heading) * away * 0.5];
}

/**
 * Pure function. How a storm stands at a moment: "before" (not yet warned), "warning", "falling" or "over".
 * @example phaseOf({warn: 0, start: 45, end: 225}, 10) // "warning"
 */
export const phaseOf = (storm, t) => t < storm.warn ? "before" : t < storm.start ? "warning" : t <= storm.end ? "falling" : "over";

/**
 * Pure function. A compass word and a distance for a plain warning line.
 *
 * @param {number} dx @param {number} dz - from the player to the storm (blocks; +x east, +z south)
 * @returns {string}
 * @example describeWhere(300, 0) // "about 300 blocks east"
 * @example describeWhere(-100, -100) // "about 140 blocks north-west"
 */
export function describeWhere(dx, dz) {
  const names = ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"], octant = Math.round(Math.atan2(dz, dx) / (Math.PI / 4));
  return `about ${Math.round(Math.hypot(dx, dz) / 10) * 10} blocks ${names[((octant % 8) + 8) % 8]}`;
}
