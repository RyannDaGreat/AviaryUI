/*
  Blending two inputs (category Blend). Blend composites a foreground over a background with a blend mode, opacity and
  mask; Height Blend merges two height maps where the higher one wins (moss in brick gaps, sand between stones).
*/
import {glslSwitch} from "../glsl/chunks-adjust.js";

/**
 * Blend modes: label and GLSL of the blended colour from cb (background rgb) and cs (foreground rgb). Formulas follow
 * W3C Compositing and Blending Level 1, section 10, where the mode is in it. Append only: saved graphs store the index.
 */
export const BLEND_MODES = [
  ["Normal", "cs"],
  ["Add", "cb + cs"],
  ["Subtract", "cb - cs"],
  ["Multiply", "cb * cs"],
  ["Screen", "blendScreen(cb, cs)"],
  ["Overlay", "blendOverlay(cb, cs)"],
  ["Soft Light", "blendSoftLight(cb, cs)"],
  ["Hard Light", "blendHardLight(cb, cs)"],
  ["Darken", "min(cb, cs)"],
  ["Lighten", "max(cb, cs)"],
  ["Difference", "abs(cb - cs)"],
  ["Exclusion", "cb + cs - 2.0 * cb * cs"],
  ["Divide", "cb / max(cs, DIVIDE_FLOOR)"],
  ["Color Dodge", "blendColorDodge(cb, cs)"],
  ["Color Burn", "blendColorBurn(cb, cs)"],
  ["Linear Burn", "cb + cs - 1.0"],
  ["Linear Light", "cb + 2.0 * cs - 1.0"],
  ["Vivid Light", "blendVividLight(cb, cs)"],
  ["Pin Light", "blendPinLight(cb, cs)"],
  ["Hard Mix", "step(1.0, cb + cs)"],
  ["Hue", "blendSetLum(blendSetSat(cs, blendSat(cb)), blendLum(cb))"],
  ["Saturation", "blendSetLum(blendSetSat(cb, blendSat(cs)), blendLum(cb))"],
  ["Color", "blendSetLum(cs, blendLum(cb))"],
  ["Luminosity", "blendSetLum(cb, blendLum(cs))"],
];

export default [
  {
    type: "blend",
    name: "Blend",
    category: "Blend",
    icon: "mdi:layers",
    keywords: "mix composite layer multiply screen overlay add subtract mask lerp",
    inputs: [
      {id: "fg", name: "Foreground", type: "any", default: 1},
      {id: "bg", name: "Background", type: "any", default: 0},
      {id: "mask", name: "Mask", type: "gray", default: 1},
    ],
    outputs: [{id: "out", name: "Out", type: "any"}],
    params: [
      {id: "mode", name: "Mode", kind: "enum", options: BLEND_MODES.map(([label]) => label), default: 0},
      {id: "opacity", name: "Opacity", kind: "float", min: 0, max: 1, default: 1},
      {id: "clamp", name: "Clamp 0..1", kind: "bool", default: true},
    ],
    // W3C source-over with blending, non-premultiplied, with as = cover = fg alpha * opacity * mask and ab = bg alpha:
    // blended = (1 - ab) * cs + ab * B(cb, cs); co = (as * blended + ab * (1 - as) * cb) / ao, ao = as + ab * (1 - as).
    // With opaque inputs (every gray map) this is mix(cb, B(cb, cs), opacity * mask).
    glsl: `
  const float DIVIDE_FLOOR = 1.0 / 1024.0;  // Divide's smallest divisor: a zero would write inf into the texture
  vec4 fg = in_fg(uv), bg = in_bg(uv);
  vec3 cb = bg.rgb, cs = fg.rgb, mixed;
${glslSwitch("p_mode", "mixed", BLEND_MODES.map(([, expression]) => expression))}
  vec3 blended = mix(cs, mixed, bg.a);
  float cover = fg.a * p_opacity * in_mask(uv);
  float alpha = cover + bg.a * (1.0 - cover);
  vec3 co = alpha != 0.0 ? (cover * blended + bg.a * (1.0 - cover) * cb) / alpha : vec3(0.0);
  return p_clamp ? clamp(vec4(co, alpha), 0.0, 1.0) : vec4(co, alpha);`,
  },
  {
    type: "heightblend",
    name: "Height Blend",
    category: "Blend",
    icon: "mdi:terrain",
    keywords: "height merge layer material mask displacement",
    inputs: [
      {id: "top", name: "Height Top", type: "gray", default: 0.5},
      {id: "bottom", name: "Height Bottom", type: "gray", default: 0.5},
      {id: "mask", name: "Mask", type: "gray", default: 1},
    ],
    outputs: [{id: "height", name: "Height", type: "gray"}, {id: "mask", name: "Mask", type: "gray"}],
    params: [
      {id: "offset", name: "Height Offset", kind: "float", min: -1, max: 1, default: 0},
      {id: "contrast", name: "Contrast", kind: "float", min: 0, max: 1, default: 0.9},
    ],
    // Mask is 1 where top + offset rises above bottom, with a linear transition w = 1 - contrast height units wide
    // (a step at contrast 1, since the ramp would divide by zero), times the Mask input. Height is
    // mix(bottom, top + offset, mask): feed Mask to Blend nodes to layer the two materials' colours the same way.
    helpers: `
float heightMask(vec2 p) {
  float d = in_top(p) + p_offset - in_bottom(p);
  float w = 1.0 - p_contrast;
  return (w > 0.0 ? clamp(d / w + 0.5, 0.0, 1.0) : step(0.0, d)) * in_mask(p);
}`,
    glsl: {
      height: `return mix(in_bottom(uv), in_top(uv) + p_offset, heightMask(uv));`,
      mask: `return heightMask(uv);`,
    },
  },
];
