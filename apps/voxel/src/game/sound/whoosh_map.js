/**
 * Whoosh, the pure half: what a fast listener hears from the blocks that pass close by, reduced to a few numbers per ear.
 *
 * The physics (sources: windytan.com "Passing planes and other whoosh sounds", 2025; AudioTechnology "Comb filtering 2"; cyclist and motorcycle
 * wind-noise measurements, about 12 to 17 dB louder per doubling of speed):
 * - A block makes almost no sound itself. The listener's own noise (wind at the ears, the car) bounces off a near surface and comes back late by
 *   2 d / c. Direct plus late copy is a comb filter with notches at (n + 1/2) c / (2 d); as d changes the notches slide: the "shhhOOOsh".
 * - The echo grows as a surface comes near (energy about 1 / d^2) and covers more of the view; it lasts about (size + 2 d) / speed, because a
 *   surface reflects to the ear from about d before to d after the closest point.
 * - A block reflects only sound with a wavelength about its size or shorter (1 block: above about 340 Hz); a long wall reflects the bass too.
 * - Each ear hears its own side.
 *
 * What this file does with it (cheap): a ring of rays at right angles to the motion, cast every SUBSTEP blocks of the path; each hit counts
 * (R_REF / r)^2 to the ear on its side. The counts are averaged along the path over a length that grows with the distance (SPREAD * d): that is
 * the reflection's own spread along the track, and it is also why a row of blocks gives a steady coloured rush and not a rattle. whoosh.js turns
 * the numbers into one fixed audio graph per ear (noise, comb, filters, gain). No Web Audio and no THREE here: runs in node.
 *
 * Every constant below is a judgment made by the whoosh1 agent from the physics above: none is approved by the owner.
 */
import {castRay} from "./rays.js";

/** Speed of sound in blocks (metres) per second. */
export const SOUND_SPEED = 343;
/**
 * Speeds (blocks per second) where the whoosh starts and where it has faded fully in: silent while walking (4.4) or sprinting (6.6, player.js
 * PLAYER), full from flying speed (11).
 */
export const SPEED_SILENT = 7, SPEED_AUDIBLE = 11;
/** Reference speed: a coaster car's top speed (rails/ridesound_map.js TOP_SPEED). The whoosh's speed loudness is 1 near it. */
export const SPEED_REF = 52;
/**
 * Growth of the loudness with speed: amplitude ~ speed^1.5, 9 dB per doubling. Bare-ear wind noise on a bicycle was measured at about 6 to 14 dB
 * per doubling (a helmet at motorcycle speed gives 15 to 17); 9 keeps flying (11 and 22 blocks per second) audible under a coaster at full speed.
 */
export const SPEED_EXPONENT = 1.5;
/**
 * Most the speed loudness may grow (x 4 = +12 dB over the reference speed; it was x 2, raised 6 dB when the owner asked for a higher cap). Below
 * the reference speed the loudness keeps SPEED_EXPONENT, above it the curve bends over to this ceiling (a spectator flying at 200 blocks per
 * second would otherwise be 18 dB louder than a coaster). Not a hard limit: the game's limiter and soft clipper keep the mix from clipping.
 */
export const SPEED_LEVEL_CEILING = 4;
/** Rays in the ring around the direction of motion. 12 rays are 30 degrees apart: a 1-block face is always met within about 2 blocks. */
export const RING_RAYS = 12;
/**
 * Tilts of the rays toward the motion (radians), taken in turn round the ring: straight out, 45 degrees ahead, 45 degrees behind. A tilted ray
 * meets a surface d away about d before (or after) the closest point, at 1.4 d: the echo comes in from ahead, longer and weaker, peaks alongside
 * and goes off behind, which is the rise and fall of the comb's notches (the "pitch" of the whoosh) and makes the swell symmetric.
 */
export const TILTS = [0, Math.PI / 4, -Math.PI / 4];
/** Golden angle in radians: the ring turns by this at every substep, so a thin post at 3 to 8 blocks is met on average, not by luck. */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
/** Farthest a ray looks (blocks). Past 8 blocks an echo carries under 2 percent of the energy of one at 1 block (1 / r^2): not heard over the direct noise. */
export const REACH = 8;
/** Path length between two ring casts (blocks): half a block, so a row of 1-block posts is sampled twice per post (no aliasing of the row). */
export const SUBSTEP = 0.5;
/** Nearest a face can be to the ear (blocks): the player's half width; caps 1 / r^2, which has no limit at r = 0. */
export const R_MIN = 0.3;
/** Distance (blocks) at which a full side counts 1. */
export const R_REF = 1;
/** Echo spread along the track as a multiple of the distance, and its least length (blocks): averaging over less than a block lets a 1-block row through as a rattle. */
export const SPREAD = 2, SPREAD_MIN = 1;
/**
 * Least time (s) the echo average spans, whatever the speed: posts every 2 blocks passed at 40 blocks per second pulse 20 times a second, the
 * bottom of the band the ear hears as rattle; averaging over 0.05 s takes 20 Hz down 16 dB and leaves a slow rhythm (5 per second) at half depth.
 */
export const ROUGH_TIME = 0.05;
/**
 * Echo energy at which the whoosh is at half its full level. The gain follows the echo's amplitude, the square root of its energy: s / (s + 1)
 * with s = sqrt(e / E_HALF), which levels off at 1 because a surface cannot send back more than the listener's own noise (energy conservation).
 * An echo whose energy falls as 1 / r^2 then has an amplitude falling as 1 / r. (The first version took the energy itself as the amplitude,
 * an amplitude falling as 1 / r^2: a surface 3 blocks away came out 19 dB fainter than it is, and a coaster's posts and rock walls, mostly 2 to
 * 5 blocks off, went unheard under the ride's wind.)
 */
export const E_HALF = 1;
/** Highpass of the echo (Hz): a single block (c / 1 block) and a long wall (it reflects the bass). The ring's coverage blends between them. */
export const HIGHPASS_BLOCK = 343, HIGHPASS_WALL = 90;
/** Lowpass of the wind noise (Hz) at rest and at SPEED_REF: the same span as the coaster's own wind layer (ridesound_map.js), brighter with speed. */
export const COLOUR_REST = 250, COLOUR_REF = 3200;
/** Level of one ear's whoosh at full echo and SPEED_REF, before the Whoosh setting (calibrated by tests/whoosh.mjs and the offline render: see the report). */
export const WHOOSH_GAIN = 0.07;
/**
 * A step longer than this (blocks) in one game step is a teleport, a respawn or a new world, not motion. No motion of the game covers it: the
 * game's longest step is MAX_CATCH_UP 0.5 s (game.js) and the fastest movers are a coaster (52) and a fall (55 blocks per second): under 28 blocks.
 */
export const TELEPORT_STEP = 64;
/** Time constant (s) of the speed estimate: smooths the jitter of frame times. */
export const SPEED_TAU = 0.1;
/**
 * The pass swell (the rush, whoosh.js) follows the CHANGE of an ear's echo more than the echo itself: a tunnel or a long wall is near all the
 * time and must not become one long loud noise, while a post, a support, a tunnel mouth or an opening going by is a swell. PASS_SLOW_TAU (s):
 * time constant of the slow follower of the echo gain; a pass (tens to a few hundred ms) is over before the follower catches up, a tunnel is
 * not. PASS_STEADY: share of the steady echo the rush keeps (0.01 = 40 dB under a full pass, about 20 dB after whoosh.js RUSH_CURVE), so a
 * tunnel or a long wall is a soft air and not a loud hiss (0.35 was judged one long bright hiss beside walls). Invented values,
 * not approved by the owner.
 */
export const PASS_SLOW_TAU = 0.25, PASS_STEADY = 0.01;

/**
 * Pure function. One step of an exponential follower toward x over dt seconds with time constant tau.
 *
 * @param {number} slow - the follower's value
 * @param {number} x - the target
 * @param {number} dt - seconds (>= 0; a long gap lands on x)
 * @param {number} tau - seconds
 * @returns {number}
 * @example follow(0, 1, 0.5, 0.5) // about 0.632 (one time constant)
 * @example follow(0.2, 0.2, 0.016, 0.5) // 0.2 (steady: stays)
 */
export const follow = (slow, x, dt, tau) => slow + (x - slow) * (1 - Math.exp(-dt / tau));

/**
 * Pure function. The pass level of an ear: how far its echo gain is from its slow follower (a change: a surface arriving or leaving), plus
 * PASS_STEADY of the gain itself.
 *
 * @param {number} gain - this frame's echo gain (earParams gain)
 * @param {number} slow - its slow follower (follow, PASS_SLOW_TAU)
 * @returns {number} same units as gain
 * @example passLevel(0.03, 0.003) // about 0.027 (a post arriving: nearly the whole gain, plus the steady share)
 * @example passLevel(0.03, 0.03) // about 0.0003 (a steady tunnel wall: 40 dB under the pass)
 * @example passLevel(0, 0) // 0 (open sky)
 */
export const passLevel = (gain, slow) => Math.abs(gain - slow) + PASS_STEADY * gain;

/** Pure function. Smooth 0..1 step. @example smooth01(0, 10, 5) // 0.5 */
const smooth01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** One ear's running echo: e = energy, ed = energy x distance (for the mean distance), k = coverage 0..1. */
const EMPTY_SIDE = Object.freeze({e: 0, ed: 0, k: 0});

/**
 * Pure function. A fresh tracker: nothing heard yet.
 *
 * @returns {{ear: number[]|null, speed: number, phase: number, turn: number, L: object, R: object}}
 * @example newTracker().speed // 0
 */
export const newTracker = () => ({ear: null, speed: 0, phase: 0, turn: 0, L: EMPTY_SIDE, R: EMPTY_SIDE});

/**
 * Pure function. How loud the whoosh is for a speed, before any echo: 0 up to SPEED_SILENT, 9 dB per doubling (amplitude ~ speed^1.5) up to
 * about SPEED_REF, bending over to SPEED_LEVEL_CEILING above it.
 *
 * @param {number} speed - blocks per second
 * @returns {number} amplitude share, about 1 near SPEED_REF
 * @example speedLevel(6.6) // 0 (sprinting)
 * @example speedLevel(26) // about 0.35 (half the coaster's top speed: 9 dB down)
 * @example speedLevel(52) // about 0.97
 * @example speedLevel(500) // about 4 (bends over to SPEED_LEVEL_CEILING)
 */
export function speedLevel(speed) {
  const x = (speed / SPEED_REF) ** SPEED_EXPONENT;
  return smooth01(SPEED_SILENT, SPEED_AUDIBLE, speed) * x / Math.sqrt(1 + (x / SPEED_LEVEL_CEILING) ** 2);
}

/**
 * Pure function. n unit vectors at right angles to the unit vector u, evenly round it, turned by `phase` radians.
 *
 * @param {number} ux @param {number} uy @param {number} uz - direction of motion (unit)
 * @param {number} n
 * @param {number} phase
 * @returns {Float64Array} 3n numbers, (x, y, z) per ray
 * @example ringDirections(0, 0, -1, 4, 0) // [1,0,0, 0,-1,0, -1,0,0, 0,1,0] (moving north: right, down, left, up; up to rounding)
 */
export function ringDirections(ux, uy, uz, n, phase) {
  // a: a unit vector at right angles to u (horizontal unless u is vertical), b = u x a
  const h = Math.hypot(ux, uz);
  const [ax, ay, az] = h > 1e-6 ? [-uz / h, 0, ux / h] : [1, 0, 0];
  const bx = uy * az - uz * ay, by = uz * ax - ux * az, bz = ux * ay - uy * ax;
  const out = new Float64Array(3 * n);
  for (let i = 0; i < n; i++) {
    const t = phase + (2 * Math.PI * i) / n, c = Math.cos(t), s = Math.sin(t);
    out[3 * i] = c * ax + s * bx; out[3 * i + 1] = c * ay + s * by; out[3 * i + 2] = c * az + s * bz;
  }
  return out;
}

/**
 * Pure function. The share of a direction that the right ear hears (the left hears the rest): 1 straight to the right, 0.5 up or down or ahead.
 * Same axes as audio.js panFor: the listener looks along (-sin yaw, -cos yaw), +x is on the right at yaw 0.
 *
 * @param {number} dx @param {number} dz - direction (any length up to 1)
 * @param {number} yaw
 * @returns {number} 0..1
 * @example rightShare(1, 0, 0) // 1
 * @example rightShare(-1, 0, 0) // 0
 * @example rightShare(0, -1, 0) // 0.5 (ahead)
 */
export const rightShare = (dx, dz, yaw) => (1 + dx * Math.cos(yaw) - dz * Math.sin(yaw)) / 2;

/**
 * Query (reads blocks). One cast of the ring from a point: the echo energy, energy x distance and coverage it gives each ear, and how many
 * cells the rays read.
 *
 * @param {(x: number, y: number, z: number) => number} getBlock - block id, -1 unloaded
 * @param {Uint8Array} solid - 1 per block id that reflects (materials.js tables.solid)
 * @param {number[]} p - [x, y, z] the ear
 * @param {number[]} u - [x, y, z] unit direction of motion
 * @param {number} yaw - listener yaw
 * @param {number} phase - ring turn (radians)
 * @param {number} [turn=0] - which of the TILTS the first ray takes (the cast count: every ray tries every tilt in turn)
 * @returns {{L: {e, ed, k}, R: {e, ed, k}, lookups: number}}
 * @example probeRing(() => 0, solid, [0.5, 70.5, 0.5], [0, 0, -1], 0, 0).L.e // 0 (open sky)
 * @example probeRing(wallAtXminus1, solid, [0.5, 70.5, 0.5], [0, 0, -1], 0, 0).L.e // about 1.26 (wall 0.5 block away on the left: the rays to the left hit it; R.e about 0.08)
 */
export function probeRing(getBlock, solid, p, u, yaw, phase, turn = 0) {
  const dirs = ringDirections(u[0], u[1], u[2], RING_RAYS, phase), share = 2 / RING_RAYS, hit = {id: 0, axis: 0};
  let lookups = 0;
  const L = {e: 0, ed: 0, k: 0}, R = {e: 0, ed: 0, k: 0};
  const counting = (x, y, z) => { lookups++; return getBlock(x, y, z); };
  for (let i = 0; i < RING_RAYS; i++) {
    const tilt = TILTS[(i + turn) % TILTS.length], c = Math.cos(tilt), s = Math.sin(tilt);
    const dx = c * dirs[3 * i] + s * u[0], dy = c * dirs[3 * i + 1] + s * u[1], dz = c * dirs[3 * i + 2] + s * u[2];
    const r = castRay(counting, solid, null, p[0], p[1], p[2], dx, dy, dz, REACH, hit);
    if (r >= REACH) continue;
    const e = share * (R_REF / Math.max(r, R_MIN)) ** 2, wr = rightShare(dirs[3 * i], dirs[3 * i + 2], yaw), wl = 1 - wr; // the side is the ray's place round the ring, whatever its tilt
    L.e += wl * e; L.ed += wl * e * r; L.k += wl * share;
    R.e += wr * e; R.ed += wr * e * r; R.k += wr * share;
  }
  return {L, R, lookups};
}

/**
 * Pure function. The mean distance (blocks) of an ear's echo, REACH when there is none.
 *
 * @param {{e: number, ed: number}} side
 * @returns {number}
 * @example sideDistance({e: 2, ed: 3}) // 1.5
 * @example sideDistance({e: 0, ed: 0}) // 8
 */
export const sideDistance = side => (side.e > 1e-9 ? side.ed / side.e : REACH);

/**
 * Pure function. One step of an ear's running echo toward a new cast, after `dx` blocks of path: an exponential average over the echo's spread
 * along the track (SPREAD x the distance, at least SPREAD_MIN).
 *
 * @param {{e, ed, k}} side - running
 * @param {{e, ed, k}} cast - this cast
 * @param {number} dx - blocks of path since the last cast
 * @param {number} speed - blocks per second (sets the ROUGH_TIME floor of the spread)
 * @returns {{e, ed, k}}
 * @example smoothSide({e: 0, ed: 0, k: 0}, {e: 1, ed: 1, k: 0.5}, 0.5, 20).e // about 0.22 (averaged over 2 blocks: 0.5 block in)
 */
export function smoothSide(side, cast, dx, speed) {
  const near = Math.min(sideDistance(side), sideDistance(cast)); // the nearer surface sets the spread: an opening drops off as fast as a near wall rose
  const a = 1 - Math.exp(-dx / Math.max(SPREAD_MIN, SPREAD * near, speed * ROUGH_TIME));
  return {e: side.e + (cast.e - side.e) * a, ed: side.ed + (cast.ed - side.ed) * a, k: side.k + (cast.k - side.k) * a};
}

/**
 * Query (reads blocks). Moves the tracker to the ear's new place: estimates the speed, casts the ring every SUBSTEP blocks along the path
 * walked since the last step (so a slow frame misses no post) and averages the echoes. Below SPEED_SILENT it casts nothing (0 look-ups) and
 * forgets the echoes; a teleport (TELEPORT_STEP) starts it afresh.
 *
 * @param {object} track - from newTracker or the last advance
 * @param {(x, y, z) => number} getBlock
 * @param {Uint8Array} solid
 * @param {number[]} ear - [x, y, z]
 * @param {number} yaw
 * @param {number} dt - seconds of game time since the last step (> 0)
 * @returns {{track: object, lookups: number, casts: number}}
 * @example advance(newTracker(), () => 0, solid, [0, 70, 0], 0, 1 / 60).track.speed // 0 (first step: no speed yet)
 */
export function advance(track, getBlock, solid, ear, yaw, dt) {
  if (!(dt > 0) || !track.ear) return {track: {...newTracker(), ear: [...ear]}, lookups: 0, casts: 0};
  const sx = ear[0] - track.ear[0], sy = ear[1] - track.ear[1], sz = ear[2] - track.ear[2], step = Math.hypot(sx, sy, sz);
  if (step > TELEPORT_STEP) return {track: {...newTracker(), ear: [...ear]}, lookups: 0, casts: 0};
  const speed = track.speed + (step / dt - track.speed) * (1 - Math.exp(-dt / SPEED_TAU));
  if (speed < SPEED_SILENT || step < 1e-9) return {track: {...newTracker(), ear: [...ear], speed}, lookups: 0, casts: 0};
  const n = Math.ceil(step / SUBSTEP), dx = step / n, u = [sx / step, sy / step, sz / step];
  let {L, R, phase, turn} = track, lookups = 0;
  for (let i = 1; i <= n; i++) {
    const f = i / n, p = [track.ear[0] + sx * f, track.ear[1] + sy * f, track.ear[2] + sz * f];
    phase = (phase + GOLDEN_ANGLE) % (2 * Math.PI); turn = (turn + 1) % TILTS.length;
    const cast = probeRing(getBlock, solid, p, u, yaw, phase, turn);
    L = smoothSide(L, cast.L, dx, speed); R = smoothSide(R, cast.R, dx, speed); lookups += cast.lookups;
  }
  return {track: {ear: [...ear], speed, phase, turn, L, R}, lookups, casts: n};
}

/**
 * Pure function. The audio parameters of one ear from its running echo and the speed.
 *
 * @param {{e, ed, k}} side
 * @param {number} speed - blocks per second
 * @returns {{gain: number, delay: number, highpass: number}} gain before the Whoosh setting; delay in seconds (2 d / c); highpass in Hz
 * @example earParams({e: 0, ed: 0, k: 0}, 30).gain // 0 (open sky: no echo, no whoosh)
 * @example earParams({e: 1, ed: 1, k: 1}, 52) // {gain: about 0.034, delay: about 0.0058, highpass: 90} (a wall 1 block away at top speed)
 */
export function earParams(side, speed) {
  const s = Math.sqrt(side.e / E_HALF), k = Math.min(1, side.k); // s: the echo's amplitude (E_HALF); k can pass 1 by rounding of the shares; coverage is a share
  return {
    gain: WHOOSH_GAIN * speedLevel(speed) * s / (s + 1),
    delay: (2 * sideDistance(side)) / SOUND_SPEED,
    highpass: HIGHPASS_WALL * (HIGHPASS_BLOCK / HIGHPASS_WALL) ** (1 - k),
  };
}

/**
 * Pure function. Everything the audio graph needs for one frame.
 *
 * @param {object} track - from advance
 * @returns {{L: object, R: object, colour: number, speed: number}} colour: lowpass of the wind noise in Hz
 * @example whooshParams(newTracker()).L.gain // 0
 */
export function whooshParams(track) {
  const x = track.speed / SPEED_REF;
  return {L: earParams(track.L, track.speed), R: earParams(track.R, track.speed), colour: COLOUR_REST + (COLOUR_REF - COLOUR_REST) * x, speed: track.speed};
}
