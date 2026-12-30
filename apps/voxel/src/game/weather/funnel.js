/**
 * The look of a tornado: a tapered tube of grey-brown condensation that hangs from the cloud deck to the ground, bends in the wind and turns, and a skirt of
 * lifted dust at its foot. One mesh each, made once and moved by uniforms (the vertex shader builds the shape from `aAngle` and `aHeight`), so a tornado costs two draw
 * calls and no geometry work per frame. It reads the weather (`tornadoes` come from storms.js `evaluate`), never the other way round.
 */
import * as THREE from "three";
import {withSceneFog} from "../shaders/fog.js";
import {CLOUD_BASE_Y} from "./dome.js";
import {smoothstep, lerp} from "../noise.js";
import {FRAME_GLSL} from "../shaders/frame.js";
import {splitPoint} from "../origin.js";

/** Rings and segments of the tube (a ring every few blocks is enough for a smooth bend; 20 segments round is round at this size). */
const RINGS = 28, SEGMENTS = 20;
/** The tube's radius at the foot and at the top, as multiples of the tornado's core radius (the top is the wide mouth under the cloud). */
const FOOT_SHARE = 0.35, TOP_SHARE = 1.9;
/** Sideways bend at the top in blocks per block of core radius, and how fast it sways (radians per second). */
const SWAY_PER_CORE = 1.6, SWAY_RATE = 0.7;
/** The dust skirt: its radius as a multiple of the core, its height in blocks, its opacity share. */
const SKIRT_RADIUS = 2.4, SKIRT_HEIGHT = 14, SKIRT_ALPHA = 0.5;
/** Opacity of the tube at full strength. Colours (screen values): dark core band and light band of the condensation, and the lifted dust. */
const TUBE_ALPHA = 0.85, DARK = [0.13, 0.12, 0.12], LIGHT = [0.46, 0.44, 0.42], DUST = [0.36, 0.29, 0.22];
/** Turn speed of the bands (radians per second at the foot) and how many bands go round. */
const TURN_RATE = 3.2, BANDS = 11;

const VERT = `
${FRAME_GLSL}
attribute float aAngle, aHeight;
// uBaseHi, uBaseLo: the tornado's foot or top as world (hi, lo), shaders/frame.js frameFromSplit
uniform vec3 uBaseHi, uBaseLo; uniform float uLength, uFoot, uTop, uSway, uTime;
varying float vAngle, vHeight;
void main() {
  vAngle = aAngle; vHeight = aHeight;
  float h = aHeight, r = mix(uFoot, uTop, pow(h, 1.7));
  vec2 bend = vec2(sin(h * 3.1 + uTime * ${SWAY_RATE.toFixed(2)}), cos(h * 2.3 + uTime * ${(SWAY_RATE * 0.8).toFixed(2)})) * uSway * h * h;
  vec3 base = frameFromSplit(uBaseHi, uBaseLo);
  vec3 p = vec3(base.x + cos(aAngle) * r + bend.x, base.y + h * uLength, base.z + sin(aAngle) * r + bend.y);
  gl_Position = projectionMatrix * vec4(viewFromFrame(p), 1.0);
}`;
const FRAG = `
uniform float uAlpha, uTime, uSkirt; uniform vec3 uDark, uLight, uDust;
varying float vAngle, vHeight;
void main() {
  float turn = vAngle * ${BANDS.toFixed(1)} + vHeight * 5.0 - uTime * ${TURN_RATE.toFixed(2)} * (1.2 - vHeight);
  float band = 0.5 + 0.5 * sin(turn) * (0.6 + 0.4 * sin(vAngle * 3.0 + vHeight * 11.0));
  vec3 tube = mix(uDark, uLight, band);
  vec3 colour = mix(tube, uDust, clamp(uSkirt + (1.0 - vHeight) * 0.35, 0.0, 1.0));
  float fade = smoothstep(0.0, 0.08, vHeight) * (1.0 - smoothstep(0.82, 1.0, vHeight)) * mix(1.0, 0.0, uSkirt * vHeight);
  gl_FragColor = vec4(colour, uAlpha * fade * mix(0.45, 1.0, band));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

/**
 * Pure function. The geometry data of the unit tube: for each ring `RINGS + 1` of `SEGMENTS + 1` points, the angle round and the height 0..1.
 *
 * @returns {{angle: Float32Array, height: Float32Array, index: Uint32Array}} the vertices are (RINGS + 1) * (SEGMENTS + 1)
 *
 * @example tubeData().index.length // 3360 (RINGS * SEGMENTS quads of two triangles)
 * @example tubeData().height[tubeData().height.length - 1] // 1
 */
export function tubeData() {
  const per = SEGMENTS + 1, angle = new Float32Array((RINGS + 1) * per), height = new Float32Array((RINGS + 1) * per), index = new Uint32Array(RINGS * SEGMENTS * 6);
  for (let r = 0; r <= RINGS; r++) for (let s = 0; s <= SEGMENTS; s++) { angle[r * per + s] = s / SEGMENTS * Math.PI * 2; height[r * per + s] = r / RINGS; }
  let i = 0;
  for (let r = 0; r < RINGS; r++) for (let s = 0; s < SEGMENTS; s++) {
    const a = r * per + s, b = a + 1, c = a + per, d = c + 1;
    index.set([a, c, b, b, c, d], i); i += 6;
  }
  return {angle, height, index};
}

/** Pure function. How much of the funnel hangs down from the cloud (0..1) for a tornado strength: it descends while it forms and is drawn back up as it ropes out. @example hang(1) // 1  @example hang(0) // 0 */
export const hang = strength => smoothstep(0, 1, strength);

/** The funnels of one scene. */
export class Funnels {
  /** @param {THREE.Scene} scene @param {{uniforms: object}} renderer - the Renderer (the frame's uniforms) */
  constructor(scene, renderer) { this.scene = scene; this.frame = renderer.uniforms; this.live = new Map(); this.data = tubeData(); this.time = 0; }

  /** Command (allocates on first use). The tube and the skirt of one tornado. */
  make() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("aAngle", new THREE.BufferAttribute(this.data.angle, 1)); geo.setAttribute("aHeight", new THREE.BufferAttribute(this.data.height, 1));
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.data.angle.length * 3), 3)); // unused by the shader; three.js wants it for the vertex count
    geo.setIndex(new THREE.BufferAttribute(this.data.index, 1));
    const part = skirt => {
      const material = withSceneFog(new THREE.ShaderMaterial({vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: {uBaseHi: {value: new THREE.Vector3()}, uBaseLo: {value: new THREE.Vector3()}, uCamLocal: this.frame.uCamLocal, uOrigin: this.frame.uOrigin, uLength: {value: 1}, uFoot: {value: 1}, uTop: {value: 1}, uSway: {value: 0}, uTime: {value: 0}, uAlpha: {value: 0}, uSkirt: {value: skirt},
          uDark: {value: new THREE.Vector3(...DARK)}, uLight: {value: new THREE.Vector3(...LIGHT)}, uDust: {value: new THREE.Vector3(...DUST)}}}));
      const mesh = new THREE.Mesh(geo, material);
      mesh.frustumCulled = false; mesh.renderOrder = 4; // the tube spans the whole sky above the ground; its own bounds say nothing
      this.scene.add(mesh);
      return mesh;
    };
    return {tube: part(0), skirt: part(1)};
  }

  /**
   * Command. Shows the given tornadoes and hides the rest.
   *
   * @param {Array<{id: string, x: number, z: number, radius: number, strength: number, ground: number}>} tornadoes - the ones to draw (ground: the height of the ground under each)
   * @param {number} dt - seconds
   * @param {number} light - 0..1, how bright the day is: the tube is condensation lit by the sky, so it goes dark at night and under a dark storm
   */
  update(tornadoes, dt, light) {
    this.time += dt;
    const seen = new Set();
    for (const t of tornadoes) {
      seen.add(t.id);
      let f = this.live.get(t.id);
      if (!f) { f = this.make(); this.live.set(t.id, f); }
      const ground = t.ground, len = Math.max(1, (CLOUD_BASE_Y - ground) * hang(t.strength)), thin = lerp(0.3, 1, t.strength);
      for (const [mesh, radius, length, alpha] of [[f.tube, t.radius, len, TUBE_ALPHA * t.strength], [f.skirt, t.radius * SKIRT_RADIUS, SKIRT_HEIGHT, SKIRT_ALPHA * t.strength]]) {
        const u = mesh.material.uniforms, skirt = mesh === f.skirt;
        const base = splitPoint([t.x, skirt ? ground : CLOUD_BASE_Y - len, t.z]);
        u.uBaseHi.value.set(...base.hi); u.uBaseLo.value.set(...base.lo);
        u.uLength.value = length; u.uFoot.value = skirt ? radius * 0.6 : radius * FOOT_SHARE * thin; u.uTop.value = skirt ? radius : radius * TOP_SHARE;
        u.uSway.value = t.radius * SWAY_PER_CORE; u.uTime.value = this.time; u.uAlpha.value = alpha;
        u.uDark.value.set(...DARK.map(c => c * light)); u.uLight.value.set(...LIGHT.map(c => c * light)); u.uDust.value.set(...DUST.map(c => c * light));
      }
    }
    for (const [id, f] of this.live) if (!seen.has(id)) { this.drop(f); this.live.delete(id); }
  }

  /** Command. Removes one funnel's meshes (the two meshes share one geometry, freed here). */
  drop(f) { for (const m of [f.tube, f.skirt]) { m.removeFromParent(); m.material.dispose(); } f.tube.geometry.dispose(); }

  /** Command. Removes every funnel. */
  clear() { for (const f of this.live.values()) this.drop(f); this.live.clear(); }
}
