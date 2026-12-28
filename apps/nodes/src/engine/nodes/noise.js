/*
  Noise generators (category Noise). Every one tiles: scales are whole repeat counts across the texture and every lattice
  wraps (see glsl/lib.js and glsl/chunks-noise.js). "Evolution" morphs the noise along a loop (flow noise for gradient
  noises, swinging lattice values for value noise, circling feature points for cellular noise) and "Speed" animates it
  while the clock plays, without breaking the tiling. Distances (scratch width, length) are in texture units (0..1), so a
  512 preview matches a 4K export.
*/

const SEED_ARG = "p_seed + u_seed * 101.0";  // node seed plus the graph-wide seed
const PHASE_ARG = "p_evolution + u_time * p_speed";
const SCALE = {id: "scale", name: "Scale", kind: "int", min: 1, max: 64, default: 8};
const SEED = {id: "seed", name: "Seed", kind: "seed", default: 0};
const EVOLUTION = {id: "evolution", name: "Evolution", kind: "angle", min: 0, max: 360, default: 0};
const SPEED = {id: "speed", name: "Speed", kind: "float", min: -4, max: 4, default: 0};
const CONTRAST = {id: "contrast", name: "Contrast", kind: "float", min: 0, max: 4, default: 1};
const JITTER = {id: "jitter", name: "Jitter", kind: "float", min: 0, max: 1, default: 1};
const INVERT = {id: "invert", name: "Invert", kind: "bool", default: false};
const animatedBySpeed = params => params.speed !== 0;
const GRAY_OUT = [{id: "out", name: "Out", type: "gray"}];

/** Pure function. A body that maps a -1..1 noise expression to 0..1 with the Contrast param. @example contrastBody("n").includes("p_contrast") // true */
const contrastBody = expr => `
  float n = ${expr};
  return clamp(n * 0.5 * p_contrast + 0.5, 0.0, 1.0);`;

export default [
  {
    type: "perlin",
    name: "Perlin Noise",
    category: "Noise",
    icon: "mdi:blur",
    keywords: "gradient noise smooth flow",
    inputs: [],
    outputs: GRAY_OUT,
    params: [SCALE, EVOLUTION, SPEED, CONTRAST, SEED],
    animated: animatedBySpeed,
    glsl: contrastBody(`perlinNoise(uv * float(p_scale), vec2(p_scale), ${SEED_ARG}, ${PHASE_ARG})`),
  },
  {
    type: "simplex",
    name: "Simplex Noise",
    category: "Noise",
    icon: "mdi:triangle-outline",
    keywords: "gradient noise smooth psrdnoise flow",
    inputs: [],
    outputs: GRAY_OUT,
    // psrdnoise needs an even number of rows: an odd Scale uses Scale + 1 rows (features squeezed vertically by
    // Scale / (Scale + 1), never stretched sideways). See simplexRows in glsl/chunks-noise.js.
    params: [SCALE, EVOLUTION, SPEED, CONTRAST, SEED],
    animated: animatedBySpeed,
    glsl: contrastBody(`simplexTiled(uv, float(p_scale), ${SEED_ARG}, ${PHASE_ARG})`),
  },
  {
    type: "valuenoise",  // "value" is the Math node "Value" (a constant)
    name: "Value Noise",
    category: "Noise",
    icon: "mdi:blur-radial",
    keywords: "lattice noise blocky smooth",
    inputs: [],
    outputs: GRAY_OUT,
    params: [SCALE, EVOLUTION, SPEED, CONTRAST, SEED],
    animated: animatedBySpeed,
    glsl: contrastBody(`valueNoisePhase(uv * float(p_scale), vec2(p_scale), ${SEED_ARG}, ${PHASE_ARG})`),
  },
  {
    type: "cellular",
    name: "Cellular Noise",
    category: "Noise",
    icon: "mdi:hexagon-multiple-outline",
    keywords: "worley voronoi cells f1 f2 crackle stone",
    inputs: [],
    outputs: GRAY_OUT,
    params: [
      SCALE,
      {id: "mode", name: "Mode", kind: "enum", options: ["F1", "F2", "F2 - F1"], default: 0},
      {id: "metric", name: "Metric", kind: "enum", options: ["Euclidean", "Manhattan", "Chebyshev"], default: 0},
      JITTER, INVERT, EVOLUTION, SPEED, CONTRAST, SEED,
    ],
    animated: animatedBySpeed,
    // Each mode is divided by its typical maximum per metric (measured), so defaults fill 0..1 without clipping much.
    helpers: `
const float CELL_RANGE[9] = float[9](0.75, 1.0, 0.6,   1.0, 1.3, 0.85,   0.6, 0.85, 0.5);  // [metric * 3 + mode]`,
    glsl: `
  vec4 w = cellular(uv * float(p_scale), vec2(p_scale), ${SEED_ARG}, p_jitter, ${PHASE_ARG}, p_metric);
  float v = (p_mode == 0 ? w.x : p_mode == 1 ? w.y : w.y - w.x) / CELL_RANGE[p_metric * 3 + p_mode];
  v = (v - 0.5) * p_contrast + 0.5;
  return clamp(p_invert ? 1.0 - v : v, 0.0, 1.0);`,
  },
  {
    type: "voronoi",
    name: "Voronoi",
    category: "Noise",
    icon: "mdi:vector-polygon",
    keywords: "cells cracks mosaic stained glass cobblestone edges worley",
    inputs: [],
    outputs: [
      {id: "distance", name: "Distance", type: "gray"},
      {id: "edges", name: "Edges", type: "gray"},
      {id: "cells", name: "Cells", type: "gray"},
      {id: "color", name: "Color", type: "color"},
    ],
    params: [
      SCALE, JITTER,
      // Edges: the exact distance to the cell border, in cells, divided by Edge Width (0 on the border, 1 from there in)
      {id: "edgeWidth", name: "Edge Width", kind: "float", min: 0.01, max: 1, default: 0.3},
      EVOLUTION, SPEED, SEED,
    ],
    animated: animatedBySpeed,
    helpers: `
vec4 voronoiHere(vec2 uv) { return voronoiBorder(uv * float(p_scale), vec2(p_scale), ${SEED_ARG}, p_jitter, ${PHASE_ARG}); }`,
    glsl: {
      distance: `return clamp(voronoiHere(uv).y / 0.75, 0.0, 1.0);`,  // 0.75 cells: a typical largest F1 at jitter 1
      edges: `return clamp(voronoiHere(uv).x / max(p_edgeWidth, 1e-4), 0.0, 1.0);`,
      cells: `return voronoiHere(uv).z;`,
      color: `
  vec4 v = voronoiHere(uv);
  return vec4(hsv2rgb(vec3(v.z, 0.45 + 0.4 * v.w, 0.55 + 0.4 * fract(v.w * 7.13))), 1.0);`,
    },
  },
  {
    type: "fbm",
    name: "Fractal Noise",
    category: "Noise",
    icon: "mdi:cloud-outline",
    keywords: "fbm fractal brownian clouds turbulence ridged billow octaves marble warp",
    inputs: [],
    outputs: GRAY_OUT,
    params: [
      {...SCALE, default: 4},
      {id: "base", name: "Base", kind: "enum", options: ["Perlin", "Simplex", "Value", "Cellular"], default: 0},
      {id: "mode", name: "Mode", kind: "enum", options: ["Standard", "Ridged", "Billow"], default: 0},
      {id: "octaves", name: "Octaves", kind: "int", min: 1, max: 12, default: 6},
      {id: "roughness", name: "Roughness", kind: "float", min: 0, max: 1, default: 0.5},
      // Whole numbers only: each octave must repeat a whole number of times across the texture to tile
      {id: "lacunarity", name: "Lacunarity", kind: "int", min: 1, max: 6, default: 2},
      // Domain warp: the noise is looked up at uv displaced by two more fractal noises (Inigo Quilez's warping),
      // Warp 1 displaces by about one base cell. Swirls, marble veins, smoke.
      {id: "warp", name: "Warp", kind: "float", min: 0, max: 4, default: 0},
      EVOLUTION, SPEED, CONTRAST, SEED,
    ],
    animated: animatedBySpeed,
    helpers: `
float fbmHere(vec2 uv, float seed) {
  return fbmNoise(p_base, uv, float(p_scale), p_octaves, p_roughness, float(p_lacunarity), p_mode, seed, ${PHASE_ARG});
}`,
    glsl: `
  float seed = ${SEED_ARG};
  vec2 at = uv;
  if (p_warp != 0.0) at += (vec2(fbmHere(uv, seed + 41.0), fbmHere(uv, seed + 73.0)) - 0.5) * 2.0 * p_warp / float(p_scale);
  float v = fbmHere(at, seed);
  return clamp((v - 0.5) * p_contrast + 0.5, 0.0, 1.0);`,
  },
  {
    type: "white",
    name: "White Noise",
    category: "Noise",
    icon: "mdi:dots-grid",
    keywords: "random static grain dither pixel",
    inputs: [],
    outputs: GRAY_OUT,
    params: [
      // Per Pixel: one random value per output pixel (changes with resolution, like film grain); off: Scale cells across
      {id: "perPixel", name: "Per Pixel", kind: "bool", default: true},
      {...SCALE, default: 256, max: 1024},
      SPEED, SEED,
    ],
    animated: animatedBySpeed,  // a new pattern Speed times per second
    glsl: `
  vec2 cells = p_perPixel ? u_res : vec2(p_scale);
  return hash21(wrapCell(floor(uv * cells), cells), ${SEED_ARG} + floor(u_time * p_speed) * 0.731);`,
  },
  {
    type: "grunge",
    name: "Grunge",
    category: "Noise",
    icon: "mdi:spray",
    keywords: "dirt stains speckles weathering wear rust grime damage",
    inputs: [],
    outputs: GRAY_OUT,
    params: [
      {...SCALE, default: 3, max: 16},
      {id: "coverage", name: "Stain Coverage", kind: "float", min: 0, max: 1, default: 0.45},
      {id: "softness", name: "Stain Softness", kind: "float", min: 0, max: 1, default: 0.4},
      {id: "speckles", name: "Speckles", kind: "float", min: 0, max: 1, default: 0.5},
      {id: "speckleSize", name: "Speckle Size", kind: "float", min: 0, max: 1, default: 0.4},
      {id: "grit", name: "Grit", kind: "float", min: 0, max: 1, default: 0.5},
      SEED,
    ],
    // White is dirt. Stains: a warped fractal noise cut at a threshold set by Coverage, with a gritty, eaten-away edge, a
    // mottled inside and a slightly darker dried rim. Speckles: sparse random-sized dots from a warped cellular noise, so
    // they are irregular, not round. Grit: fine fractal noise that breaks up both and adds grain.
    helpers: `
const float SPECKLE_CELLS = 12.0;  // speckle cells per stain cell
const float GRIT_CELLS = 16.0;     // grit cells per stain cell
float grungeAt(vec2 uv) {
  float seed = ${SEED_ARG}, s = float(p_scale);
  float grit = fbmNoise(0, uv, s * GRIT_CELLS, 4, 0.65, 2.0, 0, seed + 5.0, 0.0);
  vec2 warp = vec2(fbmNoise(0, uv, s, 4, 0.5, 2.0, 0, seed + 11.0, 0.0), fbmNoise(0, uv, s, 4, 0.5, 2.0, 0, seed + 23.0, 0.0)) - 0.5;
  float field = fbmNoise(0, uv + warp * 1.5 / s, s, 7, 0.55, 2.0, 0, seed, 0.0) + (grit - 0.5) * 0.45 * p_grit;
  float edge = mix(0.66, 0.36, p_coverage), soft = 0.015 + 0.2 * p_softness;
  float stains = smoothstep(edge - soft, edge + soft, field);
  float rim = stains * (1.0 - smoothstep(edge + soft, edge + soft + 0.06, field));
  float mottle = fbmNoise(0, uv, s * 4.0, 5, 0.6, 2.0, 0, seed + 3.0, 0.0);
  float dirt = stains * (0.45 + 0.7 * mottle) + rim * 0.25;
  float sc = s * SPECKLE_CELLS;
  vec4 w = cellular(uv * sc + warp * 4.0, vec2(sc), seed + 31.0, 1.0, 0.0, 0);
  float radius = p_speckleSize * (0.08 + 0.32 * fract(w.z * 13.7));
  float speckle = (1.0 - smoothstep(radius * 0.4, radius, w.x)) * step(1.0 - p_speckles * 0.5, w.z) * (0.5 + 0.5 * fract(w.z * 31.1));
  float grain = (grit - 0.5) * 0.25 * p_grit;
  return clamp(max(dirt, speckle) + grain * (0.3 + dirt), 0.0, 1.0);
}`,
    glsl: `return grungeAt(uv);`,
  },
  {
    type: "scratches",
    name: "Scratches",
    category: "Noise",
    icon: "mdi:slash-forward",
    keywords: "lines wear metal brushed scuffs sci-fi damage",
    inputs: [],
    outputs: GRAY_OUT,
    params: [
      {id: "count", name: "Count", kind: "int", min: 1, max: 1000, default: 160},
      {id: "length", name: "Length", kind: "float", min: 0.01, max: 1, default: 0.18},
      {id: "lengthVariation", name: "Length Variation", kind: "float", min: 0, max: 1, default: 0.7},
      {id: "angle", name: "Angle", kind: "angle", min: 0, max: 180, default: 30},
      {id: "spread", name: "Angle Spread", kind: "angle", min: 0, max: 180, default: 40},
      {id: "width", name: "Width", kind: "float", min: 0.0005, max: 0.01, step: 0.0001, default: 0.002},
      {id: "intensityVariation", name: "Intensity Variation", kind: "float", min: 0, max: 1, default: 0.7},
      SEED,
    ],
    // Scratches sit on a grid of cells, SCRATCH_SLOTS per cell, each kept with the probability that gives Count in total.
    // Each pixel visits every cell whose scratches can reach it (the search radius follows Length). Ends taper; widths below
    // a pixel are widened to one pixel and dimmed to keep the same ink, so every resolution looks alike.
    helpers: `
const int SCRATCH_SLOTS = 3;
float scratchesAt(vec2 uv) {
  float seed = ${SEED_ARG};
  float cells = max(1.0, ceil(sqrt(float(p_count) / float(SCRATCH_SLOTS))));
  float keep = float(p_count) / (cells * cells * float(SCRATCH_SLOTS));
  float halfLen = 0.5 * p_length * cells;
  int reach = int(ceil(halfLen + p_width * cells));
  float aa = 0.75 * u_texel.x * cells, w = p_width * cells, wide = max(w, aa);
  vec2 p = uv * cells, home = floor(p);
  float best = 0.0;
  for (int y = -reach; y <= reach; y++) for (int x = -reach; x <= reach; x++) {
    vec2 cell = home + vec2(float(x), float(y));
    vec2 key = wrapCell(cell, vec2(cells));
    for (int k = 0; k < SCRATCH_SLOTS; k++) {
      vec3 a = hash23(key, seed + float(k) * 7.31), b = hash23(key, seed + float(k) * 7.31 + 3.7);
      if (a.z >= keep) continue;
      float angle = p_angle + (b.x - 0.5) * p_spread;
      vec2 dir = vec2(cos(angle), -sin(angle)) * halfLen * (1.0 - p_lengthVariation * b.y);  // -sin: uv.y points down
      vec2 c = cell + a.xy;
      vec2 hit = segmentDistance(p, c - dir, c + dir);
      float taper = sqrt(sin(3.14159265 * hit.y));
      float line = 1.0 - smoothstep(0.0, wide * taper + 1e-6, hit.x);
      best = max(best, line * (w / wide) * (1.0 - p_intensityVariation * b.z));
    }
  }
  return best;
}`,
    glsl: `return scratchesAt(uv);`,
  },
  {
    type: "wave",
    name: "Wave",
    category: "Noise",
    icon: "mdi:sine-wave",
    keywords: "stripes sine triangle sawtooth square lines rings wood grain bands",
    inputs: [],
    outputs: GRAY_OUT,
    params: [
      {id: "shape", name: "Shape", kind: "enum", options: ["Sine", "Triangle", "Sawtooth", "Square"], default: 0},
      {id: "repeats", name: "Repeats", kind: "int", min: 1, max: 64, default: 8},
      // To tile, the stripes must cross the texture a whole number of times along x and along y: the direction
      // (Repeats·cos, Repeats·sin) is rounded to whole numbers, so the angle snaps to the nearest tiling one.
      {id: "angle", name: "Angle", kind: "angle", min: 0, max: 180, default: 0},
      {id: "phase", name: "Phase", kind: "float", min: 0, max: 1, default: 0},
      {id: "distortion", name: "Distortion", kind: "float", min: 0, max: 4, default: 0},
      {id: "distortionScale", name: "Distortion Scale", kind: "int", min: 1, max: 32, default: 3},
      SPEED, SEED,
    ],
    animated: animatedBySpeed,
    glsl: `
  vec2 dir = floor(vec2(cos(p_angle), sin(p_angle)) * float(p_repeats) + 0.5);
  float t = dot(uv, vec2(dir.x, -dir.y)) + p_phase + u_time * p_speed;  // -y: uv.y points down, angles turn counter-clockwise
  if (p_distortion != 0.0) t += (fbmNoise(0, uv, float(p_distortionScale), 4, 0.5, 2.0, 0, ${SEED_ARG}, 0.0) - 0.5) * 2.0 * p_distortion;
  float f = fract(t);
  if (p_shape == 1) return 1.0 - abs(2.0 * f - 1.0);
  if (p_shape == 2) return f;
  if (p_shape == 3) { float aa = fwidth(t); return smoothstep(0.5 - aa, 0.5 + aa, abs(2.0 * f - 1.0)); }  // antialiased over a pixel
  return 0.5 - 0.5 * cos(6.2831853 * t);`,
  },
];
