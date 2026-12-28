/**
 * The glass orbs of Amateria: the small orbs that roll in the machines and the big one the player rides in, and the mover that carries an orb along
 * a polyline and fires marks (a hoop, a flipper, a fork) as it passes them. three.js meshes only; the maths is in track.js.
 */
import * as THREE from "three";
import {cumulative, pointAt} from "./track.js";

/** Machine orb radius and the big ride orb's radius (blocks); the ride orb is big enough to hold a standing player's head. */
export const SMALL_ORB = 0.42, RIDE_ORB = 1.7;
/** Orb colours: the glass and its core. */
const GLASS = 0x7ff0d8, CORE = 0xffffff, FRAME = 0xbff8ee;
/** Opacity of the glass shell, the core and the frame lines. */
const SHELL_ALPHA = 0.28, CORE_ALPHA = 0.9, FRAME_ALPHA = 0.5;
/** The ride orb rolls its frame this share of a true roll: a true roll would spin the lines round the rider about twelve times a second at full speed. */
const RIDE_ROLL_SHARE = 0.12;
/** Sphere detail: width and height segments of the shell, and of the frame (fewer, so its lines are wide apart). */
const SHELL_SEGMENTS = [20, 14], FRAME_SEGMENTS = [12, 8];

/**
 * Command (allocates). A glass orb: a pale shell, a bright core (small orbs only) and, for the ride orb, a frame of lines that shows when you look out from inside.
 *
 * @param {number} radius
 * @param {boolean} [frame] - add the frame of lines (the ride orb) instead of a core
 * @returns {THREE.Group}
 */
export function makeOrb(radius, frame = false) {
  const group = new THREE.Group(), mat = (color, opacity, extra = {}) => new THREE.MeshBasicMaterial({color, transparent: true, opacity, depthWrite: false, ...extra});
  group.add(new THREE.Mesh(new THREE.SphereGeometry(radius, ...SHELL_SEGMENTS), mat(GLASS, SHELL_ALPHA, {side: THREE.DoubleSide})));
  if (frame) group.add(new THREE.Mesh(new THREE.SphereGeometry(radius * 0.98, ...FRAME_SEGMENTS), mat(FRAME, FRAME_ALPHA, {wireframe: true})));
  else {
    group.add(new THREE.Mesh(new THREE.SphereGeometry(radius * 0.45, 10, 8), mat(CORE, CORE_ALPHA)));
    group.add(new THREE.Mesh(new THREE.SphereGeometry(radius * 0.99, ...FRAME_SEGMENTS), mat(FRAME, FRAME_ALPHA, {wireframe: true}))); // seam lines, so a rolling small orb shows that it rolls
  }
  group.userData.radius = radius; group.userData.rollShare = frame ? RIDE_ROLL_SHARE : 1;
  group.renderOrder = 4;
  return group;
}

/**
 * Pure function. The marks a move crosses: those whose distance lies in (from, to].
 *
 * @param {{s: number}[]} marks - sorted or not @param {number} from @param {number} to
 * @returns {object[]} the marks crossed, in order of distance
 * @example marksBetween([{s: 1}, {s: 5}, {s: 9}], 0, 5).map(m => m.s) // [1, 5]
 * @example marksBetween([{s: 1}], 1, 3) // []
 */
export const marksBetween = (marks, from, to) => marks.filter(m => m.s > from && m.s <= to).sort((a, b) => a.s - b.s);

/** Carries an orb mesh along a polyline. */
export class Mover {
  /**
   * @param {THREE.Scene} scene @param {THREE.Object3D} mesh - added to the scene and removed on `dispose`
   * @param {number[][]} pts - [x, y, z] points (the orb's centre)
   * @param {{speed: number|((s: number) => number), marks?: {s: number, fn: Function}[], onDone?: Function}} o - `speed` in blocks per second, constant or by distance
   */
  constructor(scene, mesh, pts, {speed, marks = [], onDone = null}) {
    this.scene = scene; this.mesh = mesh; this.pts = pts; this.cum = cumulative(pts); this.length = this.cum[this.cum.length - 1];
    this.speed = typeof speed === "function" ? speed : () => speed; this.marks = marks; this.onDone = onDone; this.s = 0; this.done = false;
    scene.add(mesh); this.place();
    this.axis = new THREE.Vector3(); this.turn = new THREE.Quaternion();
  }

  /** Command. Rolls the orb by the distance it moved: a turn about the horizontal axis across its heading (up cross heading), added to its orientation. */
  roll(ds) {
    const {radius, rollShare} = this.mesh.userData;
    if (!radius || ds <= 0) return;
    const [dx, , dz] = this.here().dir;
    this.axis.set(dz, 0, -dx);
    if (this.axis.lengthSq() < 1e-9) return; // heading straight up or down: no horizontal axis to roll about
    this.turn.setFromAxisAngle(this.axis.normalize(), ds / radius * rollShare);
    this.mesh.quaternion.premultiply(this.turn);
  }

  /** Query. The orb's place now: {p, dir}. */
  here() { return pointAt(this.pts, this.cum, this.s); }

  /** Command. Puts the mesh at the current distance. */
  place() { const [x, y, z] = this.here().p; this.mesh.position.set(x, y, z); }

  /** Command. Advances by `dt` seconds: fires the marks it crosses, then `onDone` at the end. */
  step(dt) {
    if (this.done) return;
    const from = this.s;
    this.s = Math.min(this.length, this.s + this.speed(this.s) * dt);
    for (const m of marksBetween(this.marks, from, this.s)) m.fn(this);
    this.place(); this.roll(this.s - from);
    if (this.s >= this.length) { this.done = true; this.onDone?.(this); }
  }

  /** Command. Removes the mesh. */
  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  }
}
