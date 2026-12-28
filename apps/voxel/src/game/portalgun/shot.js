/**
 * The bolt of a Portal Gun shot: a bright core in the portal's colour with a softer halo, and a streak of light behind it that stays
 * on the line it flew for a moment after it lands, like a tracer. Additive and brighter than 1, so the bloom of Fancy graphics makes it
 * glow. A few meshes per shot in the main scene (so a shot is seen through portals too); shots are rare, so nothing is pooled.
 */
import * as THREE from "three";
import {PORTAL_COLORS} from "../portals.js";

/** Core and halo size (blocks across) and the streak's width; the streak is at most TRAIL blocks long. */
const CORE = 0.09, HALO = 0.26, STREAK = 0.035, TRAIL = 6;
/** Brightness of the core, halo and streak (linear, times the portal colour; above 1 blooms). */
const CORE_GLOW = 5, HALO_GLOW = 1.4, STREAK_GLOW = 2.2;
/** Seconds the streak stays after the bolt lands, fading out. */
const AFTERGLOW = 0.18;

/** Shared unit cube, stretched per part. */
const CUBE = new THREE.BoxGeometry(1, 1, 1);

/**
 * Pure function. Where a bolt is after flying `travelled` blocks along a segment, clamped to the end, and where its streak starts.
 *
 * @param {number[]} from @param {number[]} to
 * @param {number} travelled - blocks
 * @param {number} trail - longest streak, blocks
 * @returns {{head: number[], tail: number[], done: boolean}}
 *
 * @example boltAt([0, 0, 0], [10, 0, 0], 4, 6) // {head: [4, 0, 0], tail: [0, 0, 0], done: false}
 * @example boltAt([0, 0, 0], [10, 0, 0], 12, 6) // {head: [10, 0, 0], tail: [4, 0, 0], done: true}
 */
export function boltAt(from, to, travelled, trail) {
  const length = Math.hypot(...to.map((v, i) => v - from[i])), s = length > 0 ? Math.min(1, travelled / length) : 1;
  const t0 = length > 0 ? Math.max(0, Math.min(travelled, length) - trail) / length : 1;
  return {head: from.map((v, i) => v + (to[i] - v) * s), tail: from.map((v, i) => v + (to[i] - v) * t0), done: s >= 1};
}

export class ShotFx {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    /** @type {Array<{from: number[], to: number[], speed: number, travelled: number, after: number, parts: THREE.Mesh[], mats: THREE.MeshBasicMaterial[]}>} */
    this.bolts = [];
    this.scratch = new THREE.Vector3();
    this.look = new THREE.Vector3();
  }

  /** Command. A new bolt of portal `slot` flying from `from` to `to` at `speed` blocks per second. */
  spawn(slot, from, to, speed) {
    const rgb = PORTAL_COLORS[slot], mats = [], parts = [];
    for (const glow of [CORE_GLOW, HALO_GLOW, STREAK_GLOW]) {
      const mat = new THREE.MeshBasicMaterial({color: new THREE.Color(rgb[0] * glow, rgb[1] * glow, rgb[2] * glow), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false});
      const mesh = new THREE.Mesh(CUBE, mat);
      mesh.frustumCulled = false;
      this.group.add(mesh); mats.push(mat); parts.push(mesh);
    }
    this.bolts.push({from, to, speed, travelled: 0, after: 0, parts, mats});
  }

  /** Command. Moves every bolt on by its speed times dt, fades the streaks of those that landed and removes them when gone. */
  update(dt) {
    for (const b of this.bolts) {
      b.travelled += b.speed * dt;
      const {head, tail, done} = boltAt(b.from, b.to, b.travelled, TRAIL);
      if (done) b.after += dt;
      const fade = Math.max(0, 1 - b.after / AFTERGLOW);
      const [core, halo, streak] = b.parts;
      for (const m of [core, halo]) { m.visible = !done; m.position.set(...head); }
      core.scale.setScalar(CORE); halo.scale.setScalar(HALO);
      const len = Math.hypot(...head.map((v, i) => v - tail[i]));
      streak.visible = len > 0.01 && fade > 0;
      streak.position.set((head[0] + tail[0]) / 2, (head[1] + tail[1]) / 2, (head[2] + tail[2]) / 2);
      streak.lookAt(this.look.set(...head));
      streak.scale.set(STREAK, STREAK, Math.max(0.01, len));
      b.mats[2].opacity = fade;
    }
    for (const b of this.bolts.filter(x => x.after >= AFTERGLOW)) this.remove(b);
  }

  /** Command. Takes a bolt out of the scene and frees its materials. */
  remove(b) {
    for (const m of b.parts) this.group.remove(m);
    for (const m of b.mats) m.dispose();
    this.bolts = this.bolts.filter(x => x !== b);
  }

  /** Query. Where the bolts still in flight are now: [[x, y, z], ...]. */
  heads() { return this.bolts.filter(b => b.parts[0].visible).map(b => b.parts[0].position.toArray()); }

  /** Command. Removes every bolt. */
  clear() { for (const b of [...this.bolts]) this.remove(b); }
}
