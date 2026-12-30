/**
 * GLSL (WebGL2) of the warped-noise view. Every pass works on device pixels in gl_FragCoord space (x right, y up, pixel centres at
 * +0.5); textures are read with texelFetch, so nothing is filtered. See index.js for the order of the passes.
 *
 * Textures:
 *   motion  (b.x, b.y, zPrev, zNow): b = where this pixel's surface was on the last frame minus where it is now, in pixels; zPrev its
 *           view depth from the last camera; zNow its view depth now. Alpha 0 = no geometry (sky): the map pass works the sky out itself.
 *   state0  the noise: three standard normal channels.
 *   state1  (e.x, e.y, z, transported): e = rounding remainder carried with the noise (true position minus pixel centre), z = view depth
 *           of this pixel (SKY_DEPTH for sky), transported = 1 when the value came from the last frame, 0 when fresh.
 *   map     (o.x, o.y, e.x, e.y): the source pixel is d + o (integer offset); e the new remainder. o.x = FRESH: this pixel takes fresh noise.
 *   count   at a source pixel: (k, ΣZ): how many new pixels take it, and the sum of their split normals (additive blending).
 */
import {INFO_GLSL} from "../shaders/layers.js"; // the tile layer info table, wrapped by tile array (textures/tilearrays.js)

/** View depth written for the sky (the largest round value a half float holds exactly with room to spare). */
const SKY_DEPTH = "60000.0";
/** Marker in the map's x: this pixel gets fresh noise. Offsets never come near it (they stay inside the screen). */
const FRESH = "30000.0";
/** Motion written for a point that was behind the last camera: far outside any screen, so the map pass gives it fresh noise. */
const OFFSCREEN = "20000.0";

const HEAD = `precision highp float; precision highp int; precision highp sampler2D;`;

/** Hash and normals. Salts keep the fresh noise and the split normals of one pixel and frame apart. */
const HASH = `
const uint SALT_FRESH = 1u, SALT_SPLIT = 2u;
uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float unit(uint h) { return (float(h >> 8u) + 0.5) / 16777216.0; } // open (0, 1)
vec3 gauss3(ivec2 p, uint frame, uint salt) {
  uint h = pcg(uint(p.x) + pcg(uint(p.y) + pcg(frame * 4u + salt)));
  uint h1 = pcg(h), h2 = pcg(h1), h3 = pcg(h2), h4 = pcg(h3);
  float r1 = sqrt(-2.0 * log(unit(h1))), a1 = 6.283185307 * unit(h2);
  float r2 = sqrt(-2.0 * log(unit(h3))), a2 = 6.283185307 * unit(h4);
  return vec3(r1 * cos(a1), r1 * sin(a1), r2 * cos(a2));
}`;

/** Normal CDF (Abramowitz and Stegun 7.1.26 erf, as in the owner's demo): Gaussian noise to uniform 0..1. */
const CDF = `
float erfA(float x) {
  float ax = abs(x), t = 1.0 / (1.0 + 0.3275911 * ax);
  float y = 1.0 - t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * exp(-ax * ax);
  return x >= 0.0 ? y : -y;
}
float ncdf(float x) { return 0.5 * (1.0 + erfA(x * 0.70710678)); }
vec3 ncdf3(vec3 v) { return vec3(ncdf(v.x), ncdf(v.y), ncdf(v.z)); }`;

/** Fullscreen triangle (positions already in clip space). */
export const FULLSCREEN_VERT = `${HEAD}
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/**
 * Pure function. The wind GLSL (wind/index.js WIND_GLSL) a second time, for the last frame: its functions and its time-varying uniforms
 * get a `P` suffix (windSwayP reads uTimeP, uWindStrengthP, uGustDriftP, uWindDirP), so the motion pass can sway a plant where it was.
 * @param {string} wind - WIND_GLSL
 * @returns {string}
 * @throws {Error} when the wind code no longer has windSway (the motion pass would sway nothing)
 * @example prevWindGlsl("uniform float uWindStrength;\nvec3 windSway(vec3 wp) { return vec3(uTime * uWindStrength); }")
 *   // "uniform float uWindStrengthP;\nvec3 windSwayP(vec3 wp) { return vec3(uTimeP * uWindStrengthP); }"
 */
export function prevWindGlsl(wind) {
  if (!/\bwindSway\b/.test(wind)) throw new Error("warpnoise: the wind GLSL has no windSway(); the motion pass cannot follow the sway");
  return wind.replace(/\b(windHash|windNoise|gustAt|windSway|uTime|uWindStrength|uGustDrift|uWindDir)\b/g, "$1P");
}

/**
 * Pure function. Motion pass vertex shader (a three.js ShaderMaterial, so instanced meshes get their instanceMatrix): the current and last
 * clip position of every surface, from the object's last world matrix and the last camera. Block meshes (uChunk 1) also move like the
 * block shader moves them: plants sway in the wind now and on the last frame (shaders/chunk.js sway, same weights), and water tops
 * drift along their flow at the foam's speed.
 * @param {{wind: string, maxSway: number, leafBend: number, flowDrift: number}} k - WIND_GLSL and the block shader's constants
 * @returns {string}
 * @example motionVert({wind: WIND_GLSL, maxSway: 0.25, leafBend: 2, flowDrift: 3}).includes("windSwayP") // true
 */
export const motionVert = ({wind, maxSway, leafBend, flowDrift}) => `
// frame positions (shaders/frame.js): the model matrices are the world ones minus the render origin, the view-projections take a frame position (index.js)
uniform mat4 uViewProj; uniform mat4 uPrevViewProj; uniform mat4 uPrevModel; uniform mat4 uModelFrame;
uniform float uChunk; uniform float uSway; uniform float uWaterLayer; uniform float uFlowDt;
${INFO_GLSL}
uniform float uTime; uniform vec2 uWindDir; uniform float uTimeP; uniform vec2 uWindDirP;
in vec3 uvw; in vec4 ed;
out vec4 vPrev; out vec4 vNow;
${wind}
${prevWindGlsl(wind)}
void main() {
  vec4 local = vec4(position, 1.0);
#ifdef USE_INSTANCING
  local = instanceMatrix * local;
#endif
  vec4 wp = uModelFrame * local, pp = uPrevModel * local;
  if (uChunk > 0.5) {
    vec4 info = infoAt(uvw.z, 0);
    if (uSway > 0.5 && info.r > 0.0) {
      float weight = info.g > 0.75 ? 1.0 - uvw.y : (info.g > 0.25 ? uvw.y : ${leafBend.toFixed(1)});
      float amount = info.r * ${maxSway.toFixed(3)} * weight;
      wp.xyz += windSway(wp.xyz) * amount;
      pp.xyz += windSwayP(pp.xyz) * amount;
    }
    if (abs(uvw.z - uWaterLayer) < 0.5 && ed.z < 255.0) pp.xz -= (vec2(ed.z, ed.w) - 128.0) / 127.0 * ${flowDrift.toFixed(2)} * uFlowDt;
  }
  // now and then go through the same arithmetic (matrices made the same way on the CPU), so a still surface gets exactly zero motion
  gl_Position = vNow = uViewProj * wp;
  vPrev = uPrevViewProj * pp;
}`;
export const MOTION_FRAG = `
uniform vec2 uSize;
in vec4 vPrev; in vec4 vNow;
out vec4 o; // three.js declares no output for a GLSL3 ShaderMaterial
// the motion is the difference of two interpolated positions, not last position minus gl_FragCoord: the rasterizer snaps vertices to a
// sub-pixel grid (1/16 px in SwiftShader), and that error would build up through the carried remainder into a slow crawl of still noise
void main() {
  if (vPrev.w <= 0.001) { o = vec4(${OFFSCREEN}, ${OFFSCREEN}, vNow.w, vNow.w); return; }
  o = vec4((vPrev.xy / vPrev.w - vNow.xy / vNow.w) * 0.5 * uSize, vPrev.w, vNow.w);
}`;

/**
 * Map pass: which pixel of the last frame each pixel takes its noise from (rounded: always one whole pixel), or fresh noise when the
 * surface was hidden or off screen on the last frame (disocclusion). The sky has no geometry: its motion is the camera's turn only
 * (uSkyReproj maps this frame's sky directions to the last frame's screen; moving does not move the sky).
 * With carry on, the remainder e of the source pixel shifts the rounding, so the noise keeps within half a pixel of the world even when
 * every frame moves it less than half a pixel.
 * Occlusion: the source pixel's depth on the last frame must match the depth this surface had then, within a tolerance that grows with
 * the depth slope at the source (the smaller of the two one-sided slopes, so a depth edge next to the source does not widen it).
 */
export const MAP_FRAG = `${HEAD}
uniform sampler2D uMotion; uniform sampler2D uState1;
uniform mat4 uSkyReproj; uniform vec2 uSize; uniform float uCarry;
out vec4 o;
const float REL_TOL = 0.04, SLOPE_TOL = 1.5;
bool inside(ivec2 p) { return all(greaterThanEqual(p, ivec2(0))) && all(lessThan(p, ivec2(uSize))); }
float depthAt(ivec2 p) { return texelFetch(uState1, clamp(p, ivec2(0), ivec2(uSize) - 1), 0).b; }
void main() {
  ivec2 d = ivec2(gl_FragCoord.xy);
  vec4 m = texelFetch(uMotion, d, 0);
  vec2 b; float zPred;
  if (m.a == 0.0) {
    vec4 p = uSkyReproj * vec4((vec2(d) + 0.5) / uSize * 2.0 - 1.0, 1.0, 1.0);
    if (p.w <= 0.0) { o = vec4(${FRESH}, 0.0, 0.0, 0.0); return; }
    b = (p.xy / p.w * 0.5 + 0.5) * uSize - (vec2(d) + 0.5);
    zPred = ${SKY_DEPTH};
  } else { b = m.rg; zPred = m.b; }
  vec2 t = vec2(d) + 0.5 + b;                       // where this surface was on the last frame
  ivec2 s0 = ivec2(floor(t));
  vec2 e0 = inside(s0) ? texelFetch(uState1, s0, 0).rg * uCarry : vec2(0.0);
  ivec2 s = ivec2(floor(t - e0));                   // the pixel whose carried content sits nearest to t
  if (!inside(s)) { o = vec4(${FRESH}, 0.0, 0.0, 0.0); return; }
  vec4 st = texelFetch(uState1, s, 0);
  float zc = st.b;
  float gx = min(abs(depthAt(s + ivec2(1, 0)) - zc), abs(zc - depthAt(s - ivec2(1, 0))));
  float gy = min(abs(depthAt(s + ivec2(0, 1)) - zc), abs(zc - depthAt(s - ivec2(0, 1))));
  if (abs(zc - zPred) > REL_TOL * zPred + SLOPE_TOL * max(gx, gy)) { o = vec4(${FRESH}, 0.0, 0.0, 0.0); return; }
  vec2 e = clamp(vec2(s - d) + st.rg * uCarry - b, -0.5, 0.5) * uCarry; // = s + 0.5 + e_s - t, in small numbers (no rounding at screen size)
  o = vec4(vec2(s - d), e);
}`;

/**
 * Scatter pass: one point per pixel (gl_VertexID = column, gl_InstanceID = row) lands on its source pixel and adds (1, Z) there, so every
 * source learns how many new pixels take it and the sum of their split normals.
 */
export const SCATTER_VERT = `${HEAD}
uniform sampler2D uMap; uniform vec2 uSize; uniform uint uFrame;
out vec4 vVal;
${HASH}
void main() {
  ivec2 d = ivec2(gl_VertexID, gl_InstanceID);
  vec4 mp = texelFetch(uMap, d, 0);
  gl_PointSize = 1.0;
  if (mp.x == ${FRESH}) { gl_Position = vec4(2.0, 2.0, 0.0, 1.0); vVal = vec4(0.0); return; }
  vec2 s = vec2(d) + mp.xy;
  gl_Position = vec4((s + 0.5) / uSize * 2.0 - 1.0, 0.0, 1.0);
  vVal = vec4(1.0, gauss3(d, uFrame, SALT_SPLIT));
}`;
export const SCATTER_FRAG = `${HEAD}
in vec4 vVal; out vec4 o;
void main() { o = vVal; }`;

/**
 * Gather pass: the new noise. Each pixel takes its source's value X, split among the k pixels that take that source
 * (math.js splitShares): X / √k + Z − ΣZ / k. Fresh pixels draw new normals. Writes state0 (noise) and state1 (remainder, depth).
 */
export const GATHER_FRAG = `${HEAD}
uniform sampler2D uMap; uniform sampler2D uCount; uniform sampler2D uState0; uniform sampler2D uMotion;
uniform uint uFrame; uniform float uReset;
layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
${HASH}
void main() {
  ivec2 d = ivec2(gl_FragCoord.xy);
  float zNow = texelFetch(uMotion, d, 0).a;
  float z = zNow == 0.0 ? ${SKY_DEPTH} : zNow;
  vec4 mp = texelFetch(uMap, d, 0);
  if (uReset > 0.5 || mp.x == ${FRESH}) { o0 = vec4(gauss3(d, uFrame, SALT_FRESH), 0.0); o1 = vec4(0.0, 0.0, z, 0.0); return; }
  ivec2 s = d + ivec2(mp.xy);
  vec4 c = texelFetch(uCount, s, 0);
  vec3 x = texelFetch(uState0, s, 0).rgb;
  o0 = vec4(x * inversesqrt(c.r) + gauss3(d, uFrame, SALT_SPLIT) - c.gba / c.r, 0.0);
  // a shared source was stretched over k pixels: each one's share sits on its own pixel, so its remainder starts at 0 (carrying the
  // source's remainder would leave pixels on the rounding edge, flipping between sources from frame to frame)
  o1 = vec4(c.r > 1.5 ? vec2(0.0) : mp.zw, z, 1.0);
}`;

/**
 * Blue noise, one half of one pass (the owner's demo): uHigh 0 blurs uSrc along uDir; uHigh 1 blurs along uDir and returns
 * (uOrig − blur) · uInv, the high pass renormalized to unit variance. The image wraps around at the edges.
 */
export const BLUE_FRAG = `${HEAD}
uniform sampler2D uSrc; uniform sampler2D uOrig; uniform ivec2 uDir; uniform float uW[9]; uniform float uHigh; uniform float uInv; uniform vec2 uSize;
out vec4 o;
void main() {
  ivec2 d = ivec2(gl_FragCoord.xy), size = ivec2(uSize);
  vec3 sum = vec3(0.0);
  for (int k = -4; k <= 4; k++) sum += uW[k + 4] * texelFetch(uSrc, (d + uDir * k + size) % size, 0).rgb;
  o = vec4(uHigh > 0.5 ? (texelFetch(uOrig, d, 0).rgb - sum) * uInv : sum, 0.0);
}`;

/**
 * Stars: a pixel is a star where its warped noise, as a uniform value, falls under the star chance of the scene brightness there
 * (math.js starChance: a floor and a gamma keep dark places from going empty). Colour: white, or the scene colour at full brightness
 * (white where the scene is too dark to have a colour).
 */
export const STARS_FRAG = `${HEAD}
uniform sampler2D uNoise; uniform sampler2D uScene; uniform float uDensity; uniform float uFloor; uniform float uGamma; uniform float uSceneColor;
out vec4 o;
${CDF}
void main() {
  ivec2 d = ivec2(gl_FragCoord.xy);
  vec3 c = texelFetch(uScene, d, 0).rgb;
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float chance = uDensity * (uFloor + (1.0 - uFloor) * pow(max(luma, 0.0), uGamma));
  if (ncdf(texelFetch(uNoise, d, 0).r) >= chance) { o = vec4(0.0); return; }
  float top = max(c.r, max(c.g, c.b));
  vec3 hue = mix(vec3(1.0), c / max(top, 1e-4), smoothstep(0.02, 0.15, top));
  o = vec4(uSceneColor > 0.5 ? hue : vec3(1.0), 1.0);
}`;

/** Star size: one axis of a square dilation, offsets uLo..uHi along uDir; the first star found wins. */
export const DILATE_FRAG = `${HEAD}
uniform sampler2D uSrc; uniform ivec2 uDir; uniform int uLo; uniform int uHi; uniform vec2 uSize;
out vec4 o;
void main() {
  ivec2 d = ivec2(gl_FragCoord.xy);
  o = vec4(0.0);
  for (int k = uLo; k <= uHi; k++) {
    vec4 v = texelFetch(uSrc, clamp(d - uDir * k, ivec2(0), ivec2(uSize) - 1), 0);
    if (v.a > o.a) o = v;
  }
}`;

/**
 * Display: the chosen mode to the canvas. Stereo: the one rendered view becomes two by sliding each pixel sideways by half its disparity
 * (from the depth), plus half the depth shift; each eye's picture goes to its glasses colour by luminance (red left, cyan right).
 */
export const DISPLAY_FRAG = `${HEAD}
uniform sampler2D uScene; uniform sampler2D uNoise; uniform sampler2D uStars; uniform sampler2D uMap; uniform sampler2D uMotion;
uniform int uMode; uniform float uGrey; uniform float uUniform; uniform float uThreshold; uniform float uThresholdValue; uniform float uMix;
uniform float uMotionScale; uniform vec2 uSize;
uniform int uStereo; uniform float uSwap; uniform float uIpdPx; uniform float uShift;
out vec4 o;
${CDF}
vec3 toLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec3 hsv(float h, float s, float v) { vec3 k = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); return v * mix(vec3(1.0), k, s); }
vec3 modeColor(ivec2 p) {
  p = clamp(p, ivec2(0), ivec2(uSize) - 1);
  vec3 n = texelFetch(uNoise, p, 0).rgb;
  if (uGrey > 0.5) n = n.rrr;
  if (uMode == 0) {
    if (uThreshold > 0.5) return vec3(step(uThresholdValue, ncdf(n.r)));
    return uUniform > 0.5 ? ncdf3(n) : n / 5.0 + 0.5;
  }
  vec3 scene = texelFetch(uScene, p, 0).rgb;
  if (uMode == 1) return clamp(scene + (uUniform > 0.5 ? ncdf3(n) - 0.5 : n) * uMix, 0.0, 1.0);
  if (uMode == 2) {
    float u = ncdf(n.r);
    vec3 lin = toLinear(scene);
    if (uGrey > 0.5) return vec3(step(u, dot(lin, vec3(0.2126, 0.7152, 0.0722))));
    return step(vec3(u), lin);
  }
  if (uMode == 3) {
    vec4 mp = texelFetch(uMap, p, 0), m = texelFetch(uMotion, p, 0);
    if (mp.x == ${FRESH}) return vec3(0.0);
    vec2 f = m.a == 0.0 ? -mp.xy : -m.rg;            // forward motion: where the pixel went (the sky has no geometry: its whole-pixel offset from the map)
    float len = length(f);
    return hsv(atan(f.y, f.x) / 6.283185307 + 0.5, min(1.0, len / uMotionScale), 1.0);
  }
  vec4 s = texelFetch(uStars, p, 0);
  return s.rgb * s.a;
}
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
void main() {
  ivec2 d = ivec2(gl_FragCoord.xy);
  if (uStereo == 0) { o = vec4(modeColor(d), 1.0); return; }
  float z = texelFetch(uMotion, d, 0).a;
  float hd = z > 0.0 ? 0.5 * uIpdPx / z : 0.0;
  float left = luma(modeColor(d + ivec2(int(round(-hd + 0.5 * uShift)), 0)));
  float right = luma(modeColor(d + ivec2(int(round(hd - 0.5 * uShift)), 0)));
  o = uSwap > 0.5 ? vec4(right, left, left, 1.0) : vec4(left, right, right, 1.0);
}`;
