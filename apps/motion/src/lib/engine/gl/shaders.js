// GLSL sources of the compositor: the fixed passes (layer composite, copy, fill, mix, scope readback) and the builders
// that wrap an effect's or a transition's `glsl` into a complete program, following the shader contracts written at the
// top of engine/effects.js and engine/transitions.js. Builders are pure: same spec, same source.

import {GLSL_HELPERS} from "./core.js";
import {BLEND_GLSL} from "./blend.js";

export const MAX_SCOPE_TAPS = 8;  // GLSL ES loops need a constant bound; past 8 taps a side the readback samples sparser

/**
 * Pure function. The GLSL type of a parameter's uniform.
 *
 * @param {{kind: string}} param - paramSpec (engine/effects.js)
 * @returns {"float"|"vec3"|"sampler2D"}
 *
 * @example paramUniformType({kind: "wheel"}) // "vec3"
 * @example paramUniformType({kind: "curves"}) // "sampler2D"
 * @example paramUniformType({kind: "select"}) // "float" (the option index)
 */
export function paramUniformType(param) {
  if (param.kind === "color" || param.kind === "wheel") return "vec3";
  if (param.kind === "curves") return "sampler2D";
  return "float";
}

/**
 * Pure function. Uniform declarations for a list of param specs, one `u_<key>` each.
 *
 * @param {Array<{key: string, kind: string}>} params
 * @returns {string}
 *
 * @example paramUniforms([{key: "radius", kind: "number"}, {key: "tint", kind: "color"}]) // "uniform float u_radius;\nuniform vec3 u_tint;"
 */
export const paramUniforms = params => params.map(param => `uniform ${paramUniformType(param)} u_${param.key};`).join("\n");

/**
 * Pure function. The fragment shader of one effect pass: `effect(vUv)`, or with `combine` the glow-style second pass
 * `combine(vUv)` that also reads `uBlurred`.
 *
 * @param {{params: object[], glsl?: string, combineGlsl?: string}} spec - EFFECTS entry
 * @param {boolean} [combine]
 * @returns {string} GLSL ES 3.00
 *
 * @example effectShaderSource({params: [], glsl: "vec4 effect(vec2 uv) { return src(uv); }"}).includes("outColor = effect(vUv);") // true
 */
export function effectShaderSource(spec, combine = false) {
  return `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform float uFlipSrc;  // 1 when uSrc is an uploaded image (row 0 = top), 0 for render targets
uniform vec2 uResolution;
uniform float uPx;
uniform float uTime;
${combine ? "uniform sampler2D uBlurred;" : ""}
${paramUniforms(spec.params)}
in vec2 vUv;
out vec4 outColor;
${GLSL_HELPERS}
vec4 src(vec2 uv) { return texture(uSrc, vec2(uv.x, mix(uv.y, 1.0 - uv.y, uFlipSrc))); }
${combine ? spec.combineGlsl : spec.glsl}
void main() { outColor = ${combine ? "combine" : "effect"}(vUv); }
`;
}

/**
 * Pure function. The fragment shader of a transition: `transition(vUv, uProgress)` over the two finished layers.
 *
 * @param {{params: object[], glsl: string}} spec - TRANSITIONS entry
 * @returns {string} GLSL ES 3.00
 *
 * @example transitionShaderSource({params: [], glsl: "vec4 transition(vec2 uv, float p) { return toColor(uv); }"}).includes("uniform sampler2D uFrom;") // true
 */
export function transitionShaderSource(spec) {
  return `#version 300 es
precision highp float;
uniform sampler2D uFrom;
uniform sampler2D uTo;
uniform vec2 uResolution;
uniform float uPx;
uniform float uTime;
uniform float uProgress;
${paramUniforms(spec.params)}
in vec2 vUv;
out vec4 outColor;
${GLSL_HELPERS}
vec4 fromColor(vec2 uv) { return texture(uFrom, uv) * insideUv(uv); }
vec4 toColor(vec2 uv) { return texture(uTo, uv) * insideUv(uv); }
vec4 over(vec4 top, vec4 bottom) { return top + bottom * (1.0 - top.a); }
${spec.glsl}
void main() { outColor = transition(vUv, uProgress); }
`;
}

/**
 * Draws one layer onto a backdrop: maps the output fragment to layer uv (uMatrix, from gl/layout.js uvMatrix), samples
 * the layer (4 taps when it is drawn smaller than half size, so shrunken layers do not shimmer), anti-aliases its edges
 * over one output pixel, applies opacity and composites with a blend mode (gl/blend.js). uUseColor draws a flat colour
 * instead of a texture (solids without effects need no texture at all).
 */
export const COMPOSITE_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uBackdrop;
uniform sampler2D uLayer;
uniform mat3 uMatrix;
uniform vec2 uLayerSize;   // texels of uLayer
uniform float uOpacity;
uniform float uMode;       // BLEND_MODES index
uniform float uHasBackdrop;
uniform float uUseColor;
uniform vec4 uColor;       // premultiplied
out vec4 outColor;
${BLEND_GLSL}
const float MINIFY_FOOTPRINT = 1.5;  // texels per output pixel above which one bilinear tap starts to alias
void main() {
  vec2 uv = (uMatrix * vec3(gl_FragCoord.xy, 1.0)).xy;
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  vec2 aa = max(abs(dx) + abs(dy), vec2(1e-7));
  vec2 edge = clamp(min(uv, 1.0 - uv) / aa + 0.5, 0.0, 1.0);  // coverage of this pixel by the layer, per axis
  vec4 s;
  if (uUseColor > 0.5) s = uColor;
  else {
    float footprint = max(length(dx * uLayerSize), length(dy * uLayerSize));
    if (footprint <= MINIFY_FOOTPRINT) s = texture(uLayer, uv);
    else s = 0.25 * (texture(uLayer, uv + 0.25 * (dx + dy)) + texture(uLayer, uv + 0.25 * (dx - dy))
                   + texture(uLayer, uv - 0.25 * (dx + dy)) + texture(uLayer, uv - 0.25 * (dx - dy)));
  }
  s *= edge.x * edge.y * uOpacity;
  vec4 b = uHasBackdrop > 0.5 ? texelFetch(uBackdrop, ivec2(gl_FragCoord.xy), 0) : vec4(0.0);
  outColor = composite(b, s, int(uMode + 0.5));
}`;

/**
 * Copies a texture to the bound target at its size: uFlip turns an uploaded image upright, uDither adds ±half an 8-bit
 * step of noise when a half-float frame goes out to an 8-bit canvas (smooth gradients without banding).
 */
export const COPY_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform float uFlip;
uniform float uDither;
uniform float uOpaque;
in vec2 vUv;
out vec4 outColor;
float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main() {
  vec4 c = texture(uSrc, vec2(vUv.x, mix(vUv.y, 1.0 - vUv.y, uFlip)));
  c.rgb += uDither * (hash(gl_FragCoord.xy) + hash(gl_FragCoord.yx + 17.0) - 1.0) / 255.0;
  outColor = mix(c, vec4(clamp(c.rgb, 0.0, 1.0), 1.0), uOpaque);
}`;

/** Fills the bound target with one premultiplied colour (solid layers that carry effects). */
export const FILL_FS = /* glsl */ `#version 300 es
precision highp float;
uniform vec4 uColor;
out vec4 outColor;
void main() { outColor = uColor; }`;

/** Mixes two same-size textures (an adjustment layer's result over what lay below, by its opacity). */
export const MIX_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uA;
uniform sampler2D uB;
uniform float uAmount;
out vec4 outColor;
void main() { ivec2 p = ivec2(gl_FragCoord.xy); outColor = mix(texelFetch(uA, p, 0), texelFetch(uB, p, 0), uAmount); }`;

/** Box-filters the frame down to the scope size and turns it top row first (so readPixels rows run top-down). */
export const SCOPE_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform vec2 uOutSize;
uniform float uTaps;  // bilinear taps a side per output pixel
out vec4 outColor;
void main() {
  vec2 cell = vec2(gl_FragCoord.x, uOutSize.y - gl_FragCoord.y) / uOutSize;  // centre of this output pixel, flipped
  vec4 sum = vec4(0.0);
  for (int j = 0; j < ${MAX_SCOPE_TAPS}; j++) {
    if (float(j) >= uTaps) break;
    for (int i = 0; i < ${MAX_SCOPE_TAPS}; i++) {
      if (float(i) >= uTaps) break;
      vec2 offset = (vec2(float(i), float(j)) + 0.5) / uTaps - 0.5;
      sum += texture(uSrc, cell + offset / uOutSize);
    }
  }
  outColor = vec4(clamp(sum.rgb / (uTaps * uTaps), 0.0, 1.0), 1.0);
}`;
