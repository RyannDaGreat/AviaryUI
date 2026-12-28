/*
  Neighbourhood filters: they read their input's texture around each pixel. Distances are in texture units (0..1) where
  that keeps the look the same at every resolution, so a 512 preview matches a 4K export.
*/

export default [
  {
    type: "blur",
    name: "Blur",
    category: "Filter",
    icon: "mdi:blur-linear",
    keywords: "gaussian soften",
    inputs: [{id: "in", name: "In", type: "any", default: 0}],
    outputs: [{id: "out", name: "Out", type: "any"}],
    params: [{id: "radius", name: "Radius", kind: "float", min: 0, max: 0.1, default: 0.01}],
    // Separable Gaussian: a horizontal stage, then the vertical pass reads it. Sigma is radius / 2; taps cover 2 sigma
    // and are spread so the tap count stays bounded however large the radius is. BLUR(read, dir) is the shared loop.
    helpers: `
const int BLUR_TAPS = 24;  // taps either side of the centre; enough for a smooth Gaussian at any radius
#define BLUR(READ, DIR) \\
  if (p_radius <= 0.0) return READ(uv); \\
  vec4 sum = vec4(0.0); float total = 0.0; \\
  for (int i = -BLUR_TAPS; i <= BLUR_TAPS; i++) { \\
    float x = float(i) / float(BLUR_TAPS) * p_radius; \\
    float w = exp(-2.0 * x * x / (p_radius * p_radius)); \\
    sum += w * READ(uv + DIR * x); total += w; \\
  } \\
  return sum / total;`,
    stages: [`BLUR(in_in, vec2(1.0, 0.0))`],
    glsl: `BLUR(stage0, vec2(0.0, 1.0))`,
  },
  {
    type: "normal",
    name: "Normal Map",
    category: "Filter",
    icon: "mdi:arrow-up-bold-box-outline",
    keywords: "height bump tangent",
    inputs: [{id: "height", name: "Height", type: "gray", default: 0.5}],
    outputs: [{id: "out", name: "Normal", type: "color"}],
    params: [
      {id: "strength", name: "Strength", kind: "float", min: 0, max: 50, default: 8},
      {id: "directx", name: "DirectX (Y down)", kind: "bool", default: false},
    ],
    // Sobel slope of the height field (height per texture width) times strength / 256; tangent-space normal packed 0..1.
    // uv.y grows downwards on screen, so the slope towards screen-up is -d/d(uv.y). OpenGL maps put +Y (green) up.
    glsl: `
  vec2 t = u_texel;
  float tl = in_height(uv + vec2(-t.x, -t.y)), tc = in_height(uv - vec2(0.0, t.y)), tr = in_height(uv + vec2(t.x, -t.y));
  float ml = in_height(uv - vec2(t.x, 0.0)), mr = in_height(uv + vec2(t.x, 0.0));
  float bl = in_height(uv + vec2(-t.x, t.y)), bc = in_height(uv + vec2(0.0, t.y)), br = in_height(uv + t);
  float slopeRight = ((tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl)) / (8.0 * t.x);
  float slopeUp = ((tl + 2.0 * tc + tr) - (bl + 2.0 * bc + br)) / (8.0 * t.y);
  vec3 n = normalize(vec3(-slopeRight * p_strength / 256.0, -slopeUp * p_strength / 256.0, 1.0));
  if (p_directx) n.y = -n.y;
  return vec4(n * 0.5 + 0.5, 1.0);`,
  },
  {
    type: "edge",
    name: "Edge Detect",
    category: "Filter",
    icon: "mdi:vector-polyline",
    keywords: "outline contour sobel border ridge",
    inputs: [{id: "in", name: "Height", type: "gray", default: 0.5}],
    outputs: [{id: "out", name: "Out", type: "gray"}],  // out: 1 on edges (where the input changes quickly), 0 on flat areas
    params: [
      {id: "width", name: "Width", kind: "float", min: 0, max: 0.05, default: 0.006},
      {id: "softness", name: "Softness", kind: "float", min: 0, max: 1, default: 0.3},
      {id: "invert", name: "Invert", kind: "bool", default: false},
      {id: "tolerance", name: "Tolerance", kind: "float", min: 0, max: 1, default: 0.15},
    ],
    // Sobel gradient with taps Width apart (uv, never less than a pixel); its length times 2 * Width is the height change
    // across the kernel, scaled by EDGE_GAIN so that the default shows the steep flanks of a Perlin map. Changes below
    // Tolerance are ignored; Softness is how wide the ramp from "no edge" to "edge" is, above Tolerance. Invert flips the result.
    helpers: `const float EDGE_GAIN = 8.0;  // scales the height change across the kernel so that a Perlin map (slopes of up to about 10 per uv) shows lines on its steepest flanks`,
    glsl: `
  float spacing = max(p_width, u_texel.x);
  float change = length(SOBEL_SLOPE(in_in, uv, spacing)) * 2.0 * spacing * EDGE_GAIN;
  float edge = smoothstep(p_tolerance, p_tolerance + max(p_softness, 1.0e-3), change);
  return p_invert ? 1.0 - edge : edge;`,
  },
  {
    type: "ao",
    name: "Ambient Occlusion",
    category: "Filter",
    icon: "mdi:circle-half-full",
    keywords: "occlusion shadow cavity horizon crevice dirt height",
    inputs: [{id: "height", name: "Height", type: "gray", default: 0.5}],
    outputs: [{id: "out", name: "Out", type: "gray"}],  // out: 1 open, 0 fully occluded
    params: [
      {id: "radius", name: "Radius", kind: "float", min: 0, max: 0.25, default: 0.04},
      {id: "strength", name: "Strength", kind: "float", min: 0, max: 4, default: 2},
      {id: "directions", name: "Directions", kind: "int", min: 2, max: 32, default: 8},
      {id: "bias", name: "Bias", kind: "float", min: 0, max: 1, default: 0.1},
    ],
    // Horizon-based AO of a height field. For each of Directions rays round the pixel, AO_STEPS samples out to Radius (uv)
    // find the highest horizon: the sine of the elevation angle to a sample is dh / sqrt(dh^2 + dist^2) (dh = height
    // difference scaled by AO_HEIGHT, dist in uv), faded to 0 at Radius. Horizons below Bias are ignored (stops flat
    // areas from speckling); the mean over the rays times Strength is subtracted from 1. The cost is
    // Directions * AO_STEPS taps. Reads with REPEAT wrap, so it tiles; the height is read at the node's own resolution.
    helpers: `
const int AO_STEPS = 8;           // samples per ray: enough that thin walls are not stepped over, at a bounded cost
const float AO_HEIGHT = 0.2;      // a full 0..1 height difference is this tall in uv units`,
    glsl: `
  float centre = in_height(uv);
  int rays = max(p_directions, 1);
  float total = 0.0;
  for (int d = 0; d < rays; d++) {
    float angle = 6.2831853 * float(d) / float(rays);
    vec2 direction = vec2(cos(angle), sin(angle));
    float horizon = 0.0;
    for (int k = 1; k <= AO_STEPS; k++) {
      float t = float(k) / float(AO_STEPS);
      float dist = p_radius * t;
      float rise = (in_height(uv + direction * dist) - centre) * AO_HEIGHT;
      horizon = max(horizon, rise / sqrt(rise * rise + dist * dist) * (1.0 - t * t));
    }
    total += max(horizon - p_bias, 0.0);
  }
  return clamp(1.0 - p_strength * total / float(rays), 0.0, 1.0);`,
  },
  {
    type: "curvature",
    name: "Curvature",
    category: "Filter",
    icon: "mdi:vector-curve",
    keywords: "convex concave edge wear cavity laplacian",
    inputs: [{id: "in", name: "Height", type: "gray", default: 0.5}],
    outputs: [{id: "out", name: "Out", type: "gray"}],  // out: 0.5 flat, above 0.5 convex (ridges, edges), below 0.5 concave (grooves)
    params: [
      {id: "radius", name: "Radius", kind: "float", min: 0, max: 0.1, default: 0.01},
      {id: "strength", name: "Strength", kind: "float", min: 0, max: 8, default: 1.5},
    ],
    // Laplacian of the height: the pixel minus the mean of 8 taps on a ring of Radius (uv, never less than a pixel),
    // times 4 / Radius^2 (the ring's mean differs from the centre by Radius^2 / 4 of the Laplacian, so the result does not
    // change with Radius, which only sets how wide the edges are), divided by CURVATURE_RANGE, times Strength, around 0.5.
    // A ridge sits above its surroundings so it comes out above 0.5. Use it as a mask for edge wear.
    helpers: `const float CURVATURE_RANGE = 1000.0;  // a Laplacian of this size per uv^2 is a full swing at Strength 1 (Perlin at scale 4 reaches about 300)`,
    glsl: `
  float spacing = max(p_radius, u_texel.x);
  float ring = 0.0;
  for (int k = 0; k < 8; k++) {
    float angle = 0.7853982 * float(k);
    ring += in_in(uv + spacing * vec2(cos(angle), sin(angle)));
  }
  float laplacian = (in_in(uv) - ring / 8.0) * 4.0 / (spacing * spacing);
  return clamp(0.5 + p_strength * laplacian / CURVATURE_RANGE, 0.0, 1.0);`,
  },
  {
    type: "sharpen",
    name: "Sharpen",
    category: "Filter",
    icon: "mdi:image-filter-center-focus",
    keywords: "unsharp mask detail crisp",
    inputs: [{id: "in", name: "In", type: "any", default: 0}],
    outputs: [{id: "out", name: "Out", type: "any"}],  // out: the input with its detail boosted; alpha unchanged
    params: [
      {id: "amount", name: "Amount", kind: "float", min: 0, max: 4, default: 1},
      {id: "radius", name: "Radius", kind: "float", min: 0, max: 0.05, default: 0.004},
    ],
    // Unsharp mask: in + Amount * (in - blur), where blur is a 3x3 binomial kernel (1 2 1 / 2 4 2 / 1 2 1) whose taps are
    // Radius apart (uv, never less than a pixel). The result is not clamped, so values may leave 0..1.
    glsl: `
  float spacing = max(p_radius, u_texel.x);
  vec4 blurred = vec4(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++)
    blurred += in_in(uv + spacing * vec2(float(x), float(y))) * float((2 - abs(x)) * (2 - abs(y)));
  blurred /= 16.0;
  vec4 c = in_in(uv);
  return vec4(c.rgb + p_amount * (c.rgb - blurred.rgb), c.a);`,
  },
  {
    type: "emboss",
    name: "Emboss",
    category: "Filter",
    icon: "mdi:cube-outline",
    keywords: "relief bump light shade lit height",
    inputs: [{id: "in", name: "Height", type: "gray", default: 0.5}],
    outputs: [{id: "out", name: "Out", type: "gray"}],  // out: 0.5 on flat areas, brighter on slopes facing the light, darker on the others
    params: [
      {id: "angle", name: "Light Angle", kind: "angle", min: 0, max: 360, default: 135},
      {id: "strength", name: "Strength", kind: "float", min: 0, max: 16, default: 2},
    ],
    // Light Angle is where the light comes from, counter-clockwise from the right (135 = top-left). The slope (Sobel, one
    // pixel taps, height per uv) along the light is subtracted from 0.5 and scaled by Strength * EMBOSS_GAIN: a surface
    // that falls towards the light is lit.
    helpers: `const float EMBOSS_GAIN = 0.025;  // a slope of 1 (height per uv) at Strength 1 moves the gray by this much`,
    glsl: `
  vec2 slope = SOBEL_SLOPE(in_in, uv, u_texel.x);
  return clamp(0.5 - p_strength * EMBOSS_GAIN * dot(slope, vec2(cos(p_angle), -sin(p_angle))), 0.0, 1.0);`,
  },
  {
    type: "pixelate",
    name: "Pixelate",
    category: "Filter",
    icon: "mdi:grid-large",
    keywords: "mosaic blocks pixels squares low-res",
    inputs: [{id: "in", name: "In", type: "any", default: 0}],
    outputs: [{id: "out", name: "Out", type: "any"}],  // out: the input as Cells x Cells flat squares
    params: [{id: "cells", name: "Cells", kind: "int", min: 1, max: 256, default: 32}],
    // Each cell shows the input at its centre. Whole cell counts, so it tiles.
    glsl: `
  float cells = float(max(p_cells, 1));
  return in_in((floor(uv * cells) + 0.5) / cells);`,
  },
  {
    type: "dilate",
    name: "Grow / Shrink",
    category: "Filter",
    icon: "mdi:arrow-expand-all",
    keywords: "dilate erode expand contract maximum minimum thicken thin morphology",
    inputs: [{id: "in", name: "In", type: "any", default: 0}],
    outputs: [{id: "out", name: "Out", type: "any"}],  // out: the largest (Grow) or smallest (Shrink) value within Radius of each pixel
    params: [
      {id: "radius", name: "Radius", kind: "float", min: 0, max: 0.1, default: 0.01},
      {id: "mode", name: "Mode", kind: "enum", options: ["Grow", "Shrink"], default: 0},
    ],
    // Takes the maximum (Grow) or minimum (Shrink) of the input over a round kernel of Radius (uv), per channel. The
    // kernel is DILATE_TAPS golden-spiral points over the disk, so the cost stays the same at any radius; a very large
    // radius leaves gaps between taps and looks dotted (use two nodes in a row for that).
    helpers: `const int DILATE_TAPS = 96;  // fixed tap count bounds the cost; 96 fills a disk smoothly up to about 12 pixels radius`,
    glsl: `
  vec4 result = in_in(uv);
  for (int k = 0; k < DILATE_TAPS; k++) {
    vec4 v = in_in(uv + p_radius * goldenDisk(k, DILATE_TAPS));
    result = p_mode == 0 ? max(result, v) : min(result, v);
  }
  return result;`,
  },
];
