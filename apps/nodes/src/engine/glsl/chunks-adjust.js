/*
  GLSL library chunks for the Adjust, Blend and Math nodes (see lib.js for the chunk format and conventions), plus
  glslSwitch, the JS helper those nodes use to turn a list of GLSL expressions into an enum-driven switch.

  Blend modes follow the W3C "Compositing and Blending Level 1" spec, section 10 (https://www.w3.org/TR/compositing-1/):
  cb is the backdrop (background) colour, cs the source (foreground) colour, both non-premultiplied rgb.
*/

/** @type {import("./lib.js").Chunk[]} */
export default [
  {
    name: "channelrange",
    provides: ["minChannel", "maxChannel"],
    deps: [],
    code: /* glsl */ `
// Smallest and largest of r, g, b. minChannel(vec3(0.2, 0.9, 0.5)) == 0.2, maxChannel(...) == 0.9.
float minChannel(vec3 c) { return min(min(c.r, c.g), c.b); }
float maxChannel(vec3 c) { return max(max(c.r, c.g), c.b); }
`,
  },
  {
    name: "blendmodes",
    provides: ["blendScreen", "blendHardLight", "blendOverlay", "blendSoftLight", "blendColorDodge", "blendColorBurn",
      "blendVividLight", "blendPinLight", "blendLum", "blendSetLum", "blendSat", "blendSetSat"],
    deps: ["channelrange"],
    code: /* glsl */ `
// --- Separable modes (W3C 10.1), applied to each channel. ---
// blendScreen(vec3(0.5), vec3(0.5)) == vec3(0.75)
vec3 blendScreen(vec3 cb, vec3 cs) { return cb + cs - cb * cs; }
// Multiply when cs <= 0.5, else screen; both give cb at exactly 0.5. blendHardLight(vec3(0.5), vec3(0.25)) == vec3(0.25)
vec3 blendHardLight(vec3 cb, vec3 cs) { return mix(cb * 2.0 * cs, blendScreen(cb, 2.0 * cs - 1.0), step(0.5, cs)); }
// Hard light with the layers swapped. blendOverlay(vec3(0.25), vec3(0.5)) == vec3(0.25)
vec3 blendOverlay(vec3 cb, vec3 cs) { return blendHardLight(cs, cb); }
float softLight1(float cb, float cs) {
  if (cs <= 0.5) return cb - (1.0 - 2.0 * cs) * cb * (1.0 - cb);
  float d = cb <= 0.25 ? ((16.0 * cb - 12.0) * cb + 4.0) * cb : sqrt(cb);
  return cb + (2.0 * cs - 1.0) * (d - cb);
}
// blendSoftLight(vec3(0.5), vec3(1.0)) == vec3(0.7071)
vec3 blendSoftLight(vec3 cb, vec3 cs) { return vec3(softLight1(cb.r, cs.r), softLight1(cb.g, cs.g), softLight1(cb.b, cs.b)); }
// cs >= 1 (not only == 1) so float input above 1 stays white instead of dividing by a negative number.
float colorDodge1(float cb, float cs) { return cb <= 0.0 ? 0.0 : cs >= 1.0 ? 1.0 : min(1.0, cb / (1.0 - cs)); }
// blendColorDodge(vec3(0.25), vec3(0.5)) == vec3(0.5)
vec3 blendColorDodge(vec3 cb, vec3 cs) { return vec3(colorDodge1(cb.r, cs.r), colorDodge1(cb.g, cs.g), colorDodge1(cb.b, cs.b)); }
float colorBurn1(float cb, float cs) { return cb >= 1.0 ? 1.0 : cs <= 0.0 ? 0.0 : 1.0 - min(1.0, (1.0 - cb) / cs); }
// blendColorBurn(vec3(0.75), vec3(0.5)) == vec3(0.5)
vec3 blendColorBurn(vec3 cb, vec3 cs) { return vec3(colorBurn1(cb.r, cs.r), colorBurn1(cb.g, cs.g), colorBurn1(cb.b, cs.b)); }
// Not in W3C; the common definition: burn with 2cs below 0.5, dodge with 2cs - 1 above.
// blendVividLight(vec3(0.5), vec3(0.75)) == vec3(1.0)
vec3 blendVividLight(vec3 cb, vec3 cs) { return mix(blendColorBurn(cb, 2.0 * cs), blendColorDodge(cb, 2.0 * cs - 1.0), step(0.5, cs)); }
// Not in W3C; the common definition: darken with 2cs below 0.5, lighten with 2cs - 1 above.
// blendPinLight(vec3(0.8), vec3(0.25)) == vec3(0.5)
vec3 blendPinLight(vec3 cb, vec3 cs) { return mix(min(cb, 2.0 * cs), max(cb, 2.0 * cs - 1.0), step(0.5, cs)); }

// --- Non-separable modes (W3C 10.2): hue, saturation, color, luminosity are built from these. ---
// W3C luminosity weights (not Rec. 709). blendLum(vec3(1.0, 0.0, 0.0)) == 0.3
float blendLum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
// Pulls out-of-gamut colours back into 0..1 keeping their luminosity. The l - n > 0 and x - l > 0 tests skip grays
// (all channels equal), where the spec's division would be 0 / 0.
vec3 blendClipColor(vec3 c) {
  float l = blendLum(c), n = minChannel(c), x = maxChannel(c);
  if (n < 0.0 && l - n > 0.0) c = l + (c - l) * l / (l - n);
  if (x > 1.0 && x - l > 0.0) c = l + (c - l) * (1.0 - l) / (x - l);
  return c;
}
// c with its luminosity replaced by l. blendSetLum(vec3(0.0), 0.5) == vec3(0.5)
vec3 blendSetLum(vec3 c, float l) { return blendClipColor(c + (l - blendLum(c))); }
// Saturation as max - min. blendSat(vec3(0.2, 0.9, 0.5)) == 0.7
float blendSat(vec3 c) { return maxChannel(c) - minChannel(c); }
// c stretched so its max - min is s, with its min at 0; grays (max == min) become black, as the spec says.
// blendSetSat(vec3(0.2, 0.6, 0.4), 1.0) == vec3(0.0, 1.0, 0.5)
vec3 blendSetSat(vec3 c, float s) {
  float n = minChannel(c), x = maxChannel(c);
  return x > n ? (c - n) * s / (x - n) : vec3(0.0);
}
`,
  },
];

/**
 * Pure function. A GLSL switch statement that assigns `target` the expression chosen by an int `selector`
 * (an enum param), so one compiled shader serves every option and changing the option never recompiles.
 * `target` starts as the first expression, so an out-of-range index (a graph saved by a newer version with more
 * options) shows option 0 rather than undefined garbage.
 *
 * @param {string} selector - GLSL int expression, e.g. "p_mode"
 * @param {string} target - Name of an already declared GLSL variable
 * @param {string[]} expressions - GLSL expression per option index
 * @returns {string} GLSL statements
 *
 * @example glslSwitch("p_op", "r", ["a + b", "a - b"])
 * // "  r = a + b;\n  switch (p_op) {\n    case 1: r = a - b; break;\n  }"
 */
export function glslSwitch(selector, target, expressions) {
  const cases = expressions.slice(1).map((expression, k) => `    case ${k + 1}: ${target} = ${expression}; break;`);
  return `  ${target} = ${expressions[0]};\n  switch (${selector}) {\n${cases.join("\n")}\n  }`;
}
