/**
 * Procedural matcaps for Penguin Sculpt: a pure shading core that paints a lit sphere into RGBA pixels,
 * a library of named material specs, and thin three.js / DOM glue (textures, thumbnail data URLs).
 *
 * View space: x right, y up, z toward the viewer. A matcap pixel at disk coordinate (x, y) shows the
 * colour of a surface whose view-space normal is n = (x, y, √(1 - x² - y²)).
 * All spec colours are LINEAR rgb; output pixels are sRGB.
 */
import * as THREE from 'three';

const DEFAULT_SAMPLES_PER_AXIS = 2;     // 2×2 supersampling: smooth rims and antialiased disk edges, cheap
const RIM_CLAMP = 0.995;                // pixels outside the disk take the colour at this radius (three samples ≤ 0.99)
const TONEMAP_KNEE = 0.75;              // linear value where the highlight shoulder starts rolling off to white
const FRESNEL_POWER = 5;                // Schlick's approximation exponent
const DIELECTRIC_F0 = 0.04;             // reflectance of plastics, clay, glass at normal incidence
const MIN_ROUGHNESS = 0.02;             // GGX blows up at zero roughness; also the sharpest highlight we want
const ENV_BLUR_BASE = 0.015;            // horizon / panel edge softness of a perfect mirror (anti-aliasing)
const ENV_BLUR_PER_ROUGHNESS = 0.9;     // how much roughness widens horizon and panel edges in reflections
const SRGB_LINEAR_CUTOFF = 0.0031308;   // sRGB transfer function constants (IEC 61966-2-1)
const SRGB_LINEAR_SLOPE = 12.92;
const SRGB_GAMMA = 2.4;
const SRGB_OFFSET = 0.055;
const BYTE_MAX = 255;
const COAT_SPECULAR = 0.16;             // clearcoat highlight strength (≈ 4 × dielectric F0, a crisp white glint)
const TOON_SPOT_THRESHOLD = 0.5;        // GGX value above which the toon highlight spot is drawn
const TOON_SPOT_OPACITY = 0.85;         // toon highlight blends this far toward white

/* ---------------------------------------------------------------- small vector maths (pure) */

/**
 * Pure function. Normalize a 3-vector.
 *
 * @param {number[]} v - [x, y, z], not zero length
 * @returns {number[]} unit vector
 *
 * @example normalize([3, 0, 4]) // [0.6, 0, 0.8]
 */
export function normalize(v) {
  const length = Math.hypot(v[0], v[1], v[2]);
  if (!(length > 0)) throw new Error(`normalize: zero or invalid vector ${JSON.stringify(v)}`);
  return [v[0] / length, v[1] / length, v[2] / length];
}

/**
 * Pure function. Clamp x into [0, 1].
 *
 * @param {number} x
 * @returns {number}
 *
 * @example saturate(1.7) // 1
 * @example saturate(0.25) // 0.25
 */
export function saturate(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

/**
 * Pure function. Hermite smoothstep between edges a and b.
 *
 * @param {number} a - lower edge
 * @param {number} b - upper edge
 * @param {number} x
 * @returns {number} 0..1
 *
 * @example smoothstep(0, 1, 0.5) // 0.5
 * @example smoothstep(0, 1, 0.25) // 0.15625
 */
export function smoothstep(a, b, x) {
  const t = saturate((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/**
 * Pure function. Linear interpolation of two rgb triples.
 *
 * @param {number[]} a - rgb at t = 0
 * @param {number[]} b - rgb at t = 1
 * @param {number} t
 * @returns {number[]} rgb
 *
 * @example mixRgb([0, 0, 0], [1, 0.5, 0], 0.5) // [0.5, 0.25, 0]
 */
export function mixRgb(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/* ---------------------------------------------------------------- colour transforms (pure) */

/**
 * Pure function. Encode one linear channel with the sRGB transfer function.
 *
 * @param {number} c - linear value 0..1
 * @returns {number} sRGB value 0..1
 *
 * @example linearToSrgb(0.5) // ≈ 0.7354
 * @example linearToSrgb(0.2140) // ≈ 0.5
 */
export function linearToSrgb(c) {
  const x = saturate(c);
  return x <= SRGB_LINEAR_CUTOFF ? x * SRGB_LINEAR_SLOPE : (1 + SRGB_OFFSET) * x ** (1 / SRGB_GAMMA) - SRGB_OFFSET;
}

/**
 * Pure function. Soft highlight shoulder: identity below TONEMAP_KNEE, then an exponential roll-off toward 1.
 * Per channel, so very bright highlights desaturate toward white like film.
 *
 * @param {number} x - linear HDR value ≥ 0
 * @returns {number} linear value in [0, 1)
 *
 * @example tonemapChannel(0.5) // 0.5
 * @example tonemapChannel(2) // ≈ 0.9983
 */
export function tonemapChannel(x) {
  if (x <= TONEMAP_KNEE) return Math.max(0, x);
  const headroom = 1 - TONEMAP_KNEE;
  return TONEMAP_KNEE + headroom * (1 - Math.exp(-(x - TONEMAP_KNEE) / headroom));
}

/* ---------------------------------------------------------------- spec defaults */

/** Studio lighting rig shared by most specs: warm key top-left, cool fill right, crisp back rim, warm floor bounce. */
export const STUDIO_LIGHTS = [
  { dir: [-0.55, 0.62, 0.56], color: [1.0, 0.95, 0.88], intensity: 1.0, wrap: 0.2, specular: 1 },
  { dir: [0.8, -0.05, 0.6], color: [0.72, 0.82, 1.0], intensity: 0.22, wrap: 0.5, specular: 0.3 },
  { dir: [0.62, 0.5, -0.6], color: [0.95, 0.97, 1.0], intensity: 0.55, wrap: 0, specular: 0.7 },
  { dir: [0.0, -1.0, 0.25], color: [1.0, 0.86, 0.7], intensity: 0.08, wrap: 0.6, specular: 0 },
];

/** Studio reflection environment (direction space; also used by environments.js for thumbnails). */
export const STUDIO_ENV = {
  zenith: [0.78, 0.8, 0.84], horizon: [0.24, 0.25, 0.28], groundHorizon: [0.015, 0.015, 0.018], ground: [0.2, 0.18, 0.16],
  horizonBlur: 0.02, tilt: 0.35,   // tilt: radians the reflection camera looks down, so the horizon curves
  panels: [
    { dir: [-0.5, 0.62, 0.6], halfSize: [0.45, 0.3], color: [1.0, 0.96, 0.9], intensity: 3.2 },
    { dir: [0.85, 0.1, 0.5], halfSize: [0.08, 0.6], color: [0.8, 0.88, 1.0], intensity: 1.6 },
    { dir: [0.62, 0.45, -0.65], halfSize: [0.12, 0.5], color: [1.0, 1.0, 1.0], intensity: 2.2 },
  ],
};

const DEFAULT_SPEC = {
  albedo: [0.5, 0.5, 0.5],
  lights: STUDIO_LIGHTS,
  ambientSky: [0.1, 0.11, 0.13],   // hemisphere ambient, multiplied by albedo
  ambientGround: [0.04, 0.035, 0.03],
  roughness: 0.5,
  f0: DIELECTRIC_F0,               // number or rgb; metals use their tint
  metal: false,                    // metals: no diffuse, reflections tinted by f0
  specular: 1,                     // scale on light highlights
  env: STUDIO_ENV,
  envStrength: 0,                  // scale on reflections of env (0 = none)
  clearcoat: 0,                    // strength of a glossy white top layer
  clearcoatRoughness: 0.08,
  rimColor: [1, 1, 1],             // Fresnel rim glow (added)
  rimStrength: 0,
  rimPower: 3,
  edgeDarken: 0,                   // occlusion-like darkening toward grazing angles
  edgePower: 2,
  glowColor: [1, 1, 1],            // translucent inner glow, strongest facing the viewer (jade, wax)
  glowStrength: 0,
  glowPower: 2,
  sssColor: [1, 0.4, 0.25],        // subsurface: tinted wide-wrap light in the terminator
  sssStrength: 0,
  sssWrap: 0.8,
  iridescence: 0,                  // pearl-like hue shift with view angle
  iridescenceColors: [[1, 0.85, 0.9], [0.85, 0.95, 1], [0.9, 1, 0.88]],
  toonBands: 0,                    // > 0: cel shading with this many diffuse bands
  toonSoftness: 0.02,
  toonShadow: [0.45, 0.42, 0.55],  // band floor colour multiplier (cool shadows)
  toonOutline: 0,                  // width of a dark ink rim in (1 - n·v) units
  toonOutlineColor: [0.03, 0.03, 0.05],
  exposure: 1,
  normal: false,                   // true: colour = normal * 0.5 + 0.5 (a "normal" matcap)
};

/**
 * Pure function. Fill missing spec fields with defaults and precompute light / panel frames.
 *
 * @param {object} spec - partial matcap spec (see DEFAULT_SPEC for fields)
 * @returns {object} complete spec with normalized light dirs and panel tangent frames
 *
 * @example resolveSpec({ albedo: [1, 0, 0] }).roughness // 0.5
 * @example resolveSpec({ lights: [{ dir: [0, 0, 2], color: [1, 1, 1], intensity: 1, wrap: 0 }] }).lights[0].dir // [0, 0, 1]
 */
export function resolveSpec(spec) {
  const unknown = Object.keys(spec).filter((key) => !(key in DEFAULT_SPEC));
  if (unknown.length) throw new Error(`resolveSpec: unknown matcap spec fields ${unknown.join(', ')}`);
  const full = { ...DEFAULT_SPEC, ...spec };
  const f0 = typeof full.f0 === 'number' ? [full.f0, full.f0, full.f0] : full.f0;
  return {
    ...full,
    f0,
    roughness: Math.max(MIN_ROUGHNESS, full.roughness),
    clearcoatRoughness: Math.max(MIN_ROUGHNESS, full.clearcoatRoughness),
    lights: full.lights.map((light) => ({ specular: 1, ...light, dir: normalize(light.dir) })),
    env: resolveEnv(full.env),
  };
}

/**
 * Pure function. Precompute the gnomonic tangent frame (u right, v up, w forward) of every env panel.
 *
 * @param {object} env - {zenith, horizon, groundHorizon, ground, horizonBlur, panels: [{dir, halfSize, color, intensity}]}
 * @returns {object} env whose panels also carry {w, u, v} unit vectors
 *
 * @example resolveEnv({ ...STUDIO_ENV, panels: [{ dir: [0, 0, 1], halfSize: [1, 1], color: [1, 1, 1], intensity: 1 }] }).panels[0].u // [1, 0, 0]
 */
export function resolveEnv(env) {
  return { tilt: 0, ...env, panels: env.panels.map((panel) => ({ ...panel, ...panelFrame(panel.dir) })) };
}

/**
 * Pure function. Tangent frame facing direction dir: w = dir, u = horizontal right (up × w), v = w × u.
 * environments.js places its 3D panels with the same frame so reflections and thumbnails agree.
 *
 * @param {number[]} dir - direction from the origin toward the panel centre
 * @returns {{w: number[], u: number[], v: number[]}}
 *
 * @example panelFrame([0, 0, 1]) // {w: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0]}
 */
export function panelFrame(dir) {
  const w = normalize(dir);
  const up = Math.abs(w[1]) > 0.999 ? [0, 0, -1] : [0, 1, 0];   // straight up/down: any horizontal reference works
  const u = normalize([up[1] * w[2] - up[2] * w[1], up[2] * w[0] - up[0] * w[2], up[0] * w[1] - up[1] * w[0]]);
  const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
  return { w, u, v };
}

/* ---------------------------------------------------------------- environment radiance (pure) */

/**
 * Pure function. Dome gradient colour (no panels) for a unit direction: ground → horizon band → zenith.
 *
 * @param {object} env - resolved env
 * @param {number} y - direction's up component, -1..1
 * @param {number} blur - half-width of the horizon transition
 * @returns {number[]} linear rgb
 *
 * @example skyGradient(STUDIO_ENV, 1, 0.02) // STUDIO_ENV.zenith
 * @example skyGradient(STUDIO_ENV, -1, 0.02) // STUDIO_ENV.ground
 */
export function skyGradient(env, y, blur) {
  const sky = mixRgb(env.horizon, env.zenith, Math.sqrt(saturate(y)));
  const ground = mixRgb(env.groundHorizon, env.ground, Math.sqrt(saturate(-y)));
  return mixRgb(ground, sky, smoothstep(-blur, blur, y));
}

/**
 * Pure function. Radiance seen along unit direction dir in a procedural studio env, blurred by roughness.
 *
 * @param {object} env - resolved env (see resolveEnv)
 * @param {number[]} dir - unit direction
 * @param {number} roughness - 0 mirror .. 1 very blurry
 * @returns {number[]} linear HDR rgb
 *
 * @example environmentRadiance(resolveEnv(STUDIO_ENV), [0, 1, 0], 0) // ≈ STUDIO_ENV.zenith
 * @example environmentRadiance(resolveEnv(STUDIO_ENV), normalize([-0.5, 0.62, 0.6]), 0)[0] // ≈ 2.95 (inside the key softbox, intensity 3.2)
 */
export function environmentRadiance(env, dir, roughness) {
  const blur = env.horizonBlur + ENV_BLUR_BASE + roughness * ENV_BLUR_PER_ROUGHNESS;
  const out = skyGradient(env, dir[1], blur);
  for (const panel of env.panels) {
    const facing = dir[0] * panel.w[0] + dir[1] * panel.w[1] + dir[2] * panel.w[2];
    if (facing <= 0) continue;
    const px = (dir[0] * panel.u[0] + dir[1] * panel.u[1] + dir[2] * panel.u[2]) / facing;
    const py = (dir[0] * panel.v[0] + dir[1] * panel.v[1] + dir[2] * panel.v[2]) / facing;
    const soft = ENV_BLUR_BASE + roughness * ENV_BLUR_PER_ROUGHNESS;
    const coverage = (1 - smoothstep(panel.halfSize[0] - soft, panel.halfSize[0] + soft, Math.abs(px)))
      * (1 - smoothstep(panel.halfSize[1] - soft, panel.halfSize[1] + soft, Math.abs(py)));
    // Blurring spreads the panel's energy over a larger area: dim it so rough metals don't glow.
    const spread = (panel.halfSize[0] * panel.halfSize[1]) / ((panel.halfSize[0] + soft) * (panel.halfSize[1] + soft));
    const weight = coverage * spread * panel.intensity;
    for (let c = 0; c < 3; c++) out[c] = out[c] * (1 - coverage) + panel.color[c] * weight;
  }
  return out;
}

/* ---------------------------------------------------------------- shading (pure) */

/**
 * Pure function. Schlick Fresnel per channel.
 *
 * @param {number[]} f0 - rgb reflectance at normal incidence
 * @param {number} cosTheta - cosine between view and half (or normal) vector
 * @returns {number[]} rgb reflectance
 *
 * @example fresnel([0.04, 0.04, 0.04], 1) // [0.04, 0.04, 0.04]
 * @example fresnel([0.04, 0.04, 0.04], 0) // [1, 1, 1]
 */
export function fresnel(f0, cosTheta) {
  const k = (1 - saturate(cosTheta)) ** FRESNEL_POWER;
  return [f0[0] + (1 - f0[0]) * k, f0[1] + (1 - f0[1]) * k, f0[2] + (1 - f0[2]) * k];
}

/**
 * Pure function. GGX specular lobe (D·G·π / 4(n·v)) for one light, without Fresnel, from view (0, 0, 1).
 *
 * @param {number[]} n - unit normal
 * @param {number[]} l - unit direction toward the light
 * @param {number} roughness - perceptual roughness (alpha = roughness²)
 * @returns {number} scalar highlight intensity (n·l already folded in)
 *
 * @example ggxSpecular([0, 0, 1], [0, 0, 1], 0.5) // 4 (peak of a medium lobe)
 * @example ggxSpecular([0, 0, 1], [0, 0, -1], 0.5) // 0 (light behind the surface)
 */
export function ggxSpecular(n, l, roughness) {
  const nl = n[0] * l[0] + n[1] * l[1] + n[2] * l[2];
  const nv = n[2];
  if (nl <= 0 || nv <= 0) return 0;
  const h = normalize([l[0], l[1], l[2] + 1]);
  const nh = n[0] * h[0] + n[1] * h[1] + n[2] * h[2];
  const alpha = roughness * roughness;
  const a2 = alpha * alpha;
  const denom = nh * nh * (a2 - 1) + 1;
  const d = a2 / (Math.PI * denom * denom);
  const k = alpha / 2;
  const g = (nl / (nl * (1 - k) + k)) * (nv / (nv * (1 - k) + k));
  return (Math.PI * d * g) / (4 * nv);
}

/**
 * Pure function. Wrapped Lambert: light reaches past the terminator by `wrap` (0 = plain Lambert).
 *
 * @param {number} nl - n·l
 * @param {number} wrap - 0..1
 * @returns {number}
 *
 * @example wrapDiffuse(0, 0) // 0
 * @example wrapDiffuse(0, 0.5) // ≈ 0.3333
 */
export function wrapDiffuse(nl, wrap) {
  return saturate((nl + wrap) / (1 + wrap));
}

/**
 * Pure function. Cel-shading quantizer: maps 0..1 light onto `bands` flat levels 0, 1/(bands-1), ..., 1
 * with soft edges between them.
 *
 * @param {number} x - light amount 0..1
 * @param {number} bands - number of flat tones (≥ 2: shadow and lit)
 * @param {number} softness - edge width in light units
 * @returns {number} 0..1
 *
 * @example toonStep(0.2, 3, 0.02) // 0 (shadow tone)
 * @example toonStep(0.5, 3, 0.02) // 0.5 (mid tone)
 * @example toonStep(0.9, 3, 0.02) // 1 (lit tone)
 */
export function toonStep(x, bands, softness) {
  if (!(bands >= 2)) throw new Error(`toonStep: bands must be ≥ 2 (shadow and lit tones), got ${bands}`);
  const scaled = saturate(x) * bands;
  const index = Math.min(bands - 1, Math.floor(scaled));
  const edge = index < bands - 1 ? smoothstep(1 - softness * bands, 1, scaled - index) : 0;
  return (index + edge) / (bands - 1);
}

/**
 * Pure function. Linear HDR colour of a sphere point with view-space normal n under a resolved spec.
 *
 * @param {object} s - resolved spec (see resolveSpec)
 * @param {number[]} n - unit view-space normal, n[2] ≥ 0
 * @returns {number[]} linear HDR rgb (normal specs return display values 0..1 instead)
 *
 * @example shadeNormal(resolveSpec({ normal: true }), [0, 0, 1]) // [0.5, 0.5, 1]
 * @example shadeNormal(resolveSpec({}), [0, 0, 1])[0] > shadeNormal(resolveSpec({}), [0.9, -0.3, 0.3])[0] // true (key light from the top left)
 */
export function shadeNormal(s, n) {
  if (s.normal) return [n[0] * 0.5 + 0.5, n[1] * 0.5 + 0.5, n[2] * 0.5 + 0.5];
  const nv = n[2];
  const grazing = 1 - nv;
  if (s.toonBands > 0) return shadeToon(s, n);

  // Lights: diffuse (with optional subsurface wrap) and GGX highlights.
  const diffuse = [0, 0, 0];
  const highlight = [0, 0, 0];
  let coatSpec = 0;
  for (const light of s.lights) {
    const nl = n[0] * light.dir[0] + n[1] * light.dir[1] + n[2] * light.dir[2];
    const lit = wrapDiffuse(nl, light.wrap);
    const scatter = Math.max(0, wrapDiffuse(nl, s.sssWrap) - lit);   // extra light only subsurface scattering reaches
    const spec = ggxSpecular(n, light.dir, s.roughness) * s.specular * light.specular * light.intensity;
    if (s.clearcoat > 0) coatSpec += ggxSpecular(n, light.dir, s.clearcoatRoughness) * light.specular * light.intensity;
    for (let c = 0; c < 3; c++) {
      diffuse[c] += light.color[c] * light.intensity * (lit + scatter * s.sssStrength * s.sssColor[c]);
      highlight[c] += light.color[c] * spec;
    }
  }
  const ambient = mixRgb(s.ambientGround, s.ambientSky, n[1] * 0.5 + 0.5);

  // Reflection of the environment along r = reflect(-v, n), tilted as if the camera looked slightly down.
  const r = tiltX([2 * nv * n[0], 2 * nv * n[1], 2 * nv * nv - 1], s.env.tilt);
  const envColor = s.envStrength > 0 ? environmentRadiance(s.env, r, s.roughness) : [0, 0, 0];
  const coatEnv = s.clearcoat > 0 ? environmentRadiance(s.env, r, s.clearcoatRoughness) : [0, 0, 0];
  const fView = fresnel(s.f0, nv);
  const coatF = s.clearcoat * fresnel([DIELECTRIC_F0, DIELECTRIC_F0, DIELECTRIC_F0], nv)[0];

  const iriT = grazing * (s.iridescenceColors.length - 1);
  const iriIndex = Math.min(s.iridescenceColors.length - 2, Math.floor(iriT));
  const iri = mixRgb([1, 1, 1], mixRgb(s.iridescenceColors[iriIndex], s.iridescenceColors[iriIndex + 1], iriT - iriIndex), s.iridescence);

  const occlusion = 1 - s.edgeDarken * grazing ** s.edgePower;
  const rim = s.rimStrength * grazing ** s.rimPower;
  const glow = s.glowStrength * nv ** s.glowPower;
  const out = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const body = s.metal ? 0 : (s.albedo[c] * iri[c] * (diffuse[c] + ambient[c]) + glow * s.glowColor[c]) * (1 - fView[c]);
    const shine = highlight[c] * (s.metal ? fView[c] : 1);   // dielectric highlight strength is set by `specular`
    const reflection = envColor[c] * fView[c] * s.envStrength * (s.metal ? 1 : iri[c]);
    const base = (body + reflection) * occlusion + shine + rim * s.rimColor[c];
    const coat = coatF * coatEnv[c] + s.clearcoat * coatSpec * COAT_SPECULAR;
    out[c] = (base * (1 - coatF) + coat) * s.exposure;
  }
  return out;
}

/**
 * Pure function. Cel-shaded colour: flat diffuse bands from the key light (lights[0]) only, a hard white
 * highlight spot, and a dark ink outline at grazing angles.
 *
 * @param {object} s - resolved spec with toonBands > 0
 * @param {number[]} n - unit view-space normal
 * @returns {number[]} linear rgb
 *
 * @example shadeToon(resolveSpec({ toonBands: 3, toonOutline: 0.3 }), [0.99, 0, 0.14]) // ≈ toonOutlineColor (ink at the rim)
 */
export function shadeToon(s, n) {
  const key = s.lights[0];
  const nl = n[0] * key.dir[0] + n[1] * key.dir[1] + n[2] * key.dir[2];
  const band = toonStep(wrapDiffuse(nl, key.wrap), s.toonBands, s.toonSoftness);
  const tint = mixRgb(s.toonShadow, [1, 1, 1], band);
  const spot = smoothstep(TOON_SPOT_THRESHOLD - s.toonSoftness, TOON_SPOT_THRESHOLD + s.toonSoftness, ggxSpecular(n, key.dir, s.roughness));
  const ink = smoothstep(s.toonOutline - s.toonSoftness, s.toonOutline + s.toonSoftness, n[2]);
  const flat = mixRgb([0, 1, 2].map((c) => s.albedo[c] * tint[c] * s.exposure), [1, 1, 1], spot * TOON_SPOT_OPACITY);
  return mixRgb(s.toonOutlineColor, flat, ink);
}

/**
 * Pure function. Rotate a vector about the x axis by angle (positive tips +z toward -y: a camera looking down).
 *
 * @param {number[]} v - [x, y, z]
 * @param {number} angle - radians
 * @returns {number[]}
 *
 * @example tiltX([0, 0, 1], Math.PI / 2) // ≈ [0, -1, 0]
 */
export function tiltX(v, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
}

/* ---------------------------------------------------------------- rasterizer (pure) */

/**
 * Pure function. Render a matcap spec into sRGB RGBA pixels (row 0 = top, like an image file).
 * Each pixel averages samplesPerAxis² sub-samples. Outside the unit disk: 'edge' fills with the rim colour
 * (for textures: three samples close to the rim at grazing angles, so no dark halo), 'transparent' gives an
 * antialiased disk on alpha 0 (for UI thumbnails).
 *
 * @param {object} spec - partial matcap spec
 * @param {number} size - width = height in pixels
 * @param {{outside?: 'edge'|'transparent', samplesPerAxis?: number}} [options]
 * @returns {Uint8ClampedArray} size*size*4 RGBA, sRGB
 *
 * @example renderMatcapPixels(MATCAPS[0].spec, 64).length // 16384
 * @example renderMatcapPixels({ normal: true }, 2, { samplesPerAxis: 1 }).slice(0, 4) // [64, 191, 218, 255] (top-left = normal (-0.5, 0.5, 0.707))
 */
export function renderMatcapPixels(spec, size, options = {}) {
  const { outside = 'edge', samplesPerAxis = DEFAULT_SAMPLES_PER_AXIS } = options;
  if (!(Number.isInteger(size) && size > 0)) throw new Error(`renderMatcapPixels: size must be a positive integer, got ${size}`);
  if (outside !== 'edge' && outside !== 'transparent') throw new Error(`renderMatcapPixels: outside must be 'edge' or 'transparent', got ${outside}`);
  const s = resolveSpec(spec);
  const pixels = new Uint8ClampedArray(size * size * 4);
  const sampleCount = samplesPerAxis * samplesPerAxis;
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const sum = [0, 0, 0];
      let inside = 0;
      for (let sy = 0; sy < samplesPerAxis; sy++) {
        for (let sx = 0; sx < samplesPerAxis; sx++) {
          let x = ((col + (sx + 0.5) / samplesPerAxis) / size) * 2 - 1;
          let y = 1 - ((row + (sy + 0.5) / samplesPerAxis) / size) * 2;
          const radius = Math.hypot(x, y);
          if (radius >= 1 && outside === 'transparent') continue;
          if (radius > RIM_CLAMP) { x *= RIM_CLAMP / radius; y *= RIM_CLAMP / radius; }
          const color = displayColor(s, [x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))]);
          sum[0] += color[0]; sum[1] += color[1]; sum[2] += color[2];
          inside++;
        }
      }
      const offset = (row * size + col) * 4;
      const divisor = Math.max(1, inside);
      pixels[offset] = Math.round((sum[0] / divisor) * BYTE_MAX);
      pixels[offset + 1] = Math.round((sum[1] / divisor) * BYTE_MAX);
      pixels[offset + 2] = Math.round((sum[2] / divisor) * BYTE_MAX);
      pixels[offset + 3] = Math.round((inside / sampleCount) * BYTE_MAX);
    }
  }
  return pixels;
}

/**
 * Pure function. Display (sRGB 0..1) colour of normal n: shade, tonemap, encode. Normal specs skip the transfer.
 *
 * @param {object} s - resolved spec
 * @param {number[]} n - unit view-space normal
 * @returns {number[]} sRGB rgb 0..1
 *
 * @example displayColor(resolveSpec({ normal: true }), [0, 0, 1]) // [0.5, 0.5, 1]
 */
export function displayColor(s, n) {
  const linear = shadeNormal(s, n);
  if (s.normal) return linear;
  return linear.map((c) => linearToSrgb(tonemapChannel(c)));
}

/**
 * Pure function. Reverse the row order of size×size RGBA pixels (image rows top-down ↔ GL rows bottom-up).
 *
 * @param {Uint8ClampedArray} pixels - size*size*4
 * @param {number} size
 * @returns {Uint8ClampedArray} new array
 *
 * @example flipRows(new Uint8ClampedArray([1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4]), 2) // rows [3 4] then [1 2]
 */
export function flipRows(pixels, size) {
  const rowBytes = size * 4;
  const out = new Uint8ClampedArray(pixels.length);
  for (let row = 0; row < size; row++) out.set(pixels.subarray(row * rowBytes, (row + 1) * rowBytes), (size - 1 - row) * rowBytes);
  return out;
}

/* ---------------------------------------------------------------- the library */

const WARM_RIM = [1.0, 0.82, 0.7];
const COOL_RIM = [0.75, 0.85, 1.0];

/** A sculptor's matcap library. Each spec only lists what differs from DEFAULT_SPEC. */
export const MATCAPS = [
  { id: 'red-clay', name: 'Red Clay', spec: {
    albedo: [0.42, 0.085, 0.04], roughness: 0.6, specular: 0.22, edgeDarken: 0.45, edgePower: 2.2,
    rimColor: WARM_RIM, rimStrength: 0.1, sssColor: [1, 0.3, 0.15], sssStrength: 0.3, sssWrap: 0.6 } },
  { id: 'grey-clay', name: 'Grey Clay', spec: {
    albedo: [0.3, 0.3, 0.31], roughness: 0.6, specular: 0.22, edgeDarken: 0.45, edgePower: 2.2,
    rimColor: COOL_RIM, rimStrength: 0.08 } },
  { id: 'slate', name: 'Slate', spec: {
    albedo: [0.12, 0.17, 0.26], roughness: 0.55, specular: 0.35, edgeDarken: 0.3,
    rimColor: [0.6, 0.8, 1.0], rimStrength: 0.2, rimPower: 2.5 } },
  { id: 'terracotta', name: 'Terracotta', spec: {
    albedo: [0.55, 0.17, 0.06], roughness: 0.95, specular: 0.12, edgeDarken: 0.25,
    rimColor: [1.0, 0.72, 0.55], rimStrength: 0.2, rimPower: 1.8 } },
  { id: 'porcelain', name: 'Porcelain', spec: {
    albedo: [0.78, 0.8, 0.84], roughness: 0.3, specular: 0.3, envStrength: 1, clearcoat: 1, clearcoatRoughness: 0.04,
    sssColor: [0.6, 0.75, 1.0], sssStrength: 0.35, sssWrap: 0.7, ambientSky: [0.14, 0.16, 0.2], edgeDarken: 0.1 } },
  { id: 'jade', name: 'Jade', spec: {
    albedo: [0.01, 0.12, 0.05], roughness: 0.3, specular: 0.35, envStrength: 1, clearcoat: 0.9, clearcoatRoughness: 0.05,
    sssColor: [0.2, 1.0, 0.5], sssStrength: 1, sssWrap: 1, glowColor: [0.25, 0.7, 0.2], glowStrength: 0.9, glowPower: 3,
    ambientSky: [0.1, 0.14, 0.12], edgeDarken: 0.7, edgePower: 1.5 } },
  { id: 'pearl', name: 'Pearl', spec: {
    albedo: [0.78, 0.76, 0.75], roughness: 0.32, specular: 0.45, envStrength: 1.2, clearcoat: 0.5,
    iridescence: 1, iridescenceColors: [[1.0, 0.97, 0.95], [1.0, 0.86, 0.92], [0.82, 0.88, 1.0], [0.8, 1.0, 0.92]],
    sssColor: [1.0, 0.85, 0.85], sssStrength: 0.3, ambientSky: [0.16, 0.16, 0.18] } },
  { id: 'wax', name: 'Wax', spec: {
    albedo: [0.6, 0.42, 0.2], roughness: 0.5, specular: 0.2, sssColor: [1.0, 0.45, 0.15], sssStrength: 1, sssWrap: 1,
    glowColor: [0.7, 0.42, 0.14], glowStrength: 0.35, glowPower: 1.5, rimColor: [1.0, 0.7, 0.35], rimStrength: 0.1, rimPower: 2, edgeDarken: 0.35 } },
  { id: 'skin', name: 'Skin', spec: {
    albedo: [0.56, 0.3, 0.21], roughness: 0.5, specular: 0.3, sssColor: [1.0, 0.25, 0.15], sssStrength: 0.8, sssWrap: 0.85,
    rimColor: [1.0, 0.75, 0.65], rimStrength: 0.1, edgeDarken: 0.25 } },
  { id: 'gold', name: 'Gold', spec: {
    metal: true, albedo: [1.0, 0.72, 0.3], f0: [1.0, 0.74, 0.3], roughness: 0.2, envStrength: 1, specular: 0.8 } },
  { id: 'chrome', name: 'Chrome', spec: {
    metal: true, albedo: [0.95, 0.95, 0.96], f0: [0.9, 0.91, 0.93], roughness: 0.03, envStrength: 1, specular: 0.5 } },
  { id: 'bronze', name: 'Bronze', spec: {
    metal: true, albedo: [0.75, 0.45, 0.25], f0: [0.7, 0.42, 0.22], roughness: 0.42, envStrength: 1, specular: 0.7, edgeDarken: 0.25 } },
  { id: 'obsidian', name: 'Obsidian', spec: {
    albedo: [0.01, 0.01, 0.013], roughness: 0.1, specular: 0.6, envStrength: 1, clearcoat: 1, clearcoatRoughness: 0.03,
    rimColor: [0.55, 0.6, 0.8], rimStrength: 0.06 } },
  { id: 'toon', name: 'Toon', spec: {
    albedo: [0.9, 0.68, 0.5], roughness: 0.22, toonBands: 3, toonSoftness: 0.02, toonShadow: [0.5, 0.42, 0.68],
    toonOutline: 0.32, toonOutlineColor: [0.04, 0.03, 0.07] } },
  { id: 'normal', name: 'Normal', spec: { normal: true } },
];

/**
 * Query. Look up a matcap entry by id (reads the MATCAPS library).
 *
 * @param {string} id
 * @returns {{id: string, name: string, spec: object}}
 */
export function getMatcap(id) {
  const entry = MATCAPS.find((matcap) => matcap.id === id);
  if (!entry) throw new Error(`Unknown matcap "${id}". Known: ${MATCAPS.map((matcap) => matcap.id).join(', ')}`);
  return entry;
}

/* ---------------------------------------------------------------- browser glue */

const textureCache = new Map();
const thumbnailCache = new Map();

/**
 * Near-pure function (memoized in a module cache). A three.js sRGB DataTexture for matcap `id`, for
 * MeshMatcapMaterial.matcap. Do not dispose the returned texture; it is shared.
 *
 * @param {string} id - a MATCAPS id
 * @param {number} [size=256]
 * @returns {THREE.DataTexture}
 */
export function matcapTexture(id, size = 256) {
  const key = `${id}@${size}`;
  if (!textureCache.has(key)) {
    const pixels = flipRows(renderMatcapPixels(getMatcap(id).spec, size), size);   // DataTexture row 0 = bottom (v = 0)
    const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    textureCache.set(key, texture);
  }
  return textureCache.get(key);
}

/**
 * Query. PNG data URL of sRGB RGBA pixels, via a DOM canvas (browser only).
 *
 * @param {Uint8ClampedArray} pixels - size*size*4, row 0 = top
 * @param {number} size
 * @returns {string} 'data:image/png;base64,...'
 */
export function pixelsToDataURL(pixels, size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  canvas.getContext('2d').putImageData(new ImageData(pixels, size, size), 0, 0);
  return canvas.toDataURL('image/png');
}

/**
 * Near-pure function (memoized in a module cache; uses a DOM canvas). Thumbnail of matcap `id` as a PNG data URL:
 * an antialiased sphere on a transparent background, for square tile buttons.
 *
 * @param {string} id - a MATCAPS id
 * @param {number} [size=64]
 * @returns {string} data URL
 */
export function matcapThumbnailURL(id, size = 64) {
  const key = `${id}@${size}`;
  if (!thumbnailCache.has(key)) {
    const pixels = renderMatcapPixels(getMatcap(id).spec, size, { outside: 'transparent', samplesPerAxis: 4 });
    thumbnailCache.set(key, pixelsToDataURL(pixels, size));
  }
  return thumbnailCache.get(key);
}
