/**
 * Beam ribbons: every beam segment is one instanced quad that the vertex shader turns toward the camera, a few pixels wide at
 * least, so a beam stays visible at any distance. Four groups share one shader:
 *   live    beams of sources that were retraced in the last second (rebuilt when they change)
 *   frozen  beams of idle sources, baked once and untouched until a block in their path changes
 *   far     stored district beams, drawn with a distance crossfade: invisible inside the loaded radius, full beyond it
 *   ghost   the dashed preview of a part you are about to place
 * Segment endpoints that lie beyond the camera's far plane are scaled toward the camera, which keeps their screen position, so
 * a beam a kilometre away is drawn like any other.
 *
 * Far from the origin: a group's mesh sits at an anchor (a multiple of the origin step, origin.js) and its segments are offsets from it.
 * Hard limit: beam points are Int32 fixed point (FIXED per block, light/constants.js), so beams reach 2^31 / FIXED = 2 097 152 blocks from the origin.
 */
import * as THREE from "three";
import {FIXED, BIN_COUNT} from "./constants.js";
import {binsToRgb, binsTotal} from "./beam.js";
import {FRAME_GLSL} from "../shaders/frame.js";
import {splitPoint} from "../origin.js";

/** Beam width in blocks, and the narrowest and widest it is drawn in screen pixels (wider fills the screen when the camera sits in a beam). */
const WIDTH_BLOCKS = 0.14, MIN_PX = 2, MAX_PX = 26;
/** Total milli-lumens that draws at full brightness (one full lantern beam), and the dimmest a live beam is drawn. */
const FULL_MLM = 18000, DIM_FLOOR = 0.18;
/** Segment ends are pulled in to this fraction of the camera far plane, so the ribbon is never clipped away by it. */
const MAX_DIST_FRACTION = 0.92;
/** A dot (a bend or an end of a beam) is this many times as wide as the beam. */
const DOT_SCALE = 2.4;
/** Floats per segment instance: p0 (3), p1 (3), colour 0 (4), colour 1 (4), size (1), along0 (1). */
const FLOATS = 16;
/** The stripes along a beam repeat every this many blocks at most (the dash patterns of the shader are 4 and 2 blocks long). */
const STRIPE_PERIOD = 4;
/** Daylight visibility of a beam (1 at dusk and night). */
const DAY_VISIBILITY = 0.5;
/** Instances a group starts with; groups double when full. */
const START_CAPACITY = 256;

const RIBBON_VERT = `
${FRAME_GLSL}
in vec3 aP0; in vec3 aP1; in vec4 aC0; in vec4 aC1; in float aSize; // aP0, aP1: offsets from the mesh's anchor (a multiple of the origin step)
in float aAlong0; // how far along the beam's direction p0 is in the world, modulo STRIPE_PERIOD (JS float64: the stripes do not depend on the anchor)
uniform vec2 uViewport; uniform float uFocalPx, uMaxDist, uNear, uFarMode, uFadeLo, uFadeHi;
out vec4 vCol; out vec2 vUv; out vec3 vWorld; out float vAlong; out float vFade;
void main() {
  float t = position.x, side = position.y;
  vec3 a = (modelViewMatrix * vec4(aP0, 1.0)).xyz, b = (modelViewMatrix * vec4(aP1, 1.0)).xyz;
  vec3 world = frameFromView(mix(a, b, t)); // the frame position (shaders/frame.js)
  vWorld = world;
  vAlong = aAlong0 + t * length(aP1 - aP0);
  vCol = mix(aC0, aC1, t); vUv = vec2(side, t * 2.0 - 1.0);
  float dH = distance(world.xz, uCamLocal.xz);
  vFade = uFarMode > 0.5 ? smoothstep(uFadeLo, uFadeHi, dH) : 1.0;
  if (a.z > -uNear && b.z > -uNear) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (a.z > -uNear) a = mix(a, b, (-uNear - a.z) / (b.z - a.z));
  if (b.z > -uNear) b = mix(b, a, (-uNear - b.z) / (a.z - b.z));
  a *= min(1.0, uMaxDist / length(a)); b *= min(1.0, uMaxDist / length(b));
  vec4 ca = projectionMatrix * vec4(a, 1.0), cb = projectionMatrix * vec4(b, 1.0);
  vec2 sa = ca.xy / ca.w * 0.5 * uViewport, sb = cb.xy / cb.w * 0.5 * uViewport;
  vec2 dir = sb - sa; float len = length(dir);
  vec2 d = len > 0.001 ? dir / len : vec2(1.0, 0.0);
  vec2 n = vec2(-d.y, d.x);
  vec4 c = t > 0.5 ? cb : ca;
  float px = clamp(${WIDTH_BLOCKS.toFixed(3)} * aSize * uFocalPx / max(c.w, 0.01), ${MIN_PX.toFixed(1)} * aSize, ${MAX_PX.toFixed(1)} * aSize);
  vec2 offsetPx = n * side * px * 0.5 + d * (t * 2.0 - 1.0) * px * 0.5;
  c.xy += offsetPx / (0.5 * uViewport) * c.w;
  gl_Position = c;
}`;

const RIBBON_FRAG = `
precision highp float;
layout(location = 0) out highp vec4 outColor;
#define gl_FragColor outColor
uniform float uTime, uVis;
in vec4 vCol; in vec2 vUv; in vec3 vWorld; in float vAlong; in float vFade;
void main() {
  float across = abs(vUv.x), endCap = abs(vUv.y);
  // a stepped profile: a bright core, a dimmer halo, hard edges (pixel art, no soft glow)
  float core = step(across, 0.34) * step(endCap, 1.0);
  float halo = step(across, 1.0);
  float band = 0.8 + 0.2 * step(0.5, fract(vAlong * 0.25 - uTime * 1.3));
#ifdef GHOST
  float dash = step(0.45, fract(vAlong * 0.5 - uTime * 0.8));
  vec3 col = mix(vec3(0.2, 0.9, 0.95), vec3(1.0), core) * dash;
  float a = halo * (0.35 + 0.45 * core) * dash;
  if (a < 0.01) discard;
  outColor = vec4(col * 1.4, a);
#else
  float k = vCol.a * band * uVis * vFade;
  float a = halo * (0.4 + 0.6 * core) * k;
  if (a < 0.01) discard;
  vec3 col = vCol.rgb * (0.7 + 1.5 * core) + vec3(0.8) * core * core * vCol.a;
  outColor = vec4(col, a);
#endif
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

/**
 * Pure function. Brightness 0..1 of a beam from its milli-lumens: square-root scaled, so a thin beam is still seen.
 *
 * @example beamBrightness(18000) // 1
 * @example beamBrightness(0) // 0.18
 * @example beamBrightness(4500) // 0.5
 */
export const beamBrightness = mlm => Math.min(1, Math.max(DIM_FLOOR, Math.sqrt(mlm / FULL_MLM)));

/**
 * Pure function. Instance data of polylines: one record per segment, plus a dot at each bend and end.
 *
 * @param {Array<{n: number, pts: Int32Array, bi: Int32Array, bo: Int32Array}>} polylines
 * @param {number[]} [anchor] - [x, y, z] subtracted from every point: the mesh is placed there, so far out the numbers stay small (float32)
 * @returns {Float32Array} FLOATS per instance: p0 xyz, p1 xyz, colour0 rgb + brightness, colour1 rgb + brightness, size, along0
 *
 * @example ribbonData([{n: 2, pts: Int32Array.from([0, 0, 0, 1024, 0, 0]), bi: new Int32Array(12).fill(1000), bo: new Int32Array(12).fill(1000)}]).length // 48 (a segment and two dots)
 * @example ribbonData([{n: 2, pts: Int32Array.from([4096 * 1024, 0, 0, 4096 * 1024 + 1024, 0, 0]), bi: new Int32Array(12).fill(1000), bo: new Int32Array(12).fill(1000)}], [4096, 0, 0])[3] // 1 (p1 x, an offset from the anchor)
 */
export function ribbonData(polylines, anchor = [0, 0, 0]) {
  let count = 0;
  for (const l of polylines) count += l.n - 1 + l.n;
  const out = new Float32Array(count * FLOATS);
  let o = 0;
  const colour = (bins, at) => { const b = bins.subarray(at * BIN_COUNT, at * BIN_COUNT + BIN_COUNT), c = binsToRgb(b); return [c[0] / 255, c[1] / 255, c[2] / 255, beamBrightness(binsTotal(b))]; };
  for (const l of polylines) {
    const world = i => [l.pts[i * 3] / FIXED, l.pts[i * 3 + 1] / FIXED, l.pts[i * 3 + 2] / FIXED], p = i => world(i).map((v, k) => v - anchor[k]);
    /** How far along the segment's direction the point i is in the world, modulo the stripe period (the direction is the shader's old one: the segment's, nudged so a dot has one). */
    const along = (i, j) => { const a = world(i), d = world(j).map((v, k) => v - a[k] + 1e-5), len = Math.hypot(...d); return (((a[0] * d[0] + a[1] * d[1] + a[2] * d[2]) / len) % STRIPE_PERIOD + STRIPE_PERIOD) % STRIPE_PERIOD; };
    for (let i = 0; i < l.n; i++) {
      const c = colour(l.bo, i), q = p(i);
      if (i < l.n - 1) { out.set([...q, ...p(i + 1), ...c, ...colour(l.bi, i + 1), 1, along(i, i + 1)], o); o += FLOATS; }
      out.set([...q, ...q, ...colour(l.bi, i), ...c, DOT_SCALE, along(i, i)], o); o += FLOATS;
    }
  }
  return out;
}

/** One instanced mesh of ribbon segments that grows when it runs out of room. */
class Group {
  constructor(material, order) {
    this.capacity = START_CAPACITY;
    this.geometry = new THREE.InstancedBufferGeometry();
    this.geometry.setAttribute("position", new THREE.BufferAttribute(Float32Array.from([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0]), 3));
    this.geometry.setIndex([0, 1, 2, 2, 1, 3]);
    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
    this.allocate();
    this.count = 0;
  }

  /** Command. (Re)creates the instance buffers at the current capacity. */
  allocate() {
    this.buffer = new THREE.InstancedInterleavedBuffer(new Float32Array(this.capacity * FLOATS), FLOATS, 1);
    this.buffer.setUsage(THREE.DynamicDrawUsage);
    const attr = (name, size, offset) => this.geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, size, offset));
    attr("aP0", 3, 0); attr("aP1", 3, 3); attr("aC0", 4, 6); attr("aC1", 4, 10); attr("aSize", 1, 14); attr("aAlong0", 1, 15);
  }

  /** Command. Replaces the segments (`data` is relative to `anchor`, which is where the mesh is placed). */
  set(data, anchor) {
    this.mesh.position.set(...anchor);
    const n = data.length / FLOATS;
    if (n > this.capacity) { while (this.capacity < n) this.capacity *= 2; this.allocate(); }
    this.buffer.array.set(data);
    this.buffer.needsUpdate = true;
    this.count = n;
    this.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
  }

  /** Command. Replaces the segments with those of polylines, placed relative to an anchor near their first point. */
  setLines(polylines) {
    const first = polylines.find(l => l.n > 0), anchor = first ? splitPoint([first.pts[0] / FIXED, 0, first.pts[2] / FIXED]).hi : [0, 0, 0];
    this.set(ribbonData(polylines, anchor), anchor);
  }

  dispose() { this.geometry.dispose(); }
}

export class Ribbons {
  /**
   * @param {THREE.Scene} scene
   * @param {{uTime: {value: number}}} sharedUniforms - the renderer's uniforms (only uTime is read)
   */
  constructor(scene, sharedUniforms) {
    this.uniforms = {
      uViewport: {value: new THREE.Vector2(1, 1)}, uFocalPx: {value: 600}, uMaxDist: {value: 500}, uNear: {value: 0.1}, uFarMode: {value: 0},
      uFadeLo: {value: 100}, uFadeHi: {value: 140}, uTime: sharedUniforms.uTime, uVis: {value: 1}, uCamLocal: sharedUniforms.uCamLocal, uOrigin: sharedUniforms.uOrigin,
    };
    const make = (defines, farMode) => new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: RIBBON_VERT, fragmentShader: RIBBON_FRAG, defines,
      uniforms: {...this.uniforms, uFarMode: {value: farMode}}, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.groups = {
      live: new Group(make({}, 0), 3), frozen: new Group(make({}, 0), 3),
      far: new Group(make({}, 1), 3), ghost: new Group(make({GHOST: 1}, 0), 4),
    };
    for (const g of Object.values(this.groups)) scene.add(g.mesh);
    this.seen = {live: -1, frozen: -1};
    this.scene = scene;
  }

  /**
   * Command. Brings the live and frozen groups up to date with the net (rebuilds a group only when its version changed).
   * @param {import("./net.js").LightNet} net
   */
  sync(net) {
    if (net.liveVersion !== this.seen.live) { this.seen.live = net.liveVersion; this.groups.live.setLines(net.sourcesWhere(false).flatMap(s => s.polylines)); }
    if (net.frozenVersion !== this.seen.frozen) { this.seen.frozen = net.frozenVersion; this.groups.frozen.setLines(net.sourcesWhere(true).flatMap(s => s.polylines)); }
  }

  /** Command. Sets the far beams (polylines from stored districts). */
  setFar(polylines) { this.groups.far.setLines(polylines); }

  /** Command. Sets or clears the ghost preview beams. */
  setGhost(polylines) { this.groups.ghost.setLines(polylines ?? []); }

  /**
   * Command. Per-frame uniforms.
   * @param {object} f
   * @param {number} f.width @param {number} f.height - drawing buffer size in pixels
   * @param {number} f.fov - vertical field of view in degrees
   * @param {number} f.far - camera far plane
   * @param {number} f.loadedRadius - horizontal distance (blocks) to the edge of the loaded world
   * @param {number} f.fadeBand - width of the crossfade band at that edge
   * @param {number} f.night - 0 day .. 1 night and dusk
   * @param {boolean} f.hidden - underwater or in a menu backdrop: draw nothing
   * @param {boolean} [f.farHidden] - the eye is deep under the ground (game.js deepShare 1): the far beams are surface districts behind
   *   hundreds of blocks of rock. They are pulled in to the far plane, so without this they would show through every section not yet
   *   meshed (the Undermere roof while it loads looked like a night sky with constellations).
   */
  setFrame(f) {
    const u = this.uniforms;
    u.uViewport.value.set(f.width, f.height);
    u.uFocalPx.value = f.height / (2 * Math.tan(f.fov * Math.PI / 360));
    u.uMaxDist.value = f.far * MAX_DIST_FRACTION;
    u.uNear.value = f.near;
    u.uFadeLo.value = f.loadedRadius - f.fadeBand; u.uFadeHi.value = f.loadedRadius;
    u.uVis.value = f.hidden ? 0 : DAY_VISIBILITY + (1 - DAY_VISIBILITY) * f.night;
    this.groups.far.mesh.visible = !f.farHidden;
  }

  /** Query. Instances in each group (for the debug line and the benchmark). */
  counts() { return Object.fromEntries(Object.entries(this.groups).map(([k, g]) => [k, g.count])); }

  dispose() { for (const g of Object.values(this.groups)) { this.scene.remove(g.mesh); g.dispose(); g.mesh.material.dispose(); } }
}
