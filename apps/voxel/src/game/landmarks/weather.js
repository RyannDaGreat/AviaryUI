/**
 * Weather of the landmarks: the harbour is rainy by default. Rain is drawn as streaks in a box that follows the camera (moved in the vertex
 * shader, like the weather snow in weather/precip.js), the sky turns overcast and the fog closes in, and the sound system gets a rain level. Everything follows
 * `lm.rain` from the terrain profile (0 outside, 1 in the harbour, a ramp at its edge), so walking into the harbour brings the rain in.
 */
import * as THREE from "three";
import {skyState} from "../render.js";
import {Haunt} from "./haunt.js";
import {FRAME_GLSL} from "../shaders/frame.js";
import {splitPoint} from "../origin.js";
import {wrap} from "../weather/dropfield.js";

/** Streaks in the box (one fixed buffer, two vertices each), the box size around the camera (width/depth, height) in blocks. */
export const DROPS = 3200, BOX_XZ = 34, BOX_Y = 26;
/** Fall speed range (blocks per second), streak length in blocks, and the sideways lean of the streaks (blocks of drift per block of fall). */
const FALL_MIN = 22, FALL_SPAN = 8, STREAK = 1.3, LEAN = 0.12;
/** How fast the rain level follows its target (per second), and how much the fog closes in and the sky greys at full rain. */
const LEVEL_RATE = 0.8, FOG_PULL = 0.45, GREY_PULL = 0.78, LIGHT_LOSS = 0.5, SUN_LOSS = 0.85;
/** The overcast sky colour at full rain, as a share of the clear sky's brightness. */
const OVERCAST_GREY = [0.46, 0.52, 0.58];
/** Share of the sky and ambient light an overcast sky takes away at full rain: rain falls from a dark sky, not a bright grey one (the grey above keeps the clear sky's brightness). Not approved by owner. */
const OVERCAST_DIM = 0.4;

const VERT = `
${FRAME_GLSL}
attribute vec4 seed; attribute float tip;
uniform float uTime, uStrength;
uniform vec3 uCentreMod; // the box centre modulo the box size: the streaks wrap in the box, so only this matters for where they are in it
uniform vec3 uCentreHi, uCentreLo; // the box centre as world (hi, lo), shaders/frame.js frameFromSplit
varying float vAlpha;
void main() {
  float fall = ${FALL_MIN.toFixed(1)} + seed.w * ${FALL_SPAN.toFixed(1)};
  vec3 box = vec3(${BOX_XZ.toFixed(1)}, ${BOX_Y.toFixed(1)}, ${BOX_XZ.toFixed(1)});
  vec3 p = seed.xyz * box;
  p.y -= uTime * fall;
  vec3 rel = mod(p - (uCentreMod - box * 0.5), box);
  vec3 world = frameFromSplit(uCentreHi, uCentreLo) - box * 0.5 + rel;
  world += vec3(${LEAN.toFixed(2)}, 1.0, ${LEAN.toFixed(2)}) * tip * ${STREAK.toFixed(2)};
  gl_Position = projectionMatrix * vec4(viewFromFrame(world), 1.0);
  float edge = min(min(rel.x, box.x - rel.x) / 5.0, min(rel.z, box.z - rel.z) / 5.0);
  float vert = min(rel.y, box.y - rel.y) / 4.0;
  vAlpha = clamp(min(edge, vert), 0.0, 1.0) * uStrength * (0.5 + 0.5 * seed.w) * (1.0 - 0.55 * tip);
}`;

const FRAG = `
varying float vAlpha;
void main() {
  if (vAlpha <= 0.01) discard;
  gl_FragColor = vec4(0.72, 0.8, 0.92, vAlpha * 0.6);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

/** Command. The rain streaks of one scene. */
export class RainStreaks {
  /** @param {THREE.Scene} scene @param {{uniforms: object}} renderer - the Renderer (the frame's uniforms) */
  constructor(scene, renderer) {
    this.geo = new THREE.BufferGeometry();
    const seed = new Float32Array(DROPS * 2 * 4), tip = new Float32Array(DROPS * 2);
    for (let i = 0; i < DROPS; i++) {
      const s = [Math.random(), Math.random(), Math.random(), Math.random()];
      for (let k = 0; k < 2; k++) { seed.set(s, (i * 2 + k) * 4); tip[i * 2 + k] = k; }
    }
    this.geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(DROPS * 2 * 3), 3));
    this.geo.setAttribute("seed", new THREE.BufferAttribute(seed, 4));
    this.geo.setAttribute("tip", new THREE.BufferAttribute(tip, 1));
    this.material = new THREE.ShaderMaterial({vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, uniforms: {uTime: {value: 0}, uCentreMod: {value: new THREE.Vector3()}, uCentreHi: {value: new THREE.Vector3()}, uCentreLo: {value: new THREE.Vector3()}, uStrength: {value: 0}, uCamLocal: renderer.uniforms.uCamLocal, uOrigin: renderer.uniforms.uOrigin}});
    this.lines = new THREE.LineSegments(this.geo, this.material);
    this.lines.frustumCulled = false;
    this.lines.visible = false;
    scene.add(this.lines);
  }

  /** Command. Strength 0..1 (0 hides it), clock in seconds and the box centre [x, y, z]. */
  set(strength, time, centre) {
    this.lines.visible = strength > 0.001;
    const u = this.material.uniforms;
    u.uStrength.value = strength; u.uTime.value = time; u.uCentreMod.value.set(wrap(centre[0], BOX_XZ), wrap(centre[1], BOX_Y), wrap(centre[2], BOX_XZ));
    const {hi, lo} = splitPoint(centre); u.uCentreHi.value.set(...hi); u.uCentreLo.value.set(...lo);
  }

  /** Command. Removes the streaks and frees the GPU buffers. */
  dispose() { this.lines.removeFromParent(); this.geo.dispose(); this.material.dispose(); }
}

/**
 * Pure function. A sky state turned overcast: zenith and horizon pulled to grey, the sun dimmed, the direct light weaker.
 * `level` is 0 (clear, returns the same state) to 1 (full rain). Colours are linear light, as in render.js `skyState`.
 *
 * @param {ReturnType<typeof skyState>} s
 * @param {number} level - 0..1
 * @returns {ReturnType<typeof skyState>} a new state (the input is not changed)
 *
 * @example overcastSky(skyState(0.25), 0) === skyState(0.25) // true
 * @example overcastSky(skyState(0.25), 1).zenith.x < skyState(0.25).zenith.x // true (the blue is gone)
 */
export function overcastSky(s, level) {
  if (level <= 0) return s;
  const grey = v => { const lum = (v.x + v.y + v.z) / 3 * 1.1; return new THREE.Vector3(OVERCAST_GREY[0] * lum * 1.6, OVERCAST_GREY[1] * lum * 1.6, OVERCAST_GREY[2] * lum * 1.6); };
  const dim = 1 - OVERCAST_DIM * level, toGrey = v => v.clone().lerp(grey(v), GREY_PULL * level).multiplyScalar(dim);
  return {...s, zenith: toGrey(s.zenith), horizon: toGrey(s.horizon), sunColor: s.sunColor.clone().multiplyScalar(1 - SUN_LOSS * level),
    lightColor: s.lightColor.clone().multiplyScalar(1 - LIGHT_LOSS * level), skyAmb: toGrey(s.skyAmb)};
}

/**
 * Query. The weather at a world point from the landmark fields of the terrain profile: `rain` (the harbour) and `gloom` (an overcast sky
 * without rain, over the occupied quarter). Both are 0 outside every landmark.
 */
export function weatherAt(terrain, x, z) {
  const lm = terrain.profile(Math.floor(x), Math.floor(z)).lm;
  return {rain: lm?.rain ?? 0, gloom: lm?.gloom ?? 0};
}

/** The weather and mood of the landmarks for one game: owns the streaks, the smoothed level, the sky, the sound hook and the haunting. */
export class LandmarkWeather {
  /** @param {object} game */
  constructor(game) {
    this.g = game; this.streaks = new RainStreaks(game.renderer.scene, game.renderer); this.haunt = new Haunt(game);
    this.level = 0; this.gloom = 0; this.clock = 0; this.soundSent = 0;
  }

  /** Command. Follows the rain at the player. Call every frame with the frame time. */
  update(dt) {
    const g = this.g, w = g.world, p = g.player;
    const target = w && p ? weatherAt(w.terrain, p.body.x, p.body.z) : {rain: 0, gloom: 0};
    if (g.weather?.active || g.deepShare >= 1) target.rain = 0; // the weather map owns the rain (the harbour is just a rainy place in it), and deep underground (game.js deepShare) none falls; the gloom of the occupied quarter stays
    this.level += (target.rain - this.level) * Math.min(1, dt * LEVEL_RATE);
    this.gloom += (target.gloom - this.gloom) * Math.min(1, dt * LEVEL_RATE);
    this.clock += dt;
    this.haunt.update(dt);
    this.streaks.set(this.level, this.clock, p ? p.eye : [0, 0, 0]);
    // the sound system keeps its own rain level (the /rainsound command writes it too): only write when ours moves
    if (Math.abs(this.level - this.soundSent) > 0.02) { g.soundscape.rain = this.level; this.soundSent = this.level; }
  }

  /** Query. Renderer arguments for the sky: overcast and a closer fog while it rains or the sky is grim, nothing when clear. */
  skyArgs(timeOfDay) {
    const cover = Math.max(this.level, this.gloom);
    if (cover < 0.01) return {};
    return {sky: overcastSky(skyState(timeOfDay), cover), fogScale: 1 - FOG_PULL * cover};
  }

  /** Command. Removes the streaks. */
  dispose() { this.streaks.dispose(); }
}
