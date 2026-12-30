/**
 * The spark field: every spark of every firework in one draw whose positions the graphics card computes from the world
 * clock (see shells.js `sparkAt`), so a shell costs a few buffer writes when it launches and nothing per frame on the processor. Each spark
 * is a quad swept from where it was in the last drawn frame (motion blur, effects/blur.js): the same formula at the last frame's clock.
 * Each burst is also a short-lived coloured light (finds/bulblights.js `flashLights`, splatted by the light volume): the ground and the walls
 * under it flash in the burst's colour, in a few stepped levels, the way a burst lights a night street.
 *
 * Shows are seen from far: a burst farther than `limit` blocks (the view range) is drawn along the same line of sight, closer and
 * smaller, so it looks the same from where the player stands.
 */
import * as THREE from "three";
import {sparksOf} from "./shells.js";
import {setFlashLights} from "../bulblights.js";
import {withSceneFog} from "../../shaders/fog.js";
import {STREAK_VERT_GLSL, STREAK_FRAME_GLSL, STREAK_FRAG_GLSL, particleQuads, spreadToCorners} from "../../effects/blur.js";
import {FRAME_GLSL} from "../../shaders/frame.js";
import {splitPoint} from "../../origin.js";

/**
 * Sparks in the spark buffer. A fixed GPU buffer must have a size; when a show fires more than fits, the oldest sparks (already faded)
 * are overwritten. A shell is about 100 sparks plus its rocket and trail, so this holds dozens of live bursts.
 */
export const CAPACITY = 6144;
/** Floats per spark of each attribute, in the order they are stored. */
const ATTRIBUTES = [["aOrigin", 3], ["aOriginHi", 3], ["aVel", 3], ["aBirth", 1], ["aLife", 1], ["aSize", 1], ["aFlick", 1], ["aChange", 1], ["aSeed", 1], ["aPhys", 2], ["aColor", 3], ["aColor2", 3]];
/** Largest spark size in pixels: the size the flashes had when they were points (graphics cards limit points to 64 to 256); kept so a near burst looks the same. */
const MAX_POINT_PX = 120;
/** Spark sizes at or above this are soft round glows (flashes), below it hard squares (sparks). */
const SOFT_SIZE = 5;
/** Glows are squares of this many brightness steps from the edge to the middle (the owner rule: nothing round, pixel-stepped like pixel art). */
const GLOW_STEPS = 4;
/** Trail of a rising rocket: sparks left behind, their life in seconds and size. */
const TRAIL_SPARKS = 12, TRAIL_LIFE = 0.9, TRAIL_SIZE = 0.32, TRAIL_COLOUR = [1, 0.72, 0.38];
/** The flash of a burst in the sky: a wide glow and a small bright core (size in blocks, life in seconds). */
const FLASH_GLOW = {size: 26, life: 0.55}, FLASH_CORE = {size: 9, life: 0.22};
/**
 * A burst as light: seconds it lasts, the steps it fades in (each step is one rebuild of the light volume's flash layer), and its reach as a
 * multiple of its height above the ground (the light falls off to zero there, so the ground under it gets a part of it).
 */
const FLASH_LIGHT_LIFE = 0.8, FLASH_LIGHT_STEPS = 3, FLASH_REACH = 1.6;
/** A rocket has almost no drag or gravity (it is powered); this is its drag, which must not be zero (the flight formula divides by it). */
const ROCKET_DRAG = 0.001;
const VERT = `
attribute vec3 aOrigin, aOriginHi, aVel, aColor, aColor2; // the burst's place as world (hi, lo): aOriginHi is a multiple of the origin step, aOrigin the small rest (origin.js splitPoint)
attribute float aBirth, aLife, aSize, aFlick, aChange, aSeed;
attribute vec2 aPhys;
uniform float uTime, uPrevTime, uScale, uLimit;
uniform vec3 uEyeHi, uEyeLo, uPrevEyeHi, uPrevEyeLo; // the eye now and in the last drawn frame, as world (hi, lo)
varying vec4 vColor;
varying float vSoft;
${FRAME_GLSL}
${STREAK_VERT_GLSL}
${STREAK_FRAME_GLSL}
/** Where the spark is at a clock seen from an eye (a burst beyond uLimit is pulled in along the line of sight); squash is the pull. */
vec3 sparkAt(float age, vec3 eye, out float squash) {
  float k = aPhys.x, e = 1.0 - exp(-k * age);
  vec3 offset = aVel * e / k;
  offset.y -= aPhys.y / k * (age - e / k);
  vec3 origin = frameFromSplit(aOriginHi, aOrigin); // the frame position of the burst
  float far = length(origin - eye);
  squash = min(1.0, uLimit / max(far, 1.0));
  return eye + (origin - eye) * squash + offset * squash;
}
void main() {
  float age = uTime - aBirth;
  if (age < 0.0 || age > aLife) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vColor = vec4(0.0); vSoft = 0.0; return; }
  float squash, prevSquash;
  vec3 eye = frameFromSplit(uEyeHi, uEyeLo), prevEye = frameFromSplit(uPrevEyeHi, uPrevEyeLo);
  vec3 p = sparkAt(age, eye, squash);
  float prevAge = uPrevTime - aBirth;
  vec3 prev = prevAge >= 0.0 ? sparkAt(prevAge, prevEye, prevSquash) : p; // born since the last frame: no streak yet
  float f = age / aLife;
  vec3 c = (aChange > 0.0 && f > aChange) ? aColor2 : aColor;
  c = mix(vec3(1.0), c, smoothstep(0.0, 0.12, f));
  float a = pow(1.0 - f, 0.8);
  float glitter = fract(sin(floor(uTime * 24.0) * 12.9898 + aSeed * 78.233) * 43758.5453);
  a *= mix(1.0, step(0.4, glitter), aFlick * smoothstep(0.3, 0.55, f));
  vColor = vec4(c, a);
  vSoft = step(${SOFT_SIZE.toFixed(1)}, aSize);
  float d = -viewFromFrame(p).z;
  gl_Position = streakCornerFrame(p, prev, clamp(aSize * squash * uScale / max(d, 0.05), 1.5, ${MAX_POINT_PX.toFixed(1)}), position.xy, 0.0);
}`;
const FRAG = `
varying vec4 vColor;
varying float vSoft;
${STREAK_FRAG_GLSL}
void main() {
  vec2 pc = streakCoord(); // the spot on the spark's square, along its sweep
  if (vColor.a <= 0.0 || pc.x < 0.0 || pc.y < 0.0 || pc.x > 1.0 || pc.y > 1.0) discard;
  vec2 q = abs(pc - 0.5) * 2.0;
  float soft = ceil((1.0 - max(q.x, q.y)) * ${GLOW_STEPS.toFixed(1)}) / ${GLOW_STEPS.toFixed(1)};
  gl_FragColor = vec4(pow(vColor.rgb, vec3(2.2)) * (vSoft > 0.5 ? soft * 0.45 : 1.0), vColor.a * vStreakShare);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
/**
 * Pure function. The bursts that are lit at a time, as lights for the light volume: colour scaled by the burst's stepped fade.
 *
 * @param {Array<{at: number[], colour: number[], birth: number, radius: number}>} flashes
 * @param {number} clock - world clock, seconds
 * @returns {number[][]} [x, y, z, r, g, b, radius] per lit burst
 *
 * @example litFlashes([{at: [0, 60, 0], colour: [1, 0.2, 0.2], birth: 10, radius: 80}], 10.1) // [[0, 60, 0, 1, 0.2, 0.2, 80]] (first step: full)
 * @example litFlashes([{at: [0, 60, 0], colour: [1, 0.2, 0.2], birth: 10, radius: 80}], 9) // [] (not burst yet)
 */
export function litFlashes(flashes, clock) {
  const out = [];
  for (const f of flashes) {
    const age = clock - f.birth;
    if (age < 0 || age >= FLASH_LIGHT_LIFE) continue;
    const level = Math.ceil((1 - age / FLASH_LIGHT_LIFE) * FLASH_LIGHT_STEPS) / FLASH_LIGHT_STEPS;
    out.push([...f.at, ...f.colour.map(c => c * level), f.radius]);
  }
  return out;
}

export class SparkField {
  /**
   * @param {THREE.Scene} scene
   * @param {import("../../effects/blur.js").MotionFrame} motion - the renderer's last-frame camera: sparks streak with their screen motion
   * @param {{uCamLocal: object, uOrigin: object}} frame - the renderer's shared uniforms (shaders/frame.js)
   */
  constructor(scene, motion, frame) {
    this.data = Object.fromEntries(ATTRIBUTES.map(([name, size]) => [name, new Float32Array(CAPACITY * size)]));
    this.geo = particleQuads(CAPACITY);
    this.corners = {}; // the same values on the four corners of each spark's quad
    for (const [name, size] of ATTRIBUTES) {
      this.corners[name] = new Float32Array(CAPACITY * 4 * size);
      const attr = new THREE.BufferAttribute(this.corners[name], size);
      attr.setUsage(THREE.DynamicDrawUsage);
      this.geo.setAttribute(name, attr);
    }
    this.geo.setDrawRange(0, CAPACITY * 6);
    this.birth = this.data.aBirth.fill(1e9); // never alive until written
    spreadToCorners(this.birth, 1, this.corners.aBirth, 0, CAPACITY);
    this.material = withSceneFog(new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {uTime: {value: 0}, uPrevTime: {value: 0}, uScale: {value: 600}, uLimit: {value: 200}, uEyeHi: {value: new THREE.Vector3()}, uEyeLo: {value: new THREE.Vector3()}, uPrevEyeHi: {value: new THREE.Vector3()}, uPrevEyeLo: {value: new THREE.Vector3()}, uCamLocal: frame.uCamLocal, uOrigin: frame.uOrigin, ...motion.uniforms},
    }));
    this.motion = motion;
    this.onFrameEnd = () => { const u = this.material.uniforms; u.uPrevTime.value = u.uTime.value; u.uPrevEyeHi.value.copy(u.uEyeHi.value); u.uPrevEyeLo.value.copy(u.uEyeLo.value); };
    motion.onEnd(this.onFrameEnd);
    this.points = new THREE.Mesh(this.geo, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.next = 0; this.dirty = false;
    this.scene = scene; this.clock = 0;
    /** Bursts as lights: {at, colour, birth, radius}; `lit` is the key of the list last given to the light volume. */
    this.flashes = []; this.lit = "";
  }

  /** Command. Writes one spark into the ring buffer. `s` has the attribute values by name. */
  write(spark) {
    const {hi, lo} = splitPoint(spark.aOrigin), s = {...spark, aOrigin: lo, aOriginHi: hi};
    const i = this.next;
    this.next = (this.next + 1) % CAPACITY;
    for (const [name, size] of ATTRIBUTES) {
      const v = s[name];
      if (size === 1) this.data[name][i] = v;
      else for (let k = 0; k < size; k++) this.data[name][i * size + k] = v[k];
      spreadToCorners(this.data[name], size, this.corners[name], i, i + 1);
    }
    this.dirty = true;
  }

  /**
   * Command. Launches a shell: the rocket climbing and trailing sparks, then the burst with its flashes, all timed from the launch clock.
   *
   * @param {number[]} from - [x, y, z] launch point
   * @param {number} launch - world clock (seconds) of the launch
   * @param {{kind: string, rise: number, height: number, drift: number[], seed: number, colours: number[][]}} shell
   * @param {number} groundY - ground height under the burst (the burst's light reaches it)
   */
  addShell(from, launch, shell, groundY) {
    const {rise, height, drift} = shell, burstAt = [from[0] + drift[0], from[1] + height, from[2] + drift[1]], burst = launch + rise;
    const rocketVel = [drift[0] / rise, height / rise, drift[1] / rise];
    const base = {aFlick: 0, aChange: 0, aSeed: 0, aColor2: [0, 0, 0]};
    this.write({...base, aOrigin: from, aVel: rocketVel, aBirth: launch, aLife: rise, aSize: 0.5, aPhys: [ROCKET_DRAG, 0], aColor: [1, 0.85, 0.55]});
    for (let i = 0; i < TRAIL_SPARKS; i++) {
      const f = i / TRAIL_SPARKS, at = [from[0] + drift[0] * f, from[1] + height * f, from[2] + drift[1] * f];
      this.write({...base, aOrigin: at, aVel: [(i % 3 - 1) * 0.8, -1.2, (i % 2 - 0.5) * 0.8], aBirth: launch + f * rise, aLife: TRAIL_LIFE, aSize: TRAIL_SIZE, aPhys: [1.2, 3], aColor: TRAIL_COLOUR});
    }
    for (const [i, sp] of sparksOf(shell.kind, shell.seed, shell.colours).entries()) {
      this.write({aOrigin: burstAt, aVel: sp.dir.map(c => c * sp.speed), aBirth: burst, aLife: sp.life, aSize: sp.size, aFlick: sp.flicker, aChange: sp.change, aSeed: i + (shell.seed % 997),
        aPhys: [sp.drag, sp.gravity], aColor: sp.color, aColor2: sp.color2 ?? sp.color});
    }
    const tint = shell.colours[0];
    for (const {size, life} of [FLASH_GLOW, FLASH_CORE]) this.write({...base, aOrigin: burstAt, aVel: [0, 0, 0], aBirth: burst, aLife: life, aSize: size, aPhys: [1, 0], aColor: size === FLASH_CORE.size ? [1, 1, 1] : tint});
    this.flashes.push({at: burstAt, colour: tint, birth: burst, radius: Math.max(1, burstAt[1] - groundY) * FLASH_REACH});
  }

  /**
   * Command. Per frame: the clock and the view for the shader, and the bursts that are lit (given to the light volume when they change).
   *
   * @param {number} clock - world clock, seconds
   * @param {number[]} eye - camera [x, y, z]
   * @param {number} pixelHeight - drawing buffer height in pixels
   * @param {number} limit - farthest distance a burst is drawn at (blocks)
   */
  update(clock, eye, pixelHeight, limit) {
    this.clock = clock;
    const u = this.material.uniforms;
    u.uTime.value = clock; u.uScale.value = pixelHeight * 0.9; u.uLimit.value = limit; const {hi, lo} = splitPoint(eye); u.uEyeHi.value.set(...hi); u.uEyeLo.value.set(...lo);
    if (this.dirty) { for (const [name] of ATTRIBUTES) this.geo.getAttribute(name).needsUpdate = true; this.dirty = false; }
    this.flashes = this.flashes.filter(f => clock - f.birth < FLASH_LIGHT_LIFE);
    const lit = litFlashes(this.flashes, clock);
    const key = lit.map(l => l.join(",")).join(";");
    if (key !== this.lit) { this.lit = key; setFlashLights(lit); }
  }

  /** Command. Frees the buffers. */
  dispose() {
    this.scene.remove(this.points);
    this.motion.offEnd(this.onFrameEnd);
    this.geo.dispose(); this.material.dispose();
    this.flashes = []; this.lit = ""; setFlashLights([]);
  }
}

