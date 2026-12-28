/*
  Graph -> GLSL. Each node output (and each intermediate stage) is one fragment shader, generated from the node's def and
  from which of its inputs are connected and to what type. The engine runs these passes in topological order, each into
  its own texture: neighbourhood filters (blur, normal map, AO) read their inputs' textures, so no work is repeated.
*/
import {chunksFor, libSource} from "./glsl/lib.js";

export const VERTEX_SHADER = /* glsl */ `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() { v_uv = a_pos * 0.5 + 0.5; gl_Position = vec4(a_pos, 0.0, 1.0); }
`;

const GLSL_PARAM_TYPE = {float: "float", int: "int", angle: "float", bool: "bool", enum: "int", color: "vec4", vec2: "vec2", seed: "float", curve: "sampler2D", ramp: "sampler2D"};

/**
 * Pure function. A GLSL float literal.
 *
 * @example glslFloat(1) // "1.0"
 * @example glslFloat(0.25) // "0.25"
 */
export function glslFloat(value) {
  const text = String(Number(value));
  return /[.e]/.test(text) ? text : `${text}.0`;
}

/**
 * Pure function. The type an output really has: its declared type, or for an "any" output, "color" when any "any" input is
 * fed by a colour map and "gray" otherwise (so gray chains stay one-channel, as in other node texture tools).
 *
 * @param {object} def
 * @param {string} portType - The output's declared type
 * @param {Object<string, string|null>} sources - Input id -> resolved type of what feeds it, or null
 * @returns {"gray"|"color"}
 *
 * @example resolveType({inputs: [{id: "a", type: "any"}]}, "any", {a: "color"}) // "color"
 * @example resolveType({inputs: [{id: "a", type: "any"}]}, "any", {}) // "gray"
 * @example resolveType({inputs: []}, "color", {}) // "color"
 */
export function resolveType(def, portType, sources) {
  if (portType !== "any") return portType;
  return def.inputs.some(input => input.type === "any" && sources[input.id] === "color") ? "color" : "gray";
}

/**
 * Pure function. GLSL for one input: its sampler (when connected), its reader in_<id>(p) and has_<id>.
 * The reader converts between gray and color: gray -> color repeats the value with alpha 1; color -> gray is luminance.
 * An "any" input always reads as vec4 (gray repeated into rgb, alpha 1).
 *
 * @param {{id: string, type: string, default: any}} input - From the def
 * @param {string|null} source - Resolved type of the connected output ("gray"/"color"), or null when unconnected
 * @returns {string}
 *
 * @example inputSource({id: "h", type: "gray", default: 0.5}, null).includes("return 0.5;") // true
 * @example inputSource({id: "c", type: "color", default: [0, 0, 0, 1]}, "gray").includes("vec4(vec3(texture(i_c, p).r), 1.0)") // true
 * @example inputSource({id: "a", type: "any", default: 0.25}, null).includes("vec4(vec3(0.25), 1.0)") // true
 */
export function inputSource(input, source) {
  const want = input.type === "any" ? "color" : input.type;
  const ret = want === "gray" ? "float" : "vec4";
  if (!source) {
    const value = input.default ?? (want === "gray" ? 0 : [0, 0, 0, 1]);
    const fallback = typeof value === "number" ? (want === "gray" ? glslFloat(value) : `vec4(vec3(${glslFloat(value)}), 1.0)`) : `vec4(${value.map(glslFloat).join(", ")})`;
    return `const bool has_${input.id} = false;\n${ret} in_${input.id}(vec2 p) { return ${fallback}; }`;
  }
  const read = {
    "gray<gray": `texture(i_${input.id}, p).r`,
    "color<color": `texture(i_${input.id}, p)`,
    "gray<color": `dot(texture(i_${input.id}, p).rgb, vec3(0.2126, 0.7152, 0.0722))`,
    "color<gray": `vec4(vec3(texture(i_${input.id}, p).r), 1.0)`,
  }[`${want}<${source}`];
  return `uniform sampler2D i_${input.id};\nconst bool has_${input.id} = true;\n${ret} in_${input.id}(vec2 p) { return ${read}; }`;
}

/**
 * Pure function. The fragment shader of one pass of a node.
 *
 * @param {object} def - Node def (see registry.js)
 * @param {{stage?: number, output?: string}} target - An intermediate stage index, or an output id
 * @param {Object<string, string|null>} sources - Input id -> connected output type, or null
 * @returns {string} GLSL ES 3.00 fragment shader
 *
 * @example fragmentSource({inputs: [], params: [{id: "s", kind: "float"}], outputs: [{id: "out", type: "gray"}], glsl: "return uv.x * p_s;"}, {output: "out"}, {}).includes("uniform float p_s;") // true
 */
export function fragmentSource(def, target, sources) {
  const stages = def.stages ?? [];
  const isStage = target.stage !== undefined;
  const stageCount = isStage ? target.stage : stages.length;
  const output = isStage ? null : def.outputs.find(port => port.id === target.output);
  if (!isStage && !output) throw new Error(`node "${def.type}" has no output "${target.output}"`);
  const body = isStage ? stages[target.stage] : typeof def.glsl === "string" ? def.glsl : def.glsl[target.output];
  const ret = isStage || output.type !== "gray" ? "vec4" : "float";  // an "any" body returns vec4 whatever it resolves to
  const resolved = isStage ? "color" : resolveType(def, output.type, sources);
  const store = ret === "float" ? "o_color = vec4(v, 0.0, 0.0, 1.0);" : resolved === "gray" ? "o_color = vec4(v.r, 0.0, 0.0, 1.0);" : "o_color = v;";
  const params = def.params.map(param => `uniform ${GLSL_PARAM_TYPE[param.kind]} p_${param.id};`).join("\n");
  const inputs = def.inputs.map(input => inputSource(input, sources[input.id] ?? null)).join("\n");
  const stageReaders = Array.from({length: stageCount}, (_, k) => `uniform sampler2D s_${k};\nvec4 stage${k}(vec2 p) { return texture(s_${k}, p); }`).join("\n");
  const helpers = def.helpers ?? "";
  const lib = libSource(chunksFor(helpers + "\n" + body));
  return `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 v_uv;
out vec4 o_color;
uniform vec2 u_res;
uniform vec2 u_texel;
uniform float u_time;
uniform float u_seed;
${params}
${inputs}
${stageReaders}
float curveLookup(sampler2D lut, float x) { return texture(lut, vec2(clamp(x, 0.0, 1.0) * (255.0 / 256.0) + 0.5 / 256.0, 0.5)).r; }
vec4 rampLookup(sampler2D lut, float t) { return texture(lut, vec2(clamp(t, 0.0, 1.0) * (255.0 / 256.0) + 0.5 / 256.0, 0.5)); }
${lib}
${helpers}
${ret} node_main(vec2 uv) {
${body}
}
void main() { ${ret} v = node_main(v_uv); ${store} }
`;
}

/**
 * Pure function. The passes a node needs, in order: its stages, then one pass per output.
 *
 * @param {object} def
 * @returns {Array<{stage?: number, output?: string}>}
 *
 * @example passesOf({stages: ["a", "b"], outputs: [{id: "out"}]}) // [{stage: 0}, {stage: 1}, {output: "out"}]
 */
export function passesOf(def) {
  return [...(def.stages ?? []).map((_, stage) => ({stage})), ...def.outputs.map(port => ({output: port.id}))];
}

/**
 * Pure function. 256 samples of a curve through control points, by monotone cubic (Fritsch-Carlson) interpolation, so the
 * curve never overshoots between points. Points are [x, y] in 0..1; sorted by x here.
 *
 * @param {number[][]} points
 * @param {number} [count]
 * @returns {Float32Array}
 *
 * @example Array.from(sampleCurve([[0, 0], [1, 1]], 5)) // [0, 0.25, 0.5, 0.75, 1]
 * @example sampleCurve([[0, 1], [1, 0]], 3)[1] // 0.5
 */
export function sampleCurve(points, count = 256) {
  const sorted = [...points].sort((a, b) => a[0] - b[0]);
  const n = sorted.length;
  const out = new Float32Array(count);
  if (n === 1) return out.fill(sorted[0][1]);
  const xs = sorted.map(p => p[0]), ys = sorted.map(p => p[1]);
  const slopes = xs.slice(1).map((x, i) => (ys[i + 1] - ys[i]) / Math.max(x - xs[i], 1e-6));
  const tangents = xs.map((_, i) => i === 0 ? slopes[0] : i === n - 1 ? slopes[n - 2] : slopes[i - 1] * slopes[i] <= 0 ? 0 : (slopes[i - 1] + slopes[i]) / 2);
  for (let i = 0; i < n - 1; i++) {  // Fritsch-Carlson limit keeps each segment monotone
    if (slopes[i] === 0) { tangents[i] = tangents[i + 1] = 0; continue; }
    const a = tangents[i] / slopes[i], b = tangents[i + 1] / slopes[i], h = Math.hypot(a, b);
    if (h > 3) { tangents[i] = 3 * a / h * slopes[i]; tangents[i + 1] = 3 * b / h * slopes[i]; }
  }
  for (let s = 0; s < count; s++) {
    const x = s / (count - 1);
    if (x <= xs[0]) { out[s] = ys[0]; continue; }
    if (x >= xs[n - 1]) { out[s] = ys[n - 1]; continue; }
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = Math.max(xs[i + 1] - xs[i], 1e-6), t = (x - xs[i]) / h;
    const t2 = t * t, t3 = t2 * t;
    out[s] = (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * tangents[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * tangents[i + 1];
  }
  return out;
}

/**
 * Pure function. 256 RGBA samples of a colour ramp (linear between stops; flat beyond the end stops).
 *
 * @param {Array<{t: number, color: number[]}>} stops - color is [r, g, b, a] in 0..1
 * @param {number} [count]
 * @returns {Float32Array} count * 4 values
 *
 * @example Array.from(sampleRamp([{t: 0, color: [0, 0, 0, 1]}, {t: 1, color: [1, 1, 1, 1]}], 3).slice(4, 8)) // [0.5, 0.5, 0.5, 1]
 */
export function sampleRamp(stops, count = 256) {
  const sorted = [...stops].sort((a, b) => a.t - b.t);
  const out = new Float32Array(count * 4);
  for (let s = 0; s < count; s++) {
    const t = s / (count - 1);
    let k = 0;
    while (k < sorted.length - 1 && t > sorted[k + 1].t) k++;
    const a = sorted[k], b = sorted[Math.min(k + 1, sorted.length - 1)];
    const f = b.t > a.t ? Math.min(Math.max((t - a.t) / (b.t - a.t), 0), 1) : 0;
    for (let c = 0; c < 4; c++) out[s * 4 + c] = a.color[c] + (b.color[c] - a.color[c]) * f;
  }
  return out;
}
