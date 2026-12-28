/**
 * Visual effects: square-pixel particles (block chips, smoke, sparks, magic) and dropped item entities.
 */
import * as THREE from "three";
import {moveBody} from "./physics.js";
import {items} from "./items.js";
import {STREAK_VERT_GLSL, STREAK_FRAG_GLSL, particleQuads, cornerAttributes, uploadCorners} from "./effects/blur.js";
import {itemModel, itemMaterial} from "./itemmesh.js";
import {withSceneFog} from "./shaders/fog.js";

/** Most particles alive at once: the pool is a fixed GPU buffer (one draw call of this many quads). */
export const MAX_PARTICLES = 4000;
/** A new drop joins a drop of the same item lying this close (blocks) instead of becoming a second mesh, as long as the stack limit allows. There is no cap on the drops: they merge, and each lives DROP_LIFETIME. */
const MERGE_RADIUS = 1;
/** Seconds a dropped item lives before it vanishes. */
const DROP_LIFETIME = 300;
/** A drop that falls this far under the world floor is gone. */
const DROP_VOID_DEPTH = 20;
/** Seconds before a fresh drop can be picked up (so a dropped item is not instantly re-collected). */
const PICKUP_DELAY = 0.6;
/** Radius in blocks within which the player collects a drop, and within which it is drawn toward the player. */
const PICKUP_RADIUS = 1.35, MAGNET_RADIUS = 2.6;
/** Width in blocks of a dropped block (a small copy of the block) and of any other dropped item (its icon pushed out into voxels). */
const DROP_BLOCK_SIZE = 0.25, DROP_ITEM_SIZE = 0.42;
/** A resting drop bobs this high (blocks) at this rate (radians per second) and turns at SPIN_RATE (radians per second). */
const BOB_HEIGHT = 0.05, BOB_RATE = 2.5, SPIN_RATE = 1.6;
/** Instances a new item kind's buffer starts with; it doubles whenever it is full (no cap). */
const KIND_START_CAPACITY = 8;

// one quad per particle, swept from last frame's screen position to this one (motion blur, effects/blur.js)
const PARTICLE_VERT = `
attribute vec3 ipos, iprev; attribute float size; attribute vec4 pcolor;
varying vec4 vColor;
uniform float uScale;
${STREAK_VERT_GLSL}
void main() {
  vColor = pcolor;
  float d = -(viewMatrix * vec4(ipos, 1.0)).z;
  gl_Position = streakCorner(ipos, iprev, max(1.0, size * uScale / max(d, 0.05)), position.xy, 0.0);
}`;
/** Particle colours are given as screen values (what a painter sees); the shader turns them into linear light and tone maps like everything else. */
const PARTICLE_FRAG = `
varying vec4 vColor;
${STREAK_FRAG_GLSL}
void main() {
  vec2 pc = streakCoord();
  if (vColor.a <= 0.0 || pc.x < 0.0 || pc.y < 0.0 || pc.x > 1.0 || pc.y > 1.0) discard;
  gl_FragColor = vec4(pow(vColor.rgb, vec3(2.2)), vColor.a * vStreakShare);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

export class Particles {
  /**
   * @param {THREE.Scene} scene
   * @param {import("./effects/blur.js").MotionFrame} motion - the renderer's last-frame camera: particles streak with their screen motion
   */
  constructor(scene, motion) {
    this.n = 0;
    this.pos = new Float32Array(MAX_PARTICLES * 3);
    this.prev = new Float32Array(MAX_PARTICLES * 3); // positions in the last drawn frame
    this.vel = new Float32Array(MAX_PARTICLES * 3);
    this.col = new Float32Array(MAX_PARTICLES * 4);
    this.size = new Float32Array(MAX_PARTICLES);
    this.life = new Float32Array(MAX_PARTICLES);
    this.maxLife = new Float32Array(MAX_PARTICLES);
    this.grav = new Float32Array(MAX_PARTICLES);
    this.geo = particleQuads(MAX_PARTICLES);
    this.attrs = cornerAttributes(this.geo, {ipos: [this.pos, 3], iprev: [this.prev, 3], pcolor: [this.col, 4], size: [this.size, 1]});
    this.material = withSceneFog(new THREE.ShaderMaterial({vertexShader: PARTICLE_VERT, fragmentShader: PARTICLE_FRAG, transparent: true, depthWrite: false, uniforms: {uScale: {value: 600}, ...motion.uniforms}}));
    motion.onEnd(() => this.prev.set(this.pos.subarray(0, this.n * 3)));
    this.points = new THREE.Mesh(this.geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    scene.add(this.points);
  }

  /** Command. Sets how big a particle looks per world unit at distance 1 (pixels); call on resize with the canvas height. */
  setScale(pixelHeight) { this.material.uniforms.uScale.value = pixelHeight * 0.9; }

  /**
   * Command. Adds one particle (dropped silently when the pool is full: particles are decoration).
   * @param {number[]} p - [x, y, z]
   * @param {number[]} v - [vx, vy, vz]
   * @param {number[]} rgb - 0..1 each
   * @param {number} size - world size of the square
   * @param {number} life - seconds
   * @param {number} gravity - blocks per second squared (positive pulls down)
   */
  add(p, v, rgb, size, life, gravity = 12) {
    if (this.n >= MAX_PARTICLES) return;
    const i = this.n++;
    this.pos.set(p, i * 3); this.prev.set(p, i * 3); this.vel.set(v, i * 3);
    this.col[i * 4] = rgb[0]; this.col[i * 4 + 1] = rgb[1]; this.col[i * 4 + 2] = rgb[2]; this.col[i * 4 + 3] = 1;
    this.size[i] = size; this.life[i] = life; this.maxLife[i] = life; this.grav[i] = gravity;
  }

  /** Command. Burst of block chips around a block, coloured like it. */
  chips(x, y, z, rgb, count = 10, speed = 3) {
    for (let k = 0; k < count; k++) {
      const shade = 0.75 + Math.random() * 0.4;
      this.add([x + Math.random(), y + Math.random(), z + Math.random()], [(Math.random() - 0.5) * speed, Math.random() * speed * 0.8, (Math.random() - 0.5) * speed], [rgb[0] * shade, rgb[1] * shade, rgb[2] * shade], 0.09 + Math.random() * 0.07, 0.5 + Math.random() * 0.5);
    }
  }

  /** Command. A puff of coloured particles at a point (smoke, sparks, spores, magic). */
  burst(p, rgb, count, speed, size = 0.1, life = 0.8, gravity = -1) {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2, b = Math.random() * 2 - 1, r = Math.sqrt(1 - b * b);
      const s = speed * (0.4 + Math.random() * 0.6);
      this.add([p[0], p[1], p[2]], [Math.cos(a) * r * s, b * s, Math.sin(a) * r * s], rgb, size * (0.7 + Math.random() * 0.6), life * (0.6 + Math.random() * 0.8), gravity);
    }
  }

  /** Command. Moves, fades and removes particles. */
  update(dt) {
    let i = 0;
    while (i < this.n) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.removeAt(i); continue; }
      const k = i * 3;
      this.vel[k + 1] -= this.grav[i] * dt;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      this.col[i * 4 + 3] = Math.min(1, this.life[i] / (this.maxLife[i] * 0.4));
      i++;
    }
    uploadCorners(this.geo, this.attrs, this.n);
  }

  /** Command. Removes particle i by moving the last one into its place. */
  removeAt(i) {
    const last = --this.n;
    if (i !== last) {
      this.pos.copyWithin(i * 3, last * 3, last * 3 + 3); this.prev.copyWithin(i * 3, last * 3, last * 3 + 3); this.vel.copyWithin(i * 3, last * 3, last * 3 + 3); this.col.copyWithin(i * 4, last * 4, last * 4 + 4);
      this.size[i] = this.size[last]; this.life[i] = this.life[last]; this.maxLife[i] = this.maxLife[last]; this.grav[i] = this.grav[last];
    }
  }
}

/**
 * Pure function. Whether two item stacks can be one drop: the same item with the same extra fields (durability) and room for both counts.
 *
 * @param {{id: number, n: number, dur?: number}} a
 * @param {{id: number, n: number, dur?: number}} b
 * @returns {boolean}
 *
 * @example canMerge({id: 1, n: 10}, {id: 1, n: 5}) // true when item 1 stacks to 16 or more
 * @example canMerge({id: 1, n: 10}, {id: 2, n: 5}) // false: different items
 * @example canMerge({id: 1, n: 60}, {id: 1, n: 5}) // false for a 64 stack: 65 would not fit
 */
export function canMerge(a, b) {
  const {n: an, ...restA} = a, {n: bn, ...restB} = b;
  return a.id === b.id && JSON.stringify(restA) === JSON.stringify(restB) && an + bn <= items[a.id].stack;
}

/**
 * Dropped items lying in the world: small spinning models that fall, rest on the ground and are picked up by walking close. A block
 * is a small copy of the block, any other item its icon pushed out into voxels (itemmesh.js, the same models as the held item).
 * All drops of one item are one instanced mesh, so the draw calls grow with the number of different items, not with the drops.
 */
export class Drops {
  /**
   * @param {THREE.Scene} scene
   * @param {object} world
   * @param {Uint8Array} tileData - RGBA of every tile layer (the renderer's), for the block models
   */
  constructor(scene, world, tileData) {
    this.scene = scene; this.world = world; this.tileData = tileData;
    this.list = [];
    /** Online sharing (net/sync.js DropSync) or null: told of every spawn, count change and removal. */
    this.net = null;
    /** @type {Map<number, {mesh: THREE.InstancedMesh, size: number, lift: number, list: object[]}>} by item id */
    this.kinds = new Map();
    this.group = new THREE.Group();
    scene.add(this.group);
    this.matrix = new THREE.Matrix4(); this.spin = new THREE.Quaternion(); this.place = new THREE.Vector3(); this.scale = new THREE.Vector3(); this.color = new THREE.Color();
    this.up = new THREE.Vector3(0, 1, 0);
  }

  /** Command. The instanced mesh of one item id, made on its first drop: the item's model (cached) and a material of its own. */
  kindFor(id) {
    if (this.kinds.has(id)) return this.kinds.get(id);
    const model = itemModel(this.tileData, id), size = model.kind === "boxes" ? DROP_BLOCK_SIZE : DROP_ITEM_SIZE;
    const kind = {mesh: this.instanced(model.geometry, itemMaterial(model), KIND_START_CAPACITY), size, lift: model.height * size / 2 + BOB_HEIGHT, list: []};
    this.group.add(kind.mesh);
    this.kinds.set(id, kind);
    return kind;
  }

  /** Command (allocates). An instanced mesh with room for `capacity` drops and a colour per instance (the light where it lies). */
  instanced(geometry, material, capacity) {
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; // the instances are spread over the world; the geometry's own bounds say nothing about them
    mesh.count = 0;
    return mesh;
  }

  /** Command. Doubles a kind's instance buffer when it is full. */
  makeRoom(kind) {
    const old = kind.mesh;
    if (kind.list.length < old.instanceMatrix.count) return;
    kind.mesh = this.instanced(old.geometry, old.material, old.instanceMatrix.count * 2);
    this.group.remove(old); this.group.add(kind.mesh);
    old.dispose(); // frees the old instance buffers; geometry and material live on in the new mesh
  }

  /**
   * Command. Spawns a drop. A drop of the same item (same durability, room in the stack) within MERGE_RADIUS blocks takes it in instead,
   * so a heap of the same block is one entity with a count and no drop ever vanishes to make room.
   * @param {{id:number,n:number,dur?:number}} stack
   * @param {number[]} p - position
   * @param {number[]} [v] - initial velocity
   */
  spawn(stack, p, v = [(Math.random() - 0.5) * 2, 2.5 + Math.random(), (Math.random() - 0.5) * 2]) {
    const near = this.list.find(d => canMerge(d.stack, stack) && Math.hypot(d.body.x - p[0], d.body.y - p[1], d.body.z - p[2]) <= MERGE_RADIUS);
    if (near) { near.stack.n += stack.n; near.age = 0; this.net?.changed(near); return; } // age 0: a fresh pickup delay, so the stack just dropped is not taken straight back
    const d = this.add(stack, p, v);
    this.net?.spawned(d);
  }

  /** Command. Makes a drop and lists it (no merge, nothing sent). @returns {object} the drop */
  add(stack, p, v) {
    const kind = this.kindFor(stack.id);
    this.makeRoom(kind);
    const d = {stack: {...stack}, body: {x: p[0], y: p[1], z: p[2], w: 0.25, h: 0.25, vx: v[0], vy: v[1], vz: v[2], onGround: false}, age: 0, kind};
    kind.list.push(d); this.list.push(d);
    return d;
  }

  /** Command. Removes a drop. Online, the others are told (net/sync.js `DropSync`). */
  remove(d) {
    d.kind.list.splice(d.kind.list.indexOf(d), 1);
    this.list.splice(this.list.indexOf(d), 1);
    d.removed = true;
    this.net?.removed(d);
  }

  /**
   * Command. Moves drops, lets the player pick them up.
   * @param {number} dt
   * @param {number[]} playerPos - player feet position
   * @param {(stack: object) => number} collect - tries to add a stack to the pack, returns the leftover count
   * @param {(stack: object) => void} onCollect - called when something was taken
   * @param {(x:number,y:number,z:number) => number[]} lightAt - brightness rgb multiplier at a point
   */
  update(dt, playerPos, collect, onCollect, lightAt) {
    for (const d of [...this.list]) {
      d.age += dt;
      const b = d.body;
      b.vy -= 22 * (this.world.terrain?.gravityScale ?? 1) * dt; // a world's own gravity (space/worlds.js: the Moon's is 0.3)
      b.vx *= b.onGround ? 0.8 : 0.99; b.vz *= b.onGround ? 0.8 : 0.99;
      const dx = playerPos[0] - b.x, dy = playerPos[1] + 0.8 - b.y, dz = playerPos[2] - b.z;
      const dist = Math.hypot(dx, dy, dz);
      if (d.age > PICKUP_DELAY && dist < MAGNET_RADIUS) { const k = 9 * dt / Math.max(dist, 0.3); b.vx += dx * k; b.vy += dy * k; b.vz += dz * k; }
      moveBody(this.world, b, b.vx * dt, b.vy * dt, b.vz * dt, {step: 0});
      if (b.hitWall) { b.vx = 0; b.vz = 0; }
      if (b.onGround) b.vy = 0;
      d.light = lightAt(b.x, b.y, b.z);
      if (d.age > PICKUP_DELAY && dist < PICKUP_RADIUS) {
        const left = collect(d.stack);
        if (left < d.stack.n) onCollect({...d.stack, n: d.stack.n - left});
        if (left === 0) { this.remove(d); continue; }
        d.stack.n = left;
        this.net?.changed(d);
      }
      if (d.age > DROP_LIFETIME || b.y < this.world.minY - DROP_VOID_DEPTH) this.remove(d); // under the world floor
    }
    this.draw();
  }

  /** Command. Writes every drop's place, turn and light into its kind's instances. */
  draw() {
    for (const kind of this.kinds.values()) {
      const {mesh, size, lift, list} = kind;
      list.forEach((d, i) => {
        const b = d.body, c = d.light ?? [1, 1, 1];
        this.place.set(b.x, b.y + lift + Math.sin(d.age * BOB_RATE) * BOB_HEIGHT, b.z);
        this.spin.setFromAxisAngle(this.up, d.age * SPIN_RATE);
        mesh.setMatrixAt(i, this.matrix.compose(this.place, this.spin, this.scale.setScalar(size)));
        mesh.setColorAt(i, this.color.setRGB(c[0], c[1], c[2]));
      });
      mesh.count = list.length; mesh.visible = list.length > 0;
      mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
    }
  }

  /** Command. Removes every drop and frees the instanced meshes and their materials (the cached models stay). */
  clear() {
    for (const d of [...this.list]) this.remove(d);
    for (const {mesh} of this.kinds.values()) { this.group.remove(mesh); mesh.material.dispose(); mesh.dispose(); }
    this.kinds.clear();
  }
}
