/*
  Per-pixel math (category Math). Values are raw floats (textures are 16-bit float), so results may leave 0..1 unless
  clamped; the views show them clamped. Ports are "any": a gray chain stays gray, colour works per channel.
*/
import {glslSwitch} from "../glsl/chunks-adjust.js";

/**
 * Math operations: label and GLSL of vec4 a, vec4 b and float t (Factor). Append only: saved graphs store the index.
 * Unary operations ignore B; only Smoothstep and Lerp read the factor.
 */
export const MATH_OPS = [
  ["Add", "a + b"],
  ["Subtract", "a - b"],
  ["Multiply", "a * b"],
  ["Divide", "a / b"],  // a zero divisor gives inf (shown white), as in any float math
  ["Power", "sign(a) * pow(abs(a), b)"],  // pow is undefined for a < 0 in GLSL; this extends it as an odd function
  ["Minimum", "min(a, b)"],
  ["Maximum", "max(a, b)"],
  ["Difference", "abs(a - b)"],
  ["Modulo", "mod(a, b)"],
  ["Step", "step(b, a)"],  // 1 where a >= b
  ["Smoothstep", "t > 0.0 ? smoothstep(b - t * 0.5, b + t * 0.5, a) : step(b, a)"],  // soft step at b, t wide
  ["Lerp", "mix(a, b, t)"],
  ["Absolute", "abs(a)"],
  ["Negate", "-a"],
  ["One Minus", "1.0 - a"],
  ["Square Root", "sqrt(max(a, 0.0))"],  // sqrt of a negative number is undefined (NaN) in GLSL
  ["Sine", "sin(a)"],
  ["Cosine", "cos(a)"],
  ["Fraction", "fract(a)"],
  ["Floor", "floor(a)"],
  ["Round", "floor(a + 0.5)"],
];

export default [
  {
    type: "math",
    name: "Math",
    category: "Math",
    icon: "mdi:calculator-variant",
    keywords: "add subtract multiply divide power min max abs sin cos mod step lerp arithmetic",
    inputs: [
      {id: "a", name: "A", type: "any", default: 0.5},
      {id: "b", name: "B", type: "any", default: 0.5},
      {id: "t", name: "Factor", type: "gray", default: 0.5},
    ],
    outputs: [{id: "out", name: "Out", type: "any"}],
    params: [
      {id: "op", name: "Operation", kind: "enum", options: MATH_OPS.map(([label]) => label), default: 2},
      {id: "bValue", name: "B (unconnected)", kind: "float", min: 0, max: 2, default: 0.5},
      {id: "tValue", name: "Factor (unconnected)", kind: "float", min: 0, max: 1, default: 0.5},
      {id: "clamp", name: "Clamp 0..1", kind: "bool", default: false},
    ],
    // B and Factor read their params when unconnected. The result keeps A's alpha.
    glsl: `
  vec4 a = in_a(uv);
  vec4 b = has_b ? in_b(uv) : vec4(p_bValue);
  float t = has_t ? in_t(uv) : p_tValue;
  vec4 r;
${glslSwitch("p_op", "r", MATH_OPS.map(([, expression]) => expression))}
  r.a = a.a;
  return p_clamp ? clamp(r, 0.0, 1.0) : r;`,
  },
  {
    type: "switch",
    name: "Switch",
    category: "Math",
    icon: "mdi:source-branch",
    keywords: "toggle choose select if branch",
    inputs: [{id: "a", name: "A", type: "any", default: 0}, {id: "b", name: "B", type: "any", default: 1}],
    outputs: [{id: "out", name: "Out", type: "any"}],
    params: [{id: "useB", name: "Use B", kind: "bool", default: false}],
    glsl: `return p_useB ? in_b(uv) : in_a(uv);`,
  },
  {
    type: "value",
    name: "Value",
    category: "Math",
    icon: "mdi:numeric",
    keywords: "constant number scalar uniform gray",
    inputs: [],
    outputs: [{id: "out", name: "Out", type: "gray"}],
    params: [{id: "value", name: "Value", kind: "float", min: 0, max: 1, default: 0.5}],
    glsl: `return p_value;`,
  },
];
