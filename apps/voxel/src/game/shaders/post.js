/**
 * Post pass: the scene is drawn into a half-float (HDR) target with a depth texture, then
 *   1. (water) a copy of the colour with the linear depth in alpha, which the water shader reads for refraction and reflection,
 *   2. (ssao) screen-space ambient occlusion from the depth, at half size,
 *   3. (rays) volumetric light shafts: a march along each view ray through the shadow map, at half size,
 *   4. (bloom) bright pass into a small buffer (1/BLOOM_DIVISOR of the screen) and a separable blur,
 *   5. (sun) how much of the sun's disc the depth buffer leaves open (sky), into a 1x1 target, eased over frames: shafts and sun rays
 *      scale by it, so a mountain, near or far (the far land is in the depth buffer, not in the shadow maps), puts them out,
 *   6. composite to the screen: scene * occlusion + bloom + shafts, vignette, underwater wobble, then tone mapping and output encoding.
 * Steps 2, 3 and 5 read the scene depth, so they run in `prepare`, before the held item is drawn (it clears the depth so it never pokes into
 * walls); `finish` runs the rest after it. The held item's own depth is then all the depth buffer holds, which masks it from occlusion and shafts.
 * The small buffers are read with nearest filtering where that suits the voxel look (bloom, shafts): glow comes out as blocks of pixels.
 * Heat shimmer (a biome's `heat`, shaders/heat.js) adds a half size step in `prepare`: the screen offset of every pixel from its world position, which the composite reads. It
 * runs only while the heat is above 0.
 * Photo mode adds a step between 1 and 2: depth of field, a blur of the scene colour by distance from the focus, which the composite reads instead of the scene.
 * Each step is a feature switch (`setFeatures`); with all off the pass is not used and the scene draws straight to the screen.
 */
import * as THREE from "three";
import {SHADOW_GLSL} from "./shadow.js";
import {SKY_DEPTH} from "./constants.js";
import {HEAT_GLSL} from "./heat.js";

/** The bloom buffer is this many times smaller than the screen in each direction; the occlusion and shaft buffers use HALF. */
const BLOOM_DIVISOR = 6, HALF = 2;
/** Depth of field (photo mode): taps of the blur gather over the circle of confusion, and the weight floor of a tap that does not reach the pixel. */
const DOF_TAPS = 32, DOF_MIN_REACH = 0.0001;
/** Steps of the sun ray march (taps on the small buffer) when there are no shadow maps to march through. */
const RAY_STEPS = 14;
/** Brightness (max colour channel, linear HDR) where the bright pass starts and reaches full strength. Above what sunlit white surfaces reach (about 1.1), so only emission and sun glints bloom, not sand, salt and snow. */
const BRIGHT_FROM = 1.3, BRIGHT_FULL = 2.4;
/** Strengths of bloom and sun rays, and how dark the screen corners get. */
const BLOOM_STRENGTH = 0.4, RAY_STRENGTH = 0.4, VIGNETTE_STRENGTH = 0.22;
/** SSAO: samples per pixel, sample radius in blocks, depth bias in blocks, strength (0..1 of the darkening applied). */
const AO_SAMPLES = 10, AO_RADIUS = 0.9, AO_BIAS = 0.04, AO_STRENGTH = 0.85;
/**
 * SSAO fades out between these distances (blocks) and is not computed past the second. The depth buffer (24 bits, near 0.06) steps by more than AO_BIAS
 * from about 150 blocks out (a step is distance squared over near times 2^24), so the occlusion test read the steps as occlusion: static horizontal and
 * vertical streaks on far ground and walls, and on the cloud volume's box. A block under 2 pixels has no visible occlusion anyway. Saves the samples there.
 */
const AO_FADE_FROM = 48, AO_FADE_TO = 96;
/** Volumetric shafts: steps along the view ray, longest ray in blocks, fog density per block, extra density from the morning mist, anisotropy of the scattering, strength. */
const SHAFT_STEPS = 16, SHAFT_RANGE = 90, SHAFT_DENSITY = 0.012, SHAFT_MIST = 0.02, SHAFT_ANISOTROPY = 0.6, SHAFT_STRENGTH = 0.1;
/** Sun visibility: taps on a ring pattern over the sun's disc, the disc radius (share of the screen height, a little wider than the drawn sun
 * and its first halo), how far past the screen edge (share of the screen) the sun may be and still be measured, and the easing time (s). */
const VIS_TAPS = 16, VIS_RADIUS = 0.03, VIS_MARGIN = 0.02, VIS_EASE_S = 0.12;
/**
 * Pure function. Whether the sun visibility can be measured for a light at this projected point: in front of the eye and its centre on the
 * screen or within VIS_MARGIN of it.
 * @param {{x: number, y: number, z: number}} ndc - normalised device coordinates of the light (THREE.Vector3.project)
 * @returns {boolean}
 * @example lightMeasurable({x: 0.2, y: -0.5, z: 0.9}) // true
 * @example lightMeasurable({x: 1.3, y: 0, z: 0.9}) // false (off the right edge)
 * @example lightMeasurable({x: 0, y: 0, z: 1.2}) // false (behind the eye)
 */
export const lightMeasurable = ndc => ndc.z < 1 && Math.abs(ndc.x) <= 1 + 2 * VIS_MARGIN && Math.abs(ndc.y) <= 1 + 2 * VIS_MARGIN;

const FULLSCREEN_VERT = `
out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** GLSL. View-space position of a pixel from its depth (needs uInvProj) and the depth to linear view distance. */
const DEPTH_GLSL = `
uniform mat4 uInvProj;
uniform float uNear, uFar;
vec3 viewPos(vec2 uv, float d) { vec4 p = uInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
float linearDepth(float d) { return 2.0 * uNear * uFar / (uFar + uNear - (d * 2.0 - 1.0) * (uFar - uNear)); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

const COPY_FRAG = `
precision highp float; precision highp sampler2D;
layout(location = 0) out highp vec4 outColor;
uniform sampler2D tScene, tDepth;
${DEPTH_GLSL}
in vec2 vUv;
void main() {
  float d = texture(tDepth, vUv).r;
  outColor = vec4(texture(tScene, vUv).rgb, d >= 0.99999 ? ${SKY_DEPTH.toFixed(1)} : linearDepth(d));
}`;

const AO_FRAG = `
precision highp float; precision highp sampler2D;
layout(location = 0) out highp vec4 outColor;
uniform sampler2D tDepth;
uniform mat4 uProj;
${DEPTH_GLSL}
in vec2 vUv;
const vec3 KERNEL[${AO_SAMPLES}] = vec3[](
  vec3(0.12, 0.05, 0.15), vec3(-0.2, 0.1, 0.2), vec3(0.3, -0.25, 0.3), vec3(-0.1, 0.35, 0.4), vec3(0.45, 0.2, 0.35),
  vec3(-0.5, -0.3, 0.45), vec3(0.2, 0.6, 0.5), vec3(-0.4, 0.5, 0.6), vec3(0.65, -0.45, 0.55), vec3(-0.7, -0.1, 0.7));
void main() {
  float d = texture(tDepth, vUv).r;
  if (d >= 0.99999) { outColor = vec4(1.0); return; }
  vec3 P = viewPos(vUv, d);
  float reach = 1.0 - smoothstep(${AO_FADE_FROM.toFixed(1)}, ${AO_FADE_TO.toFixed(1)}, -P.z);
  if (reach <= 0.0) { outColor = vec4(1.0); return; }
  vec3 N = normalize(cross(dFdx(P), dFdy(P)));
  float angle = ign(gl_FragCoord.xy) * 6.2831853;
  vec3 rnd = vec3(cos(angle), sin(angle), 0.0);
  vec3 T = normalize(rnd - N * dot(rnd, N)), B = cross(N, T);
  float occ = 0.0;
  for (int i = 0; i < ${AO_SAMPLES}; i++) {
    vec3 k = KERNEL[i];
    vec3 q = P + (T * k.x + B * k.y + N * k.z) * ${AO_RADIUS.toFixed(2)};
    vec4 c = uProj * vec4(q, 1.0);
    vec2 uv = c.xy / c.w * 0.5 + 0.5;
    float sd = texture(tDepth, uv).r;
    float sz = -linearDepth(sd);
    float range = smoothstep(0.0, 1.0, ${AO_RADIUS.toFixed(2)} / max(abs(P.z - sz), 0.001));
    occ += (sz >= q.z + ${AO_BIAS.toFixed(2)} ? 1.0 : 0.0) * range;
  }
  outColor = vec4(vec3(1.0 - ${AO_STRENGTH.toFixed(2)} * reach * occ / ${AO_SAMPLES.toFixed(1)}), 1.0);
}`;

const SHAFT_FRAG = `
precision highp float; precision highp sampler2D; precision highp sampler2DShadow;
layout(location = 0) out highp vec4 outColor;
uniform sampler2D tDepth;
uniform mat4 uInvViewProj;
uniform vec3 uCamPos, uLightDir, uLightColor;
uniform float uMist, uStrength;
${DEPTH_GLSL}
${SHADOW_GLSL}
in vec2 vUv;
float lightAt(vec3 p) {
  vec3 s0 = (uShadowMat0 * vec4(p, 1.0)).xyz;
  vec2 e0 = abs(s0.xy - 0.5) * 2.0;
  if (max(e0.x, e0.y) < 0.96) return texture(uShadow0, s0);
#if SHADOWS > 1
  vec3 s1 = (uShadowMat1 * vec4(p, 1.0)).xyz;
  vec2 e1 = abs(s1.xy - 0.5) * 2.0;
  if (max(e1.x, e1.y) < 0.96) return texture(uShadow1, s1);
#endif
  return 1.0;
}
void main() {
  float d = texture(tDepth, vUv).r;
  vec4 w = uInvViewProj * vec4(vUv * 2.0 - 1.0, (d >= 0.99999 ? 1.0 : d) * 2.0 - 1.0, 1.0);
  vec3 end = w.xyz / w.w;
  vec3 dir = end - uCamPos;
  float len = min(length(dir), ${SHAFT_RANGE.toFixed(1)});
  dir = normalize(dir);
  float jitter = ign(gl_FragCoord.xy);
  float lit = 0.0;
  for (int i = 0; i < ${SHAFT_STEPS}; i++) lit += lightAt(uCamPos + dir * len * ((float(i) + jitter) / ${SHAFT_STEPS.toFixed(1)}));
  lit /= ${SHAFT_STEPS.toFixed(1)};
  float g = ${SHAFT_ANISOTROPY.toFixed(2)}, cosT = dot(dir, uLightDir);
  float phase = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cosT, 1.5) / 12.566;
  float density = ${SHAFT_DENSITY.toFixed(4)} + ${SHAFT_MIST.toFixed(4)} * uMist;
  outColor = vec4(uLightColor * lit * (1.0 - exp(-density * len)) * phase * 12.0 * uStrength, 1.0);
}`;

// sky is where nothing wrote depth: exactly the clear value 1 (far land thousands of blocks away still writes a little less)
const VIS_FRAG = `
precision highp float; precision highp sampler2D;
layout(location = 0) out highp vec4 outColor;
uniform sampler2D tDepth, tPrev;
uniform vec2 uLightUV;
uniform float uAspect, uOn, uBlend;
in vec2 vUv;
void main() {
  float prev = texture(tPrev, vec2(0.5)).r;
  if (uOn < 0.5) { outColor = vec4(prev, 0.0, 0.0, 1.0); return; } // the sun is off screen or behind the eye: keep the last measure
  float open = 0.0, seen = 0.0;
  for (int i = 0; i < ${VIS_TAPS}; i++) {
    float k = float(i), r = ${VIS_RADIUS.toFixed(3)} * sqrt((k + 0.5) / ${VIS_TAPS.toFixed(1)}), a = k * 2.3999632; // sunflower spiral over the disc
    vec2 uv = uLightUV + vec2(cos(a) / uAspect, sin(a)) * r;
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) continue; // off the screen: unknown, not counted
    seen += 1.0;
    open += texture(tDepth, uv).r >= 1.0 ? 1.0 : 0.0;
  }
  outColor = vec4(seen > 0.0 ? mix(prev, open / seen, uBlend) : prev, 0.0, 0.0, 1.0);
}`;

// Depth of field (photo mode). Runs in `prepare`, while the depth buffer still holds the scene (the held item clears it), into a target the composite reads instead of the scene.
// uDof: x the focus distance (blocks), y the blur radius of the far sky (share of the screen height).
const DOF_FRAG = `
precision highp float; precision highp sampler2D;
layout(location = 0) out highp vec4 outColor;
uniform sampler2D tScene, tDepth;
uniform vec2 uDof;
${DEPTH_GLSL}
in vec2 vUv;
// Circle of confusion of the pixel at a point, as a share of the screen height: nothing at the focus distance, never more than the full radius (reached at infinity, and for things much nearer than the focus).
float circleAt(vec2 uv) { return uDof.y * min(1.0, abs(1.0 - uDof.x / max(linearDepth(texture(tDepth, uv).r), 0.01))); }
void main() {
  vec3 sharp = texture(tScene, vUv).rgb;
  float c0 = circleAt(vUv), aspect = float(textureSize(tScene, 0).x) / float(textureSize(tScene, 0).y);
  vec3 sum = sharp; float total = 1.0;
  // A tap counts in full when its own circle reaches the pixel, less when it does not: a sharp object in front of a blurred background keeps its edge.
  for (int i = 0; i < ${DOF_TAPS}; i++) {
    float k = float(i), r = sqrt((k + 0.5) / ${DOF_TAPS.toFixed(1)}), a = k * 2.3999632; // sunflower spiral over the disc
    vec2 tap = vUv + vec2(cos(a) / aspect, sin(a)) * r * c0;
    float reach = clamp(circleAt(tap) / max(r * c0, ${DOF_MIN_REACH.toFixed(4)}), 0.0, 1.0);
    sum += texture(tScene, tap).rgb * reach; total += reach;
  }
  outColor = vec4(sum / total, 1.0);
}`;

const BRIGHT_FRAG = `
precision highp float;
layout(location = 0) out highp vec4 outColor;
uniform sampler2D tScene; uniform vec2 uTexel;
in vec2 vUv;
void main() {
  vec3 c = (texture(tScene, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture(tScene, vUv + uTexel * vec2(1.0, -1.0)).rgb
          + texture(tScene, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture(tScene, vUv + uTexel * vec2(1.0, 1.0)).rgb) * 0.25;
  float l = max(c.r, max(c.g, c.b));
  outColor = vec4(c * smoothstep(${BRIGHT_FROM.toFixed(2)}, ${BRIGHT_FULL.toFixed(2)}, l), 1.0);
}`;

const BLUR_FRAG = `
precision highp float;
layout(location = 0) out highp vec4 outColor;
uniform sampler2D tSrc; uniform vec2 uStep;
in vec2 vUv;
void main() {
  vec3 c = texture(tSrc, vUv).rgb * 0.2270;
  c += (texture(tSrc, vUv + uStep * 1.38).rgb + texture(tSrc, vUv - uStep * 1.38).rgb) * 0.3162;
  c += (texture(tSrc, vUv + uStep * 3.23).rgb + texture(tSrc, vUv - uStep * 3.23).rgb) * 0.0703;
  outColor = vec4(c, 1.0);
}`;

const HEAT_FRAG = `
precision highp float; precision highp sampler2D;
layout(location = 0) out highp vec4 outColor;
uniform sampler2D tDepth;
uniform mat3 uCamRot; // view space to world space (the camera's rotation)
uniform vec3 uCamPos;
uniform float uHeat, uTime;
${DEPTH_GLSL}
${HEAT_GLSL}
in vec2 vUv;
void main() {
  float d = texture(tDepth, vUv).r;
  if (d >= 0.99999) { outColor = vec4(0.0); return; } // sky: no shimmer
  vec3 rel = uCamRot * viewPos(vUv, d); // world offset from the eye: the field reads the world position, so it does not swim when the camera turns
  outColor = vec4(heatOffset(uHeat, length(rel), uCamPos + rel, uTime), 0.0, 1.0);
}`;

const COMPOSITE_FRAG = `
precision highp float; precision highp sampler2D;
layout(location = 0) out highp vec4 outColor;
#define gl_FragColor outColor
uniform sampler2D tScene, tBloom, tAo, tShafts, tVis, tDepth, tHeat;
uniform vec2 uSunUV, uAoTexel; uniform vec3 uSunColor;
uniform float uSunRay, uTime, uUnder, uBloom, uAo, uShafts, uHandMask, uHeat;
in vec2 vUv;
// after the held item is drawn the depth holds only it
bool handAt(vec2 p) { return uHandMask > 0.5 && texture(tDepth, p).r < 1.0; }
void main() {
  vec2 uv = vUv;
  if (uUnder > 0.5) uv += 0.0035 * vec2(sin(uv.y * 40.0 + uTime * 2.0), cos(uv.x * 55.0 + uTime * 1.7));
  if (uHeat > 0.0 && !handAt(vUv)) { // heat shimmer; the held item stays crisp, and the scene never reads the held item in (nor the item the scene)
    vec2 shimmered = clamp(uv + texture(tHeat, vUv).rg, 0.0, 1.0);
    if (!handAt(shimmered)) uv = shimmered;
  }
  vec3 col = texture(tScene, uv).rgb;
  bool held = handAt(uv); // no occlusion or shafts on the held item
  float sunSeen = texture(tVis, vec2(0.5)).r;
  if (uAo > 0.5 && !held) {
    // 16 texels of the half size occlusion buffer, four bilinear reads, smooth out the sample noise
    float ao = (texture(tAo, uv + uAoTexel * vec2(-1.0, -1.0)).r + texture(tAo, uv + uAoTexel * vec2(1.0, -1.0)).r + texture(tAo, uv + uAoTexel * vec2(-1.0, 1.0)).r + texture(tAo, uv + uAoTexel * vec2(1.0, 1.0)).r) * 0.25;
    col *= ao;
  }
  if (uBloom > 0.5) col += texture(tBloom, uv).rgb * ${BLOOM_STRENGTH.toFixed(2)};
  if (uShafts > 0.5) { if (!held) col += texture(tShafts, uv).rgb * sunSeen; }
  else if (uSunRay > 0.0) {
    vec2 delta = (uSunUV - uv) / ${RAY_STEPS.toFixed(1)};
    vec2 p = uv; vec3 rays = vec3(0.0); float w = 1.0;
    for (int i = 0; i < ${RAY_STEPS}; i++) { p += delta; rays += texture(tBloom, p).rgb * w; w *= 0.93; }
    col += rays / ${RAY_STEPS.toFixed(1)} * uSunColor * uSunRay * sunSeen * ${RAY_STRENGTH.toFixed(2)};
  }
  vec2 e = vUv - 0.5;
  col *= 1.0 - dot(e, e) * ${(VIGNETTE_STRENGTH * 2).toFixed(2)};
  outColor = vec4(col, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

export class PostPass {
  /**
   * @param {THREE.WebGLRenderer} gl
   * @param {object} shared - the renderer's uniform holders (the shadow maps are read from them)
   */
  constructor(gl, shared) {
    this.gl = gl;
    this.width = 0; this.height = 0;
    this.features = {bloom: false, ssao: false, shafts: 0, water: false};
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    const make = (fragmentShader, uniforms, defines) => new THREE.ShaderMaterial({glslVersion: THREE.GLSL3, vertexShader: FULLSCREEN_VERT, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false});
    const m4 = () => ({value: new THREE.Matrix4()});
    this.depthUniforms = {uInvProj: m4(), uProj: m4(), uNear: {value: 0.06}, uFar: {value: 200}};
    this.bright = make(BRIGHT_FRAG, {tScene: {value: null}, uTexel: {value: new THREE.Vector2()}});
    this.blur = make(BLUR_FRAG, {tSrc: {value: null}, uStep: {value: new THREE.Vector2()}});
    this.copy = make(COPY_FRAG, {tScene: {value: null}, tDepth: {value: null}, ...this.depthUniforms});
    this.dof = make(DOF_FRAG, {tScene: {value: null}, tDepth: {value: null}, uDof: {value: new THREE.Vector2()}, ...this.depthUniforms});
    this.ao = make(AO_FRAG, {tDepth: {value: null}, ...this.depthUniforms});
    this.shafts = make(SHAFT_FRAG, {
      tDepth: {value: null}, uInvViewProj: m4(), uCamPos: {value: new THREE.Vector3()}, uLightDir: shared.uLightDir, uLightColor: shared.uLightColor, uMist: shared.uMist, uStrength: {value: SHAFT_STRENGTH}, ...this.depthUniforms,
      uShadow0: shared.uShadow0, uShadowMat0: shared.uShadowMat0, uShadowP0: shared.uShadowP0, uShadow1: shared.uShadow1, uShadowMat1: shared.uShadowMat1, uShadowP1: shared.uShadowP1,
    }, {SHADOWS: 1});
    this.heat = make(HEAT_FRAG, {tDepth: {value: null}, uCamRot: {value: new THREE.Matrix3()}, uCamPos: {value: new THREE.Vector3()}, uHeat: {value: 0}, uTime: {value: 0}, ...this.depthUniforms});
    this.vis = make(VIS_FRAG, {tDepth: {value: null}, tPrev: {value: null}, uLightUV: {value: new THREE.Vector2()}, uAspect: {value: 1}, uOn: {value: 0}, uBlend: {value: 1}});
    this.composite = make(COMPOSITE_FRAG, {tScene: {value: null}, tBloom: {value: null}, tAo: {value: null}, tShafts: {value: null}, tVis: {value: null}, tDepth: {value: null}, tHeat: {value: null}, uSunUV: {value: new THREE.Vector2()}, uAoTexel: {value: new THREE.Vector2()}, uSunColor: {value: new THREE.Vector3()},
      uSunRay: {value: 0}, uTime: {value: 0}, uUnder: {value: 0}, uBloom: {value: 0}, uAo: {value: 0}, uShafts: {value: 0}, uHandMask: {value: 0}, uHeat: {value: 0}});
    // two 1x1 targets for the eased sun visibility (each frame reads one and writes the other); they start fully open
    const one = {type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter};
    this.visTargets = [new THREE.WebGLRenderTarget(1, 1, one), new THREE.WebGLRenderTarget(1, 1, one)];
    this.visFresh = true;
    const clearWas = gl.getClearColor(new THREE.Color()), alphaWas = gl.getClearAlpha();
    gl.setClearColor(0xffffff, 1);
    for (const t of this.visTargets) { gl.setRenderTarget(t); gl.clear(true, false, false); }
    gl.setClearColor(clearWas, alphaWas); gl.setRenderTarget(null);
    this.invViewProj = new THREE.Matrix4(); this.frameCamera = new THREE.Matrix4();
  }

  /** Query. Whether this GPU can render into half-float targets (needed for HDR). */
  static supported(gl) { return gl.extensions.has("EXT_color_buffer_float") || gl.extensions.has("EXT_color_buffer_half_float"); }

  /**
   * Command. Turns steps on or off.
   * @param {{bloom: boolean, ssao: boolean, shafts: number, water: boolean}} f - `shafts` is the shadow level that the shaft march reads (0 = no shadow-map shafts)
   */
  setFeatures(f) {
    this.features = {...f};
    if (this.shafts.defines.SHADOWS !== Math.max(1, f.shafts)) { this.shafts.defines.SHADOWS = Math.max(1, f.shafts); this.shafts.needsUpdate = true; }
  }

  /** Command. (Re)creates the render targets when the drawing buffer size changed. */
  resize(width, height) {
    if (width === this.width && height === this.height) return;
    this.dispose();
    this.width = width; this.height = height;
    const hdr = {type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter};
    const depth = new THREE.DepthTexture(width, height, THREE.UnsignedIntType);
    this.sceneTarget = new THREE.WebGLRenderTarget(width, height, {...hdr, depthBuffer: true, depthTexture: depth});
    this.copyTarget = new THREE.WebGLRenderTarget(width, height, {...hdr, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter});
    this.dofTarget = null; // made the first time depth of field is asked for (photo mode only)
    this.heatTarget = null; // made the first time a heat shimmer is asked for (a biome with `heat`)
    const w = Math.max(1, Math.ceil(width / BLOOM_DIVISOR)), h = Math.max(1, Math.ceil(height / BLOOM_DIVISOR));
    this.bloomA = new THREE.WebGLRenderTarget(w, h, hdr);
    this.bloomB = new THREE.WebGLRenderTarget(w, h, hdr);
    this.bloomC = new THREE.WebGLRenderTarget(w, h, {...hdr, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter});
    const hw = Math.max(1, Math.ceil(width / HALF)), hh = Math.max(1, Math.ceil(height / HALF));
    this.aoTarget = new THREE.WebGLRenderTarget(hw, hh, {...hdr, type: THREE.UnsignedByteType});
    this.shaftTarget = new THREE.WebGLRenderTarget(hw, hh, {...hdr, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter});
    this.bright.uniforms.uTexel.value.set(0.5 / w, 0.5 / h);
    this.composite.uniforms.uAoTexel.value.set(1 / hw, 1 / hh);
  }

  /** Command. Redirects drawing into the HDR scene target; call before drawing the scene. */
  begin() { this.gl.setRenderTarget(this.sceneTarget); }

  /** Query. The water copy texture: scene colour in rgb, linear view depth in alpha (valid after `copyScene`). */
  get sceneCopy() { return this.copyTarget.texture; }

  /**
   * Command. Camera matrices for the depth based steps. The steps read positions as frame positions (origin.js): the camera is put at `local` (its world position minus the render
   * origin), so the positions they rebuild from depth are small numbers and match the shadow matrices (render.js `uShadowMat`).
   * @param {THREE.Camera} camera
   * @param {THREE.Vector3} local - the camera's frame position (render.js `uCamLocal`)
   */
  setCamera(camera, local) {
    const u = this.depthUniforms;
    u.uProj.value.copy(camera.projectionMatrix); u.uInvProj.value.copy(camera.projectionMatrixInverse);
    u.uNear.value = camera.near; u.uFar.value = camera.far;
    this.frameCamera.copy(camera.matrixWorld).setPosition(local);
    this.invViewProj.multiplyMatrices(this.frameCamera, camera.projectionMatrixInverse);
    this.shafts.uniforms.uInvViewProj.value.copy(this.invViewProj);
    this.shafts.uniforms.uCamPos.value.copy(local);
    this.heat.uniforms.uCamRot.value.setFromMatrix4(camera.matrixWorld); this.heat.uniforms.uCamPos.value.copy(local);
  }

  /** Command. Draws a full-screen material into a target (null = the screen). */
  pass(material, target) { this.quad.material = material; this.gl.setRenderTarget(target); this.gl.render(this.scene, this.camera); }

  /** Command. Copies what the scene target holds so far (colour and depth) into the water copy target. */
  copyScene() {
    this.copy.uniforms.tScene.value = this.sceneTarget.texture; this.copy.uniforms.tDepth.value = this.sceneTarget.depthTexture;
    this.pass(this.copy, this.copyTarget);
    this.gl.setRenderTarget(this.sceneTarget);
  }

  /**
   * Command. The steps that read the scene depth (occlusion, shafts, sun visibility); call after the scene and before the held item, which
   * clears the depth. Leaves the scene target bound.
   * @param {{lightUV: number[], lightOn: boolean, dt: number, shafts: boolean, dof: ({focus: number, aperture: number}|null), heat: number, time: number}} p - heat: the shimmer strength 0..1 (0 skips the step), time: seconds; lightUV: screen position of the light the shafts and rays
   *   come from (the sun, the moon at night); lightOn: whether that point is on screen (within VIS_MARGIN) and in front of the eye; dof: photo mode's focus
   *   distance (blocks) and blur radius (share of the screen height), null for none
   */
  prepare(p) {
    const f = this.features, depth = this.sceneTarget.depthTexture, u = this.composite.uniforms;
    this.dofOn = !!p.dof;
    if (this.dofOn) {
      const w = this.sceneTarget.width, h = this.sceneTarget.height;
      this.dofTarget ??= new THREE.WebGLRenderTarget(w, h, {type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter});
      const d = this.dof.uniforms;
      d.tScene.value = this.sceneTarget.texture; d.tDepth.value = depth; d.uDof.value.set(p.dof.focus, p.dof.aperture);
      this.pass(this.dof, this.dofTarget);
    }
    if (f.ssao) { this.ao.uniforms.tDepth.value = depth; this.pass(this.ao, this.aoTarget); u.tAo.value = this.aoTarget.texture; }
    this.shaftsOn = f.shafts > 0 && p.shafts;
    if (this.shaftsOn) { this.shafts.uniforms.tDepth.value = depth; this.pass(this.shafts, this.shaftTarget); u.tShafts.value = this.shaftTarget.texture; }
    u.uHeat.value = p.heat;
    if (p.heat > 0) {
      this.heatTarget ??= new THREE.WebGLRenderTarget(Math.max(1, Math.ceil(this.width / HALF)), Math.max(1, Math.ceil(this.height / HALF)), {type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter});
      const h = this.heat.uniforms;
      h.tDepth.value = depth; h.uHeat.value = p.heat; h.uTime.value = p.time;
      this.pass(this.heat, this.heatTarget); u.tHeat.value = this.heatTarget.texture;
    }
    const [read, write] = this.visTargets, v = this.vis.uniforms;
    v.tDepth.value = depth; v.tPrev.value = read.texture; v.uLightUV.value.set(p.lightUV[0], p.lightUV[1]);
    v.uAspect.value = this.width / Math.max(1, this.height); v.uOn.value = p.lightOn ? 1 : 0;
    v.uBlend.value = this.visFresh ? 1 : 1 - Math.exp(-p.dt / VIS_EASE_S); // the first measure counts in full (the start value is a guess)
    if (p.lightOn) this.visFresh = false;
    this.pass(this.vis, write);
    this.visTargets = [write, read];
    u.tVis.value = write.texture;
    this.gl.setRenderTarget(this.sceneTarget);
  }

  /**
   * Command. Bloom and the composite, drawing to the screen; call after `prepare` and the held item.
   * @param {{sunUV: number[], sunColor: THREE.Vector3, sunRay: number, time: number, under: boolean, handDrawn: boolean}} p - handDrawn: the held
   *   item was drawn after a depth clear, so the depth buffer marks its pixels
   */
  finish(p) {
    const f = this.features, shafts = this.shaftsOn;
    const u = this.composite.uniforms;
    if (f.bloom || (p.sunRay > 0 && !shafts)) {
      this.bright.uniforms.tScene.value = this.sceneTarget.texture;
      this.pass(this.bright, this.bloomA);
      this.blur.uniforms.tSrc.value = this.bloomA.texture;
      this.blur.uniforms.uStep.value.set(1 / this.bloomA.width, 0);
      this.pass(this.blur, this.bloomB);
      this.blur.uniforms.tSrc.value = this.bloomB.texture;
      this.blur.uniforms.uStep.value.set(0, 1 / this.bloomA.height);
      this.pass(this.blur, this.bloomC);
      u.tBloom.value = this.bloomC.texture;
    }
    u.tScene.value = this.dofOn ? this.dofTarget.texture : this.sceneTarget.texture;
    u.uSunUV.value.set(p.sunUV[0], p.sunUV[1]); u.uSunColor.value.copy(p.sunColor); u.uSunRay.value = f.bloom || !shafts ? p.sunRay : 0;
    u.uTime.value = p.time; u.uUnder.value = p.under ? 1 : 0;
    u.uBloom.value = f.bloom ? 1 : 0; u.uAo.value = f.ssao ? 1 : 0; u.uShafts.value = shafts ? 1 : 0;
    u.tDepth.value = this.sceneTarget.depthTexture; u.uHandMask.value = p.handDrawn ? 1 : 0;
    this.pass(this.composite, null);
  }

  /** Command. Frees the render targets. */
  dispose() { for (const t of [this.sceneTarget, this.copyTarget, this.dofTarget, this.heatTarget, this.bloomA, this.bloomB, this.bloomC, this.aoTarget, this.shaftTarget]) { t?.dispose(); t?.depthTexture?.dispose(); } }

  /** Command. Frees everything, the 1x1 sun visibility targets included (resize keeps those). */
  destroy() { this.dispose(); for (const t of this.visTargets) t.dispose(); }
}
