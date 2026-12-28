// Fast gaussian blur of any radius. Small blurs run as two separable passes at full resolution. Large blurs first halve
// the image (a 4×4 tent filter per halving, no aliasing) until the gaussian is at most MAX_LEVEL_SIGMA texels wide,
// blur there, and come back up with a smooth bicubic B-spline filter, so a 200 px blur costs about as much as a 6 px one.

import {FULLSCREEN_VS, createProgram, setTexture, setUniform} from "./core.js";

const MAX_LEVEL_SIGMA = 3;     // texels of sigma blurred per level before halving again: at most 9 taps a side
const MAX_KERNEL_RADIUS = 48;  // shader loop bound (taps a side); only reached when the image is too small to halve
const MIN_SIGMA = 0.15;        // narrower gaussians change no 8-bit value: the pass is a plain copy
const RESAMPLE_VARIANCE = 0.85;  // texels² of blur the halving and the B-spline upsample add, taken off the gaussian

const DOWNSAMPLE_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform vec2 uTexel;  // source texel size
in vec2 vUv;
out vec4 outColor;
void main() {
  // four bilinear taps one source texel off the centre on each diagonal: a 4x4 tent over the 2x2 block this texel covers
  outColor = 0.25 * (texture(uSrc, vUv + uTexel * vec2(-1.0, -1.0)) + texture(uSrc, vUv + uTexel * vec2(1.0, -1.0))
                   + texture(uSrc, vUv + uTexel * vec2(-1.0, 1.0)) + texture(uSrc, vUv + uTexel * vec2(1.0, 1.0)));
}`;

const GAUSSIAN_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform vec2 uStep;     // one texel along the blur direction
uniform float uSigma;   // texels
uniform float uRadius;  // taps a side
in vec2 vUv;
out vec4 outColor;
float weight(float x) { return exp(-x * x / (2.0 * uSigma * uSigma)); }
void main() {
  vec4 sum = texture(uSrc, vUv);
  float total = 1.0;
  // pairs of taps merged into one bilinear fetch at their weighted position: half the fetches of a plain kernel
  for (int i = 1; i <= ${MAX_KERNEL_RADIUS}; i += 2) {
    float x = float(i);
    if (x > uRadius) break;
    float a = weight(x), b = x + 1.0 <= uRadius ? weight(x + 1.0) : 0.0;
    float w = a + b, offset = (x * a + (x + 1.0) * b) / w;
    sum += (texture(uSrc, vUv + uStep * offset) + texture(uSrc, vUv - uStep * offset)) * w;
    total += 2.0 * w;
  }
  outColor = sum / total;
}`;

const UPSAMPLE_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform vec2 uSrcSize;
in vec2 vUv;
out vec4 outColor;
void main() {
  // cubic B-spline from four bilinear fetches (GPU Gems 2, ch. 20): smooth (C2) where bilinear would show the coarse grid
  vec2 p = vUv * uSrcSize - 0.5, i = floor(p), f = p - i;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
  vec2 w3 = f * f * f / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3;
  vec2 c0 = (i - 1.0 + w1 / g0 + 0.5) / uSrcSize, c1 = (i + 1.0 + w3 / g1 + 0.5) / uSrcSize;
  outColor = g0.y * (g0.x * texture(uSrc, vec2(c0.x, c0.y)) + g1.x * texture(uSrc, vec2(c1.x, c0.y)))
           + g1.y * (g0.x * texture(uSrc, vec2(c0.x, c1.y)) + g1.x * texture(uSrc, vec2(c1.x, c1.y)));
}`;

/**
 * Pure function. How many times to halve an image before blurring it by sigma, and the sigma left at that level.
 *
 * @param {number} sigma - Gaussian sigma in full-resolution pixels
 * @param {number} width
 * @param {number} height
 * @returns {{levels: number, sigma: number}}
 *
 * @example blurPlan(2, 960, 540) // {levels: 0, sigma: 2}
 * @example blurPlan(50, 960, 540).levels // 5 (blur 30x17 texels by about 1.3)
 */
export function blurPlan(sigma, width, height) {
  let levels = 0;
  while (sigma / 2 ** levels > MAX_LEVEL_SIGMA && Math.ceil(width / 2 ** (levels + 1)) >= 2 && Math.ceil(height / 2 ** (levels + 1)) >= 2) levels++;
  const levelSigma = levels ? Math.sqrt(Math.max(sigma * sigma / 4 ** levels - RESAMPLE_VARIANCE, MIN_SIGMA * MIN_SIGMA)) : sigma;
  return {levels, sigma: levelSigma};
}

/** Gaussian blur over render targets from a TargetPool. */
export class Blurrer {
  /**
   * @param {WebGL2RenderingContext} gl
   * @param {import("./core.js").TargetPool} pool
   */
  constructor(gl, pool) {
    this.gl = gl;
    this.pool = pool;
    this.downsample = createProgram(gl, FULLSCREEN_VS, DOWNSAMPLE_FS, "blur downsample");
    this.gaussian = createProgram(gl, FULLSCREEN_VS, GAUSSIAN_FS, "blur gaussian");
    this.upsample = createProgram(gl, FULLSCREEN_VS, UPSAMPLE_FS, "blur upsample");
    this.vec = new Float32Array(2);
  }

  /**
   * Command. Draws one full-frame pass of `program` into `target` reading `texture`.
   *
   * @param {WebGLProgram} program
   * @param {object} target - Pool target
   * @param {WebGLTexture} texture
   */
  begin(program, target, texture) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, target.width, target.height);
    gl.useProgram(program);
    setTexture(gl, program, "uSrc", texture, 0);
  }

  /**
   * Command. One separable gaussian pass.
   *
   * @param {WebGLTexture} texture
   * @param {number} width - Texture (and output) width
   * @param {number} height
   * @param {number} sigma - Texels
   * @param {boolean} vertical
   * @returns {object} A pool target the caller releases
   */
  gaussianPass(texture, width, height, sigma, vertical) {
    const gl = this.gl, target = this.pool.acquire(width, height);
    this.begin(this.gaussian, target, texture);
    this.vec[0] = vertical ? 0 : 1 / width; this.vec[1] = vertical ? 1 / height : 0;
    setUniform(gl, this.gaussian, "uStep", this.vec);
    setUniform(gl, this.gaussian, "uSigma", Math.max(sigma, MIN_SIGMA));
    setUniform(gl, this.gaussian, "uRadius", sigma < MIN_SIGMA ? 0 : Math.min(Math.ceil(3 * sigma), MAX_KERNEL_RADIUS));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return target;
  }

  /**
   * Command. Blurs a texture by a gaussian of the given sigma.
   *
   * @param {WebGLTexture} texture - Premultiplied RGBA, width × height
   * @param {number} width
   * @param {number} height
   * @param {number} sigma - Full-resolution pixels
   * @returns {object} A width × height pool target the caller releases
   */
  blur(texture, width, height, sigma) {
    const gl = this.gl, pool = this.pool;
    const plan = blurPlan(sigma, width, height);
    if (!plan.levels) {
      const horizontal = this.gaussianPass(texture, width, height, plan.sigma, false);
      const result = this.gaussianPass(horizontal.texture, width, height, plan.sigma, true);
      pool.release(horizontal);
      return result;
    }
    let current = null, currentTexture = texture, w = width, h = height;
    for (let level = 1; level <= plan.levels; level++) {
      const next = pool.acquire(Math.ceil(width / 2 ** level), Math.ceil(height / 2 ** level));
      this.begin(this.downsample, next, currentTexture);
      this.vec[0] = 1 / w; this.vec[1] = 1 / h;
      setUniform(gl, this.downsample, "uTexel", this.vec);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (current) pool.release(current);
      current = next; currentTexture = next.texture; w = next.width; h = next.height;
    }
    const horizontal = this.gaussianPass(currentTexture, w, h, plan.sigma, false);
    pool.release(current);
    const blurred = this.gaussianPass(horizontal.texture, w, h, plan.sigma, true);
    pool.release(horizontal);
    const result = pool.acquire(width, height);
    this.begin(this.upsample, result, blurred.texture);
    this.vec[0] = w; this.vec[1] = h;
    setUniform(gl, this.upsample, "uSrcSize", this.vec);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    pool.release(blurred);
    return result;
  }

  /** Command. Frees the programs. */
  dispose() {
    for (const program of [this.downsample, this.gaussian, this.upsample]) this.gl.deleteProgram(program);
  }
}
