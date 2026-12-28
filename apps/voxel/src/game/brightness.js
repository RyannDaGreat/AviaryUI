/**
 * The Minimum light setting (Settings, Picture; saved as `minLight`, default 1): how dark the darkest places are. It is separate from Brightness (which multiplies
 * all light). Final light = brightness * max(light, floor): the floor is the normal least light (render.js uAmbient) times this number, so 0 is pitch black
 * where there is no light at all, 1 is the look the game always had, and light from the sun, moon, torches, lamps and glowing blocks is never changed by it.
 * Every "least light" of an entity (people, props, avatars, water creatures, drops) is scaled by it too (minLightScale).
 */

const LUMA = [0.2126, 0.7152, 0.0722];
const luma = c => c[0] * LUMA[0] + c[1] * LUMA[1] + c[2] * LUMA[2];

/**
 * Pure function. The same sum as `ambientFloor` in shaders/lighting.js (keep the two equal): the least light, scaled by `minLight`, added where the
 * light is dimmer than it, by brightness not per channel. Identity where the light is at least as bright as the floor.
 *
 * @param {number[]} light - linear rgb
 * @param {number[]} ambient - linear rgb of the normal least light (render.js uAmbient)
 * @param {number} minLight - Settings Minimum light (1 normal)
 * @returns {number[]} linear rgb
 *
 * @example floorLight([0, 0, 0], [0.05, 0.05, 0.05], 1) // [0.05, 0.05, 0.05]
 * @example floorLight([0, 0, 0], [0.05, 0.05, 0.05], 0) // [0, 0, 0]
 * @example floorLight([0.5, 0.4, 0.3], [0.05, 0.05, 0.05], 0.5) // [0.5, 0.4, 0.3] (lit: unchanged)
 */
export function floorLight(light, ambient, minLight) {
  const floor = luma(ambient) * minLight;
  // the 1e-6 guards 0 / 0 at minLight 0, where the floor added is 0 anyway
  const missing = Math.min(Math.max(1 - luma(light) / Math.max(floor, 1e-6), 0), 1);
  return light.map((v, i) => v + ambient[i] * minLight * missing);
}

let currentMinLight = 1;
/** Command. Sets the Minimum light the entity lights read (the game does it each frame from the setting). */
export function setMinLight(v) { currentMinLight = v; }
/**
 * Query (reads the last setMinLight). The share of an entity's usual least light that is kept.
 *
 * @example minLightScale() // 1 (the default)
 */
export const minLightScale = () => currentMinLight;
