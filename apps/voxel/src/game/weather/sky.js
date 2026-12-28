/**
 * What the weather does to the light and the air: the sky state (colours of sky, sun and ambient light), the fog distance and the low mist.
 * The state is the renderer's own sky state (`skyState` in render.js) changed, so the terrain fog (which reads the sky colour) follows it.
 */
import * as THREE from "three";
import {overcastSky} from "../landmarks/weather.js";
import {clamp, lerp} from "../noise.js";

/** Cover counts for this share of an overcast sky (a cloudy day is not a grey one), snow and storm tint. */
const COVER_SHARE = 0.7, SNOW_SHARE = 0.9, STORM_DARKEN = 0.38, STORM_LIGHT_LOSS = 0.45;
/** Dust: the sky and light turn this share of the way to a tan, and the sun loses this much. */
const SAND_TAN = [0.78, 0.55, 0.3], SAND_PULL = 0.8, SAND_SUN_LOSS = 0.55;
/** Snow light is a cold white: this share of the grey is replaced by it at full snow. */
const SNOW_WHITE = [0.82, 0.86, 0.92], SNOW_PULL = 0.3;
/** Mist: the grey the horizon is pulled to, and how much of the sun's light it takes away. */
const MIST_GREY = [0.74, 0.78, 0.82], MIST_PULL = 0.6, MIST_SUN_LOSS = 0.55;
/** Fog distance scale (1 = clear, the renderer scales its fog near and far by it): the most each weather pulls it in, and the least it can reach. */
const FOG_PULL = {rain: 0.42, snow: 0.55, blizzard: 0.65, sand: 0.8, fog: 0.72}, FOG_LEAST = 0.16;
/** Mist amount (the renderer's `mist`): its base in clear weather, and what rain, snow and fog add. Mist top (world y) rises from the base to MIST_TOP_FOG with fog. */
export const MIST_BASE = 0.22, MIST_RAIN = 0.25, MIST_SNOW = 0.2, MIST_SEA_TOP = 34, MIST_TOP_FOG = 60;

/**
 * Pure function. A sky state changed for the weather. The input is not changed.
 *
 * @param {object} s - a sky state (render.js `skyState`): linear colours as THREE.Vector3
 * @param {{cover: number, rain: number, snow: number, sand: number, fog: number, charge: number}} w - smoothed weather at the camera, 0..1 each
 * @returns {object} a new sky state
 *
 * @example weatherSky(skyState(0.25), {cover: 0, rain: 0, snow: 0, sand: 0, fog: 0, charge: 0}).zenith.x === skyState(0.25).zenith.x // true
 * @example weatherSky(skyState(0.25), {cover: 1, rain: 1, snow: 0, sand: 0, fog: 0, charge: 1}).zenith.x < skyState(0.25).zenith.x // true
 */
export function weatherSky(s, w) {
  const level = clamp(Math.max(w.cover * COVER_SHARE, w.rain, w.snow * SNOW_SHARE), 0, 1);
  let out = overcastSky(s, level);
  const mixTo = (v, c, t) => { const lum = (v.x + v.y + v.z) / 3 * 1.6; return v.clone().lerp(new THREE.Vector3(c[0] * lum, c[1] * lum, c[2] * lum), t); };
  if (w.charge > 0) out = {...out, zenith: out.zenith.clone().multiplyScalar(1 - STORM_DARKEN * w.charge), horizon: out.horizon.clone().multiplyScalar(1 - STORM_DARKEN * 0.7 * w.charge),
    lightColor: out.lightColor.clone().multiplyScalar(1 - STORM_LIGHT_LOSS * w.charge), skyAmb: out.skyAmb.clone().multiplyScalar(1 - 0.3 * w.charge)};
  if (w.snow > 0) out = {...out, zenith: mixTo(out.zenith, SNOW_WHITE, SNOW_PULL * w.snow), horizon: mixTo(out.horizon, SNOW_WHITE, SNOW_PULL * w.snow), skyAmb: mixTo(out.skyAmb, SNOW_WHITE, SNOW_PULL * w.snow)};
  if (w.sand > 0) {
    const t = SAND_PULL * w.sand;
    out = {...out, zenith: mixTo(out.zenith, SAND_TAN, t), horizon: mixTo(out.horizon, SAND_TAN, t), skyAmb: mixTo(out.skyAmb, SAND_TAN, t), sunColor: out.sunColor.clone().multiplyScalar(1 - SAND_SUN_LOSS * w.sand),
      lightColor: out.lightColor.clone().multiplyScalar(1 - 0.35 * w.sand).multiply(new THREE.Vector3(1.0, 0.86, 0.62).lerp(new THREE.Vector3(1, 1, 1), 1 - w.sand))};
  }
  if (w.fog > 0) out = {...out, horizon: mixTo(out.horizon, MIST_GREY, MIST_PULL * w.fog), sunColor: out.sunColor.clone().multiplyScalar(1 - MIST_SUN_LOSS * w.fog), lightColor: out.lightColor.clone().multiplyScalar(1 - 0.3 * w.fog)};
  return out;
}

/**
 * Pure function. Fog distance scale from the weather: 1 in clear air, down to FOG_LEAST in a whiteout or a dust storm.
 *
 * @param {{rain: number, snow: number, sand: number, fog: number, wind: number}} w
 * @returns {number} 0.16..1
 *
 * @example fogScale({rain: 0, snow: 0, sand: 0, fog: 0, wind: 0}) // 1
 * @example fogScale({rain: 1, snow: 0, sand: 0, fog: 0, wind: 0.5}) // 0.58
 * @example fogScale({rain: 0, snow: 1, sand: 0, fog: 0, wind: 1}) // 0.16 (a blizzard)
 */
export function fogScale(w) {
  const blizzard = w.snow * clamp((w.wind - 0.5) * 2, 0, 1);
  const pull = 1 - (1 - FOG_PULL.rain * w.rain) * (1 - FOG_PULL.snow * w.snow) * (1 - FOG_PULL.blizzard * blizzard) * (1 - FOG_PULL.sand * w.sand) * (1 - FOG_PULL.fog * w.fog);
  return clamp(1 - pull, FOG_LEAST, 1);
}

/**
 * Pure function. The renderer's low mist for the weather: how thick (0..1) and how high its top lies (world y).
 *
 * @param {{rain: number, snow: number, fog: number}} w
 * @returns {{mist: number, top: number}}
 *
 * @example mistFor({rain: 0, snow: 0, fog: 0}).mist // 0.22
 * @example mistFor({rain: 0, snow: 0, fog: 1}) // {mist: 1, top: 60}
 */
export function mistFor(w) {
  return {mist: clamp(MIST_BASE + MIST_RAIN * w.rain + MIST_SNOW * w.snow + (1 - MIST_BASE) * w.fog, 0, 1), top: lerp(MIST_SEA_TOP, MIST_TOP_FOG, w.fog)};
}
