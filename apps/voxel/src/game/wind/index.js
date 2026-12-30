/**
 * Wind you can see (plan A11; owner msg 165: "it doesn't really look like wind, because things aren't tall enough to sway. It just looks like
 * fast-forwarding of things moving"). One wind field moves the plants, crops, leaves, flags, banners and clouds, so they all agree with the
 * weather's wind (weather/index.js `wind`: a direction and a strength 0..1; the snow, rain and particles read the same wind).
 *
 * The field is the weather's wind plus gusts. A gust is a patch of stronger air that rolls over the land with the wind: a 2D noise pattern
 * carried downwind (frozen turbulence), GUST_CELL blocks across, travelling at gustSpeed(strength) blocks per second. What a plant does in it:
 *   bend    it leans downwind by strength x (LEAN + GUST_BEND x gust). Strong wind bends it further and holds it there; it does not shake faster.
 *   flutter a small slow wobble about that lean at the fixed rate FLUTTER_RATE, a little bigger inside a gust.
 * So a calm day barely stirs a meadow, and in a gale the grass lies over and bright waves of gusts run across it, the way wind looks on a field.
 * Before this, plants swung back and forth about their rest position, and a stronger wind only made the swing bigger: it read as a sped-up film.
 *
 * Everything here is a pure function of the world position, so the shared corners of leaf quads move together and a crown sways as one piece.
 * The gust lattice repeats every GUST_LATTICE cells and the drift wraps at that period, so the numbers stay small after hours of play.
 *
 * Uniforms (installed on the chunk, sky and weather dome materials by `WindField`): uWindDir (existing, unit vector the wind blows toward),
 * uWindStrength (0..1, smoothed), uGustDrift (blocks the gust pattern has moved), uCloudDrift (blocks the cloud layer has moved, clouds/layer.js),
 * uFlap (the phase of the flag ripples, radians).
 */
import * as THREE from "three";

/** Gust patches: lattice cell size in blocks, and the lattice period in cells (a power of two: the shader wraps cell indices with a bit mask). */
export const GUST_CELL = 18, GUST_LATTICE = 256;
/** The gust pattern repeats every this many blocks; the drift wraps here. */
export const GUST_PERIOD = GUST_CELL * GUST_LATTICE;
/** Noise levels where a gust starts and where it is full (the noise is 0..1, half of the land is above 0.5): about a quarter of the land is in a gust. */
const GUST_FROM = 0.5, GUST_TO = 0.8;
/** Gust travel speed in blocks per second: in still air, and added at full strength (a gale sends gusts across a meadow at about a sprint). */
const GUST_SPEED_CALM = 1.2, GUST_SPEED_GAIN = 9;
/** Bend downwind per unit of strength (in sway units: 1 = MAX_SWAY_BLOCKS at sway amount 1): the steady lean, and the extra lean under a full gust. */
const LEAN = 0.9, GUST_BEND = 1.5;
/** Flutter about the lean: size in calm air, extra size per unit of strength x gust, its rate (radians per second, fixed), and its sideways share. */
const FLUTTER = 0.12, FLUTTER_GUST = 0.35, FLUTTER_RATE = 2.1, FLUTTER_SIDE = 0.6;
/** Flutter phase: cycles across one wrap period of FLUTTER_WRAP blocks along x and z (whole numbers, so the phase has no jump at the wrap). */
const FLUTTER_WRAP = 256, FLUTTER_CYCLES = [29, 43];
/** A bent plant gets this much shorter per block of bend (keeps its length roughly). */
const DROP = 0.3;
/** Seconds-scale smoothing of the strength: the weather's strength has a quick gust term of its own (weather/index.js windNow); the gust patches replace it. */
const STRENGTH_FOLLOW = 0.5;
/** Cloud drift (clouds/layer.js) in blocks per second: in still air, and added at full strength (a gale carries a 16-block cloud cell past in about two seconds). */
const CLOUD_CALM = 0.8, CLOUD_GAIN = 7;
/**
 * Flag flapping: ripples run along a flag at this rate (radians per second) in still air, plus this much at full strength. Cloth really does
 * flap faster in a strong wind; the phase is summed here frame by frame (uFlap), so a change of strength never makes the ripples jump.
 */
const FLAP_RATE_CALM = 2.4, FLAP_RATE_GAIN = 7;
/** The wind before the weather sets one (title screen, weather off): the old fixed sway direction and a light breeze, as weather/index.js QUIET_WIND. */
export const QUIET_BREEZE = {x: 0.8, z: 0.6, strength: 0.12};

/**
 * GLSL for a vertex shader. Needs `uniform float uTime;` and `uniform vec2 uWindDir;` declared above it.
 * `gustAt(xz)` is 0 in the air between gusts and 1 under the core of one; `windSway(wp)` is the world offset of a point at `wp` in sway units
 * (the caller multiplies it by MAX_SWAY_BLOCKS and by how much of the sway the vertex takes).
 */
export const WIND_GLSL = `
uniform float uWindStrength;
uniform vec2 uGustDrift;
float windHash(ivec2 c) {
  uvec2 q = uvec2(c & ${GUST_LATTICE - 1});
  uint k = q.x * 0x8da6b343u ^ q.y * 0xd8163841u;
  k = (k ^ (k >> 16)) * 0x7feb352du; k = (k ^ (k >> 15)) * 0x846ca68bu; k ^= k >> 16;
  return float(k & 0xffffu) / 65535.0;
}
float windNoise(vec2 q) {
  vec2 i = floor(q), f = q - i;
  f = f * f * (3.0 - 2.0 * f);
  ivec2 c = ivec2(i);
  return mix(mix(windHash(c), windHash(c + ivec2(1, 0)), f.x), mix(windHash(c + ivec2(0, 1)), windHash(c + ivec2(1, 1)), f.x), f.y);
}
float gustAt(vec2 xz) {
  vec2 q = (xz - uGustDrift) / ${GUST_CELL.toFixed(1)};
  float n = 0.7 * windNoise(q) + 0.3 * windNoise(q * 2.0 + 0.5);
  return smoothstep(${GUST_FROM.toFixed(2)}, ${GUST_TO.toFixed(2)}, n);
}
vec3 windSway(vec3 wp) {
  float s = uWindStrength, g = gustAt(wp.xz);
  vec2 cyc = mod(wp.xz, ${FLUTTER_WRAP.toFixed(1)}) * (6.2831853 / ${FLUTTER_WRAP.toFixed(1)});
  float wob = (${FLUTTER.toFixed(2)} + ${FLUTTER_GUST.toFixed(2)} * s * g) * sin(uTime * ${FLUTTER_RATE.toFixed(2)} + dot(cyc, vec2(${FLUTTER_CYCLES.map(c => c.toFixed(1)).join(", ")})));
  float push = s * (${LEAN.toFixed(2)} + ${GUST_BEND.toFixed(2)} * g) + wob;
  vec2 side = vec2(-uWindDir.y, uWindDir.x) * wob * ${FLUTTER_SIDE.toFixed(2)};
  vec2 d = uWindDir * push + side;
  return vec3(d.x, -length(d) * ${DROP.toFixed(2)}, d.y);
}`;

/**
 * Pure function. How fast gusts travel at a wind strength, in blocks per second.
 *
 * @param {number} strength - 0..1
 * @returns {number}
 *
 * @example gustSpeed(0) // 1.2
 * @example gustSpeed(1) // 10.2 (a gale: gust waves cross a meadow in a few seconds)
 */
export const gustSpeed = strength => GUST_SPEED_CALM + GUST_SPEED_GAIN * strength;

/**
 * Pure function. How fast clouds drift at a wind strength, in blocks per second.
 *
 * @example cloudSpeed(0.12) // ~1.64 (the quiet breeze)
 * @example cloudSpeed(1) // 7.8
 */
export const cloudSpeed = strength => CLOUD_CALM + CLOUD_GAIN * strength;

/**
 * Pure function. How fast ripples run along a flag at a wind strength, in radians per second.
 *
 * @example flapRate(0) // 2.4
 * @example flapRate(1) // 9.4
 */
export const flapRate = strength => FLAP_RATE_CALM + FLAP_RATE_GAIN * strength;

/**
 * Pure function. A value wrapped into [0, period).
 *
 * @example wrapPeriod(4610, 4608) // 2
 * @example wrapPeriod(-1, 4608) // 4607
 */
export const wrapPeriod = (v, period) => ((v % period) + period) % period;

/**
 * Pure function. The gust drift a shader needs when it holds frame positions (the world position minus the render origin): the pattern reads
 * `frame - drift`, so the world's `drift` less the origin, kept in the pattern's period (GUST_PERIOD: the lattice repeats), gives the same gusts whatever the origin is.
 *
 * @param {{x: number, y: number}} drift - the world's drift (x, z)
 * @param {number[]} origin - [x, y, z] the render origin
 * @returns {number[]} [x, z]
 *
 * @example gustDriftFrame({x: 100, y: 200}, [0, 0, 0]) // [100, 200]
 * @example gustDriftFrame({x: 100, y: 200}, [4096, 0, -4096]) // [612, 4296]: (100 - 4096) mod 4608 and (200 + 4096) mod 4608
 */
export const gustDriftFrame = (drift, origin) => [wrapPeriod(drift.x - origin[0], GUST_PERIOD), wrapPeriod(drift.y - origin[2], GUST_PERIOD)];

/**
 * Pure function. One smoothing step toward a target with rate `rate` per second (exponential, frame-rate independent).
 *
 * @example follow(0, 1, 0.5, 2) // ~0.632
 * @example follow(0.4, 0.4, 0.5, 1) // 0.4
 */
export const follow = (value, target, rate, dt) => value + (target - value) * (1 - Math.exp(-dt * rate));

/**
 * The live wind uniforms. One per renderer, made by the weather module before the first frame (materials copy the uniform objects when built,
 * so the uniforms are added to every material that draws with them).
 */
export class WindField {
  /**
   * Command. Adds the wind uniforms to the renderer's shared uniforms and to the chunk and sky materials.
   *
   * @param {object} renderer - the game's Renderer (uniforms, opaqueMaterial, blendMaterial, skyMaterial)
   */
  constructor(renderer) {
    const shared = renderer.uniforms;
    shared.uWindStrength ??= {value: 0};
    shared.uGustDrift ??= {value: new THREE.Vector2()}; // the frame's: the world's drift less the origin (render.js placeOrigin, gustDriftFrame)
    shared.uGustDriftWorld ??= {value: new THREE.Vector2()};
    shared.uCloudDrift ??= {value: new THREE.Vector2()};
    shared.uFlap ??= {value: 0};
    for (const m of [renderer.opaqueMaterial, renderer.blendMaterial, renderer.skyMaterial]) for (const k of ["uWindStrength", "uGustDrift", "uFlap"]) m.uniforms[k] = shared[k];
    this.u = shared;
    /** The wind to follow, set by the weather each frame it runs (the quiet breeze otherwise). */
    this.wind = {...QUIET_BREEZE};
    this.strength = null;
  }

  /**
   * Command. The wind the field follows from now on.
   *
   * @param {{x: number, z: number, strength: number, still?: boolean}} wind - unit direction the wind blows toward, strength 0..1 (weather/index.js `wind`); `still`: no air, the flag ripples stop
   */
  set(wind) { this.wind = wind; }

  /**
   * Command. One frame step (render time, like the sway's clock, so the title screen and the pause screen keep their breeze): smooths the
   * strength, sets the direction, carries the gust pattern and the clouds downwind and moves the flag ripples on.
   *
   * @param {number} dt - seconds
   */
  advance(dt) {
    const wind = this.wind;
    this.strength = this.strength === null ? wind.strength : follow(this.strength, wind.strength, STRENGTH_FOLLOW, dt);
    const s = this.strength, u = this.u, drift = u.uGustDriftWorld.value, gust = gustSpeed(s) * dt, cloud = cloudSpeed(s) * dt;
    u.uWindDir.value.set(wind.x, wind.z);
    u.uWindStrength.value = s;
    drift.set(wrapPeriod(drift.x + wind.x * gust, GUST_PERIOD), wrapPeriod(drift.y + wind.z * gust, GUST_PERIOD));
    u.uCloudDrift.value.x += wind.x * cloud; u.uCloudDrift.value.y += wind.z * cloud;
    u.uFlap.value = wrapPeriod(u.uFlap.value + (wind.still ? 0 : flapRate(s)) * dt, 2 * Math.PI); // a world without air: the ripples stand still
  }
}
