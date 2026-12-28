/**
 * WebGL2 (GLSL ES 3.00) shaders: the ray marcher that draws one sample per pass into a float accumulation texture,
 * and the display pass that tone-maps the accumulation. The uniform array `U` is described in layout.js.
 */
import {FIELDS, SLOT_COUNT, PARAM_SLOT_A, PARAM_SLOT_B, fieldExpression} from "./layout.js";

/**
 * Pure function. `#define u_name U[slot].swizzle` lines for every uniform field, so the shader reads named values.
 *
 * @returns {string}
 *
 * @example fieldDefines().includes("#define u_camPos U[0].xyz") // true
 */
export function fieldDefines() {
  return Object.keys(FIELDS).map(name => `#define u_${name} ${fieldExpression(name)}`).join("\n");
}

export const VERTEX_SOURCE = `#version 300 es
// One triangle that covers the whole target.
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`;

const header = () => `#version 300 es
#define DEBUG ${globalThis.shaderDebug ?? 0}   // dev only: 1 normal, 2 albedo, 3 occlusion, 4 shadow, 5 steps
precision highp float;
precision highp int;
uniform vec4 U[${SLOT_COUNT}];
uniform sampler2D uPrev;
out vec4 outColor;
${fieldDefines()}
#define PA_BASE ${PARAM_SLOT_A * 4}
#define PB_BASE ${PARAM_SLOT_B * 4}
`;

const MARCHER = `
const float PI = 3.14159265359;
const float TAU = 6.28318530718;
const float HUGE = 1e9;
const float EPS_FLOOR = 1.5e-7;          // float32 cannot place a point closer than this to a position near 1

// Formula ids, same numbers as formulas.js
const int F_BULB = 0, F_BOX = 1, F_MENGER = 2, F_TETRA = 3, F_KIFS = 4, F_SHIP = 5, F_JULIA = 6, F_APOLLO = 7, F_KLEIN = 8;

float P(int base, int i) { return U[(base >> 2) + (i >> 2)][i & 3]; }   // base is a float index into U

uint rngState;
uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float rand() { rngState = pcg(rngState); return float(rngState) * (1.0 / 4294967296.0); }

vec4 gTrap;      // orbit traps: |x|, |y|, |z| and r squared, as minima over the iterations
float gIter;     // iterations used, as a fraction of the maximum

mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }

void bulbStep(inout vec3 z, inout float dr, vec3 c, float n, float thetaTwist, float phiTwist) {
  float r = max(length(z), 1e-12);
  float theta = acos(clamp(z.z / r, -1.0, 1.0));
  float phi = atan(z.y, z.x);
  dr = pow(r, n - 1.0) * n * dr + 1.0;
  float zr = pow(r, n);
  theta = theta * n + thetaTwist;
  phi = phi * n + phiTwist;
  z = zr * vec3(sin(theta) * cos(phi), sin(theta) * sin(phi), cos(theta)) + c;
}

void stepBulb(inout vec3 z, inout float dr, vec3 c, int pb) {
  bulbStep(z, dr, c, P(pb, 0), P(pb, 1), P(pb, 2));
}

void stepShip(inout vec3 z, inout float dr, vec3 c, int pb) {
  z = mix(z, abs(z), vec3(P(pb, 1), P(pb, 2), P(pb, 3)));
  bulbStep(z, dr, c, P(pb, 0), P(pb, 4), 0.0);
}

void stepBox(inout vec3 z, inout float dr, vec3 c, int pb) {
  float s = P(pb, 0), limit = P(pb, 1), minR = P(pb, 2), fixedR = P(pb, 3);
  z = clamp(z, -limit, limit) * 2.0 - z;
  float r2 = dot(z, z), minR2 = minR * minR, fixedR2 = fixedR * fixedR;
  if (r2 < minR2) { float k = fixedR2 / max(minR2, 1e-9); z *= k; dr *= k; }
  else if (r2 < fixedR2) { float k = fixedR2 / r2; z *= k; dr *= k; }
  z = s * z + c;
  dr = dr * abs(s) + 1.0;
}

void stepMenger(inout vec3 z, inout float dr, vec3 c, int pb) {
  float s = P(pb, 0);
  vec3 off = vec3(P(pb, 1), P(pb, 2), P(pb, 3));
  z = abs(z);
  if (z.x < z.y) z.xy = z.yx;
  if (z.x < z.z) z.xz = z.zx;
  if (z.y < z.z) z.yz = z.zy;
  z = z * s - off * (s - 1.0);
  if (z.z < -0.5 * off.z * (s - 1.0)) z.z += off.z * (s - 1.0);
  dr *= s;
}

void tetraFold(inout vec3 z) {
  if (z.x + z.y < 0.0) z.xy = -z.yx;
  if (z.x + z.z < 0.0) z.xz = -z.zx;
  if (z.y + z.z < 0.0) z.zy = -z.yz;
}

void stepTetra(inout vec3 z, inout float dr, vec3 c, int pb) {
  float s = P(pb, 0);
  tetraFold(z);
  z = z * s - vec3(P(pb, 1)) * (s - 1.0);
  dr *= s;
}

void stepKifs(inout vec3 z, inout float dr, vec3 c, int pb) {
  float s = P(pb, 0);
  vec3 off = vec3(P(pb, 1), P(pb, 2), P(pb, 3));
  if (P(pb, 7) > 0.5) {
    tetraFold(z);
  } else {
    z = abs(z);
    if (z.x < z.y) z.xy = z.yx;
    if (z.x < z.z) z.xz = z.zx;
    if (z.y < z.z) z.yz = z.zy;
  }
  z = rotX(P(pb, 4)) * (rotY(P(pb, 5)) * (rotZ(P(pb, 6)) * z));
  z = z * s - off * (s - 1.0);
  dr *= s;
}

void runStep(int f, inout vec3 z, inout float dr, vec3 c, int pb) {
  if (f == F_BULB) stepBulb(z, dr, c, pb);
  else if (f == F_BOX) stepBox(z, dr, c, pb);
  else if (f == F_MENGER) stepMenger(z, dr, c, pb);
  else if (f == F_TETRA) stepTetra(z, dr, c, pb);
  else if (f == F_KIFS) stepKifs(z, dr, c, pb);
  else stepShip(z, dr, c, pb);
}

// Distance-estimate family of a formula: 0 log (escape time), 1 sphere (folding), 2 box (sponge).
int kindOf(int f) { return (f == F_BULB || f == F_SHIP) ? 0 : (f == F_MENGER ? 2 : 1); }

vec4 qmul(vec4 a, vec4 b) { return vec4(a.x * b.x - dot(a.yzw, b.yzw), a.x * b.yzw + b.x * a.yzw + cross(a.yzw, b.yzw)); }

float deJulia(vec3 p) {
  vec4 z = vec4(p, P(PA_BASE, 4));            // the point is (real, i, j); the slice fills k
  vec4 c = vec4(P(PA_BASE, 0), P(PA_BASE, 1), P(PA_BASE, 2), P(PA_BASE, 3));
  vec4 dz = vec4(1.0, 0.0, 0.0, 0.0);
  vec4 trap = vec4(HUGE);
  int iters = int(u_iterations), i = 0;
  for (; i < iters; i++) {
    dz = 2.0 * qmul(z, dz);
    z = qmul(z, z) + c;
    trap = min(trap, vec4(abs(z.yzw), dot(z, z)));
    if (dot(z, z) > 1e3) break;
  }
  gTrap = trap; gIter = float(i) / float(iters);
  float r = length(z);
  return 0.5 * r * log(max(r, 1.0001)) / max(length(dz), 1e-12);
}

float deApollo(vec3 p) {
  float s = P(PA_BASE, 0);
  p += vec3(P(PA_BASE, 1), P(PA_BASE, 2), P(PA_BASE, 3));
  float scale = 1.0;
  vec4 trap = vec4(HUGE);
  int iters = int(u_iterations);
  for (int i = 0; i < iters; i++) {
    p = -1.0 + 2.0 * fract(0.5 * p + 0.5);
    float r2 = max(dot(p, p), 1e-9);
    trap = min(trap, vec4(abs(p), r2));
    float k = s / r2;
    p *= k; scale *= k;
  }
  gTrap = trap; gIter = 0.5;
  return 0.25 * abs(p.y - P(PA_BASE, 4)) / scale;
}

float deKlein(vec3 p) {
  vec3 size = vec3(P(PA_BASE, 0), P(PA_BASE, 1), P(PA_BASE, 2));
  float inversion = P(PA_BASE, 3);
  vec3 shift = vec3(P(PA_BASE, 4), P(PA_BASE, 5), P(PA_BASE, 6));
  float shell = P(PA_BASE, 7);
  float factor = 1.0;
  vec4 trap = vec4(HUGE);
  int iters = int(u_iterations), i = 0;
  for (; i < iters; i++) {
    p = 2.0 * clamp(p, -size, size) - p;
    float k = max(inversion / max(dot(p, p), 1e-9), 1.0);
    p *= k; factor *= k;
    p += shift;
    trap = min(trap, vec4(abs(p), dot(p, p)));
  }
  gTrap = trap; gIter = 0.5;
  float rxy = length(p.xy);
  return 0.5 * max(rxy - shell, abs(rxy * p.z) / max(length(p), 1e-9)) / factor;
}

// The distance estimate. Also sets gTrap and gIter for colouring.
float map(vec3 p) {
  int fa = int(u_formulaA + 0.5), fb = int(u_formulaB + 0.5);
  if (fa == F_JULIA) return deJulia(p);
  if (fa == F_APOLLO) return deApollo(p);
  if (fa == F_KLEIN) return deKlein(p);
  vec3 z = p;
  float dr = 1.0, r = length(z);
  vec3 c = u_juliaOn > 0.5 ? u_juliaC : p;
  vec4 trap = vec4(HUGE);
  int iters = int(u_iterations), mode = int(u_hybridMode + 0.5), span = max(int(u_hybridBlock + 0.5), 1);
  mat3 turn = mat3(u_rotC0, u_rotC1, u_rotC2);
  int last = fa, lastBase = PA_BASE, i = 0;
  for (; i < iters; i++) {
    bool useB = mode == 1 ? (((i / span) & 1) == 1) : (mode == 2 ? i >= span : false);
    last = useB ? fb : fa;
    lastBase = useB ? PB_BASE : PA_BASE;
    runStep(last, z, dr, c, lastBase);
    z = turn * z;
    r = length(z);
    trap = min(trap, vec4(abs(z), r * r));
    if (r > u_bailout) break;
  }
  gTrap = trap; gIter = float(i) / float(iters);
  int kind = u_deMode < 0.5 ? kindOf(last) : int(u_deMode + 0.5) - 1;
  float offset = P(lastBase, 15);
  if (kind == 0) return 0.5 * log(max(r, 1.0001)) * r / max(dr, 1e-12);
  if (kind == 1) return (r - offset) / abs(dr);
  return (max(abs(z.x), max(abs(z.y), abs(z.z))) - offset) / abs(dr);
}

vec3 cosPalette(float t) { return u_palA + u_palB * cos(TAU * (u_palC * t + u_palD)); }

vec3 surfaceColor(vec4 trap, float iter) {
  vec4 w = u_trapW;
  float total = max(w.x + w.y + w.z + w.w + u_iterWeight, 1e-3);
  float v = (w.x * trap.x + w.y * trap.y + w.z * trap.z + w.w * sqrt(trap.w) + u_iterWeight * iter) / total;
  return pow(clamp(cosPalette(v * u_colorScale + u_colorOffset), 0.0, 1.0), vec3(2.2));   // palettes are written as display colours
}

vec3 calcNormal(vec3 p, float eps) {
  const vec2 k = vec2(1.0, -1.0);
  return normalize(k.xyy * map(p + k.xyy * eps) + k.yyx * map(p + k.yyx * eps) + k.yxy * map(p + k.yxy * eps) + k.xxx * map(p + k.xxx * eps));
}

float softShadow(vec3 ro, vec3 rd, float tmin, float tmax, float k, int steps) {
  float res = 1.0, t = tmin;
  for (int i = 0; i < steps; i++) {
    float h = map(ro + rd * t);
    if (h < tmin * 0.05) return 0.0;               // the ray hit something
    res = min(res, k * h / t);
    t += max(h, tmin);
    if (t > tmax) break;
  }
  return smoothstep(0.0, 1.0, clamp(res, 0.0, 1.0));
}

float ambientOcclusion(vec3 p, vec3 n, float dist, int steps) {
  float occ = 0.0, weight = 1.0;
  for (int i = 1; i <= 6; i++) {
    if (i > steps) break;
    float h = dist * float(i) / float(steps);
    occ += (h - map(p + n * h)) * weight / dist;
    weight *= 0.7;
  }
  return clamp(1.0 - u_aoStrength * occ * 0.5, 0.0, 1.0);
}

vec3 skyColor(vec3 rd) {
  float h = clamp(rd.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 col = mix(u_skyHorizon, u_skyTop, smoothstep(0.35, 1.0, h));
  float sd = max(dot(rd, u_sunDir), 0.0);
  return col + u_sunColor * (pow(sd, 400.0) * 3.0 + pow(sd, 10.0) * 0.12);
}

vec3 tracePrimary(vec3 ro, vec3 rd, out float hitT) {
  hitT = -1.0;
  float tStart = 0.0, tMax = u_maxDist;
  if (u_boundRadius > 0.0) {                        // skip the empty space round a bounded fractal
    float b = dot(ro, rd), c = dot(ro, ro) - u_boundRadius * u_boundRadius, h = b * b - c;
    if (h < 0.0 && c > 0.0) return skyColor(rd);
    if (c > 0.0) { tStart = max(-b - sqrt(max(h, 0.0)), 0.0); }
    tMax = min(tMax, -b + sqrt(max(h, 0.0)));
  }
  float t = tStart, minAngle = HUGE, d = 1.0;
  int maxSteps = int(u_maxSteps), steps = 0;
  bool hit = false;
  float eps = EPS_FLOOR;
  for (int i = 0; i < maxSteps; i++) {
    vec3 pos = ro + rd * t;
    d = map(pos);
    eps = max(u_pixelAngle * t * u_detail, EPS_FLOOR * max(1.0, length(pos)));
    steps = i;
    if (d < eps) { hit = true; break; }
    minAngle = min(minAngle, d / max(t, 1e-9));
    t += d * u_stepScale;
    if (t > tMax) break;
  }
  float stepFrac = float(steps) / float(maxSteps);
  vec3 col;
  if (hit) {
    hitT = t;
    vec3 p = ro + rd * t;
    map(p);
    vec3 albedo = surfaceColor(gTrap, gIter);
    vec3 n = calcNormal(p, max(eps * 0.5, EPS_FLOOR));
    vec3 pn = p + n * eps * 2.0;
    bool fast = u_fast > 0.5;
    float shadow = 1.0;
    float facing = dot(n, u_sunDir);
    if (u_shadowSteps > 0.5 && facing > 0.0) shadow = softShadow(pn, u_sunDir, eps * 2.0, max(u_boundRadius * 2.5, 8.0), u_shadowK, fast ? min(int(u_shadowSteps), 24) : int(u_shadowSteps));
    float ao = u_aoStrength > 0.0 ? ambientOcclusion(p, n, max(u_aoDist, eps * 8.0), fast ? 3 : int(u_aoSteps)) : 1.0;
    ao *= 1.0 - 0.6 * pow(stepFrac, 1.5);        // long marches mean tight crevices
#if DEBUG == 1
    return n * 0.5 + 0.5;
#elif DEBUG == 2
    return albedo;
#elif DEBUG == 3
    return vec3(ao);
#elif DEBUG == 4
    return vec3(shadow);
#elif DEBUG == 5
    return vec3(stepFrac);
#endif
    float diffuse = max(facing, 0.0) * shadow;
    vec3 sky = mix(u_skyHorizon, u_skyTop, 0.5 + 0.5 * n.y);
    vec3 ground = u_skyHorizon * 0.35;
    vec3 ambientLight = mix(ground, sky, smoothstep(-0.6, 0.8, n.y)) * u_ambient;
    vec3 bounce = u_sunColor * max(-facing, 0.0) * 0.18;
    col = albedo * (u_sunColor * diffuse + (ambientLight + bounce) * ao);
#if DEBUG == 6
    return albedo * (u_sunColor * max(facing, 0.0) + ambientLight * ao);
#elif DEBUG == 7
    return col;
#endif
    vec3 h = normalize(u_sunDir - rd);
    col += u_sunColor * pow(max(dot(n, h), 0.0), u_shininess) * u_specular * shadow * (0.3 + 0.7 * ao);
    float fres = pow(1.0 - clamp(dot(n, -rd), 0.0, 1.0), 3.0);
    col += skyColor(reflect(rd, n)) * fres * u_rim * ao;
    col += u_glowColor * u_glowStrength * pow(stepFrac, 2.0) * 0.8;
    col = mix(col, u_fogColor, 1.0 - exp(-u_fogDensity * t));
  } else {
    col = skyColor(rd);
    float halo = exp(-minAngle / max(u_glowWidth, 1e-4)) * pow(stepFrac, 0.5);
    col += u_glowColor * u_glowStrength * halo;
  }
  return col;
}

void main() {
  vec2 seedPixel = gl_FragCoord.xy + u_tileOff;      // the position in the whole image, so the tiles of a big export do not all repeat one noise pattern
  rngState = uint(seedPixel.x) * 1973u + uint(seedPixel.y) * 9277u + uint(u_seed) * 26699u | 1u;
  pcg(rngState);
  bool probe = u_mode > 0.5 && u_mode < 1.5;
  bool still = u_sampleIndex > 0.5 || u_mode > 1.5;      // mode 2 (export) jitters and blurs from its first sample
  vec2 pixel = probe ? u_probeXY : gl_FragCoord.xy + u_tileOff;
  vec2 jitter = (still && !probe) ? vec2(rand(), rand()) - 0.5 : vec2(0.0);
  vec2 uv = (2.0 * (pixel + jitter) - u_res) / u_res.y;
  vec3 ro = u_camPos;
  vec3 rd = normalize(u_camFwd + (uv.x * u_camRight + uv.y * u_camUp) * u_tanHalf);
  if (u_lens > 0.0 && still && !probe) {          // thin lens: aim every ray at the point in focus
    vec3 focal = ro + rd * (u_focus / dot(rd, u_camFwd));
    float angle = TAU * rand(), radius = u_lens * sqrt(rand());
    ro += u_camRight * (cos(angle) * radius) + u_camUp * (sin(angle) * radius);
    rd = normalize(focal - ro);
  }
  if (probe) {                                     // x: distance along the ray (-1 for a miss), y: distance to the surface at the camera
    float hitT;
    tracePrimary(ro, rd, hitT);
    outColor = vec4(hitT, map(u_camPos), 0.0, 1.0);
    return;
  }
  float hitT;
  vec3 col = tracePrimary(ro, rd, hitT);
  col = max(col, vec3(0.0));
  if (!still || u_sampleIndex < 0.5) { outColor = vec4(col, 1.0); return; }
  vec4 prev = texelFetch(uPrev, ivec2(gl_FragCoord.xy), 0);
  outColor = vec4(mix(prev.rgb, col, 1.0 / (u_sampleIndex + 1.0)), 1.0);
}
`;

const DISPLAY = `
uniform vec2 uScale;        // fraction of the accumulation texture that holds the image (adaptive resolution)
uniform vec2 uCanvas;       // target size in pixels
uniform vec2 uTexSize;      // accumulation texture size in pixels

float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

vec3 filmic(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

void main() {
  vec2 uv = gl_FragCoord.xy / uCanvas;
  vec2 inside = 0.5 / uTexSize;                      // stay half a texel inside the drawn part: no stale pixels at its edge
  vec3 col = texture(uPrev, clamp(uv * uScale, inside, uScale - inside)).rgb * u_exposure;
  col = filmic(col);
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, u_saturation);
  col = (col - 0.5) * u_contrast + 0.5;
  vec2 full = gl_FragCoord.xy + u_tileOff;           // position in the whole image: tiles of a big export share one vignette and dither
  vec2 q = full / u_res - 0.5;
  col *= 1.0 - u_vignette * dot(q, q) * 2.0;
  col = pow(max(col, 0.0), vec3(1.0 / 2.2));
  col += (hash12(full) - 0.5) / 255.0;   // hides banding in smooth gradients
  outColor = vec4(col, 1.0);
}
`;

export const marchFragment = () => header() + MARCHER;
export const displayFragment = () => header() + DISPLAY;
