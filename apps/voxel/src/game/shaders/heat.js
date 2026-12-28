/**
 * Heat shimmer (owner msg 295: no white speckle, no sparkle). The scene seen through hot air over lava, like looking across a hot road: the
 * colour is read a little to one side of where it belongs, by an offset that is a smooth, slow, low frequency field of the WORLD position
 * (not of the screen) and of the time, with the pattern drifting upward. A world feature therefore moves by at most the amplitude when the
 * camera turns in place, and the effect has no pixel noise at all.
 *
 * The offset is zero near the eye (the held item and close walls stay crisp), grows to full strength by HEAT_FAR blocks, and is zero on the sky.
 * post.js runs a half size pass that writes the offset (it needs the depth, which the held item clears), and the composite reads it.
 *
 * The JS functions are the reference for the GLSL below (same constants and formulas); tests/heat294.mjs runs their examples.
 */

/** Largest offset, as a share of the screen (a gentle wobble, not a funhouse): the owner's ceiling is about 0.004. */
export const HEAT_MAX_OFFSET = 0.004;
/** Distances (blocks) from the eye: no effect within NEAR (the hand, nearby walls stay crisp), the full effect from FAR. */
export const HEAT_NEAR = 6, HEAT_FAR = 25;
/** Blocks per second the pattern rises (hot air goes up). */
export const HEAT_RISE = 1.2;
/** Spatial frequencies (radians per block) of the two waves of each axis: wavelengths of 10 to 57 blocks, so the wobble is broad. */
const FREQ = {a: [0.21, 0.37, 0.13], b: [0.31, 0.5, 0.17], c: [0.23, 0.41, 0.11], d: [0.29, 0.6, 0.19]};
/** Phase shifts (radians) that keep the four waves from lining up, the weight of each second wave, and the sideways breathing (radians per second). */
const PHASE_B = 1.7, PHASE_C = 2.3, SECOND_WAVE = 0.5, BREATH = 0.4;

/**
 * Pure function. GLSL smoothstep.
 *
 * @param {number} a - lower edge @param {number} b - upper edge @param {number} x
 * @returns {number} 0..1
 * @example smooth(6, 25, 6) // 0
 * @example smooth(6, 25, 15.5) // 0.5
 * @example smooth(6, 25, 40) // 1
 */
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Pure function. How strongly the shimmer works at a distance: the biome's strength times the ceiling, ramped from nothing at HEAT_NEAR to full at HEAT_FAR, none on the sky.
 *
 * @param {number} strength - 0..1 (the biome's `heat`, eased in and out by the probe)
 * @param {number} distance - blocks from the eye to the pixel
 * @param {boolean} [sky=false] - the pixel shows the sky (no depth)
 * @returns {number} the largest offset (share of the screen) at that pixel
 * @example heatAmplitude(1, 3) // 0 (the hand and the wall next to you stay crisp)
 * @example heatAmplitude(1, 15.5) // 0.002 (half way up the ramp)
 * @example heatAmplitude(0.5, 60) // 0.002 (full ramp, half the biome's strength)
 * @example heatAmplitude(1, 60, true) // 0 (sky)
 */
export function heatAmplitude(strength, distance, sky = false) {
  return sky ? 0 : strength * HEAT_MAX_OFFSET * smooth(HEAT_NEAR, HEAT_FAR, distance);
}

/**
 * Pure function. The shimmer field at a world position and time: two axes, each a sum of two sines of the position (the pattern slides up
 * HEAT_RISE blocks a second), scaled so it never leaves -1..1.
 *
 * @param {number[]} p - world [x, y, z] in blocks @param {number} time - seconds
 * @returns {number[]} [fx, fy], each in [-1, 1]
 * @example heatField([0, 0, 0], 0) // [0.3306, 0.4971] (about: sin(1.7) / 3 and sin(2.3) / 1.5)
 * @example heatField([10, 5, 3], 2).every(v => Math.abs(v) <= 1) // true
 */
export function heatField([x, y, z], time) {
  const py = y - HEAT_RISE * time, wave = (f, a, b, c, shift) => Math.sin(f[0] * a + f[1] * b + f[2] * c + shift);
  const fx = wave(FREQ.a, x, py, z, BREATH * time) + SECOND_WAVE * wave(FREQ.b, z, -py, x, PHASE_B);
  const fy = wave(FREQ.c, z, py, -x, PHASE_C) + SECOND_WAVE * wave(FREQ.d, x, py, z, 0);
  return [fx / (1 + SECOND_WAVE), fy / (1 + SECOND_WAVE)];
}

/**
 * Pure function. The screen offset (share of the screen, [x, y]) of a pixel: the field at its world position times the amplitude at its distance.
 *
 * @param {number} strength - 0..1 @param {number[]} eye - world [x, y, z] of the camera @param {number[]} rel - the pixel's world position minus the eye
 * @param {number} time - seconds @param {boolean} [sky=false]
 * @returns {number[]} [dx, dy] in screen shares, each at most HEAT_MAX_OFFSET in size
 * @example heatOffset(1, [0, 0, 0], [30, 0, 0], 0).every(v => Math.abs(v) <= 0.004) // true
 * @example heatOffset(1, [0, 0, 0], [2, 0, 0], 0) // [0, 0] (too near)
 * @example heatOffset(0, [0, 0, 0], [40, 0, 0], 0) // [0, 0] (no heat here)
 */
export function heatOffset(strength, eye, rel, time, sky = false) {
  const amp = heatAmplitude(strength, Math.hypot(...rel), sky);
  const [fx, fy] = heatField([eye[0] + rel[0], eye[1] + rel[1], eye[2] + rel[2]], time);
  return [amp * fx, amp * fy];
}

const g = n => n.toFixed(4);
const vec3 = f => `vec3(${f.map(g).join(", ")})`;

/**
 * GLSL (mirrors heatAmplitude and heatField). `heatOffset(strength, dist, world, time)` returns the screen offset. Needs no uniforms of its own.
 */
export const HEAT_GLSL = `
float heatWave(vec3 f, float a, float b, float c, float shift) { return sin(f.x * a + f.y * b + f.z * c + shift); }
vec2 heatField(vec3 p, float t) {
  float py = p.y - ${g(HEAT_RISE)} * t;
  float fx = heatWave(${vec3(FREQ.a)}, p.x, py, p.z, ${g(BREATH)} * t) + ${g(SECOND_WAVE)} * heatWave(${vec3(FREQ.b)}, p.z, -py, p.x, ${g(PHASE_B)});
  float fy = heatWave(${vec3(FREQ.c)}, p.z, py, -p.x, ${g(PHASE_C)}) + ${g(SECOND_WAVE)} * heatWave(${vec3(FREQ.d)}, p.x, py, p.z, 0.0);
  return vec2(fx, fy) / ${g(1 + SECOND_WAVE)};
}
vec2 heatOffset(float strength, float dist, vec3 world, float t) {
  float amp = strength * ${g(HEAT_MAX_OFFSET)} * smoothstep(${g(HEAT_NEAR)}, ${g(HEAT_FAR)}, dist);
  return amp * heatField(world, t);
}`;
