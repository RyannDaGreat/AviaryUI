/**
 * Phase offsets for patterns that run on the world position: waves, the net of light under water.
 *
 * A pattern like `cos(k . p + w t)` of a world position p = origin + frame position repeats only if the origin is a multiple of 2 PI / k, which it
 * is not (the origin moves in steps of 4096 blocks, origin.js). The shader holds the frame position, so the pattern would jump each time the origin moves.
 * The phase of the origin part, `k . origin` modulo 2 PI, is worked out here in float64 (exact: a float32 would lose it) and added in the shader as `uPhase[i]`.
 * Then the pattern is the same number wherever the origin is.
 *
 * SEMANTIC BINDING: wave-phase-terms (the manifest lists the members: this table, and the water code in shaders/chunk.js that reads `K_<name>` and `uPhase[PH_<name>]`)
 */
const TWO_PI = 2 * Math.PI;

/**
 * The fixed terms: name -> the wave vector [kx, kz] (radians per block) that the shader multiplies the world position with. The numbers are the ones of
 * waterSlope and caustic in shaders/chunk.js (which read them from here as `K_<name>`).
 */
export const PHASE_TERMS = {
  WAVE_0: [1.9, 0], WAVE_1: [3.3, 3.3], WAVE_2: [6.1, -2.3], WAVE_3: [0, 2.3], WAVE_4: [2.9, -2.9], WAVE_5: [3.7, 5.3],
  // caustic: q = world position * 1.3 (snapped to a 1/12 block grid, which the origin is a whole number of); its sin terms
  CAUSTIC_A: [2.1 * 1.3, 0], CAUSTIC_A_IN: [0, 1.7 * 1.3], CAUSTIC_B: [0, 2.3 * 1.3], CAUSTIC_B_IN: [1.9 * 1.3, 0],
};
/** Swell terms follow the wind: SWELL is the direction term (k = 0.9 * wind), SWELL_2 the second harmonic (2.3 * 0.9 * wind) plus 0.5 along z. */
const SWELL_K = 0.9, SWELL_HARMONIC = 2.3, SWELL_Z = 0.5;
/** Names in the order of the `uPhase` array. */
export const PHASE_NAMES = [...Object.keys(PHASE_TERMS), "SWELL", "SWELL_2"];

/**
 * Pure function. The phase of an origin for a wave vector: `k . origin` modulo 2 PI, in [0, 2 PI).
 *
 * @param {number[]} k - [kx, kz] radians per block
 * @param {number[]} origin - [x, y, z] the render origin (whole blocks)
 * @returns {number}
 *
 * @example phaseOf([1, 0], [0, 0, 0]) // 0
 * @example phaseOf([0.5, 0], [4 * Math.PI, 0, 0]) // ~0 (a whole number of periods)
 * @example phaseOf([2, 1], [1, 0, 3]) // 5 (2 * 1 + 1 * 3)
 */
export const phaseOf = (k, origin) => (((k[0] * origin[0] + k[1] * origin[2]) % TWO_PI) + TWO_PI) % TWO_PI;

/**
 * Near-pure function (writes `out`). The `uPhase` values for an origin and a wind direction.
 *
 * @param {number[]} origin - [x, y, z]
 * @param {{x: number, y: number}} windDir - the unit wind direction (x, z) as the `uWindDir` uniform holds it
 * @param {number[]} out - PHASE_NAMES.length numbers, overwritten
 * @returns {number[]} out
 *
 * @example phaseOffsets([0, 0, 0], {x: 1, y: 0}, new Array(PHASE_NAMES.length)).every(v => v === 0) // true
 */
export function phaseOffsets(origin, windDir, out) {
  const names = Object.keys(PHASE_TERMS);
  names.forEach((name, i) => { out[i] = phaseOf(PHASE_TERMS[name], origin); });
  const swell = [SWELL_K * windDir.x, SWELL_K * windDir.y];
  out[names.length] = phaseOf(swell, origin);
  out[names.length + 1] = phaseOf([SWELL_HARMONIC * swell[0], SWELL_HARMONIC * swell[1] + SWELL_Z], origin);
  return out;
}

/** GLSL: `uPhase`, an index `PH_<name>` and a wave vector `K_<name>` for each fixed term. */
export const PHASE_GLSL = `
uniform float uPhase[${PHASE_NAMES.length}];
${PHASE_NAMES.map((name, i) => `#define PH_${name} ${i}`).join("\n")}
${Object.entries(PHASE_TERMS).map(([name, [x, z]]) => `const vec2 K_${name} = vec2(${x.toFixed(4)}, ${z.toFixed(4)});`).join("\n")}
`;
