/**
 * How a performance sounds from where the listener stands: the gain by distance, the pan by the listener's yaw, and how far the ambient music ducks. All pure; the Web Audio nodes
 * that use the numbers are in performers/audio.js.
 *
 * The song is a point source at the stage. Its gain follows the inverse-distance law of the Web Audio "inverse" model, gain = ref / (ref + rolloff * (d - ref)) for d past `ref`
 * (1 at the reference distance and closer), made to reach exactly 0 at the audible radius by a smooth fade over its last quarter, so the stream can be disconnected without a click.
 */
import {panFor} from "../audio.js";

/** Blocks: at and inside this distance the song is at full level (a singer is heard at its own level within a few steps; a gnome is 1.25 blocks tall). */
export const REF_DISTANCE = 3;
/**
 * The level (a share of the full level) below which the song is not heard: 0.01 is 40 dB down. A voice at about 70 dB at the reference distance falls to the 30 dB of a quiet village
 * (wind, birds, a distant hammer) 40 dB lower; the music level is whatever the player set on the music bus, so the threshold is relative to it.
 */
export const FLOOR_GAIN = 0.01;
/**
 * Blocks: the audible radius, the distance where the gain meets FLOOR_GAIN. It is 64 because the creature manager simulates gnomes within 72 blocks (alive/near.js, mobs.js): a performer
 * that is dropped past that distance must already be silent, and 8 blocks of margin leave room for the fade.
 */
export const AUDIBLE_RADIUS = 64;
/** Share of the radius where the smooth fade to zero begins (the last quarter). */
export const EDGE_FROM = 0.75;
/** The ambient music's level at full duck (right at the stage), the level it ducks to in music/engine.js for a stinger being 0.4; and the gain at which the duck is full. */
export const DUCK_FLOOR = 0.35, GAIN_FULL_DUCK = 0.25;

/**
 * Pure function. The rolloff factor that makes the inverse-distance gain equal `floor` at `radius`: solves ref / (ref + rolloff * (radius - ref)) = floor.
 *
 * @param {number} ref - reference distance @param {number} floor - gain at the radius @param {number} radius
 * @returns {number}
 * @example rolloffFor(3, 0.01, 64).toFixed(3) // "4.869"
 * @example rolloffFor(1, 0.5, 2) // 1 (the plain inverse law: half the level at twice the distance)
 */
export const rolloffFor = (ref, floor, radius) => (ref / floor - ref) / (radius - ref);

/** The rolloff factor of the performances (see rolloffFor): about 4.9, steeper than the open-air inverse law of 1 because houses, hedges and the village's own noise soak up a voice. */
export const ROLLOFF = rolloffFor(REF_DISTANCE, FLOOR_GAIN, AUDIBLE_RADIUS);

/** Pure function. Smooth step from 0 to 1 as x goes from a to b. @example smooth(0, 2, 1) // 0.5 */
const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/**
 * Pure function. The gain (0..1) of a performance heard from a distance.
 *
 * @param {number} distance - blocks from the stage to the listener's ears (3D)
 * @returns {number} 1 inside REF_DISTANCE, FLOOR_GAIN at (nearly) the radius, 0 from the radius on
 *
 * @example gainAt(0) // 1
 * @example gainAt(3) // 1
 * @example gainAt(6).toFixed(3) // "0.170" (3 blocks past the reference: 3 / (3 + 4.87 * 3))
 * @example gainAt(30).toFixed(3) // "0.022"
 * @example gainAt(64) // 0 (the audible radius)
 * @example gainAt(500) // 0
 */
export function gainAt(distance) {
  if (distance >= AUDIBLE_RADIUS) return 0;
  const inverse = REF_DISTANCE / (REF_DISTANCE + ROLLOFF * (Math.max(distance, REF_DISTANCE) - REF_DISTANCE));
  return inverse * (1 - smooth(EDGE_FROM * AUDIBLE_RADIUS, AUDIBLE_RADIUS, distance));
}

/**
 * Pure function. Whether a performance can be heard from a distance (its gain is at or above the threshold of hearing).
 *
 * @example audible(10) // true
 * @example audible(60) // false (the fade has taken it under 0.01 before the radius)
 */
export const audible = distance => gainAt(distance) >= FLOOR_GAIN;

/**
 * Pure function. The stereo pan (-1 left .. 1 right) of the stage for a listener, by the shared positional rule of audio.js (a source straight ahead is centred, one close to the
 * listener's ears fades to the centre).
 *
 * @param {number[]} stage - [x, z] @param {{x: number, z: number, yaw: number}} listener - yaw 0 looks to -z
 * @returns {number}
 * @example panOf([10, 0], {x: 0, z: 0, yaw: 0}) // 0.85 (to the right: yaw 0 looks to -z, so +x is right)
 * @example panOf([0, -10], {x: 0, z: 0, yaw: 0}) // 0 (straight ahead)
 */
export const panOf = (stage, listener) => panFor(stage[0] - listener.x, stage[1] - listener.z, listener.yaw);

/**
 * Pure function. The left and right gains of an equal-power pan (the total power stays 1 wherever the song is: left^2 + right^2 = 1; a centred song is 0.707 on each side). This is the law
 * of a Web Audio StereoPannerNode; it is here so the numbers can be tested.
 *
 * @param {number} pan - -1 left .. 1 right
 * @returns {{left: number, right: number}}
 * @example equalPower(0) // {left: 0.7071, right: 0.7071} (rounded)
 * @example equalPower(-1).right // 0 (hard left)
 */
export function equalPower(pan) {
  const angle = (Math.min(1, Math.max(-1, pan)) + 1) * Math.PI / 4;
  return {left: Math.cos(angle), right: Math.sin(angle)};
}

/**
 * Pure function. The level the ambient music is lowered to while a performance is heard (1 = not lowered): the performance's share of the full duck, so the two do not fight. It is the
 * loudest of the performances that counts.
 *
 * @param {number[]} gains - the gain of each performance now (gainAt)
 * @returns {number} between DUCK_FLOOR and 1
 *
 * @example duckLevel([]) // 1
 * @example duckLevel([1]) // 0.35 (standing at the stage)
 * @example duckLevel([gainAt(10)]).toFixed(3) // "0.790"
 * @example duckLevel([0, 0]) // 1
 */
export const duckLevel = gains => 1 - (1 - DUCK_FLOOR) * Math.min(1, Math.max(0, ...gains) / GAIN_FULL_DUCK);
