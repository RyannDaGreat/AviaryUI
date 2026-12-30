/**
 * Blob shadows: a soft dark disc on the ground under every creature and figure, in ONE instanced draw call for all of them.
 *
 * Why a blob and not a shadow map: the world's sun shadow map (shaders/shadow.js) is drawn once and kept still until the light or the chunks change; a creature moves every
 * frame, so putting creatures in it would redraw the whole map every frame. A disc under the feet costs one draw call and a few multiplies per creature.
 *
 * Producers call `put(owner, ...)` whenever they update a creature (any rate: the disc stays where it was put, also while the game is paused) and `drop(owner)` when the
 * creature goes (a world stop drops every creature); the renderer calls `flush` once per frame.
 */
import * as THREE from "three";
import {keepAcrossWorlds} from "../scope.js";
import {blocks} from "../blocks.js";
import {withSceneFog} from "./fog.js";
import {blobAlpha, blobRadius, blobSlide, directLight, groundBelow, BLOB_FADE_HEIGHT} from "./creaturelight.js";

/** The disc floats this far above the ground so it does not z-fight with it; polygon offset does the rest. */
const LIFT = 0.03;
/** Sixteenths of a block: the unit of a block's `boxes`. */
const BOX_UNITS = 16;
/** Cells scanned down for the ground: past the fade height the blob has no strength, so looking further would find ground a blob can never show on. */
const REACH = Math.ceil(BLOB_FADE_HEIGHT) + 1;
/** Instances the buffers start with; they double when a frame needs more (the buffers must be re-made to grow: a WebGL buffer has a fixed size). */
const START_CAPACITY = 256;

const VERT = `
attribute float aAlpha;
varying vec2 vUv; varying float vAlpha;
void main() {
  vUv = uv; vAlpha = aAlpha;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); // the mesh sits at the render origin and the instances are relative to it: modelViewMatrix (float64, camera-relative) stays exact
}`;
/** A soft disc: full strength to a quarter of the radius, then a smooth fall to clear at the rim. */
const FRAG = `
varying vec2 vUv; varying float vAlpha;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float a = 1.0 - smoothstep(0.25, 1.0, d);
  gl_FragColor = vec4(0.0, 0.0, 0.0, a * vAlpha);
}`;

export class BlobShadows {
  /**
   * Command. Builds the mesh (hidden until the first flush) and adds it to the scene.
   * @param {THREE.Scene} scene
   */
  constructor(scene) {
    this.entries = new Map(); // owner -> {x, y, z, radius, height, sky}
    this.capacity = 0;
    this.material = withSceneFog(new THREE.ShaderMaterial({vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2})); // fog mixes the disc's black toward the fog colour: a far shadow fades out with the creature
    const quad = new THREE.PlaneGeometry(1, 1);
    quad.rotateX(-Math.PI / 2); // flat on the ground, facing up
    this.geometry = quad;
    this.mesh = null;
    this.scene = scene;
    this.grow(START_CAPACITY);
  }

  /** Command. Replaces the instance buffers with ones that hold `capacity` discs. */
  grow(capacity) {
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.dispose(); }
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.alphas = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
    this.alphas.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute("aAlpha", this.alphas);
    mesh.count = 0;
    mesh.frustumCulled = false; // the instances are all over the world: one bounding sphere would be wrong
    mesh.renderOrder = -1; // before the see-through faces (render.js BLEND_ORDER 1..2): a blob lies on the ground, glass and water draw over it
    this.mesh = mesh; this.capacity = capacity;
    this.scene.add(keepAcrossWorlds(mesh)); // made again while a world runs when it grows: the world scope must not sweep it
  }

  /**
   * Command. Sets (or moves) the blob of `owner`.
   *
   * @param {object} owner - any object, the key (a creature, a figure)
   * @param {{x: number, y: number, z: number, radius: number, height: number, sky: number}} s - x, y, z: feet (blocks); y: height of the ground under them; height: feet above the ground; sky: sky light of their cell 0..1
   */
  put(owner, s) {
    let e = this.entries.get(owner);
    if (!e) { e = {x: 0, y: 0, z: 0, radius: 0, height: 0, sky: 0}; this.entries.set(owner, e); }
    e.x = s.x; e.y = s.y; e.z = s.z; e.radius = s.radius; e.height = s.height; e.sky = s.sky;
  }

  /** Command. Removes the blob of `owner` at once. */
  drop(owner) { this.entries.delete(owner); }

  /** Command. Removes every blob (leaving a world). */
  clear() { this.entries.clear(); if (this.mesh) this.mesh.count = 0; }

  /**
   * Command. Writes the instance buffers for this frame: strength by distance to the eye, position slid away from the light.
   *
   * @param {number[]} eye - [x, y, z]
   * @param {number[]} origin - the render origin [x, y, z] (render.js): the discs are written relative to it, and the mesh is put there
   * @param {number[]} lightDir - [x, y, z] unit vector toward the light
   * @param {number} strength - strength of that light 0..1 (the renderer's lightStrength: the sun, or the moon at night)
   */
  flush(eye, lightDir, strength, origin) {
    if (this.entries.size > this.capacity) this.grow(Math.max(this.capacity * 2, this.entries.size));
    const matrix = new THREE.Matrix4(), array = this.mesh.instanceMatrix.array;
    let n = 0;
    for (const e of this.entries.values()) {
      const distance = Math.hypot(e.x - eye[0], e.y - eye[1], e.z - eye[2]);
      const direct = directLight(strength, e.sky);
      const alpha = blobAlpha({height: e.height, distance, direct});
      if (alpha <= 0) continue;
      const [dx, dz] = blobSlide(lightDir, e.radius, direct);
      matrix.makeScale(e.radius * 2, 1, e.radius * 2).setPosition(e.x + dx - origin[0], e.y + LIFT - origin[1], e.z + dz - origin[2]);
      matrix.toArray(array, n * 16);
      this.alphas.array[n] = alpha;
      n++;
    }
    this.mesh.position.set(...origin);
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.alphas.needsUpdate = true;
  }

  /** Command. Frees the GPU side. */
  dispose() { this.scene.remove(this.mesh); this.mesh.dispose(); this.geometry.dispose(); this.material.dispose(); this.entries.clear(); }
}

/** The one blob set of the renderer (render.js builds it); creatures reach it here, like the shared uniforms of shaders/mob.js. */
let shared = null;

/**
 * Command. Called by the renderer: makes the shared blob set.
 * @param {THREE.Scene} scene
 * @returns {BlobShadows}
 */
export function installBlobShadows(scene) { return shared = new BlobShadows(scene); }

/**
 * Query. The renderer's blob set.
 * @returns {BlobShadows}
 * @throws {Error} before the renderer made it
 */
export function blobShadows() {
  if (!shared) throw new Error("blobShadows: the renderer has not installed the blob shadows yet (installBlobShadows)");
  return shared;
}

/**
 * Command. Puts the blob of a creature from its body: the ground under its feet (a standing body's own feet height, else a scan down), its radius, and the light on it.
 * A creature with no ground within the fade height of the blob (BLOB_FADE_HEIGHT) has none.
 *
 * @param {object} owner - the key (a creature)
 * @param {{x: number, y: number, z: number, onGround?: boolean}} feet - feet position
 * @param {{width: number, height: number}} size
 * @param {(x: number, y: number, z: number) => number} topOf - groundBelow's surface function
 * @param {number} sky - sky light of its cell, 0..1
 */
export function putBlob(owner, feet, size, topOf, sky) {
  const y = feet.onGround ? feet.y : groundBelow(topOf, feet.x, feet.y, feet.z, REACH);
  if (Number.isNaN(y)) { blobShadows().drop(owner); return; }
  blobShadows().put(owner, {x: feet.x, y, z: feet.z, radius: blobRadius(size.width, size.height), height: Math.max(0, feet.y - y), sky});
}

/**
 * Query. The `topOf` of creaturelight.js groundBelow for a world: the height of the solid surface in a cell (a full block 1, a slab its box height), -1 for air, water and plants.
 *
 * @param {{getBlock: (x: number, y: number, z: number) => number}} world
 * @returns {(x: number, y: number, z: number) => number}
 */
export function solidTopOf(world) {
  return (x, y, z) => {
    const d = blocks[world.getBlock(x, y, z)];
    if (!d || !d.solid) return -1;
    return d.boxes ? Math.max(...d.boxes.map(box => box[4])) / BOX_UNITS : 1;
  };
}
