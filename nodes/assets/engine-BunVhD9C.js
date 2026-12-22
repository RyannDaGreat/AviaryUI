var e=[{name:`phasevalue`,provides:[`valueNoisePhase`],deps:[`hash`,`wrapcell`],code:`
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
`},{name:`simplexgrid`,provides:[`simplexRows`,`simplexTiled`],deps:[`simplex`],code:`
// Rows of the periodic simplex lattice for a whole number of columns. psrdnoise needs an even y period, so an even scale
// keeps its rows (square, as designed) and an odd scale uses scale + 1 rows: features are squeezed vertically by
// scale / (scale + 1) (scale 1 -> 2 rows, scale 3 -> 4, scale 9 -> 10). Tiling stays exact either way.
float simplexRows(float scale) { return 2.0 * ceil(scale * 0.5); }
// Periodic simplex noise, about -1..1, with scale columns across the texture (any whole number) and simplexRows rows.
float simplexTiled(vec2 uv, float scale, float seed, float phase) {
  vec2 period = vec2(scale, simplexRows(scale));
  return simplexNoise(uv * period, period, seed, phase);
}
`},{name:`cellular`,provides:[`featurePoint`,`cellular`,`voronoiBorder`],deps:[`hash`,`wrapcell`,`rotate`,`worley`],code:`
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
`},{name:`fractal`,provides:[`baseNoise`,`fbmNoise`],deps:[`perlin`,`simplexgrid`,`phasevalue`,`cellular`],code:`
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
`},{name:`shapes2d`,provides:[`sdRoundRect`,`sdChamferRect`,`sdPolygonN`,`sdStarN`,`sdTriangleEq`,`sdCrossShape`,`shapeSdf`,`shapeDepth`,`shapeProfile`],deps:[],code:`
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
`},{name:`segment`,provides:[`segmentDistance`],deps:[],code:`
// Distance from p to the segment a-b, and where along it the closest point is (0 at a, 1 at b).
vec2 segmentDistance(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float t = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-12), 0.0, 1.0);
  return vec2(length(pa - ba * t), t);
}
`}],t=[{name:`sobel`,provides:[`SOBEL_SLOPE`],deps:[],code:`
// SOBEL_SLOPE(READ, P, E): the gradient of the scalar field READ(vec2) at P, taps spaced E apart (uv units), as a vec2 in
// field units per uv: x grows to the right, y grows DOWN the screen (uv.y). Equal to the Normal Map node's Sobel.
// SOBEL_SLOPE(in_height, uv, u_texel.x) on a ramp that rises 0..1 left to right gives about (1.0, 0.0).
#define SOBEL_SLOPE(READ, P, E) vec2( \\
  (READ((P) + vec2((E), -(E))) + 2.0 * READ((P) + vec2((E), 0.0)) + READ((P) + vec2((E), (E))) \\
   - READ((P) + vec2(-(E), -(E))) - 2.0 * READ((P) + vec2(-(E), 0.0)) - READ((P) + vec2(-(E), (E)))) / (8.0 * (E)), \\
  (READ((P) + vec2(-(E), (E))) + 2.0 * READ((P) + vec2(0.0, (E))) + READ((P) + vec2((E), (E))) \\
   - READ((P) + vec2(-(E), -(E))) - 2.0 * READ((P) + vec2(0.0, -(E))) - READ((P) + vec2((E), -(E)))) / (8.0 * (E)))
`},{name:`bevel`,provides:[`bevelHeight`],deps:[],code:`
// Height of a bevelled slab: 0 at its edge (depth 0), a smooth rise across bevel, 1 beyond. depth is the distance from the
// edge inwards, bevel the rise width (same unit), aa the pixel size: a bevel under one pixel is an antialiased step.
// bevelHeight(0.5, 1.0, 0.01) == 0.5; bevelHeight(2.0, 1.0, 0.01) == 1.0; bevelHeight(-1.0, 1.0, 0.01) == 0.0
float bevelHeight(float depth, float bevel, float aa) {
  float t = clamp(depth / max(bevel, aa), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}
`},{name:`evenup`,provides:[`evenUp`],deps:[],code:`
// The count rounded up to the next even number, at least 2: grids with offset rows must have an even row count to tile.
// evenUp(3) == 4; evenUp(4) == 4; evenUp(0) == 2
int evenUp(int n) { int m = max(n, 1); return m + (m & 1); }
`},{name:`golden`,provides:[`goldenDisk`],deps:[],code:`
// The k-th of n points of a golden-angle spiral: they fill the unit disk evenly, whatever n is (a round kernel with a
// bounded tap count). goldenDisk(0, 1) is (0.7, 0.0); every result has length below 1.
vec2 goldenDisk(int k, int n) {
  float radius = sqrt((float(k) + 0.5) / float(n));
  float angle = float(k) * 2.3999632;  // the golden angle in radians
  return radius * vec2(cos(angle), sin(angle));
}
`}],n=[{name:`channelrange`,provides:[`minChannel`,`maxChannel`],deps:[],code:`
// Smallest and largest of r, g, b. minChannel(vec3(0.2, 0.9, 0.5)) == 0.2, maxChannel(...) == 0.9.
float minChannel(vec3 c) { return min(min(c.r, c.g), c.b); }
float maxChannel(vec3 c) { return max(max(c.r, c.g), c.b); }
`},{name:`blendmodes`,provides:[`blendScreen`,`blendHardLight`,`blendOverlay`,`blendSoftLight`,`blendColorDodge`,`blendColorBurn`,`blendVividLight`,`blendPinLight`,`blendLum`,`blendSetLum`,`blendSat`,`blendSetSat`],deps:[`channelrange`],code:`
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
`}];function r(e,t,n){let r=n.slice(1).map((e,n)=>`    case ${n+1}: ${t} = ${e}; break;`);return`  ${t} = ${n[0]};
  switch (${e}) {
${r.join(`
`)}
  }`}var i=[{name:`hash`,provides:[`pcg3d`,`hash21`,`hash22`,`hash23`,`hash11`,`hash31`],deps:[],code:`
// PCG3D hash (Jarzynski & Olano 2020): integer in, well-mixed integers out.
uvec3 pcg3d(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
const float INV_U32 = 1.0 / 4294967296.0;
uvec3 hashKey(vec2 cell, float seed) { return uvec3(ivec3(int(floor(cell.x)), int(floor(cell.y)), int(floor(seed * 7919.0)))); }
float hash21(vec2 cell, float seed) { return float(pcg3d(hashKey(cell, seed)).x) * INV_U32; }
vec2 hash22(vec2 cell, float seed) { return vec2(pcg3d(hashKey(cell, seed)).xy) * INV_U32; }
vec3 hash23(vec2 cell, float seed) { return vec3(pcg3d(hashKey(cell, seed))) * INV_U32; }
float hash11(float n, float seed) { return hash21(vec2(n, 0.0), seed); }
float hash31(vec3 p, float seed) { return float(pcg3d(uvec3(ivec3(floor(p))) + uvec3(0u, 0u, uint(int(floor(seed * 7919.0))))).x) * INV_U32; }
`},{name:`wrapcell`,provides:[`wrapCell`],deps:[],code:`
// A lattice cell wrapped into 0..period, so the pattern repeats exactly once per period.
vec2 wrapCell(vec2 cell, vec2 period) { return mod(cell, period); }
`},{name:`value`,provides:[`valueNoise`],deps:[`hash`,`wrapcell`],code:`
// Periodic value noise, -1..1. Quintic interpolation of random lattice values.
float valueNoise(vec2 p, vec2 period, float seed) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = hash21(wrapCell(i, period), seed);
  float b = hash21(wrapCell(i + vec2(1.0, 0.0), period), seed);
  float c = hash21(wrapCell(i + vec2(0.0, 1.0), period), seed);
  float d = hash21(wrapCell(i + vec2(1.0, 1.0), period), seed);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 2.0 - 1.0;
}
`},{name:`perlin`,provides:[`perlinNoise`],deps:[`hash`,`wrapcell`],code:`
// Periodic Perlin gradient noise, about -1..1. phase rotates every gradient (flow noise): animating it never breaks tiling.
vec2 perlinGrad(vec2 cell, vec2 period, float seed, float phase) {
  float a = hash21(wrapCell(cell, period), seed) * 6.2831853 + phase;
  return vec2(cos(a), sin(a));
}
float perlinNoise(vec2 p, vec2 period, float seed, float phase) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(perlinGrad(i, period, seed, phase), f);
  float b = dot(perlinGrad(i + vec2(1.0, 0.0), period, seed, phase), f - vec2(1.0, 0.0));
  float c = dot(perlinGrad(i + vec2(0.0, 1.0), period, seed, phase), f - vec2(0.0, 1.0));
  float d = dot(perlinGrad(i + vec2(1.0, 1.0), period, seed, phase), f - vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 1.414;
}
`},{name:`simplex`,provides:[`simplexNoise`],deps:[`hash`],code:`
// Periodic 2D simplex noise after psrdnoise (Gustavson & McEwan 2022), about -1..1. The y period must be even: odd rows
// of the skewed grid are offset by half a cell, so an odd y period would not meet itself. phase rotates the gradients.
float simplexNoise(vec2 x, vec2 period, float seed, float phase) {
  vec2 uv = vec2(x.x + x.y * 0.5, x.y);
  vec2 i0 = floor(uv), f0 = fract(uv);
  float cmp = step(f0.y, f0.x);
  vec2 o1 = vec2(cmp, 1.0 - cmp);
  vec2 v0 = vec2(i0.x - i0.y * 0.5, i0.y);
  vec2 v1 = vec2(v0.x + o1.x - o1.y * 0.5, v0.y + o1.y);
  vec2 v2 = vec2(v0.x + 0.5, v0.y + 1.0);
  vec2 x0 = x - v0, x1 = x - v1, x2 = x - v2;
  vec3 xw = mod(vec3(v0.x, v1.x, v2.x), period.x);
  vec3 yw = mod(vec3(v0.y, v1.y, v2.y), period.y);
  vec3 iu = floor(xw + 0.5 * yw + 0.5), iv = floor(yw + 0.5);
  vec3 psi = vec3(hash21(vec2(iu.x, iv.x), seed), hash21(vec2(iu.y, iv.y), seed), hash21(vec2(iu.z, iv.z), seed)) * 6.2831853 + phase;
  vec3 gx = cos(psi), gy = sin(psi);
  vec3 w = max(0.8 - vec3(dot(x0, x0), dot(x1, x1), dot(x2, x2)), 0.0);
  vec3 w4 = w * w * w * w;
  vec3 gdotx = vec3(gx.x * x0.x + gy.x * x0.y, gx.y * x1.x + gy.y * x1.y, gx.z * x2.x + gy.z * x2.y);
  return 10.9 * dot(w4, gdotx);
}
`},{name:`worley`,provides:[`worley`,`cellPoint`],deps:[`hash`,`wrapcell`],code:`
// The jittered feature point of a lattice cell, in that cell's own coordinates (0..1 when jitter is 1).
vec2 cellPoint(vec2 cell, vec2 period, float seed, float jitter) { return 0.5 + (hash22(wrapCell(cell, period), seed) - 0.5) * jitter; }
// Distance by metric: 0 Euclidean, 1 Manhattan, 2 Chebyshev.
float metricDistance(vec2 d, int metric) { return metric == 1 ? abs(d.x) + abs(d.y) : metric == 2 ? max(abs(d.x), abs(d.y)) : length(d); }
// Periodic Worley (cellular) noise. Returns (F1, F2, random id of the nearest cell, unused).
vec4 worley(vec2 p, vec2 period, float seed, float jitter, int metric) {
  vec2 i = floor(p), f = fract(p);
  float f1 = 8.0, f2 = 8.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y));
    float d = metricDistance(o + cellPoint(i + o, period, seed, jitter) - f, metric);
    if (d < f1) { f2 = f1; f1 = d; id = hash21(wrapCell(i + o, period), seed + 17.0); }
    else if (d < f2) f2 = d;
  }
  return vec4(f1, f2, id, 0.0);
}
`},{name:`color`,provides:[`luminance`,`rgb2hsv`,`hsv2rgb`,`srgbToLinear`,`linearToSrgb`],deps:[],code:`
float luminance(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 rgb2hsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1e-10)), d / (q.x + 1e-10), q.x);
}
vec3 hsv2rgb(vec3 c) {
  vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
  return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
}
vec3 srgbToLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec3 linearToSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
`},{name:`rotate`,provides:[`rotate2`],deps:[],code:`
// Rotate a vector by an angle in radians, counter-clockwise.
vec2 rotate2(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
`},...e,...t,...n];function a(e,t=i){let n=new Map(t.map(e=>[e.name,e])),r=[],a=e=>{if(r.includes(e))return;let t=n.get(e);if(!t)throw Error(`GLSL chunk "${e}" does not exist`);t.deps.forEach(a),r.push(e),o(t.code,e)},o=(e,n)=>{for(let r of t)r.name!==n&&r.provides.some(t=>RegExp(`\\b${t}\\s*\\(`).test(e))&&a(r.name)};return o(e,null),r}function o(e,t=i){return e.map(e=>t.find(t=>t.name===e).code).join(`
`)}var s=`#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() { v_uv = a_pos * 0.5 + 0.5; gl_Position = vec4(a_pos, 0.0, 1.0); }
`,c={float:`float`,int:`int`,angle:`float`,bool:`bool`,enum:`int`,color:`vec4`,vec2:`vec2`,seed:`float`,curve:`sampler2D`,ramp:`sampler2D`};function l(e){let t=String(Number(e));return/[.e]/.test(t)?t:`${t}.0`}function u(e,t,n){return t===`any`?e.inputs.some(e=>e.type===`any`&&n[e.id]===`color`)?`color`:`gray`:t}function d(e,t){let n=e.type===`any`?`color`:e.type,r=n===`gray`?`float`:`vec4`;if(!t){let t=e.default??(n===`gray`?0:[0,0,0,1]),i=typeof t==`number`?n===`gray`?l(t):`vec4(vec3(${l(t)}), 1.0)`:`vec4(${t.map(l).join(`, `)})`;return`const bool has_${e.id} = false;
${r} in_${e.id}(vec2 p) { return ${i}; }`}let i={"gray<gray":`texture(i_${e.id}, p).r`,"color<color":`texture(i_${e.id}, p)`,"gray<color":`dot(texture(i_${e.id}, p).rgb, vec3(0.2126, 0.7152, 0.0722))`,"color<gray":`vec4(vec3(texture(i_${e.id}, p).r), 1.0)`}[`${n}<${t}`];return`uniform sampler2D i_${e.id};
const bool has_${e.id} = true;
${r} in_${e.id}(vec2 p) { return ${i}; }`}function f(e,t,n){let r=e.stages??[],i=t.stage!==void 0,s=i?t.stage:r.length,l=i?null:e.outputs.find(e=>e.id===t.output);if(!i&&!l)throw Error(`node "${e.type}" has no output "${t.output}"`);let f=i?r[t.stage]:typeof e.glsl==`string`?e.glsl:e.glsl[t.output],p=i||l.type!==`gray`?`vec4`:`float`,m=i?`color`:u(e,l.type,n),h=p===`float`?`o_color = vec4(v, 0.0, 0.0, 1.0);`:m===`gray`?`o_color = vec4(v.r, 0.0, 0.0, 1.0);`:`o_color = v;`,g=e.params.map(e=>`uniform ${c[e.kind]} p_${e.id};`).join(`
`),_=e.inputs.map(e=>d(e,n[e.id]??null)).join(`
`),v=Array.from({length:s},(e,t)=>`uniform sampler2D s_${t};
vec4 stage${t}(vec2 p) { return texture(s_${t}, p); }`).join(`
`),y=e.helpers??``;return`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 v_uv;
out vec4 o_color;
uniform vec2 u_res;
uniform vec2 u_texel;
uniform float u_time;
uniform float u_seed;
${g}
${_}
${v}
float curveLookup(sampler2D lut, float x) { return texture(lut, vec2(clamp(x, 0.0, 1.0) * (255.0 / 256.0) + 0.5 / 256.0, 0.5)).r; }
vec4 rampLookup(sampler2D lut, float t) { return texture(lut, vec2(clamp(t, 0.0, 1.0) * (255.0 / 256.0) + 0.5 / 256.0, 0.5)); }
${o(a(y+`
`+f))}
${y}
${p} node_main(vec2 uv) {
${f}
}
void main() { ${p} v = node_main(v_uv); ${h} }
`}function p(e){return[...(e.stages??[]).map((e,t)=>({stage:t})),...e.outputs.map(e=>({output:e.id}))]}function m(e,t=256){let n=[...e].sort((e,t)=>e[0]-t[0]),r=n.length,i=new Float32Array(t);if(r===1)return i.fill(n[0][1]);let a=n.map(e=>e[0]),o=n.map(e=>e[1]),s=a.slice(1).map((e,t)=>(o[t+1]-o[t])/Math.max(e-a[t],1e-6)),c=a.map((e,t)=>t===0?s[0]:t===r-1?s[r-2]:s[t-1]*s[t]<=0?0:(s[t-1]+s[t])/2);for(let e=0;e<r-1;e++){if(s[e]===0){c[e]=c[e+1]=0;continue}let t=c[e]/s[e],n=c[e+1]/s[e],r=Math.hypot(t,n);r>3&&(c[e]=3*t/r*s[e],c[e+1]=3*n/r*s[e])}for(let e=0;e<t;e++){let n=e/(t-1);if(n<=a[0]){i[e]=o[0];continue}if(n>=a[r-1]){i[e]=o[r-1];continue}let s=0;for(;n>a[s+1];)s++;let l=Math.max(a[s+1]-a[s],1e-6),u=(n-a[s])/l,d=u*u,f=d*u;i[e]=(2*f-3*d+1)*o[s]+(f-2*d+u)*l*c[s]+(-2*f+3*d)*o[s+1]+(f-d)*l*c[s+1]}return i}function h(e,t=256){let n=[...e].sort((e,t)=>e.t-t.t),r=new Float32Array(t*4);for(let e=0;e<t;e++){let i=e/(t-1),a=0;for(;a<n.length-1&&i>n[a+1].t;)a++;let o=n[a],s=n[Math.min(a+1,n.length-1)],c=s.t>o.t?Math.min(Math.max((i-o.t)/(s.t-o.t),0),1):0;for(let t=0;t<4;t++)r[e*4+t]=o.color[t]+(s.color[t]-o.color[t])*c}return r}var g=`p_seed + u_seed * 101.0`,_=`p_evolution + u_time * p_speed`,v={id:`scale`,name:`Scale`,kind:`int`,min:1,max:64,default:8},y={id:`seed`,name:`Seed`,kind:`seed`,default:0},b={id:`evolution`,name:`Evolution`,kind:`angle`,min:0,max:360,default:0},x={id:`speed`,name:`Speed`,kind:`float`,min:-4,max:4,default:0},S={id:`contrast`,name:`Contrast`,kind:`float`,min:0,max:4,default:1},C={id:`jitter`,name:`Jitter`,kind:`float`,min:0,max:1,default:1},w={id:`invert`,name:`Invert`,kind:`bool`,default:!1},T=e=>e.speed!==0,E=[{id:`out`,name:`Out`,type:`gray`}],D=e=>`
  float n = ${e};
  return clamp(n * 0.5 * p_contrast + 0.5, 0.0, 1.0);`,ee=[{type:`perlin`,name:`Perlin Noise`,category:`Noise`,icon:`mdi:blur`,keywords:`gradient noise smooth flow`,inputs:[],outputs:E,params:[v,b,x,S,y],animated:T,glsl:D(`perlinNoise(uv * float(p_scale), vec2(p_scale), ${g}, ${_})`)},{type:`simplex`,name:`Simplex Noise`,category:`Noise`,icon:`mdi:triangle-outline`,keywords:`gradient noise smooth psrdnoise flow`,inputs:[],outputs:E,params:[v,b,x,S,y],animated:T,glsl:D(`simplexTiled(uv, float(p_scale), ${g}, ${_})`)},{type:`valuenoise`,name:`Value Noise`,category:`Noise`,icon:`mdi:blur-radial`,keywords:`lattice noise blocky smooth`,inputs:[],outputs:E,params:[v,b,x,S,y],animated:T,glsl:D(`valueNoisePhase(uv * float(p_scale), vec2(p_scale), ${g}, ${_})`)},{type:`cellular`,name:`Cellular Noise`,category:`Noise`,icon:`mdi:hexagon-multiple-outline`,keywords:`worley voronoi cells f1 f2 crackle stone`,inputs:[],outputs:E,params:[v,{id:`mode`,name:`Mode`,kind:`enum`,options:[`F1`,`F2`,`F2 - F1`],default:0},{id:`metric`,name:`Metric`,kind:`enum`,options:[`Euclidean`,`Manhattan`,`Chebyshev`],default:0},C,w,b,x,S,y],animated:T,helpers:`
const float CELL_RANGE[9] = float[9](0.75, 1.0, 0.6,   1.0, 1.3, 0.85,   0.6, 0.85, 0.5);  // [metric * 3 + mode]`,glsl:`
  vec4 w = cellular(uv * float(p_scale), vec2(p_scale), ${g}, p_jitter, ${_}, p_metric);
  float v = (p_mode == 0 ? w.x : p_mode == 1 ? w.y : w.y - w.x) / CELL_RANGE[p_metric * 3 + p_mode];
  v = (v - 0.5) * p_contrast + 0.5;
  return clamp(p_invert ? 1.0 - v : v, 0.0, 1.0);`},{type:`voronoi`,name:`Voronoi`,category:`Noise`,icon:`mdi:vector-polygon`,keywords:`cells cracks mosaic stained glass cobblestone edges worley`,inputs:[],outputs:[{id:`distance`,name:`Distance`,type:`gray`},{id:`edges`,name:`Edges`,type:`gray`},{id:`cells`,name:`Cells`,type:`gray`},{id:`color`,name:`Color`,type:`color`}],params:[v,C,{id:`edgeWidth`,name:`Edge Width`,kind:`float`,min:.01,max:1,default:.3},b,x,y],animated:T,helpers:`
vec4 voronoiHere(vec2 uv) { return voronoiBorder(uv * float(p_scale), vec2(p_scale), ${g}, p_jitter, ${_}); }`,glsl:{distance:`return clamp(voronoiHere(uv).y / 0.75, 0.0, 1.0);`,edges:`return clamp(voronoiHere(uv).x / max(p_edgeWidth, 1e-4), 0.0, 1.0);`,cells:`return voronoiHere(uv).z;`,color:`
  vec4 v = voronoiHere(uv);
  return vec4(hsv2rgb(vec3(v.z, 0.45 + 0.4 * v.w, 0.55 + 0.4 * fract(v.w * 7.13))), 1.0);`}},{type:`fbm`,name:`Fractal Noise`,category:`Noise`,icon:`mdi:cloud-outline`,keywords:`fbm fractal brownian clouds turbulence ridged billow octaves marble warp`,inputs:[],outputs:E,params:[{...v,default:4},{id:`base`,name:`Base`,kind:`enum`,options:[`Perlin`,`Simplex`,`Value`,`Cellular`],default:0},{id:`mode`,name:`Mode`,kind:`enum`,options:[`Standard`,`Ridged`,`Billow`],default:0},{id:`octaves`,name:`Octaves`,kind:`int`,min:1,max:12,default:6},{id:`roughness`,name:`Roughness`,kind:`float`,min:0,max:1,default:.5},{id:`lacunarity`,name:`Lacunarity`,kind:`int`,min:1,max:6,default:2},{id:`warp`,name:`Warp`,kind:`float`,min:0,max:4,default:0},b,x,S,y],animated:T,helpers:`
float fbmHere(vec2 uv, float seed) {
  return fbmNoise(p_base, uv, float(p_scale), p_octaves, p_roughness, float(p_lacunarity), p_mode, seed, ${_});
}`,glsl:`
  float seed = ${g};
  vec2 at = uv;
  if (p_warp != 0.0) at += (vec2(fbmHere(uv, seed + 41.0), fbmHere(uv, seed + 73.0)) - 0.5) * 2.0 * p_warp / float(p_scale);
  float v = fbmHere(at, seed);
  return clamp((v - 0.5) * p_contrast + 0.5, 0.0, 1.0);`},{type:`white`,name:`White Noise`,category:`Noise`,icon:`mdi:dots-grid`,keywords:`random static grain dither pixel`,inputs:[],outputs:E,params:[{id:`perPixel`,name:`Per Pixel`,kind:`bool`,default:!0},{...v,default:256,max:1024},x,y],animated:T,glsl:`
  vec2 cells = p_perPixel ? u_res : vec2(p_scale);
  return hash21(wrapCell(floor(uv * cells), cells), ${g} + floor(u_time * p_speed) * 0.731);`},{type:`grunge`,name:`Grunge`,category:`Noise`,icon:`mdi:spray`,keywords:`dirt stains speckles weathering wear rust grime damage`,inputs:[],outputs:E,params:[{...v,default:3,max:16},{id:`coverage`,name:`Stain Coverage`,kind:`float`,min:0,max:1,default:.45},{id:`softness`,name:`Stain Softness`,kind:`float`,min:0,max:1,default:.4},{id:`speckles`,name:`Speckles`,kind:`float`,min:0,max:1,default:.5},{id:`speckleSize`,name:`Speckle Size`,kind:`float`,min:0,max:1,default:.4},{id:`grit`,name:`Grit`,kind:`float`,min:0,max:1,default:.5},y],helpers:`
const float SPECKLE_CELLS = 12.0;  // speckle cells per stain cell
const float GRIT_CELLS = 16.0;     // grit cells per stain cell
float grungeAt(vec2 uv) {
  float seed = ${g}, s = float(p_scale);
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
}`,glsl:`return grungeAt(uv);`},{type:`scratches`,name:`Scratches`,category:`Noise`,icon:`mdi:slash-forward`,keywords:`lines wear metal brushed scuffs sci-fi damage`,inputs:[],outputs:E,params:[{id:`count`,name:`Count`,kind:`int`,min:1,max:1e3,default:160},{id:`length`,name:`Length`,kind:`float`,min:.01,max:1,default:.18},{id:`lengthVariation`,name:`Length Variation`,kind:`float`,min:0,max:1,default:.7},{id:`angle`,name:`Angle`,kind:`angle`,min:0,max:180,default:30},{id:`spread`,name:`Angle Spread`,kind:`angle`,min:0,max:180,default:40},{id:`width`,name:`Width`,kind:`float`,min:5e-4,max:.01,step:1e-4,default:.002},{id:`intensityVariation`,name:`Intensity Variation`,kind:`float`,min:0,max:1,default:.7},y],helpers:`
const int SCRATCH_SLOTS = 3;
float scratchesAt(vec2 uv) {
  float seed = ${g};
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
}`,glsl:`return scratchesAt(uv);`},{type:`wave`,name:`Wave`,category:`Noise`,icon:`mdi:sine-wave`,keywords:`stripes sine triangle sawtooth square lines rings wood grain bands`,inputs:[],outputs:E,params:[{id:`shape`,name:`Shape`,kind:`enum`,options:[`Sine`,`Triangle`,`Sawtooth`,`Square`],default:0},{id:`repeats`,name:`Repeats`,kind:`int`,min:1,max:64,default:8},{id:`angle`,name:`Angle`,kind:`angle`,min:0,max:180,default:0},{id:`phase`,name:`Phase`,kind:`float`,min:0,max:1,default:0},{id:`distortion`,name:`Distortion`,kind:`float`,min:0,max:4,default:0},{id:`distortionScale`,name:`Distortion Scale`,kind:`int`,min:1,max:32,default:3},x,y],animated:T,glsl:`
  vec2 dir = floor(vec2(cos(p_angle), sin(p_angle)) * float(p_repeats) + 0.5);
  float t = dot(uv, vec2(dir.x, -dir.y)) + p_phase + u_time * p_speed;  // -y: uv.y points down, angles turn counter-clockwise
  if (p_distortion != 0.0) t += (fbmNoise(0, uv, float(p_distortionScale), 4, 0.5, 2.0, 0, ${g}, 0.0) - 0.5) * 2.0 * p_distortion;
  float f = fract(t);
  if (p_shape == 1) return 1.0 - abs(2.0 * f - 1.0);
  if (p_shape == 2) return f;
  if (p_shape == 3) { float aa = fwidth(t); return smoothstep(0.5 - aa, 0.5 + aa, abs(2.0 * f - 1.0)); }  // antialiased over a pixel
  return 0.5 - 0.5 * cos(6.2831853 * t);`}],O=`p_seed + u_seed * 101.0`,k={id:`seed`,name:`Seed`,kind:`seed`,default:0},A=[{id:`out`,name:`Out`,type:`gray`}],j=[{id:`height`,name:`Height`,type:`gray`},{id:`mask`,name:`Mask`,type:`gray`},{id:`id`,name:`ID`,type:`gray`}],te=[{type:`uniform`,name:`Uniform Color`,category:`Gradient`,icon:`mdi:square`,keywords:`solid flat constant fill`,inputs:[],outputs:[{id:`out`,name:`Out`,type:`color`}],params:[{id:`color`,name:`Color`,kind:`color`,default:[.5,.5,.5,1]}],glsl:`return p_color;`},{type:`gradient`,name:`Gradient`,category:`Gradient`,icon:`mdi:gradient-horizontal`,keywords:`ramp linear radial angular conic diamond reflected sawtooth`,inputs:[],outputs:A,params:[{id:`shape`,name:`Shape`,kind:`enum`,options:[`Linear`,`Radial`,`Angular`,`Diamond`,`Reflected`],default:0},{id:`angle`,name:`Angle`,kind:`angle`,min:0,max:360,default:0},{id:`repeat`,name:`Repeat`,kind:`int`,min:1,max:16,default:1},{id:`offset`,name:`Offset`,kind:`float`,min:-1,max:1,default:0}],glsl:`
  const float TAU = 6.2831853;
  float repeats = float(max(p_repeat, 1));
  vec2 yUp = vec2(uv.x, 1.0 - uv.y);
  vec2 cell = fract(uv * repeats) - 0.5;
  cell.y = -cell.y;
  if (p_shape == 1) return clamp(1.0 - 2.0 * length(cell) + p_offset, 0.0, 1.0);
  if (p_shape == 3) return clamp(1.0 - 2.0 * (abs(cell.x) + abs(cell.y)) + p_offset, 0.0, 1.0);
  if (p_shape == 2) return fract((atan(cell.y, cell.x) - p_angle) / TAU + p_offset);
  vec2 wholeCycles = floor(repeats * vec2(cos(p_angle), sin(p_angle)) + 0.5);  // never (0, 0): its length is at least 1
  float ramp = fract(dot(wholeCycles, yUp) + p_offset);
  return p_shape == 4 ? 1.0 - abs(2.0 * ramp - 1.0) : ramp;`},{type:`bricks`,name:`Bricks`,category:`Pattern`,icon:`mdi:wall`,keywords:`brick wall masonry stagger tile mortar running bond`,inputs:[],outputs:j,params:[{id:`columns`,name:`Columns`,kind:`int`,min:1,max:16,default:4},{id:`rows`,name:`Rows`,kind:`int`,min:2,max:32,default:8},{id:`stagger`,name:`Stagger`,kind:`float`,min:0,max:1,default:.5},{id:`gap`,name:`Gap`,kind:`float`,min:0,max:.1,default:.015},{id:`bevel`,name:`Bevel`,kind:`float`,min:0,max:.1,default:.015},{id:`variation`,name:`Height Variation`,kind:`float`,min:0,max:1,default:.3},k],helpers:`
// (distance to the nearest brick edge in uv units, id 0..1 of the brick) at uv.
vec2 brickAt(vec2 uv) {
  float rows = float(evenUp(p_rows)), columns = float(max(p_columns, 1));
  float y = uv.y * rows, row = floor(y);
  float x = uv.x * columns + p_stagger * mod(row, 2.0);
  vec2 inside = vec2(fract(x), fract(y));
  vec2 toEdge = min(inside, 1.0 - inside) / vec2(columns, rows);
  vec2 key = vec2(mod(floor(x), columns), mod(row, rows));
  return vec2(min(toEdge.x, toEdge.y), hash21(key, ${O}));
}`,glsl:{height:`
  vec2 brick = brickAt(uv);
  return bevelHeight(brick.x - 0.5 * p_gap, p_bevel, u_texel.x) * (1.0 - p_variation * brick.y);`,mask:`return clamp((brickAt(uv).x - 0.5 * p_gap) / u_texel.x + 0.5, 0.0, 1.0);`,id:`return brickAt(uv).y;`}},{type:`tilegen`,name:`Tile Generator`,category:`Pattern`,icon:`mdi:view-comfy`,keywords:`stones cobble paving tiles irregular hexagon rounded random flagstone mosaic`,inputs:[],outputs:j,params:[{id:`countX`,name:`Count X`,kind:`int`,min:1,max:32,default:5},{id:`countY`,name:`Count Y`,kind:`int`,min:1,max:32,default:5},{id:`shape`,name:`Shape`,kind:`enum`,options:[`Square`,`Rounded`,`Hexagon`,`Circle`],default:1},{id:`gap`,name:`Gap`,kind:`float`,min:0,max:.1,default:.012},{id:`bevel`,name:`Bevel`,kind:`float`,min:0,max:.1,default:.02},{id:`jitter`,name:`Jitter`,kind:`float`,min:0,max:1,default:.3},{id:`sizeVariation`,name:`Size Variation`,kind:`float`,min:0,max:1,default:.3},{id:`rotation`,name:`Rotation`,kind:`angle`,min:0,max:90,default:8},{id:`variation`,name:`Height Variation`,kind:`float`,min:0,max:1,default:.3},k],helpers:`
const float ROUND_FRACTION = 0.35;       // corner radius of Rounded tiles, as a fraction of the tile half size
const float HEX_ROW_HEIGHT = 0.8660254;  // row spacing of interlocking pointy hexagons, over their width
vec2 gridCount() { return vec2(float(max(p_countX, 1)), float(p_shape == 2 ? evenUp(p_countY) : max(p_countY, 1))); }
// (depth in uv units, id 0..1, random height 0..1) of the tile that owns uv; depth is positive on a tile, 0 on its edge.
vec3 tileAt(vec2 uv) {
  vec2 count = gridCount();
  float perUv = max(count.x, count.y);
  vec2 g = uv * count, base = floor(g);
  float seed = ${O};
  float best = -1.0e3, second = -1.0e3, id = 0.0, high = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 cell = base + vec2(float(i), float(j));
    vec2 key = mod(cell, count);
    vec3 h = hash23(key, seed), r = hash23(key, seed + 1.0);
    float rowShift = p_shape == 2 ? 0.5 * mod(cell.y, 2.0) : 0.0;
    vec2 centre = cell + 0.5 + vec2(rowShift, 0.0) + (h.xy - 0.5) * p_jitter;
    float halfSize = 0.5 * (1.0 - 0.5 * p_sizeVariation * h.z);
    vec2 local = g - centre;
    if (p_shape == 2) local.y *= HEX_ROW_HEIGHT;
    local = rotate2(local, (r.x * 2.0 - 1.0) * p_rotation);
    local.y = -local.y;  // shapes have +y up
    float sd = p_shape == 0 ? sdRoundRect(local, vec2(halfSize), 0.0)
             : p_shape == 1 ? sdRoundRect(local, vec2(halfSize), ROUND_FRACTION * halfSize)
             : p_shape == 2 ? sdPolygonN(local, halfSize, 6) : length(local) - halfSize;
    float depth = -sd - 0.5 * p_gap * perUv;
    if (depth > best) { second = best; best = depth; id = hash21(key, seed + 7.0); high = r.y; }
    else if (depth > second) second = depth;
  }
  return vec3((best - max(second, 0.0)) / perUv, id, high);
}`,glsl:{height:`
  vec3 tile = tileAt(uv);
  return bevelHeight(tile.x, p_bevel, u_texel.x) * (1.0 - p_variation * tile.z);`,mask:`return clamp(tileAt(uv).x / u_texel.x + 0.5, 0.0, 1.0);`,id:`return tileAt(uv).y;`}},{type:`checker`,name:`Checker`,category:`Pattern`,icon:`mdi:checkerboard`,keywords:`checkerboard chess squares grid tiles`,inputs:[],outputs:A,params:[{id:`count`,name:`Count`,kind:`int`,min:2,max:64,default:8},{id:`softness`,name:`Softness`,kind:`float`,min:0,max:1,default:0}],helpers:`
float checkerWave(float cells) {
  float z = abs(fract(cells * 0.5 + 0.25) * 2.0 - 1.0);
  float width = 0.5 * p_softness + 0.75 * u_texel.x * float(evenUp(p_count));
  return smoothstep(0.5 - width, 0.5 + width, z);
}`,glsl:`
  float n = float(evenUp(p_count));
  float a = checkerWave(uv.x * n), b = checkerWave(uv.y * n);
  return a + b - 2.0 * a * b;`},{type:`tilesampler`,name:`Tile Sampler`,category:`Pattern`,icon:`mdi:scatter-plot`,keywords:`scatter stamp instances random scale rotate bombing splatter grid cells`,inputs:[{id:`pattern`,name:`Pattern`,type:`any`,default:1},{id:`scaleMap`,name:`Scale Map`,type:`gray`,default:1}],outputs:[{id:`out`,name:`Out`,type:`any`}],params:[{id:`countX`,name:`Count X`,kind:`int`,min:1,max:32,default:8},{id:`countY`,name:`Count Y`,kind:`int`,min:1,max:32,default:8},{id:`scale`,name:`Scale`,kind:`float`,min:0,max:2,default:.8},{id:`scaleVariation`,name:`Scale Variation`,kind:`float`,min:0,max:1,default:.2},{id:`rotation`,name:`Rotation`,kind:`angle`,min:0,max:360,default:0},{id:`rotationVariation`,name:`Rotation Variation`,kind:`angle`,min:0,max:180,default:15},{id:`jitter`,name:`Jitter`,kind:`float`,min:0,max:1,default:.2},{id:`brightnessVariation`,name:`Brightness Variation`,kind:`float`,min:0,max:1,default:.3},{id:`rowOffset`,name:`Row Offset`,kind:`float`,min:0,max:1,default:0},{id:`blend`,name:`Blend`,kind:`enum`,options:[`Max`,`Add`,`Over`],default:0},k],glsl:`
  vec2 count = vec2(float(max(p_countX, 1)), float(p_rowOffset != 0.0 ? evenUp(p_countY) : max(p_countY, 1)));
  vec2 g = uv * count, base = floor(g);
  float seed = ${O};
  vec4 result = vec4(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 cell = base + vec2(float(i), float(j));
    vec2 key = mod(cell, count);
    vec3 h = hash23(key, seed), r = hash23(key, seed + 1.0);
    vec2 centre = cell + 0.5 + vec2(p_rowOffset * mod(cell.y, 2.0), 0.0) + (h.xy - 0.5) * p_jitter;
    float size = p_scale * max(1.0 + p_scaleVariation * (h.z * 2.0 - 1.0), 0.0) * in_scaleMap((key + 0.5) / count);
    float turn = p_rotation + p_rotationVariation * (r.x * 2.0 - 1.0);
    vec2 stamp = rotate2(g - centre, turn) / max(size, 1.0e-4) + 0.5;
    if (any(lessThan(stamp, vec2(0.0))) || any(greaterThan(stamp, vec2(1.0)))) continue;
    vec4 v = in_pattern(stamp);
    v.rgb *= 1.0 - p_brightnessVariation * r.y;
    if (p_blend == 0) result = max(result, v);
    else if (p_blend == 1) result += v;
    else result = mix(result, v, v.a);
  }
  return result;`}],ne=[{type:`shape`,name:`Shape`,category:`Shape`,icon:`mdi:shape-outline`,keywords:`circle square star polygon ring cross triangle hexagon dome cone pyramid bevel sdf`,inputs:[],outputs:[{id:`out`,name:`Out`,type:`gray`}],params:[{id:`shape`,name:`Shape`,kind:`enum`,options:[`Circle`,`Square`,`Rounded Square`,`Ring`,`Polygon`,`Star`,`Cross`,`Triangle`,`Hexagon`],default:0},{id:`size`,name:`Size`,kind:`float`,min:0,max:1,default:.35},{id:`sides`,name:`Sides`,kind:`int`,min:3,max:16,default:5},{id:`thickness`,name:`Thickness`,kind:`float`,min:0,max:1,default:.35},{id:`profile`,name:`Profile`,kind:`enum`,options:[`Flat`,`Bevel`,`Linear`,`Dome`],default:0},{id:`softness`,name:`Softness`,kind:`float`,min:0,max:.5,default:.02},{id:`rotation`,name:`Rotation`,kind:`angle`,min:0,max:360,default:0},{id:`offset`,name:`Offset`,kind:`vec2`,min:-.5,max:.5,default:[0,0]},{id:`repeat`,name:`Repeat`,kind:`int`,min:1,max:16,default:1}],glsl:`
  float cells = float(max(p_repeat, 1));
  vec2 local = fract(uv * cells - p_offset) - 0.5;
  vec2 q = rotate2(local, p_rotation);
  q.y = -q.y;  // shapes have +y up
  float sd = shapeSdf(p_shape, q, p_size, p_sides, p_thickness);
  return shapeProfile(sd, p_profile, p_softness, shapeDepth(p_shape, p_size, p_sides, p_thickness), u_texel.x * cells);`}],M={id:`clamp`,name:`Clamp 0..1`,kind:`bool`,default:!0},N=[[`Luminance`,`dot(c.rgb, vec3(0.2126, 0.7152, 0.0722))`],[`Average`,`(c.r + c.g + c.b) / 3.0`],[`Red`,`c.r`],[`Green`,`c.g`],[`Blue`,`c.b`],[`Alpha`,`c.a`],[`Maximum`,`maxChannel(c.rgb)`],[`Minimum`,`minChannel(c.rgb)`],[`Lightness`,`(maxChannel(c.rgb) + minChannel(c.rgb)) * 0.5`]],P=[[`Two Colors`,`mix(p_dark.rgb, p_light.rgb, luminance(c.rgb))`],[`Multiply`,`c.rgb * p_light.rgb`],[`Colorize`,`blendSetLum(p_light.rgb, blendLum(c.rgb))`]],re=[{type:`levels`,name:`Levels`,category:`Adjust`,icon:`mdi:tune-vertical`,keywords:`input output gamma black white point contrast`,inputs:[{id:`in`,name:`In`,type:`any`,default:.5}],outputs:[{id:`out`,name:`Out`,type:`any`}],params:[{id:`inLow`,name:`In Low`,kind:`float`,min:0,max:1,default:.15},{id:`inHigh`,name:`In High`,kind:`float`,min:0,max:1,default:.85},{id:`gamma`,name:`Gamma`,kind:`float`,min:.1,max:4,default:1},{id:`outLow`,name:`Out Low`,kind:`float`,min:0,max:1,default:0},{id:`outHigh`,name:`Out High`,kind:`float`,min:0,max:1,default:1}],glsl:`
  vec4 c = in_in(uv);
  float range = p_inHigh - p_inLow;
  vec3 t = range != 0.0 ? clamp((c.rgb - p_inLow) / range, 0.0, 1.0) : step(p_inLow, c.rgb);
  return vec4(mix(vec3(p_outLow), vec3(p_outHigh), pow(t, vec3(1.0 / p_gamma))), c.a);`},{type:`curves`,name:`Curves`,category:`Adjust`,icon:`mdi:chart-bell-curve-cumulative`,keywords:`tone curve contrast s-curve lut`,inputs:[{id:`in`,name:`In`,type:`any`,default:.5}],outputs:[{id:`out`,name:`Out`,type:`any`}],params:[{id:`curve`,name:`Curve`,kind:`curve`,default:[[0,0],[.25,.15],[.75,.85],[1,1]]}],glsl:`
  vec4 c = in_in(uv);
  return vec4(curveLookup(p_curve, c.r), curveLookup(p_curve, c.g), curveLookup(p_curve, c.b), c.a);`},{type:`ramp`,name:`Color Ramp`,category:`Adjust`,icon:`mdi:gradient-horizontal`,keywords:`gradient map colorize lut`,inputs:[{id:`in`,name:`In`,type:`gray`,default:0}],outputs:[{id:`out`,name:`Out`,type:`color`}],params:[{id:`ramp`,name:`Ramp`,kind:`ramp`,default:[{t:0,color:[.06,.07,.16,1]},{t:.4,color:[.16,.42,.5,1]},{t:.75,color:[.93,.72,.4,1]},{t:1,color:[1,.97,.9,1]}]},{id:`repeat`,name:`Repeat`,kind:`int`,min:1,max:16,default:1},{id:`offset`,name:`Offset`,kind:`float`,min:-1,max:1,default:0},{id:`wrap`,name:`Wrap`,kind:`enum`,options:[`Clamp`,`Repeat`,`Mirror`],default:0}],glsl:`
  float t = in_in(uv) * float(p_repeat) + p_offset;
  if (p_wrap == 1) t = fract(t);
  else if (p_wrap == 2) t = 1.0 - abs(mod(t, 2.0) - 1.0);
  return rampLookup(p_ramp, t);`},{type:`invert`,name:`Invert`,category:`Adjust`,icon:`mdi:invert-colors`,keywords:`negative one minus flip`,inputs:[{id:`in`,name:`In`,type:`any`,default:0}],outputs:[{id:`out`,name:`Out`,type:`any`}],params:[{id:`alpha`,name:`Invert Alpha`,kind:`bool`,default:!1}],glsl:`
  vec4 c = in_in(uv);
  return vec4(1.0 - c.rgb, p_alpha ? 1.0 - c.a : c.a);`},{type:`brightcontrast`,name:`Brightness / Contrast`,category:`Adjust`,icon:`mdi:brightness-6`,keywords:`brightness contrast exposure lighten darken`,inputs:[{id:`in`,name:`In`,type:`any`,default:.5}],outputs:[{id:`out`,name:`Out`,type:`any`}],params:[{id:`brightness`,name:`Brightness`,kind:`float`,min:-1,max:1,default:0},{id:`contrast`,name:`Contrast`,kind:`float`,min:-1,max:1,default:.5},M],glsl:`
  vec4 c = in_in(uv);
  vec3 v = (c.rgb - 0.5) * (1.0 + p_contrast) + 0.5 + p_brightness;
  return vec4(p_clamp ? clamp(v, 0.0, 1.0) : v, c.a);`},{type:`hsl`,name:`HSL Adjust`,category:`Adjust`,icon:`mdi:palette`,keywords:`hue saturation lightness hsv shift color correct`,inputs:[{id:`in`,name:`In`,type:`color`,default:[.5,.5,.5,1]}],outputs:[{id:`out`,name:`Out`,type:`color`}],params:[{id:`hue`,name:`Hue Shift`,kind:`angle`,min:-180,max:180,default:40},{id:`saturation`,name:`Saturation`,kind:`float`,min:-1,max:1,default:.25},{id:`lightness`,name:`Lightness`,kind:`float`,min:-1,max:1,default:0}],glsl:`
  vec4 c = in_in(uv);
  vec3 hsv = rgb2hsv(c.rgb);
  hsv.x = fract(hsv.x + p_hue / 6.2831853);
  hsv.y = clamp(hsv.y * (1.0 + p_saturation), 0.0, 1.0);
  vec3 rgb = hsv2rgb(hsv);
  rgb = p_lightness >= 0.0 ? mix(rgb, vec3(1.0), p_lightness) : rgb * (1.0 + p_lightness);
  return vec4(rgb, c.a);`},{type:`threshold`,name:`Threshold`,category:`Adjust`,icon:`mdi:circle-half-full`,keywords:`mask cutoff binary step black white`,inputs:[{id:`in`,name:`In`,type:`any`,default:.5}],outputs:[{id:`out`,name:`Out`,type:`any`}],params:[{id:`level`,name:`Level`,kind:`float`,min:0,max:1,default:.5},{id:`softness`,name:`Softness`,kind:`float`,min:0,max:.5,default:.04}],glsl:`
  vec4 c = in_in(uv);
  float h = p_softness * 0.5;
  vec3 v = p_softness > 0.0 ? smoothstep(p_level - h, p_level + h, c.rgb) : step(p_level, c.rgb);
  return vec4(v, c.a);`},{type:`posterize`,name:`Posterize`,category:`Adjust`,icon:`mdi:stairs`,keywords:`quantize steps terrace levels banding`,inputs:[{id:`in`,name:`In`,type:`any`,default:.5}],outputs:[{id:`out`,name:`Out`,type:`any`}],params:[{id:`steps`,name:`Steps`,kind:`int`,min:2,max:32,default:5}],glsl:`
  vec4 c = in_in(uv);
  float n = max(float(p_steps), 2.0);  // fewer than 2 levels would divide by zero below
  return vec4(min(floor(c.rgb * n), n - 1.0) / (n - 1.0), c.a);`},{type:`clamp`,name:`Clamp`,category:`Adjust`,icon:`mdi:arrow-collapse-vertical`,keywords:`limit range min max saturate`,inputs:[{id:`in`,name:`In`,type:`any`,default:.5}],outputs:[{id:`out`,name:`Out`,type:`any`}],params:[{id:`low`,name:`Low`,kind:`float`,min:0,max:1,default:.3},{id:`high`,name:`High`,kind:`float`,min:0,max:1,default:.7}],glsl:`
  vec4 c = in_in(uv);
  return vec4(clamp(c.rgb, p_low, p_high), c.a);`},{type:`grayscale`,name:`Grayscale`,category:`Adjust`,icon:`mdi:image-filter-black-white`,keywords:`desaturate luminance black white channel extract`,inputs:[{id:`in`,name:`In`,type:`color`,default:[.5,.5,.5,1]}],outputs:[{id:`out`,name:`Out`,type:`gray`}],params:[{id:`mode`,name:`Mode`,kind:`enum`,options:N.map(([e])=>e),default:0}],glsl:`
  vec4 c = in_in(uv);
  float v;
${r(`p_mode`,`v`,N.map(([,e])=>e))}
  return v;`},{type:`tint`,name:`Tint`,category:`Adjust`,icon:`mdi:format-color-fill`,keywords:`colorize duotone gradient map two color multiply`,inputs:[{id:`in`,name:`In`,type:`any`,default:.5}],outputs:[{id:`out`,name:`Out`,type:`color`}],params:[{id:`mode`,name:`Mode`,kind:`enum`,options:P.map(([e])=>e),default:0},{id:`dark`,name:`Dark`,kind:`color`,default:[.16,.08,.05,1]},{id:`light`,name:`Light`,kind:`color`,default:[1,.82,.55,1]}],glsl:`
  vec4 c = in_in(uv);
  vec3 rgb;
${r(`p_mode`,`rgb`,P.map(([,e])=>e))}
  return vec4(rgb, c.a);`},{type:`histscan`,name:`Histogram Scan`,category:`Adjust`,icon:`mdi:chart-histogram`,keywords:`mask cutoff coverage height threshold scan`,inputs:[{id:`in`,name:`In`,type:`gray`,default:.5}],outputs:[{id:`out`,name:`Out`,type:`gray`}],params:[{id:`position`,name:`Position`,kind:`float`,min:0,max:1,default:.5},{id:`contrast`,name:`Contrast`,kind:`float`,min:0,max:1,default:.8}],glsl:`
  float x = in_in(uv);
  float w = 1.0 - p_contrast;
  float cut = mix(1.0 + w * 0.5, -w * 0.5, p_position);
  return w > 0.0 ? clamp((x - cut) / w + 0.5, 0.0, 1.0) : step(cut, x);`},{type:`remap`,name:`Remap Range`,category:`Adjust`,icon:`mdi:arrow-expand-vertical`,keywords:`range map rescale normalize fit linear`,inputs:[{id:`in`,name:`In`,type:`any`,default:.5}],outputs:[{id:`out`,name:`Out`,type:`any`}],params:[{id:`fromLow`,name:`From Low`,kind:`float`,min:0,max:1,default:.25},{id:`fromHigh`,name:`From High`,kind:`float`,min:0,max:1,default:.75},{id:`toLow`,name:`To Low`,kind:`float`,min:0,max:1,default:0},{id:`toHigh`,name:`To High`,kind:`float`,min:0,max:1,default:1},{...M,default:!1}],glsl:`
  vec4 c = in_in(uv);
  float range = p_fromHigh - p_fromLow;
  vec3 t = range != 0.0 ? (c.rgb - p_fromLow) / range : step(p_fromLow, c.rgb);
  if (p_clamp) t = clamp(t, 0.0, 1.0);
  return vec4(mix(vec3(p_toLow), vec3(p_toHigh), t), c.a);`},{type:`autolevels`,name:`Auto Levels`,category:`Adjust`,icon:`mdi:auto-fix`,keywords:`normalize stretch auto contrast min max range`,inputs:[{id:`in`,name:`In`,type:`any`,default:.5}],outputs:[{id:`out`,name:`Out`,type:`any`}],params:[],helpers:`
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
  return vec4(mm, 0.0, 1.0);`,stages:[`AUTO_REDUCE(AUTO_READ_IN, int(u_res.x + 0.5))`,`AUTO_REDUCE(AUTO_READ_S0, autoRegion(int(u_res.x + 0.5)))`,`AUTO_REDUCE(AUTO_READ_S1, autoRegion(autoRegion(int(u_res.x + 0.5))))`],glsl:`
  int left = autoRegion(autoRegion(autoRegion(int(u_res.x + 0.5))));  // 1 up to 4096, 2 at 8192, ...
  vec2 mm = vec2(1e30, -1e30);
  for (int j = 0; j < left; j++) for (int i = 0; i < left; i++) {
    vec2 v = AUTO_READ_S2((vec2(i, j) + 0.5) * u_texel);
    mm = vec2(min(mm.x, v.x), max(mm.y, v.y));
  }
  vec4 c = in_in(uv);
  // A flat input has no range to stretch (0 / 0): it passes through unchanged.
  return mm.y > mm.x ? vec4((c.rgb - mm.x) / (mm.y - mm.x), c.a) : c;`},{type:`colormask`,name:`Color to Mask`,category:`Adjust`,icon:`mdi:eyedropper`,keywords:`select color key chroma mask pick`,inputs:[{id:`in`,name:`In`,type:`color`,default:[.5,.5,.5,1]}],outputs:[{id:`out`,name:`Out`,type:`gray`}],params:[{id:`color`,name:`Color`,kind:`color`,default:[.9,.4,.2,1]},{id:`tolerance`,name:`Tolerance`,kind:`float`,min:0,max:1,default:.2},{id:`softness`,name:`Softness`,kind:`float`,min:0,max:1,default:.15}],glsl:`
  float d = distance(in_in(uv).rgb, p_color.rgb);
  return p_softness > 0.0 ? 1.0 - smoothstep(p_tolerance, p_tolerance + p_softness, d) : step(d, p_tolerance);`}],F=[[`Normal`,`cs`],[`Add`,`cb + cs`],[`Subtract`,`cb - cs`],[`Multiply`,`cb * cs`],[`Screen`,`blendScreen(cb, cs)`],[`Overlay`,`blendOverlay(cb, cs)`],[`Soft Light`,`blendSoftLight(cb, cs)`],[`Hard Light`,`blendHardLight(cb, cs)`],[`Darken`,`min(cb, cs)`],[`Lighten`,`max(cb, cs)`],[`Difference`,`abs(cb - cs)`],[`Exclusion`,`cb + cs - 2.0 * cb * cs`],[`Divide`,`cb / max(cs, DIVIDE_FLOOR)`],[`Color Dodge`,`blendColorDodge(cb, cs)`],[`Color Burn`,`blendColorBurn(cb, cs)`],[`Linear Burn`,`cb + cs - 1.0`],[`Linear Light`,`cb + 2.0 * cs - 1.0`],[`Vivid Light`,`blendVividLight(cb, cs)`],[`Pin Light`,`blendPinLight(cb, cs)`],[`Hard Mix`,`step(1.0, cb + cs)`],[`Hue`,`blendSetLum(blendSetSat(cs, blendSat(cb)), blendLum(cb))`],[`Saturation`,`blendSetLum(blendSetSat(cb, blendSat(cs)), blendLum(cb))`],[`Color`,`blendSetLum(cs, blendLum(cb))`],[`Luminosity`,`blendSetLum(cb, blendLum(cs))`]],I=[{type:`blend`,name:`Blend`,category:`Blend`,icon:`mdi:layers`,keywords:`mix composite layer multiply screen overlay add subtract mask lerp`,inputs:[{id:`fg`,name:`Foreground`,type:`any`,default:1},{id:`bg`,name:`Background`,type:`any`,default:0},{id:`mask`,name:`Mask`,type:`gray`,default:1}],outputs:[{id:`out`,name:`Out`,type:`any`}],params:[{id:`mode`,name:`Mode`,kind:`enum`,options:F.map(([e])=>e),default:0},{id:`opacity`,name:`Opacity`,kind:`float`,min:0,max:1,default:1},{id:`clamp`,name:`Clamp 0..1`,kind:`bool`,default:!0}],glsl:`
  const float DIVIDE_FLOOR = 1.0 / 1024.0;  // Divide's smallest divisor: a zero would write inf into the texture
  vec4 fg = in_fg(uv), bg = in_bg(uv);
  vec3 cb = bg.rgb, cs = fg.rgb, mixed;
${r(`p_mode`,`mixed`,F.map(([,e])=>e))}
  vec3 blended = mix(cs, mixed, bg.a);
  float cover = fg.a * p_opacity * in_mask(uv);
  float alpha = cover + bg.a * (1.0 - cover);
  vec3 co = alpha != 0.0 ? (cover * blended + bg.a * (1.0 - cover) * cb) / alpha : vec3(0.0);
  return p_clamp ? clamp(vec4(co, alpha), 0.0, 1.0) : vec4(co, alpha);`},{type:`heightblend`,name:`Height Blend`,category:`Blend`,icon:`mdi:terrain`,keywords:`height merge layer material mask displacement`,inputs:[{id:`top`,name:`Height Top`,type:`gray`,default:.5},{id:`bottom`,name:`Height Bottom`,type:`gray`,default:.5},{id:`mask`,name:`Mask`,type:`gray`,default:1}],outputs:[{id:`height`,name:`Height`,type:`gray`},{id:`mask`,name:`Mask`,type:`gray`}],params:[{id:`offset`,name:`Height Offset`,kind:`float`,min:-1,max:1,default:0},{id:`contrast`,name:`Contrast`,kind:`float`,min:0,max:1,default:.9}],helpers:`
float heightMask(vec2 p) {
  float d = in_top(p) + p_offset - in_bottom(p);
  float w = 1.0 - p_contrast;
  return (w > 0.0 ? clamp(d / w + 0.5, 0.0, 1.0) : step(0.0, d)) * in_mask(p);
}`,glsl:{height:`return mix(in_bottom(uv), in_top(uv) + p_offset, heightMask(uv));`,mask:`return heightMask(uv);`}}],L=[[`Add`,`a + b`],[`Subtract`,`a - b`],[`Multiply`,`a * b`],[`Divide`,`a / b`],[`Power`,`sign(a) * pow(abs(a), b)`],[`Minimum`,`min(a, b)`],[`Maximum`,`max(a, b)`],[`Difference`,`abs(a - b)`],[`Modulo`,`mod(a, b)`],[`Step`,`step(b, a)`],[`Smoothstep`,`t > 0.0 ? smoothstep(b - t * 0.5, b + t * 0.5, a) : step(b, a)`],[`Lerp`,`mix(a, b, t)`],[`Absolute`,`abs(a)`],[`Negate`,`-a`],[`One Minus`,`1.0 - a`],[`Square Root`,`sqrt(max(a, 0.0))`],[`Sine`,`sin(a)`],[`Cosine`,`cos(a)`],[`Fraction`,`fract(a)`],[`Floor`,`floor(a)`],[`Round`,`floor(a + 0.5)`]],ie=[{type:`math`,name:`Math`,category:`Math`,icon:`mdi:calculator-variant`,keywords:`add subtract multiply divide power min max abs sin cos mod step lerp arithmetic`,inputs:[{id:`a`,name:`A`,type:`any`,default:.5},{id:`b`,name:`B`,type:`any`,default:.5},{id:`t`,name:`Factor`,type:`gray`,default:.5}],outputs:[{id:`out`,name:`Out`,type:`any`}],params:[{id:`op`,name:`Operation`,kind:`enum`,options:L.map(([e])=>e),default:2},{id:`bValue`,name:`B (unconnected)`,kind:`float`,min:0,max:2,default:.5},{id:`tValue`,name:`Factor (unconnected)`,kind:`float`,min:0,max:1,default:.5},{id:`clamp`,name:`Clamp 0..1`,kind:`bool`,default:!1}],glsl:`
  vec4 a = in_a(uv);
  vec4 b = has_b ? in_b(uv) : vec4(p_bValue);
  float t = has_t ? in_t(uv) : p_tValue;
  vec4 r;
${r(`p_op`,`r`,L.map(([,e])=>e))}
  r.a = a.a;
  return p_clamp ? clamp(r, 0.0, 1.0) : r;`},{type:`switch`,name:`Switch`,category:`Math`,icon:`mdi:source-branch`,keywords:`toggle choose select if branch`,inputs:[{id:`a`,name:`A`,type:`any`,default:0},{id:`b`,name:`B`,type:`any`,default:1}],outputs:[{id:`out`,name:`Out`,type:`any`}],params:[{id:`useB`,name:`Use B`,kind:`bool`,default:!1}],glsl:`return p_useB ? in_b(uv) : in_a(uv);`},{type:`value`,name:`Value`,category:`Math`,icon:`mdi:numeric`,keywords:`constant number scalar uniform gray`,inputs:[],outputs:[{id:`out`,name:`Out`,type:`gray`}],params:[{id:`value`,name:`Value`,kind:`float`,min:0,max:1,default:.5}],glsl:`return p_value;`}],R=[{id:`in`,name:`In`,type:`any`,default:0}],z=[{id:`out`,name:`Out`,type:`any`}],ae=[{type:`transform`,name:`Transform 2D`,category:`Transform`,icon:`mdi:rotate-orbit`,keywords:`move translate rotate scale offset zoom`,inputs:R,outputs:z,params:[{id:`offset`,name:`Offset`,kind:`vec2`,min:-1,max:1,default:[0,0]},{id:`rotation`,name:`Rotation`,kind:`angle`,min:0,max:360,default:0},{id:`scale`,name:`Scale`,kind:`vec2`,min:0,max:4,default:[1,1]},{id:`wrap`,name:`Wrap`,kind:`bool`,default:!0}],glsl:`
  vec2 scale = mix(p_scale, vec2(1.0e-4), vec2(equal(p_scale, vec2(0.0))));  // a zero scale would divide by zero
  vec2 p = rotate2(uv - 0.5 - p_offset, p_rotation) / scale + 0.5;
  if (!p_wrap && (any(lessThan(p, vec2(0.0))) || any(greaterThan(p, vec2(1.0))))) return vec4(0.0);
  return in_in(p);`},{type:`tile`,name:`Tile`,category:`Transform`,icon:`mdi:view-grid`,keywords:`repeat array grid offset brick pattern`,inputs:R,outputs:z,params:[{id:`repeatX`,name:`Repeat X`,kind:`int`,min:1,max:16,default:2},{id:`repeatY`,name:`Repeat Y`,kind:`int`,min:1,max:16,default:2},{id:`rowOffset`,name:`Row Offset`,kind:`float`,min:0,max:1,default:0},{id:`columnOffset`,name:`Column Offset`,kind:`float`,min:0,max:1,default:0}],glsl:`
  vec2 count = vec2(float(p_columnOffset != 0.0 ? evenUp(p_repeatX) : max(p_repeatX, 1)), float(p_rowOffset != 0.0 ? evenUp(p_repeatY) : max(p_repeatY, 1)));
  vec2 g = uv * count;
  vec2 shifted = g - vec2(p_rowOffset * mod(floor(g.y), 2.0), p_columnOffset * mod(floor(g.x), 2.0));
  return in_in(fract(shifted));`},{type:`mirror`,name:`Mirror`,category:`Transform`,icon:`mdi:flip-horizontal`,keywords:`flip symmetry reflect fold`,inputs:R,outputs:z,params:[{id:`axis`,name:`Axis`,kind:`enum`,options:[`Horizontal`,`Vertical`,`Both`],default:2},{id:`offset`,name:`Offset`,kind:`float`,min:0,max:1,default:0}],helpers:`float fold(float x) { return 0.5 - abs(fract(x - p_offset) - 0.5) + p_offset; }`,glsl:`return in_in(vec2(p_axis != 1 ? fold(uv.x) : uv.x, p_axis != 0 ? fold(uv.y) : uv.y));`},{type:`kaleidoscope`,name:`Kaleidoscope`,category:`Transform`,icon:`mdi:hexagram-outline`,keywords:`mirror symmetry radial slices mandala polar fold`,inputs:R,outputs:z,params:[{id:`slices`,name:`Slices`,kind:`int`,min:1,max:24,default:6},{id:`angle`,name:`Angle`,kind:`angle`,min:0,max:360,default:0},{id:`zoom`,name:`Zoom`,kind:`float`,min:.1,max:4,default:1},{id:`center`,name:`Center`,kind:`vec2`,min:0,max:1,default:[.5,.5]}],glsl:`
  const float TAU = 6.2831853;
  float wedge = TAU / float(max(p_slices, 1));
  vec2 d = uv - p_center;
  float turn = mod(atan(d.y, d.x) - p_angle, wedge);
  float folded = wedge * 0.5 - abs(turn - wedge * 0.5) + p_angle;
  return in_in(p_center + length(d) / max(p_zoom, 1.0e-4) * vec2(cos(folded), sin(folded)));`},{type:`warp`,name:`Warp`,category:`Transform`,icon:`mdi:waves`,keywords:`distort displace height gradient slope bend`,inputs:[{id:`in`,name:`In`,type:`any`,default:0},{id:`map`,name:`Map`,type:`gray`,default:.5}],outputs:z,params:[{id:`intensity`,name:`Intensity`,kind:`float`,min:-.5,max:.5,default:.02},{id:`blurRadius`,name:`Blur Radius`,kind:`float`,min:0,max:.05,default:.004}],glsl:`
  vec2 slope = SOBEL_SLOPE(in_map, uv, max(p_blurRadius, u_texel.x));
  return in_in(uv + slope * p_intensity);`},{type:`dirwarp`,name:`Directional Warp`,category:`Transform`,icon:`mdi:wave`,keywords:`distort displace push shift slide directional`,inputs:[{id:`in`,name:`In`,type:`any`,default:0},{id:`map`,name:`Map`,type:`gray`,default:.5}],outputs:z,params:[{id:`intensity`,name:`Intensity`,kind:`float`,min:-1,max:1,default:.2},{id:`angle`,name:`Angle`,kind:`angle`,min:0,max:360,default:0}],glsl:`return in_in(uv + (in_map(uv) - 0.5) * p_intensity * vec2(cos(p_angle), -sin(p_angle)));`}],oe=[{type:`blur`,name:`Blur`,category:`Filter`,icon:`mdi:blur-linear`,keywords:`gaussian soften`,inputs:[{id:`in`,name:`In`,type:`any`,default:0}],outputs:[{id:`out`,name:`Out`,type:`any`}],params:[{id:`radius`,name:`Radius`,kind:`float`,min:0,max:.1,default:.01}],helpers:`
const int BLUR_TAPS = 24;  // taps either side of the centre; enough for a smooth Gaussian at any radius
#define BLUR(READ, DIR) \\
  if (p_radius <= 0.0) return READ(uv); \\
  vec4 sum = vec4(0.0); float total = 0.0; \\
  for (int i = -BLUR_TAPS; i <= BLUR_TAPS; i++) { \\
    float x = float(i) / float(BLUR_TAPS) * p_radius; \\
    float w = exp(-2.0 * x * x / (p_radius * p_radius)); \\
    sum += w * READ(uv + DIR * x); total += w; \\
  } \\
  return sum / total;`,stages:[`BLUR(in_in, vec2(1.0, 0.0))`],glsl:`BLUR(stage0, vec2(0.0, 1.0))`},{type:`normal`,name:`Normal Map`,category:`Filter`,icon:`mdi:arrow-up-bold-box-outline`,keywords:`height bump tangent`,inputs:[{id:`height`,name:`Height`,type:`gray`,default:.5}],outputs:[{id:`out`,name:`Normal`,type:`color`}],params:[{id:`strength`,name:`Strength`,kind:`float`,min:0,max:50,default:8},{id:`directx`,name:`DirectX (Y down)`,kind:`bool`,default:!1}],glsl:`
  vec2 t = u_texel;
  float tl = in_height(uv + vec2(-t.x, -t.y)), tc = in_height(uv - vec2(0.0, t.y)), tr = in_height(uv + vec2(t.x, -t.y));
  float ml = in_height(uv - vec2(t.x, 0.0)), mr = in_height(uv + vec2(t.x, 0.0));
  float bl = in_height(uv + vec2(-t.x, t.y)), bc = in_height(uv + vec2(0.0, t.y)), br = in_height(uv + t);
  float slopeRight = ((tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl)) / (8.0 * t.x);
  float slopeUp = ((tl + 2.0 * tc + tr) - (bl + 2.0 * bc + br)) / (8.0 * t.y);
  vec3 n = normalize(vec3(-slopeRight * p_strength / 256.0, -slopeUp * p_strength / 256.0, 1.0));
  if (p_directx) n.y = -n.y;
  return vec4(n * 0.5 + 0.5, 1.0);`},{type:`edge`,name:`Edge Detect`,category:`Filter`,icon:`mdi:vector-polyline`,keywords:`outline contour sobel border ridge`,inputs:[{id:`in`,name:`Height`,type:`gray`,default:.5}],outputs:[{id:`out`,name:`Out`,type:`gray`}],params:[{id:`width`,name:`Width`,kind:`float`,min:0,max:.05,default:.006},{id:`softness`,name:`Softness`,kind:`float`,min:0,max:1,default:.3},{id:`invert`,name:`Invert`,kind:`bool`,default:!1},{id:`tolerance`,name:`Tolerance`,kind:`float`,min:0,max:1,default:.15}],helpers:`const float EDGE_GAIN = 8.0;  // scales the height change across the kernel so that a Perlin map (slopes of up to about 10 per uv) shows lines on its steepest flanks`,glsl:`
  float spacing = max(p_width, u_texel.x);
  float change = length(SOBEL_SLOPE(in_in, uv, spacing)) * 2.0 * spacing * EDGE_GAIN;
  float edge = smoothstep(p_tolerance, p_tolerance + max(p_softness, 1.0e-3), change);
  return p_invert ? 1.0 - edge : edge;`},{type:`ao`,name:`Ambient Occlusion`,category:`Filter`,icon:`mdi:circle-half-full`,keywords:`occlusion shadow cavity horizon crevice dirt height`,inputs:[{id:`height`,name:`Height`,type:`gray`,default:.5}],outputs:[{id:`out`,name:`Out`,type:`gray`}],params:[{id:`radius`,name:`Radius`,kind:`float`,min:0,max:.25,default:.04},{id:`strength`,name:`Strength`,kind:`float`,min:0,max:4,default:2},{id:`directions`,name:`Directions`,kind:`int`,min:2,max:32,default:8},{id:`bias`,name:`Bias`,kind:`float`,min:0,max:1,default:.1}],helpers:`
const int AO_STEPS = 8;           // samples per ray: enough that thin walls are not stepped over, at a bounded cost
const float AO_HEIGHT = 0.2;      // a full 0..1 height difference is this tall in uv units`,glsl:`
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
  return clamp(1.0 - p_strength * total / float(rays), 0.0, 1.0);`},{type:`curvature`,name:`Curvature`,category:`Filter`,icon:`mdi:vector-curve`,keywords:`convex concave edge wear cavity laplacian`,inputs:[{id:`in`,name:`Height`,type:`gray`,default:.5}],outputs:[{id:`out`,name:`Out`,type:`gray`}],params:[{id:`radius`,name:`Radius`,kind:`float`,min:0,max:.1,default:.01},{id:`strength`,name:`Strength`,kind:`float`,min:0,max:8,default:1.5}],helpers:`const float CURVATURE_RANGE = 1000.0;  // a Laplacian of this size per uv^2 is a full swing at Strength 1 (Perlin at scale 4 reaches about 300)`,glsl:`
  float spacing = max(p_radius, u_texel.x);
  float ring = 0.0;
  for (int k = 0; k < 8; k++) {
    float angle = 0.7853982 * float(k);
    ring += in_in(uv + spacing * vec2(cos(angle), sin(angle)));
  }
  float laplacian = (in_in(uv) - ring / 8.0) * 4.0 / (spacing * spacing);
  return clamp(0.5 + p_strength * laplacian / CURVATURE_RANGE, 0.0, 1.0);`},{type:`sharpen`,name:`Sharpen`,category:`Filter`,icon:`mdi:image-filter-center-focus`,keywords:`unsharp mask detail crisp`,inputs:[{id:`in`,name:`In`,type:`any`,default:0}],outputs:[{id:`out`,name:`Out`,type:`any`}],params:[{id:`amount`,name:`Amount`,kind:`float`,min:0,max:4,default:1},{id:`radius`,name:`Radius`,kind:`float`,min:0,max:.05,default:.004}],glsl:`
  float spacing = max(p_radius, u_texel.x);
  vec4 blurred = vec4(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++)
    blurred += in_in(uv + spacing * vec2(float(x), float(y))) * float((2 - abs(x)) * (2 - abs(y)));
  blurred /= 16.0;
  vec4 c = in_in(uv);
  return vec4(c.rgb + p_amount * (c.rgb - blurred.rgb), c.a);`},{type:`emboss`,name:`Emboss`,category:`Filter`,icon:`mdi:cube-outline`,keywords:`relief bump light shade lit height`,inputs:[{id:`in`,name:`Height`,type:`gray`,default:.5}],outputs:[{id:`out`,name:`Out`,type:`gray`}],params:[{id:`angle`,name:`Light Angle`,kind:`angle`,min:0,max:360,default:135},{id:`strength`,name:`Strength`,kind:`float`,min:0,max:16,default:2}],helpers:`const float EMBOSS_GAIN = 0.025;  // a slope of 1 (height per uv) at Strength 1 moves the gray by this much`,glsl:`
  vec2 slope = SOBEL_SLOPE(in_in, uv, u_texel.x);
  return clamp(0.5 - p_strength * EMBOSS_GAIN * dot(slope, vec2(cos(p_angle), -sin(p_angle))), 0.0, 1.0);`},{type:`pixelate`,name:`Pixelate`,category:`Filter`,icon:`mdi:grid-large`,keywords:`mosaic blocks pixels squares low-res`,inputs:[{id:`in`,name:`In`,type:`any`,default:0}],outputs:[{id:`out`,name:`Out`,type:`any`}],params:[{id:`cells`,name:`Cells`,kind:`int`,min:1,max:256,default:32}],glsl:`
  float cells = float(max(p_cells, 1));
  return in_in((floor(uv * cells) + 0.5) / cells);`},{type:`dilate`,name:`Grow / Shrink`,category:`Filter`,icon:`mdi:arrow-expand-all`,keywords:`dilate erode expand contract maximum minimum thicken thin morphology`,inputs:[{id:`in`,name:`In`,type:`any`,default:0}],outputs:[{id:`out`,name:`Out`,type:`any`}],params:[{id:`radius`,name:`Radius`,kind:`float`,min:0,max:.1,default:.01},{id:`mode`,name:`Mode`,kind:`enum`,options:[`Grow`,`Shrink`],default:0}],helpers:`const int DILATE_TAPS = 96;  // fixed tap count bounds the cost; 96 fills a disk smoothly up to about 12 pixels radius`,glsl:`
  vec4 result = in_in(uv);
  for (int k = 0; k < DILATE_TAPS; k++) {
    vec4 v = in_in(uv + p_radius * goldenDisk(k, DILATE_TAPS));
    result = p_mode == 0 ? max(result, v) : min(result, v);
  }
  return result;`}],se=[{type:`split`,name:`Split Channels`,category:`Channel`,icon:`mdi:call-split`,keywords:`separate rgb red green blue alpha channels extract`,inputs:[{id:`in`,name:`In`,type:`color`,default:[.5,.5,.5,1]}],outputs:[{id:`r`,name:`R`,type:`gray`},{id:`g`,name:`G`,type:`gray`},{id:`b`,name:`B`,type:`gray`},{id:`a`,name:`A`,type:`gray`}],params:[],glsl:{r:`return in_in(uv).r;`,g:`return in_in(uv).g;`,b:`return in_in(uv).b;`,a:`return in_in(uv).a;`}},{type:`combine`,name:`Combine Channels`,category:`Channel`,icon:`mdi:call-merge`,keywords:`merge rgb red green blue alpha channels pack`,inputs:[{id:`r`,name:`R`,type:`gray`,default:0},{id:`g`,name:`G`,type:`gray`,default:0},{id:`b`,name:`B`,type:`gray`,default:0},{id:`a`,name:`A`,type:`gray`,default:1}],outputs:[{id:`out`,name:`Out`,type:`color`}],params:[],glsl:`return vec4(in_r(uv), in_g(uv), in_b(uv), in_a(uv));`},{type:`normalblend`,name:`Normal Blend`,category:`Channel`,icon:`mdi:layers-plus`,keywords:`normal map combine detail whiteout reoriented tangent`,inputs:[{id:`base`,name:`Base`,type:`color`,default:[.5,.5,1,1]},{id:`detail`,name:`Detail`,type:`color`,default:[.5,.5,1,1]},{id:`mask`,name:`Mask`,type:`gray`,default:1}],outputs:[{id:`out`,name:`Out`,type:`color`}],params:[{id:`strength`,name:`Detail Strength`,kind:`float`,min:0,max:4,default:1}],glsl:`
  vec3 base = in_base(uv).xyz * 2.0 - 1.0;
  vec3 detail = in_detail(uv).xyz * 2.0 - 1.0;
  vec3 blended = normalize(vec3(base.xy + detail.xy * p_strength, base.z * detail.z));
  return vec4(normalize(mix(base, blended, in_mask(uv))) * 0.5 + 0.5, 1.0);`}],B=[{id:`baseColor`,name:`Base Color`,type:`color`,default:[.8,.8,.8,1],suffix:`basecolor`},{id:`normal`,name:`Normal`,type:`color`,default:[.5,.5,1,1],suffix:`normal`},{id:`roughness`,name:`Roughness`,type:`gray`,default:.5,suffix:`roughness`},{id:`metallic`,name:`Metallic`,type:`gray`,default:0,suffix:`metallic`},{id:`height`,name:`Height`,type:`gray`,default:.5,suffix:`height`},{id:`ao`,name:`Ambient Occlusion`,type:`gray`,default:1,suffix:`ao`},{id:`emissive`,name:`Emissive`,type:`color`,default:[0,0,0,1],suffix:`emissive`}],ce=[{type:`material`,name:`Material`,category:`Output`,icon:`mdi:sphere`,keywords:`output pbr export albedo`,inputs:B.map(({id:e,name:t,type:n,default:r})=>({id:e,name:t,type:n,default:r})),outputs:B.map(({id:e,name:t,type:n})=>({id:e,name:t,type:n,hidden:!0})),params:[],glsl:Object.fromEntries(B.map(({id:e})=>[e,`return in_${e}(uv);`]))}],le=[`Noise`,`Pattern`,`Shape`,`Gradient`,`Adjust`,`Blend`,`Math`,`Transform`,`Filter`,`Channel`,`Output`],V=[`gray`,`color`,`any`],H=[`float`,`int`,`angle`,`bool`,`enum`,`color`,`vec2`,`seed`,`curve`,`ramp`];function U(e){let t=[],n=`node "${e.type}"`;e.type&&e.name||t.push(`${n}: needs type and name`),le.includes(e.category)||t.push(`${n}: unknown category "${e.category}"`),e.outputs?.length||t.push(`${n}: needs at least one output`);for(let r of[...e.inputs??[],...e.outputs??[]])V.includes(r.type)||t.push(`${n}: port "${r.id}" has unknown type "${r.type}"`);for(let r of e.params??[])H.includes(r.kind)||t.push(`${n}: param "${r.id}" has unknown kind "${r.kind}"`),r.default===void 0&&t.push(`${n}: param "${r.id}" has no default`);let r=typeof e.glsl==`string`?{[e.outputs?.[0]?.id]:e.glsl}:e.glsl??{};for(let i of e.outputs??[])typeof r[i.id]!=`string`&&t.push(`${n}: output "${i.id}" has no GLSL body`);let i=[...e.inputs??[],...e.params??[]].map(e=>e.id);return new Set(i).size!==i.length&&t.push(`${n}: input and param ids must be unique together`),t}var W=function(e){let t=new Map,n=[];for(let r of e.flat())n.push(...U(r)),t.has(r.type)&&n.push(`duplicate node type "${r.type}"`),t.set(r.type,r);if(n.length)throw Error(`Invalid node definitions:
${n.join(`
`)}`);return t}([ee,te,ne,re,I,ie,ae,oe,se,ce]);function G(e){let t=W.get(e);if(!t)throw Error(`Unknown node type "${e}"`);return t}function ue(e){return Object.fromEntries(e.params.map(e=>[e.id,structuredClone(e.default)]))}function de(e){let t=0xdeadbeef,n=0x41c6ce57;for(let r=0;r<e.length;r++){let i=e.charCodeAt(r);t=Math.imul(t^i,0x9e3779b1),n=Math.imul(n^i,0x5f356495)}return t=Math.imul(t^t>>>16,0x85ebca6b)^Math.imul(n^n>>>13,0xc2b2ae35),n=Math.imul(n^n>>>16,0x85ebca6b)^Math.imul(t^t>>>13,0xc2b2ae35),(4294967296*(2097151&n)+(t>>>0)).toString(36)}function K(e){let t=new Map;for(let n of e)t.has(n.to)||t.set(n.to,{}),t.get(n.to)[n.toPort]=n;return t}function q(e,t){let n=K(t),r=[],i=new Map,a=e=>{if(i.get(e)!==2){if(i.get(e)===1)throw Error(`The graph has a cycle through node ${e}`);i.set(e,1);for(let t of Object.values(n.get(e)??{}))a(t.from);i.set(e,2),r.push(e)}},o=new Set(e.map(e=>e.id));for(let t of e)a(t.id);return r.filter(e=>o.has(e))}function et(e,t,n){if(t===n)return!0;let r=[n],i=new Set;for(;r.length;){let n=r.pop();if(n===t)return!0;if(!i.has(n)){i.add(n);for(let t of e)t.from===n&&r.push(t.to)}}return!1}function tt(e,t){let n=new Set,r=[...t];for(;r.length;){let t=r.pop();if(!n.has(t)){n.add(t);for(let n of e)n.to===t&&r.push(n.from)}}return n}function nt(e,t){let n=K(e.links),r=new Map(e.nodes.map(e=>[e.id,e])),i=new Map;for(let a of q(e.nodes,e.links)){let e=t(r.get(a).type),o={};for(let[e,t]of Object.entries(n.get(a)??{}))o[e]=i.get(t.from)?.[t.fromPort]??null;i.set(a,Object.fromEntries(e.outputs.map(t=>[t.id,u(e,t.type,o)])))}return i}var J={around:96,down:48},rt=1,it=.85,at=1.15,ot=38*Math.PI/180,st=.1,ct=50,lt=8,Y=[`baseColor`,`normal`,`roughness`,`metallic`,`height`,`ao`,`emissive`],ut={baseColor:[.8,.8,.8],normal:[.5,.5,1],roughness:.5,metallic:0,height:.5,ao:1,emissive:[0,0,0]},dt=`#version 300 es
in vec3 a_pos; in vec3 a_normal; in vec3 a_tangent; in vec2 a_uv;
uniform mat4 u_viewProj;
uniform float u_tiling;
out vec3 v_pos; out vec3 v_normal; out vec3 v_tangent; out vec2 v_uv;
void main() {
  v_pos = a_pos; v_normal = a_normal; v_tangent = a_tangent; v_uv = a_uv * u_tiling;
  gl_Position = u_viewProj * vec4(a_pos, 1.0);
}`,X=`#version 300 es
precision highp float;
in vec3 v_pos; in vec3 v_normal; in vec3 v_tangent; in vec2 v_uv;
uniform sampler2D u_baseColor, u_normal, u_roughness, u_metallic, u_height, u_ao, u_emissive;
uniform vec3 u_eye;
uniform vec3 u_keyDir;        // direction towards the key light
uniform float u_heightScale;  // parallax depth in uv units
uniform float u_tiling;
out vec4 o_color;
const float PI = 3.14159265;
const int STEPS = 20;

vec3 srgbToLinear(vec3 c) { return pow(c, vec3(2.2)); }
// A soft studio sky: blue above, pale at the horizon, a dark warm floor, plus a bright softbox where the key light is.
vec3 sky(vec3 d, vec3 key) {
  float t = d.y;
  vec3 top = vec3(0.30, 0.42, 0.70), horizon = vec3(0.78, 0.80, 0.86), ground = vec3(0.12, 0.11, 0.10);
  vec3 c = t > 0.0 ? mix(horizon, top, pow(t, 0.6)) : mix(horizon, ground, pow(-t, 0.5));
  float box = pow(max(dot(d, key), 0.0), 24.0);
  return c + vec3(1.0, 0.92, 0.80) * box * 6.0;
}
float distributionGGX(float nh, float a) { float a2 = a * a; float d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
float visibilitySmith(float nv, float nl, float a) { float k = a * 0.5; return 0.25 / ((nv * (1.0 - k) + k) * (nl * (1.0 - k) + k) + 1e-4); }
vec3 fresnel(vec3 f0, float vh) { return f0 + (1.0 - f0) * pow(1.0 - vh, 5.0); }
// Karis' analytic fit of the split-sum environment BRDF.
vec3 envBrdf(vec3 f0, float rough, float nv) {
  const vec4 c0 = vec4(-1.0, -0.0275, -0.572, 0.022), c1 = vec4(1.0, 0.0425, 1.04, -0.04);
  vec4 r = rough * c0 + c1;
  float a004 = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
  vec2 ab = vec2(-1.04, 1.04) * a004 + r.zw;
  return f0 * ab.x + ab.y;
}

void main() {
  vec3 N0 = normalize(v_normal);
  vec3 T = normalize(v_tangent - N0 * dot(N0, v_tangent));
  vec3 B = cross(N0, T);
  if (!gl_FrontFacing) { N0 = -N0; B = -B; }
  mat3 tbn = mat3(T, B, N0);
  vec3 V = normalize(u_eye - v_pos);

  vec2 uv = v_uv;
  vec2 dx = dFdx(v_uv), dy = dFdy(v_uv);
  vec3 vt = normalize(transpose(tbn) * V);
  if (u_heightScale > 0.0) {  // steep parallax: march down through the height field; tangent y points to smaller v
    vec2 total = vec2(vt.x, -vt.y) / max(vt.z, 0.5) * u_heightScale * u_tiling;
    float layer = 1.0 / float(STEPS), depth = 0.0;
    float h = textureGrad(u_height, uv, dx, dy).r;
    for (int i = 0; i < STEPS; i++) {
      if (depth >= 1.0 - h) break;
      uv -= total * layer;
      h = textureGrad(u_height, uv, dx, dy).r;
      depth += layer;
    }
  }

  vec3 base = srgbToLinear(textureGrad(u_baseColor, uv, dx, dy).rgb);
  vec3 nm = textureGrad(u_normal, uv, dx, dy).rgb * 2.0 - 1.0;
  float rough = clamp(textureGrad(u_roughness, uv, dx, dy).r, 0.045, 1.0);
  float metal = clamp(textureGrad(u_metallic, uv, dx, dy).r, 0.0, 1.0);
  float ao = clamp(textureGrad(u_ao, uv, dx, dy).r, 0.0, 1.0);
  vec3 emissive = srgbToLinear(textureGrad(u_emissive, uv, dx, dy).rgb);
  vec3 N = normalize(tbn * normalize(nm));

  float a = rough * rough;
  vec3 f0 = mix(vec3(0.04), base, metal);
  vec3 diffuseColor = base * (1.0 - metal);
  float nv = max(dot(N, V), 1e-3);
  vec3 color = vec3(0.0);

  // two directional lights: a warm key and a cool fill from the other side
  vec3 key = normalize(u_keyDir);
  vec3 lights[2] = vec3[2](key, normalize(vec3(-key.x, 0.25, -key.z)));
  vec3 radiance[2] = vec3[2](vec3(3.2, 3.0, 2.7), vec3(0.55, 0.65, 0.9));
  for (int i = 0; i < 2; i++) {
    vec3 L = lights[i], H = normalize(L + V);
    float nl = max(dot(N, L), 0.0), nh = max(dot(N, H), 0.0), vh = max(dot(V, H), 0.0);
    vec3 spec = distributionGGX(nh, a) * visibilitySmith(nv, nl, a) * fresnel(f0, vh);
    color += (diffuseColor / PI * (1.0 - fresnel(f0, vh)) + spec) * radiance[i] * nl;
  }

  // image-based ambient from the procedural sky: diffuse from the normal, specular from the reflection, blurred by roughness
  vec3 R = reflect(-V, N);
  vec3 irradiance = mix(sky(N, key), vec3(0.45), 0.35);
  vec3 reflected = mix(sky(R, key), mix(vec3(0.45), irradiance, 0.5), rough * rough);
  color += (diffuseColor * irradiance * 0.5 + reflected * envBrdf(f0, rough, nv)) * ao;
  color += emissive;

  color = color * (2.51 * color + 0.03) / (color * (2.43 * color + 0.59) + 0.14);  // ACES filmic
  o_color = vec4(pow(clamp(color, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`,en=`#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_src;
uniform int u_gray;
out vec4 o_color;
void main() { vec4 c = texture(u_src, v_uv); o_color = u_gray == 1 ? vec4(c.rrr, 1.0) : c; }`;function tn(e,t){let n=new Float32Array(16);for(let r=0;r<4;r++)for(let i=0;i<4;i++){let a=0;for(let n=0;n<4;n++)a+=e[n*4+i]*t[r*4+n];n[r*4+i]=a}return n}function nn(e,t){let n=(e,t)=>e.map((e,n)=>e-t[n]),r=e=>{let t=Math.hypot(...e);return e.map(e=>e/t)},i=(e,t)=>[e[1]*t[2]-e[2]*t[1],e[2]*t[0]-e[0]*t[2],e[0]*t[1]-e[1]*t[0]],a=(e,t)=>e.reduce((e,n,r)=>e+n*t[r],0),o=r(n(e,t)),s=r(i([0,1,0],o)),c=i(o,s);return new Float32Array([s[0],c[0],o[0],0,s[1],c[1],o[1],0,s[2],c[2],o[2],0,-a(s,e),-a(c,e),-a(o,e),1])}function rn(e,t,n=rt){let r=[],i=[];for(let i=0;i<=t;i++)for(let a=0;a<=e;a++){let o=a/e,s=i/t,c=o*2*Math.PI,l=s*Math.PI,u=[Math.sin(l)*Math.sin(c),Math.cos(l),Math.sin(l)*Math.cos(c)],d=[Math.cos(c),0,-Math.sin(c)];r.push(...u.map(e=>e*n),...u,...d,o,s)}for(let n=0;n<t;n++)for(let t=0;t<e;t++){let r=n*(e+1)+t,a=r+e+1;i.push(r,a,r+1,r+1,a,a+1)}return{vertices:new Float32Array(r),indices:new Uint32Array(i)}}function Z(e,t){let n=[],r=[];return e.forEach(({n:e,t:i,up:a},o)=>{for(let[r,o]of[[0,0],[1,0],[0,1],[1,1]]){let s=e.map((e,n)=>e*t+i[n]*(r-.5)*2*t+a[n]*(.5-o)*2*t);n.push(...s,...e,...i,r,o)}let s=o*4;r.push(s,s+2,s+1,s+1,s+2,s+3)}),{vertices:new Float32Array(n),indices:new Uint32Array(r)}}var Q=[{n:[0,0,1],t:[1,0,0],up:[0,1,0]},{n:[0,0,-1],t:[-1,0,0],up:[0,1,0]},{n:[1,0,0],t:[0,0,-1],up:[0,1,0]},{n:[-1,0,0],t:[0,0,1],up:[0,1,0]},{n:[0,1,0],t:[1,0,0],up:[0,0,-1]},{n:[0,-1,0],t:[1,0,0],up:[0,0,1]}];function an(e,{program:t,where:n,quad:r}){let i={},a=[`a_pos`,`a_normal`,`a_tangent`,`a_uv`],o=e.getExtension(`EXT_texture_filter_anisotropic`),s=new Map,c=new Map,l=e.createFramebuffer();function u(t){if(i[t])return i[t];let n=t===`sphere`?rn(J.around,J.down):t===`cube`?Z(Q,it):Z([Q[0]],at),r=e.createVertexArray();return e.bindVertexArray(r),e.bindBuffer(e.ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ARRAY_BUFFER,n.vertices,e.STATIC_DRAW),e.bindBuffer(e.ELEMENT_ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ELEMENT_ARRAY_BUFFER,n.indices,e.STATIC_DRAW),[[3,0],[3,3],[3,6],[2,9]].forEach(([t,n],r)=>{e.enableVertexAttribArray(r),e.vertexAttribPointer(r,t,e.FLOAT,!1,44,n*4)}),e.bindVertexArray(null),i[t]={vao:r,count:n.indices.length}}function d(t){let n=e.createTexture();return e.bindTexture(e.TEXTURE_2D,n),e.texImage2D(e.TEXTURE_2D,0,e.RGBA16F,t,t,0,e.RGBA,e.HALF_FLOAT,null),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR_MIPMAP_LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.REPEAT),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.REPEAT),o&&e.texParameterf(e.TEXTURE_2D,o.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(lt,e.getParameter(o.MAX_TEXTURE_MAX_ANISOTROPY_EXT))),n}function f(i,a,o,s){let c=i?.tex??d(s);if(i&&i.size!==s)return e.deleteTexture(i.tex),f(null,a,o,s);let u=t(en);return e.bindFramebuffer(e.FRAMEBUFFER,l),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,c,0),e.viewport(0,0,s,s),e.useProgram(u.program),e.bindVertexArray(r),e.activeTexture(e.TEXTURE0),e.bindTexture(e.TEXTURE_2D,a),e.uniform1i(n(u,`u_src`),0),e.uniform1i(n(u,`u_gray`),+!!o),e.drawArrays(e.TRIANGLES,0,3),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,null,0),e.bindFramebuffer(e.FRAMEBUFFER,null),e.bindTexture(e.TEXTURE_2D,c),e.generateMipmap(e.TEXTURE_2D),{tex:c,size:s}}function p(t){if(c.has(t))return c.get(t);let n=ut[t],r=typeof n==`number`?[n,n,n]:n,i=e.createTexture();return e.bindTexture(e.TEXTURE_2D,i),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,1,1,0,e.RGBA,e.UNSIGNED_BYTE,new Uint8Array([...r.map(e=>Math.round(e*255)),255])),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.NEAREST),c.set(t,i),i}function m(e,t,n){if(!t)return p(e);let r=s.get(e);if(r&&r.source===t.tex&&r.revision===n&&r.size===t.resolution)return r.tex;let i=f(r,t.tex,t.type===`gray`,t.resolution);return s.set(e,{...i,source:t.tex,revision:n}),i.tex}return{render(r,i,o,s){let c=Y.map(e=>m(e,o[e]??null,s.revision));e.viewport(0,0,r,i),e.clearColor(...s.background),e.clear(e.COLOR_BUFFER_BIT|e.DEPTH_BUFFER_BIT);let l=u(s.mesh),d=t(X,dt,a),f=function(e,t,n){return[n*Math.cos(t)*Math.sin(e),n*Math.sin(t),n*Math.cos(t)*Math.cos(e)]}(s.yaw,s.pitch,s.distance),p=tn(function(e,t,n,r){let i=1/Math.tan(e/2),a=n-r;return new Float32Array([i/t,0,0,0,0,i,0,0,0,0,(r+n)/a,-1,0,0,2*r*n/a,0])}(ot,r/i,st,ct),nn(f,[0,0,0]));e.useProgram(d.program),e.enable(e.DEPTH_TEST),e.depthFunc(e.LEQUAL),e.disable(e.CULL_FACE),e.disable(e.BLEND),Y.forEach((t,r)=>{e.activeTexture(e.TEXTURE0+r),e.bindTexture(e.TEXTURE_2D,c[r]),e.uniform1i(n(d,`u_${t}`),r)}),e.uniformMatrix4fv(n(d,`u_viewProj`),!1,p),e.uniform3fv(n(d,`u_eye`),f);let h=s.lightAngle*Math.PI/180;e.uniform3f(n(d,`u_keyDir`),Math.sin(h)*.8,.65,Math.cos(h)*.8),e.uniform1f(n(d,`u_heightScale`),s.heightScale),e.uniform1f(n(d,`u_tiling`),s.tiling),e.bindVertexArray(l.vao),e.drawElements(e.TRIANGLES,l.count,e.UNSIGNED_INT,0),e.bindVertexArray(null),e.disable(e.DEPTH_TEST)}}}var $=256,on=`#version 300 es
precision highp float;
uniform sampler2D u_tex;
uniform int u_gray;        // 1: the texture is a gray (R) texture
uniform int u_channel;     // 0 RGB, 1 R, 2 G, 3 B, 4 A
uniform int u_tile;        // 1: repeat outside 0..1, else show the background there
uniform int u_nearest;     // 1: show texels as squares (zoomed in)
uniform int u_flipGreen;   // 1: DirectX normal maps (export)
uniform int u_raw;         // 1: write the clamped value with its alpha (export), no checker
uniform vec2 u_viewport;   // target size in pixels
uniform vec2 u_origin;     // texture uv at the target's top-left corner
uniform vec2 u_span;       // texture uv across the whole target
uniform vec4 u_background; // shown outside 0..1 when not tiling
uniform vec4 u_checkerA, u_checkerB;  // behind transparent texels
uniform float u_checker;   // checker square size in target pixels
out vec4 o_color;
void main() {
  vec2 frag = vec2(gl_FragCoord.x, u_viewport.y - gl_FragCoord.y);
  vec2 uv = u_origin + frag / u_viewport * u_span;
  if (u_tile == 0 && (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0)) { o_color = u_background; return; }
  vec2 res = vec2(textureSize(u_tex, 0));
  vec2 p = fract(uv);
  vec4 c = u_nearest == 1 ? texelFetch(u_tex, ivec2(min(floor(p * res), res - 1.0)), 0) : texture(u_tex, p);
  if (u_gray == 1) c = vec4(c.rrr, 1.0);
  if (u_flipGreen == 1) c.g = 1.0 - c.g;
  if (u_channel == 1) c = vec4(c.rrr, 1.0); else if (u_channel == 2) c = vec4(c.ggg, 1.0);
  else if (u_channel == 3) c = vec4(c.bbb, 1.0); else if (u_channel == 4) c = vec4(c.aaa, 1.0);
  if (u_raw == 1) { o_color = clamp(c, 0.0, 1.0); return; }
  vec2 cell = floor(frag / u_checker);
  vec4 back = mod(cell.x + cell.y, 2.0) < 1.0 ? u_checkerA : u_checkerB;
  c = clamp(c, 0.0, 1.0);
  o_color = vec4(mix(back.rgb, c.rgb, c.a), 1.0);
}
`;function sn(e,t,n,r){let i=Object.entries(t).sort().map(([e,t])=>`${e}=${n.get(t.from)}:${t.fromPort}`);return de(JSON.stringify([e.type,e.params,r.resolution,r.seed,r.time,i]))}function cn(){let e=document.createElement(`canvas`);e.width=e.height=1;let t=e.getContext(`webgl2`,{antialias:!0,alpha:!1,premultipliedAlpha:!1,preserveDrawingBuffer:!1});if(!t)throw Error(`This browser has no WebGL2, which Penguin Nodes needs to render on the GPU.`);let n=!!t.getExtension(`EXT_color_buffer_float`);t.getExtension(`OES_texture_float_linear`);let r={value:!1};e.addEventListener(`webglcontextlost`,e=>{e.preventDefault(),r.value=!0,console.error(`WebGL context lost`)});let i=n?{gray:[t.R16F,t.RED,t.HALF_FLOAT],color:[t.RGBA16F,t.RGBA,t.HALF_FLOAT]}:{gray:[t.RGBA8,t.RGBA,t.UNSIGNED_BYTE],color:[t.RGBA8,t.RGBA,t.UNSIGNED_BYTE]},a=t.createVertexArray();t.bindVertexArray(a);let o=t.createBuffer();t.bindBuffer(t.ARRAY_BUFFER,o),t.bufferData(t.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),t.STATIC_DRAW),t.enableVertexAttribArray(0),t.vertexAttribPointer(0,2,t.FLOAT,!1,0,0),t.bindVertexArray(null);let c=t.createFramebuffer(),l=new Map;function d(e,n=s,r=[`a_pos`]){let i=n+e;if(l.has(i))return l.get(i);let a=(e,n)=>{let r=t.createShader(e);if(t.shaderSource(r,n),t.compileShader(r),!t.getShaderParameter(r,t.COMPILE_STATUS)){let e=t.getShaderInfoLog(r),i=n.split(`
`).map((e,t)=>`${String(t+1).padStart(4)} ${e}`).join(`
`);throw Error(`Shader compile failed: ${e}
${i}`)}return r},o=t.createProgram();if(t.attachShader(o,a(t.VERTEX_SHADER,n)),t.attachShader(o,a(t.FRAGMENT_SHADER,e)),r.forEach((e,n)=>t.bindAttribLocation(o,n,e)),t.linkProgram(o),!t.getProgramParameter(o,t.LINK_STATUS))throw Error(`Shader link failed: ${t.getProgramInfoLog(o)}`);let c={program:o,uniforms:new Map};return l.set(i,c),c}function g(e,n){return e.uniforms.has(n)||e.uniforms.set(n,t.getUniformLocation(e.program,n)),e.uniforms.get(n)}function _(e,n){let[r,a,o]=i[e],s=t.createTexture();return t.bindTexture(t.TEXTURE_2D,s),t.texImage2D(t.TEXTURE_2D,0,r,n,n,0,a,o,null),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.REPEAT),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.REPEAT),s}function v(e,n,r){let i=e??t.createTexture();t.bindTexture(t.TEXTURE_2D,i);let a=r===4?n:Float32Array.from({length:$*4},(e,t)=>t%4==3?1:n[Math.floor(t/4)]);return t.texImage2D(t.TEXTURE_2D,0,t.RGBA16F,$,1,0,t.RGBA,t.FLOAT,a),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),i}function y(e,n,r,i){t.activeTexture(t.TEXTURE0+i),t.bindTexture(t.TEXTURE_2D,r),t.uniform1i(g(e,n),i)}function b(e,n,r,i,a){let o=g(e,`p_${n.id}`);if(n.kind===`curve`||n.kind===`ramp`)return y(e,`p_${n.id}`,i[n.id],a),a+1;if(o===null)return a;let s=function(e,t){return e.kind===`angle`?t*Math.PI/180:t}(n,r);return n.kind===`int`||n.kind===`enum`?t.uniform1i(o,s):n.kind===`bool`?t.uniform1i(o,+!!s):n.kind===`color`?t.uniform4fv(o,s):n.kind===`vec2`?t.uniform2fv(o,s):t.uniform1f(o,s),a}function x(e){for(let n of[...Object.values(e.outputs),...e.stages,...Object.values(e.luts)])t.deleteTexture(n)}function S(e,t,{resolution:n,time:r=0,playing:i=!1,only:a=null,release:o=!1}){let s=K(t.links),c=a?tt(t.links,a):null,l=q(c?t.nodes.filter(e=>c.has(e.id)):t.nodes,t.links),u=new Map(t.nodes.map(e=>[e.id,e])),d=new Map,f=[],p=new Map,m=new Map;if(o)for(let e of t.links)(c?.has(e.to)??!0)&&m.set(e.from,(m.get(e.from)??0)+1);let h=t.settings?.seed??0,g=performance.now();for(let t of l){let c=u.get(t),l=G(c.type),g=s.get(t)??{},_=sn(c,g,d,{resolution:n,seed:h,time:i&&l.animated?.(c.params)?r:null});d.set(t,_);let v=e.get(t);if(!(v&&v.key===_)){v&&v.resolution!==n&&(x(v),v=null),v||(v={key:null,resolution:n,type:c.type,outputs:{},types:{},stages:[],luts:{},lutJson:{},error:null},e.set(t,v)),v.type!==c.type&&(x(v),Object.assign(v,{type:c.type,outputs:{},types:{},stages:[],luts:{},lutJson:{}}));try{C(c,l,g,e,v,n,r,h),v.key=_,v.error=null}catch(e){console.error(`Node ${t} (${l.name}) failed:`,e),v.key=_,v.error=e.message.split(`
`)[0],p.set(t,v.error)}if(f.push(t),o)for(let t of Object.values(g)){let n=m.get(t.from)-1;m.set(t.from,n),n===0&&!a?.includes(t.from)&&(x(e.get(t.from)),e.delete(t.from))}}}if(!a)for(let[t,n]of e)u.has(t)||(x(n),e.delete(t));return{changed:f,errors:p,ms:performance.now()-g}}function C(e,n,r,i,o,s,l,x){let S={},C={};for(let e of n.inputs){let t=r[e.id],n=t&&i.get(t.from),a=n?.outputs[t.fromPort];a&&(S[e.id]=n.types[t.fromPort],C[e.id]=a)}for(let t of n.params)if(t.kind===`curve`||t.kind===`ramp`){let n=JSON.stringify(e.params[t.id]);if(o.lutJson[t.id]===n)continue;let r=t.kind===`curve`?m(e.params[t.id],$):h(e.params[t.id],$);o.luts[t.id]=v(o.luts[t.id],r,t.kind===`curve`?1:4),o.lutJson[t.id]=n}t.bindFramebuffer(t.FRAMEBUFFER,c),t.viewport(0,0,s,s),t.disable(t.BLEND),t.disable(t.DEPTH_TEST),t.disable(t.CULL_FACE),t.bindVertexArray(a);for(let r of p(n)){let i=r.output?u(n,n.outputs.find(e=>e.id===r.output).type,S):`color`,a=r.output?o.outputs[r.output]:o.stages[r.stage];a&&r.output&&o.types[r.output]!==i&&(t.deleteTexture(a),a=null),r.output&&(o.types[r.output]=i),a||(a=_(i,s),r.output?o.outputs[r.output]=a:o.stages[r.stage]=a);let c=d(f(n,r,S));t.useProgram(c.program),t.framebufferTexture2D(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.TEXTURE_2D,a,0),t.uniform2f(g(c,`u_res`),s,s),t.uniform2f(g(c,`u_texel`),1/s,1/s),t.uniform1f(g(c,`u_time`),l),t.uniform1f(g(c,`u_seed`),x);let p=0;for(let[e,t]of Object.entries(C))y(c,`i_${e}`,t,p++);let m=r.stage??n.stages?.length??0;for(let e=0;e<m;e++)y(c,`s_${e}`,o.stages[e],p++);for(let t of n.params)p=b(c,t,e.params[t.id]??t.default,o.luts,p);t.drawArrays(t.TRIANGLES,0,3)}t.framebufferTexture2D(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.TEXTURE_2D,null,0),t.bindFramebuffer(t.FRAMEBUFFER,null)}function w(n,r,i,a){r<1||i<1||(function(t,n){(e.width<t||e.height<n)&&(e.width=Math.max(e.width,t),e.height=Math.max(e.height,n))}(r,i),t.bindFramebuffer(t.FRAMEBUFFER,null),t.viewport(0,0,r,i),a(r,i),n.clearRect(0,0,r,i),n.drawImage(e,0,e.height-i,r,i,0,0,r,i))}function T(e,n,r,i,o){let s=d(on);t.useProgram(s.program),t.disable(t.BLEND),t.disable(t.DEPTH_TEST),t.disable(t.CULL_FACE),t.bindVertexArray(a),y(s,`u_tex`,e,0),t.uniform1i(g(s,`u_gray`),+!!n),t.uniform1i(g(s,`u_channel`),o.channel??0),t.uniform1i(g(s,`u_tile`),+!!o.tile),t.uniform1i(g(s,`u_nearest`),+!!o.nearest),t.uniform1i(g(s,`u_flipGreen`),+!!o.flipGreen),t.uniform1i(g(s,`u_raw`),+!!o.raw),t.uniform2f(g(s,`u_viewport`),r,i),t.uniform2fv(g(s,`u_origin`),o.origin??[0,0]),t.uniform2fv(g(s,`u_span`),o.span??[1,1]),t.uniform4fv(g(s,`u_background`),o.background??[0,0,0,1]),t.uniform4fv(g(s,`u_checkerA`),o.checkerA??[.8,.8,.8,1]),t.uniform4fv(g(s,`u_checkerB`),o.checkerB??[.6,.6,.6,1]),t.uniform1f(g(s,`u_checker`),o.checker??8),t.drawArrays(t.TRIANGLES,0,3)}let E=new Map,D=null;return{gl:t,floatTargets:n,contextLost:r,renderer:t.getParameter(t.RENDERER),evaluate(e,t){return S(E,e,t)},output(e,t){let n=E.get(e),r=n?.outputs[t];return r?{tex:r,type:n.types[t],resolution:n.resolution}:null},error(e){return E.get(e)?.error??null},paintOutput(e,n,r,i,a,o={}){let s=this.output(i,a);w(e,n,r,()=>{s?T(s.tex,s.type===`gray`,n,r,o):(t.clearColor(...o.background??[0,0,0,1]),t.clear(t.COLOR_BUFFER_BIT))})},paint3D(e,n,r,i,o){D??=an(t,{program:d,where:g,quad:a,makeTexture:_}),w(e,n,r,()=>D.render(n,r,i,o))},readTexel(e,n,r,i){let a=this.output(e,n);if(!a)return null;t.bindFramebuffer(t.FRAMEBUFFER,c),t.framebufferTexture2D(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.TEXTURE_2D,a.tex,0);let o=new Float32Array(4);return t.readPixels(r,i,1,1,t.RGBA,t.FLOAT,o),t.framebufferTexture2D(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.TEXTURE_2D,null,0),t.bindFramebuffer(t.FRAMEBUFFER,null),a.type===`gray`?[o[0],o[0],o[0],1]:Array.from(o)},exportPixels(e,n,r){let i=new Map;try{let{errors:a}=S(i,e,{resolution:n,only:r.map(e=>e.nodeId),release:!0});if(a.size)throw Error(`Export failed: ${[...a.values()].join(`; `)}`);let o=[],s=t.createTexture();t.bindTexture(t.TEXTURE_2D,s),t.texImage2D(t.TEXTURE_2D,0,t.RGBA8,n,n,0,t.RGBA,t.UNSIGNED_BYTE,null);for(let e of r){let r=i.get(e.nodeId);t.bindFramebuffer(t.FRAMEBUFFER,c),t.framebufferTexture2D(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.TEXTURE_2D,s,0),t.viewport(0,0,n,n),T(r.outputs[e.port],r.types[e.port]===`gray`,n,n,{flipGreen:e.flipGreen,raw:!0});let a=new Uint8Array(n*n*4);t.readPixels(0,0,n,n,t.RGBA,t.UNSIGNED_BYTE,a);let l=new Uint8ClampedArray(a.length),u=n*4;for(let e=0;e<n;e++)l.set(a.subarray(e*u,(e+1)*u),(n-1-e)*u);o.push({width:n,height:n,data:l})}return t.framebufferTexture2D(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.TEXTURE_2D,null,0),t.bindFramebuffer(t.FRAMEBUFFER,null),t.deleteTexture(s),o}finally{for(let e of i.values())x(e)}}}}export{W as a,B as c,et as i,m as l,nt as n,G as o,q as r,ue as s,cn as t};