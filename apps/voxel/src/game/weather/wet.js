/**
 * Wet ground: shader code and uniforms for the chunk shader. While it rains, open ground darkens and turns glossy, and flat ground collects
 * puddles (blocks of 1/8 of a block, so they are made of pixels like everything else). The puddles mirror the sky and show a raindrop
 * flicker while it rains. When the rain stops the puddles shrink first and the dampness fades later (the weather module drives both numbers).
 * Surfaces under a roof or a tree (low skylight) stay dry. The wind gain scales how hard plants and leaves sway.
 *
 * The chunk shader (shaders/chunk.js) includes `WET_GLSL` and calls `wetMasks` / `wetShine`; the uniforms are added to the renderer here.
 */
import * as THREE from "three";
import {PUDDLE_GLSL, PUDDLE_SHARE} from "./puddles.js";
import {RIPPLE_GLSL} from "./ripples.js";

/** Skylight (0..1) where a surface counts as open to the rain: dry below the first, wet above the second. */
const OPEN_FROM = 0.55, OPEN_FULL = 0.9;
/** How much the albedo darkens when fully damp, and the extra darkening inside a puddle. */
const DAMP_DARKEN = 0.36, PUDDLE_DARKEN = 0.5;
/**
 * Raindrop rings (ripples.js: every block square has its own drop sites with their own clocks, spots and ring sizes, from an integer hash).
 * RING_SLOPE is how far the ring tilts the surface normal at its steepest, RING_LIFT how much it brightens the surface's own colour.
 */
const RING_SLOPE = 1.4, RING_LIFT = 0.3;

/** GLSL for the chunk fragment shader. Needs NOISE_GLSL and SKY_GLSL above it. */
export const WET_GLSL = `${PUDDLE_GLSL}
${RIPPLE_GLSL}
uniform vec2 uWetness;
uniform float uRainNow;
/** (dampness 0..1, puddle 0..1) at a surface point: open to the sky, and flat enough for a puddle. */
vec2 wetMasks(vec3 wp, vec3 N, float skyLight) {
  float open = smoothstep(${OPEN_FROM.toFixed(2)}, ${OPEN_FULL.toFixed(2)}, skyLight);
  float flatness = smoothstep(0.85, 0.97, N.y);
  float puddle = 0.0;
  float canHold = flatness * open; // the noise is only worth its cost on open, flat ground (puddles.js: the same noise as the game code's inPuddle)
  if (canHold > 0.0) puddle = step(puddleNoiseAt(wp.xz), uWetness.y * ${PUDDLE_SHARE.toFixed(2)}) * canHold;
  return vec2(uWetness.x * open, puddle);
}
/** Slope (x, z) of the raindrop rings on a flat surface at p (blocks, snapped to the 1/16 block pixel grid), 0 when it is not raining. The share of drops follows the rain's strength. */
vec2 rainRings(vec2 p, float t) { return uRainNow <= 0.0 ? vec2(0.0) : rippleSlope(p, t, uRainNow); }
/** Gloss of wet ground: sky mirrored in puddles and damp stone, a sun glint, raindrop rings and the rings of footsteps (splash: the slope of the ripple array) in puddles (they tilt the mirror). Returns the new colour. */
vec3 wetShine(vec3 col, vec2 wet, vec3 Nw, vec3 V, vec3 wp, float skyLight, float vis, vec2 splash) {
  vec2 ring = ((wet.y > 0.0 ? rainRings(floor(wp.xz * 16.0) / 16.0, uTime) : vec2(0.0)) + splash) * wet.y; // the rings are only worth their cost on a puddle
  Nw = normalize(Nw + vec3(ring.x, 0.0, ring.y) * ${RING_SLOPE.toFixed(2)});
  vec3 R = reflect(-V, Nw);
  float fres = 0.04 + 0.96 * pow(1.0 - clamp(dot(Nw, V), 0.0, 1.0), 5.0);
  float gloss = wet.x * 0.45 + wet.y;
  vec3 mirrored = skyGradient(vec3(R.x, abs(R.y), R.z)) * (0.3 + 0.7 * skyLight);
  col = mix(col, mirrored, clamp(fres * gloss * 1.3 + wet.y * 0.25, 0.0, 0.85));
  col += uLightColor * pow(max(dot(R, uLightDir), 0.0), 70.0) * vis * gloss * 2.2;
  col += col * length(ring) * ${RING_LIFT.toFixed(2)} * (0.3 + 0.7 * skyLight); // a lift of the puddle's own colour, never white
  return col;
}`;

/** GLSL: the albedo is darkened by dampness and puddles (a one-line helper the shader calls on the tile colour). */
export const WET_DARKEN_GLSL = `
vec3 wetDarken(vec3 rgb, vec2 wet) {
  float lum = dot(rgb, vec3(0.299, 0.587, 0.114));
  float keep = 1.0 - 0.6 * smoothstep(0.6, 0.9, lum); // snow and pale stone darken less
  return rgb * (1.0 - ${DAMP_DARKEN.toFixed(2)} * wet.x * keep) * mix(1.0, 1.0 - ${PUDDLE_DARKEN.toFixed(2)}, wet.y);
}`;

/** GLSL for the vertex shader: the sway gain uniform. */
export const WIND_GAIN_GLSL = "uniform float uWindGain;";

/**
 * Command. Adds the weather uniforms to the renderer's shared uniforms and to the chunk materials (they copied the shared object when built).
 *
 * @param {object} renderer - the game's Renderer
 * @returns {{wetness: THREE.Vector2, rainNow: {value: number}, windGain: {value: number}}} the live values
 */
export function installWeatherUniforms(renderer) {
  const shared = renderer.uniforms;
  shared.uWetness ??= {value: new THREE.Vector2()};
  shared.uRainNow ??= {value: 0};
  shared.uWindGain ??= {value: 1};
  for (const m of [renderer.opaqueMaterial, renderer.blendMaterial]) for (const k of ["uWetness", "uRainNow", "uWindGain"]) m.uniforms[k] = shared[k];
  return {wetness: shared.uWetness.value, rainNow: shared.uRainNow, windGain: shared.uWindGain};
}
