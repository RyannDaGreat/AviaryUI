/**
 * Sprites: one pool of small camera-facing particles for the water and air effects (spray, mist, bubbles, leaves, embers, dust, breath).
 * One draw call. Three looks, picked per particle: a square pixel, a soft puff (dithered into steps so it stays pixel art) and a bubble
 * (a ring with a highlight). They move on the CPU: gravity, drag, wind, sway, growth, fade, and a ceiling where a bubble pops.
 * Each sprite is a quad swept from its screen position in the last drawn frame (motion blur, effects/blur.js).
 */
import * as THREE from "three";
import {STREAK_VERT_GLSL, STREAK_FRAME_GLSL, STREAK_FRAG_GLSL, particleQuads, cornerAttributes, uploadCorners} from "./blur.js";
import {FRAME_GLSL} from "../shaders/frame.js"; // RENDER ORIGIN: x and z are kept relative to the renderer's origin (origin.js)

/** Looks (the `shape` of a sprite). */
export const SHAPE = {PIXEL: 0, PUFF: 1, BUBBLE: 2};
/** Sprites alive at once: the pool is a fixed GPU buffer drawn as one call, and the CPU loop runs over it every frame. */
export const MAX_SPRITES = 6000;
/** A sprite never draws smaller than this many screen pixels (a speck must stay visible far away). */
const MIN_PIXELS = 1.5;
/** Share of a sprite's life it takes to fade in, and to fade out. */
const FADE_IN = 0.12, FADE_OUT = 0.4;
/** Sway speed in radians per second of a sprite that has `sway` set. */
const SWAY_RATE = 4.5;
/** Alpha steps of the dithered puff. */
const PUFF_STEPS = 8;

const VERT = `
attribute vec3 ipos, iprev; attribute float size; attribute vec4 pcolor; attribute float shape; // ipos, iprev: frame positions (shaders/frame.js)
varying vec4 vColor; varying float vShape; varying float vFog;
uniform float uScale, uUnder, uFogDensity, uFogNear, uFogFar;
${FRAME_GLSL}
${STREAK_VERT_GLSL}
${STREAK_FRAME_GLSL}
void main() {
  vColor = pcolor; vShape = shape;
  float d = -viewFromFrame(ipos).z;
  vFog = uUnder > 0.5 ? exp(-d * uFogDensity) : 1.0 - smoothstep(uFogNear, uFogFar, d);
  gl_Position = streakCornerFrame(ipos, iprev, max(size * uScale / max(d, 0.05), ${MIN_PIXELS.toFixed(1)}), position.xy, 0.0);
}`;

/** Particle colours are given as screen values (what a painter sees); the shader turns them into linear light and tone maps like everything else. */
const FRAG = `
varying vec4 vColor; varying float vShape; varying float vFog;
${STREAK_FRAG_GLSL}
float bayer4(vec2 p) {
  const float B[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  ivec2 q = ivec2(mod(p, 4.0));
  return (B[q.x + q.y * 4] + 0.5) / 16.0;
}
void main() {
  vec2 pc = streakCoord(); // the spot on the sprite's square (what gl_PointCoord was for the old points), along its sweep
  if (pc.x < 0.0 || pc.y < 0.0 || pc.x > 1.0 || pc.y > 1.0) discard;
  float a = vColor.a * vFog * vStreakShare;
  if (vShape > 1.5) {
    // bubble: a ring on a 7 x 7 pixel grid, a bright highlight at the upper left, a faint fill
    vec2 q = (floor(pc * 7.0) + 0.5) / 7.0 - 0.5;
    float d = length(q) * 2.0;
    float ring = smoothstep(0.55, 0.75, d) * (1.0 - smoothstep(0.9, 1.05, d));
    float shine = 1.0 - step(0.13, length(q - vec2(-0.2, -0.2)));
    a *= max(max(ring, shine * 1.3), 0.12 * (1.0 - step(1.0, d)));
  } else if (vShape > 0.5) {
    // puff: a soft square of 5 x 5 pixels, cut into a few alpha steps with the ordered dither (no round shapes: everything is square)
    vec2 sq = (floor(pc * 5.0) + 0.5) / 5.0 - 0.5;
    float soft = 1.0 - smoothstep(0.0, 1.0, max(abs(sq.x), abs(sq.y)) * 2.0);
    a = floor(a * soft * soft * ${PUFF_STEPS.toFixed(1)} + bayer4(gl_FragCoord.xy)) / ${PUFF_STEPS.toFixed(1)};
  }
  if (a <= 0.01) discard;
  gl_FragColor = vec4(pow(vColor.rgb, vec3(2.2)), min(a, 1.0));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

/**
 * One pool of sprites.
 *
 * Per sprite: position, velocity, colour (rgb screen values, alpha 0..1), size in blocks, life in seconds, and a motion:
 * gravity (blocks/s^2, negative rises), drag (1/s), growth (blocks/s), `wind` (how fast, 1/s, it follows the wind), `sway` (blocks/s of
 * sideways wobble), `ceil` (a bubble that reaches this height pops), and `floor` + `land` (a drop that falls to the floor height calls `land`
 * there and ends; it draws at full strength, with no fade).
 */
export class Sprites {
  /**
   * @param {object} renderer - the Renderer (scene, uniforms)
   * @param {(x: number, y: number, z: number, size: number) => void} onPop - called where a bubble pops
   */
  constructor(renderer, onPop) {
    this.onPop = onPop; this.renderer = renderer;
    this.n = 0;
    const N = MAX_SPRITES;
    this.pos = new Float32Array(N * 3); this.prev = new Float32Array(N * 3); this.vel = new Float32Array(N * 3); this.col = new Float32Array(N * 4);
    this.size = new Float32Array(N); this.shape = new Float32Array(N);
    this.life = new Float32Array(N); this.maxLife = new Float32Array(N); this.alpha = new Float32Array(N);
    this.grav = new Float32Array(N); this.drag = new Float32Array(N); this.grow = new Float32Array(N);
    this.wind = new Float32Array(N); this.sway = new Float32Array(N); this.phase = new Float32Array(N); this.ceil = new Float32Array(N);
    this.react = new Float32Array(N); this.floor = new Float32Array(N); this.land = new Array(N).fill(null);
    this.geo = particleQuads(N);
    this.attrs = cornerAttributes(this.geo, {ipos: [this.pos, 3], iprev: [this.prev, 3], pcolor: [this.col, 4], size: [this.size, 1], shape: [this.shape, 1]});
    const u = renderer.uniforms;
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
      uniforms: {uScale: {value: 600}, uUnder: u.uUnder, uFogDensity: u.uFogDensity, uFogNear: u.uFogNear, uFogFar: u.uFogFar, uCamLocal: u.uCamLocal, uOrigin: u.uOrigin, ...renderer.motion.uniforms},
    });
    renderer.motion.onEnd(() => this.prev.set(this.pos.subarray(0, this.n * 3))); // this frame's positions are the next frame's starting points
    this.points = new THREE.Mesh(this.geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
    renderer.scene.add(this.points);
    this.points.position.set(...renderer.origin);
    renderer.originListeners.push((shift, origin) => { // the origin moved: the sprites keep their place in the world
      for (let i = 0; i < this.n; i++) for (const a of [0, 2]) { this.pos[i * 3 + a] -= shift[a]; this.prev[i * 3 + a] -= shift[a]; }
      this.points.position.set(...origin);
    });
  }

  /** Command. Sets how many pixels a block spans at distance 1 (call on resize with the canvas height in pixels). */
  setScale(pixelHeight) { this.material.uniforms.uScale.value = pixelHeight * 0.9; }

  /**
   * Command. Adds one sprite. When the pool is full the sprite is dropped: these are decoration.
   *
   * @param {object} o
   * @param {number[]} o.p - [x, y, z] in world blocks (x and z are kept relative to the render origin)
   * @param {number[]} [o.v] - velocity [x, y, z], blocks per second
   * @param {number[]} o.rgb - 0..1 each, screen values
   * @param {number} [o.alpha] - peak opacity 0..1
   * @param {number} o.size - blocks
   * @param {number} o.life - seconds
   * @param {number} [o.shape] - SHAPE.*
   * @param {number} [o.grav] - blocks/s^2, positive falls
   * @param {number} [o.drag] - velocity lost per second (1/s)
   * @param {number} [o.grow] - size gained per second
   * @param {number} [o.wind] - 0 ignores the wind; larger follows it faster (1/s)
   * @param {number} [o.sway] - sideways wobble speed, blocks/s
   * @param {number} [o.react] - 0 ignores bodies passing by; 1 is blown about as much as a leaf (effects/disturb.js)
   * @param {number} [o.ceil] - height where a bubble pops
   * @param {number} [o.floor] - height where the sprite lands (needs `land`)
   * @param {(x: number, y: number, z: number) => void} [o.land] - called where it lands; the sprite then draws without fades
   */
  add({p, v = [0, 0, 0], rgb, alpha = 1, size, life, shape = SHAPE.PIXEL, grav = 0, drag = 0, grow = 0, wind = 0, sway = 0, react = 0, ceil = Infinity, floor = -Infinity, land = null}) {
    if (this.n >= MAX_SPRITES) return;
    const i = this.n++;
    const o = this.renderer.origin;
    this.pos[i * 3] = p[0] - o[0]; this.pos[i * 3 + 1] = p[1]; this.pos[i * 3 + 2] = p[2] - o[2];
    this.prev[i * 3] = this.pos[i * 3]; this.prev[i * 3 + 1] = p[1]; this.prev[i * 3 + 2] = this.pos[i * 3 + 2];
    this.vel[i * 3] = v[0]; this.vel[i * 3 + 1] = v[1]; this.vel[i * 3 + 2] = v[2];
    this.col[i * 4] = rgb[0]; this.col[i * 4 + 1] = rgb[1]; this.col[i * 4 + 2] = rgb[2]; this.col[i * 4 + 3] = 0;
    this.size[i] = size; this.shape[i] = shape; this.life[i] = life; this.maxLife[i] = life; this.alpha[i] = alpha;
    this.grav[i] = grav; this.drag[i] = drag; this.grow[i] = grow; this.wind[i] = wind; this.sway[i] = sway; this.phase[i] = Math.random() * Math.PI * 2; this.ceil[i] = ceil;
    this.floor[i] = floor; this.land[i] = land; this.react[i] = react;
  }

  /**
   * Command. Moves, fades and removes sprites.
   * @param {number} dt - seconds
   * @param {number[]} windVelocity - [x, z] blocks per second the wind pushes at
   * @param {import("./disturb.js").Disturbances} [disturb] - bodies and blasts that push the sprites with `react` (null: nothing does)
   */
  update(dt, windVelocity, disturb = null) {
    const push = [0, 0, 0], reacting = !!disturb?.active || !!disturb?.blasts.length, [ox, , oz] = this.renderer.origin; // positions are relative to the origin: the world's callbacks get world blocks
    let i = 0;
    while (i < this.n) {
      this.life[i] -= dt;
      const k = i * 3;
      if (this.life[i] <= 0) { this.finish(i); continue; }
      const damp = Math.max(0, 1 - this.drag[i] * dt), follow = Math.min(1, this.wind[i] * dt);
      this.vel[k] = this.vel[k] * damp + (windVelocity[0] - this.vel[k]) * follow;
      this.vel[k + 1] = (this.vel[k + 1] - this.grav[i] * dt) * damp;
      this.vel[k + 2] = this.vel[k + 2] * damp + (windVelocity[1] - this.vel[k + 2]) * follow;
      if (reacting && this.react[i] > 0 && disturb.covers(this.pos[k] + ox, this.pos[k + 1], this.pos[k + 2] + oz)) {
        disturb.pushAt(this.pos[k] + ox, this.pos[k + 1], this.pos[k + 2] + oz, push);
        const r = this.react[i] * dt;
        this.vel[k] += push[0] * r; this.vel[k + 1] += push[1] * r; this.vel[k + 2] += push[2] * r;
      }
      const age = this.maxLife[i] - this.life[i], sway = this.sway[i];
      this.pos[k] += (this.vel[k] + sway * Math.cos(age * SWAY_RATE + this.phase[i])) * dt;
      this.pos[k + 1] += this.vel[k + 1] * dt;
      this.pos[k + 2] += (this.vel[k + 2] + sway * Math.sin(age * SWAY_RATE * 0.8 + this.phase[i])) * dt;
      this.size[i] += this.grow[i] * dt;
      if (this.pos[k + 1] >= this.ceil[i]) { this.life[i] = 0; this.finish(i); continue; }
      if (this.land[i]) {
        if (this.pos[k + 1] <= this.floor[i]) { const land = this.land[i], x = this.pos[k] + ox, y = this.floor[i], z = this.pos[k + 2] + oz; this.removeAt(i); land(x, y, z); continue; }
        this.col[i * 4 + 3] = this.alpha[i]; i++; continue;
      }
      const t = this.life[i] / this.maxLife[i];
      this.col[i * 4 + 3] = this.alpha[i] * Math.min(1, (1 - t) / FADE_IN) * Math.min(1, t / FADE_OUT);
      i++;
    }
    uploadCorners(this.geo, this.attrs, this.n);
  }

  /** Command. Ends sprite i (a bubble pops first, if it reached its ceiling or its time) and removes it. */
  finish(i) {
    if (this.shape[i] === SHAPE.BUBBLE) this.onPop(this.pos[i * 3] + this.renderer.origin[0], this.pos[i * 3 + 1], this.pos[i * 3 + 2] + this.renderer.origin[2], this.size[i]);
    this.removeAt(i);
  }

  /** Command. Removes sprite i by moving the last one into its place. */
  removeAt(i) {
    const last = --this.n;
    if (i === last) { this.land[i] = null; return; }
    for (const [arr, w] of [[this.pos, 3], [this.prev, 3], [this.vel, 3], [this.col, 4]]) arr.copyWithin(i * w, last * w, last * w + w);
    for (const arr of [this.size, this.shape, this.life, this.maxLife, this.alpha, this.grav, this.drag, this.grow, this.wind, this.sway, this.phase, this.ceil, this.floor, this.react]) arr[i] = arr[last];
    this.land[i] = this.land[last]; this.land[last] = null;
  }

  /** Command. Removes every sprite. */
  clear() { this.n = 0; this.land.fill(null); this.geo.setDrawRange(0, 0); }

  /** Command. Removes the points and frees the GPU buffers. */
  dispose() { this.points.removeFromParent(); this.geo.dispose(); this.material.dispose(); }
}
