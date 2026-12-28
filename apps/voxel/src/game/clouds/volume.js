/**
 * Volumetric clouds (graphics option "Volumetric clouds", owner msgs 254 and 282): the same clouds as the blocky layer (layer.js: same cells, same weather, same drift,
 * same fade over the climb into space), drawn as a soft volume instead of as boxes: a flat dark base, a rounded top, ragged edges, sun-facing sides bright and the far
 * side in shade, a silver rim looking toward the sun, and clouds that thin into the sky colour toward the horizon.
 *
 * The density is ONE function of a point in cloud space (the world minus the wind's drift, y unchanged) and nothing else: `density(q)` below, in GLSL (what is drawn)
 * and in JS (`densityAt`, what the fog at the eye reads and what the tests compare the GPU against). It is the layer's smooth cell thickness (bilinear over the cell
 * texture, so no steps between cells) shaped by a height profile, then eaten away by two octaves of TRUE 3D noise (a 32 x 32 x 32 tiling texture), so the inside of a
 * cloud has structure in all three directions. The camera is not an input. Owner msg 282: the first version took 3 to 12 steps from where the ray entered the slab, so
 * every pixel sampled the same heights (a stack of flat sheets) and the samples slid with the camera; it also shaded the fog inside a cloud from the blocky cells.
 *
 * The march is stable: a fixed step in blocks (MAX_STEPS only caps far, grazing rays), and the samples lie on planes perpendicular to the ray at multiples of the step
 * counted from the cloud-space origin, not from the camera or from where the ray enters the slab. Moving the camera along a ray moves none of its samples, and sideways
 * moves them by the move alone. There is no jitter and no screen-space noise (owner msg 159). The eye's position is reduced modulo the texture period (1024 blocks, which every
 * texture period divides) before it reaches the shader, so far from the origin the density keeps its precision; the ray's direction is built from the box's camera-relative corners.
 * Cost: a small occupancy texture (occupancyBytes: the thickest cell near each 32-block block) lets a ray leap over blocks with no cloud and over the heights above the clouds of
 * a block without taking a sample. The skipped samples would all have read 0, so the picture is the same; the loop's samples a pixel are a few, not the dozens the fixed step alone would take.
 * Depth: from outside the slab the proxy's near face is drawn, from inside its far faces, so terrain in front hides the clouds through the ordinary depth test.
 */
import * as THREE from "three";
import {keepAcrossWorlds} from "../scope.js";
import {SKY_GLSL} from "../shaders/common.js";
import {CELL, GRID, FADE_FROM, FADE_TO, HIGH_FROM, HIGH_TO, RAIN_GREY, BYTE, CLOUD_FOG_DENSITY, hash2} from "./cells.js";

/** Texels on a side of the 3D noise texture (it tiles in x, y and z). */
export const NOISE_SIZE = 32;
/** Blocks between noise lattice points in the two octaves (powers of two, so their periods, 512 and 256, divide the cell texture's 1024), their weights, and the second octave's offset (texture units). */
export const NOISE_SPACING = [16, 8], NOISE_WEIGHT = [0.6, 0.4], NOISE_SHIFT = 0.37;
/** The ray steps: this many blocks (the finest features are 4 blocks: the rise of the base and the fall of a thin top; a step of 4 drew bands along the rays, 2 shows none), and at most MAX_STEPS a ray (a grazing view crosses hundreds of blocks: its step grows, far and hazy). */
export const STEP_LENGTH = 2, MAX_STEPS = 128;
/** Optical depth per block of full density: a full-thickness cloud (SLAB blocks) seen from straight below is almost opaque. */
export const SIGMA = 0.14;
/** Height of a full-thickness cloud (blocks): a cloud's profile (flat base, rounded top) scales with the cell thickness over it. */
export const SLAB = 24;
/** Blocks toward the sun at which the density is read to tell how much of the sun a sample gets. */
const SUN_TAP = 6;
/** How much of the density the noise carves out, and how far the density rises over the carved shape (the contrast). */
const ERODE = 0.5, GAIN = 1.7;
/** The rise from the flat base to the body of a cloud takes this many blocks (as long as a step, so a ray cannot jump across it and draw a band). */
const BASE_SOFT = 4;
/** The cell texture covers this many blocks (it tiles): GRID cells of CELL blocks. */
export const PERIOD = GRID * CELL;
/** Cells on a side of an occupancy block (the leaping, see the loop), its width in blocks, and the most turns of the loop (a sample or a leap each). */
export const COARSE = 2, COARSE_BLOCKS = COARSE * CELL, LOOP_MAX = 2 * MAX_STEPS + 2;
/** Transmittance under which a ray stops (the rest of the cloud cannot show). */
const OPAQUE = 0.05;
/** Fog at the eye: the density (0..1) where it starts and where it is complete, and the distance (blocks) of the six extra taps that smooth it. */
const FOG_FROM = 0.05, FOG_FULL = 0.55, FOG_TAP = 5;

const f1 = x => x.toFixed(1);
/** GLSL: the density of a point of cloud space. Shared by the drawing shader and the test probe (probe.js), so both read one function. Needs uCells, uNoise and uBaseY. */
export const DENSITY_GLSL = `
uniform highp sampler2D uCells;
uniform highp sampler3D uNoise;
uniform float uBaseY;
const float SLAB = ${f1(SLAB)};
/** The cell texture at a point: x level, y rain grey, z tint, w smooth thickness (0..1, bilinear between cells). */
vec4 cellField(vec2 xz) { return textureLod(uCells, xz * ${(1 / PERIOD).toFixed(8)}, 0.0); }
/** Height profile at a height h over the base where the thickness is tau: flat base, rounded top, thin where tau is low. */
float shape(float tau, float h) {
  float v = h / max(tau * SLAB, 0.001);
  return smoothstep(0.0, ${f1(BASE_SOFT)}, h) * (1.0 - smoothstep(0.5, 1.0, v)) * smoothstep(0.0, 0.12, tau);
}
/** Two octaves of 3D value noise at a point, 0..1. */
float cloudNoise(vec3 q) {
  vec3 p = vec3(q.x, q.y - uBaseY, q.z);
  return ${NOISE_WEIGHT[0]} * textureLod(uNoise, p * ${(1 / (NOISE_SPACING[0] * NOISE_SIZE)).toFixed(8)}, 0.0).r + ${NOISE_WEIGHT[1]} * textureLod(uNoise, p * ${(1 / (NOISE_SPACING[1] * NOISE_SIZE)).toFixed(8)} + ${NOISE_SHIFT}, 0.0).r;
}
/** Density 0..1 of the point q with the cell field c there; n gets the noise (0 where there is no cloud body). */
float density(vec3 q, vec4 c, out float n) {
  float body = shape(c.a, q.y - uBaseY);
  n = 0.0;
  if (body <= 0.0) return 0.0;
  n = cloudNoise(q);
  return clamp((body - ${ERODE} * (1.0 - n)) * ${GAIN}, 0.0, 1.0);
}
/** One interval of a ray: the planes perpendicular to the ray at multiples of dt from the origin cut it into intervals; interval k0 + i, clipped to [tNear, tFar]. Returns its length (0 past the end) and its middle t. */
float interval(float i, float s0, float dt, float k0, float tNear, float tFar, out float t) {
  float a = max(tNear, (k0 + i) * dt - s0), b = min(tFar, (k0 + i + 1.0) * dt - s0);
  t = 0.5 * (a + b);
  return max(b - a, 0.0) * step(a, tFar - 1e-4);
}`;

const VERT = `
uniform float uBaseY, uReach;
out vec3 vDir;
void main() {
  // the proxy: a box as wide as the layer's reach around the camera, as tall as the slab, its inside faces drawn so every ray that can cross the slab has a fragment.
  // Built relative to the camera (small numbers), so the direction of a ray keeps its precision however far from the origin the camera is.
  vDir = vec3(position.x * 2.0 * uReach, mix(uBaseY, uBaseY + SLAB_HEIGHT, position.y + 0.5) - cameraPosition.y, position.z * 2.0 * uReach);
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * vDir, 1.0);
  if (gl_Position.w > 0.0) gl_Position.z = min(gl_Position.z, gl_Position.w * 0.99999);
}`.replace("SLAB_HEIGHT", f1(SLAB));

const FRAG = `
precision highp float;
layout(location = 0) out highp vec4 outColor;
#define gl_FragColor outColor
uniform float uReach, uCloudFog, uFlash, uShare, uDay, uStepLength;
uniform vec3 uCloudFogColor, uFlashDir;
uniform highp sampler2D uOccupied; // one texel a COARSE x COARSE block of cells: the thickest cell within one cell of it, 0..1 (nearest, tiling)
uniform vec3 uEyeLocal; // the eye in cloud space with x and z reduced modulo the texture period: exact, and all the samples are taken from it
uniform vec3 uEyePhase; // the eye in cloud space, not reduced: only the phase of the sample planes (the same planes whatever the camera does) reads it
in vec3 vDir;
${SKY_GLSL}
${DENSITY_GLSL}

void main() {
  vec3 rd = normalize(vDir);
  // the part of the ray inside the slab and inside the reach
  float tNear = 0.0, tFar = uReach / max(length(rd.xz), 0.0001), eyeY = uEyeLocal.y, top = uBaseY + SLAB;
  if (abs(rd.y) < 0.0001) { if (eyeY < uBaseY || eyeY > top) discard; }
  else {
    float a = (uBaseY - eyeY) / rd.y, b = (top - eyeY) / rd.y;
    tNear = max(tNear, min(a, b)); tFar = min(tFar, max(a, b));
  }
  if (tFar <= tNear) discard;
  // fade by distance, from far above and with the share of the clouds seen (the climb into space), as the blocky layer does
  float fade = (1.0 - smoothstep(${HIGH_FROM.toFixed(1)}, ${HIGH_TO.toFixed(1)}, eyeY - top)) * uShare;
  if (fade < 0.004) discard;

  float dt = max(uStepLength, (tFar - tNear) / ${f1(MAX_STEPS)});
  float s0 = dot(uEyePhase, rd), k0 = floor((s0 + tNear) / dt);
  vec3 lit = mix(vec3(1.0), uHorizon * 1.4 + 0.1, uDusk * 0.6);
  vec3 shade = mix(lit * vec3(0.72, 0.78, 0.92), uZenith * 2.0, 0.15);
  float sd = max(dot(rd, uSunDir), 0.0);
  float phase = 1.0 + 1.6 * pow(sd, 8.0);                         // light scatters forward: brighter looking toward the sun
  float dayLight = (0.55 + 0.45 * uDay + 0.3 * uDusk) * mix(1.0, 0.04, uNight);

  float trans = 1.0, tSum = 0.0, aSum = 0.0, kk = 0.0; // kk: the interval the loop is at, counted from the first
  vec3 acc = vec3(0.0);
  int taken = 0, dense = 0, leaps = 0;
  for (int it = 0; it < ${LOOP_MAX}; it++) {
    float t, len = interval(kk, s0, dt, k0, tNear, tFar, t);
    if (len <= 0.0) break;
    kk += 1.0;
    vec3 q = uEyeLocal + rd * t;
    float reach = textureLod(uOccupied, q.xz * ${(1 / PERIOD).toFixed(8)}, 0.0).r * SLAB, h = q.y - uBaseY; // the tallest cloud within a cell of this block of cloud space
#ifdef NO_LEAP
    if (false) { // test hook: no leaping, to prove the picture is the same (vol.cjs leap)
#else
    if (h < 0.0 || h > reach) {
#endif
      // nothing here: leap to the first interval whose middle is past the block's edge along the ray, or past the moment the ray enters the height the clouds here reach (the skipped intervals would all have read 0)
      vec2 dir = vec2(rd.x >= 0.0 ? 1.0 : -1.0, rd.z >= 0.0 ? 1.0 : -1.0), edge = (floor(q.xz / ${f1(COARSE_BLOCKS)}) + step(0.0, dir)) * ${f1(COARSE_BLOCKS)};
      vec2 toEdge = (edge - q.xz) * dir / max(abs(rd.xz), 0.00001);
      float toBand = h < 0.0 ? (rd.y > 0.0 ? -h / rd.y : 1e9) : (rd.y < 0.0 ? (reach - h) / rd.y : 1e9);
      kk = max(kk, ceil((s0 + t + min(min(toEdge.x, toEdge.y), toBand)) / dt - 0.5) - k0);
      leaps++;
      continue;
    }
    taken++;
    vec4 f = cellField(q.xz);
    float n, dens = density(q, f, n);
    if (dens < 0.01) continue;
    dense++;
    // light: how much sun gets here (the smooth shape toward the sun), a dark base and a bright top, and a silver rim where the cloud is thin and the sun is behind it
    vec3 qs = q + uSunDir * ${f1(SUN_TAP)};
    float sunLeft = exp(-2.2 * shape(cellField(qs.xz).a, qs.y - uBaseY));
    float v = clamp((q.y - uBaseY) / max(f.a * SLAB, 0.001), 0.0, 1.0);
    vec3 ambient = mix(shade * 0.7, lit * 0.95, 0.25 + 0.75 * v) * mix(0.78, 1.08, n); // the lumps of the noise are lit and shaded a little
    float rim = pow(sd, 14.0) * (1.0 - dens) * 2.0;
    vec3 col = ambient * 0.6 + lit * sunLeft * (phase + rim) * 0.5;
    col = mix(col, vec3(${RAIN_GREY.join(", ")}) * (0.5 + 0.5 * sunLeft), f.g) * dayLight;
    float a = 1.0 - exp(-dens * len * ${SIGMA});
    acc += trans * a * col; tSum += trans * a * t; aSum += trans * a;
    trans *= 1.0 - a;
    if (trans < ${OPAQUE.toFixed(2)}) break; // the cloud has hidden what is behind it
  }
#ifdef COUNT_SAMPLES
  outColor = vec4(float(taken) / 255.0, float(dense) / 255.0, float(leaps) / 255.0, 1.0); // test hook (vol.cjs cost): samples taken, samples with cloud in them, leaps
  return;
#endif
  float alpha = 1.0 - trans;
  if (alpha < 0.004) discard;
  vec3 col = acc / alpha;
  // far clouds thin out and take the colour of the sky behind them: aerial perspective, by the horizontal distance of where the cloud is
  float far = tSum / max(aSum, 0.0001) * length(rd.xz);
  col = mix(col, fogSky(rd), smoothstep(uReach * 0.2, uReach * 0.9, far) * 0.7);
  alpha *= (1.0 - smoothstep(uReach * ${FADE_FROM}, uReach * ${FADE_TO}, far)) * fade;
  if (alpha < 0.004) discard;
  if (uFlash > 0.0) col += vec3(0.72, 0.8, 1.0) * uFlash * (0.35 + 1.4 * pow(max(dot(rd, uFlashDir), 0.0), 5.0)); // lightning: every cloud a little, those toward the strike strongly
  if (uCloudFog > 0.0) col = mix(col, uCloudFogColor, uCloudFog * (1.0 - exp(-tSum / max(aSum, 0.0001) * ${CLOUD_FOG_DENSITY}))); // from inside a cloud everything fades into it
  outColor = vec4(col, alpha);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

/**
 * Pure function (given the hash). The noise texture's bytes: NOISE_SIZE cubed random values from a fixed hash, so the clouds look the same for everyone.
 * Trilinear sampling of it is smooth value noise, and the texture repeats.
 *
 * @returns {Uint8Array} NOISE_SIZE ** 3 bytes, one channel, x fastest then z then y (the texture's x, y, z)
 *
 * @example noise3Bytes().length // 32768
 * @example noise3Bytes()[0] === noise3Bytes()[0] // true: the same every time
 */
export function noise3Bytes() {
  const out = new Uint8Array(NOISE_SIZE ** 3);
  for (let z = 0; z < NOISE_SIZE; z++) for (let y = 0; y < NOISE_SIZE; y++) for (let x = 0; x < NOISE_SIZE; x++) out[(z * NOISE_SIZE + y) * NOISE_SIZE + x] = Math.floor(hash2(x + 913 + 4099 * y, z - 271 - 7919 * y) * BYTE);
  return out;
}

/**
 * Pure function. Trilinear sample of a tiling single-channel 3D byte texture, as the GPU's LINEAR filter with repeat wrapping reads it (texel centres at half units).
 *
 * @param {Uint8Array} bytes - size ** 3, x fastest then y then z (a 3D texture's layout)
 * @param {number} size
 * @param {number} u @param {number} v @param {number} w - texture coordinates (1 is one period)
 * @returns {number} 0..1
 *
 * @example sample3(new Uint8Array(8).fill(255), 2, 0.3, 0.9, 5) // 1
 * @example sample3(Uint8Array.from([0, 255, 0, 255, 0, 255, 0, 255]), 2, 0.5, 0.1, 0.1) // 0.5 (halfway from the x texel 0 to 1)
 */
export function sample3(bytes, size, u, v, w) {
  const x = u * size - 0.5, y = v * size - 0.5, z = w * size - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z), fx = x - x0, fy = y - y0, fz = z - z0;
  const at = (i, j, k) => bytes[(((k % size) + size) % size * size + ((j % size) + size) % size) * size + ((i % size) + size) % size] / BYTE;
  const lerp = (a, b, t) => a + (b - a) * t;
  return lerp(lerp(lerp(at(x0, y0, z0), at(x0 + 1, y0, z0), fx), lerp(at(x0, y0 + 1, z0), at(x0 + 1, y0 + 1, z0), fx), fy),
    lerp(lerp(at(x0, y0, z0 + 1), at(x0 + 1, y0, z0 + 1), fx), lerp(at(x0, y0 + 1, z0 + 1), at(x0 + 1, y0 + 1, z0 + 1), fx), fy), fz);
}

/**
 * Pure function. The smooth thickness (0..1) of the clouds at a point: the alpha channel of the cell texture's bytes blended bilinearly between cell centres, as the GPU reads it.
 *
 * @param {Uint8Array} data - the cell texture, GRID x GRID RGBA bytes, cell (cx, cz) in texel (cx mod GRID, cz mod GRID)
 * @param {number} x @param {number} z - cloud space, blocks
 * @returns {number} 0..1
 *
 * @example thicknessAt(new Uint8Array(GRID * GRID * 4).fill(255), 5, -700) // 1
 */
export function thicknessAt(data, x, z) {
  const u = x / CELL - 0.5, v = z / CELL - 0.5, i = Math.floor(u), j = Math.floor(v), fx = u - i, fz = v - j, wrap = t => ((t % GRID) + GRID) % GRID;
  const at = (a, b) => data[(wrap(b) * GRID + wrap(a)) * 4 + 3] / BYTE;
  return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fz) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fz;
}

/**
 * Pure function. The occupancy texture's bytes: one texel per COARSE x COARSE block of cells, the thickest cell (the alpha byte) within one cell of the block, 0 where there is none.
 * A point of the block reads the cell texture bilinearly, so it sees at most that far and at most that thick: no density above that share of SLAB over the base, so a ray leaps
 * over the 0 blocks, and over the heights above that, without taking a sample (the shader's loop).
 *
 * @param {Uint8Array} data - the cell texture, GRID x GRID RGBA bytes (alpha: the thickness)
 * @returns {Uint8Array} (GRID / COARSE) ** 2 bytes
 *
 * @example occupancyBytes(new Uint8Array(GRID * GRID * 4)).every(v => v === 0) // true: no clouds, nothing to sample
 * @example (() => { const d = new Uint8Array(GRID * GRID * 4); d[3] = 200; return [occupancyBytes(d)[0], occupancyBytes(d)[GRID / COARSE - 1]]; })() // [200, 200]: the block holding cell (0, 0) and its neighbour across the wrap
 */
export function occupancyBytes(data) {
  const n = GRID / COARSE, out = new Uint8Array(n * n), wrap = t => ((t % GRID) + GRID) % GRID;
  for (let bz = 0; bz < n; bz++) for (let bx = 0; bx < n; bx++) {
    let most = 0;
    for (let j = -1; j <= COARSE; j++) for (let i = -1; i <= COARSE; i++) most = Math.max(most, data[(wrap(bz * COARSE + j) * GRID + wrap(bx * COARSE + i)) * 4 + 3]);
    out[bz * n + bx] = most;
  }
  return out;
}

/**
 * Pure function. The height profile of a cloud (the GLSL `shape`): 0 under the base and over the top, a soft rise to a full body, a rounded top.
 *
 * @param {number} tau - thickness 0..1 there
 * @param {number} h - height over the cloud base, blocks
 * @returns {number} 0..1
 *
 * @example shape(1, -1) // 0 (under the base)
 * @example shape(1, 8) // 1 (in the body of a full cloud)
 * @example shape(1, SLAB) // 0 (the top)
 * @example shape(0, 3) // 0 (no cloud)
 */
export function shape(tau, h) {
  const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const v = h / Math.max(tau * SLAB, 0.001);
  return step(0, BASE_SOFT, h) * (1 - step(0.5, 1, v)) * step(0, 0.12, tau);
}

/**
 * Pure function (given the data). The cloud density (the GLSL `density`) at a point of cloud space: the same field the shader draws, in JS, for the fog at the eye and for tests.
 *
 * @param {Uint8Array} cells - the layer's cell texture bytes
 * @param {Uint8Array} noise - noise3Bytes()
 * @param {number} baseY - the cloud base (world y)
 * @param {number[]} q - [x, y, z] in cloud space (the world minus the drift in x and z)
 * @returns {number} 0..1
 *
 * @example density(new Uint8Array(GRID * GRID * 4), noise3Bytes(), 224, [10, 230, 10]) // 0 (no cells, no cloud)
 */
export function density(cells, noise, baseY, q) {
  const body = shape(thicknessAt(cells, q[0], q[2]), q[1] - baseY);
  if (body <= 0) return 0;
  const p = [q[0], q[1] - baseY, q[2]], octave = (k, shift) => sample3(noise, NOISE_SIZE, p[0] / (NOISE_SPACING[k] * NOISE_SIZE) + shift, p[1] / (NOISE_SPACING[k] * NOISE_SIZE) + shift, p[2] / (NOISE_SPACING[k] * NOISE_SIZE) + shift);
  const n = NOISE_WEIGHT[0] * octave(0, 0) + NOISE_WEIGHT[1] * octave(1, NOISE_SHIFT);
  return Math.min(1, Math.max(0, (body - ERODE * (1 - n)) * GAIN));
}

export class VolumeClouds {
  /**
   * Command. Makes the proxy box and the material; the mesh starts hidden (CloudLayer.update shows it).
   *
   * @param {THREE.Scene} scene
   * @param {import("./layer.js").CloudLayer} layer - owner of the cell texture and the uniforms both ways of drawing share
   */
  constructor(scene, layer) {
    this.layer = layer;
    this.noiseData = noise3Bytes();
    this.noise = new THREE.Data3DTexture(this.noiseData, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE);
    this.noise.format = THREE.RedFormat; this.noise.type = THREE.UnsignedByteType;
    this.noise.minFilter = this.noise.magFilter = THREE.LinearFilter;
    this.noise.wrapS = this.noise.wrapT = this.noise.wrapR = THREE.RepeatWrapping;
    this.noise.unpackAlignment = 1; this.noise.needsUpdate = true;
    this.eyeLocal = new THREE.Vector3(); this.eyePhase = new THREE.Vector3();
    const n = GRID / COARSE; // the occupancy of the cell texture, rebuilt when the layer says the cells changed
    this.occupied = new THREE.DataTexture(new Uint8Array(n * n), n, n, THREE.RedFormat, THREE.UnsignedByteType);
    this.occupied.minFilter = this.occupied.magFilter = THREE.NearestFilter; this.occupied.wrapS = this.occupied.wrapT = THREE.RepeatWrapping; this.occupied.unpackAlignment = 1;
    this.dirty = true;
    this.uniforms = {...layer.uniforms, uNoise: {value: this.noise}, uOccupied: {value: this.occupied}, uEyeLocal: {value: this.eyeLocal}, uEyePhase: {value: this.eyePhase}, uStepLength: {value: STEP_LENGTH}};
    this.material = new THREE.ShaderMaterial({glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms,
      transparent: true, depthWrite: false, side: THREE.BackSide}); // a volume does not hide what is drawn after it (the weather dome's shafts)
    this.base = layer.uniforms.uBaseY.value;
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.material);
    this.mesh.frustumCulled = false; // placed by the shader
    this.mesh.visible = false;
    keepAcrossWorlds(this.mesh); // made on the first frame of a world that asks for it, used by every world after it (scope.js)
    scene.add(this.mesh);
  }

  /**
   * Query. The cloud density at a point of cloud space, from the layer's cell bytes as they are now (the same as the shader reads).
   *
   * @param {number[]} q - [x, y, z] cloud space
   * @returns {number} 0..1
   */
  densityAt(q) { return density(this.layer.data, this.noiseData, this.base, q); }

  /**
   * Command (test hook; the probe is its own chunk, loaded only when this is called). The GPU's density and optical depth along rays, see probe.js.
   *
   * @param {THREE.WebGLRenderer} renderer
   * @returns {Promise<{density: number, tau: number, taken: number}[]>}
   */
  async probe(renderer, rays, options) { return (await import("./probe.js")).probeRays(renderer, this, rays, options); }

  /**
   * Command. Per frame: chooses which faces of the proxy box are drawn (the near ones when the eye is above or below the slab, the far ones when it is inside), hands the
   * shader the eye in cloud space, and works out the fog of being inside a cloud.
   *
   * @param {number[]} eye - [x, y, z] world
   * @param {boolean} cellsChanged - the layer wrote cells since the last call (the occupancy is rebuilt)
   * @returns {number} 0..1, how deep the eye is in cloud: the density around it (seven taps, so the noise lumps do not flicker it), smoothed
   */
  update(eye, cellsChanged) {
    if (cellsChanged || this.dirty) { this.occupied.image.data.set(occupancyBytes(this.layer.data)); this.occupied.needsUpdate = true; this.dirty = false; }
    this.material.side = eye[1] < this.base || eye[1] > this.base + SLAB ? THREE.FrontSide : THREE.BackSide;
    const d = this.layer.drift, qx = eye[0] - d.x, qz = eye[2] - d.y, wrap = v => ((v % PERIOD) + PERIOD) % PERIOD;
    this.eyeLocal.set(wrap(qx), eye[1], wrap(qz));
    this.eyePhase.set(qx, eye[1], qz);
    if (eye[1] < this.base - FOG_TAP || eye[1] > this.base + SLAB + FOG_TAP) return 0;
    const taps = [[0, 0, 0], [FOG_TAP, 0, 0], [-FOG_TAP, 0, 0], [0, FOG_TAP, 0], [0, -FOG_TAP, 0], [0, 0, FOG_TAP], [0, 0, -FOG_TAP]];
    const mean = taps.reduce((s, o) => s + this.densityAt([qx + o[0], eye[1] + o[1], qz + o[2]]), 0) / taps.length;
    const k = Math.min(1, Math.max(0, (mean - FOG_FROM) / (FOG_FULL - FOG_FROM)));
    return k * k * (3 - 2 * k);
  }

  /** Command. Removes the volume and frees its buffers. */
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.material.dispose(); this.noise.dispose(); this.occupied.dispose(); }
}
