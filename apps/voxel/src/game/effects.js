/**
 * Visual effects: square-pixel particles (block chips, smoke, sparks, magic) and dropped item entities.
 */
import * as THREE from "three";
import {moveBody} from "./physics.js";
import {DropList, canMerge, pickable, outlived, PICKUP_DELAY} from "./droplist.js";
export {canMerge}; // (moved to droplist.js; kept here for its old importers)
import {STREAK_VERT_GLSL, STREAK_FRAME_GLSL, STREAK_FRAG_GLSL, particleQuads, cornerAttributes, uploadCorners} from "./effects/blur.js";
import {itemModel, itemMaterial} from "./itemmesh.js";
import {withSceneFog} from "./shaders/fog.js";
import {FRAME_GLSL} from "./shaders/frame.js"; // RENDER ORIGIN: particle positions are frame positions (origin.js)

/** Most particles alive at once: the pool is a fixed GPU buffer (one draw call of this many quads). */
export const MAX_PARTICLES = 4000;
/** Seconds an UNTAGGED dropped item (the player's own) lives before it vanishes; a tagged drop is the Frontier books' and lies until picked up (droplist.js outlived). */
const DROP_LIFETIME = 300;
/** A drop that falls this far under the world floor is gone. */
const DROP_VOID_DEPTH = 20;
/** Radius in blocks within which a drop is drawn toward the player (the radius it is collected within is droplist.js PICKUP_RADIUS). */
const MAGNET_RADIUS = 2.6;
/** Width in blocks of a dropped block (a small copy of the block) and of any other dropped item (its icon pushed out into voxels). */
const DROP_BLOCK_SIZE = 0.25, DROP_ITEM_SIZE = 0.42;
/** A resting drop bobs this high (blocks) at this rate (radians per second) and turns at SPIN_RATE (radians per second). */
const BOB_HEIGHT = 0.05, BOB_RATE = 2.5, SPIN_RATE = 1.6;
/** Instances a new item kind's buffer starts with; it doubles whenever it is full (no cap). */
const KIND_START_CAPACITY = 8;

// one quad per particle, swept from last frame's screen position to this one (motion blur, effects/blur.js)
const PARTICLE_VERT = `
attribute vec3 ipos, iprev; attribute float size; attribute vec4 pcolor; // ipos, iprev: frame positions (the world position minus the render origin, shaders/frame.js)
varying vec4 vColor;
uniform float uScale;
${FRAME_GLSL}
${STREAK_VERT_GLSL}
${STREAK_FRAME_GLSL}
void main() {
  vColor = pcolor;
  float d = -viewFromFrame(ipos).z;
  gl_Position = streakCornerFrame(ipos, iprev, max(1.0, size * uScale / max(d, 0.05)), position.xy, 0.0);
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
   * @param {import("./render.js").Renderer} renderer - for its render origin: positions are kept relative to it (origin.js), so a step stays exact at any distance
   */
  constructor(scene, motion, renderer) {
    this.renderer = renderer;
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
    this.material = withSceneFog(new THREE.ShaderMaterial({vertexShader: PARTICLE_VERT, fragmentShader: PARTICLE_FRAG, transparent: true, depthWrite: false, uniforms: {uScale: {value: 600}, uCamLocal: renderer.uniforms.uCamLocal, uOrigin: renderer.uniforms.uOrigin, ...motion.uniforms}}));
    motion.onEnd(() => this.prev.set(this.pos.subarray(0, this.n * 3)));
    this.points = new THREE.Mesh(this.geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    scene.add(this.points);
    this.points.position.set(...renderer.origin);
    renderer.originListeners.push(shift => this.shiftOrigin(shift, renderer.origin));
  }

  /** Command. The render origin moved by `shift`: the particles keep their place in the world, so their frame positions move by the opposite, and so does the mesh. */
  shiftOrigin(shift, origin) {
    for (let i = 0; i < this.n; i++) for (let a = 0; a < 3; a++) { this.pos[i * 3 + a] -= shift[a]; this.prev[i * 3 + a] -= shift[a]; }
    this.points.position.set(...origin);
  }

  /** Command. Sets how big a particle looks per world unit at distance 1 (pixels); call on resize with the canvas height. */
  setScale(pixelHeight) { this.material.uniforms.uScale.value = pixelHeight * 0.9; }

  /**
   * Command. Adds one particle (dropped silently when the pool is full: particles are decoration).
   * @param {number[]} p - [x, y, z] in world blocks (kept relative to the render origin)
   * @param {number[]} v - [vx, vy, vz]
   * @param {number[]} rgb - 0..1 each
   * @param {number} size - world size of the square
   * @param {number} life - seconds
   * @param {number} gravity - blocks per second squared (positive pulls down)
   */
  add(p, v, rgb, size, life, gravity = 12) {
    if (this.n >= MAX_PARTICLES) return;
    const i = this.n++, o = this.renderer.origin;
    this.pos.set([p[0] - o[0], p[1] - o[1], p[2] - o[2]], i * 3); this.prev.set(this.pos.subarray(i * 3, i * 3 + 3), i * 3); this.vel.set(v, i * 3);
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
 * Dropped items lying in the world: small spinning models that fall, rest on the ground and are picked up by walking close. A block
 * is a small copy of the block, any other item its icon pushed out into voxels (itemmesh.js, the same models as the held item).
 * All drops of one item are one instanced mesh, so the draw calls grow with the number of different items, not with the drops.
 */
export class Drops extends DropList {
  /**
   * @param {THREE.Scene} scene
   * @param {object} world
   * @param {Uint8Array} tileData - RGBA of every tile layer (the renderer's), for the block models
   * @param {import("./render.js").Renderer} renderer - for its render origin: the instances are written relative to it, and the group sits there (origin.js)
   */
  constructor(scene, world, tileData, renderer) {
    super();
    this.scene = scene; this.world = world; this.tileData = tileData; this.renderer = renderer;
    renderer.originListeners.push(() => this.draw());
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

  /** Command. Makes a drop (DropList.add) and the instance that draws it. `tag` is whose the drop is (DropList.spawn): dropping it here made every villager's drop nobody's, so a farmer who takes only his own field's drops found none. */
  add(stack, p, v, tag = null) {
    const kind = this.kindFor(stack.id);
    this.makeRoom(kind);
    const d = super.add(stack, p, v, tag);
    d.kind = kind; kind.list.push(d);
    return d;
  }

  /** Command. Removes a drop from the list and from its drawing. Online, the others are told (net/sync.js `DropSync`). */
  remove(d) {
    d.kind.list.splice(d.kind.list.indexOf(d), 1);
    super.remove(d);
  }

  /**
   * Command. Moves drops, lets the player pick them up.
   * @param {number} dt
   * @param {number[]} playerPos - player feet position
   * @param {(stack: object) => number} collect - tries to add a stack to the pack, returns the leftover count
   * @param {(stack: object) => void} onCollect - called when something was taken
   * @param {(x:number,y:number,z:number) => number[]} lightAt - brightness rgb multiplier at a point
   * @param {number} [ageDt] - seconds the drops age by (their pickup delay and lifetime): the clock the bodies act on, game time at the current speed (the Frontier at x100 ages a drop 100 times faster than the frame); the frame time `dt` by default
   */
  update(dt, playerPos, collect, onCollect, lightAt, ageDt = dt) {
    for (const d of [...this.list]) {
      d.age += ageDt;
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
      if (pickable(d, playerPos)) {
        const left = collect(d.stack);
        if (left < d.stack.n) onCollect({...d.stack, n: d.stack.n - left});
        if (left === 0) { this.remove(d); continue; }
        d.stack.n = left;
        this.net?.changed(d);
      }
      if (outlived(d, DROP_LIFETIME) || b.y < this.world.minY - DROP_VOID_DEPTH) this.remove(d); // under the world floor
    }
    this.draw();
  }

  /** Command. Writes every drop's place, turn and light into its kind's instances. */
  draw() {
    const o = this.renderer.origin;
    this.group.position.set(...o);
    for (const kind of this.kinds.values()) {
      const {mesh, size, lift, list} = kind;
      list.forEach((d, i) => {
        const b = d.body, c = d.light ?? [1, 1, 1];
        this.place.set(b.x - o[0], b.y + lift + Math.sin(d.age * BOB_RATE) * BOB_HEIGHT - o[1], b.z - o[2]);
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
