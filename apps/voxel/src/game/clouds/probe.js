/**
 * Test probe for the volumetric clouds (tests/clouds_volume.cjs): reads the cloud density and the optical depth along rays from the GPU, with the very functions the
 * drawing shader uses (volume.js DENSITY_GLSL: `density` and `interval`), into a float render target a ray wide. Nothing here runs in the game.
 * Each probe is a ray in cloud space: origin, unit direction and the range of t to integrate. The answer is the density at the origin and the optical depth (the sum of
 * density x length x SIGMA over the ray's intervals), plus how many intervals were taken.
 */
import * as THREE from "three";
import {DENSITY_GLSL, SIGMA, MAX_STEPS, PERIOD} from "./volume.js";

const VERT = `
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAG = `
precision highp float;
layout(location = 0) out highp vec4 outColor;
uniform highp sampler2D uRays;
uniform float uStepLength, uEntryPhase;
${DENSITY_GLSL}
void main() {
  ivec2 at = ivec2(int(gl_FragCoord.x), 0);
  vec4 a = texelFetch(uRays, at, 0), b = texelFetch(uRays, at + ivec2(0, 1), 0), c = texelFetch(uRays, at + ivec2(0, 2), 0);
  vec3 eye = a.xyz, phase = b.xyz, rd = c.xyz; float tNear = a.w, tFar = b.w, n;
  float here = density(eye, cellField(eye.xz), n);
  float dt = max(uStepLength, (tFar - tNear) / ${MAX_STEPS.toFixed(1)});
  float s0 = mix(dot(phase, rd), -tNear, uEntryPhase), k0 = floor((s0 + tNear) / dt); // uEntryPhase 1: the samples counted from where the ray enters (the first version)
  float tau = 0.0; int taken = 0;
  for (int i = 0; i <= ${MAX_STEPS}; i++) {
    float t, len = interval(float(i), s0, dt, k0, tNear, tFar, t);
    if (len <= 0.0) break;
    taken++;
    vec3 q = eye + rd * t;
    tau += density(q, cellField(q.xz), n) * len * ${SIGMA};
  }
  outColor = vec4(here, tau, float(taken), 1.0);
}`;

/**
 * Command (draws into a scratch render target and reads it back). The density at each ray's origin and the optical depth along it, as the GPU computes them.
 *
 * @param {THREE.WebGLRenderer} renderer
 * @param {import("./volume.js").VolumeClouds} volume - owner of the cell texture and the noise texture it reads (current as of the last layer.update)
 * @param {{origin: number[], dir: number[], t0: number, t1: number}[]} rays - origin in cloud space (unreduced), dir a unit vector, the range of t to integrate
 * @param {{stepLength?: number, entryPhase?: boolean}} [options] - stepLength: the step in blocks (default the drawing shader's); entryPhase: count the samples from the ray's entry (the first version)
 * @returns {{density: number, tau: number, taken: number}[]}
 */
export function probeRays(renderer, volume, rays, {stepLength = volume.uniforms.uStepLength.value, entryPhase = false} = {}) {
  const wrap = v => ((v % PERIOD) + PERIOD) % PERIOD, count = rays.length, data = new Float32Array(count * 3 * 4);
  rays.forEach((r, i) => {
    data.set([wrap(r.origin[0]), r.origin[1], wrap(r.origin[2]), r.t0], i * 4);
    data.set([...r.origin, r.t1], (count + i) * 4);
    data.set([...r.dir, 0], (2 * count + i) * 4);
  });
  const rayTexture = new THREE.DataTexture(data, count, 3, THREE.RGBAFormat, THREE.FloatType);
  rayTexture.needsUpdate = true;
  const material = new THREE.ShaderMaterial({glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false,
    uniforms: {uCells: volume.uniforms.uCells, uNoise: volume.uniforms.uNoise, uBaseY: volume.uniforms.uBaseY, uRays: {value: rayTexture}, uStepLength: {value: stepLength}, uEntryPhase: {value: entryPhase ? 1 : 0}}});
  const geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(geometry, material), target = new THREE.WebGLRenderTarget(count, 1, {type: THREE.FloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter});
  mesh.frustumCulled = false; scene.add(mesh);
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target); renderer.render(scene, new THREE.Camera()); renderer.setRenderTarget(before);
  const out = new Float32Array(count * 4);
  renderer.readRenderTargetPixels(target, 0, 0, count, 1, out);
  rayTexture.dispose(); material.dispose(); geometry.dispose(); target.dispose();
  return rays.map((_, i) => ({density: out[i * 4], tau: out[i * 4 + 1], taken: out[i * 4 + 2]}));
}
