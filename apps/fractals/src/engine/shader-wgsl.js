/**
 * WebGPU (WGSL) shaders: a port of shader-gl.js. The ray marcher draws one sample per pass into a float accumulation
 * texture, the display pass tone-maps it. The uniform array `U` and its field table are shared with the GLSL
 * shaders (layout.js), so both backends read the same Float32Array.
 *
 * Coordinates: the GLSL code counts pixels from the bottom-left corner (gl_FragCoord). WGSL counts from the top-left.
 * The marcher keeps the WGSL number as it is, so row 0 of the accumulation texture is the BOTTOM of the picture,
 * exactly as in WebGL2 (same texel for the same sample, same random numbers). Only the display pass flips, because
 * the canvas and the read-back image are written top row first.
 */
import {FIELDS, SLOT_COUNT, PARAM_SLOT_A, PARAM_SLOT_B, fieldExpression} from "./layout.js";

/**
 * Pure function. Replaces every `u_name` in WGSL source with the uniform array expression of that field.
 * WGSL has no #define, so this does what fieldDefines() does for GLSL. Throws on a name that is not in FIELDS.
 *
 * @param {string} source - WGSL text that uses `u_<field>`
 * @returns {string}
 *
 * @example resolveFields("let a = u_lens;")     // "let a = U[1].w;"
 * @example resolveFields("let c = u_camPos.x;")  // "let c = U[0].xyz.x;"
 */
export function resolveFields(source) {
  return source.replace(/\bu_(\w+)\b/g, (match, name) => {
    if (!(name in FIELDS)) throw new Error(`Unknown uniform field in WGSL source: ${match}`);
    return fieldExpression(name);
  });
}

const VERTEX = `
// One triangle that covers the whole target.
@vertex
fn vs(@builtin(vertex_index) index: u32) -> @builtin(position) vec4<f32> {
  let corner = vec2<f32>(f32((index << 1u) & 2u), f32(index & 2u));
  return vec4<f32>(corner * 2.0 - 1.0, 0.0, 1.0);
}
`;

const header = () => `
@group(0) @binding(0) var<uniform> U: array<vec4<f32>, ${SLOT_COUNT}>;
@group(0) @binding(1) var uPrev: texture_2d<f32>;
const PA_BASE: i32 = ${PARAM_SLOT_A * 4};
const PB_BASE: i32 = ${PARAM_SLOT_B * 4};
${VERTEX}`;

const MARCHER = `
const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;
const HUGE: f32 = 1e9;
const EPS_FLOOR: f32 = 1.5e-7;          // float32 cannot place a point closer than this to a position near 1
const FAST_SHADOW_STEPS: i32 = 24;      // shadow steps while the picture is moving (same as the GLSL marcher)
const FAST_AO_STEPS: i32 = 3;           // occlusion steps while the picture is moving

// Formula ids, same numbers as formulas.js
const F_BULB: i32 = 0;
const F_BOX: i32 = 1;
const F_MENGER: i32 = 2;
const F_TETRA: i32 = 3;
const F_KIFS: i32 = 4;
const F_SHIP: i32 = 5;
const F_JULIA: i32 = 6;
const F_APOLLO: i32 = 7;
const F_KLEIN: i32 = 8;

fn P(base: i32, i: i32) -> f32 { return U[(base >> 2u) + (i >> 2u)][i & 3]; }   // base is a float index into U

var<private> rngState: u32;
fn pcg(v: u32) -> u32 { let s = v * 747796405u + 2891336453u; let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
fn rand() -> f32 { rngState = pcg(rngState); return f32(rngState) * (1.0 / 4294967296.0); }

var<private> gTrap: vec4<f32>;    // orbit traps: |x|, |y|, |z| and r squared, as minima over the iterations
var<private> gIter: f32;          // iterations used, as a fraction of the maximum

// The state a formula step changes: the point and the running derivative (WGSL has no inout parameters).
struct Fold { z: vec3<f32>, dr: f32 }

fn rotX(a: f32) -> mat3x3<f32> { let c = cos(a); let s = sin(a); return mat3x3<f32>(vec3<f32>(1.0, 0.0, 0.0), vec3<f32>(0.0, c, s), vec3<f32>(0.0, -s, c)); }
fn rotY(a: f32) -> mat3x3<f32> { let c = cos(a); let s = sin(a); return mat3x3<f32>(vec3<f32>(c, 0.0, -s), vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(s, 0.0, c)); }
fn rotZ(a: f32) -> mat3x3<f32> { let c = cos(a); let s = sin(a); return mat3x3<f32>(vec3<f32>(c, s, 0.0), vec3<f32>(-s, c, 0.0), vec3<f32>(0.0, 0.0, 1.0)); }

fn bulbStep(zIn: vec3<f32>, drIn: f32, c: vec3<f32>, n: f32, thetaTwist: f32, phiTwist: f32) -> Fold {
  let r = max(length(zIn), 1e-12);
  var theta = acos(clamp(zIn.z / r, -1.0, 1.0));
  var phi = atan2(zIn.y, zIn.x);
  let dr = pow(r, n - 1.0) * n * drIn + 1.0;
  let zr = pow(r, n);
  theta = theta * n + thetaTwist;
  phi = phi * n + phiTwist;
  return Fold(zr * vec3<f32>(sin(theta) * cos(phi), sin(theta) * sin(phi), cos(theta)) + c, dr);
}

fn stepBulb(s: Fold, c: vec3<f32>, pb: i32) -> Fold {
  return bulbStep(s.z, s.dr, c, P(pb, 0), P(pb, 1), P(pb, 2));
}

fn stepShip(s: Fold, c: vec3<f32>, pb: i32) -> Fold {
  let z = mix(s.z, abs(s.z), vec3<f32>(P(pb, 1), P(pb, 2), P(pb, 3)));
  return bulbStep(z, s.dr, c, P(pb, 0), P(pb, 4), 0.0);
}

fn stepBox(s: Fold, c: vec3<f32>, pb: i32) -> Fold {
  let scale = P(pb, 0); let limit = P(pb, 1); let minR = P(pb, 2); let fixedR = P(pb, 3);
  var z = clamp(s.z, vec3<f32>(-limit), vec3<f32>(limit)) * 2.0 - s.z;
  var dr = s.dr;
  let r2 = dot(z, z); let minR2 = minR * minR; let fixedR2 = fixedR * fixedR;
  if (r2 < minR2) { let k = fixedR2 / max(minR2, 1e-9); z *= k; dr *= k; }
  else if (r2 < fixedR2) { let k = fixedR2 / r2; z *= k; dr *= k; }
  z = scale * z + c;
  dr = dr * abs(scale) + 1.0;
  return Fold(z, dr);
}

// Sorts the components so that x >= y >= z (three compare-and-swap steps, as in the GLSL).
fn sortDescending(zIn: vec3<f32>) -> vec3<f32> {
  var z = zIn;
  if (z.x < z.y) { z = z.yxz; }
  if (z.x < z.z) { z = z.zyx; }
  if (z.y < z.z) { z = z.xzy; }
  return z;
}

fn stepMenger(s: Fold, c: vec3<f32>, pb: i32) -> Fold {
  let scale = P(pb, 0);
  let off = vec3<f32>(P(pb, 1), P(pb, 2), P(pb, 3));
  var z = sortDescending(abs(s.z));
  z = z * scale - off * (scale - 1.0);
  if (z.z < -0.5 * off.z * (scale - 1.0)) { z.z += off.z * (scale - 1.0); }
  return Fold(z, s.dr * scale);
}

fn tetraFold(zIn: vec3<f32>) -> vec3<f32> {
  var z = zIn;
  if (z.x + z.y < 0.0) { z = vec3<f32>(-z.y, -z.x, z.z); }
  if (z.x + z.z < 0.0) { z = vec3<f32>(-z.z, z.y, -z.x); }
  if (z.y + z.z < 0.0) { z = vec3<f32>(z.x, -z.z, -z.y); }
  return z;
}

fn stepTetra(s: Fold, c: vec3<f32>, pb: i32) -> Fold {
  let scale = P(pb, 0);
  let z = tetraFold(s.z) * scale - vec3<f32>(P(pb, 1)) * (scale - 1.0);
  return Fold(z, s.dr * scale);
}

fn stepKifs(s: Fold, c: vec3<f32>, pb: i32) -> Fold {
  let scale = P(pb, 0);
  let off = vec3<f32>(P(pb, 1), P(pb, 2), P(pb, 3));
  var z = s.z;
  if (P(pb, 7) > 0.5) { z = tetraFold(z); } else { z = sortDescending(abs(z)); }
  z = rotX(P(pb, 4)) * (rotY(P(pb, 5)) * (rotZ(P(pb, 6)) * z));
  z = z * scale - off * (scale - 1.0);
  return Fold(z, s.dr * scale);
}

fn runStep(f: i32, s: Fold, c: vec3<f32>, pb: i32) -> Fold {
  if (f == F_BULB) { return stepBulb(s, c, pb); }
  if (f == F_BOX) { return stepBox(s, c, pb); }
  if (f == F_MENGER) { return stepMenger(s, c, pb); }
  if (f == F_TETRA) { return stepTetra(s, c, pb); }
  if (f == F_KIFS) { return stepKifs(s, c, pb); }
  return stepShip(s, c, pb);
}

// Distance-estimate family of a formula: 0 log (escape time), 1 sphere (folding), 2 box (sponge).
fn kindOf(f: i32) -> i32 {
  if (f == F_BULB || f == F_SHIP) { return 0; }
  if (f == F_MENGER) { return 2; }
  return 1;
}

fn qmul(a: vec4<f32>, b: vec4<f32>) -> vec4<f32> { return vec4<f32>(a.x * b.x - dot(a.yzw, b.yzw), a.x * b.yzw + b.x * a.yzw + cross(a.yzw, b.yzw)); }

fn deJulia(p: vec3<f32>) -> f32 {
  var z = vec4<f32>(p, P(PA_BASE, 4));            // the point is (real, i, j); the slice fills k
  let c = vec4<f32>(P(PA_BASE, 0), P(PA_BASE, 1), P(PA_BASE, 2), P(PA_BASE, 3));
  var dz = vec4<f32>(1.0, 0.0, 0.0, 0.0);
  var trap = vec4<f32>(HUGE);
  let iters = i32(u_iterations);
  var i = 0;
  for (; i < iters; i++) {
    dz = 2.0 * qmul(z, dz);
    z = qmul(z, z) + c;
    trap = min(trap, vec4<f32>(abs(z.yzw), dot(z, z)));
    if (dot(z, z) > 1e3) { break; }
  }
  gTrap = trap; gIter = f32(i) / f32(iters);
  let r = length(z);
  return 0.5 * r * log(max(r, 1.0001)) / max(length(dz), 1e-12);
}

fn deApollo(pIn: vec3<f32>) -> f32 {
  let s = P(PA_BASE, 0);
  var p = pIn + vec3<f32>(P(PA_BASE, 1), P(PA_BASE, 2), P(PA_BASE, 3));
  var scale = 1.0;
  var trap = vec4<f32>(HUGE);
  let iters = i32(u_iterations);
  for (var i = 0; i < iters; i++) {
    p = -1.0 + 2.0 * fract(0.5 * p + 0.5);
    let r2 = max(dot(p, p), 1e-9);
    trap = min(trap, vec4<f32>(abs(p), r2));
    let k = s / r2;
    p *= k; scale *= k;
  }
  gTrap = trap; gIter = 0.5;
  return 0.25 * abs(p.y - P(PA_BASE, 4)) / scale;
}

fn deKlein(pIn: vec3<f32>) -> f32 {
  let size = vec3<f32>(P(PA_BASE, 0), P(PA_BASE, 1), P(PA_BASE, 2));
  let inversion = P(PA_BASE, 3);
  let shift = vec3<f32>(P(PA_BASE, 4), P(PA_BASE, 5), P(PA_BASE, 6));
  let shell = P(PA_BASE, 7);
  var p = pIn;
  var factor = 1.0;
  var trap = vec4<f32>(HUGE);
  let iters = i32(u_iterations);
  for (var i = 0; i < iters; i++) {
    p = 2.0 * clamp(p, -size, size) - p;
    let k = max(inversion / max(dot(p, p), 1e-9), 1.0);
    p *= k; factor *= k;
    p += shift;
    trap = min(trap, vec4<f32>(abs(p), dot(p, p)));
  }
  gTrap = trap; gIter = 0.5;
  let rxy = length(p.xy);
  return 0.5 * max(rxy - shell, abs(rxy * p.z) / max(length(p), 1e-9)) / factor;
}

// The distance estimate. Also sets gTrap and gIter for colouring.
fn map(p: vec3<f32>) -> f32 {
  let fa = i32(u_formulaA + 0.5);
  let fb = i32(u_formulaB + 0.5);
  if (fa == F_JULIA) { return deJulia(p); }
  if (fa == F_APOLLO) { return deApollo(p); }
  if (fa == F_KLEIN) { return deKlein(p); }
  var s = Fold(p, 1.0);
  var r = length(p);
  let c = select(p, u_juliaC, u_juliaOn > 0.5);
  var trap = vec4<f32>(HUGE);
  let iters = i32(u_iterations);
  let mode = i32(u_hybridMode + 0.5);
  let span = max(i32(u_hybridBlock + 0.5), 1);
  let turn = mat3x3<f32>(u_rotC0, u_rotC1, u_rotC2);
  var last = fa;
  var lastBase = PA_BASE;
  var i = 0;
  for (; i < iters; i++) {
    var useB = false;
    if (mode == 1) { useB = ((i / span) & 1) == 1; }
    else if (mode == 2) { useB = i >= span; }
    last = select(fa, fb, useB);
    lastBase = select(PA_BASE, PB_BASE, useB);
    s = runStep(last, s, c, lastBase);
    s.z = turn * s.z;
    r = length(s.z);
    trap = min(trap, vec4<f32>(abs(s.z), r * r));
    if (r > u_bailout) { break; }
  }
  gTrap = trap; gIter = f32(i) / f32(iters);
  var kind = kindOf(last);
  if (u_deMode >= 0.5) { kind = i32(u_deMode + 0.5) - 1; }
  let offset = P(lastBase, 15);
  if (kind == 0) { return 0.5 * log(max(r, 1.0001)) * r / max(s.dr, 1e-12); }
  if (kind == 1) { return (r - offset) / abs(s.dr); }
  return (max(abs(s.z.x), max(abs(s.z.y), abs(s.z.z))) - offset) / abs(s.dr);
}

fn cosPalette(t: f32) -> vec3<f32> { return u_palA + u_palB * cos(TAU * (u_palC * t + u_palD)); }

fn surfaceColor(trap: vec4<f32>, iter: f32) -> vec3<f32> {
  let w = u_trapW;
  let total = max(w.x + w.y + w.z + w.w + u_iterWeight, 1e-3);
  let v = (w.x * trap.x + w.y * trap.y + w.z * trap.z + w.w * sqrt(trap.w) + u_iterWeight * iter) / total;
  return pow(clamp(cosPalette(v * u_colorScale + u_colorOffset), vec3<f32>(0.0), vec3<f32>(1.0)), vec3<f32>(2.2));   // palettes are written as display colours
}

fn calcNormal(p: vec3<f32>, eps: f32) -> vec3<f32> {
  let k = vec2<f32>(1.0, -1.0);
  return normalize(k.xyy * map(p + k.xyy * eps) + k.yyx * map(p + k.yyx * eps) + k.yxy * map(p + k.yxy * eps) + k.xxx * map(p + k.xxx * eps));
}

fn softShadow(ro: vec3<f32>, rd: vec3<f32>, tmin: f32, tmax: f32, k: f32, steps: i32) -> f32 {
  var res = 1.0;
  var t = tmin;
  for (var i = 0; i < steps; i++) {
    let h = map(ro + rd * t);
    if (h < tmin * 0.05) { return 0.0; }           // the ray hit something
    res = min(res, k * h / t);
    t += max(h, tmin);
    if (t > tmax) { break; }
  }
  return smoothstep(0.0, 1.0, clamp(res, 0.0, 1.0));
}

fn ambientOcclusion(p: vec3<f32>, n: vec3<f32>, dist: f32, steps: i32) -> f32 {
  var occ = 0.0;
  var weight = 1.0;
  for (var i = 1; i <= 6; i++) {
    if (i > steps) { break; }
    let h = dist * f32(i) / f32(steps);
    occ += (h - map(p + n * h)) * weight / dist;
    weight *= 0.7;
  }
  return clamp(1.0 - u_aoStrength * occ * 0.5, 0.0, 1.0);
}

fn skyColor(rd: vec3<f32>) -> vec3<f32> {
  let h = clamp(rd.y * 0.5 + 0.5, 0.0, 1.0);
  let col = mix(u_skyHorizon, u_skyTop, smoothstep(0.35, 1.0, h));
  let sd = max(dot(rd, u_sunDir), 0.0);
  return col + u_sunColor * (pow(sd, 400.0) * 3.0 + pow(sd, 10.0) * 0.12);
}

struct Trace { col: vec3<f32>, hitT: f32 }

fn tracePrimary(ro: vec3<f32>, rd: vec3<f32>) -> Trace {
  var hitT = -1.0;
  var tStart = 0.0;
  var tMax = u_maxDist;
  if (u_boundRadius > 0.0) {                        // skip the empty space round a bounded fractal
    let b = dot(ro, rd);
    let c = dot(ro, ro) - u_boundRadius * u_boundRadius;
    let h = b * b - c;
    if (h < 0.0 && c > 0.0) { return Trace(skyColor(rd), hitT); }
    if (c > 0.0) { tStart = max(-b - sqrt(max(h, 0.0)), 0.0); }
    tMax = min(tMax, -b + sqrt(max(h, 0.0)));
  }
  var t = tStart;
  var minAngle = HUGE;
  var d = 1.0;
  let maxSteps = i32(u_maxSteps);
  var steps = 0;
  var hit = false;
  var eps = EPS_FLOOR;
  for (var i = 0; i < maxSteps; i++) {
    let pos = ro + rd * t;
    d = map(pos);
    eps = max(u_pixelAngle * t * u_detail, EPS_FLOOR * max(1.0, length(pos)));
    steps = i;
    if (d < eps) { hit = true; break; }
    minAngle = min(minAngle, d / max(t, 1e-9));
    t += d * u_stepScale;
    if (t > tMax) { break; }
  }
  let stepFrac = f32(steps) / f32(maxSteps);
  var col: vec3<f32>;
  if (hit) {
    hitT = t;
    let p = ro + rd * t;
    _ = map(p);
    let albedo = surfaceColor(gTrap, gIter);
    let n = calcNormal(p, max(eps * 0.5, EPS_FLOOR));
    let pn = p + n * eps * 2.0;
    let fast = u_fast > 0.5;
    var shadow = 1.0;
    let facing = dot(n, u_sunDir);
    if (u_shadowSteps > 0.5 && facing > 0.0) {
      shadow = softShadow(pn, u_sunDir, eps * 2.0, max(u_boundRadius * 2.5, 8.0), u_shadowK, select(i32(u_shadowSteps), min(i32(u_shadowSteps), FAST_SHADOW_STEPS), fast));
    }
    var ao = 1.0;
    if (u_aoStrength > 0.0) { ao = ambientOcclusion(p, n, max(u_aoDist, eps * 8.0), select(i32(u_aoSteps), FAST_AO_STEPS, fast)); }
    ao *= 1.0 - 0.6 * pow(stepFrac, 1.5);        // long marches mean tight crevices
    let diffuse = max(facing, 0.0) * shadow;
    let sky = mix(u_skyHorizon, u_skyTop, 0.5 + 0.5 * n.y);
    let ground = u_skyHorizon * 0.35;
    let ambientLight = mix(ground, sky, smoothstep(-0.6, 0.8, n.y)) * u_ambient;
    let bounce = u_sunColor * max(-facing, 0.0) * 0.18;
    col = albedo * (u_sunColor * diffuse + (ambientLight + bounce) * ao);
    let h = normalize(u_sunDir - rd);
    col += u_sunColor * pow(max(dot(n, h), 0.0), u_shininess) * u_specular * shadow * (0.3 + 0.7 * ao);
    let fres = pow(1.0 - clamp(dot(n, -rd), 0.0, 1.0), 3.0);
    col += skyColor(reflect(rd, n)) * fres * u_rim * ao;
    col += u_glowColor * u_glowStrength * pow(stepFrac, 2.0) * 0.8;
    col = mix(col, u_fogColor, 1.0 - exp(-u_fogDensity * t));
  } else {
    col = skyColor(rd);
    let halo = exp(-minAngle / max(u_glowWidth, 1e-4)) * pow(stepFrac, 0.5);
    col += u_glowColor * u_glowStrength * halo;
  }
  return Trace(col, hitT);
}

@fragment
fn fs(@builtin(position) frag: vec4<f32>) -> @location(0) vec4<f32> {
  let seedPixel = frag.xy + u_tileOff;               // the position in the whole image, so the tiles of a big export do not all repeat one noise pattern
  rngState = (u32(seedPixel.x) * 1973u + u32(seedPixel.y) * 9277u + u32(u_seed) * 26699u) | 1u;
  let probe = u_mode > 0.5 && u_mode < 1.5;
  let still = u_sampleIndex > 0.5 || u_mode > 1.5;      // mode 2 (export) jitters and blurs from its first sample
  let pixel = select(frag.xy + u_tileOff, u_probeXY, probe);
  var jitter = vec2<f32>(0.0);
  if (still && !probe) { let jx = rand(); let jy = rand(); jitter = vec2<f32>(jx, jy) - 0.5; }
  let uv = (2.0 * (pixel + jitter) - u_res) / u_res.y;
  var ro = u_camPos;
  var rd = normalize(u_camFwd + (uv.x * u_camRight + uv.y * u_camUp) * u_tanHalf);
  if (u_lens > 0.0 && still && !probe) {          // thin lens: aim every ray at the point in focus
    let focal = ro + rd * (u_focus / dot(rd, u_camFwd));
    let angle = TAU * rand();
    let radius = u_lens * sqrt(rand());
    ro += u_camRight * (cos(angle) * radius) + u_camUp * (sin(angle) * radius);
    rd = normalize(focal - ro);
  }
  if (probe) {                                     // x: distance along the ray (-1 for a miss), y: distance to the surface at the camera
    let hit = tracePrimary(ro, rd);
    return vec4<f32>(hit.hitT, map(u_camPos), 0.0, 1.0);
  }
  let col = max(tracePrimary(ro, rd).col, vec3<f32>(0.0));
  if (!still || u_sampleIndex < 0.5) { return vec4<f32>(col, 1.0); }
  let prev = textureLoad(uPrev, vec2<i32>(frag.xy), 0);
  return vec4<f32>(mix(prev.rgb, col, 1.0 / (u_sampleIndex + 1.0)), 1.0);
}
`;

const DISPLAY = `
struct DisplayParams {
  scale: vec2<f32>,       // fraction of the accumulation texture that holds the image (adaptive resolution)
  canvas: vec2<f32>,      // target size in pixels
  texSize: vec2<f32>,     // accumulation texture size in pixels
}
@group(0) @binding(2) var<uniform> D: DisplayParams;

fn hash12(p: vec2<f32>) -> f32 { var q = fract(vec3<f32>(p.x, p.y, p.x) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

fn filmic(x: vec3<f32>) -> vec3<f32> { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), vec3<f32>(0.0), vec3<f32>(1.0)); }

// One texel of the accumulation, with the index clamped to the texture (the clamp-to-edge of the WebGL2 sampler).
fn texel(index: vec2<f32>) -> vec3<f32> {
  return textureLoad(uPrev, vec2<i32>(clamp(index, vec2<f32>(0.0), D.texSize - 1.0)), 0).rgb;
}

// Bilinear lookup at a position in texels (0 is the left edge of the first texel). Float32 textures are not
// filterable in core WebGPU, so the four texels are loaded and blended by hand; the result matches LINEAR in WebGL2.
fn bilinear(position: vec2<f32>) -> vec3<f32> {
  let shifted = position - 0.5;
  let base = floor(shifted);
  let f = shifted - base;
  let top = mix(texel(base), texel(base + vec2<f32>(1.0, 0.0)), f.x);
  let bottom = mix(texel(base + vec2<f32>(0.0, 1.0)), texel(base + vec2<f32>(1.0, 1.0)), f.x);
  return mix(top, bottom, f.y);
}

@fragment
fn fs(@builtin(position) frag: vec4<f32>) -> @location(0) vec4<f32> {
  let fragCoord = vec2<f32>(frag.x, D.canvas.y - frag.y);   // pixels from the bottom-left, like gl_FragCoord
  let uv = fragCoord / D.canvas;
  let inside = 0.5 / D.texSize;                      // stay half a texel inside the drawn part: no stale pixels at its edge
  var col = bilinear(clamp(uv * D.scale, inside, D.scale - inside) * D.texSize) * u_exposure;
  col = filmic(col);
  let luma = dot(col, vec3<f32>(0.2126, 0.7152, 0.0722));
  col = mix(vec3<f32>(luma), col, u_saturation);
  col = (col - 0.5) * u_contrast + 0.5;
  let full = fragCoord + u_tileOff;                  // position in the whole image: tiles of a big export share one vignette and dither
  let q = full / u_res - 0.5;
  col *= 1.0 - u_vignette * dot(q, q) * 2.0;
  col = pow(max(col, vec3<f32>(0.0)), vec3<f32>(1.0 / 2.2));
  col += (hash12(full) - 0.5) / 255.0;   // hides banding in smooth gradients
  return vec4<f32>(col, 1.0);
}
`;

/**
 * Pure function. WGSL source of the ray marcher (entry points `vs` and `fs`; reads `U` and the previous accumulation).
 *
 * @returns {string}
 *
 * @example marchWgslSource().includes("fn fs(") // true
 */
export const marchWgslSource = () => resolveFields(header() + MARCHER);

/**
 * Pure function. WGSL source of the display pass (entry points `vs` and `fs`; also reads the `D` display parameters).
 *
 * @returns {string}
 *
 * @example displayWgslSource().includes("DisplayParams") // true
 */
export const displayWgslSource = () => resolveFields(header() + DISPLAY);
