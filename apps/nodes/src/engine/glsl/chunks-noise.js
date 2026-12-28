/*
  GLSL chunks for the generator nodes (noise, patterns, shapes). See lib.js for the chunk format and conventions:
  every pattern is periodic (callers pass whole repeat counts), seeds are floats, noises are about -1..1.
  Shape-space convention here: shape functions take p with +y UP (callers flip uv.y, which grows downwards on screen).
*/

/** @type {import("./lib.js").Chunk[]} */
export default [
  {
    name: "phasevalue",
    provides: ["valueNoisePhase"],
    deps: ["hash", "wrapcell"],
    code: /* glsl */ `
// Periodic value noise, about -1..1. Each lattice value swings on its own sine wave as phase turns, so animating phase
// morphs the noise, loops every 2π and never breaks tiling. phase 0 is a plain value noise.
float valueNoisePhase(vec2 p, vec2 period, float seed, float phase) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec4 a = vec4(hash21(wrapCell(i, period), seed), hash21(wrapCell(i + vec2(1.0, 0.0), period), seed),
                hash21(wrapCell(i + vec2(0.0, 1.0), period), seed), hash21(wrapCell(i + vec2(1.0, 1.0), period), seed));
  vec4 v = sin(a * 6.2831853 + phase);
  return mix(mix(v.x, v.y, u.x), mix(v.z, v.w, u.x), u.y);
}
`,
  },
  {
    name: "simplexgrid",
    provides: ["simplexRows", "simplexTiled"],
    deps: ["simplex"],
    code: /* glsl */ `
// Rows of the periodic simplex lattice for a whole number of columns. psrdnoise needs an even y period, so an even scale
// keeps its rows (square, as designed) and an odd scale uses scale + 1 rows: features are squeezed vertically by
// scale / (scale + 1) (scale 1 -> 2 rows, scale 3 -> 4, scale 9 -> 10). Tiling stays exact either way.
float simplexRows(float scale) { return 2.0 * ceil(scale * 0.5); }
// Periodic simplex noise, about -1..1, with scale columns across the texture (any whole number) and simplexRows rows.
float simplexTiled(vec2 uv, float scale, float seed, float phase) {
  vec2 period = vec2(scale, simplexRows(scale));
  return simplexNoise(uv * period, period, seed, phase);
}
`,
  },
  {
    name: "cellular",
    provides: ["featurePoint", "cellular", "voronoiBorder"],
    deps: ["hash", "wrapcell", "rotate", "worley"],
    code: /* glsl */ `
// Feature point of a lattice cell, in that cell's coordinates. jitter 0 puts it at the centre, 1 anywhere in the cell.
// phase turns each point's offset around the cell centre (half the points each way): animating it moves the cells and
// loops every 2π. Offsets reach 0.71 * jitter cells from the centre, so the 5x5 searches below stay exact up to jitter 1.4.
vec2 featurePoint(vec2 cell, vec2 period, float seed, float jitter, float phase) {
  vec3 h = hash23(wrapCell(cell, period), seed);
  return 0.5 + rotate2((h.xy - 0.5) * jitter, h.z < 0.5 ? phase : -phase);
}
// Periodic cellular (Worley) noise over a 5x5 neighbourhood, so F1 and F2 are exact even for moving points.
// metric: 0 Euclidean, 1 Manhattan, 2 Chebyshev. Returns (F1, F2, random 0..1 id of the nearest cell, unused), in cells.
vec4 cellular(vec2 p, vec2 period, float seed, float jitter, float phase, int metric) {
  vec2 i = floor(p), f = fract(p);
  float f1 = 8.0, f2 = 8.0;
  vec2 nearest = i;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 o = vec2(float(x), float(y));
    float d = metricDistance(o + featurePoint(i + o, period, seed, jitter, phase) - f, metric);
    if (d < f1) { f2 = f1; f1 = d; nearest = i + o; }
    else if (d < f2) f2 = d;
  }
  return vec4(f1, f2, hash21(wrapCell(nearest, period), seed + 17.0), 0.0);
}
// Exact Euclidean distance to the Voronoi cell border (Inigo Quilez's two-pass method), periodic. The first pass finds the
// nearest point; the second measures the distance to each bisector between it and its neighbours.
// Returns (border distance, F1, random 0..1 id of the cell, random 0..1 second id), in cells.
vec4 voronoiBorder(vec2 p, vec2 period, float seed, float jitter, float phase) {
  vec2 i = floor(p), f = fract(p);
  vec2 nearCell = i, nearR = vec2(8.0);
  float nearD = 64.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 o = vec2(float(x), float(y));
    vec2 r = o + featurePoint(i + o, period, seed, jitter, phase) - f;
    float d = dot(r, r);
    if (d < nearD) { nearD = d; nearR = r; nearCell = i + o; }
  }
  float border = 8.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 c = nearCell + vec2(float(x), float(y));
    if (x == 0 && y == 0) continue;
    vec2 r = c - i + featurePoint(c, period, seed, jitter, phase) - f;
    vec2 gap = r - nearR;
    if (dot(gap, gap) > 1e-8) border = min(border, dot(0.5 * (nearR + r), normalize(gap)));
  }
  vec2 key = wrapCell(nearCell, period);
  return vec4(border, sqrt(nearD), hash21(key, seed + 17.0), hash21(key, seed + 29.0));
}
`,
  },
  {
    name: "fractal",
    provides: ["baseNoise", "fbmNoise"],
    deps: ["perlin", "simplexgrid", "phasevalue", "cellular"],
    code: /* glsl */ `
// One octave of a base noise across the texture with a whole number of repeats, about -1..1.
// base: 0 Perlin, 1 Simplex, 2 Value, 3 Cellular (F1, remapped so its mean sits near 0).
float baseNoise(int base, vec2 uv, float scale, float seed, float phase) {
  if (base == 1) return simplexTiled(uv, scale, seed, phase);
  if (base == 2) return valueNoisePhase(uv * scale, vec2(scale), seed, phase);
  if (base == 3) return cellular(uv * scale, vec2(scale), seed, 1.0, phase, 0).x * 2.6 - 1.0;
  return perlinNoise(uv * scale, vec2(scale), seed, phase);
}
// Fractal sum of octaves, 0..1. Octave k repeats scale * lacunarity^k times (whole numbers, so it tiles), weighs
// gain^k and turns its phase k + 1 times as fast (so animation still loops every 2π).
// mode: 0 standard, 1 ridged (sharp crests where the noise crosses 0), 2 billow (|noise|, puffy). Ridged and billow
// octaves are re-centred on their measured means, and every mode divides by the root-sum-square of the weights, which
// keeps the mean near 0.5 and the contrast steady as octaves are added.
const float BILLOW_MEAN = 0.28;  // mean |noise| of one Perlin octave (measured)
const float RIDGE_MEAN = 0.55;   // mean (1 - |noise|)^2 of one Perlin octave (measured)
float fbmNoise(int base, vec2 uv, float scale, int octaves, float gain, float lacunarity, int mode, float seed, float phase) {
  float sum = 0.0, weight = 1.0, squares = 0.0, freq = scale;
  for (int k = 0; k < octaves; k++) {
    float n = baseNoise(base, uv, freq, seed + float(k) * 13.17, phase * float(k + 1));
    if (mode == 1) { float r = 1.0 - abs(n); n = (r * r - RIDGE_MEAN) * 2.0; }
    else if (mode == 2) n = (abs(n) - BILLOW_MEAN) * 2.0;
    sum += n * weight;
    squares += weight * weight;
    weight *= gain;
    freq *= lacunarity;
  }
  return 0.5 + 0.5 * sum / sqrt(squares);
}
`,
  },
  {
    name: "shapes2d",
    provides: ["sdRoundRect", "sdChamferRect", "sdPolygonN", "sdStarN", "sdTriangleEq", "sdCrossShape", "shapeSdf", "shapeDepth", "shapeProfile"],
    deps: [],
    code: /* glsl */ `
// Signed distances (negative inside), after Inigo Quilez's 2D distance functions. p has +y up.
float sdRoundRect(vec2 p, vec2 halfSize, float radius) {
  vec2 q = abs(p) - halfSize + radius;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
}
// A rectangle with its four corners cut at 45 degrees by chamfer (exact inside, which is where bevels are drawn).
float sdChamferRect(vec2 p, vec2 halfSize, float chamfer) {
  vec2 q = abs(p) - halfSize;
  float box = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  return max(box, (q.x + q.y + chamfer) * 0.70710678);
}
// Regular polygon with n sides and apothem (inradius) r, a vertex pointing up.
float sdPolygonN(vec2 p, float r, int n) {
  float an = 6.2831853 / float(n);
  float he = r * tan(0.5 * an);
  p = -p.yx;
  float bn = an * floor((atan(p.y, p.x) + 0.5 * an) / an);
  vec2 cs = vec2(cos(bn), sin(bn));
  p = mat2(cs.x, -cs.y, cs.y, cs.x) * p;
  return length(p - vec2(r, clamp(p.y, -he, he))) * sign(p.x - r);
}
// Star with n points on a circle of radius r; m in 2..n sets the inner angle (2 thin spikes, n a plain polygon).
float sdStarN(vec2 p, float r, int n, float m) {
  float an = 3.14159265 / float(n), en = 3.14159265 / m;
  vec2 acs = vec2(cos(an), sin(an)), ecs = vec2(cos(en), sin(en));
  float bn = mod(atan(p.x, p.y), 2.0 * an) - an;
  p = length(p) * vec2(cos(bn), abs(sin(bn)));
  p -= r * acs;
  p += ecs * clamp(-dot(p, ecs), 0.0, r * acs.y / ecs.y);
  return length(p) * sign(p.x);
}
// Equilateral triangle pointing up with half side h (centred on its centroid).
float sdTriangleEq(vec2 p, float h) {
  const float k = 1.7320508;
  p.x = abs(p.x) - h;
  p.y = p.y + h / k;
  if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.0;
  p.x -= clamp(p.x, -2.0 * h, 0.0);
  return -length(p) * sign(p.y);
}
// Plus sign with arm half-length b.x and arm half-width b.y.
float sdCrossShape(vec2 p, vec2 b) {
  p = abs(p);
  p = (p.y > p.x) ? p.yx : p.xy;
  vec2 q = p - b;
  float k = max(q.y, q.x);
  vec2 w = (k > 0.0) ? q : vec2(b.y - p.x, -k);
  return sign(k) * length(max(w, 0.0));
}
const float ROUNDED_SQUARE_RADIUS = 0.35;  // corner radius of the Rounded Square shape, as a fraction of its half size
// Signed distance to a centred shape of "radius" r (a circle of radius r touches the same box as the square of half size r).
// shape: 0 circle, 1 square, 2 rounded square, 3 ring, 4 polygon, 5 star, 6 cross, 7 triangle, 8 hexagon.
// sides: polygon sides and star points. thickness 0..1: ring width, cross arm width, star fatness.
float shapeSdf(int shape, vec2 p, float r, int sides, float thickness) {
  int n = max(sides, 3);  // a polygon needs three sides; fewer has no inside
  if (shape == 1) return sdRoundRect(p, vec2(r), 0.0);
  if (shape == 2) return sdRoundRect(p, vec2(r), r * ROUNDED_SQUARE_RADIUS);
  if (shape == 3) return abs(length(p) - r * (1.0 - thickness * 0.5)) - r * thickness * 0.5;
  if (shape == 4) return sdPolygonN(p, r * cos(3.14159265 / float(n)), n);
  if (shape == 5) return sdStarN(p, r, n, mix(2.0, float(n), clamp(thickness, 0.0, 1.0)));
  if (shape == 6) return sdCrossShape(p, vec2(r, r * thickness));
  if (shape == 7) return sdTriangleEq(p - vec2(0.0, -r * 0.25), r * 0.8660254 * 1.0);
  if (shape == 8) return sdPolygonN(p, r * 0.8660254, 6);
  return length(p) - r;
}
// The deepest inside distance of a shape (the distance from its edge to its "top"), for the Linear and Dome profiles.
float shapeDepth(int shape, float r, int sides, float thickness) {
  if (shape == 3) return r * thickness * 0.5;
  if (shape == 6) return r * thickness;
  return max(-shapeSdf(shape, vec2(0.0), r, sides, thickness), 1e-6);
}
// Height profile from a signed distance sd (negative inside): 0 Flat (edge blurred over soft, antialiased over aa),
// 1 Bevel (rounded rise over soft from the edge to 1), 2 Linear (straight rise to 1 at depth: cones, pyramids),
// 3 Dome (round cap reaching 1 at depth: a hemisphere on a circle).
float shapeProfile(float sd, int profile, float soft, float depth, float aa) {
  if (profile == 0) { float w = max(soft, aa); return 1.0 - smoothstep(-0.5 * w, 0.5 * w, sd); }
  float t = clamp(-sd / (profile == 1 ? max(soft, aa) : depth), 0.0, 1.0);
  if (profile == 2) return t;
  if (profile == 3) return sqrt(t * (2.0 - t));
  return t * (2.0 - t);
}
`,
  },
  {
    name: "segment",
    provides: ["segmentDistance"],
    deps: [],
    code: /* glsl */ `
// Distance from p to the segment a-b, and where along it the closest point is (0 at a, 1 at b).
vec2 segmentDistance(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float t = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-12), 0.0, 1.0);
  return vec2(length(pa - ba * t), t);
}
`,
  },
];
