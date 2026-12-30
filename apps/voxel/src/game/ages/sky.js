/**
 * Sky of an Age: the ordinary sky state of render.js pulled toward the Age's colours (catalog `look`). Main thread only (it builds
 * three.js vectors). The renderer takes the result through `render({sky})`.
 */
import * as THREE from "three";
import {skyState} from "../render.js";
import {bodiesShare} from "./skyflags.js";

/** Gamma that turns screen colours into linear light (as render.js does). */
const GAMMA = 2.2;
/** The default tilt of the sun's path in render.js; an Age with another tilt gets its own sun direction and light direction. */
const DEFAULT_TILT = 0.5;
/** The light never lies below this sine of elevation (as in render.js). */
const MIN_LIGHT_ELEVATION = 0.16;
/** Share of the Age's horizon colour in the ambient sky light (the rest is its zenith colour). */
const AMBIENT_HORIZON_SHARE = 0.5;
/** Ambient light is dimmer than the sky colour it comes from. */
const AMBIENT_SCALE = 0.85;

/** Pure function. Screen colour to a linear-light vector. @example linearVec([1, 0.5, 0]).x // 1 */
const linearVec = c => new THREE.Vector3(...c.map(v => v ** GAMMA));
/** Pure function. Screen colour to a plain vector. */
const plainVec = c => new THREE.Vector3(...c);

/**
 * Pure function of its arguments (reads the memoised base sky). The sky state for an Age at a time of day.
 *
 * @param {object} look - catalog look: zenith, horizon, mix, light, sunTilt; `dayCycle: true` when the Age's own clock runs through the night (its colours are the daytime ones, so they are pulled in only by day: dusk and night keep the ordinary sky)
 * @param {number} t - time of day 0..1
 * @returns {object} a state like `skyState(t)`
 * @example ageSky({zenith: [0.36, 0.56, 0.86], horizon: [0.78, 0.84, 0.9], mix: 0.85, light: [1, 1, 1], sunTilt: 0.5, dayCycle: true}, 0.75).skyAmb.x // 0.174 (midnight is dark; with dayCycle off it is about 0.44)
 */
export function ageSky(look, t) {
  const base = skyState(t), s = {...base};
  s.bodies = bodiesShare(look); // 0 under a roof: no sun, moon or stars (skyflags.js)
  const mix = look.dayCycle ? look.mix * base.day : look.mix;
  s.zenith = base.zenith.clone().lerp(linearVec(look.zenith), mix);
  s.horizon = base.horizon.clone().lerp(linearVec(look.horizon), mix);
  const ambient = plainVec(look.zenith).lerp(plainVec(look.horizon), AMBIENT_HORIZON_SHARE).multiplyScalar(AMBIENT_SCALE);
  s.skyAmb = base.skyAmb.clone().lerp(ambient, mix);
  s.lightColor = base.lightColor.clone().multiply(plainVec(look.light));
  s.sunColor = base.sunColor.clone().multiply(plainVec(look.light));
  if (look.sunTilt !== DEFAULT_TILT) {
    const a = t * Math.PI * 2, sun = new THREE.Vector3(Math.cos(a), Math.sin(a), look.sunTilt).normalize();
    s.sun = sun;
    const light = sun.y > -0.03 ? sun.clone() : sun.clone().negate();
    if (light.y < MIN_LIGHT_ELEVATION) { const flat = Math.hypot(light.x, light.z) || 1, k = Math.sqrt(1 - MIN_LIGHT_ELEVATION ** 2) / flat; light.set(light.x * k, MIN_LIGHT_ELEVATION, light.z * k); }
    s.lightDir = light;
  }
  return s;
}
