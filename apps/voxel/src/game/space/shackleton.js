/**
 * The light of the Moon's south pole (worlds.js `shackleton`): over the whole pole face the sun hangs just over the horizon and never climbs, so
 * the rim of Shackleton Crater is lit from the side while its walls and floor, which the sun never reaches, are dark. The Moon's true sun (space/index.js
 * `trueDay`) is far too high there, so the hour of the day on that face is worked out from the grazing height instead; and the sky state a player in
 * the crater sees is darkened by how deep in the shadow the player stands (terrain.js `shadowShare`). No DOM, no three.js (it only calls the methods of the vectors it is given).
 */
import {smoothstep} from "../noise.js";
import {locate} from "./cube.js";

/** Where on the pole face the grazing sun holds: in full within this share of the face's width of the face's middle (Chebyshev distance), fading to the true sun by this share. The face's edge is 0.5. */
const POLE_FULL = 0.25, POLE_FADE = 0.47;
/** How much of the sun and the sky's light is lost at full shadow (0..1): the walls and floor are nearly black; the player's lamp and the ice's glint show. */
const SUN_LOST = 0.97, AMBIENT_LOST = 0.88;
/** The least ambient light of the crater (linear): the home world's light (earthshine) reaches the floor, so a player without a lamp still makes out the walls. */
const EARTHSHINE_SKY = [0.02, 0.026, 0.045], EARTHSHINE_GROUND = [0.01, 0.012, 0.02];

/**
 * Query (pure function of the chart). How far a place is held at the pole's grazing sun, 0..1: 1 near the middle of the pole face, 0 off it.
 *
 * @param {{N: number, shackleton?: {face: number}}} W - a cube world row
 * @param {object} chart - cube.js chart
 * @param {number} x @param {number} z - chart cell
 * @returns {number}
 */
export function poleShare(W, chart, x, z) {
  const S = W?.shackleton;
  if (!S) return 0;
  const c = locate(chart, x, z);
  if (c.face !== S.face) return 0;
  return 1 - smoothstep(W.N * POLE_FULL, W.N * POLE_FADE, Math.max(Math.abs(c.u - W.N / 2), Math.abs(c.v - W.N / 2)));
}

/**
 * Pure function. The height of the sun over the horizon (the up part of its unit direction) held toward the pole's grazing height by a share.
 *
 * @param {number} e - the true sun's height
 * @param {number} share - 0..1 from `poleShare`
 * @param {number} grazing - the pole's sun height (worlds.js `shackleton.sun`)
 * @returns {number}
 *
 * @example poleSun(-0.6, 1, 0.07) // 0.07 (at the pole the sun stands just over the horizon, whatever the true sun does)
 * @example poleSun(-0.6, 0, 0.07) // -0.6 (off the pole face the true sun rules)
 * @example poleSun(0.5, 0.5, 0.1) // 0.3
 */
export const poleSun = (e, share, grazing) => share > 0 ? e + (grazing - e) * share : e;

/**
 * Pure function. The true sun's direction with its height held toward the pole's grazing height by a share (azimuth kept).
 *
 * @param {number[]} sun - unit direction, y up
 * @param {number} share - 0..1 from `poleShare`
 * @param {number} grazing - the pole's sun height (worlds.js `shackleton.sun`)
 * @returns {number[]} unit direction (the argument itself when nothing is held)
 *
 * @example heldSun([0, 0.6, 0.8], 0, 0.07) // [0, 0.6, 0.8]
 * @example heldSun([0, 0.6, 0.8], 1, 0.6) // [0, 0.6, 0.8]
 * @example heldSun([0, 0.6, 0.8], 1, 0).map(v => +v.toFixed(2)) // [0, 0, 1]
 */
export function heldSun(sun, share, grazing) {
  const e = poleSun(sun[1], share, grazing);
  if (e === sun[1]) return sun;
  const k = Math.sqrt(Math.max(0, 1 - e * e)) / (Math.hypot(sun[0], sun[2]) || 1);
  return [sun[0] * k, e, sun[2] * k];
}

/**
 * Pure function (allocates vectors). A sky state with its sunlight and ambient light cut by how deep in permanent shadow the viewer stands.
 *
 * @param {object} sky - a sky state (render.js skyState): `lightStrength`, `lightColor`, `sunColor`, `skyAmb`, `groundAmb`
 * @param {number} share - 0 in the sun .. 1 in the shadow (terrain.js `shadowShare`)
 * @returns {object} a sky state (the argument itself when share is 0)
 *
 * @example // shadowSky(sky, 0) === sky
 * @example // shadowSky(sky, 1).lightStrength is 0.03 of sky.lightStrength
 */
export function shadowSky(sky, share) {
  if (share <= 0) return sky;
  const sun = 1 - SUN_LOST * share, ambient = 1 - AMBIENT_LOST * share;
  return {...sky, lightStrength: sky.lightStrength * sun, lightColor: sky.lightColor.clone().multiplyScalar(sun), sunColor: sky.sunColor.clone().multiplyScalar(sun),
    skyAmb: sky.skyAmb.clone().multiplyScalar(ambient).max(sky.skyAmb.clone().set(...EARTHSHINE_SKY)), groundAmb: sky.groundAmb.clone().multiplyScalar(ambient).max(sky.groundAmb.clone().set(...EARTHSHINE_GROUND))};
}

/** The white light of the sun with no air to redden it (the same as space/sky.js SPACE_LIGHT and SPACE_SUN). */
const BARE_LIGHT = [1.25, 1.22, 1.18], BARE_SUN = [1, 0.97, 0.9];

/**
 * Pure function (allocates vectors). A sky state with the grazing sun's light made white by how far the viewer is held at the pole's sun. The low sun
 * of the pole reads as a sunset to the sky code (orange light, a dusk glow); with no air on the Moon it is white light and no glow.
 *
 * @param {object} sky - a sky state (render.js skyState)
 * @param {number} share - 0..1 from `poleShare`
 * @returns {object} a sky state (the argument itself when share is 0)
 *
 * @example // poleLight(sky, 0) === sky
 * @example // poleLight(sky, 1).dusk is 0 and poleLight(sky, 1).lightColor is white-ish (1.25, 1.22, 1.18)
 */
export function poleLight(sky, share) {
  if (share <= 0) return sky;
  const white = new sky.lightColor.constructor(...BARE_LIGHT), sun = new sky.sunColor.constructor(...BARE_SUN);
  return {...sky, lightColor: sky.lightColor.clone().lerp(white, share), sunColor: sky.sunColor.clone().lerp(sun, share), dusk: sky.dusk * (1 - share),
    day: sky.day + (1 - sky.day) * share, night: sky.night * (1 - share), lightStrength: Math.max(sky.lightStrength, share)};
}
