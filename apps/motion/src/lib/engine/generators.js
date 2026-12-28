// Procedural GLSL scenes: the generated "footage" the demos are built from. Nothing external; every frame is a shader.
//
// SHADER CONTRACT (the compositor, engine/renderer.js, builds the program; generatorShaderSource below does exactly that):
//   The compositor writes `#version 300 es`, `precision highp float;`, the uniforms and main(). A scene's `glsl` holds
//   only helper functions and `vec4 generate(vec2 uv, vec2 px)`:
//     uv  0..1 across the output, y up (0,0 = bottom left).     px  output pixels (gl_FragCoord.xy).
//     uniform float uTime;        source seconds (any value, also negative; scenes are smooth in t, loop where natural)
//     uniform vec2  uResolution;  output size in pixels
//     uniform float uSeed;        a per-media seed (vary the layout without changing the look)
//     uniform float u_<key>;      one per param: kind "number" and "bool" (0 or 1) are float
//     uniform vec3  u_<key>;      kind "color" is vec3 (linear-ish display RGB 0..1)
//   It returns premultiplied RGBA. Scenes are resolution independent (they work in uv / aspect space, never raw pixel
//   sizes, so 960x540 and 1920x1080 frame the same picture) and anti-aliased (edges are smoothstepped over a width
//   derived from uResolution or fwidth).
//   Every scene's glsl starts with GLSL_COMMON (noise, hashes, tonemapping), so helpers there are free to use; a scene's
//   own helpers must not reuse those names.
//
// Look: the travel "footage" scenes are shot flat (log-ish: lifted blacks, soft highlights, gentle saturation) so a colour
// grade visibly improves them; each has an `exposure` param and most a `haze` param.
//
// Registry entry: {id, name, category, icon, params: [paramSpec], glsl}; paramSpec as in engine/effects.js (number/color/bool).

export const GLSL_COMMON = /* glsl */ `
#define PI 3.14159265359
#define TAU 6.28318530718

float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
vec3 hash32(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }

// Value noise in -1..1-ish (0..1), smooth (quintic).
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = hash12(i), b = hash12(i + vec2(1, 0)), c = hash12(i + vec2(0, 1)), d = hash12(i + vec2(1, 1));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
// Gradient noise, range about -1..1.
float gnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 ga = hash22(i) * 2.0 - 1.0, gb = hash22(i + vec2(1, 0)) * 2.0 - 1.0;
  vec2 gc = hash22(i + vec2(0, 1)) * 2.0 - 1.0, gd = hash22(i + vec2(1, 1)) * 2.0 - 1.0;
  float a = dot(ga, f), b = dot(gb, f - vec2(1, 0)), c = dot(gc, f - vec2(0, 1)), d = dot(gd, f - vec2(1, 1));
  return 1.4 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
const mat2 FBM_ROT = mat2(0.80, 0.60, -0.60, 0.80);
// Fractal noise of value noise, 0..1. octaves is capped at 6 (cost budget).
float fbm(vec2 p, int octaves) {
  float sum = 0.0, amp = 0.5, norm = 0.0;
  for (int i = 0; i < 6; i++) { if (i >= octaves) break; sum += amp * vnoise(p); norm += amp; p = FBM_ROT * p * 2.03 + 17.1; amp *= 0.5; }
  return sum / norm;
}
// Ridged fractal noise 0..1 (sharp crests: mountains, dunes).
float ridged(vec2 p, int octaves) {
  float sum = 0.0, amp = 0.5, norm = 0.0;
  for (int i = 0; i < 6; i++) { if (i >= octaves) break; float n = 1.0 - abs(gnoise(p)); sum += amp * n * n; norm += amp; p = FBM_ROT * p * 2.07 + 9.3; amp *= 0.5; }
  return sum / norm;
}
mat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// Coverage of a shape from its signed distance (negative inside), anti-aliased over one pixel of size pix.
float fill(float d, float pix) { return smoothstep(pix, -pix, d); }
// Anti-aliased step: 0 below edge, 1 above, blurred over w.
float aastep(float edge, float x, float w) { return smoothstep(edge - w, edge + w, x); }
// Cosine palette (Inigo Quilez).
vec3 cosPalette(float t, vec3 a, vec3 b, vec3 c, vec3 d) { return a + b * cos(TAU * (c * t + d)); }
// Soft filmic shoulder: keeps highlights from clipping hard.
vec3 softClip(vec3 c) { return 1.0 - exp(-max(c, 0.0)); }
// The flat "log-ish" camera look: exposure in stops, then a soft shoulder, lifted blacks, a touch of desaturation.
vec3 logLook(vec3 linear, float exposure) {
  vec3 c = softClip(linear * exp2(exposure) * 1.2);
  c = pow(c, vec3(0.85));
  c = mix(vec3(luma(c)), c, 0.86);
  return 0.06 + 0.86 * c;
}
// Tiny ordered dither to kill banding in smooth gradients.
float dither(vec2 px) { return (hash12(px) - 0.5) / 255.0; }
`;

// ───────────────────────────── Shared GLSL helpers ─────────────────────────────

// Perceptual colour mixing (Björn Ottosson's Oklab): gradients between two colours stay bright instead of going muddy.
// Inputs are display RGB (the colour params); toOklab linearizes with gamma 2.2, fromOklab re-applies it.
const GLSL_OKLAB = /* glsl */ `
vec3 toOklab(vec3 c) {
  c = pow(max(c, 0.0), vec3(2.2));
  vec3 lms = mat3(0.4122214708, 0.2119034982, 0.0883024619, 0.5363325363, 0.6806995451, 0.2817188376,
                  0.0514459929, 0.1073969566, 0.6299787005) * c;
  lms = pow(lms, vec3(1.0 / 3.0));
  return mat3(0.2104542553, 1.9779984951, 0.0259040371, 0.7936177850, -2.4285922050, 0.7827717662,
              -0.0040720468, 0.4505937099, -0.8086757660) * lms;
}
vec3 fromOklab(vec3 c) {
  vec3 lms = mat3(1.0, 1.0, 1.0, 0.3963377774, -0.1055613458, -0.0894841775, 0.2158037573, -0.0638541728, -1.2914855480) * c;
  lms = lms * lms * lms;
  vec3 rgb = mat3(4.0767416621, -1.2684380046, -0.0041960863, -3.3077115913, 2.6097574011, -0.7034186147,
                  0.2309699292, -0.3413193965, 1.7076147010) * lms;
  return pow(max(rgb, 0.0), vec3(1.0 / 2.2));
}
`;

// 2D signed distances (negative inside) for the drawn characters and digits.
const GLSL_SHAPES = /* glsl */ `
// Ellipse (Inigo Quilez's cheap approximation: exact on the axes, close enough for anti-aliasing elsewhere).
float sdEllipse(vec2 p, vec2 r) { float k0 = length(p / r), k1 = length(p / (r * r)); return k0 * (k0 - 1.0) / k1; }
float sdSegment(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
// Distance to a circular arc from angle a0 counter-clockwise to a1 (radians, a1 > a0).
float sdArc(vec2 p, vec2 c, float r, float a0, float a1) {
  vec2 q = p - c;
  float a = a0 + mod(atan(q.y, q.x) - a0, TAU);
  if (a <= a1) return abs(length(q) - r);
  return min(length(q - r * vec2(cos(a0), sin(a0))), length(q - r * vec2(cos(a1), sin(a1))));
}
// Polynomial smooth minimum: unions that melt together over k.
float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
`;

/**
 * Pure function. A number paramSpec.
 *
 * @example num("speed", "Speed", 1, 0, 4, 0.01) // {key: "speed", label: "Speed", kind: "number", default: 1, min: 0, max: 4, step: 0.01}
 */
const num = (key, label, value, min, max, step = 0.01) => ({key, label, kind: "number", default: value, min, max, step});
/**
 * Pure function. A colour paramSpec ([r, g, b] 0..1).
 *
 * @example color("tint", "Tint", [1, 0, 0]).kind // "color"
 */
const color = (key, label, value) => ({key, label, kind: "color", default: value});
/**
 * Pure function. A bool paramSpec (the shader sees 0 or 1).
 *
 * @example bool("radial", "Radial", false).default // false
 */
const bool = (key, label, value) => ({key, label, kind: "bool", default: value});

const EXPOSURE = num("exposure", "Exposure", 0, -3, 3);  // EV; every footage scene has one so grading demos can fix it
const HAZE = num("haze", "Haze", 0.5, 0, 1);
const SPEED = num("speed", "Speed", 1, -4, 4);

// ───────────────────────────── Travel footage (flat, log-ish) ─────────────────────────────

const OCEAN_SUNSET = GLSL_COMMON + /* glsl */ `
const float OCEAN_HORIZON = 0.42;   // horizon height in uv
const float OCEAN_CAM_HEIGHT = 3.5;
vec3 oceanSky(vec3 rd, vec3 sunDir) {
  float e = max(rd.y, 0.0);
  vec3 sky = mix(vec3(1.25, 0.58, 0.28), vec3(0.62, 0.40, 0.48), smoothstep(0.0, 0.16, e));
  sky = mix(sky, vec3(0.12, 0.17, 0.36), smoothstep(0.1, 0.65, e));
  float sd = max(dot(rd, sunDir), 0.0);
  sky += vec3(1.5, 0.75, 0.32) * pow(sd, 14.0) * 0.8 + vec3(1.0, 0.5, 0.25) * pow(sd, 3.0) * 0.25 * (1.0 - e);
  return sky;
}
// Choppy sea octave (after the classic "Seascape" shader): crossed, sharpened sine crests warped by noise.
float seaOctave(vec2 p, float choppy) {
  p += vnoise(p) * 2.0 - 1.0;
  vec2 wv = 1.0 - abs(sin(p));
  vec2 swv = abs(cos(p));
  wv = mix(wv, swv, wv);
  return pow(1.0 - pow(wv.x * wv.y, 0.65), choppy);
}
// Sea height; octaves finer than the pixel footprint fade out (no shimmer) and their lost slope goes into roughness.
float seaHeight(vec2 p, float t, float footprint, float amount, inout float roughness) {
  float freq = 0.32, amp = 0.35 * amount, choppy = 4.0, h = 0.0;
  const mat2 OCTAVE = mat2(1.6, 1.2, -1.2, 1.6);
  p.x *= 0.75;
  for (int i = 0; i < 5; i++) {
    float fade = 1.0 - smoothstep(0.1, 1.6, freq * footprint);
    float d = seaOctave((p + t) * freq, choppy) + seaOctave((p - t) * freq, choppy);
    h += d * amp * fade;
    roughness += amp * freq * (1.0 - fade);
    p = OCTAVE * p; freq *= 1.9; amp *= 0.22; choppy = mix(choppy, 1.0, 0.2);
  }
  return h;
}
vec4 generate(vec2 uv, vec2 px) {
  float aspect = uResolution.x / uResolution.y;
  float t = uTime * u_speed;
  float bob = sin(t * 0.45) * 0.004;
  vec3 rd = normalize(vec3((uv.x - 0.5) * aspect, uv.y - OCEAN_HORIZON + bob, 1.3));
  vec3 sunDir = normalize(vec3(0.05, u_sunHeight, 1.0));
  vec3 horizonHaze = vec3(1.05, 0.62, 0.42);
  vec3 col;
  if (rd.y > 0.0) {
    col = oceanSky(rd, sunDir);
    float sunR = 0.03, aa = 1.5 / uResolution.y;
    col += vec3(4.0, 2.6, 1.5) * smoothstep(sunR + aa, sunR - aa, distance(rd, sunDir));
    vec2 cp = rd.xz / (rd.y + 0.04);
    cp.x += t * 0.015 + uSeed * 13.0;
    float cloud = smoothstep(0.5, 0.85, fbm(cp * vec2(0.35, 1.6), 5)) * smoothstep(0.0, 0.08, rd.y);
    float lit = pow(max(dot(rd, sunDir), 0.0), 6.0);
    vec3 cloudCol = mix(vec3(0.42, 0.24, 0.34), vec3(1.5, 0.72, 0.42), lit * 0.8 + 0.2 * (1.0 - smoothstep(0.0, 0.3, rd.y)));
    col = mix(col, cloudCol, cloud * 0.85);
  } else {
    float dist = OCEAN_CAM_HEIGHT / -rd.y;
    vec2 p = rd.xz * dist;
    p.y += t * 0.4;
    float footprint = dist / (uResolution.y * -rd.y) * 1.3;
    float roughness = 0.0, unused = 0.0;
    vec2 q = p + uSeed * 31.0;
    float eps = max(footprint * 0.5, 0.002);
    float h0 = seaHeight(q, t * 0.8, footprint, u_waves, roughness);
    float hx = seaHeight(q + vec2(eps, 0.0), t * 0.8, footprint, u_waves, unused);
    float hz = seaHeight(q + vec2(0.0, eps), t * 0.8, footprint, u_waves, unused);
    vec3 n = normalize(vec3(h0 - hx, eps, h0 - hz));
    vec3 r = reflect(rd, n);
    r.y = abs(r.y);
    float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(n, -rd), 0.0), 5.0);
    vec3 deep = vec3(0.015, 0.035, 0.065) + vec3(0.12, 0.08, 0.06) * pow(max(dot(rd, sunDir), 0.0), 4.0);
    col = mix(deep, oceanSky(r, sunDir) * 0.9, fresnel);
    // sun glitter: a tight lobe, widened (more vertically than sideways) by the waves filtered below pixel size
    float rr = roughness * roughness;
    vec2 off = r.xy / max(r.z, 0.01) - sunDir.xy / sunDir.z;
    float sx = 0.00015 + rr * 0.01, sy = 0.00015 + rr * 0.12;
    float spec = exp(-0.5 * (off.x * off.x / sx + off.y * off.y / sy)) * 9.0 * 0.00015 / sqrt(sx * sy) * 3.0 + pow(max(dot(r, sunDir), 0.0), 60.0) * 0.3;
    col += vec3(1.6, 1.05, 0.6) * spec;
  }
  col = mix(col, horizonHaze, clamp(u_haze * 1.6, 0.0, 1.0) * exp(-abs(rd.y) * 40.0));
  return vec4(logLook(col, u_exposure) + dither(px), 1.0);
}`;

const MOUNTAIN_FLYOVER = GLSL_COMMON + /* glsl */ `
const int MOUNTAIN_LAYERS = 7;
float mountainRidge(float x, float layer) {
  return ridged(vec2(x, layer * 7.31 + uSeed * 3.0), 5);
}
vec3 mountainSky(vec2 uv, vec2 sun, float aspect) {
  vec3 sky = mix(vec3(0.95, 0.86, 0.74), vec3(0.36, 0.52, 0.74), smoothstep(0.35, 1.0, uv.y));
  float d = length((uv - sun) * vec2(aspect, 1.0));
  return sky + vec3(1.0, 0.8, 0.55) * (exp(-d * 6.0) * 0.5 + exp(-d * 30.0) * 0.6);
}
vec4 generate(vec2 uv, vec2 px) {
  float aspect = uResolution.x / uResolution.y;
  float t = uTime * u_speed;
  float aa = 1.5 / uResolution.y;
  vec2 sun = vec2(0.72, 0.78);
  vec3 sunCol = vec3(1.25, 1.0, 0.78);
  vec3 hazeCol = vec3(0.78, 0.80, 0.84);
  vec3 col = vec3(0.0);
  float acc = 0.0;
  for (int i = 0; i < MOUNTAIN_LAYERS; i++) {
    float k = float(i) / float(MOUNTAIN_LAYERS - 1);          // 0 near .. 1 far
    float depth = mix(1.0, 9.0, k * k);
    float base = mix(0.02, 0.40, pow(k, 0.7));
    float height = mix(0.34, 0.16, k);
    float scale = mix(1.1, 2.6, k);
    float x = (uv.x - 0.5) * aspect * scale + t * 0.35 / depth + float(i) * 11.0;
    float top = base + height * mountainRidge(x * 0.9, float(i));
    float cov = smoothstep(-aa, aa, top - uv.y);
    if (cov <= 0.0) continue;
    float below = top - uv.y;
    // rock faces: the slope of a smooth version of the ridge, sheared so each face runs diagonally down from its peak
    float xs = x * 0.9 + below / height * 0.5;
    float e = 0.015;
    float slope = (ridged(vec2(xs + e, float(i) * 7.31 + uSeed * 3.0), 3) - ridged(vec2(xs - e, float(i) * 7.31 + uSeed * 3.0), 3)) / (2.0 * e);
    float lit = smoothstep(-0.5, 0.5, -slope);
    float gully = ridged(vec2(x * 7.0, uv.y * scale * 2.2 + float(i) * 3.0), 3);
    vec3 rock = mix(vec3(0.2, 0.2, 0.22), vec3(0.34, 0.29, 0.24), gully);
    float snowDepth = mix(0.07, 0.03, k) * (0.6 + 0.8 * lit);
    float snow = smoothstep(-0.01, 0.01, snowDepth - below + (gully - 0.55) * 0.06);
    vec3 albedo = mix(rock, vec3(0.93, 0.95, 0.98), snow);
    vec3 shade = albedo * (sunCol * lit * (0.75 + 0.35 * gully) + vec3(0.30, 0.38, 0.55) * 0.5);
    float valley = smoothstep(0.08, -0.04, uv.y - base) * (0.6 + 0.4 * fbm(vec2(x * 1.5 - t * 0.06, uv.y * 8.0), 4));
    float air = 1.0 - exp(-depth * (0.10 + 0.25 * u_haze));
    vec3 layerCol = mix(shade, hazeCol, clamp(air + valley * 0.65, 0.0, 1.0));
    col += (1.0 - acc) * cov * layerCol;
    acc += (1.0 - acc) * cov;
    if (acc > 0.999) break;
  }
  vec3 sky = mountainSky(uv, sun, aspect);
  vec2 cq = vec2((uv.x - 0.5) * aspect * 1.4 + t * 0.02, uv.y * 3.0);
  float clouds = smoothstep(0.52, 0.8, fbm(cq * vec2(1.2, 2.6) + uSeed, 5)) * smoothstep(0.45, 0.7, uv.y);
  sky = mix(sky, vec3(1.0, 0.97, 0.93), clouds * 0.75);
  col += (1.0 - acc) * sky;
  float mist = smoothstep(0.55, 0.85, fbm(vec2((uv.x - 0.5) * aspect * 1.2 - t * 0.05, uv.y * 4.0) + 5.0, 5)) * smoothstep(0.55, 0.2, uv.y);
  col = mix(col, hazeCol * 1.08, mist * 0.55 * (0.4 + u_haze));
  return vec4(logLook(col * 0.8, u_exposure) + dither(px), 1.0);
}`;

const DESERT_DUNES = GLSL_COMMON + /* glsl */ `
const int DUNE_LAYERS = 6;
float duneProfile(float x, float layer) {
  float n = 0.0, amp = 0.6, freq = 1.0;
  for (int i = 0; i < 3; i++) { float g = 1.0 - abs(gnoise(vec2(x * freq, layer * 5.7 + uSeed * 2.0 + float(i) * 3.1))); n += amp * g * g; amp *= 0.35; freq *= 2.3; }
  return n;
}
vec4 generate(vec2 uv, vec2 px) {
  float aspect = uResolution.x / uResolution.y;
  float t = uTime * u_speed;
  float aa = 1.5 / uResolution.y;
  // heat haze: a rising shimmer strongest just above the far dunes
  float shimmerBand = exp(-pow((uv.y - 0.46) * 9.0, 2.0)) * u_heat;
  uv += shimmerBand * 0.004 * vec2(gnoise(vec2(uv.x * 40.0, uv.y * 60.0 - uTime * 4.0)), gnoise(vec2(uv.x * 30.0 + 7.0, uv.y * 50.0 - uTime * 3.0)));
  vec2 sun = vec2(0.18, 0.55);
  vec3 sunCol = vec3(1.45, 0.98, 0.6);
  vec3 hazeCol = vec3(1.0, 0.72, 0.5);
  vec3 col = vec3(0.0);
  float acc = 0.0;
  for (int i = 0; i < DUNE_LAYERS; i++) {
    float k = float(i) / float(DUNE_LAYERS - 1);
    float depth = mix(1.0, 10.0, k * k);
    float base = mix(-0.05, 0.40, pow(k, 0.6));
    float height = mix(0.42, 0.08, k);
    float scale = mix(0.55, 2.4, k);
    float x = (uv.x - 0.5) * aspect * scale + t * 0.12 / depth + float(i) * 9.0;
    float top = base + height * duneProfile(x, float(i));
    float cov = smoothstep(-aa, aa, top - uv.y);
    if (cov <= 0.0) continue;
    float below = top - uv.y;
    // the crest line runs down the dune diagonally; slope sign decides lit (windward) or shadowed (slip face)
    float xs = x + below / height * 0.35 * scale;
    float e = 0.01;
    float slope = (duneProfile(xs + e, float(i)) - duneProfile(xs - e, float(i))) / (2.0 * e);
    float lit = smoothstep(-0.25, 0.35, -slope);
    float ripple = sin((x * 70.0 + uv.y * 140.0 / scale) + gnoise(vec2(x * 6.0, uv.y * 20.0)) * 3.0) * (1.0 - k) * 0.04;
    vec3 sandLit = vec3(1.0, 0.66, 0.38) * sunCol * (0.9 + ripple);
    vec3 sandShadow = vec3(0.34, 0.22, 0.26) + vec3(0.1, 0.07, 0.09) * ripple;
    vec3 shade = mix(sandShadow, sandLit, lit);
    shade += vec3(0.5, 0.3, 0.15) * smoothstep(0.012, 0.0, below) * lit;   // crest rim light
    float air = 1.0 - exp(-depth * (0.07 + 0.2 * u_haze));
    vec3 layerCol = mix(shade, hazeCol, air);
    col += (1.0 - acc) * cov * layerCol;
    acc += (1.0 - acc) * cov;
    if (acc > 0.999) break;
  }
  float d = length((uv - sun) * vec2(aspect, 1.0));
  vec3 sky = mix(vec3(1.2, 0.72, 0.42), vec3(0.42, 0.5, 0.66), smoothstep(0.42, 1.0, uv.y));
  sky += sunCol * (exp(-d * 5.0) * 0.6 + exp(-d * 28.0) * 0.8) + vec3(2.0, 1.6, 1.1) * smoothstep(0.045 + aa, 0.045 - aa, d);
  col += (1.0 - acc) * sky;
  col = mix(col, hazeCol * 1.1, shimmerBand * 0.25);
  return vec4(logLook(col * 0.78, u_exposure) + dither(px), 1.0);
}`;

const MISTY_FOREST = GLSL_COMMON + /* glsl */ `
const int FOREST_LAYERS = 6;
float pineCoverage(vec2 p, float density, float base, float hMin, float hMax, float aa, float seed) {
  float cov = 0.0;
  float cell = floor(p.x * density);
  for (int k = -1; k <= 1; k++) {
    float c = cell + float(k);
    vec3 r = hash32(vec2(c, seed));
    float cx = (c + 0.5 + (r.x - 0.5) * 0.7) / density;
    float h = mix(hMin, hMax, r.y);
    float y = p.y - base;
    float rel = clamp(1.0 - y / h, 0.0, 1.0);               // 0 at the tip, 1 at the base
    float tiers = 6.0 + floor(r.z * 4.0);
    float saw = fract(rel * tiers + r.z);
    float w = h * 0.2 * rel * (0.55 + 0.45 * saw) + 0.004 * h;
    float d = max(abs(p.x - cx) - w, y - h);
    cov = max(cov, smoothstep(aa, -aa, d));
  }
  return cov;
}
vec4 generate(vec2 uv, vec2 px) {
  float aspect = uResolution.x / uResolution.y;
  float t = uTime * u_speed;
  float aa = 1.2 / uResolution.y;
  vec2 sun = vec2(0.66, 1.12);
  vec3 fogCol = vec3(0.70, 0.76, 0.74);
  vec3 col = mix(vec3(0.86, 0.88, 0.82), vec3(0.62, 0.70, 0.72), uv.y);
  col += vec3(0.5, 0.45, 0.3) * exp(-length((uv - sun) * vec2(aspect, 1.0)) * 3.0);
  float nearCov = 0.0;
  for (int i = 0; i < FOREST_LAYERS; i++) {
    float k = 1.0 - float(i) / float(FOREST_LAYERS - 1);    // 1 far .. 0 near (drawn far to near)
    float depth = mix(1.0, 8.0, k);
    float density = mix(3.5, 14.0, k);
    float base = mix(-0.02, 0.30, k) + 0.03 * gnoise(vec2(uv.x * 2.0 + float(i), 1.0));
    float x = (uv.x - 0.5) * aspect + t * 0.03 / depth + float(i) * 3.7 + uSeed;
    float cov = pineCoverage(vec2(x, uv.y), density, base, mix(0.35, 0.16, k), mix(0.85, 0.32, k), aa, float(i) + uSeed * 7.0);
    cov = max(cov, smoothstep(aa, -aa, uv.y - base));
    vec3 tree = mix(vec3(0.025, 0.06, 0.045), vec3(0.18, 0.24, 0.22), k) * (0.85 + 0.3 * vnoise(vec2(x * 60.0, uv.y * 90.0)));
    float fog = 1.0 - exp(-depth * (0.12 + 0.3 * u_haze));
    vec3 layerCol = mix(tree, fogCol, fog);
    // drifting mist between layers
    float mist = fbm(vec2(x * 1.6 - t * 0.04 * (1.0 + k), uv.y * 6.0 + float(i)), 4);
    col = mix(col, fogCol * 1.05, smoothstep(0.45, 0.8, mist) * smoothstep(base + 0.25, base, uv.y) * 0.5 * u_haze);
    col = mix(col, layerCol, cov);
    if (i >= FOREST_LAYERS - 2) nearCov = max(nearCov, cov);
  }
  // god rays fanning down from the sun behind the trees
  vec2 d = (uv - sun) * vec2(aspect, 1.0);
  float angle = atan(d.x, -d.y);
  float rays = pow(vnoise(vec2(angle * 11.0 + uSeed * 5.0, t * 0.08)), 4.0) * 0.9 + 0.12 * vnoise(vec2(angle * 40.0, t * 0.12));
  rays *= smoothstep(1.4, 0.1, length(d)) * smoothstep(-0.2, 0.3, -d.y);
  col += vec3(1.0, 0.92, 0.7) * rays * u_rays * 0.55 * (1.0 - 0.75 * nearCov);
  // floating motes glinting in the light
  vec2 mp = vec2(uv.x * aspect, uv.y) * 14.0 + vec2(t * 0.05, -t * 0.1);
  vec2 cell = floor(mp), f = fract(mp) - 0.5;
  vec2 jitter = hash22(cell) - 0.5;
  float mote = smoothstep(0.06, 0.0, length(f - jitter * 0.7)) * step(0.8, hash12(cell + 3.0)) * (0.5 + 0.5 * sin(t * 2.0 + hash12(cell) * 6.28));
  col += vec3(1.0, 0.95, 0.8) * mote * rays * 1.5;
  col = mix(col, fogCol, smoothstep(0.18, -0.05, uv.y) * 0.5 * u_haze * fbm(vec2(uv.x * aspect * 2.0 - t * 0.05, uv.y * 10.0), 3));
  return vec4(logLook(col * 0.9, u_exposure) + dither(px), 1.0);
}`;

const TRAVEL = [
  {id: "oceanSunset", name: "Ocean sunset", category: "Travel", icon: "mdi:weather-sunset", glsl: OCEAN_SUNSET,
    params: [EXPOSURE, HAZE, num("sunHeight", "Sun height", 0.035, -0.05, 0.4), num("waves", "Waves", 1, 0, 3), SPEED]},
  {id: "mountainFlyover", name: "Mountain flyover", category: "Travel", icon: "mdi:image-filter-hdr", glsl: MOUNTAIN_FLYOVER,
    params: [EXPOSURE, HAZE, SPEED]},
  {id: "desertDunes", name: "Desert dunes", category: "Travel", icon: "mdi:weather-sunny", glsl: DESERT_DUNES,
    params: [EXPOSURE, HAZE, num("heat", "Heat haze", 1, 0, 3), SPEED]},
  {id: "mistyForest", name: "Misty pine forest", category: "Travel", icon: "mdi:pine-tree", glsl: MISTY_FOREST,
    params: [EXPOSURE, HAZE, num("rays", "God rays", 1, 0, 3), SPEED]},
];

const CITY_SKYLINE = GLSL_COMMON + /* glsl */ `
const float CITY_WATERLINE = 0.3;   // the river's edge in uv
const int CITY_LAYERS = 3;
// One row of buildings: premultiplied colour (rgb * coverage, coverage).
vec4 cityRow(vec2 uv, float aspect, float layer, float t, float aa) {
  float far = layer / float(CITY_LAYERS - 1);                 // 0 near .. 1 far
  float density = mix(7.0, 16.0, far);
  float x = (uv.x - 0.5) * aspect + t * 0.004 * (1.0 - far) + layer * 13.7 + uSeed * 5.0;
  float cell = floor(x * density), local = fract(x * density);
  vec3 r = hash32(vec2(cell, layer + 1.0));
  float w = 0.62 + 0.36 * r.x;
  float h = CITY_WATERLINE + 0.02 + mix(0.12, 0.05, far) + mix(0.42, 0.18, far) * pow(r.y, 1.6);
  float setback = step(0.55, r.z) * 0.15;                       // some towers step in near the top
  float top = h + 0.04 * step(0.55, r.z);
  float halfW = (uv.y > h ? w * (0.5 - setback) : w * 0.5);
  float dx = (halfW - abs(local - 0.5)) / density;
  float cov = smoothstep(-aa, aa, dx) * smoothstep(-aa, aa, top - uv.y);
  if (cov <= 0.0) return vec4(0.0);
  vec3 body = mix(vec3(0.035, 0.045, 0.08), vec3(0.09, 0.1, 0.16), far) * (0.7 + 0.8 * r.x) + vec3(0.0, 0.02, 0.05) * step(0.7, r.x) * smoothstep(CITY_WATERLINE, top, uv.y) + vec3(0.05, 0.03, 0.02) * smoothstep(0.2, 0.0, uv.y - CITY_WATERLINE);
  // windows: a grid on the facade; lit at random, a few switching over time; averaged out when smaller than a pixel
  float floorH = mix(0.011, 0.006, far);
  vec2 g = vec2((local - 0.5 + halfW) * density / (floorH * density * 1.6), (top - uv.y) / floorH);
  vec2 id = floor(g), f = fract(g);
  float pane = smoothstep(0.18, 0.28, f.x) * smoothstep(0.82, 0.72, f.x) * smoothstep(0.25, 0.35, f.y) * smoothstep(0.85, 0.75, f.y);
  float paneSize = floorH * uResolution.y;
  pane = mix(0.3, pane, smoothstep(2.0, 5.0, paneSize));
  float on = step(0.72 - 0.2 * r.z, hash12(id + cell * 17.0 + layer * 3.0)) * step(0.3, hash12(vec2(id.y, cell)));
  on *= step(0.05, hash12(vec2(floor(t * 0.4 + hash12(id + cell) * 20.0), id.x + id.y * 31.0 + cell)));   // occasional switch
  vec3 warm = mix(vec3(1.0, 0.72, 0.38), vec3(0.75, 0.85, 1.0), step(0.75, hash12(id + cell * 3.1)));
  vec3 col = body + warm * pane * on * mix(1.2, 0.7, far);
  float blink = step(0.8, r.y) * step(0.0, sin(t * 3.0 + cell)) * smoothstep(0.006, 0.0, length(vec2((local - 0.5) / density * 1.0, uv.y - top - 0.008)));
  col += vec3(1.5, 0.1, 0.08) * blink;
  return vec4(col * cov, cov);
}
vec3 cityScene(vec2 uv, float aspect, float t, float aa) {
  vec3 sky = mix(vec3(0.55, 0.28, 0.22), vec3(0.04, 0.05, 0.13), smoothstep(CITY_WATERLINE, 0.85, uv.y));
  vec2 sp = vec2(uv.x * aspect, uv.y) * 90.0;
  float star = step(0.985, hash12(floor(sp))) * smoothstep(0.25, 0.0, length(fract(sp) - 0.5)) * (0.6 + 0.4 * sin(t * 2.0 + hash12(floor(sp)) * 40.0));
  vec3 col = sky + star * smoothstep(0.5, 0.8, uv.y) * 0.8;
  for (int i = CITY_LAYERS - 1; i >= 0; i--) {
    vec4 row = cityRow(uv, aspect, float(i), t, aa);
    float haze = float(i) * 0.3;
    col = col * (1.0 - row.a) + mix(row.rgb, vec3(0.25, 0.16, 0.2) * row.a, haze);
  }
  // waterfront road: long-exposure trails, red tail lights one way and white headlights the other
  float lane = uv.y - CITY_WATERLINE;
  float x = uv.x * aspect;
  float tails = smoothstep(0.004, 0.0, abs(lane - 0.006)) * (0.6 + 0.4 * vnoise(vec2(x * 30.0 + t * 6.0, 1.0)));
  float heads = smoothstep(0.003, 0.0, abs(lane - 0.012)) * (0.6 + 0.4 * vnoise(vec2(x * 30.0 - t * 7.0, 5.0)));
  col += vec3(1.4, 0.12, 0.08) * tails + vec3(1.2, 1.05, 0.8) * heads;
  col += vec3(0.6, 0.3, 0.15) * exp(-abs(lane - 0.009) * 120.0) * 0.4;
  return col;
}
vec4 generate(vec2 uv, vec2 px) {
  float aspect = uResolution.x / uResolution.y;
  float t = uTime * u_speed;
  float aa = 1.2 / uResolution.y;
  vec3 col;
  if (uv.y >= CITY_WATERLINE) col = cityScene(uv, aspect, t, aa);
  else {
    float depth = CITY_WATERLINE - uv.y;
    float ripple = gnoise(vec2(uv.x * 6.0, 1.0 / (depth + 0.02) * 0.6 - t * 0.8)) * 0.012 * (0.3 + depth * 6.0);
    vec2 m = vec2(uv.x + ripple, CITY_WATERLINE + depth * 0.9 + abs(ripple) * 0.5);
    col = cityScene(m, aspect, t, aa) * vec3(0.55, 0.6, 0.7);
    col = mix(col, vec3(0.02, 0.03, 0.06), smoothstep(0.0, 0.3, depth) * 0.6);
  }
  col = mix(col, vec3(0.3, 0.2, 0.22), u_haze * 0.35 * exp(-abs(uv.y - CITY_WATERLINE) * 8.0));
  return vec4(logLook(col, u_exposure) + dither(px), 1.0);
}`;

const AURORA = GLSL_COMMON + /* glsl */ `
const float AURORA_SHORE = 0.3;   // where the snowy shore meets the frozen lake
vec3 auroraSky(vec2 uv, float aspect, float t) {
  vec3 col = mix(vec3(0.05, 0.09, 0.14), vec3(0.01, 0.015, 0.04), smoothstep(0.3, 1.0, uv.y));
  vec2 sp = vec2(uv.x * aspect, uv.y) * 120.0;
  vec2 id = floor(sp);
  float h = hash12(id + uSeed);
  float star = step(0.975, h) * smoothstep(0.3, 0.0, length(fract(sp) - 0.5 - (hash22(id) - 0.5) * 0.4)) * (0.55 + 0.45 * sin(t * 3.0 + h * 90.0));
  col += vec3(0.85, 0.9, 1.0) * star * (0.4 + 2.0 * (h - 0.975) * 40.0 * 0.05);
  // curtains: a sharp lower edge that fades upward, vertical rays drifting along the fold
  for (int c = 0; c < 3; c++) {
    float fc = float(c);
    float x = uv.x * aspect;
    float fold = x + 0.25 * sin(x * 0.9 + t * 0.07 + fc * 2.0);
    float base = 0.5 + fc * 0.07 + 0.11 * gnoise(vec2(fold * 0.7 + t * 0.025, fc * 4.0 + uSeed)) + 0.04 * sin(fold * 2.1 + t * 0.12 + fc);
    float dy = uv.y - base;
    float edge = smoothstep(-0.015, 0.01, dy);
    float fade = exp(-max(dy, 0.0) * (5.0 + fc * 2.0));
    float rays = 0.35 + 0.65 * pow(vnoise(vec2(fold * 26.0 + t * (0.4 + 0.2 * fc), fc * 9.0)), 2.0);
    rays *= 0.6 + 0.4 * vnoise(vec2(fold * 3.0 - t * 0.2, fc));
    vec3 tint = mix(vec3(0.15, 1.0, 0.55), vec3(0.65, 0.25, 0.95), smoothstep(0.04, 0.32, dy));
    col += tint * edge * fade * rays * u_intensity * (0.75 - fc * 0.18);
  }
  return col;
}
// Distant mountains: a ridged skyline, moonlit snow on the faces turned to the moon (left), dark rock in shadow.
vec3 auroraMountains(vec2 uv, float aspect, float aa, vec3 glow, out float cov) {
  float x = uv.x * aspect + uSeed * 3.0;
  float envelope = 0.45 + 0.55 * smoothstep(-0.6, 0.8, sin(x * 0.7 + 1.3));
  float ridge = AURORA_SHORE + 0.03 + 0.19 * envelope * ridged(vec2(x * 1.3, 2.0), 5);
  cov = smoothstep(-aa, aa, ridge - uv.y);
  float below = ridge - uv.y;
  float e = 0.01;
  float xs = x * 1.3 + below * 2.5;                                   // faces run diagonally down from each peak
  float slope = (ridged(vec2(xs + e, 2.0), 3) - ridged(vec2(xs - e, 2.0), 3)) / (2.0 * e);
  float lit = smoothstep(-0.2, 0.6, slope);
  float rock = smoothstep(0.5, 0.72, ridged(vec2(x * 16.0 + below * 30.0, uv.y * 5.0), 3)) * (0.4 + 0.6 * smoothstep(0.0, 0.08, below));
  vec3 snowLit = vec3(0.32, 0.4, 0.52) + glow * 0.6, snowDark = vec3(0.05, 0.07, 0.12) + glow * 0.15;
  vec3 col = mix(snowDark, snowLit, lit * (1.0 - rock * 0.85));
  return mix(col, vec3(0.08, 0.1, 0.15), smoothstep(0.0, 0.2, below) * 0.5);   // the feet of the range fade into haze
}
// A line of spruce along the shore.
float auroraTrees(vec2 uv, float aspect, float aa) {
  float x = uv.x * aspect * 34.0 + uSeed * 11.0;
  float cov = 0.0;
  for (int k = -1; k <= 1; k++) {
    float c = floor(x) + float(k);
    vec3 r = hash32(vec2(c, 5.0));
    if (r.z < 0.35) continue;
    float h = (0.02 + 0.05 * r.y) * smoothstep(0.1, 0.4, r.z);
    float y = uv.y - AURORA_SHORE;
    float rel = clamp(1.0 - y / h, 0.0, 1.0);
    float w = h * 0.22 * rel * (0.6 + 0.4 * fract(rel * 6.0 + r.x)) + 0.0006;
    float d = max(abs((x - c - 0.5 - (r.x - 0.5) * 0.6) / (aspect * 34.0)) - w, y - h);
    cov = max(cov, smoothstep(aa, -aa, d));
  }
  return cov;
}
// Everything above the shore: sky with aurora, mountains, trees.
vec3 auroraLand(vec2 uv, float aspect, float t, float aa, vec3 glow) {
  vec3 col = auroraSky(uv, aspect, t);
  float mcov;
  vec3 mountains = auroraMountains(uv, aspect, aa, glow, mcov);
  col = mix(col, mountains, mcov);
  col = mix(col, vec3(0.05, 0.07, 0.1) * (1.0 + glow), u_haze * 0.5 * exp(-(uv.y - AURORA_SHORE) * 14.0));   // low mist
  col = mix(col, vec3(0.006, 0.012, 0.02), auroraTrees(uv, aspect, aa));
  return col;
}
vec4 generate(vec2 uv, vec2 px) {
  float aspect = uResolution.x / uResolution.y;
  float t = uTime * u_speed;
  float aa = 1.2 / uResolution.y;
  vec3 glow = auroraSky(vec2(uv.x, 0.62), aspect, t) * 0.25;   // the aurora's light on the snow
  vec3 col;
  if (uv.y >= AURORA_SHORE) col = auroraLand(uv, aspect, t, aa, glow);
  else {
    // the still lake mirrors the land, broken by slow ripples and patches of snow-dusted ice
    float depth = AURORA_SHORE - uv.y;
    float ripple = gnoise(vec2(uv.x * 10.0, 0.4 / (depth + 0.02) - t * 0.4)) * 0.003 * (0.3 + depth * 4.0);
    col = auroraLand(vec2(uv.x + ripple, AURORA_SHORE + depth * 0.95), aspect, t, aa, glow) * vec3(0.62, 0.68, 0.75);
    float ice = smoothstep(0.55, 0.75, fbm(vec2(uv.x * aspect * 2.0, 0.5 / (depth + 0.05)) + uSeed, 4));
    col = mix(col, vec3(0.16, 0.2, 0.26) + glow * 0.6, ice * 0.5 * smoothstep(0.0, 0.08, depth));
    col *= 1.0 - 0.4 * smoothstep(0.0, 0.3, depth);
  }
  col = mix(col, vec3(0.012, 0.02, 0.03), fill(abs(uv.y - AURORA_SHORE) - 0.0015, aa));   // the dark shoreline
  return vec4(logLook(col * 1.1, u_exposure) + dither(px), 1.0);
}`;


const UNDERWATER = GLSL_COMMON + /* glsl */ `
const float SEABED_HORIZON = 0.42;
// Tileable water caustics (after joltz0r's classic iteration).
float caustic(vec2 p, float t) {
  vec2 q = mod(p * TAU, TAU) - 250.0;
  vec2 i = q;
  float c = 1.0;
  const float INTENSITY = 0.005;
  for (int n = 0; n < 5; n++) {
    float tt = t * (1.0 - (3.5 / float(n + 1)));
    i = q + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0 / length(vec2(q.x / (sin(i.x + tt) / INTENSITY), q.y / (cos(i.y + tt) / INTENSITY)));
  }
  c /= 5.0;
  c = 1.17 - pow(c, 1.4);
  return pow(abs(c), 8.0);
}
vec4 generate(vec2 uv, vec2 px) {
  float aspect = uResolution.x / uResolution.y;
  float t = uTime * u_speed;
  float aa = 1.2 / uResolution.y;
  vec3 deep = vec3(0.01, 0.12, 0.2), shallow = vec3(0.12, 0.55, 0.62);
  vec3 water = mix(deep, shallow, smoothstep(0.1, 1.05, uv.y));
  vec3 col = water;
  if (uv.y < SEABED_HORIZON) {
    float dist = 0.5 / (SEABED_HORIZON - uv.y);
    vec2 ground = vec2((uv.x - 0.5) * aspect * dist, dist + t * 0.15);
    float dunes = fbm(ground * vec2(0.6, 0.4), 4);
    vec3 sand = mix(vec3(0.55, 0.52, 0.4), vec3(0.75, 0.7, 0.55), dunes);
    float footprint = dist / uResolution.y * 4.0;
    float c = caustic(ground * 0.35, t * 0.5);
    c = mix(c, 0.12, smoothstep(0.02, 0.12, footprint));   // tiny caustics average out instead of shimmering
    vec3 lit = sand * (0.3 + 2.2 * c * u_caustics);
    float rock = smoothstep(0.62, 0.7, fbm(ground * 0.25 + 3.0, 4));
    lit = mix(lit, vec3(0.08, 0.14, 0.13) * (0.6 + c), rock);
    float fog = 1.0 - exp(-dist * (0.18 + 0.25 * u_haze));
    col = mix(lit, water, fog);
  }
  // light shafts slanting down from the surface
  float sx = uv.x * aspect + (1.0 - uv.y) * 0.35;
  float shafts = pow(vnoise(vec2(sx * 5.0 + uSeed, t * 0.15)), 3.0) + 0.5 * pow(vnoise(vec2(sx * 13.0, t * 0.25 + 4.0)), 4.0);
  col += vec3(0.5, 0.85, 0.8) * shafts * smoothstep(0.1, 1.0, uv.y) * 0.45 * u_rays;
  // the surface: a bright rippling ceiling
  float surface = smoothstep(0.86, 1.0, uv.y);
  float ripple = caustic(vec2(uv.x * aspect * 0.5, uv.y * 3.0) + vec2(0.0, t * 0.03), t * 0.7);
  col += vec3(0.6, 0.95, 0.9) * surface * (0.4 + ripple);
  // bubbles rising with a wobble
  for (int layer = 0; layer < 2; layer++) {
    float s = layer == 0 ? 9.0 : 16.0;
    vec2 bp = vec2(uv.x * aspect, uv.y) * s;
    bp.y -= t * (layer == 0 ? 1.4 : 0.9);
    vec2 id = floor(bp);
    vec2 f = fract(bp) - 0.5;
    vec3 r = hash32(id + float(layer) * 19.0);
    if (r.z < 0.93) continue;
    f.x += sin(t * 3.0 + r.x * 20.0) * 0.12;
    float radius = mix(0.06, 0.16, r.y);
    float d = length(f - (r.xy - 0.5) * 0.4) - radius;
    float px1 = aa * s;
    float rim = smoothstep(px1 * 2.0, 0.0, abs(d)) * 0.6 + smoothstep(0.0, -radius, d) * 0.08;
    float glint = smoothstep(radius * 0.35, 0.0, length(f - (r.xy - 0.5) * 0.4 - vec2(-0.4, 0.4) * radius));
    col += vec3(0.8, 1.0, 1.0) * (rim + glint * 0.7);
  }
  // drifting particles
  vec2 pp = vec2(uv.x * aspect, uv.y) * 30.0 + vec2(t * 0.1, t * 0.05);
  vec2 pid = floor(pp);
  col += vec3(0.7, 0.9, 0.9) * step(0.9, hash12(pid)) * smoothstep(0.08, 0.0, length(fract(pp) - hash22(pid))) * 0.5;
  return vec4(logLook(col, u_exposure) + dither(px), 1.0);
}`;

const NEON_RAIN = GLSL_COMMON + GLSL_SHAPES + /* glsl */ `
const float STREET_LINE = 0.4;   // where the shopfronts meet the wet street
float box(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
// Distance to tube "letters" inside a sign: seven-segment glyphs (plus a diagonal) chosen at random, one per cell along
// the sign's long axis, upright in both vertical and horizontal signs. lp is relative to the sign centre, hs its half size.
float signLetters(vec2 lp, vec2 hs, float signId) {
  bool vert = hs.y > hs.x;
  float longH = vert ? hs.y : hs.x, shortH = vert ? hs.x : hs.y;
  float along = vert ? -lp.y : lp.x, across = vert ? lp.x : lp.y;
  float cells = max(floor(longH / shortH * 0.9), 1.0);
  float cellL = 2.0 * longH / cells;
  float ci = clamp(floor((along + longH) / cellL), 0.0, cells - 1.0);
  float inCell = (along + longH) - (ci + 0.5) * cellL;
  vec2 g = vert ? vec2(across, -inCell) : vec2(inCell, across);
  g /= vec2(min(shortH, cellL * 0.5) * 0.42, shortH * 0.62);                   // glyph box -1..1
  float bits = floor(hash12(vec2(ci, signId)) * 255.0);
  vec2 SEG_A[8] = vec2[8](vec2(-1, 1), vec2(-1, 0), vec2(-1, -1), vec2(-1, 0), vec2(1, 0), vec2(-1, -1), vec2(1, -1), vec2(-1, 1));
  vec2 SEG_B[8] = vec2[8](vec2(1, 1), vec2(1, 0), vec2(1, -1), vec2(-1, 1), vec2(1, 1), vec2(-1, 0), vec2(1, 0), vec2(1, -1));
  float d = 1e9;
  for (int k = 0; k < 8; k++) {
    float on = mod(floor(bits / exp2(float(k))), 2.0);
    if (k == 0 || k == 3) on = max(on, step(0.5, hash12(vec2(ci + 3.0, signId))));   // most glyphs get a top or a stem
    if (on > 0.5) d = min(d, sdSegment(g, SEG_A[k] * 0.8, SEG_B[k] * 0.8));
  }
  return d * shortH * 0.3;
}
// The facade: dark wall, warm windows, neon signs with glow. Returns colour; p in (aspect-x, y) units.
vec3 neonFacade(vec2 p, float aspect, float t) {
  vec3 col = vec3(0.03, 0.025, 0.04) + vec3(0.03, 0.02, 0.05) * smoothstep(1.0, STREET_LINE, p.y);
  // upper windows
  vec2 w = vec2(p.x * 16.0, (p.y - STREET_LINE) * 18.0);
  vec2 wid = floor(w), wf = fract(w);
  float pane = smoothstep(0.25, 0.3, wf.x) * smoothstep(0.75, 0.7, wf.x) * smoothstep(0.25, 0.3, wf.y) * smoothstep(0.75, 0.7, wf.y);
  float lit = step(0.78, hash12(wid + 7.0)) * step(4.0, wid.y);
  col += mix(vec3(0.9, 0.55, 0.3), vec3(0.5, 0.6, 0.9), step(0.5, hash12(wid))) * pane * lit * 0.22;
  // shopfront glow at street level
  float shop = smoothstep(0.0, 0.01, p.y - STREET_LINE) * smoothstep(0.17, 0.15, p.y - STREET_LINE);
  float bays = smoothstep(0.42, 0.4, abs(fract(p.x * 1.6) - 0.5)) * smoothstep(0.0, 0.01, abs(fract(p.x * 9.6) - 0.5) - 0.03);
  float lamp = 0.5 + 0.5 * smoothstep(0.17, 0.0, p.y - STREET_LINE);
  vec3 shopTint = mix(vec3(0.8, 0.5, 0.3), vec3(0.3, 0.55, 0.8), step(0.5, hash11(floor(p.x * 1.6))));
  col += shopTint * shop * bays * 0.1 * lamp * (0.6 + 0.4 * vnoise(vec2(p.x * 40.0, p.y * 6.0)));
  col += shopTint * 1.4 * smoothstep(0.003, 0.0, abs(p.y - STREET_LINE - 0.165)) * step(0.5, hash11(floor(p.x * 1.6) + 4.0));   // awning trim
  // neon signs
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    vec3 r = hash32(vec2(fi, 3.0 + uSeed));
    vec2 c = vec2((fi + 0.5) / 7.0 * aspect * 1.3 - aspect * 0.15, STREET_LINE + 0.22 + r.y * 0.4);
    vec2 size = r.z > 0.5 ? vec2(0.035, 0.12 + r.x * 0.06) : vec2(0.11 + r.x * 0.05, 0.03);
    vec3 hue = cosPalette(r.x + r.z * 0.3, vec3(0.6), vec3(0.5), vec3(1.0), vec3(0.0, 0.33, 0.67));
    hue = normalize(hue + 0.05) * 1.4;
    float flicker = i == 3 ? step(0.25, vnoise(vec2(t * 9.0, 1.0))) : 1.0;
    float d = box(p - c, size);
    float tube = smoothstep(0.004, 0.0, abs(d + 0.006));
    float letters = signLetters(p - c, size, fi + uSeed * 7.0);
    col = mix(col, vec3(0.012, 0.01, 0.018), smoothstep(0.002, 0.0, d) * 0.85);       // dark backing panel
    col += hue * flicker * (tube * 1.6 + smoothstep(0.0028, 0.0008, letters) * 2.0 + exp(-letters * 160.0) * 0.35
                            + exp(-max(d, 0.0) * 28.0) * 0.3);
  }
  return col;
}
vec4 generate(vec2 uv, vec2 px) {
  float aspect = uResolution.x / uResolution.y;
  float t = uTime * u_speed;
  vec2 p = vec2(uv.x * aspect, uv.y);
  vec3 col;
  if (uv.y >= STREET_LINE) col = neonFacade(p, aspect, t);
  else {
    float depth = STREET_LINE - uv.y;
    float puddle = smoothstep(0.42, 0.55, fbm(vec2(p.x * 3.0, 1.0 / (depth + 0.05)) + uSeed, 4));
    // rain ripples: expanding rings in a grid of drop sites
    vec2 rp = vec2(p.x * 9.0, 1.0 / (depth + 0.04) * 1.2);
    vec2 rid = floor(rp), rf = fract(rp) - 0.5;
    float phase = fract(t * 1.3 + hash12(rid) * 10.0);
    float ring = sin((length(rf * vec2(1.0, 2.5)) - phase * 0.5) * 60.0) * (1.0 - phase) * smoothstep(0.5, 0.0, length(rf)) * 0.004;
    float smear = (vnoise(vec2(p.x * 90.0, depth * 4.0)) - 0.5) * 0.006 * (1.0 - puddle * 0.8);
    vec2 m = vec2(p.x + smear + ring, STREET_LINE + depth * 1.4 + 0.01);
    vec3 refl = neonFacade(m, aspect, t);
    // the rough asphalt blurs reflections vertically: blend two offset taps
    refl = mix(refl, neonFacade(m + vec2(0.0, 0.04 + depth * 0.2), aspect, t), 0.5 * (1.0 - puddle));
    vec3 asphalt = vec3(0.02, 0.02, 0.025) * (0.8 + 0.4 * vnoise(p * 200.0));
    col = asphalt + refl * mix(0.35, 0.85, puddle) * smoothstep(0.0, 0.05, depth + 0.02);
  }
  // falling rain streaks, lit by the signs
  for (int layer = 0; layer < 2; layer++) {
    float s = layer == 0 ? 60.0 : 110.0;
    vec2 rp = vec2(p.x * s + p.y * s * 0.12, p.y * 3.0 + t * (layer == 0 ? 7.0 : 5.0));
    vec2 id = floor(rp), f = fract(rp);
    float streak = step(0.93, hash12(id + float(layer) * 7.0)) * smoothstep(0.1, 0.0, abs(f.x - 0.5)) * smoothstep(0.0, 0.3, f.y) * smoothstep(1.0, 0.6, f.y);
    col += vec3(0.5, 0.55, 0.7) * streak * (layer == 0 ? 0.28 : 0.15) * u_rain;
  }
  col += vec3(0.25, 0.12, 0.3) * u_haze * 0.25 * smoothstep(0.9, STREET_LINE, uv.y);
  return vec4(logLook(col, u_exposure) + dither(px), 1.0);
}`;

const TRAVEL_NIGHT = [
  {id: "citySkyline", name: "Night city skyline", category: "Travel", icon: "mdi:city-variant", glsl: CITY_SKYLINE,
    params: [EXPOSURE, HAZE, SPEED]},
  {id: "aurora", name: "Northern lights", category: "Travel", icon: "mdi:aurora", glsl: AURORA,
    params: [EXPOSURE, HAZE, num("intensity", "Intensity", 1, 0, 3), SPEED]},
  {id: "underwater", name: "Tropical underwater", category: "Travel", icon: "mdi:fishbowl-outline", glsl: UNDERWATER,
    params: [EXPOSURE, HAZE, num("caustics", "Caustics", 1, 0, 3), num("rays", "Light shafts", 1, 0, 3), SPEED]},
  {id: "neonRain", name: "Rainy neon street", category: "Travel", icon: "mdi:weather-pouring", glsl: NEON_RAIN,
    params: [EXPOSURE, HAZE, num("rain", "Rain", 1, 0, 3), SPEED]},
];

// ───────────────────────────── Motion design ─────────────────────────────

const SYNTHWAVE = GLSL_COMMON + /* glsl */ `
const float SYNTH_HORIZON = 0.38;      // horizon height in uv
const float SYNTH_CAM_HEIGHT = 0.16;   // camera height over the floor: how steeply the grid recedes
const float SYNTH_CELLS = 9.0;         // grid cells per floor unit
const float SYNTH_LINE = 0.03;         // half line width in cells
const float SYNTH_SUN_RADIUS = 0.25;   // in frame heights
// Anti-aliased grid lines in grid coordinates g (1 on a line); lines finer than a pixel fade to their average brightness.
float synthGrid(vec2 g, out float glowDist) {
  vec2 fw = max(fwidth(g), 1e-5);
  vec2 d = abs(fract(g - 0.5) - 0.5);
  vec2 w = max(vec2(SYNTH_LINE), fw);
  vec2 cov = smoothstep(w + fw * 0.5, w - fw * 0.5, d) * (SYNTH_LINE / w);
  cov = mix(cov, vec2(2.0 * SYNTH_LINE), smoothstep(0.15, 0.5, fw));
  vec2 pxd = d / fw;                          // distance to the nearest line in pixels
  glowDist = min(pxd.x, pxd.y);
  return max(cov.x, cov.y);
}
vec4 generate(vec2 uv, vec2 px) {
  float aspect = uResolution.x / uResolution.y;
  float t = uTime * u_speed;
  float pix = 1.0 / uResolution.y;
  float above = uv.y - SYNTH_HORIZON;
  // sky: deep indigo overhead, hot magenta at the horizon
  vec3 col = mix(vec3(0.95, 0.25, 0.42), vec3(0.22, 0.05, 0.32), smoothstep(0.0, 0.32, above));
  col = mix(col, vec3(0.03, 0.01, 0.08), smoothstep(0.25, 0.62, above));
  vec2 sp = vec2(uv.x * aspect, uv.y) * 70.0;
  vec2 sid = floor(sp);
  float star = step(0.97, hash12(sid + uSeed)) * smoothstep(0.22, 0.0, length(fract(sp) - 0.5 - (hash22(sid) - 0.5) * 0.5));
  col += star * smoothstep(0.15, 0.45, above) * (0.6 + 0.4 * sin(uTime * 2.0 + hash12(sid) * 50.0));
  // the striped sun, sinking behind the mountains
  vec2 s = vec2((uv.x - 0.5) * aspect, uv.y - SYNTH_HORIZON - 0.15);
  float sd = length(s) - SYNTH_SUN_RADIUS;
  float sy = s.y / SYNTH_SUN_RADIUS;                                   // -1 bottom .. 1 top
  float stripe = fract(sy * 6.0 - t * 0.35);
  float gap = clamp((0.25 - sy) * 0.32, 0.0, 0.55);                    // gaps widen towards the bottom
  float stripeW = 6.0 * pix / SYNTH_SUN_RADIUS;
  float cut = smoothstep(gap - stripeW, gap + stripeW, stripe) * step(0.0, gap - 0.001) + step(gap, 0.001);
  vec3 sunCol = mix(u_sunBottom, u_sunTop, smoothstep(-0.9, 0.8, sy));
  float disc = fill(sd, pix) * mix(1.0, cut, step(sy, 0.25));
  col = mix(col, sunCol * 1.15, disc);
  col += mix(u_sunBottom, u_sunTop, 0.4) * exp(-max(sd, 0.0) * 7.0) * 0.45 * u_glow;
  // mountains on either side, a magenta rim along their crests
  float mx = uv.x * aspect + uSeed * 4.0;
  float side = smoothstep(0.12, 0.55, abs(uv.x - 0.5) * aspect / (aspect * 0.5));
  float ridge = SYNTH_HORIZON + (0.02 + 0.2 * ridged(vec2(mx * 2.2, 3.0), 4)) * side;
  float mountain = fill(uv.y - ridge, pix);
  vec3 rock = mix(vec3(0.07, 0.02, 0.14), vec3(0.22, 0.05, 0.3), smoothstep(SYNTH_HORIZON, ridge, uv.y));
  rock += u_gridColor * smoothstep(3.0 * pix, 0.0, ridge - uv.y) * 0.9;
  col = mix(col, rock, mountain * step(SYNTH_HORIZON, uv.y));
  // the floor grid, scrolling towards the camera
  float depth = max(SYNTH_HORIZON - uv.y, 1e-4);
  float z = SYNTH_CAM_HEIGHT / depth;
  vec2 g = vec2((uv.x - 0.5) * aspect * z, z + t * 0.25) * SYNTH_CELLS;
  float glowDist;
  float line = synthGrid(g, glowDist);
  float fade = exp(-z * 0.25);
  vec3 floorCol = vec3(0.04, 0.0, 0.08) + u_gridColor * (line * 1.6 + exp(-glowDist / (uResolution.y * 0.004)) * 0.25 * u_glow) * fade;
  floorCol += sunCol * exp(-abs(uv.x - 0.5) * aspect * 7.0) * smoothstep(0.25, 0.0, depth) * 0.25;   // sun reflection
  floorCol = mix(floorCol, vec3(0.95, 0.3, 0.5), exp(-depth * 60.0) * 0.6 * u_glow);                // horizon haze
  col = mix(floorCol, col, step(SYNTH_HORIZON, uv.y));
  col *= 1.0 - 0.35 * pow(length(uv - 0.5) * 1.2, 2.0);                                              // vignette
  return vec4(softClip(col * 1.3) + dither(px), 1.0);
}`;

const LIQUID_GRADIENT = GLSL_COMMON + GLSL_OKLAB + /* glsl */ `
const int LIQUID_BLOBS = 6;
vec4 generate(vec2 uv, vec2 px) {
  float aspect = uResolution.x / uResolution.y;
  float t = uTime * u_speed * 0.6;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  // a slow liquid domain warp
  vec2 w = vec2(fbm(p * 1.3 + vec2(t * 0.11, uSeed), 4), fbm(p * 1.3 + vec2(7.3, -t * 0.09), 4)) - 0.5;
  p += w * 0.55 * u_warp;
  vec3 colors[4] = vec3[4](u_color1, u_color2, u_color3, u_color4);
  vec3 lab = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < LIQUID_BLOBS; i++) {
    float fi = float(i) + uSeed * 3.0;
    vec2 c = vec2(sin(t * (0.21 + 0.05 * fi) + fi * 2.1) * 0.5 * aspect, cos(t * (0.17 + 0.04 * fi) + fi * 1.3) * 0.42);
    vec2 d = p - c;
    float wgt = pow(1.0 / (dot(d, d) + 0.03), 1.6);          // Shepard weights: soft, overlapping colour fields
    lab += wgt * toOklab(colors[i % 4]);
    total += wgt;
  }
  vec3 col = fromOklab(lab / total);
  // soft sheen along the warp ridges, like light on silk
  col += 0.035 * smoothstep(0.25, 0.0, abs(w.x + w.y)) * u_warp;
  float grain = (hash12(px + fract(uTime * 7.31) * 113.0) - 0.5) * 0.06 * u_grain;
  return vec4(clamp(col + grain + dither(px), 0.0, 1.0), 1.0);
}`;

const BOKEH = GLSL_COMMON + /* glsl */ `
const int BOKEH_LAYERS = 3;
vec4 generate(vec2 uv, vec2 px) {
  float aspect = uResolution.x / uResolution.y;
  float t = uTime * u_speed;
  vec3 light = vec3(0.0);
  for (int layer = 0; layer < BOKEH_LAYERS; layer++) {
    float k = float(layer) / float(BOKEH_LAYERS - 1);                 // 0 near (big, soft) .. 1 far (small, crisp)
    float scale = mix(2.6, 8.0, k) / u_size;
    vec2 p = vec2(uv.x * aspect, uv.y) * scale + vec2(t * 0.06, -t * 0.1) * mix(0.6, 1.4, k) * scale * 0.3;
    p += float(layer) * 17.3 + uSeed * 5.0;
    vec2 id = floor(p), f = fract(p) - 0.5;
    vec3 r = hash32(id + float(layer) * 31.0);
    if (r.z > 0.45 * u_density) continue;
    float radius = mix(0.2, 0.34, r.x);
    vec2 q = f - (hash22(id + 9.0) - 0.5) * (0.9 - 2.0 * radius);   // jitter, kept inside the cell
    // a six-blade aperture rounded towards a circle
    float ang = atan(q.y, q.x) + r.y * 6.0;
    float hex = cos(PI / 6.0) / cos(mod(ang, PI / 3.0) - PI / 6.0);
    float d = length(q) * mix(1.0, hex, 0.3) - radius;
    float soft = radius * mix(0.22, 0.06, k) + scale / uResolution.y;
    float disc = smoothstep(soft, -soft, d);
    float rim = smoothstep(soft * 2.5, 0.0, abs(d + soft * 1.2)) * 0.45;   // brighter edge, like real out-of-focus highlights
    float twinkle = 0.7 + 0.3 * sin(uTime * (0.5 + r.y) + r.x * 40.0);
    vec3 tint = mix(u_colorA, u_colorB, hash12(id + 7.0));
    light += tint * (disc * 0.5 + rim * disc) * twinkle * mix(1.0, 0.55, k) * mix(0.5, 1.0, r.y);
  }
  light *= u_opacity;
  light = 1.0 - exp(-light * 1.4);                    // overlapping discs saturate softly, never clip
  float alpha = clamp(max(light.r, max(light.g, light.b)), 0.0, 1.0);
  return vec4(light, alpha);
}`;

const HYPERSPACE = GLSL_COMMON + /* glsl */ `
const int WARP_LAYERS = 3;
const float WARP_RINGS = 3.0;   // streak cells per unit of log radius
// Noise around the tunnel that wraps seamlessly at the angle seam: u in 0..1 around, v along.
float wrapNoise(float u, float v, float around) {
  return mix(fbm(vec2(u * around, v), 5), fbm(vec2((u - 1.0) * around, v), 5), u);
}
vec4 generate(vec2 uv, vec2 px) {
  float aspect = uResolution.x / uResolution.y;
  float t = uTime * u_speed;
  float pix = 1.0 / uResolution.y;
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float r = length(p) + 1e-5, a = atan(p.y, p.x);
  float around = a / TAU + 0.5;
  // swirling nebula walls
  float tunnel = 0.12 / r;
  float neb = wrapNoise(around, tunnel * 1.5 - t * 1.2, 7.0);
  float neb2 = wrapNoise(fract(around + 0.3), tunnel * 3.0 - t * 2.0 + 4.0, 13.0);
  vec3 col = mix(vec3(0.02, 0.03, 0.1), u_nebula, smoothstep(0.35, 0.8, neb) * 0.8) * smoothstep(0.02, 0.35, r);
  col += u_nebula * 0.6 * pow(neb2, 3.0) * smoothstep(0.05, 0.5, r);
  // star streaks in log-polar cells: constant speed in log radius reads as accelerating past the camera
  for (int layer = 0; layer < WARP_LAYERS; layer++) {
    float fl = float(layer);
    float spokes = floor(70.0 + fl * 41.0);
    float u = around * spokes + fl * 0.37;
    float v = log(r) * WARP_RINGS - t * (1.6 + fl * 0.5) + fl * 0.29;
    vec2 id = vec2(mod(floor(u), spokes), floor(v));
    vec2 f = fract(vec2(u, v));
    vec3 h = hash32(id + fl * 13.0 + uSeed);
    if (h.z < 0.45) continue;
    float across = (f.x - (0.25 + 0.5 * h.x)) * TAU / spokes * r;        // frame heights from the streak axis
    float head = 0.35 + 0.6 * fract(h.x * 7.13);
    float len = min(u_streaks * (0.25 + 0.6 * h.y), head);                // one cell per lookup: a streak must fit its cell
    float along = f.y - head;
    float pxAlong = WARP_RINGS * pix / r;                                  // one pixel in cell units along the streak
    float body = smoothstep(-len, 0.0, along) * smoothstep(pxAlong, -pxAlong, along);
    float width = pix * (0.7 + 2.5 * r * h.y);
    float lineCov = smoothstep(width + pix, max(width - pix, 0.0), abs(across)) * min(width / pix, 1.0);
    vec3 tint = mix(u_tint, vec3(1.0), h.y * 0.6);
    col += tint * lineCov * body * body * smoothstep(0.03, 0.4, r) * 1.6;
  }
  // the bright core we are flying into
  col += mix(u_tint, vec3(1.0), 0.6) * (exp(-r * 14.0) * 1.3 + exp(-r * 4.0) * 0.25);
  col *= 1.0 - 0.3 * smoothstep(0.4, 0.9, r);
  return vec4(softClip(col * 1.2) + dither(px), 1.0);
}`;

const KALEIDOSCOPE = GLSL_COMMON + /* glsl */ `
const float KALEIDO_BAND = 0.19;   // ring width in frame heights
const float KALEIDO_FLOW = 0.05;   // rings drift outward this many frame heights per second
vec4 generate(vec2 uv, vec2 px) {
  float aspect = uResolution.x / uResolution.y;
  float t = uTime * u_speed;
  float pix = 1.0 / uResolution.y;
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float r = length(p) + 1e-5;
  float segments = max(floor(u_segments + 0.5), 1.0);    // whole mirror segments; 0 would divide by zero
  float seg = TAU / segments;
  // concentric rings flowing outward; neighbours counter-rotate
  float flow = r - t * KALEIDO_FLOW;
  float k = floor(flow / KALEIDO_BAND);
  float v = (fract(flow / KALEIDO_BAND) - 0.5) * KALEIDO_BAND;   // radial offset from the ring's centre line
  float rc = max(r - v, 1e-3);                                     // the ring's centre radius
  float parity = mod(k, 2.0);
  float a = atan(p.y, p.x) + t * 0.12 * (parity * 2.0 - 1.0) + k * 0.7;
  a = mod(a, seg);
  if (u_mirror > 0.5) a = abs(a - seg * 0.5); else a -= seg * 0.5;   // a = 0 on the segment's mid line
  float du = a * rc;                                               // arc distance from the mid line
  float halfArc = seg * 0.5 * rc;
  vec3 hue = cosPalette(k * 0.11 + u_hue - t * 0.02, vec3(0.55, 0.45, 0.6), vec3(0.45, 0.4, 0.4), vec3(1.0), vec3(0.0, 0.25, 0.55));
  vec3 hue2 = cosPalette(k * 0.11 + u_hue + 0.35 - t * 0.02, vec3(0.55, 0.45, 0.6), vec3(0.45, 0.4, 0.4), vec3(1.0), vec3(0.0, 0.25, 0.55));
  float fadeIn = smoothstep(0.0, 0.08, r);
  vec3 col = mix(vec3(0.03, 0.02, 0.07), hue * 0.12, 0.6);
  // a diamond petal in each segment, a small jewel between petals
  float w = min(halfArc * 0.92, KALEIDO_BAND * 1.4), h = KALEIDO_BAND * 0.46;
  float diamond = (abs(du) / w + abs(v) / h - 1.0) * min(w, h) * 0.7;
  float petal = fill(diamond, pix);
  vec3 petalCol = mix(hue, hue2, smoothstep(-h, h, v)) * (0.6 + 0.6 * smoothstep(0.0, -min(w, h) * 0.5, diamond));
  col = mix(col, petalCol, petal);
  col += hue * fill(abs(diamond) - pix * 1.2, pix) * 0.9;                        // bright outline
  col += hue2 * exp(-max(diamond, 0.0) / (KALEIDO_BAND * 0.08)) * 0.15;          // glow
  float inner = (abs(du) / (w * 0.45) + abs(v) / (h * 0.45) - 1.0) * min(w, h) * 0.3;
  col = mix(col, mix(vec3(1.0), hue2, 0.4), fill(inner, pix) * 0.85);
  float jewel = length(vec2(abs(du) - halfArc, v)) - KALEIDO_BAND * 0.11;
  col = mix(col, hue2 * 1.2, fill(jewel, pix));
  col += vec3(1.0) * fill(abs(jewel) - pix, pix) * 0.5;
  col += hue * fill(abs(v) - KALEIDO_BAND * 0.5 + pix, pix) * 0.4;               // ring boundaries
  col *= fadeIn * (1.0 - 0.45 * smoothstep(0.3, 0.95, r));
  col += mix(hue, vec3(1.0), 0.5) * exp(-r * 22.0) * 0.8;                        // the bright eye in the middle
  return vec4(softClip(col * 1.2) + dither(px), 1.0);
}`;

const PARTICLE_SWIRL = GLSL_COMMON + /* glsl */ `
const int SWIRL_PARTICLES = 220;
const float SWIRL_OUTER = 0.5;     // spawn radius in frame heights
const float SWIRL_INNER = 0.025;   // where particles vanish into the core
const float SWIRL_SPIN = 0.09;     // angular speed scale: omega = SWIRL_SPIN / (r + SWIRL_SOFT)
const float SWIRL_SOFT = 0.04;
const float SWIRL_TRAIL = 0.6;     // trail length in seconds of travel, at trails = 1
// Particles fall inward on spirals: radius shrinks linearly over a life, and the angle is the exact integral of
// omega(r), so the speed up near the centre is smooth for any time. Each trail follows its particle's real path.
vec4 generate(vec2 uv, vec2 px) {
  float aspect = uResolution.x / uResolution.y;
  float t = uTime * u_speed;
  float pix = 1.0 / uResolution.y;
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float r = length(p) + 1e-6, a = atan(p.y, p.x);
  float span = SWIRL_OUTER - SWIRL_INNER;
  vec3 light = vec3(0.0);
  for (int i = 0; i < SWIRL_PARTICLES; i++) {
    vec3 h = hash32(vec2(float(i), uSeed + 1.0));
    if (h.z > u_density) continue;
    float rate = 0.05 + 0.06 * h.y;                                    // lives per second
    float life = fract(h.x + t * rate);
    float ri = SWIRL_OUTER - span * life;
    float speed = span * rate;                                         // inward speed, frame heights per second
    float spin = SWIRL_SPIN * (0.8 + 0.4 * fract(h.x * 13.7));
    float theta = h.z * 977.0 + spin / speed * log((SWIRL_OUTER + SWIRL_SOFT) / (ri + SWIRL_SOFT)) + float(i) * 2.4;
    float omega = spin / (ri + SWIRL_SOFT);
    float da = mod(a - theta + PI, TAU) - PI;                          // + ahead of the particle, - behind it
    float trailAng = omega * SWIRL_TRAIL * u_trails;
    float d, fade;
    if (da < 0.0 && -da < trailAng) {
      float back = -da / omega;                                        // seconds ago
      d = abs(r - (ri + back * speed));
      fade = 1.0 + da / trailAng;
    } else {
      d = length(p - ri * vec2(cos(theta), sin(theta)));
      fade = 1.0;
    }
    float size = pix * 1.1 + 0.0035 * h.y;
    float alive = smoothstep(0.0, 0.12, life) * smoothstep(1.0, 0.8, life);
    vec3 tint = mix(u_colorInner, u_colorOuter, smoothstep(0.06, 0.4, ri));
    light += tint * (exp(-d * d / (size * size)) * 1.6 + exp(-d / (size * 4.0)) * 0.4) * fade * fade * alive;
  }
  light += mix(u_colorInner, vec3(1.0), 0.5) * (exp(-r * 30.0) * 0.9 + exp(-r * 7.0) * 0.15) * u_core;   // the glowing heart
  light = 1.0 - exp(-light * 1.2);
  float alpha = clamp(max(light.r, max(light.g, light.b)), 0.0, 1.0);
  return vec4(light, alpha);
}`;

const MOTION = [
  {id: "synthwave", name: "Synthwave grid", category: "Motion", icon: "mdi:grid", glsl: SYNTHWAVE,
    params: [color("gridColor", "Grid", [1, 0.22, 0.85]), color("sunTop", "Sun top", [1, 0.86, 0.32]),
      color("sunBottom", "Sun bottom", [1, 0.18, 0.55]), num("glow", "Glow", 1, 0, 3), SPEED]},
  {id: "liquidGradient", name: "Liquid gradient", category: "Motion", icon: "mdi:gradient-horizontal", glsl: LIQUID_GRADIENT,
    params: [color("color1", "Colour 1", [0.98, 0.36, 0.55]), color("color2", "Colour 2", [0.33, 0.28, 0.95]),
      color("color3", "Colour 3", [0.1, 0.78, 0.92]), color("color4", "Colour 4", [1, 0.7, 0.35]),
      num("warp", "Warp", 1, 0, 3), num("grain", "Grain", 0.4, 0, 2), SPEED]},
  {id: "bokeh", name: "Bokeh lights", category: "Motion", icon: "mdi:blur", glsl: BOKEH,
    params: [color("colorA", "Colour A", [1, 0.74, 0.4]), color("colorB", "Colour B", [1, 0.45, 0.62]),
      num("density", "Density", 1, 0, 2.2), num("size", "Size", 1, 0.2, 3), num("opacity", "Opacity", 1, 0, 2), SPEED]},
  {id: "hyperspace", name: "Hyperspace", category: "Motion", icon: "mdi:star-shooting", glsl: HYPERSPACE,
    params: [color("tint", "Stars", [0.6, 0.78, 1]), color("nebula", "Nebula", [0.42, 0.18, 0.8]),
      num("streaks", "Streak length", 1, 0, 2), SPEED]},
  {id: "kaleidoscope", name: "Kaleidoscope", category: "Motion", icon: "mdi:hexagon-multiple-outline", glsl: KALEIDOSCOPE,
    params: [num("segments", "Segments", 8, 1, 24, 1), bool("mirror", "Mirror", true), num("hue", "Hue shift", 0, 0, 1), SPEED]},
  {id: "particleSwirl", name: "Particle swirl", category: "Motion", icon: "mdi:creation", glsl: PARTICLE_SWIRL,
    params: [color("colorInner", "Inner", [1, 0.78, 0.45]), color("colorOuter", "Outer", [0.35, 0.55, 1]),
      num("density", "Density", 1, 0, 1), num("trails", "Trails", 1, 0, 4),
      num("core", "Core glow", 1, 0, 3), SPEED]},
];

// ───────────────────────────── Green screen ─────────────────────────────

// Shared: the chroma-key backdrop, pure green (no red or blue) with the gentle falloff of a real lit screen.
const GLSL_GREEN_SCREEN = /* glsl */ `
vec3 greenScreen(vec2 uv) {
  float g = u_green * (1.0 - 0.1 * pow(length((uv - vec2(0.5, 0.55)) * vec2(1.2, 1.0)), 2.0)) + 0.02 * (fbm(uv * 3.0 + uSeed, 3) - 0.5);
  return vec3(0.0, g, 0.0);
}
`;

const PENGUIN = GLSL_COMMON + GLSL_SHAPES + GLSL_GREEN_SCREEN + /* glsl */ `
const float PENGUIN_HEIGHT = 0.86;   // the character's height in frame heights
const float BEATS_PER_SECOND = 1.9;  // dance tempo at speed 1 (114 bpm)
const vec3 NAVY = vec3(0.07, 0.09, 0.16);
const vec3 BELLY = vec3(0.96, 0.95, 0.92);
const vec3 BEAK = vec3(1.0, 0.58, 0.12);
// "over" for straight (not premultiplied) colours.
void layer(inout vec3 col, vec3 c, float cov) { col = mix(col, c, cov); }
// A flipper: an ellipse hinged at the shoulder s, swung to angle ang (0 = hanging down).
float flipper(vec2 q, vec2 s, float ang) {
  vec2 l = rot2(-ang) * (q - s);
  return sdEllipse(l - vec2(0.0, -0.13), vec2(0.06, 0.15));
}
vec4 generate(vec2 uv, vec2 px) {
  float aspect = uResolution.x / uResolution.y;
  float pix = 1.0 / (uResolution.y * PENGUIN_HEIGHT);
  float t = uTime * u_speed;
  float beat = t * BEATS_PER_SECOND;
  vec3 col = greenScreen(uv);
  // character space: feet at the origin, one unit tall
  vec2 q = vec2((uv.x - 0.5) * aspect, uv.y - 0.06) / PENGUIN_HEIGHT;
  float hop = abs(sin(beat * PI));                          // 0 on the beat (feet down), 1 mid-air
  float squash = 1.0 - 0.06 * pow(1.0 - hop, 4.0);
  q.y -= 0.03 * hop;
  q = rot2(-0.09 * sin(beat * PI)) * (q - vec2(0.0, 0.05)) + vec2(0.0, 0.05);   // sway around the feet
  q.y /= squash; q.x *= mix(1.0, 1.0 / squash, 0.6);
  // feet tap in turn
  float tapL = max(sin(beat * PI), 0.0) * 0.035, tapR = max(-sin(beat * PI), 0.0) * 0.035;
  float footL = sdEllipse(rot2(0.2) * (q - vec2(-0.11, 0.035 + tapL)), vec2(0.1, 0.035));
  float footR = sdEllipse(rot2(-0.2) * (q - vec2(0.11, 0.035 + tapR)), vec2(0.1, 0.035));
  float feet = min(footL, footR);
  // flippers: one waves overhead, the other flaps with the beat
  float waveAng = u_wave > 0.5 ? 2.35 + 0.38 * sin(t * 7.0) : 0.35 + 0.12 * sin(beat * PI * 2.0);
  float flipL = flipper(q, vec2(0.2, 0.58), waveAng);
  float flipR = flipper(q, vec2(-0.21, 0.55), -0.38 - 0.16 * sin(beat * PI * 2.0));
  float flips = min(flipL, flipR);
  // body and head (the head bobs a little behind the beat)
  vec2 headC = vec2(0.012 * sin(beat * PI + 0.8), 0.78);
  vec2 hq = rot2(0.08 * sin(beat * PI + 0.6)) * (q - headC);
  float body = smin(sdEllipse(q - vec2(0.0, 0.4), vec2(0.27, 0.34)), length(hq) - 0.205, 0.09);
  float silhouette = min(min(body, flips), feet);
  // layers, back to front
  vec3 flipCol = NAVY + vec3(0.05, 0.06, 0.1) * smoothstep(0.0, 0.3, q.y - 0.3);
  layer(col, flipCol, fill(flips, pix));
  layer(col, BEAK * mix(0.8, 1.0, smoothstep(0.0, 0.06, q.y)), fill(feet, pix));
  vec2 n = q - vec2(-0.12, 0.65);
  vec3 bodyCol = NAVY + vec3(0.1, 0.13, 0.22) * smoothstep(-0.06, 0.0, body) * smoothstep(0.0, 0.5, -n.x + n.y * 0.4);   // rim light
  bodyCol += vec3(0.05, 0.06, 0.1) * smoothstep(0.7, 0.0, length(n));
  layer(col, bodyCol, fill(body, pix));
  float belly = max(sdEllipse(q - vec2(0.0, 0.36), vec2(0.2, 0.27)), body + 0.02);
  layer(col, BELLY * mix(0.8, 1.0, smoothstep(0.0, -0.06, belly)) * mix(0.9, 1.0, smoothstep(0.1, 0.4, q.y)), fill(belly, pix));
  // face patch, eyes, beak and blush, all riding with the head
  float face = smin(length(hq - vec2(-0.07, 0.02)) - 0.095, length(hq - vec2(0.07, 0.02)) - 0.095, 0.05);
  face = smin(face, sdEllipse(hq - vec2(0.0, -0.06), vec2(0.12, 0.07)), 0.04);
  layer(col, BELLY * mix(0.85, 1.0, smoothstep(0.0, -0.04, face)), fill(face, pix));
  float blink = smoothstep(0.93, 0.95, fract(t / 3.3 + 0.2)) * smoothstep(0.99, 0.97, fract(t / 3.3 + 0.2));
  vec2 look = vec2(0.012 * sin(t * 0.9), -0.004);
  for (int e = 0; e < 2; e++) {
    vec2 ec = vec2(e == 0 ? -0.068 : 0.068, 0.035);
    vec2 eq = hq - ec;
    float open = 1.0 - 0.92 * blink;
    float eye = sdEllipse(eq, vec2(0.046, 0.052 * open));
    layer(col, vec3(1.0), fill(eye, pix));
    float pupil = max(length((eq - look) * vec2(1.0, 1.0 / open)) - 0.029, eye);
    layer(col, vec3(0.03, 0.03, 0.06), fill(pupil, pix));
    layer(col, vec3(1.0), fill(length(eq - look - vec2(-0.01, 0.014)) - 0.009, pix) * (1.0 - blink));
    float lid = abs(sdEllipse(eq, vec2(0.046, 0.052))) - 0.006;                    // outline ring of the eye
    layer(col, NAVY, fill(max(lid, eq.y), pix) * blink);                               // closed: a happy arc
  }
  layer(col, vec3(1.0, 0.45, 0.55), fill(length(hq - vec2(-0.125, -0.05)) - 0.032, pix * 8.0) * 0.55);
  layer(col, vec3(1.0, 0.45, 0.55), fill(length(hq - vec2(0.125, -0.05)) - 0.032, pix * 8.0) * 0.55);
  float beak = sdEllipse(hq - vec2(0.0, -0.045), vec2(0.06, 0.03));
  layer(col, BEAK * mix(0.85, 1.12, smoothstep(-0.06, -0.02, hq.y)), fill(beak, pix));
  layer(col, vec3(0.6, 0.22, 0.05), fill(max(abs(hq.y + 0.05 + 0.15 * hq.x * hq.x) - 0.004, beak + 0.008), pix));
  // a striped scarf with a tail that swings after the dance
  float neckY = 0.6 + 0.04 * q.x * q.x;
  float band = max(abs(q.y - neckY) - 0.04, body - 0.018);
  vec2 tailA = vec2(0.1, 0.58), tailB = tailA + vec2(0.07 + 0.05 * sin(beat * PI - 1.2), -0.2);
  float tail = sdSegment(q, tailA, tailB) - 0.038;
  float scarf = min(band, tail);
  float stripes = step(0.5, fract((q.x - q.y * 0.6) * 14.0));
  vec3 scarfCol = mix(u_scarf, u_scarf * 0.55 + 0.4, stripes * 0.35) * mix(0.75, 1.05, smoothstep(-0.03, 0.03, q.y - neckY + 0.02));
  layer(col, scarfCol, fill(scarf, pix));
  silhouette = min(silhouette, scarf);
  // green spill: the screen's bounce light creeping onto the edges, as on a real shoot
  float spill = smoothstep(-0.03, 0.0, silhouette) * fill(silhouette, pix) * u_spill;
  col = max(col + spill * vec3(-0.04, 0.16, -0.04) * u_green, 0.0);
  return vec4(col + dither(px), 1.0);
}`;

/**
 * Pure function. GLSL for the convex polyhedron of a round brilliant cut: a const array of planes vec4(normal, distance),
 * built here so the shader does no trigonometry per pixel. Facet angles are elevations of the plane normals.
 *
 * @returns {{source: string, count: number}}
 *
 * @example gemPlanesGlsl().count // 41 (table, 8 crown mains, 8 stars, 16 girdle, 8 pavilion mains)
 */
function gemPlanesGlsl() {
  const DEG = Math.PI / 180;
  const facet = (azimuth, elevation, distance) =>
    [Math.cos(elevation) * Math.cos(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.sin(azimuth), distance];
  const ring = (count, offset, elevation, distance) =>
    Array.from({length: count}, (_, i) => facet((i + offset) * 2 * Math.PI / count, elevation * DEG, distance));
  const planes = [
    [0, 1, 0, 0.38],               // table
    ...ring(8, 0, 42, 0.78),       // crown mains
    ...ring(8, 0.5, 62, 0.63),     // star facets around the table
    ...ring(16, 0.5, 0, 1.0),      // girdle
    ...ring(8, 0, -47, 0.7),       // pavilion mains, meeting in the culet
  ];
  const literal = planes.map(p => `vec4(${p.map(x => x.toFixed(6)).join(", ")})`).join(",\n  ");
  return {count: planes.length, source: `const int GEM_PLANES = ${planes.length};\nconst vec4 GEM_PLANE[${planes.length}] = vec4[${planes.length}](\n  ${literal});\n`};
}

const GEM = GLSL_COMMON + GLSL_GREEN_SCREEN + gemPlanesGlsl().source + /* glsl */ `
const float GEM_IOR = 2.0;          // between sapphire (1.77) and diamond (2.42): lively total internal reflection
const float GEM_DISPERSION = 0.045; // IOR spread between red and blue: the rainbow "fire"
const float GEM_ABSORB = 0.7;       // tint strength per unit of path inside the stone
const int GEM_BOUNCES = 4;
const float GEM_SCALE = 0.42;       // gem radius in frame heights
// Ray against the convex polyhedron: entry distance (or -1) and the entry facet's normal.
float gemEnter(vec3 ro, vec3 rd, out vec3 normal) {
  float tNear = -1e9, tFar = 1e9;
  normal = vec3(0.0, 1.0, 0.0);
  for (int i = 0; i < GEM_PLANES; i++) {
    vec4 pl = GEM_PLANE[i];
    float dn = dot(rd, pl.xyz), dist = pl.w - dot(ro, pl.xyz);
    if (abs(dn) < 1e-6) { if (dist < 0.0) return -1.0; continue; }
    float tt = dist / dn;
    if (dn < 0.0) { if (tt > tNear) { tNear = tt; normal = pl.xyz; } }
    else tFar = min(tFar, tt);
  }
  return (tNear < tFar && tNear > 0.0) ? tNear : -1.0;
}
// From inside the gem: distance to the wall along rd and that facet's (outward) normal.
float gemExit(vec3 ro, vec3 rd, out vec3 normal) {
  float tFar = 1e9;
  normal = vec3(0.0, 1.0, 0.0);
  for (int i = 0; i < GEM_PLANES; i++) {
    vec4 pl = GEM_PLANE[i];
    float dn = dot(rd, pl.xyz);
    if (dn <= 1e-6) continue;
    float tt = (pl.w - dot(ro, pl.xyz)) / dn;
    if (tt < tFar) { tFar = tt; normal = pl.xyz; }
  }
  return tFar;
}
// A photo studio: dark floor, grey sweep, softboxes and a strip light, and the green screen's glow from behind.
vec3 studio(vec3 d) {
  vec3 c = mix(vec3(0.03), vec3(0.55, 0.57, 0.62), smoothstep(-0.4, 0.9, d.y));
  c += vec3(2.5) * smoothstep(0.02, 0.0, abs(d.x - 0.35)) * smoothstep(0.0, 0.5, d.y);
  c += vec3(5.0, 4.8, 4.5) * smoothstep(0.93, 0.95, dot(d, normalize(vec3(-0.6, 0.7, -0.5))));
  c += vec3(3.0, 3.2, 3.6) * smoothstep(0.96, 0.975, dot(d, normalize(vec3(0.75, 0.35, -0.4))));
  c += vec3(2.2) * smoothstep(0.035, 0.0, abs(d.y - 0.25)) * smoothstep(-0.2, 0.4, -d.z);
  c += vec3(1.4, 1.2, 1.0) * smoothstep(0.9, 0.97, dot(d, normalize(vec3(0.2, -0.1, -1.0))));
  c += vec3(0.0, 0.35, 0.0) * u_green * smoothstep(0.2, 0.9, d.z);
  return c;
}
vec3 studioRefract(vec3 i, vec3 n, float eta, vec3 fallback) {
  vec3 r = refract(i, n, eta);
  return dot(r, r) > 0.0 ? studio(r) : fallback;
}
// One camera ray: the gem's colour, or the green screen behind it.
vec3 gemSample(vec2 uv, mat3 toGem, vec3 bg) {
  float aspect = uResolution.x / uResolution.y;
  vec3 ro = toGem * vec3(0.0, 0.0, -4.5);
  vec3 rd = toGem * normalize(vec3((uv.x - 0.5) * aspect, uv.y - 0.56, 4.5 * GEM_SCALE * 2.0 / 2.1));   // 0.56: the shallow crown sits above centre
  vec3 n;
  float tHit = gemEnter(ro, rd, n);
  if (tHit < 0.0) return bg;
  vec3 pos = ro + rd * tHit;
  float cosi = max(dot(-rd, n), 0.0);
  float f0 = pow((GEM_IOR - 1.0) / (GEM_IOR + 1.0), 2.0);
  float fres = f0 + (1.0 - f0) * pow(1.0 - cosi, 5.0);
  vec3 col = studio(reflect(rd, n)) * fres;
  vec3 dir = refract(rd, n, 1.0 / GEM_IOR);
  vec3 through = vec3(1.0 - fres);
  for (int b = 0; b < GEM_BOUNCES; b++) {
    vec3 nx;
    float len = gemExit(pos, dir, nx);
    pos += dir * len;
    through *= exp(-(1.0 - u_color) * len * GEM_ABSORB);
    vec3 out1 = refract(dir, -nx, GEM_IOR);
    if (dot(out1, out1) > 0.0) {
      float c = max(dot(dir, nx), 0.0);
      float fr = f0 + (1.0 - f0) * pow(1.0 - c, 5.0);
      vec3 fire = vec3(studioRefract(dir, -nx, GEM_IOR - GEM_DISPERSION, vec3(0.0)).r, studio(out1).g,
                       studioRefract(dir, -nx, GEM_IOR + GEM_DISPERSION, vec3(0.0)).b);
      col += through * (1.0 - fr) * fire;
      through *= fr;
    }
    dir = reflect(dir, -nx);
  }
  col += through * studio(dir) * u_color * 0.5;   // light still trapped after the last bounce
  return col;
}
vec4 generate(vec2 uv, vec2 px) {
  float t = uTime * u_speed;
  float spin = t * 0.7;
  float tilt = 0.32 + 0.08 * sin(t * 0.6);
  mat3 yaw = mat3(cos(spin), 0.0, -sin(spin), 0.0, 1.0, 0.0, sin(spin), 0.0, cos(spin));
  mat3 pitch = mat3(1.0, 0.0, 0.0, 0.0, cos(tilt), sin(tilt), 0.0, -sin(tilt), cos(tilt));
  mat3 toGem = yaw * pitch;
  vec2 bob = vec2(0.0, 0.025 * sin(t * 1.3));
  vec3 bg = greenScreen(uv);
  // 2x2 rotated-grid supersampling: facet edges and the silhouette stay smooth
  vec2 pix = 1.0 / uResolution;
  vec3 col = vec3(0.0);
  col += gemSample(uv - bob + pix * vec2(0.125, 0.375), toGem, bg);
  col += gemSample(uv - bob + pix * vec2(-0.375, 0.125), toGem, bg);
  col += gemSample(uv - bob + pix * vec2(0.375, -0.125), toGem, bg);
  col += gemSample(uv - bob + pix * vec2(-0.125, -0.375), toGem, bg);
  col = col * 0.25;
  vec3 tone = softClip(col * 1.1);
  vec3 isBg = step(abs(col - bg), vec3(1e-6));                      // keep the backdrop exactly the chroma green
  return vec4(mix(tone, bg, isBg.x * isBg.y * isBg.z) + dither(px), 1.0);
}`;

const GREEN = [
  {id: "penguinGreen", name: "Dancing penguin (green screen)", category: "Green screen", icon: "mdi:penguin", glsl: PENGUIN,
    params: [color("scarf", "Scarf", [0.9, 0.16, 0.22]), bool("wave", "Wave", true), num("spill", "Green spill", 1, 0, 3),
      num("green", "Screen green", 0.8, 0.5, 1), SPEED]},
  {id: "gemGreen", name: "Spinning gem (green screen)", category: "Green screen", icon: "mdi:diamond-stone", glsl: GEM,
    params: [color("color", "Gem colour", [0.35, 0.55, 1]), num("green", "Screen green", 0.8, 0.5, 1), SPEED]},
];

// ───────────────────────────── Utility ─────────────────────────────

const COLOR_BARS = GLSL_COMMON + /* glsl */ `
// HD colour bars after SMPTE RP 219: grey side pillars, seven 75% bars, a reverse strip, then -I, white, +Q and PLUGE.
vec3 barsAt(vec2 uv, float aspect) {
  float level = u_level;
  float x = (uv.x - 0.5) * aspect;               // frame heights from the centre
  float half43 = 2.0 / 3.0;                      // a 4:3 picture is 4/3 heights wide
  float pillar = u_pillars > 0.5 ? half43 : aspect * 0.5;
  if (abs(x) > pillar) return vec3(0.4);
  float bx = (x + pillar) / (2.0 * pillar) * 7.0;  // 0..7 across the bars
  int bar = int(floor(bx));
  if (uv.y > 1.0 / 3.0) {
    vec3 c[7] = vec3[7](vec3(1, 1, 1), vec3(1, 1, 0), vec3(0, 1, 1), vec3(0, 1, 0), vec3(1, 0, 1), vec3(1, 0, 0), vec3(0, 0, 1));
    return c[bar] * level;
  }
  if (uv.y > 0.25) {
    vec3 c[7] = vec3[7](vec3(0, 0, 1), vec3(0), vec3(1, 0, 1), vec3(0), vec3(0, 1, 1), vec3(0), vec3(1, 1, 1));
    return c[bar] * level;
  }
  float wide = bx / 1.25;                         // the bottom row: four 5/4-wide patches, PLUGE, black
  if (wide < 1.0) return vec3(0.0, 0.13, 0.3);    // -I
  if (wide < 2.0) return vec3(1.0);               // 100% white
  if (wide < 3.0) return vec3(0.2, 0.0, 0.42);    // +Q
  if (wide < 4.0) return vec3(0.0);
  if (bx < 6.0) {
    float pluge = floor((bx - 5.0) * 3.0);        // -4%, 0, +4% around black
    return vec3(pluge < 1.0 ? 0.0 : pluge < 2.0 ? 0.035 : 0.075) * step(5.0, bx);
  }
  return vec3(0.0);
}
vec4 generate(vec2 uv, vec2 px) {
  float aspect = uResolution.x / uResolution.y;
  vec2 pix = 1.0 / uResolution;
  vec3 col = barsAt(uv + pix * vec2(-0.25, -0.25), aspect) + barsAt(uv + pix * vec2(0.25, -0.25), aspect)
           + barsAt(uv + pix * vec2(-0.25, 0.25), aspect) + barsAt(uv + pix * vec2(0.25, 0.25), aspect);
  return vec4(col * 0.25, 1.0);
}`;

const COUNTDOWN = GLSL_COMMON + GLSL_SHAPES + /* glsl */ `
const float LEADER_RADIUS = 0.42;    // the outer ring, in frame heights
const float DIGIT_HEIGHT = 0.5;      // in frame heights
const float DIGIT_STROKE = 0.055;    // half stroke width in digit heights
const float DIGIT_ADVANCE = 0.72;    // digit spacing in digit heights
const float FILM_FPS = 24.0;         // grain, dust and weave change once per film frame
const int MAX_DIGITS = 10;           // GLSL loops need a constant bound: a highp int (32-bit) has at most 10 digits
// Stroke-font digits 0-9 drawn from segments and arcs; p is in digit heights, centred, y up. Returns distance to the stroke.
float digitDist(vec2 p, int d) {
  if (d == 0) return abs(sdEllipse(p, vec2(0.27, 0.47)));
  if (d == 1) return min(sdSegment(p, vec2(0.04, -0.47), vec2(0.04, 0.47)), sdSegment(p, vec2(0.04, 0.47), vec2(-0.16, 0.3)));
  if (d == 2) return min(min(sdArc(p, vec2(0.0, 0.22), 0.25, -0.7, 2.9), sdSegment(p, vec2(0.191, 0.059), vec2(-0.27, -0.47))),
                         sdSegment(p, vec2(-0.27, -0.47), vec2(0.29, -0.47)));
  if (d == 3) return min(sdArc(p, vec2(0.0, 0.25), 0.22, -PI * 0.5, 2.6), sdArc(p, vec2(0.0, -0.22), 0.26, -2.6, PI * 0.5));
  if (d == 4) return min(min(sdSegment(p, vec2(0.14, -0.47), vec2(0.14, 0.47)), sdSegment(p, vec2(0.14, 0.47), vec2(-0.3, -0.16))),
                         sdSegment(p, vec2(-0.3, -0.16), vec2(0.3, -0.16)));
  if (d == 5) return min(min(sdSegment(p, vec2(0.26, 0.47), vec2(-0.18, 0.47)), sdSegment(p, vec2(-0.18, 0.47), vec2(-0.214, 0.026))),
                         sdArc(p, vec2(0.0, -0.17), 0.29, -2.5, 2.4));
  if (d == 7) return min(sdSegment(p, vec2(-0.28, 0.47), vec2(0.28, 0.47)), sdSegment(p, vec2(0.28, 0.47), vec2(-0.06, -0.47)));
  if (d == 8) return min(abs(length(p - vec2(0.0, 0.26)) - 0.2), abs(length(p - vec2(0.0, -0.2)) - 0.27));
  if (d == 9) p = -p;                            // a 9 is a 6 turned over
  return min(abs(length(p - vec2(0.0, -0.2)) - 0.27), sdArc(p, vec2(0.45, -0.2), 0.72, 1.82, PI));
}
// Distance to a whole number, centred at the origin.
float numberDist(vec2 p, int n) {
  int digits = 1, m = n / 10;
  for (int i = 1; i < MAX_DIGITS; i++) { if (m > 0) digits++; m /= 10; }
  float d = 1e9;
  int rest = n;
  for (int i = 0; i < MAX_DIGITS; i++) {
    if (i >= digits) break;
    float x = (float(digits - 1) * 0.5 - float(i)) * DIGIT_ADVANCE;   // rightmost digit first
    d = min(d, digitDist(p - vec2(x, 0.0), rest - (rest / 10) * 10));
    rest /= 10;
  }
  return d;
}
vec4 generate(vec2 uv, vec2 px) {
  float aspect = uResolution.x / uResolution.y;
  float pix = 1.0 / uResolution.y;
  float frame = floor(uTime * FILM_FPS);
  vec2 weave = (hash22(vec2(frame, 3.0)) - 0.5) * 0.002 * u_film;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5) + weave;
  float start = max(floor(u_start + 0.5), 1.0);    // a countdown starts at a whole number of at least 1
  float elapsed = max(uTime, 0.0);
  float count = start - floor(elapsed);
  float sweep = fract(elapsed) * TAU;
  float r = length(p);
  float ang = mod(atan(p.x, p.y), TAU);            // clockwise from twelve o'clock
  vec3 col = vec3(0.55, 0.53, 0.5);
  float swept = step(ang, sweep) * fill(r - LEADER_RADIUS, pix);
  col = mix(col, vec3(0.78, 0.76, 0.72), swept);
  vec2 hand = vec2(sin(sweep), cos(sweep));
  float handD = abs(dot(p, vec2(hand.y, -hand.x))) - 0.003;
  col = mix(col, vec3(0.08), fill(max(handD, max(-dot(p, hand), r - LEADER_RADIUS)), pix));
  col = mix(col, vec3(0.08), fill(min(abs(p.x), abs(p.y)) - 0.0025, pix));                            // crosshair
  col = mix(col, vec3(0.95), fill(abs(r - LEADER_RADIUS) - 0.009, pix));                              // outer ring
  col = mix(col, vec3(0.08), fill(abs(r - LEADER_RADIUS * 0.86) - 0.004, pix));                       // inner ring
  float num = numberDist(p / DIGIT_HEIGHT, int(count)) * DIGIT_HEIGHT;
  col = mix(col, vec3(0.97), fill(num - (DIGIT_STROKE + 0.025) * DIGIT_HEIGHT, pix) * 0.8);          // halo
  col = mix(col, vec3(0.04), fill(num - DIGIT_STROKE * DIGIT_HEIGHT, pix));
  // film: grain, flicker, dust and a hair now and then, vignette
  float grain = (hash12(px * 0.73 + frame * 17.1) - 0.5) * 0.12;
  float flicker = (hash11(frame) - 0.5) * 0.05;
  vec2 dustP = hash22(vec2(frame, 11.0)) - 0.5;
  float dust = fill(length(p - dustP * vec2(aspect, 1.0)) - 0.004 * hash11(frame + 4.0), pix) * step(0.6, hash11(frame + 9.0));
  float hairD = abs(p.x - (hash11(frame + 2.0) - 0.5) * aspect - 0.03 * sin(p.y * 9.0 + frame)) - 0.0012;
  float hair = fill(hairD, pix) * step(0.9, hash11(frame + 5.0)) * step(abs(p.y - 0.1), 0.18);
  col = (col + (grain + flicker) * u_film) * (1.0 - (dust + hair) * 0.8 * u_film);
  col *= 1.0 - 0.5 * u_film * pow(length(uv - 0.5) * 1.25, 2.5);
  col *= 1.0 - smoothstep(start, start + 0.08, elapsed);                                               // black after the count
  return vec4(max(col, 0.0) + dither(px), 1.0);
}`;

const GRADIENT = GLSL_COMMON + GLSL_OKLAB + /* glsl */ `
vec4 generate(vec2 uv, vec2 px) {
  float aspect = uResolution.x / uResolution.y;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  float drift = 0.08 * sin(uTime * u_drift * 0.5);
  float k;
  if (u_radial > 0.5) k = length(p - vec2(0.15, 0.1) * sin(uTime * u_drift * 0.3)) / (0.5 * length(vec2(aspect, 1.0)));
  else {
    float a = radians(u_angle);
    vec2 dir = vec2(sin(a), cos(a));                  // 0° runs bottom to top, 90° left to right
    float extent = 0.5 * (abs(dir.x) * aspect + abs(dir.y));
    k = dot(p, dir) / (2.0 * extent) + 0.5;
  }
  k = clamp(k + drift, 0.0, 1.0);
  vec3 col = fromOklab(mix(toOklab(u_colorA), toOklab(u_colorB), smoothstep(0.0, 1.0, k)));
  col += (hash12(px + fract(uTime * 3.7) * 91.0) - 0.5) * 0.04 * u_grain;
  return vec4(col + dither(px), 1.0);
}`;

const UTILITY = [
  {id: "colorBars", name: "Colour bars", category: "Utility", icon: "mdi:television-classic", glsl: COLOR_BARS,
    params: [num("level", "Bar level", 0.75, 0, 1), bool("pillars", "Side pillars", true)]},
  {id: "countdown", name: "Countdown leader", category: "Utility", icon: "mdi:timer-sand", glsl: COUNTDOWN,
    params: [num("start", "Count from", 5, 1, 99, 1), num("film", "Film look", 1, 0, 2)]},
  {id: "gradient", name: "Gradient", category: "Utility", icon: "mdi:gradient-vertical", glsl: GRADIENT,
    params: [color("colorA", "Colour A", [0.08, 0.1, 0.3]), color("colorB", "Colour B", [0.85, 0.38, 0.5]),
      num("angle", "Angle", 20, -180, 180, 1), bool("radial", "Radial", false), num("drift", "Drift", 0.5, 0, 4),
      num("grain", "Grain", 0.3, 0, 2)]},
];

/** Scenes, in menu order. */
export const GENERATORS = [...TRAVEL, ...TRAVEL_NIGHT, ...MOTION, ...GREEN, ...UTILITY];

/**
 * Pure function. The registry entry of a generator id; throws on an unknown id.
 *
 * @param {string} id
 * @returns {object}
 *
 * @example generatorSpec("aurora").name // "Northern lights"
 */
export function generatorSpec(id) {
  const spec = GENERATORS.find(entry => entry.id === id);
  if (!spec) throw new Error(`Unknown generator "${id}"`);
  return spec;
}

/**
 * Pure function. A params object holding every param's default value.
 *
 * @param {object} spec - a GENERATORS entry
 * @returns {object} {[key]: number | number[]}
 *
 * @example generatorDefaults({params: [{key: "speed", kind: "number", default: 1}]}) // {speed: 1}
 */
export function generatorDefaults(spec) {
  return Object.fromEntries(spec.params.map(param => [param.key, structuredClone(param.default)]));
}

/**
 * Pure function. The GLSL type of a param's uniform: vec3 for colours, float for numbers and bools.
 *
 * @param {object} param - paramSpec
 * @returns {string}
 *
 * @example uniformType({kind: "color"}) // "vec3"
 */
export const uniformType = param => param.kind === "color" ? "vec3" : "float";

/**
 * Pure function. The complete fragment shader for a scene, exactly as the contract above describes (the compositor may
 * use this or build its own the same way).
 *
 * @param {object} spec - a GENERATORS entry
 * @returns {string} GLSL ES 3.00 source whose output is `outColor`
 *
 * @example generatorShaderSource({params: [{key: "speed", kind: "number"}], glsl: "vec4 generate(vec2 uv, vec2 px){return vec4(uv,0,1);}"}).includes("uniform float u_speed;") // true
 */
export function generatorShaderSource(spec) {
  const uniforms = spec.params.map(param => `uniform ${uniformType(param)} u_${param.key};`).join("\n");
  return `#version 300 es
precision highp float;
uniform float uTime;
uniform vec2 uResolution;
uniform float uSeed;
${uniforms}
out vec4 outColor;
${spec.glsl}
void main() { vec2 px = gl_FragCoord.xy; outColor = generate(px / uResolution, px); }
`;
}
