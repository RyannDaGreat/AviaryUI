// Helpers the demo documents build with: shader-painted layers (procedural imagery on the GPU), canvas-drawn layers,
// text layers and gradient masks. Everything here is original, generated artwork: no image files are bundled.
import {Surface} from "../engine/surface.js";
import {rasterNode, textNode} from "../engine/doc.js";
import {ensureFont, renderText} from "../engine/text.js";
import {getRenderer} from "../state/render.js";

/** GLSL every art shader starts with: hashes, value noise, fractal noise and a few helpers. `uSize` is the layer's size in pixels. */
export const ART_GLSL = `
uniform vec2 uSize;
float hash21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 6; i++) { s += a * vnoise(p); p = m * p; a *= 0.5; }
  return s;
}
vec3 hexc(float r, float g, float b) { return vec3(r, g, b) / 255.0; }
vec3 hexc(int r, int g, int b) { return vec3(float(r), float(g), float(b)) / 255.0; }
`;

/**
 * Command (GPU). Paint a surface with a fragment shader. The shader writes straight RGBA; gl_FragCoord.xy is the pixel
 * (x, y) with y counted from the top.
 *
 * @param {number} width
 * @param {number} height
 * @param {string} body - GLSL after ART_GLSL: defines `vec4 paint(vec2 p)`; p is the pixel position
 * @param {object} [uniforms]
 * @returns {Surface}
 */
export function shaderSurface(width, height, body, uniforms = {}) {
  const {gpu} = getRenderer();
  const target = gpu.acquire(width, height, "rgba8", true);
  gpu.draw(`${ART_GLSL}\n${body}\nvoid main() { outColor = paint(gl_FragCoord.xy); }`, target, {uSize: [width, height], ...uniforms});
  const surface = new Surface(width, height);
  surface.ctx.putImageData(gpu.read(target), 0, 0);
  surface.touch();
  gpu.release(target);
  return surface;
}

/**
 * Command. Draw a surface with the 2D canvas.
 *
 * @param {number} width
 * @param {number} height
 * @param {(ctx: CanvasRenderingContext2D, width: number, height: number) => void} draw
 * @returns {Surface}
 */
export function canvasSurface(width, height, draw) {
  const surface = new Surface(width, height);
  surface.ctx.save();
  draw(surface.ctx, width, height);
  surface.ctx.restore();
  surface.touch();
  return surface;
}

/**
 * Command. A greyscale mask surface from a function giving white (1) to black (0) for each pixel's position.
 *
 * @param {number} width
 * @param {number} height
 * @param {(x: number, y: number) => number} value - 0..1
 * @returns {Surface}
 */
export function maskSurface(width, height, value) {
  const surface = new Surface(width, height);
  const image = surface.ctx.createImageData(width, height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const v = Math.round(255 * Math.max(0, Math.min(1, value(x, y)))), i = (y * width + x) * 4;
    image.data[i] = image.data[i + 1] = image.data[i + 2] = v;
    image.data[i + 3] = 255;
  }
  surface.ctx.putImageData(image, 0, 0);
  surface.touch();
  return surface;
}

/**
 * Command (async: loads the font). A text layer node.
 *
 * @param {string} name
 * @param {object} text - See engine/text.js; missing fields get defaults
 * @param {object} [extra] - Node fields (opacity, blend...)
 */
export async function textLayer(name, text, extra = {}) {
  const full = {content: "", font: "Inter", size: 64, weight: 400, italic: false, color: "#ffffff", align: "left", lineHeight: 1.15, tracking: 0, x: 0, y: 0, width: null, ...text};
  await ensureFont(full);
  return textNode(name, full, renderText(full), extra);
}

/** Command. A raster layer node from a surface. */
export const layer = (name, surface, extra = {}) => rasterNode(name, surface, extra);

/**
 * Pure function. Smooth step from 0 to 1 between two edges, for mask and shape maths.
 *
 * @example smoothstep(0, 10, 5) // 0.5
 * @example smoothstep(0, 10, -3) // 0
 * @example smoothstep(0, 10, 20) // 1
 */
export function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}
