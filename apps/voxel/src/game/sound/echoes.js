/**
 * Slapback: the distinct echoes a loud sound (a gunshot, a blast) throws back from walls, cliffs and houses far enough away to be heard as
 * a separate hit. Read off the listener's ray scan (environment.js): every sideways or upward ray that hit something at least
 * ECHO_MIN_DISTANCE away is a reflecting surface; rays with nearly the same delay are one surface; the strongest few are kept.
 * Nearer surfaces fuse with the sound itself and belong to the room reverb, which the dynamic reverb already does.
 */

/** Blocks (metres) per second. */
export const SPEED_OF_SOUND = 343;
/** Nearest surface heard as its own echo: 9 blocks is a 52 ms round trip; under about 50 ms the ear fuses a reflection with the sound (precedence effect). */
export const ECHO_MIN_DISTANCE = 9;
/** Rays whose round trips differ by less than this (seconds) are the same surface. */
export const ECHO_CLUSTER = 0.02;
/**
 * Echoes kept. Each echo is one more buffer source and filter in the shot's voice; past the strongest three the rest are quieter than the
 * room reverb under them and are not heard apart.
 */
export const ECHO_MAX = 3;
/** Distance (blocks) at which a reflection has fallen to half the strength it has next to the wall: spreading on the way there and back. */
const ECHO_REF = 12;
/** Rays a surface must cover to echo at full strength (a long wall or a hillside fills about a fifth of the 32 rays of a sweep). */
const FULL_RAYS = 6;

/**
 * Pure function. The echoes of the listener's place: delay (s) and level (0..1 against the dry sound) of the strongest surfaces.
 *
 * @param {{dist: Float32Array, esc: Uint8Array, cls: Uint8Array, down: Uint8Array}} rays - one sweep (environment.js `rays`)
 * @param {Float32Array} absorbByClass - absorption of each surface class (materials.js tables)
 * @returns {{delay: number, gain: number}[]} strongest first, at most ECHO_MAX
 * @example
 * // a wall 34 blocks away on 6 sideways rays (stone absorbs 0.1), everything else open sky
 * slapbackEchoes({dist: Float32Array.from({length: 32}, (_, i) => (i < 6 ? 34 : 64)), esc: Uint8Array.from({length: 32}, (_, i) => (i < 6 ? 0 : 1)),
 *   cls: new Uint8Array(32).fill(1), down: new Uint8Array(32)}, Float32Array.of(1, 0.1))
 * // [{delay: 0.198, gain: 0.135}]: 2 * 34 / 343 s, 0.9 * 12 / (12 + 68)
 */
export function slapbackEchoes(rays, absorbByClass) {
  const hits = [];
  for (let i = 0; i < rays.dist.length; i++) {
    if (rays.esc[i] || rays.down[i] || rays.dist[i] < ECHO_MIN_DISTANCE) continue;
    const d = rays.dist[i];
    hits.push({delay: (2 * d) / SPEED_OF_SOUND, gain: (1 - absorbByClass[rays.cls[i]]) * ECHO_REF / (ECHO_REF + 2 * d)});
  }
  hits.sort((a, b) => a.delay - b.delay);
  const surfaces = [];
  for (const h of hits) {
    const s = surfaces[surfaces.length - 1];
    if (s && h.delay - s.first < ECHO_CLUSTER) { s.sum += h.gain; s.n += 1; s.delaySum += h.delay; }
    else surfaces.push({first: h.delay, sum: h.gain, n: 1, delaySum: h.delay});
  }
  return surfaces
    .map(s => ({delay: Math.round((s.delaySum / s.n) * 1000) / 1000, gain: Math.round((s.sum / s.n) * Math.min(1, Math.sqrt(s.n / FULL_RAYS)) * 1000) / 1000}))
    .sort((a, b) => b.gain - a.gain)
    .slice(0, ECHO_MAX);
}
