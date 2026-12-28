/**
 * The `garland` prop: a string of fairy lights, bunting or paper lanterns hung between two posts (geometry in garlandmesh.js). The cord and what
 * hangs from it are one mesh whose vertices sway in the wind in the vertex shader; lit parts glow at night and twinkle; a stepped square glow
 * sits on every lit bulb; the bulbs report their colours while the evening is on and give block light (finds/bulblights.js), so they light their
 * surroundings in their own colour.
 *
 * spec: {a: [x, y, z], b: [x, y, z], style: "bulbs"|"pennants"|"paper", colours: ["#hex", ...], phase: number} (a and b are world coordinates
 * of the hook points on the two posts).
 */
import * as THREE from "three";
import {buildString} from "./garlandmesh.js";
import {newBulbSet, setBulbLights} from "./bulblights.js";
import {withSceneFog} from "../shaders/fog.js";

/** Wind: how far a string's middle moves in a light breeze (blocks), the speed of the sway (radians per second), and how much more the lowest point swings. */
const SWAY = 0.12, SWAY_RATE = 1.3, SWAY_HANG = 2.4;
/** The sway follows the weather's wind (weather/index.js `wind`): this many times SWAY in a calm and in a full gale, and the wind used when none is given. */
const CALM_GAIN = 0.6, GALE_GAIN = 4, QUIET_WIND = {x: 0.8, z: 0.6, strength: 0.12};
/** Share of full brightness a lit part has by day, and how much brighter it is at night (a lit part by day is coloured plastic, at night it shines). */
const LIT_BY_DAY = 0.75, LIT_BY_NIGHT = 1.35;
/** Brightness of cord and cloth at night; it rises to full with the daylight. */
const DARK_FLOOR = 0.25;
/** Daylight (0 night .. 1 noon) below which the evening is on: the lights switch on, and the glow and the coloured light with them. */
const LIGHTS_ON_BELOW = 0.6, LIGHTS_FULL_BELOW = 0.3;
/** Twinkle: how deep a lit part dims (share of its brightness) and the speed range (radians per second). */
const TWINKLE_DEPTH = 0.18, TWINKLE_RATE = [1.1, 2.6];
/** Glow squares: size in blocks, smallest and largest in pixels, share of full strength by day, brightness steps from the edge to the middle. */
const GLOW_SIZE = 0.8, GLOW_MIN_PX = 2, GLOW_MAX_PX = 36, GLOW_BY_DAY = 0, GLOW_STEPS = 3;

const MESH_VERT = `
attribute vec3 color;
attribute float aSway, aEmit, aPhase, aHang;
uniform float uTime, uAmp, uLit, uNight;
uniform vec2 uWind;
varying vec3 vColor;
void main() {
  float swing = sin(uTime * ${SWAY_RATE.toFixed(2)} + aPhase * 0.3 + position.x * 0.31 + position.z * 0.27);
  vec3 p = position;
  p.xz += uWind * aSway * uAmp * (1.0 + aHang * ${SWAY_HANG.toFixed(2)}) * (0.6 + 0.4 * swing); // pushed downwind, swinging about that lean
  p.y += aSway * uAmp * 0.3 * sin(uTime * 2.1 + aPhase);
  float twinkle = 1.0 - ${TWINKLE_DEPTH.toFixed(2)} * (0.5 + 0.5 * sin(uTime * (${TWINKLE_RATE[0].toFixed(1)} + 1.5 * fract(aPhase)) + aPhase));
  float lit = ${LIT_BY_DAY.toFixed(2)} + (${LIT_BY_NIGHT.toFixed(2)} - ${LIT_BY_DAY.toFixed(2)}) * uNight * twinkle;
  float dull = ${DARK_FLOOR.toFixed(2)} + (1.0 - ${DARK_FLOOR.toFixed(2)}) * uLit;
  vColor = color * mix(dull, lit, aEmit);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const MESH_FRAG = `
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(pow(vColor, vec3(2.2)), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
const GLOW_VERT = `
attribute vec3 aColor;
attribute float aSway, aPhase;
uniform float uTime, uAmp, uScale, uGain;
uniform vec2 uWind;
varying vec3 vColor;
varying float vGain;
void main() {
  float swing = sin(uTime * ${SWAY_RATE.toFixed(2)} + aPhase * 0.3 + position.x * 0.31 + position.z * 0.27);
  vec3 p = position;
  p.xz += uWind * aSway * uAmp * (1.0 + 0.3 * ${SWAY_HANG.toFixed(2)}) * (0.6 + 0.4 * swing);
  vColor = aColor;
  vGain = uGain * (1.0 - ${TWINKLE_DEPTH.toFixed(2)} * (0.5 + 0.5 * sin(uTime * (${TWINKLE_RATE[0].toFixed(1)} + 1.5 * fract(aPhase)) + aPhase)));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(${GLOW_SIZE.toFixed(2)} * uScale / -mv.z, ${GLOW_MIN_PX.toFixed(1)}, ${GLOW_MAX_PX.toFixed(1)});
}`;
const GLOW_FRAG = `
varying vec3 vColor;
varying float vGain;
void main() {
  vec2 q = abs(gl_PointCoord - 0.5) * 2.0;
  float glow = pow(ceil((1.0 - max(q.x, q.y)) * ${GLOW_STEPS}.0) / ${GLOW_STEPS}.0, 1.6) * vGain; // a square of brightness steps, not round
  gl_FragColor = vec4(pow(vColor, vec3(2.2)) * glow, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

/**
 * Pure function. How far a string's middle sways (blocks) at a wind strength (0 calm .. 1 full gale, weather/index.js `windNow`).
 *
 * @example windSway(0) // 0.072 (a calm: a slight stir)
 * @example windSway(1) // 0.48 (a gale)
 */
export const windSway = strength => SWAY * (CALM_GAIN + (GALE_GAIN - CALM_GAIN) * Math.min(1, Math.max(0, strength)));

/** Pure function. How far the evening is on, 0 (day) to 1 (full night), from the daylight (0..1). @example nightOf(1) // 0 */
export const nightOf = light => Math.min(1, Math.max(0, (LIGHTS_ON_BELOW - light) / (LIGHTS_ON_BELOW - LIGHTS_FULL_BELOW)));

/**
 * Command. Builds the string from a prop record.
 *
 * @param {{a: number[], b: number[], style: string, colours: string[], phase: number}} spec
 * @returns {{group: THREE.Group, dispose: Function, update: Function}} update(clock, dt, env): env {day, wind?} (wind: {x, z, strength} from the weather)
 */
export function makeGarland(spec) {
  const data = buildString(spec), group = new THREE.Group(), phase = spec.phase % 1000;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(data.position, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(data.colour, 3));
  geo.setAttribute("aSway", new THREE.Float32BufferAttribute(data.sway, 1));
  geo.setAttribute("aEmit", new THREE.Float32BufferAttribute(data.emit, 1));
  geo.setAttribute("aPhase", new THREE.Float32BufferAttribute(data.phase, 1));
  geo.setAttribute("aHang", new THREE.Float32BufferAttribute(data.hang, 1));
  geo.setIndex(data.index);
  geo.computeBoundingSphere();
  const material = withSceneFog(new THREE.ShaderMaterial({vertexShader: MESH_VERT, fragmentShader: MESH_FRAG, uniforms: {uTime: {value: 0}, uAmp: {value: SWAY}, uWind: {value: new THREE.Vector2(1, 0)}, uLit: {value: 1}, uNight: {value: 0}}}));
  const mesh = new THREE.Mesh(geo, material);
  group.add(mesh);

  const n = data.glows.length, glowGeo = new THREE.BufferGeometry();
  glowGeo.setAttribute("position", new THREE.Float32BufferAttribute(data.glows.flatMap(g => g.p), 3));
  glowGeo.setAttribute("aColor", new THREE.Float32BufferAttribute(data.glows.flatMap(g => g.colour), 3));
  glowGeo.setAttribute("aSway", new THREE.Float32BufferAttribute(data.glows.map(g => g.sway), 1));
  glowGeo.setAttribute("aPhase", new THREE.Float32BufferAttribute(data.glows.map(g => g.phase), 1));
  glowGeo.computeBoundingSphere();
  const glowMat = withSceneFog(new THREE.ShaderMaterial({vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: {uTime: {value: 0}, uAmp: {value: SWAY}, uWind: {value: new THREE.Vector2(1, 0)}, uScale: {value: 600}, uGain: {value: 0}}}));
  const points = new THREE.Points(glowGeo, glowMat);
  points.onBeforeRender = renderer => { glowMat.uniforms.uScale.value = renderer.domElement.height * 0.9; };
  if (n) group.add(points);

  const lightId = newBulbSet();
  let lightsOn = false;
  return {group, dispose: () => { setBulbLights(lightId, null); geo.dispose(); glowGeo.dispose(); material.dispose(); glowMat.dispose(); }, update: (clock, dt, env) => {
    const night = nightOf(env.day), time = clock + phase;
    material.uniforms.uTime.value = time; glowMat.uniforms.uTime.value = time;
    material.uniforms.uLit.value = env.day; material.uniforms.uNight.value = night;
    const wind = env.wind ?? QUIET_WIND, amp = windSway(wind.strength), n = Math.hypot(wind.x, wind.z) || 1;
    for (const m of [material, glowMat]) { m.uniforms.uAmp.value = amp; m.uniforms.uWind.value.set(wind.x / n, wind.z / n); }
    glowMat.uniforms.uGain.value = GLOW_BY_DAY + (1 - GLOW_BY_DAY) * night;
    const on = night > 0 && data.lights.length > 0;
    if (on !== lightsOn) { lightsOn = on; setBulbLights(lightId, on ? data.lights : null); }
  }};
}
