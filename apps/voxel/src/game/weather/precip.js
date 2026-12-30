/**
 * Falling things around the camera, all moved in the vertex shader (the CPU only sets a clock, the box centre and strengths):
 *   rain streaks and blown sand: thin quads in a box that follows the camera, slanted by the wind (dropfield.js: the drift is added up on the CPU in float64
 *     and everything the shader gets is small and camera-relative, so the drops fall straight through the same world spots at any clock and any distance from the origin);
 *   snowflakes: square pixel flakes (a few sizes, some of them a small plus), swaying and fluttering, snapped to the pixel grid, each drawn
 *     as a quad swept from where it was on screen in the last drawn frame (motion blur, effects/blur.js);
 * Raindrop rings on water and puddles are not particles: the chunk shader draws them as ripples in the surface normal (wet.js rainRings).
 * Everything reads the rain heightmap (heightmap.js): a drop below the top of its column is under a roof and is not drawn, so it never rains indoors.
 * Counts scale with the "Weather particles" setting (a draw range over a buffer of random seeds), and with the strength of the weather (each
 * particle has a threshold, so light rain is a thin sample of heavy rain).
 */
import * as THREE from "three";
import {HEIGHT_GLSL, WINDOW} from "./heightmap.js";
import {COVER_GLSL} from "./cover.js";
import {DROP_GLSL, advanceDrift, cornerMod, wrap} from "./dropfield.js";
import {STREAK_VERT_GLSL, STREAK_FRAME_GLSL, STREAK_FRAG_GLSL, particleQuads, spreadToCorners} from "../effects/blur.js";
import {FRAME_GLSL} from "../shaders/frame.js";
import {splitPoint} from "../origin.js";

/** Buffer sizes (the most particles drawn at the densest setting) and boxes (width and depth, height, in blocks) around the camera. */
export const RAIN_MAX = 9000, SNOW_MAX = 6000, SAND_MAX = 5000;
/** Boxes: the wide one holds the rain you see across the street, the NEAR one is a small box about twenty times denser so that there are drops close to you (the wide box alone has about one drop in 13 blocks of air). */
export const RAIN_BOX = [44, 30, 44], NEAR_BOX = [12, 10, 12];
const SNOW_BOX = [40, 26, 40], SAND_BOX = [34, 16, 34];
/** Drops of the near box at the densest setting, and at the default one. */
const NEAR_MAX = 4800; export const NEAR_COUNT = 2400;
/** The wide box's default count of rain drops. */
export const RAIN_COUNT = RAIN_MAX / 2;
/** Rain: fall speed (blocks per second), streak length, sideways speed at full wind, width in screen pixels. Sand: speeds and sizes of the blown grains. */
export const RAIN = {fall: 27, length: 1.9, lean: 16, width: 1}, SAND = {fall: 1.6, length: 1.5, lean: 19, width: 2};
/** Rain streak opacity at full strength: one pixel wide lines need this much to read against a bright sky at 960 x 540. */
const RAIN_ALPHA = 0.9;
/**
 * A streak is a motion blurred drop: opaque at the head, fading to RAIN_TAIL of that at the tail (it was 0.35, which left a hard bright bar), in ALPHA_STEPS levels.
 * Its colour takes a share (RAIN_TINT, SAND_TINT) of the horizon colour of the sky (the hue only: the brightness is the day's, `light`): at dusk the drops are pink, not the same cold white as at noon.
 */
const RAIN_TAIL = 0.15, RAIN_TINT = 0.55, SAND_TINT = 0.3;
/** Rain and sand colours as screen values (the shader multiplies them by the light level and tone maps). */
const RAIN_COLOR = [0.72, 0.8, 0.92], SAND_COLOR = [0.86, 0.7, 0.45], SNOW_COLOR = [0.97, 0.99, 1.0];
/** Snow: fall speed range and sway in blocks, flake size in blocks and the most it grows on screen (pixels). */
const SNOW_FALL = [1.3, 1.7], FLAKE_FALL = 1.5, SNOW_SWAY = 0.9, FLAKE_SIZE = 0.1, FLAKE_MAX_PX = 7, FLAKE_MIN_PX = 2;
/** Flakes: the share that are a plus (a cross of five pixels, drawn at three pixels or more), the flutter (how far the fall speed and the brightness swing, and how fast), and the alpha steps of the rain streaks. */
const FLAKE_PLUS_SHARE = 0.3, PLUS_MIN_PX = 3, FLUTTER_FALL = 0.18, FLUTTER_ALPHA = 0.3, FLUTTER_RATE = 2.5, ALPHA_STEPS = 6;
/** The share of the box width where drops fade out at its sides, and of its height at the top and bottom (5 and 4 blocks in the wide box). */
const SIDE_FADE = 5 / 44, VERTICAL_FADE = 4 / 30;
/**
 * A drop that is nearer than WIDEN_AT blocks is drawn wider in proportion (1 pixel at WIDEN_AT, 2 at half of it): a real drop is the same size
 * near and far, so on screen it grows as it comes close. A drop fades in between CLEAR_FROM and CLEAR_TO blocks from the camera: the ones
 * closer than that would be bars across the picture, and there the drops hit the lens.
 */
const WIDEN_AT = 6, CLEAR_FROM = 0.5, CLEAR_TO = 1.6;
/**
 * Inside a vehicle's cab (an assembly with a roof over the seat, weather/index.js `cabRadius`) the rain falls outside the glass: drops closer to the
 * camera than the cab radius are hidden, and they fade in over CAB_FADE blocks beyond it. Zero radius = not in a cab. (A fixed ball around the eye, not the hull shape.)
 */
const CAB_FADE = 1.5;
const CAB_GLSL = `
uniform float uCab;
float cabClear(float dist) { return uCab <= 0.0 ? 1.0 : smoothstep(uCab, uCab + ${CAB_FADE.toFixed(1)}, dist); }`;

/**
 * Both faces of a streak quad are drawn. The vertex shader lays the quad out as head-left, head-right, tail-left and the index order makes the triangle
 * clockwise on the screen whatever way the streak points, so the default (front faces only) culled every rain and sand streak: the particles were never
 * drawn at all and only the far curtains of the weather dome showed (tests/rainfx295.mjs checks the winding).
 */
export const STREAK_SIDE = THREE.DoubleSide;

const STREAK_VERT = `
attribute vec4 seed; attribute vec2 corner;
uniform float uTime, uStrength, uLength, uWidthPx, uResY;
uniform vec3 uBox, uVel, uDrift, uLowMod, uLowMap; uniform vec2 uAspect, uFade;
varying float vAlpha;
${HEIGHT_GLSL}
${COVER_GLSL}
${CAB_GLSL}
${DROP_GLSL}
void main() {
  float k = speedFactor(seed.w);
  vec3 vel = uVel * k;
  vec3 rel = boxSpot(seed.xyz, k, uDrift, uLowMod, uBox); // in the box, from its corner
  vec3 head = rel - uBox * 0.5; // from the camera (exact: the corner is the camera minus half a box)
  vec3 tail = head - normalize(vel) * uLength * (0.7 + 0.6 * seed.w);
  vec3 map = uLowMap + rel; // the world position as the heightmap reads it: x and z modulo the window, y absolute
  mat3 turn = mat3(viewMatrix); // the view without the camera's position, which is a huge number far out
  vec4 ch = projectionMatrix * vec4(turn * head, 1.0), ct = projectionMatrix * vec4(turn * tail, 1.0);
  float open = softOpen(map, vel.xz, -vel.y); // 0 under a roof, 1 in the open, between at a roof's edge (cover.js; the wind blows rain a few blocks in under a roof on the windward side)
  float visible = step(fract(seed.x * 37.17 + seed.z * 91.7), uStrength * 1.1 * open); // the edge of a roof thins the drops out (a drop is either there or not) and does not dim them
  float side = min(min(rel.x, uBox.x - rel.x), min(rel.z, uBox.z - rel.z)) / uFade.x;
  float vert = min(rel.y, uBox.y - rel.y) / uFade.y;
  float dist = length(head);
  float far = 1.0 - smoothstep(0.55, 1.0, dist / (uBox.x * 0.5));
  float lens = smoothstep(${CLEAR_FROM.toFixed(1)}, ${CLEAR_TO.toFixed(1)}, dist);
  vAlpha = clamp(min(side, vert), 0.0, 1.0) * visible * far * lens * cabClear(dist) * (0.5 + 0.5 * seed.w) * mix(1.0, ${RAIN_TAIL.toFixed(2)}, corner.x);
  if (ch.w < 0.05 || ct.w < 0.05 || vAlpha <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vAlpha = 0.0; return; }
  vec2 sh = ch.xy / ch.w, st = ct.xy / ct.w;
  vec2 d = (st - sh) * uAspect;
  float l = length(d);
  vec2 dn = l > 1e-6 ? d / l : vec2(0.0, 1.0);
  vec2 nrm = vec2(-dn.y, dn.x) / uAspect;
  float widen = max(1.0, ${WIDEN_AT.toFixed(1)} / max(dist, 0.05));
  vec2 pos = mix(sh, st, corner.x) + nrm * corner.y * uWidthPx * widen / uResY;
  vec4 base = corner.x < 0.5 ? ch : ct;
  gl_Position = vec4(pos * base.w, base.z, base.w);
}`;

const STREAK_FRAG = `
uniform vec3 uColor, uHorizon; uniform float uLight, uAlpha, uTint;
varying float vAlpha;
void main() {
  float a = floor(vAlpha * ${ALPHA_STEPS}.0 + 0.5) / ${ALPHA_STEPS}.0;
  if (a <= 0.01) discard;
  vec3 sky = uHorizon / max(max(uHorizon.r, uHorizon.g), max(uHorizon.b, 0.05)); // the horizon's hue at full brightness
  gl_FragColor = vec4(mix(uColor, sky, uTint) * uLight, a * uAlpha);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

const FLAKE_VERT = `
attribute vec4 seed;
uniform float uTime, uPrevTime, uStrength, uScale; uniform vec3 uBox, uLowBox, uLowMap, uLowHi, uLowLo; uniform vec2 uWind, uWindOff, uPrevWindOff;
// uLowBox, uLowMap: the box's corner modulo the box and modulo the height map's window (the flakes wrap in the box, the map wraps in its window);
// uLowHi, uLowLo: the corner as world (hi, lo), shaders/frame.js
varying float vAlpha, vPlus;
${FRAME_GLSL}
${HEIGHT_GLSL}
${COVER_GLSL}
${CAB_GLSL}
${STREAK_VERT_GLSL}
${STREAK_FRAME_GLSL}
/**
 * Where a flake is at time t before it is wrapped into the box: its seed spot, the fall, the distance the wind has carried the snow (windOff,
 * summed on the CPU so a change of wind does not move every flake at once) and a sway. The fall speed swings by FLUTTER_FALL around its mean:
 * the height is the integral of that speed (so the flake never jumps, however long the clock has run).
 */
vec3 flakeAt(float t, vec2 windOff) {
  float rate = ${FLUTTER_RATE.toFixed(2)} * (0.6 + seed.y);
  float fall = ${SNOW_FALL[0].toFixed(2)} + seed.w * ${(SNOW_FALL[1] - SNOW_FALL[0]).toFixed(2)};
  vec3 p = seed.xyz * uBox;
  p.y -= fall * (t + ${FLUTTER_FALL.toFixed(2)} * sin(t * rate + seed.x * 40.0) / rate);
  p.xz += windOff + vec2(sin(t * (0.4 + 0.5 * seed.y) + seed.x * 31.0), cos(t * (0.35 + 0.5 * seed.w) + seed.z * 27.0)) * ${SNOW_SWAY.toFixed(2)};
  return p;
}
void main() {
  float flutter = sin(uTime * ${FLUTTER_RATE.toFixed(2)} * (0.6 + seed.y) + seed.x * 40.0);
  vec3 p = flakeAt(uTime, uWindOff);
  vec3 rel = mod(p - uLowBox, uBox);
  vec3 world = frameFromSplit(uLowHi, uLowLo) + rel; // the frame position
  vec3 prevWorld = world - (p - flakeAt(uPrevTime, uPrevWindOff)); // the flake's own motion since the last frame, unaffected by the box wrap
  vec4 mv = vec4(viewFromFrame(world), 1.0);
  float open = softOpen(uLowMap + rel, uWind, ${FLAKE_FALL.toFixed(2)});
  float visible = step(fract(seed.x * 53.1 + seed.z * 17.9), uStrength * 1.1 * open);
  float side = min(min(rel.x, uBox.x - rel.x), min(rel.z, uBox.z - rel.z)) / ${(SIDE_FADE * 44).toFixed(1)};
  float vert = min(rel.y, uBox.y - rel.y) / ${(VERTICAL_FADE * 30).toFixed(1)};
  vAlpha = clamp(min(side, vert), 0.0, 1.0) * visible * cabClear(length(mv.xyz)) * (0.6 + 0.4 * seed.w) * (1.0 - ${FLUTTER_ALPHA.toFixed(2)} * (0.5 + 0.5 * flutter));
  float px = clamp(floor(${FLAKE_SIZE.toFixed(3)} * (0.6 + 0.8 * seed.w) * uScale / -mv.z), ${FLAKE_MIN_PX.toFixed(1)}, ${FLAKE_MAX_PX.toFixed(1)});
  vPlus = step(fract(seed.y * 7.31), ${FLAKE_PLUS_SHARE.toFixed(2)}) * step(${PLUS_MIN_PX.toFixed(1)}, px);
  // the flake steps from pixel to pixel: its centre is snapped to the pixel grid
  gl_Position = streakCornerFrame(world, prevWorld, vPlus > 0.5 ? 3.0 * floor(px / 3.0) : px, position.xy, 1.0);
}`;

const FLAKE_FRAG = `
uniform vec3 uColor; uniform float uLight;
varying float vAlpha, vPlus;
${STREAK_FRAG_GLSL}
void main() {
  vec2 pc = streakCoord(); // the spot on the flake's square, along its sweep
  if (vAlpha <= 0.01 || pc.x < 0.0 || pc.y < 0.0 || pc.x > 1.0 || pc.y > 1.0) discard;
  if (vPlus > 0.5) { // a plus: the middle row and the middle column of a 3 x 3 square
    vec2 q = min(floor(pc * 3.0), 2.0);
    if (q.x != 1.0 && q.y != 1.0) discard;
  }
  gl_FragColor = vec4(uColor * uLight, vAlpha * 0.9 * vStreakShare);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

/** Pure function. A [r, g, b] list as a THREE.Vector3. @example vec3Of([1, 0, 0]).x // 1 */
const vec3Of = c => new THREE.Vector3(c[0], c[1], c[2]);

/** Command (allocates). Quad streaks: `count` random seeds, 4 vertices each (corner = [0 head | 1 tail, -1 | +1 side]). */
function streakGeometry(count) {
  const seed = new Float32Array(count * 16), corner = new Float32Array(count * 8), index = new Uint32Array(count * 6);
  for (let i = 0; i < count; i++) {
    const s = [Math.random(), Math.random(), Math.random(), Math.random()];
    [[0, -1], [0, 1], [1, -1], [1, 1]].forEach((c, k) => { seed.set(s, (i * 4 + k) * 4); corner.set(c, (i * 4 + k) * 2); });
    index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 12), 3));
  geo.setAttribute("seed", new THREE.BufferAttribute(seed, 4));
  geo.setAttribute("corner", new THREE.BufferAttribute(corner, 2));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  return geo;
}

/** The falling things of one scene. */
export class Precipitation {
  /**
   * @param {THREE.Scene} scene
   * @param {THREE.Texture} heightTexture - the rain heightmap (heightmap.js)
   * @param {import("../effects/blur.js").MotionFrame} motion - the renderer's last-frame camera: snowflakes streak with their screen motion
   * @param {{uHorizon: {value: THREE.Vector3}}} sky - the renderer's shared uniforms: the horizon colour tints the streaks
   */
  constructor(scene, heightTexture, motion, sky) {
    const heightUniform = {value: heightTexture}; // the one uniform the three materials share
    const material = (vertexShader, fragmentShader, uniforms, side = THREE.FrontSide) => new THREE.ShaderMaterial({vertexShader, fragmentShader, transparent: true, depthWrite: false, side,
      uniforms: {uHeight: heightUniform, uTime: {value: 0}, uCentre: {value: new THREE.Vector3()}, uStrength: {value: 0}, uLight: {value: 1}, uCab: {value: 0}, ...uniforms}});
    const streakUniforms = (box, color, p, tint) => ({uHorizon: sky.uHorizon, uTint: {value: tint}, uBox: {value: new THREE.Vector3(...box)}, uDrift: {value: new THREE.Vector3()}, uLowMod: {value: new THREE.Vector3()}, uLowMap: {value: new THREE.Vector3()}, uVel: {value: new THREE.Vector3(0, -p.fall, 0)}, uLength: {value: p.length}, uWidthPx: {value: p.width},
      uFade: {value: new THREE.Vector2(box[0] * SIDE_FADE, box[1] * VERTICAL_FADE)}, uResY: {value: 540}, uAspect: {value: new THREE.Vector2(1.78, 1)}, uColor: {value: vec3Of(color)}, uAlpha: {value: RAIN_ALPHA}});
    this.rain = new THREE.Mesh(streakGeometry(RAIN_MAX), material(STREAK_VERT, STREAK_FRAG, streakUniforms(RAIN_BOX, RAIN_COLOR, RAIN, RAIN_TINT), STREAK_SIDE));
    this.nearRain = new THREE.Mesh(streakGeometry(NEAR_MAX), material(STREAK_VERT, STREAK_FRAG, streakUniforms(NEAR_BOX, RAIN_COLOR, RAIN, RAIN_TINT), STREAK_SIDE));
    this.sand = new THREE.Mesh(streakGeometry(SAND_MAX), material(STREAK_VERT, STREAK_FRAG, {...streakUniforms(SAND_BOX, SAND_COLOR, SAND, SAND_TINT), uAlpha: {value: 0.75}}, STREAK_SIDE));
    const flakes = particleQuads(SNOW_MAX);
    flakes.setAttribute("seed", new THREE.BufferAttribute(spreadToCorners(new Float32Array(SNOW_MAX * 4).map(Math.random), 4, new Float32Array(SNOW_MAX * 16), 0, SNOW_MAX), 4));
    this.snow = new THREE.Mesh(flakes, material(FLAKE_VERT, FLAKE_FRAG, {uBox: {value: new THREE.Vector3(...SNOW_BOX)}, uLowBox: {value: new THREE.Vector3()}, uLowMap: {value: new THREE.Vector3()}, uLowHi: {value: new THREE.Vector3()}, uLowLo: {value: new THREE.Vector3()}, uCamLocal: sky.uCamLocal, uOrigin: sky.uOrigin, uWind: {value: new THREE.Vector2()}, uScale: {value: 600}, uColor: {value: vec3Of(SNOW_COLOR)},
      uPrevTime: {value: 0}, uWindOff: {value: new THREE.Vector2()}, uPrevWindOff: {value: new THREE.Vector2()}, ...motion.uniforms}));
    this.drift = {rain: [0, 0, 0], near: [0, 0, 0], sand: [0, 0, 0]}; this.driftTime = null; // the distance the rain and the sand have been carried (float64, wrapped), and the clock it was added up to
    this.snowTime = null; // the clock of the last update: the wind offset grows by wind * time between updates
    motion.onEnd(() => { const u = this.snow.material.uniforms; u.uPrevTime.value = u.uTime.value; u.uPrevWindOff.value.copy(u.uWindOff.value); });
    this.parts = [this.rain, this.nearRain, this.sand, this.snow];
    for (const [mesh, order] of [[this.rain, 4], [this.nearRain, 4], [this.sand, 4], [this.snow, 4]]) { mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = order; scene.add(mesh); }
    this.rainMax = RAIN_MAX; this.sandMax = SAND_MAX;
  }

  /**
   * Command. Sets everything for this frame.
   *
   * @param {object} f
   * @param {number} f.time - seconds on a clock that only grows
   * @param {number[]} f.centre - [x, y, z] camera position
   * @param {number} f.rain @param {number} f.snow @param {number} f.sand - strengths 0..1
   * @param {number[]} f.wind - [x, z] wind velocity, blocks per second at full strength is its length times the lean constants (unit direction times 0..1 speed)
   * @param {number} f.light - 0..1 how bright the day is (rain is dark at night)
   * @param {number} f.density - the particle setting, 0.25..2 (1 = default counts)
   * @param {number} f.cab - radius (blocks) of the cab around the camera that keeps the rain out, 0 when the camera is not in one
   * @param {number} f.resY @param {number} f.aspect - drawing buffer height in pixels and its aspect ratio
   */
  update(f) {
    const set = (mesh, strength, max, base) => {
      mesh.visible = strength > 0.005;
      const u = mesh.material.uniforms;
      u.uTime.value = f.time; u.uCentre.value.set(f.centre[0], f.centre[1], f.centre[2]); u.uStrength.value = strength; u.uLight.value = f.light; u.uCab.value = f.cab;
      const count = Math.floor(Math.min(max, base * f.density));
      if (mesh.geometry.index) mesh.geometry.setDrawRange(0, count * 6);
      else mesh.geometry.setDrawRange(0, count);
      return u;
    };
    const dt = this.driftTime === null ? 0 : Math.max(0, f.time - this.driftTime); this.driftTime = f.time;
    /** Moves the drift of one streak mesh on by dt at its velocity and gives the shader the small numbers (see dropfield.js). */
    const place = (name, u, box, p) => {
      const velocity = [f.wind[0] * p.lean, -p.fall, f.wind[1] * p.lean], drift = this.drift[name] = advanceDrift(this.drift[name], velocity, dt, box), low = cornerMod(f.centre, box);
      u.uVel.value.set(...velocity); u.uDrift.value.set(...drift); u.uLowMod.value.set(...low);
      u.uLowMap.value.set(wrap(f.centre[0] - box[0] / 2, WINDOW), f.centre[1] - box[1] / 2, wrap(f.centre[2] - box[2] / 2, WINDOW));
      u.uResY.value = f.resY; u.uAspect.value.set(f.aspect, 1);
    };
    place("rain", set(this.rain, f.rain, RAIN_MAX, RAIN_COUNT), RAIN_BOX, RAIN);
    place("near", set(this.nearRain, f.rain, NEAR_MAX, NEAR_COUNT), NEAR_BOX, RAIN);
    place("sand", set(this.sand, f.sand, SAND_MAX, SAND_MAX / 2), SAND_BOX, SAND);
    const su = set(this.snow, f.snow, SNOW_MAX, SNOW_MAX / 2);
    su.uWind.value.set(f.wind[0] * 3, f.wind[1] * 3); su.uScale.value = f.resY * 0.9;
    const low = f.centre.map((c, i) => c - SNOW_BOX[i] / 2), {hi, lo} = splitPoint(low);
    su.uLowBox.value.set(...cornerMod(f.centre, SNOW_BOX)); su.uLowMap.value.set(wrap(low[0], WINDOW), low[1], wrap(low[2], WINDOW)); su.uLowHi.value.set(...hi); su.uLowLo.value.set(...lo);
    const since = this.snowTime === null ? 0 : Math.max(0, f.time - this.snowTime);
    su.uWindOff.value.addScaledVector(su.uWind.value, since); this.snowTime = f.time;
  }

  /** Command. Removes everything from the scene and frees the GPU buffers. */
  dispose() { for (const m of this.parts) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } }
}
