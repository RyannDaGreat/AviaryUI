/**
 * What a fight looks like in the belt: raiders and pirate outposts (instanced block models), bolts, blasts and salvage canisters. Everything is placed each frame from belt
 * space into the view like the ships of traffic.js: pulled toward the eye to inside the camera's far plane (it looks the same size), and never smaller on the screen than
 * MIN_ANGLE, so a raider far off is still a mark you can fly at. Main thread only (three.js); the state is combat.js's.
 */
import * as THREE from "three";
import {shipGeometry, flameCells} from "./traffic.js";
import {qrot, sub, len, norm} from "./belt.js";
import {BLAST} from "./combat.js";
import {hash3, rand01} from "../noise.js";

/** Smallest size on the screen (radians across) of a raider, an outpost or a canister, however far off. */
const MIN_ANGLE = 0.08;
/** Things farther than this share of the far plane are pulled in to it (traffic.js NEAR_SHARE). */
const NEAR_SHARE = 0.95;
/** Colours: the ship's bolts, a raider's bolts, a blast at its start and at its end, a canister. */
const COLOUR = {mine: "#5fffd0", rocket: "#ffb347", rock: "#6a5f82", theirs: "#ff4040", blastStart: "#fff0b0", blastEnd: "#7a2410", canister: "#ffd34d"};
/** Bolt: width as a share of the distance (never under minWidth blocks), length in blocks; a rocket is this many times bulkier than a bolt. */
const BOLT = {width: 0.004, minWidth: 1.2, length: 150, rocketBulk: 3};
/** Canister: size in blocks, turns per second. */
const CANISTER_LOOK = {size: 22, spin: 0.7};
/** Rock: how far its points are pushed in or out (a share of its size), the darkest and lightest face shade, and its turn in radians per second. */
const ROCK = {lump: 0.18, shade: [0.45, 1], spin: 0.05};
/** Instanced meshes start with room for this many and double when they fill (an instanced buffer has a fixed size). */
const START_CAPACITY = 16;

/** Length of a raider and of an outpost in blocks (their blocks are one block wide), for the minimum size on the screen. */
const RAIDER_LENGTH = 14, OUTPOST_LENGTH = 40;

/** Brighter than a hull in a lit scene: these are unlit (flat) colours against black space, and a dark raider could not be seen. */
const HULL = "#8a90a8", WING = "#c23b3b", TRIM = "#ff5a3a", GLASS = "#7fe0ff", PLATE = "#a4abc4";

/**
 * Pure function. The blocks of a raider, bow to -z: [x, y, z, block key, colour]. A dark dart with swept red wings and two engines.
 *
 * @returns {Array<[number, number, number, string, string]>}
 * @example raiderCells().length > 40 // true
 * @example raiderCells().some(c => c[3] === "ship_thruster") // true
 */
export function raiderCells() {
  const cells = new Map(), put = (x, y, z, key, colour) => cells.set(`${x},${y},${z}`, [x, y, z, key, colour]);
  const box = (x0, y0, z0, x1, y1, z1, key, colour) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, y, z, key, colour); };
  box(-1, 0, -5, 1, 1, 4, "hull_dark", HULL);
  box(-1, 2, -3, 1, 2, -1, "ship_glass", GLASS);
  put(0, 0, -6, "hull_lit", TRIM); put(0, 1, -6, "hull_lit", TRIM); put(0, 1, -7, "hull_lit", TRIM);
  for (let z = 0; z <= 4; z++) for (let x = 2; x <= 2 + z; x++) for (const s of [-1, 1]) put(s * x, 0, z, "hull_plate", z === 4 ? WING : PLATE);
  for (const s of [-1, 1]) { put(s * 6, 1, 4, "hull_lit", TRIM); put(s * 6, 2, 4, "hull_lit", TRIM); }
  put(0, 2, 2, "hull_plate", PLATE); put(0, 3, 3, "hull_plate", PLATE); put(0, 3, 4, "hull_plate", PLATE);
  for (const x of [-1, 1]) put(x, 0, 5, "ship_thruster", HULL);
  return [...cells.values(), ...flameCells([[-1, 0, 5], [1, 0, 5]])];
}

/**
 * Pure function. The blocks of a pirate outpost: a dark hub with red lights, four spokes ending in pods, and a mast.
 *
 * @returns {Array<[number, number, number, string, string]>}
 * @example outpostCells().length > 150 // true
 */
export function outpostCells() {
  const cells = new Map(), put = (x, y, z, key, colour) => cells.set(`${x},${y},${z}`, [x, y, z, key, colour]);
  const box = (x0, y0, z0, x1, y1, z1, key, colour) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, y, z, key, colour); };
  box(-4, -3, -4, 4, 3, 4, "hull_dark", HULL);
  for (const y of [-3, 3]) box(-4, y, -4, 4, y, 4, "hull_plate", PLATE);
  for (const [x, z] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) box(x, -3, z, x, 3, z, "hull_lit", TRIM);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (let r = 5; r <= 18; r++) put(dx * r, 0, dz * r, "hull_plate", PLATE);
    box(dx * 19 - 2 * Math.abs(dz), -2, dz * 19 - 2 * Math.abs(dx), dx * 19 + 2 * Math.abs(dz), 2, dz * 19 + 2 * Math.abs(dx), "hull_dark", HULL);
    put(dx * 19, 3, dz * 19, "hull_lit", TRIM);
  }
  box(0, 4, 0, 0, 10, 0, "hull_plate", PLATE); put(0, 11, 0, "hull_lit", TRIM);
  for (const x of [-2, 0, 2]) put(x, 0, -5, "ship_glass", GLASS);
  return [...cells.values()];
}

/**
 * Command (allocates). One lumpy rock, 1 block across: a twice subdivided icosahedron with every vertex pushed in or out a little (hashed from its place, so every rock of the
 * field has the same shape but its own turn), and a shade per face so it reads as stone in a flat unlit scene.
 *
 * @returns {THREE.BufferGeometry} non-indexed, a colour per vertex (white to dark grey: the instance colour tints it)
 */
function rockGeometry() {
  const geo = new THREE.IcosahedronGeometry(0.5, 2).toNonIndexed(), pos = geo.attributes.position, colours = [];
  const push = (x, y, z) => 1 + ROCK.lump * (rand01(hash3(Math.round(x * 997), Math.round(y * 991), Math.round(z * 983), 5)) * 2 - 1); // the same push for the same point, so the faces stay joined
  for (let i = 0; i < pos.count; i++) { const f = push(pos.getX(i), pos.getY(i), pos.getZ(i)); pos.setXYZ(i, pos.getX(i) * f, pos.getY(i) * f, pos.getZ(i) * f); }
  for (let i = 0; i < pos.count; i += 3) { const shade = ROCK.shade[0] + (ROCK.shade[1] - ROCK.shade[0]) * rand01(hash3(i, 7, 11, 13)); for (let k = 0; k < 3; k++) colours.push(shade, shade, shade); }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3)); geo.computeVertexNormals();
  return geo;
}

/** An instanced mesh that grows: `begin(n)` makes room for n, `add` writes one, `end` shows them. */
class Instances {
  /** @param {THREE.Object3D} parent @param {THREE.BufferGeometry} geometry @param {THREE.Material} material @param {boolean} colours - per-instance colours */
  constructor(parent, geometry, material, colours) {
    Object.assign(this, {parent, geometry, material, colours, n: 0, capacity: 0, mesh: null});
    this.grow(START_CAPACITY);
  }

  /** Command. A bigger mesh (an instanced buffer cannot be resized). */
  grow(capacity) {
    if (this.mesh) { this.parent.remove(this.mesh); this.mesh.dispose(); }
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, capacity);
    this.mesh.frustumCulled = false; this.mesh.count = 0;
    if (this.colours) this.mesh.setColorAt(0, new THREE.Color());
    this.parent.add(this.mesh); this.capacity = capacity;
  }

  /** Command. Starts a frame with room for `n` instances. */
  begin(n) { if (n > this.capacity) this.grow(Math.max(n, this.capacity * 2)); this.n = 0; }

  /** Command. Writes one instance. */
  add(matrix, colour) { this.mesh.setMatrixAt(this.n, matrix); if (colour) this.mesh.setColorAt(this.n, colour); this.n++; }

  /** Command. Shows what was written. */
  end() {
    this.mesh.count = this.n; this.mesh.visible = this.n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.colours && this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  dispose() { this.parent.remove(this.mesh); this.mesh.dispose(); }
}

export class CombatView {
  /** @param {object} renderer - the game's Renderer */
  constructor(renderer) {
    this.renderer = renderer;
    this.group = new THREE.Group(); this.group.visible = false; renderer.scene.add(this.group);
    const flat = vertexColors => new THREE.MeshBasicMaterial({vertexColors, fog: false});
    this.raiders = new Instances(this.group, shipGeometry(raiderCells()), flat(true), false);
    this.outposts = new Instances(this.group, shipGeometry(outpostCells()), flat(true), false);
    this.rocks = new Instances(this.group, rockGeometry(), flat(true), true);
    this.specks = new Instances(this.group, new THREE.BoxGeometry(1, 1, 1), flat(false), true);
    this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3(); this.m = new THREE.Matrix4(); this.c = new THREE.Color();
    this.axis = new THREE.Vector3(0, 0, 1); this.dir = new THREE.Vector3(); this.spin = new THREE.Vector3(0.3, 1, 0.2).normalize(); this.blastEnd = new THREE.Color(COLOUR.blastEnd);
  }

  /**
   * Query. Where a belt point shows: pulled toward the eye to inside the far plane, with the factor it was scaled by and the distance.
   * @returns {{v: THREE.Vector3, k: number, d: number}} (v is reused: use it before the next call)
   */
  project(pos, frame, eye, far) {
    const rel = qrot(frame.toView, sub(pos, frame.eyeBelt)), d = Math.max(1, len(rel)), k = Math.min(1, NEAR_SHARE * far / d);
    this.v.set(eye[0] + rel[0] * k, eye[1] + rel[1] * k, eye[2] + rel[2] * k);
    return {v: this.v, k, d};
  }

  /** Query. The scale of a thing `size` blocks across at distance `d`, drawn shrunk by `k`: its own size, or the size that keeps it MIN_ANGLE across on the screen. */
  scaleOf(size, d, k) { return k * Math.max(1, MIN_ANGLE * d / size); }

  /**
   * Command. Places everything for this frame.
   * @param {object} combat - combat.js Combat (raiders, lairs, bolts, blasts, canisters)
   * @param {{toView: number[], eyeBelt: number[]}} frame - Space.frameOfView
   * @param {number[]} eye - camera world position
   * @param {number} far - camera far plane
   * @param {number} time - belt time (the canisters turn)
   */
  place(combat, frame, eye, far, time) {
    this.group.visible = true;
    const toView = new THREE.Quaternion(...frame.toView);
    this.raiders.begin(combat.raiders.size);
    for (const r of combat.raiders.values()) {
      const {v, k, d} = this.project(r.pos, frame, eye, far), size = this.scaleOf(RAIDER_LENGTH, d, k);
      this.raiders.add(this.m.compose(v, this.q.set(...r.quat).premultiply(toView), this.s.setScalar(size)));
    }
    this.raiders.end();
    this.outposts.begin(combat.lairs.length);
    for (const l of combat.lairs) {
      const {v, k, d} = this.project(l.pos, frame, eye, far);
      this.outposts.add(this.m.compose(v, toView, this.s.setScalar(this.scaleOf(OUTPOST_LENGTH, d, k))));
    }
    this.outposts.end();
    this.rocks.begin(combat.rocks.size);
    for (const r of combat.rocks.values()) {
      const {v, k, d} = this.project(r.pos, frame, eye, far), size = r.radius * 2;
      this.q.setFromAxisAngle(this.dir.set(...r.tumble).normalize(), time * ROCK.spin + r.tumble[0] * 6).premultiply(toView);
      this.rocks.add(this.m.compose(v, this.q, this.s.setScalar(this.scaleOf(size, d, k) * size)), this.c.set(COLOUR.rock));
    }
    this.rocks.end();
    this.specks.begin(combat.bolts.length + combat.blasts.length + combat.canisters.length);
    for (const b of combat.bolts) {
      const {v, k, d} = this.project(b.pos, frame, eye, far), bulk = b.rocket ? BOLT.rocketBulk : 1, w = Math.max(BOLT.minWidth, d * BOLT.width) * k * bulk;
      const dir = qrot(frame.toView, norm(b.vel));
      this.q.setFromUnitVectors(this.axis, this.dir.set(dir[0], dir[1], dir[2]));
      this.specks.add(this.m.compose(v, this.q, this.s.set(w, w, BOLT.length * k * bulk)), this.c.set(b.rocket ? COLOUR.rocket : b.mine ? COLOUR.mine : COLOUR.theirs));
    }
    for (const b of combat.blasts) {
      const {v, k, d} = this.project(b.pos, frame, eye, far), spec = BLAST[b.kind], share = b.age / spec.life;
      this.specks.add(this.m.compose(v, this.q.identity(), this.s.setScalar(this.scaleOf(spec.size, d, k) * spec.size * (0.3 + 1.7 * share))), this.c.set(COLOUR.blastStart).lerp(this.blastEnd, share));
    }
    for (const can of combat.canisters) {
      const {v, k, d} = this.project(can.pos, frame, eye, far);
      this.specks.add(this.m.compose(v, this.q.setFromAxisAngle(this.spin, time * CANISTER_LOOK.spin), this.s.setScalar(this.scaleOf(CANISTER_LOOK.size, d, k) * CANISTER_LOOK.size)), this.c.set(COLOUR.canister));
    }
    this.specks.end();
  }

  /** Command. Hides everything (not in space). */
  hide() { this.group.visible = false; }

  /** Command. Frees the meshes. */
  dispose() {
    this.renderer.scene.remove(this.group);
    for (const i of [this.raiders, this.outposts, this.rocks, this.specks]) { i.dispose(); i.geometry.dispose(); i.material.dispose(); }
  }
}
