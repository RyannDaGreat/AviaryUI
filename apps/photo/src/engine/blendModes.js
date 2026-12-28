// Layer blend modes: the list for menus and the GLSL that mixes a source colour into a backdrop colour.
// Formulas follow the W3C Compositing and Blending spec; the extra modes follow the common editor definitions.

/** Every blend mode in menu order; `group` separates them into the usual families. */
export const BLEND_MODES = [
  {id: "normal", label: "Normal", group: "Normal"},
  {id: "dissolve", label: "Dissolve", group: "Normal"},
  {id: "darken", label: "Darken", group: "Darken"},
  {id: "multiply", label: "Multiply", group: "Darken"},
  {id: "colorBurn", label: "Color burn", group: "Darken"},
  {id: "linearBurn", label: "Linear burn", group: "Darken"},
  {id: "darkerColor", label: "Darker color", group: "Darken"},
  {id: "lighten", label: "Lighten", group: "Lighten"},
  {id: "screen", label: "Screen", group: "Lighten"},
  {id: "colorDodge", label: "Color dodge", group: "Lighten"},
  {id: "linearDodge", label: "Add", group: "Lighten"},
  {id: "lighterColor", label: "Lighter color", group: "Lighten"},
  {id: "overlay", label: "Overlay", group: "Contrast"},
  {id: "softLight", label: "Soft light", group: "Contrast"},
  {id: "hardLight", label: "Hard light", group: "Contrast"},
  {id: "vividLight", label: "Vivid light", group: "Contrast"},
  {id: "linearLight", label: "Linear light", group: "Contrast"},
  {id: "pinLight", label: "Pin light", group: "Contrast"},
  {id: "hardMix", label: "Hard mix", group: "Contrast"},
  {id: "difference", label: "Difference", group: "Inversion"},
  {id: "exclusion", label: "Exclusion", group: "Inversion"},
  {id: "subtract", label: "Subtract", group: "Inversion"},
  {id: "divide", label: "Divide", group: "Inversion"},
  {id: "hue", label: "Hue", group: "Component"},
  {id: "saturation", label: "Saturation", group: "Component"},
  {id: "color", label: "Color", group: "Component"},
  {id: "luminosity", label: "Luminosity", group: "Component"},
];

/** Groups also offer Pass through: children blend straight into what is below the group. */
export const GROUP_BLEND_MODES = [{id: "pass", label: "Pass through", group: "Normal"}, ...BLEND_MODES];

/**
 * Pure function. The shader's integer code for a blend mode id (its index in BLEND_MODES; pass through counts as normal).
 *
 * @example blendCode("normal") // 0
 * @example blendCode("multiply") // 3
 */
export function blendCode(id) {
  const index = BLEND_MODES.findIndex(mode => mode.id === id);
  return Math.max(0, index);
}

const code = id => blendCode(id).toFixed(0);

/** GLSL: vec3 blendColor(vec3 b, vec3 s, int mode) with straight colours in 0..1 (b = backdrop, s = source). */
export const BLEND_GLSL = `
float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
vec3 clipColor(vec3 c) {
  float l = lum(c), n = min(min(c.r, c.g), c.b), x = max(max(c.r, c.g), c.b);
  if (n < 0.0) c = l + (c - l) * l / max(l - n, 1e-6);
  if (x > 1.0) c = l + (c - l) * (1.0 - l) / max(x - l, 1e-6);
  return c;
}
vec3 setLum(vec3 c, float l) { return clipColor(c + (l - lum(c))); }
float sat(vec3 c) { return max(max(c.r, c.g), c.b) - min(min(c.r, c.g), c.b); }
vec3 setSat(vec3 c, float s) {
  float mx = max(max(c.r, c.g), c.b), mn = min(min(c.r, c.g), c.b);
  return mx > mn ? (c - mn) * s / (mx - mn) : vec3(0.0);
}
float burn1(float b, float s) { return b >= 1.0 ? 1.0 : s <= 0.0 ? 0.0 : 1.0 - min(1.0, (1.0 - b) / s); }
float dodge1(float b, float s) { return b <= 0.0 ? 0.0 : s >= 1.0 ? 1.0 : min(1.0, b / (1.0 - s)); }
float soft1(float b, float s) {
  float d = b <= 0.25 ? ((16.0 * b - 12.0) * b + 4.0) * b : sqrt(b);
  return s <= 0.5 ? b - (1.0 - 2.0 * s) * b * (1.0 - b) : b + (2.0 * s - 1.0) * (d - b);
}
float hard1(float b, float s) { return s <= 0.5 ? 2.0 * b * s : 1.0 - 2.0 * (1.0 - b) * (1.0 - s); }
float vivid1(float b, float s) { return s <= 0.5 ? burn1(b, 2.0 * s) : dodge1(b, 2.0 * (s - 0.5)); }
float pin1(float b, float s) { return s <= 0.5 ? min(b, 2.0 * s) : max(b, 2.0 * s - 1.0); }
#define PER(f) vec3(f(b.r, s.r), f(b.g, s.g), f(b.b, s.b))
vec3 blendColor(vec3 b, vec3 s, int mode) {
  if (mode <= ${code("dissolve")}) return s;
  if (mode == ${code("darken")}) return min(b, s);
  if (mode == ${code("multiply")}) return b * s;
  if (mode == ${code("colorBurn")}) return PER(burn1);
  if (mode == ${code("linearBurn")}) return max(b + s - 1.0, 0.0);
  if (mode == ${code("darkerColor")}) return lum(s) < lum(b) ? s : b;
  if (mode == ${code("lighten")}) return max(b, s);
  if (mode == ${code("screen")}) return b + s - b * s;
  if (mode == ${code("colorDodge")}) return PER(dodge1);
  if (mode == ${code("linearDodge")}) return min(b + s, 1.0);
  if (mode == ${code("lighterColor")}) return lum(s) > lum(b) ? s : b;
  if (mode == ${code("overlay")}) return vec3(hard1(s.r, b.r), hard1(s.g, b.g), hard1(s.b, b.b));
  if (mode == ${code("softLight")}) return PER(soft1);
  if (mode == ${code("hardLight")}) return PER(hard1);
  if (mode == ${code("vividLight")}) return PER(vivid1);
  if (mode == ${code("linearLight")}) return clamp(b + 2.0 * s - 1.0, 0.0, 1.0);
  if (mode == ${code("pinLight")}) return PER(pin1);
  if (mode == ${code("hardMix")}) return step(1.0, b + s);
  if (mode == ${code("difference")}) return abs(b - s);
  if (mode == ${code("exclusion")}) return b + s - 2.0 * b * s;
  if (mode == ${code("subtract")}) return max(b - s, 0.0);
  if (mode == ${code("divide")}) return vec3(s.r <= 0.0 ? 1.0 : min(b.r / s.r, 1.0), s.g <= 0.0 ? 1.0 : min(b.g / s.g, 1.0), s.b <= 0.0 ? 1.0 : min(b.b / s.b, 1.0));
  if (mode == ${code("hue")}) return setLum(setSat(s, sat(b)), lum(b));
  if (mode == ${code("saturation")}) return setLum(setSat(b, sat(s)), lum(b));
  if (mode == ${code("color")}) return setLum(s, lum(b));
  if (mode == ${code("luminosity")}) return setLum(b, lum(s));
  return s;
}
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
`;

/** The dissolve mode's code, for the alpha dither in the compositor. */
export const DISSOLVE = blendCode("dissolve");
