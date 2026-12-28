// Layer blend modes. Every mode is separable (per channel) and composited in premultiplied alpha with the W3C
// "Compositing and Blending" formula, so modes behave the same over transparent and opaque backdrops:
//   rgb = Cs·as·(1 − ab) + Cb·ab·(1 − as) + as·ab·B(Cb, Cs),   alpha = as + ab·(1 − as)

/** Blend modes in menu order; `index` is the shader's mode number. */
export const BLEND_MODES = [
  {value: "normal", label: "Normal"},
  {value: "add", label: "Add"},
  {value: "screen", label: "Screen"},
  {value: "multiply", label: "Multiply"},
  {value: "overlay", label: "Overlay"},
  {value: "darken", label: "Darken"},
  {value: "lighten", label: "Lighten"},
  {value: "difference", label: "Difference"},
  {value: "softLight", label: "Soft light"},
  {value: "hardLight", label: "Hard light"},
  {value: "colorDodge", label: "Colour dodge"},
  {value: "colorBurn", label: "Colour burn"},
  {value: "exclusion", label: "Exclusion"},
  {value: "subtract", label: "Subtract"},
].map((mode, index) => ({...mode, index}));

/**
 * Pure function. The shader mode number of a blend mode name.
 *
 * @param {string} name
 * @returns {number}
 *
 * @example blendIndex("screen") // 2
 * @example blendIndex(undefined) // 0 (normal)
 */
export function blendIndex(name = "normal") {
  const mode = BLEND_MODES.find(entry => entry.value === name);
  if (!mode) throw new Error(`Unknown blend mode "${name}"`);
  return mode.index;
}

/** GLSL: `vec4 composite(vec4 backdrop, vec4 source, int mode)`, both premultiplied. Indices follow BLEND_MODES. */
export const BLEND_GLSL = /* glsl */ `
vec3 blendChannels(vec3 b, vec3 s, int mode) {
  if (mode == 1) return b + s;
  if (mode == 2) return b + s - b * s;
  if (mode == 3) return b * s;
  if (mode == 4) return mix(2.0 * b * s, 1.0 - 2.0 * (1.0 - b) * (1.0 - s), step(0.5, b));
  if (mode == 5) return min(b, s);
  if (mode == 6) return max(b, s);
  if (mode == 7) return abs(b - s);
  if (mode == 8) {
    vec3 d = mix(((16.0 * b - 12.0) * b + 4.0) * b, sqrt(b), step(0.25, b));
    return mix(b - (1.0 - 2.0 * s) * b * (1.0 - b), b + (2.0 * s - 1.0) * (d - b), step(0.5, s));
  }
  if (mode == 9) return mix(2.0 * b * s, 1.0 - 2.0 * (1.0 - b) * (1.0 - s), step(0.5, s));
  if (mode == 10) return mix(min(vec3(1.0), b / max(1.0 - s, 1e-5)), vec3(1.0), step(1.0, s)) * step(1e-5, b);
  if (mode == 11) return mix(vec3(0.0), 1.0 - min(vec3(1.0), (1.0 - b) / max(s, 1e-5)), step(1e-5, s)) + step(1.0, b) * (1.0 - step(1e-5, s));
  if (mode == 12) return b + s - 2.0 * b * s;
  if (mode == 13) return max(b - s, 0.0);
  return s;
}
vec4 composite(vec4 backdrop, vec4 source, int mode) {
  if (mode == 0) return source + backdrop * (1.0 - source.a);
  vec3 cs = source.a > 1e-5 ? source.rgb / source.a : vec3(0.0);
  vec3 cb = backdrop.a > 1e-5 ? backdrop.rgb / backdrop.a : vec3(0.0);
  vec3 rgb = source.rgb * (1.0 - backdrop.a) + backdrop.rgb * (1.0 - source.a) + source.a * backdrop.a * blendChannels(cb, cs, mode);
  return vec4(rgb, source.a + backdrop.a * (1.0 - source.a));
}
`;
