/**
 * Lightning bolts: a jagged path with branches, built as a ribbon that faces the camera and drawn additively for a few tenths of a second in
 * the rhythm of a real flash (a leader stroke, a gap, a brighter return stroke, a fade). `flash` and `flashDir` tell the sky and the light how
 * bright the strike is right now, and from where.
 */
import {splitPoint} from "../origin.js";
import * as THREE from "three";
import {withSceneFog} from "../shaders/fog.js";

/** Segments of the main path (a power of two, it comes from repeated halving), and how far a midpoint wanders: share of the segment length, then halved each round. */
const PATH_ROUNDS = 6, WANDER = 0.2, WANDER_DECAY = 0.62;
/** Branches on a bolt, where on the path they start (share of the path), how long they are (share of the path), and how far they lean sideways. */
const BRANCHES = 3, BRANCH_START = [0.25, 0.8], BRANCH_LENGTH = 0.28, BRANCH_LEAN = 0.5;
/** Ribbon width in blocks: a base plus this much per block of distance (so the bolt stays at least a few pixels wide far away), and the branch share of it. */
const WIDTH_BASE = 0.35, WIDTH_PER_BLOCK = 0.008, BRANCH_WIDTH = 0.45;
/** Where the steps across the ribbon change (share of the half width): white core, blue glow, and the opacity of the outer halo. */
const CORE_EDGE = 0.3, GLOW_EDGE = 0.65, HALO_ALPHA = 0.25;
/** The flash rhythm in seconds: leader on, gap, return stroke, fade out. The brightness of each stage (0..1). */
const STAGES = [[0, 0.07, 0.8], [0.07, 0.13, 0.12], [0.13, 0.26, 1], [0.26, 0.55, 0.35]], LIFE = 0.55;
/** Most live bolts at once (each one owns a mesh; a storm has a few strikes in this time). */
const MAX_BOLTS = 4;

const VERT = `
attribute float side;
varying float vSide;
void main() { vSide = side; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); } // the mesh sits at the bolt's anchor, the vertices are small offsets from it (exact far from the origin)`;
const FRAG = `
uniform float uAlpha;
varying float vSide;
void main() {
  // three hard steps across the ribbon (white core, blue glow, faint halo): pixel style, no smooth falloff
  float edge = abs(vSide);
  float core = step(edge, ${CORE_EDGE.toFixed(2)});
  float glow = step(edge, ${GLOW_EDGE.toFixed(2)});
  vec3 c = mix(vec3(0.45, 0.6, 1.0), vec3(1.0), core) * 3.2;
  gl_FragColor = vec4(c, uAlpha * mix(${HALO_ALPHA.toFixed(2)}, mix(0.6, 1.0, core), glow));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

/**
 * Pure function (given the random function). A jagged path from `from` to `to` by midpoint displacement.
 *
 * @param {() => number} rand - random numbers in [0, 1)
 * @param {number[]} from - [x, y, z]
 * @param {number[]} to - [x, y, z]
 * @param {number} [rounds] - halvings, giving 2^rounds segments
 * @returns {number[][]} points from `from` to `to`, both included
 *
 * @example boltPath(() => 0.5, [0, 100, 0], [0, 0, 0], 2) // [[0,100,0],[0,75,0],[0,50,0],[0,25,0],[0,0,0]] (no wander when rand is 0.5)
 */
export function boltPath(rand, from, to, rounds = PATH_ROUNDS) {
  let pts = [from, to], wander = WANDER;
  for (let r = 0; r < rounds; r++) {
    const next = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const mid = [(a[0] + b[0]) / 2 + (rand() - 0.5) * 2 * wander * len, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + (rand() - 0.5) * 2 * wander * len];
      next.push(a, mid);
    }
    next.push(pts[pts.length - 1]);
    pts = next; wander *= WANDER_DECAY;
  }
  return pts;
}

/**
 * Pure function (given the random function). The branches of a bolt: short paths that leave the main one and lean away from it.
 *
 * @param {() => number} rand
 * @param {number[][]} path - the main path
 * @param {number} count
 * @returns {number[][][]} paths
 *
 * @example boltBranches(Math.random, boltPath(Math.random, [0, 100, 0], [0, 0, 0]), 3).length // 3
 */
export function boltBranches(rand, path, count) {
  const out = [];
  for (let k = 0; k < count; k++) {
    const i = Math.floor((BRANCH_START[0] + rand() * (BRANCH_START[1] - BRANCH_START[0])) * (path.length - 1)), from = path[i];
    const length = (path[0][1] - path[path.length - 1][1]) * BRANCH_LENGTH * (0.5 + rand() * 0.5), a = rand() * Math.PI * 2;
    const to = [from[0] + Math.cos(a) * length * BRANCH_LEAN, from[1] - length, from[2] + Math.sin(a) * length * BRANCH_LEAN];
    out.push(boltPath(rand, from, to, 4));
  }
  return out;
}

/**
 * Pure function. Brightness of a bolt at an age: the leader, a gap, the return stroke, the fade.
 *
 * @param {number} age - seconds since the strike
 * @returns {number} 0..1
 *
 * @example boltBrightness(0.03) // 0.8
 * @example boltBrightness(0.2) // 1
 * @example boltBrightness(0.6) // 0
 */
export function boltBrightness(age) {
  for (const [from, to, level] of STAGES) if (age >= from && age < to) return age >= STAGES[3][0] ? level * (1 - (age - from) / (to - from)) : level;
  return 0;
}

/**
 * Pure function. Ribbon geometry for paths seen from a camera: for each segment a quad whose width is across the view.
 *
 * @param {number[][][]} paths - the main path first, then the branches
 * @param {number[]} camera - [x, y, z]
 * @param {number[]} [anchor] - [x, y, z] subtracted from every vertex: the mesh is placed there, so far out the vertices stay small
 * @returns {{position: Float32Array, side: Float32Array, index: Uint32Array}}
 *
 * @example ribbon([[[0, 10, 0], [0, 0, 0]]], [10, 5, 0]).index.length // 6 (one segment, two triangles)
 * @example ribbon([[[1e7, 10, 0], [1e7, 0, 0]]], [1e7 + 10, 5, 0], [1e7, 0, 0]).position.every(v => Math.abs(v) < 100) // true (the offsets from the anchor, not 1e7)
 */
export function ribbon(paths, camera, anchor = [0, 0, 0]) {
  const segments = paths.reduce((n, p) => n + p.length - 1, 0);
  const position = new Float32Array(segments * 12), side = new Float32Array(segments * 4), index = new Uint32Array(segments * 6);
  let s = 0;
  paths.forEach((path, pi) => {
    for (let i = 0; i < path.length - 1; i++, s++) {
      const a = path[i], b = path[i + 1];
      const dir = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], mid = [(a[0] + b[0]) / 2 - camera[0], (a[1] + b[1]) / 2 - camera[1], (a[2] + b[2]) / 2 - camera[2]];
      const dist = Math.hypot(...mid) || 1, width = (WIDTH_BASE + WIDTH_PER_BLOCK * dist) * (pi === 0 ? 1 : BRANCH_WIDTH) / 2;
      // across = dir x toCamera, normalised
      let cx = dir[1] * mid[2] - dir[2] * mid[1], cy = dir[2] * mid[0] - dir[0] * mid[2], cz = dir[0] * mid[1] - dir[1] * mid[0];
      const cl = Math.hypot(cx, cy, cz) || 1; cx = cx / cl * width; cy = cy / cl * width; cz = cz / cl * width;
      const [ax, ay, az] = [a[0] - anchor[0], a[1] - anchor[1], a[2] - anchor[2]], [bx, by, bz] = [b[0] - anchor[0], b[1] - anchor[1], b[2] - anchor[2]];
      position.set([ax - cx, ay - cy, az - cz, ax + cx, ay + cy, az + cz, bx - cx, by - cy, bz - cz, bx + cx, by + cy, bz + cz], s * 12);
      side.set([-1, 1, -1, 1], s * 4);
      index.set([s * 4, s * 4 + 1, s * 4 + 2, s * 4 + 1, s * 4 + 3, s * 4 + 2], s * 6);
    }
  });
  return {position, side, index};
}

/** The live bolts of one scene. */
export class Lightning {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.scene = scene; this.bolts = []; this.flash = 0; this.flashDir = [0, 1, 0];
  }

  /**
   * Command. A bolt from the cloud to the ground.
   *
   * @param {number[]} ground - [x, y, z] where it lands
   * @param {number} cloudY - height of the cloud base
   * @param {number[]} camera - [x, y, z] (the ribbon faces it)
   * @param {number} strength - 0..1 how much light it throws (by distance)
   * @param {() => number} [rand]
   * @param {number} [branches] - forks off the main path (a rod strike throws more: a bright arc)
   */
  strike(ground, cloudY, camera, strength, rand = Math.random, branches = BRANCHES) {
    const from = [ground[0] + (rand() - 0.5) * 30, cloudY, ground[2] + (rand() - 0.5) * 30], path = boltPath(rand, from, ground);
    const anchor = splitPoint(ground).hi; // a multiple of the origin step near the strike: the mesh sits there, its vertices are offsets
    const {position, side, index} = ribbon([path, ...boltBranches(rand, path, branches)], camera, anchor);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(position, 3)); geo.setAttribute("side", new THREE.BufferAttribute(side, 1)); geo.setIndex(new THREE.BufferAttribute(index, 1));
    const material = withSceneFog(new THREE.ShaderMaterial({vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: {uAlpha: {value: 1}}}));
    const mesh = new THREE.Mesh(geo, material);
    mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.position.set(...anchor);
    this.scene.add(mesh);
    if (this.bolts.length >= MAX_BOLTS) this.remove(this.bolts[0]);
    const d = [ground[0] - camera[0], ground[1] - camera[1], ground[2] - camera[2]], len = Math.hypot(...d) || 1;
    this.bolts.push({mesh, age: 0, strength, center: ground, dir: d.map(v => v / len)});
  }

  /** Command. Ages the bolts and sets `flash` (0..1) and `flashDir` for this frame. */
  update(dt) {
    let flash = 0;
    for (const b of [...this.bolts]) {
      b.age += dt;
      if (b.age >= LIFE) { this.remove(b); continue; }
      const level = boltBrightness(b.age);
      b.mesh.material.uniforms.uAlpha.value = level;
      if (level * b.strength > flash) { flash = level * b.strength; this.flashDir = b.dir; }
    }
    this.flash = flash;
  }

  /** Command. Removes one bolt. */
  remove(b) { b.mesh.removeFromParent(); b.mesh.geometry.dispose(); b.mesh.material.dispose(); this.bolts = this.bolts.filter(x => x !== b); }

  /** Command. Removes every bolt. */
  clear() { for (const b of [...this.bolts]) this.remove(b); this.flash = 0; }
}
