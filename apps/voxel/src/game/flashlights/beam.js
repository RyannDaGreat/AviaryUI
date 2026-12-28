/**
 * The maths of a directional light (a spot): the cone, the falloff, the range that follows from the power, and the cut where a wall stops the beam.
 * The shader (shaders/lighting.js `spotLight`) does the same sum per pixel; `spotIrradiance` below is the same sum in JS, so the tests and the CPU
 * lit things (not the shader's) read one definition. Nothing here knows the game: the runtime (index.js) feeds it.
 *
 * The model, in one paragraph. A spot has a peak intensity I = SPOT_GAIN * power / solidAngle(cone): the same power in a narrower cone is brighter.
 * The light that lands at distance d along the axis is I / (d^2 + SOFT^2), times the cone term (a smooth step between the outer and inner angle,
 * so the edge is soft), times a window that reaches exactly 0 at the range, times a soft shoulder so a tight beam does not burn white, times the
 * cosine of the surface to the light (a floor facing the beam is lit, a wall behind it is not), times a cut where the beam hit a wall. The RANGE is
 * not chosen: it is the distance at which the light falls below what the eye can see in a dark cave (EMIN), so a stronger or tighter beam reaches farther.
 */

/** Scale from power over solid angle to the light the shader adds (calibrated by eye in a dark tunnel: a 14 degree beam of power 1 lights a wall 10 blocks away fully and one 30 blocks away as a dim but clear patch). */
export const SPOT_GAIN = 18;
/** Blocks. The distance term is I / (d^2 + SOFT^2): without it the light would grow without bound at the lamp (1 / 0). Not a cap on the beam. */
export const SPOT_SOFT = 3;
/** The least light (linear, 0..1 of a white wall) worth drawing: below it a dark cave looks the same. The range of a spot is where it falls to this (spotRange). */
export const EMIN = 0.015;
/** The soft shoulder: light L becomes L / (1 + L * SPOT_ROLL), so a very bright hot spot rolls off to white instead of clipping. SEMANTIC BINDING: spot-shoulder (shaders/lighting.js SPOT_ROLL). */
export const SPOT_ROLL = 0.4;
/** Blocks past the hit point over which the beam fades out: the surface that was hit is lit, the air and rock behind it is not. */
export const SPOT_SLACK = 1.5;

/** Pure function. Radians of degrees. @example rad(180) // 3.141592653589793 */
export const rad = deg => deg * Math.PI / 180;

/**
 * Pure function. The solid angle (steradians) of a cone of a given half angle: 2 pi (1 - cos a). A half angle of 180 degrees is the whole sphere, 4 pi.
 *
 * @param {number} halfAngleDeg
 * @returns {number}
 *
 * @example solidAngle(180) // 12.566370614359172 (4 pi)
 * @example solidAngle(90).toFixed(3) // "6.283" (a hemisphere)
 * @example solidAngle(14).toFixed(3) // "0.187" (a narrow flashlight beam)
 */
export const solidAngle = halfAngleDeg => 2 * Math.PI * (1 - Math.cos(rad(halfAngleDeg)));

/**
 * Pure function. The half angle that stands for a soft cone when its power is shared out: the cone between the inner and outer angle averaged in cosine.
 *
 * @param {number} innerDeg - full strength inside this angle
 * @param {number} outerDeg - nothing outside this angle
 * @returns {number} degrees
 *
 * @example effectiveAngle(0, 180) // 90
 * @example effectiveAngle(6, 14).toFixed(2) // "10.76"
 */
export const effectiveAngle = (innerDeg, outerDeg) => Math.acos((Math.cos(rad(innerDeg)) + Math.cos(rad(outerDeg))) / 2) * 180 / Math.PI;

/**
 * Pure function. The peak intensity of a spot (the light on a surface one SOFT away on the axis would be this over 2 SOFT squared).
 *
 * @param {number} power - the light's strength (the table's `power`)
 * @param {number} innerDeg @param {number} outerDeg - cone angles, degrees
 * @returns {number}
 *
 * @example peakIntensity(1, 6, 14).toFixed(1) // "162.9"
 * @example peakIntensity(12, 0, 180).toFixed(1) // "34.4" (the same power spread over a sphere is much weaker)
 */
export const peakIntensity = (power, innerDeg, outerDeg) => SPOT_GAIN * power / solidAngle(effectiveAngle(innerDeg, outerDeg));

/**
 * Pure function. How far a light of peak intensity I reaches: the distance where I / (d^2 + SOFT^2) falls to EMIN. This is where the shader's window
 * ends the light (it is a result of the model, not a chosen cap: stronger or tighter beams reach farther).
 *
 * @param {number} intensity - peakIntensity
 * @returns {number} blocks
 *
 * @example spotRange(64.7).toFixed(0) // "66"
 * @example spotRange(0) // 0
 */
export const spotRange = intensity => Math.max(0, Math.sqrt(Math.max(0, intensity / EMIN - SPOT_SOFT * SPOT_SOFT)));

/**
 * Pure function. Smooth step from 0 at edge0 to 1 at edge1 (GLSL smoothstep, either order of edges).
 *
 * @example smoothstep(0, 1, 0.5) // 0.5
 * @example smoothstep(0.9, 0.99, 0.95).toFixed(3) // "0.583"
 * @example smoothstep(0, 1, 2) // 1
 */
export function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Pure function. The cone term: 1 inside the inner angle, 0 outside the outer angle, smooth between (the soft edge).
 *
 * @param {number} cosAngle - cosine of the angle between the beam axis and the direction to the point
 * @param {number} cosOuter @param {number} cosInner
 * @returns {number} 0..1
 *
 * @example coneTerm(1, Math.cos(rad(14)), Math.cos(rad(6))) // 1 (on the axis)
 * @example coneTerm(Math.cos(rad(20)), Math.cos(rad(14)), Math.cos(rad(6))) // 0 (outside the cone)
 * @example coneTerm(Math.cos(rad(10)), Math.cos(rad(14)), Math.cos(rad(6))).toFixed(2) // "0.65" (on the soft edge: between 0 and 1)
 */
export const coneTerm = (cosAngle, cosOuter, cosInner) => smoothstep(cosOuter, cosInner, cosAngle);

/**
 * Pure function. The window that takes the light to exactly 0 at the range: (1 - (d / range)^4) squared.
 *
 * @example windowTerm(0, 50) // 1
 * @example windowTerm(50, 50) // 0
 * @example windowTerm(25, 50).toFixed(3) // "0.879"
 */
export function windowTerm(d, range) {
  const r = d / range, w = Math.min(1, Math.max(0, 1 - r * r * r * r));
  return w * w;
}

/**
 * Pure function. The light a spot puts on a point (a scalar; the shader multiplies it by the spot's colour).
 *
 * @param {{pos: number[], dir: number[], range: number, cosOuter: number, cosInner: number, intensity: number, hit: number, normalWeight: number}} spot - dir a unit vector, [x, y, z]
 * @param {number[]} point - [x, y, z]
 * @param {number[]|null} [normal] - unit surface normal [x, y, z] (null: no cosine term)
 * @returns {number} 0 and up
 *
 * @example const s = {pos: [0, 0, 0], dir: [0, 0, -1], range: 60, cosOuter: Math.cos(rad(14)), cosInner: Math.cos(rad(6)), intensity: 64, hit: Infinity, normalWeight: 1};
 * @example spotIrradiance(s, [0, 0, -10], [0, 0, 1]).toFixed(2) // "0.47" (a wall 10 blocks ahead facing the lamp)
 * @example spotIrradiance(s, [0, 0, 10], [0, 0, -1]) // 0 (behind the lamp)
 * @example spotIrradiance(s, [0, 0, -10], [0, 0, -1]) // 0 (a wall that faces away from the lamp)
 */
export function spotIrradiance(spot, point, normal = null) {
  const to = [point[0] - spot.pos[0], point[1] - spot.pos[1], point[2] - spot.pos[2]], d = Math.hypot(...to);
  if (d <= 0 || d >= spot.range) return 0;
  const along = (to[0] * spot.dir[0] + to[1] * spot.dir[1] + to[2] * spot.dir[2]);
  const cone = coneTerm(along / d, spot.cosOuter, spot.cosInner);
  if (cone <= 0) return 0;
  let e = spot.intensity / (d * d + SPOT_SOFT * SPOT_SOFT) * cone * windowTerm(d, spot.range);
  e /= 1 + e * SPOT_ROLL;
  if (normal) {
    const facing = Math.min(1, Math.max(0, -(normal[0] * to[0] + normal[1] * to[1] + normal[2] * to[2]) / d));
    e *= 1 + spot.normalWeight * (facing - 1);
  }
  return Number.isFinite(spot.hit) ? e * (1 - smoothstep(spot.hit, spot.hit + SPOT_SLACK, along)) : e; // an infinite hit: nothing stops the beam
}

/**
 * Query. How far a beam travels before a solid thing stops it. `cast(origin, dir, range)` is the world's ray test (world.raycast); a thing that does not stop
 * light (plants, glass: `passes(hit)`) is stepped through. The ray is cast again from just past it, so a bush in front of the lamp does not end the beam.
 *
 * @param {(origin: number[], dir: number[], range: number) => ({t: number}|null)} cast
 * @param {(hit: object) => boolean} passes - whether light goes through this hit
 * @param {number[]} origin @param {number[]} dir @param {number} range
 * @returns {number} blocks to the first solid hit, or `range` when the way is clear
 *
 * @example beamReach(() => ({t: 12}), () => false, [0, 0, 0], [0, 0, -1], 60) // 12
 * @example beamReach(() => null, () => false, [0, 0, 0], [0, 0, -1], 60) // 60
 * @example let n = 0; beamReach(() => n++ ? {t: 30} : {t: 4}, h => h.t === 4, [0, 0, 0], [0, 0, -1], 60) // 34 (the first hit, at 4, lets light through; the next, 30 further on, stops it)
 */
export function beamReach(cast, passes, origin, dir, range) {
  let travelled = 0;
  for (let step = 0; step < REACH_STEPS && travelled < range; step++) {
    const from = [origin[0] + dir[0] * travelled, origin[1] + dir[1] * travelled, origin[2] + dir[2] * travelled];
    const hit = cast(from, dir, range - travelled);
    if (!hit) return range;
    travelled += hit.t;
    if (!passes(hit)) return travelled;
    travelled += REACH_NUDGE;
  }
  return range;
}
/** Times a beam is cast again past a see-through thing (leaves, a pane): a bush, a window and a fence in a row. Each cast is a block walk, so this bounds the cost of one frame. */
const REACH_STEPS = 6;
/** Blocks stepped past a see-through hit so the next cast does not hit the same block again. */
const REACH_NUDGE = 0.05;

/**
 * Pure function. Eases a distance toward a target: fast to change (a wall moves in front of the lamp) but never a jump, so the lit patch does not flicker as the hit moves.
 *
 * @param {number} now - the eased value
 * @param {number} target
 * @param {number} dt - seconds
 * @param {number} rate - 1 / seconds (how fast it catches up)
 * @returns {number}
 *
 * @example easeToward(0, 10, 0.1, 10).toFixed(2) // "6.32"
 * @example easeToward(5, 5, 1, 10) // 5
 */
export const easeToward = (now, target, dt, rate) => Number.isFinite(now) ? now + (target - now) * (1 - Math.exp(-rate * dt)) : target;
