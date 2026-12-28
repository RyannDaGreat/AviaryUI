/*
  Tone and colour adjustments (category Adjust). Per-pixel nodes that make sense on height maps and colour maps use "any"
  ports, so a gray chain stays gray; they change rgb and keep alpha. Auto Levels is the one non-local node: it finds the
  input's exact min and max with a three-stage reduction.
*/
import {glslSwitch} from "../glsl/chunks-adjust.js";

const CLAMP = {id: "clamp", name: "Clamp 0..1", kind: "bool", default: true};

const GRAYSCALE_MODES = [  // label, GLSL of vec4 c; append only (saved graphs store the index)
  ["Luminance", "dot(c.rgb, vec3(0.2126, 0.7152, 0.0722))"],  // Rec. 709, as the gray<-colour port conversion
  ["Average", "(c.r + c.g + c.b) / 3.0"],
  ["Red", "c.r"],
  ["Green", "c.g"],
  ["Blue", "c.b"],
  ["Alpha", "c.a"],
  ["Maximum", "maxChannel(c.rgb)"],
  ["Minimum", "minChannel(c.rgb)"],
  ["Lightness", "(maxChannel(c.rgb) + minChannel(c.rgb)) * 0.5"],
];

const TINT_MODES = [  // label, GLSL of vec4 c (input), light, dark; append only
  ["Two Colors", "mix(p_dark.rgb, p_light.rgb, luminance(c.rgb))"],
  ["Multiply", "c.rgb * p_light.rgb"],
  ["Colorize", "blendSetLum(p_light.rgb, blendLum(c.rgb))"],  // keep the input's lightness, take Light's hue and saturation
];

const RAMP_WRAPS = ["Clamp", "Repeat", "Mirror"];  // append only

export default [
  {
    type: "levels",
    name: "Levels",
    category: "Adjust",
    icon: "mdi:tune-vertical",
    keywords: "input output gamma black white point contrast",
    inputs: [{id: "in", name: "In", type: "any", default: 0.5}],
    outputs: [{id: "out", name: "Out", type: "any"}],
    params: [
      {id: "inLow", name: "In Low", kind: "float", min: 0, max: 1, default: 0.15},
      {id: "inHigh", name: "In High", kind: "float", min: 0, max: 1, default: 0.85},
      {id: "gamma", name: "Gamma", kind: "float", min: 0.1, max: 4, default: 1},
      {id: "outLow", name: "Out Low", kind: "float", min: 0, max: 1, default: 0},
      {id: "outHigh", name: "Out High", kind: "float", min: 0, max: 1, default: 1},
    ],
    // t = clamp((x - inLow) / (inHigh - inLow)), then t^(1/gamma) (gamma > 1 brightens the midtones), then mapped to
    // outLow..outHigh. In High below In Low inverts; equal In Low and In High is a hard threshold.
    glsl: `
  vec4 c = in_in(uv);
  float range = p_inHigh - p_inLow;
  vec3 t = range != 0.0 ? clamp((c.rgb - p_inLow) / range, 0.0, 1.0) : step(p_inLow, c.rgb);
  return vec4(mix(vec3(p_outLow), vec3(p_outHigh), pow(t, vec3(1.0 / p_gamma))), c.a);`,
  },
  {
    type: "curves",
    name: "Curves",
    category: "Adjust",
    icon: "mdi:chart-bell-curve-cumulative",
    keywords: "tone curve contrast s-curve lut",
    inputs: [{id: "in", name: "In", type: "any", default: 0.5}],
    outputs: [{id: "out", name: "Out", type: "any"}],
    params: [{id: "curve", name: "Curve", kind: "curve", default: [[0, 0], [0.25, 0.15], [0.75, 0.85], [1, 1]]}],
    // The same curve on r, g and b. curveLookup clamps x to 0..1.
    glsl: `
  vec4 c = in_in(uv);
  return vec4(curveLookup(p_curve, c.r), curveLookup(p_curve, c.g), curveLookup(p_curve, c.b), c.a);`,
  },
  {
    type: "ramp",
    name: "Color Ramp",
    category: "Adjust",
    icon: "mdi:gradient-horizontal",
    keywords: "gradient map colorize lut",
    inputs: [{id: "in", name: "In", type: "gray", default: 0}],
    outputs: [{id: "out", name: "Out", type: "color"}],
    params: [
      {id: "ramp", name: "Ramp", kind: "ramp", default: [
        {t: 0, color: [0.06, 0.07, 0.16, 1]}, {t: 0.4, color: [0.16, 0.42, 0.5, 1]},
        {t: 0.75, color: [0.93, 0.72, 0.4, 1]}, {t: 1, color: [1, 0.97, 0.9, 1]},
      ]},
      {id: "repeat", name: "Repeat", kind: "int", min: 1, max: 16, default: 1},
      {id: "offset", name: "Offset", kind: "float", min: -1, max: 1, default: 0},
      {id: "wrap", name: "Wrap", kind: "enum", options: RAMP_WRAPS, default: 0},
    ],
    // t = in * repeat + offset, then wrapped: Clamp holds the end colours, Repeat starts over, Mirror runs back and forth.
    glsl: `
  float t = in_in(uv) * float(p_repeat) + p_offset;
  if (p_wrap == 1) t = fract(t);
  else if (p_wrap == 2) t = 1.0 - abs(mod(t, 2.0) - 1.0);
  return rampLookup(p_ramp, t);`,
  },
  {
    type: "invert",
    name: "Invert",
    category: "Adjust",
    icon: "mdi:invert-colors",
    keywords: "negative one minus flip",
    inputs: [{id: "in", name: "In", type: "any", default: 0}],
    outputs: [{id: "out", name: "Out", type: "any"}],
    params: [{id: "alpha", name: "Invert Alpha", kind: "bool", default: false}],
    glsl: `
  vec4 c = in_in(uv);
  return vec4(1.0 - c.rgb, p_alpha ? 1.0 - c.a : c.a);`,
  },
  {
    type: "brightcontrast",
    name: "Brightness / Contrast",
    category: "Adjust",
    icon: "mdi:brightness-6",
    keywords: "brightness contrast exposure lighten darken",
    inputs: [{id: "in", name: "In", type: "any", default: 0.5}],
    outputs: [{id: "out", name: "Out", type: "any"}],
    params: [
      {id: "brightness", name: "Brightness", kind: "float", min: -1, max: 1, default: 0},
      {id: "contrast", name: "Contrast", kind: "float", min: -1, max: 1, default: 0.5},
      CLAMP,
    ],
    // (x - 0.5) * (1 + contrast) + 0.5 + brightness: contrast pivots on middle gray; -1 flattens to gray.
    glsl: `
  vec4 c = in_in(uv);
  vec3 v = (c.rgb - 0.5) * (1.0 + p_contrast) + 0.5 + p_brightness;
  return vec4(p_clamp ? clamp(v, 0.0, 1.0) : v, c.a);`,
  },
  {
    type: "hsl",
    name: "HSL Adjust",
    category: "Adjust",
    icon: "mdi:palette",
    keywords: "hue saturation lightness hsv shift color correct",
    inputs: [{id: "in", name: "In", type: "color", default: [0.5, 0.5, 0.5, 1]}],
    outputs: [{id: "out", name: "Out", type: "color"}],
    params: [
      {id: "hue", name: "Hue Shift", kind: "angle", min: -180, max: 180, default: 40},
      {id: "saturation", name: "Saturation", kind: "float", min: -1, max: 1, default: 0.25},
      {id: "lightness", name: "Lightness", kind: "float", min: -1, max: 1, default: 0},
    ],
    // Hue rotates in HSV; saturation scales S by (1 + saturation), clamped to 0..1 because S outside it is not a colour
    // (hsv2rgb would return negative channels); lightness > 0 mixes towards white, < 0 scales towards black.
    glsl: `
  vec4 c = in_in(uv);
  vec3 hsv = rgb2hsv(c.rgb);
  hsv.x = fract(hsv.x + p_hue / 6.2831853);
  hsv.y = clamp(hsv.y * (1.0 + p_saturation), 0.0, 1.0);
  vec3 rgb = hsv2rgb(hsv);
  rgb = p_lightness >= 0.0 ? mix(rgb, vec3(1.0), p_lightness) : rgb * (1.0 + p_lightness);
  return vec4(rgb, c.a);`,
  },
  {
    type: "threshold",
    name: "Threshold",
    category: "Adjust",
    icon: "mdi:circle-half-full",
    keywords: "mask cutoff binary step black white",
    inputs: [{id: "in", name: "In", type: "any", default: 0.5}],
    outputs: [{id: "out", name: "Out", type: "any"}],
    params: [
      {id: "level", name: "Level", kind: "float", min: 0, max: 1, default: 0.5},
      {id: "softness", name: "Softness", kind: "float", min: 0, max: 0.5, default: 0.04},
    ],
    // White above level, black below, with a smooth band softness wide centred on level. smoothstep is undefined for
    // equal edges, so softness 0 uses step.
    glsl: `
  vec4 c = in_in(uv);
  float h = p_softness * 0.5;
  vec3 v = p_softness > 0.0 ? smoothstep(p_level - h, p_level + h, c.rgb) : step(p_level, c.rgb);
  return vec4(v, c.a);`,
  },
  {
    type: "posterize",
    name: "Posterize",
    category: "Adjust",
    icon: "mdi:stairs",
    keywords: "quantize steps terrace levels banding",
    inputs: [{id: "in", name: "In", type: "any", default: 0.5}],
    outputs: [{id: "out", name: "Out", type: "any"}],
    params: [{id: "steps", name: "Steps", kind: "int", min: 2, max: 32, default: 5}],
    // steps evenly spaced levels from 0 to 1 inclusive; 0..1/steps maps to 0 and the top band to 1.
    glsl: `
  vec4 c = in_in(uv);
  float n = max(float(p_steps), 2.0);  // fewer than 2 levels would divide by zero below
  return vec4(min(floor(c.rgb * n), n - 1.0) / (n - 1.0), c.a);`,
  },
  {
    type: "clamp",
    name: "Clamp",
    category: "Adjust",
    icon: "mdi:arrow-collapse-vertical",
    keywords: "limit range min max saturate",
    inputs: [{id: "in", name: "In", type: "any", default: 0.5}],
    outputs: [{id: "out", name: "Out", type: "any"}],
    params: [
      {id: "low", name: "Low", kind: "float", min: 0, max: 1, default: 0.3},
      {id: "high", name: "High", kind: "float", min: 0, max: 1, default: 0.7},
    ],
    glsl: `
  vec4 c = in_in(uv);
  return vec4(clamp(c.rgb, p_low, p_high), c.a);`,
  },
  {
    type: "grayscale",
    name: "Grayscale",
    category: "Adjust",
    icon: "mdi:image-filter-black-white",
    keywords: "desaturate luminance black white channel extract",
    inputs: [{id: "in", name: "In", type: "color", default: [0.5, 0.5, 0.5, 1]}],
    outputs: [{id: "out", name: "Out", type: "gray"}],
    params: [{id: "mode", name: "Mode", kind: "enum", options: GRAYSCALE_MODES.map(([label]) => label), default: 0}],
    glsl: `
  vec4 c = in_in(uv);
  float v;
${glslSwitch("p_mode", "v", GRAYSCALE_MODES.map(([, expression]) => expression))}
  return v;`,
  },
  {
    type: "tint",
    name: "Tint",
    category: "Adjust",
    icon: "mdi:format-color-fill",
    keywords: "colorize duotone gradient map two color multiply",
    inputs: [{id: "in", name: "In", type: "any", default: 0.5}],
    outputs: [{id: "out", name: "Out", type: "color"}],
    params: [
      {id: "mode", name: "Mode", kind: "enum", options: TINT_MODES.map(([label]) => label), default: 0},
      {id: "dark", name: "Dark", kind: "color", default: [0.16, 0.08, 0.05, 1]},
      {id: "light", name: "Light", kind: "color", default: [1, 0.82, 0.55, 1]},
    ],
    // Two Colors maps the input's luminance from Dark to Light; Multiply multiplies by Light; Colorize keeps the input's
    // luminosity and takes Light's hue and saturation (W3C "color" blend).
    glsl: `
  vec4 c = in_in(uv);
  vec3 rgb;
${glslSwitch("p_mode", "rgb", TINT_MODES.map(([, expression]) => expression))}
  return vec4(rgb, c.a);`,
  },
  {
    type: "histscan",
    name: "Histogram Scan",
    category: "Adjust",
    icon: "mdi:chart-histogram",
    keywords: "mask cutoff coverage height threshold scan",
    inputs: [{id: "in", name: "In", type: "gray", default: 0.5}],
    outputs: [{id: "out", name: "Out", type: "gray"}],
    params: [
      {id: "position", name: "Position", kind: "float", min: 0, max: 1, default: 0.5},
      {id: "contrast", name: "Contrast", kind: "float", min: 0, max: 1, default: 0.8},
    ],
    // A linear ramp of width w = 1 - contrast centred on a cut level; the cut slides from 1 + w/2 (all black) at
    // position 0 to -w/2 (all white) at position 1, so position sweeps the coverage fully at any contrast. Contrast 0 at
    // position 0.5 is the identity; contrast 1 is a hard cut (step, since the ramp would divide by zero).
    glsl: `
  float x = in_in(uv);
  float w = 1.0 - p_contrast;
  float cut = mix(1.0 + w * 0.5, -w * 0.5, p_position);
  return w > 0.0 ? clamp((x - cut) / w + 0.5, 0.0, 1.0) : step(cut, x);`,
  },
  {
    type: "remap",
    name: "Remap Range",
    category: "Adjust",
    icon: "mdi:arrow-expand-vertical",
    keywords: "range map rescale normalize fit linear",
    inputs: [{id: "in", name: "In", type: "any", default: 0.5}],
    outputs: [{id: "out", name: "Out", type: "any"}],
    params: [
      {id: "fromLow", name: "From Low", kind: "float", min: 0, max: 1, default: 0.25},
      {id: "fromHigh", name: "From High", kind: "float", min: 0, max: 1, default: 0.75},
      {id: "toLow", name: "To Low", kind: "float", min: 0, max: 1, default: 0},
      {id: "toHigh", name: "To High", kind: "float", min: 0, max: 1, default: 1},
      {...CLAMP, default: false},
    ],
    // Linear map fromLow -> toLow, fromHigh -> toHigh, extrapolated outside unless clamped (to the To range). Equal From
    // values is a hard switch at that value.
    glsl: `
  vec4 c = in_in(uv);
  float range = p_fromHigh - p_fromLow;
  vec3 t = range != 0.0 ? (c.rgb - p_fromLow) / range : step(p_fromLow, c.rgb);
  if (p_clamp) t = clamp(t, 0.0, 1.0);
  return vec4(mix(vec3(p_toLow), vec3(p_toHigh), t), c.a);`,
  },
  {
    type: "autolevels",
    name: "Auto Levels",
    category: "Adjust",
    icon: "mdi:auto-fix",
    keywords: "normalize stretch auto contrast min max range",
    inputs: [{id: "in", name: "In", type: "any", default: 0.5}],
    outputs: [{id: "out", name: "Out", type: "any"}],
    params: [],
    // Stretches the input so its darkest value becomes 0 and its brightest 1 (one min and max over r, g, b together, so
    // colour keeps its hue). The exact min and max come from a reduction: each stage pixel (i, j) in the top-left
    // ceil(size / 16)^2 corner stores (min, max) of the 16x16 block at (16i, 16j) of the previous level; other pixels
    // return at once. Three stages bring a 4096 texture to one pixel (16^3 = 4096); the final pass reads what is left.
    helpers: `
const int AUTO_BLOCK = 16;  // block side per reduction stage; 16^3 = 4096 covers a 4K texture in three stages
int autoRegion(int size) { return (size + AUTO_BLOCK - 1) / AUTO_BLOCK; }
vec2 autoMinMax(vec3 c) { return vec2(minChannel(c), maxChannel(c)); }
#define AUTO_READ_IN(P) autoMinMax(in_in(P).rgb)
#define AUTO_READ_S0(P) stage0(P).xy
#define AUTO_READ_S1(P) stage1(P).xy
#define AUTO_READ_S2(P) stage2(P).xy
// READ(p) gives (min, max) at texel centre p of a level whose valid region is SIZE x SIZE texels.
#define AUTO_REDUCE(READ, SIZE) \\
  int size = SIZE; ivec2 q = ivec2(uv * u_res); \\
  if (q.x >= autoRegion(size) || q.y >= autoRegion(size)) return vec4(0.0); \\
  vec2 mm = vec2(1e30, -1e30); \\
  for (int j = 0; j < AUTO_BLOCK; j++) for (int i = 0; i < AUTO_BLOCK; i++) { \\
    ivec2 t = q * AUTO_BLOCK + ivec2(i, j); \\
    if (t.x < size && t.y < size) { vec2 v = READ((vec2(t) + 0.5) * u_texel); mm = vec2(min(mm.x, v.x), max(mm.y, v.y)); } \\
  } \\
  return vec4(mm, 0.0, 1.0);`,
    stages: [
      `AUTO_REDUCE(AUTO_READ_IN, int(u_res.x + 0.5))`,
      `AUTO_REDUCE(AUTO_READ_S0, autoRegion(int(u_res.x + 0.5)))`,
      `AUTO_REDUCE(AUTO_READ_S1, autoRegion(autoRegion(int(u_res.x + 0.5))))`,
    ],
    glsl: `
  int left = autoRegion(autoRegion(autoRegion(int(u_res.x + 0.5))));  // 1 up to 4096, 2 at 8192, ...
  vec2 mm = vec2(1e30, -1e30);
  for (int j = 0; j < left; j++) for (int i = 0; i < left; i++) {
    vec2 v = AUTO_READ_S2((vec2(i, j) + 0.5) * u_texel);
    mm = vec2(min(mm.x, v.x), max(mm.y, v.y));
  }
  vec4 c = in_in(uv);
  // A flat input has no range to stretch (0 / 0): it passes through unchanged.
  return mm.y > mm.x ? vec4((c.rgb - mm.x) / (mm.y - mm.x), c.a) : c;`,
  },
  {
    type: "colormask",
    name: "Color to Mask",
    category: "Adjust",
    icon: "mdi:eyedropper",
    keywords: "select color key chroma mask pick",
    inputs: [{id: "in", name: "In", type: "color", default: [0.5, 0.5, 0.5, 1]}],
    outputs: [{id: "out", name: "Out", type: "gray"}],
    params: [
      {id: "color", name: "Color", kind: "color", default: [0.9, 0.4, 0.2, 1]},
      {id: "tolerance", name: "Tolerance", kind: "float", min: 0, max: 1, default: 0.2},
      {id: "softness", name: "Softness", kind: "float", min: 0, max: 1, default: 0.15},
    ],
    // White where the rgb distance to Color is below tolerance, fading to black over softness (step when softness is 0,
    // since smoothstep is undefined for equal edges).
    glsl: `
  float d = distance(in_in(uv).rgb, p_color.rgb);
  return p_softness > 0.0 ? 1.0 - smoothstep(p_tolerance, p_tolerance + p_softness, d) : step(d, p_tolerance);`,
  },
];
