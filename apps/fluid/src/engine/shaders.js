/**
 * GLSL ES 3.00 fragment shaders for the fluid engine.
 *
 * Fields (all half float, uv in [0, 1], domain height = 1 unit, width = aspect units):
 *   velocity  RG   at sim resolution, domain units per second
 *   pressure  R, divergence R, curl R at sim resolution
 *   dye MRT   at dye resolution, three attachments:
 *     A = (a*c0, a*c1, a*c2, a)        pigment: mixbox concentrations premultiplied by the amount a
 *     B = (a*r', a*g', a*b', T)        pigment residual (mixbox latent rgb) premultiplied by a; temperature T
 *     C = (glow r, glow g, glow b, F)  emissive light (linear rgb) and fuel F
 *   obstacle  R  at dye resolution, 1 = wall
 *
 * Mixing pigments by adding premultiplied mixbox latents is linear, so advection, diffusion and brush strokes all mix
 * colours like real paint (blue + yellow = green), not like light.
 */
import mixbox from "mixbox";

const HEADER = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv;
`;

/** Obstacle lookup shared by the sim passes. Outside the domain is a wall unless the edges are open. */
const SOLID = `
uniform sampler2D uObstacle;
uniform float uOpenEdges;
float solid(vec2 uv) {
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 1.0 - uOpenEdges;
  return step(0.5, texture(uObstacle, uv).r);
}
`;

/** Distance from a point to the brush segment, in domain units (x scaled by the aspect ratio). */
const SEGMENT = `
uniform vec2 uP0;
uniform vec2 uP1;
uniform float uAspect;
uniform float uRadius;
uniform float uHardness;
float segmentDistance(vec2 uv, out vec2 offset) {
  vec2 p = uv * vec2(uAspect, 1.0), a = uP0 * vec2(uAspect, 1.0), b = uP1 * vec2(uAspect, 1.0);
  vec2 ab = b - a;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-12), 0.0, 1.0);
  offset = p - (a + ab * t);
  return length(offset);
}
float brushFalloff(float d) {
  return 1.0 - smoothstep(uRadius * uHardness, uRadius, d);
}
`;

export const splatVelocity = HEADER + SEGMENT + `
uniform sampler2D uVelocity;
uniform vec2 uForce;    // target velocity along the stroke, domain units / s
uniform float uSwirl;   // target tangential speed at the rim, + is counter-clockwise
uniform float uRadial;  // target outward speed at the rim, - pulls inward
out vec4 outColor;
// Raise the velocity's component along a direction up to a target speed, never past it: a brush held still or
// dragged over the same place many frames moves the fluid as fast as the target, not faster each frame.
vec2 topUp(vec2 v, vec2 target, float weight) {
  float speed = length(target);
  if (speed < 1e-6) return v;
  vec2 dir = target / speed;
  return v + dir * max(0.0, speed - dot(v, dir)) * weight;
}
void main() {
  vec2 offset;
  float d = segmentDistance(vUv, offset);
  float fall = brushFalloff(d);
  vec2 dir = d > 1e-6 ? offset / d : vec2(0.0);
  float rim = clamp(d / uRadius, 0.0, 1.0);
  vec2 v = texture(uVelocity, vUv).xy;
  v = topUp(v, uForce, fall);
  v = topUp(v, uSwirl * rim * vec2(-dir.y, dir.x), fall);
  v = topUp(v, uRadial * rim * dir, fall);
  outColor = vec4(v, 0.0, 1.0);
}`;

export const splatDye = HEADER + SEGMENT + `
uniform sampler2D uDyeA;
uniform sampler2D uDyeB;
uniform sampler2D uDyeC;
uniform vec4 uMatA;     // pigment to add (premultiplied latent concentrations, amount)
uniform vec3 uMatB;     // pigment residual to add (premultiplied)
uniform float uHeat;    // temperature the stroke raises the fluid to
uniform float uFuel;    // fuel to add
uniform vec3 uGlow;     // emissive light to add
uniform float uErase;   // fraction removed at the brush centre
layout(location = 0) out vec4 outA;
layout(location = 1) out vec4 outB;
layout(location = 2) out vec4 outC;
void main() {
  vec2 offset;
  float fall = brushFalloff(segmentDistance(vUv, offset));
  vec4 a = texture(uDyeA, vUv), b = texture(uDyeB, vUv), c = texture(uDyeC, vUv);
  float keep = 1.0 - uErase * fall;
  a = a * keep + uMatA * fall;
  b = vec4(b.rgb * keep + uMatB * fall, max(b.a * keep, uHeat * fall));
  c = vec4(c.rgb * keep + uGlow * fall, c.a * keep + uFuel * fall);
  outA = a; outB = b; outC = c;
}`;

export const splatObstacle = HEADER + SEGMENT + `
uniform sampler2D uTarget;
uniform float uValue;   // 1 draws wall, 0 erases it
uniform float uPixel;   // one obstacle texel in domain units, for an anti-aliased edge
out vec4 outColor;
void main() {
  vec2 offset;
  float d = segmentDistance(vUv, offset);
  float cover = 1.0 - smoothstep(uRadius - uPixel, uRadius + uPixel, d);
  float o = texture(uTarget, vUv).r;
  o = uValue > 0.5 ? max(o, cover) : min(o, 1.0 - cover);
  outColor = vec4(o, 0.0, 0.0, 1.0);
}`;

/** Burn fuel where it is hot: heat rises, fuel falls, soot pigment appears. */
export const combustion = HEADER + `
uniform sampler2D uDyeA;
uniform sampler2D uDyeB;
uniform sampler2D uDyeC;
uniform float uDt;
uniform float uBurnRate;     // fraction of fuel burnt per second (exponential)
uniform float uIgnition;     // temperature where fuel starts to burn
uniform float uHeatRelease;  // temperature gained per unit of fuel burnt
uniform float uSoot;         // pigment amount produced per unit of fuel burnt
uniform vec4 uSootA;         // soot pigment latent (c0, c1, c2, 1)
uniform vec3 uSootB;         // soot pigment residual
layout(location = 0) out vec4 outA;
layout(location = 1) out vec4 outB;
layout(location = 2) out vec4 outC;
void main() {
  vec4 a = texture(uDyeA, vUv), b = texture(uDyeB, vUv), c = texture(uDyeC, vUv);
  float burn = c.a * (1.0 - exp(-uBurnRate * uDt)) * smoothstep(uIgnition * 0.8, uIgnition, b.a);
  c.a -= burn;
  b.a += burn * uHeatRelease;
  a += uSootA * burn * uSoot;
  b.rgb += uSootB * burn * uSoot;
  outA = a; outB = b; outC = c;
}`;

/** Simplex noise (Ashima / Ian McEwan, MIT) for turbulence. */
const NOISE = `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
vec2 curlNoise(vec2 p, float t) {
  const float e = 0.01;
  float n1 = snoise(vec3(p.x, p.y + e, t)), n2 = snoise(vec3(p.x, p.y - e, t));
  float n3 = snoise(vec3(p.x + e, p.y, t)), n4 = snoise(vec3(p.x - e, p.y, t));
  return vec2(n1 - n2, n4 - n3) / (2.0 * e);
}
`;

/** Gravity on hot fluid (rises) and pigment (sinks), plus curl-noise turbulence. */
export const forces = HEADER + NOISE + `
uniform sampler2D uVelocity;
uniform sampler2D uDyeA;
uniform sampler2D uDyeB;
uniform float uDt;
uniform vec2 uGravity;      // gravity vector, domain units / s^2 (points down by default)
uniform float uBuoyancy;    // lift per unit temperature, in units of gravity
uniform float uWeight;      // weight per unit pigment, in units of gravity
uniform float uTurbulence;  // curl-noise force, domain units / s^2
uniform float uTurbScale;   // noise cells per domain height
uniform float uTime;
uniform float uAspect;
out vec4 outColor;
void main() {
  vec2 v = texture(uVelocity, vUv).xy;
  float amount = texture(uDyeA, vUv).a, temperature = texture(uDyeB, vUv).a;
  v += uDt * uGravity * (uWeight * amount - uBuoyancy * temperature);
  if (uTurbulence > 0.0) v += uDt * uTurbulence * curlNoise(vUv * vec2(uAspect, 1.0) * uTurbScale, uTime * 0.35) * 0.1;
  outColor = vec4(v, 0.0, 1.0);
}`;

export const curl = HEADER + `
uniform sampler2D uVelocity;
uniform vec2 uTexel;
out vec4 outColor;
void main() {
  float l = texture(uVelocity, vUv - vec2(uTexel.x, 0.0)).y, r = texture(uVelocity, vUv + vec2(uTexel.x, 0.0)).y;
  float b = texture(uVelocity, vUv - vec2(0.0, uTexel.y)).x, t = texture(uVelocity, vUv + vec2(0.0, uTexel.y)).x;
  outColor = vec4(0.5 * (r - l - (t - b)) / uTexel.y, 0.0, 0.0, 1.0);  // per second: velocity differences over the cell size (domain height = 1)
}`;

export const vorticity = HEADER + `
uniform sampler2D uVelocity;
uniform sampler2D uCurl;
uniform vec2 uTexel;
uniform float uDt;
uniform float uVorticity;
out vec4 outColor;
void main() {
  float l = abs(texture(uCurl, vUv - vec2(uTexel.x, 0.0)).x), r = abs(texture(uCurl, vUv + vec2(uTexel.x, 0.0)).x);
  float b = abs(texture(uCurl, vUv - vec2(0.0, uTexel.y)).x), t = abs(texture(uCurl, vUv + vec2(0.0, uTexel.y)).x);
  float c = texture(uCurl, vUv).x;
  vec2 n = vec2(r - l, t - b);
  n /= length(n) + 1e-5;
  vec2 force = uVorticity * uTexel.y * c * vec2(n.y, -n.x);  // Fedkiw: eps * h * (N x omega)
  vec2 v = texture(uVelocity, vUv).xy + force * uDt;
  outColor = vec4(v, 0.0, 1.0);
}`;

/** One Jacobi step of implicit viscosity: (1 - alpha * laplacian) v = v0. Walls are no-slip. */
export const viscosity = HEADER + SOLID + `
uniform sampler2D uVelocity;
uniform sampler2D uVelocity0;
uniform vec2 uTexel;
uniform float uAlpha;
out vec4 outColor;
vec2 neighbour(vec2 uv) { return solid(uv) > 0.5 ? vec2(0.0) : texture(uVelocity, uv).xy; }
void main() {
  vec2 sum = neighbour(vUv - vec2(uTexel.x, 0.0)) + neighbour(vUv + vec2(uTexel.x, 0.0)) + neighbour(vUv - vec2(0.0, uTexel.y)) + neighbour(vUv + vec2(0.0, uTexel.y));
  vec2 v = (texture(uVelocity0, vUv).xy + uAlpha * sum) / (1.0 + 4.0 * uAlpha);
  outColor = vec4(v, 0.0, 1.0);
}`;

/** Divergence in cell units; a wall neighbour mirrors the centre velocity (no flow through walls). */
export const divergence = HEADER + SOLID + `
uniform sampler2D uVelocity;
uniform vec2 uTexel;
out vec4 outColor;
void main() {
  vec2 c = texture(uVelocity, vUv).xy;
  vec2 uvL = vUv - vec2(uTexel.x, 0.0), uvR = vUv + vec2(uTexel.x, 0.0), uvB = vUv - vec2(0.0, uTexel.y), uvT = vUv + vec2(0.0, uTexel.y);
  float l = solid(uvL) > 0.5 ? -c.x : texture(uVelocity, uvL).x;
  float r = solid(uvR) > 0.5 ? -c.x : texture(uVelocity, uvR).x;
  float b = solid(uvB) > 0.5 ? -c.y : texture(uVelocity, uvB).y;
  float t = solid(uvT) > 0.5 ? -c.y : texture(uVelocity, uvT).y;
  outColor = vec4(0.5 * (r - l + t - b), 0.0, 0.0, 1.0);  // cells are square (sim width = height * aspect)
}`;

export const scale = HEADER + `
uniform sampler2D uSource;
uniform float uScale;
out vec4 outColor;
void main() { outColor = texture(uSource, vUv) * uScale; }`;

/** One Jacobi step of the pressure Poisson equation; walls are Neumann (copy the centre), open edges are zero. */
export const pressure = HEADER + SOLID + `
uniform sampler2D uPressure;
uniform sampler2D uDivergence;
uniform vec2 uTexel;
out vec4 outColor;
float sampleP(vec2 uv, float centre) {
  bool outside = uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0;
  if (outside && uOpenEdges > 0.5) return 0.0;
  return solid(uv) > 0.5 ? centre : texture(uPressure, uv).x;
}
void main() {
  float c = texture(uPressure, vUv).x;
  float sum = sampleP(vUv - vec2(uTexel.x, 0.0), c) + sampleP(vUv + vec2(uTexel.x, 0.0), c) + sampleP(vUv - vec2(0.0, uTexel.y), c) + sampleP(vUv + vec2(0.0, uTexel.y), c);
  outColor = vec4(0.25 * (sum - texture(uDivergence, vUv).x), 0.0, 0.0, 1.0);
}`;

export const gradientSubtract = HEADER + SOLID + `
uniform sampler2D uPressure;
uniform sampler2D uVelocity;
uniform vec2 uTexel;
out vec4 outColor;
float sampleP(vec2 uv, float centre) {
  bool outside = uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0;
  if (outside && uOpenEdges > 0.5) return 0.0;
  return solid(uv) > 0.5 ? centre : texture(uPressure, uv).x;
}
void main() {
  if (solid(vUv) > 0.5) { outColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float c = texture(uPressure, vUv).x;
  vec2 uvL = vUv - vec2(uTexel.x, 0.0), uvR = vUv + vec2(uTexel.x, 0.0), uvB = vUv - vec2(0.0, uTexel.y), uvT = vUv + vec2(0.0, uTexel.y);
  vec2 v = texture(uVelocity, vUv).xy - 0.5 * vec2(sampleP(uvR, c) - sampleP(uvL, c), sampleP(uvT, c) - sampleP(uvB, c));
  if ((solid(uvL) > 0.5 && v.x < 0.0) || (solid(uvR) > 0.5 && v.x > 0.0)) v.x = 0.0;  // no flow into walls
  if ((solid(uvB) > 0.5 && v.y < 0.0) || (solid(uvT) > 0.5 && v.y > 0.0)) v.y = 0.0;
  outColor = vec4(v, 0.0, 1.0);
}`;

/** Semi-Lagrangian advection of the velocity by itself. */
export const advectVelocity = HEADER + SOLID + `
uniform sampler2D uVelocity;
uniform float uDt;
uniform float uAspect;
uniform float uDissipation;
out vec4 outColor;
void main() {
  vec2 back = vUv - uDt * texture(uVelocity, vUv).xy * vec2(1.0 / uAspect, 1.0);
  vec2 v = texture(uVelocity, back).xy / (1.0 + uDissipation * uDt);
  outColor = vec4(v * (1.0 - solid(vUv)), 0.0, 1.0);
}`;

/** Forward semi-Lagrangian step of the three dye fields (MacCormack predictor, or the whole step when sharp is off). */
export const advectDye = HEADER + SOLID + `
uniform sampler2D uVelocity;
uniform sampler2D uDyeA;
uniform sampler2D uDyeB;
uniform sampler2D uDyeC;
uniform float uDt;
uniform float uAspect;
uniform vec4 uDecay;  // per second: pigment, temperature, glow, fuel (0 in the predictor pass)
layout(location = 0) out vec4 outA;
layout(location = 1) out vec4 outB;
layout(location = 2) out vec4 outC;
void main() {
  vec2 back = vUv - uDt * texture(uVelocity, vUv).xy * vec2(1.0 / uAspect, 1.0);
  vec4 keep = vec4(1.0) / (1.0 + uDecay * uDt);
  float open = 1.0 - solid(vUv);
  vec4 a = texture(uDyeA, back), b = texture(uDyeB, back), c = texture(uDyeC, back);
  outA = a * keep.x * open;
  outB = vec4(b.rgb * keep.x, b.a * keep.y) * open;
  outC = vec4(c.rgb * keep.z, c.a * keep.w) * open;
}`;

/** MacCormack corrector: phi = hat + (src - hat(x + v dt)) / 2, clamped to the source texels around the back-traced point. */
export const maccormack = HEADER + SOLID + `
uniform sampler2D uVelocity;
uniform sampler2D uDyeA;
uniform sampler2D uDyeB;
uniform sampler2D uDyeC;
uniform sampler2D uHatA;
uniform sampler2D uHatB;
uniform sampler2D uHatC;
uniform float uDt;
uniform float uAspect;
uniform vec4 uDecay;
layout(location = 0) out vec4 outA;
layout(location = 1) out vec4 outB;
layout(location = 2) out vec4 outC;
vec4 corrected(sampler2D src, sampler2D hat, vec2 back, vec2 forward, ivec2 i0, ivec2 maxI) {
  vec4 h = texture(hat, vUv);
  vec4 phi = h + 0.5 * (texture(src, vUv) - texture(hat, forward));
  vec4 s00 = texelFetch(src, clamp(i0, ivec2(0), maxI), 0), s10 = texelFetch(src, clamp(i0 + ivec2(1, 0), ivec2(0), maxI), 0);
  vec4 s01 = texelFetch(src, clamp(i0 + ivec2(0, 1), ivec2(0), maxI), 0), s11 = texelFetch(src, clamp(i0 + ivec2(1, 1), ivec2(0), maxI), 0);
  return clamp(phi, min(min(s00, s10), min(s01, s11)), max(max(s00, s10), max(s01, s11)));
}
void main() {
  vec2 step = uDt * texture(uVelocity, vUv).xy * vec2(1.0 / uAspect, 1.0);
  vec2 back = vUv - step, forward = vUv + step;
  vec2 size = vec2(textureSize(uDyeA, 0));
  ivec2 i0 = ivec2(floor(back * size - 0.5)), maxI = ivec2(size) - 1;
  vec4 keep = vec4(1.0) / (1.0 + uDecay * uDt);
  float open = 1.0 - solid(vUv);
  vec4 a = corrected(uDyeA, uHatA, back, forward, i0, maxI);
  vec4 b = corrected(uDyeB, uHatB, back, forward, i0, maxI);
  vec4 c = corrected(uDyeC, uHatC, back, forward, i0, maxI);
  outA = max(a * keep.x, 0.0) * open;
  outB = max(vec4(b.rgb * keep.x, b.a * keep.y), 0.0) * open;
  outC = max(vec4(c.rgb * keep.z, c.a * keep.w), 0.0) * open;
}`;

/** Copy textures (MRT safe: writes every attachment from the matching source). */
export const copy3 = HEADER + `
uniform sampler2D uA;
uniform sampler2D uB;
uniform sampler2D uC;
layout(location = 0) out vec4 outA;
layout(location = 1) out vec4 outB;
layout(location = 2) out vec4 outC;
void main() { outA = texture(uA, vUv); outB = texture(uB, vUv); outC = texture(uC, vUv); }`;

export const copy = HEADER + `
uniform sampler2D uSource;
out vec4 outColor;
void main() { outColor = texture(uSource, vUv); }`;

/** Image to pigment: each pixel's colour becomes mixbox latent with amount = alpha * density; existing dye is kept or replaced. */
export const imageToDye = HEADER + `
uniform sampler2D mixbox_lut;
${mixbox.glsl()}
uniform sampler2D uImage;     // sRGB, premultiplied by nothing; y already flipped to uv
uniform sampler2D uDyeA;
uniform sampler2D uDyeB;
uniform sampler2D uDyeC;
uniform float uDensity;
uniform float uReplace;       // 1 replaces the pigment, 0 adds to it
uniform float uGlow;          // fraction of the image colour also added as light
uniform float uPigment;       // 1 adds the image as pigment, 0 adds no pigment (heat, fuel or light only)
uniform float uHeat;          // temperature where the image is opaque
uniform float uFuel;          // fuel added where the image is opaque
layout(location = 0) out vec4 outA;
layout(location = 1) out vec4 outB;
layout(location = 2) out vec4 outC;
void main() {
  vec4 img = texture(uImage, vUv);
  mixbox_latent z = mixbox_rgb_to_latent(img.rgb);
  float amount = img.a * uDensity * uPigment;
  vec4 a = texture(uDyeA, vUv) * (1.0 - uReplace * img.a), b = texture(uDyeB, vUv), c = texture(uDyeC, vUv);
  b.rgb *= 1.0 - uReplace * img.a;
  outA = a + vec4(z[0], 1.0) * amount;
  outB = vec4(b.rgb + z[1] * amount, max(b.a, img.a * uHeat));
  outC = vec4(c.rgb + mixbox_srgb_to_linear(img.rgb) * img.a * uGlow, c.a + img.a * uFuel);
}`;

/** Image to walls: alpha (or darkness) above one half becomes wall. */
export const imageToObstacle = HEADER + `
uniform sampler2D uImage;
uniform sampler2D uTarget;
out vec4 outColor;
void main() { outColor = vec4(max(texture(uTarget, vUv).r, texture(uImage, vUv).a), 0.0, 0.0, 1.0); }`;

/**
 * Scene shading shared by the bloom prefilter and the final pass: background, pigment (mixbox, Beer-Lambert cover,
 * lit as a relief), light (glow and black-body fire), walls. Returns linear HDR rgb.
 */
const SCENE = `
uniform sampler2D mixbox_lut;
${mixbox.glsl()}
uniform sampler2D uDyeA;
uniform sampler2D uDyeB;
uniform sampler2D uDyeC;
uniform sampler2D uObstacle;
uniform vec2 uDyeTexel;
uniform vec3 uBgTop;        // linear rgb
uniform vec3 uBgBottom;     // linear rgb
uniform float uVignette;
uniform float uDensity;     // pigment optical density
uniform float uRelief;      // how strongly pigment thickness bends the surface normal
uniform float uLighting;    // 0 flat, 1 fully lit
uniform float uGloss;       // specular strength
uniform vec3 uLightDir;
uniform float uFire;        // black-body emission strength
uniform float uGlowGain;    // glow ink brightness
uniform vec3 uWall;         // linear rgb
uniform float uAspect;

vec3 blackbody(float t) {
  // Temperature 0..1+ maps to 900..6500 K; Tanner Helland's fit of the Planck locus (sRGB), then to linear.
  float k = mix(900.0, 6500.0, clamp(t, 0.0, 1.0)) / 100.0;
  float g = clamp(0.39008158 * log(k) - 0.63184144, 0.0, 1.0);
  float b = k <= 19.0 ? 0.0 : clamp(0.54320679 * log(k - 10.0) - 1.19625409, 0.0, 1.0);
  return mixbox_srgb_to_linear(vec3(1.0, g, b));
}

float cover(vec2 uv) { return 1.0 - exp(-uDensity * texture(uDyeA, uv).a); }

// light: the part of the colour that is light (glow, fire, specular highlights); only it blooms, so bright paint on a
// dark backdrop stays paint instead of glowing.
vec3 sceneColor(vec2 uv, out vec3 light) {
  light = vec3(0.0);
  vec3 bg = mix(uBgBottom, uBgTop, uv.y);
  vec2 centred = (uv - 0.5) * vec2(uAspect, 1.0);
  bg *= 1.0 - uVignette * dot(centred, centred);
  vec4 a = texture(uDyeA, uv), b = texture(uDyeB, uv), c = texture(uDyeC, uv);
  vec3 col = bg;
  float k = 1.0 - exp(-uDensity * a.a);
  if (a.a > 1e-4) {
    vec3 conc = a.rgb / a.a;
    vec3 pigment = mixbox_srgb_to_linear(clamp(mixbox_eval_polynomial(conc) + b.rgb / a.a, 0.0, 1.0));
    float hl = cover(uv - vec2(uDyeTexel.x, 0.0)), hr = cover(uv + vec2(uDyeTexel.x, 0.0));
    float hb = cover(uv - vec2(0.0, uDyeTexel.y)), ht = cover(uv + vec2(0.0, uDyeTexel.y));
    vec3 n = normalize(vec3((hl - hr) * uRelief, (hb - ht) * uRelief, 1.0));
    float diffuse = mix(1.0, 0.55 + 0.65 * max(dot(n, uLightDir), 0.0), uLighting);
    float spec = pow(max(dot(n, normalize(uLightDir + vec3(0.0, 0.0, 1.0))), 0.0), 60.0) * uGloss * k;
    col = mix(bg, pigment * diffuse, k) + spec;
    light += vec3(spec);
  }
  float t = b.a;
  vec3 emitted = c.rgb * uGlowGain + blackbody(t * 0.8) * uFire * t * t * smoothstep(0.05, 0.4, t);
  col += emitted;
  light += emitted;
  float o = texture(uObstacle, uv).r;
  if (o > 0.01) {
    float ol = texture(uObstacle, uv - vec2(uDyeTexel.x * 1.5, 0.0)).r, or = texture(uObstacle, uv + vec2(uDyeTexel.x * 1.5, 0.0)).r;
    float ob = texture(uObstacle, uv - vec2(0.0, uDyeTexel.y * 1.5)).r, ot = texture(uObstacle, uv + vec2(0.0, uDyeTexel.y * 1.5)).r;
    vec3 n = normalize(vec3(ol - or, ob - ot, 0.6));
    float shade = 0.45 + 0.75 * max(dot(n, normalize(vec3(-0.5, 0.7, 0.6))), 0.0);
    col = mix(col, uWall * shade, smoothstep(0.2, 0.8, o));
    light *= 1.0 - smoothstep(0.2, 0.8, o);
  }
  return col;
}
`;

/** Bright light in the scene (glow, fire, highlights; not paint) for bloom, with a soft knee. */
export const bloomPrefilter = HEADER + SCENE + `
uniform float uThreshold;
uniform float uKnee;
out vec4 outColor;
void main() {
  vec3 c;
  sceneColor(vUv, c);
  float br = max(c.r, max(c.g, c.b));
  float rq = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  rq = rq * rq / (4.0 * uKnee + 1e-5);
  c *= max(rq, br - uThreshold) / max(br, 1e-4);
  outColor = vec4(c, 1.0);
}`;

/** 4-tap box filter for the bloom pyramid (down and up). */
export const blur = HEADER + `
uniform sampler2D uSource;
uniform vec2 uTexel;
out vec4 outColor;
void main() {
  vec4 s = texture(uSource, vUv + uTexel * vec2(-1.0, -1.0)) + texture(uSource, vUv + uTexel * vec2(1.0, -1.0))
         + texture(uSource, vUv + uTexel * vec2(-1.0, 1.0)) + texture(uSource, vUv + uTexel * vec2(1.0, 1.0));
  outColor = s * 0.25;
}`;

/** Final image: scene + bloom, ACES tone map, sRGB, blue-noise-free hash dither against banding. */
export const display = HEADER + SCENE + `
uniform sampler2D uBloom;
uniform float uBloomGain;
uniform float uExposure;
out vec4 outColor;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 light;
  vec3 c = sceneColor(vUv, light) + texture(uBloom, vUv).rgb * uBloomGain;
  c = aces(c * uExposure);
  c = mixbox_linear_to_srgb(c);
  c += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  outColor = vec4(c, 1.0);
}`;
