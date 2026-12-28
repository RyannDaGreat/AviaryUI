/**
 * Uniform layout shared by the WebGL2 and WebGPU shaders and the JavaScript packer.
 * One flat array of vec4 slots, `U`. Each field names a run of floats inside it.
 * Both shader backends read the same Float32Array, so the packer is written once.
 */

/** Number of vec4 slots in the uniform array. */
export const SLOT_COUNT = 34;

/** Floats per formula parameter block (4 vec4 slots). */
export const PARAM_COUNT = 16;

/** Slot of the first formula-A parameter vec4; formula B follows PARAM_COUNT / 4 slots later. */
export const PARAM_SLOT_A = 12;
export const PARAM_SLOT_B = 16;

/** Field name -> [slot, first component (0 to 3), float count]. */
export const FIELDS = Object.freeze({
  camPos: [0, 0, 3], tanHalf: [0, 3, 1],
  camRight: [1, 0, 3], lens: [1, 3, 1],
  camUp: [2, 0, 3], focus: [2, 3, 1],
  camFwd: [3, 0, 3], pixelAngle: [3, 3, 1],
  res: [4, 0, 2], tileOff: [4, 2, 2],
  sampleIndex: [5, 0, 1], seed: [5, 1, 1], mode: [5, 2, 1], maxSteps: [5, 3, 1],
  formulaA: [6, 0, 1], formulaB: [6, 1, 1], hybridMode: [6, 2, 1], hybridBlock: [6, 3, 1],
  iterations: [7, 0, 1], bailout: [7, 1, 1], deMode: [7, 2, 1], juliaOn: [7, 3, 1],
  juliaC: [8, 0, 3], boundRadius: [8, 3, 1],
  rotC0: [9, 0, 3], detail: [9, 3, 1],
  rotC1: [10, 0, 3], stepScale: [10, 3, 1],
  rotC2: [11, 0, 3], maxDist: [11, 3, 1],
  sunDir: [20, 0, 3], shadowK: [20, 3, 1],
  sunColor: [21, 0, 3], shadowSteps: [21, 3, 1],
  skyTop: [22, 0, 3], aoStrength: [22, 3, 1],
  skyHorizon: [23, 0, 3], aoDist: [23, 3, 1],
  fogColor: [24, 0, 3], fogDensity: [24, 3, 1],
  glowColor: [25, 0, 3], glowStrength: [25, 3, 1],
  palA: [26, 0, 3], colorScale: [26, 3, 1],
  palB: [27, 0, 3], colorOffset: [27, 3, 1],
  palC: [28, 0, 3], iterWeight: [28, 3, 1],
  palD: [29, 0, 3], glowWidth: [29, 3, 1],
  trapW: [30, 0, 4],
  ambient: [31, 0, 1], specular: [31, 1, 1], shininess: [31, 2, 1], rim: [31, 3, 1],
  exposure: [32, 0, 1], contrast: [32, 1, 1], saturation: [32, 2, 1], vignette: [32, 3, 1],
  probeXY: [33, 0, 2], fast: [33, 2, 1], aoSteps: [33, 3, 1],
});

const SWIZZLE = ["x", "y", "z", "w"];

/**
 * Pure function. GLSL expression text that reads a field from the uniform array `U`.
 *
 * @param {string} name - Field name from FIELDS
 * @returns {string}
 *
 * @example fieldExpression("camPos") // "U[0].xyz"
 * @example fieldExpression("lens")   // "U[1].w"
 * @example fieldExpression("trapW")  // "U[30].xyzw"
 */
export function fieldExpression(name) {
  const [slot, first, count] = FIELDS[name];
  return `U[${slot}].${SWIZZLE.slice(first, first + count).join("")}`;
}

/**
 * Pure function. Writes values into a field of a packed uniform buffer. Throws on a wrong value count.
 *
 * @param {Float32Array} buffer - SLOT_COUNT * 4 floats
 * @param {string} name - Field name from FIELDS
 * @param {number|number[]} value - One number or an array of the field's float count
 * @returns {Float32Array} the same buffer
 *
 * @example setField(new Float32Array(136), "lens", 0.5)[7] // 0.5
 */
export function setField(buffer, name, value) {
  const field = FIELDS[name];
  if (!field) throw new Error(`Unknown uniform field: ${name}`);
  const [slot, first, count] = field;
  const values = Array.isArray(value) || ArrayBuffer.isView(value) ? value : [value];
  if (values.length !== count) throw new Error(`Uniform ${name} needs ${count} values, got ${values.length}`);
  for (let i = 0; i < count; i++) buffer[slot * 4 + first + i] = values[i];
  return buffer;
}
