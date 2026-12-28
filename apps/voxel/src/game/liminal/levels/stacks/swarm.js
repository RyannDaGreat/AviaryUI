/**
 * The murmuration of the Stacks: a few hundred black specks wheel as one flock in the voids, now and then fold into a ring that faces you, and
 * come apart again. Only drawn where there is a void to fly in (an atrium or an archipelago). One instanced mesh, one draw call; every speck's place is a pure
 * function of the time, so nothing is remembered between frames.
 */
import * as THREE from "three";
import {classAt, kindOf, KIND, STOREY} from "./terrain.js";

/** Specks in the flock, their size (blocks), the flock's radius as a cloud and as a ring, its range from the player and its height over the player's storey. */
const SPECKS = 280, SPECK_SIZE = 0.55, CLOUD_RADIUS = 11, RING_RADIUS = 9, RANGE = 38, RISE = 9;
/** Seconds of a cycle: the cloud, then the fold into the ring, the ring held, and the fall back. */
const CYCLE = 52, FOLD_AT = 30, FOLD = 5, HOLD = 7;
/** How fast the flock wheels (radians a second) and wanders round the player. */
const WHEEL = 0.9, WANDER = 0.035;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/**
 * Pure function. Offset of speck `i` of `n` in the cloud: a point on a sphere that turns with time, its radius breathing.
 *
 * @param {number} i @param {number} n @param {number} t - seconds
 * @returns {number[]} [x, y, z]
 *
 * @example cloudOffset(0, 280, 0).length // 3
 */
export function cloudOffset(i, n, t) {
  const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), a = i * GOLDEN + t * WHEEL * (0.6 + 0.8 * ((i * 7) % 5) / 4), breathe = CLOUD_RADIUS * (0.85 + 0.15 * Math.sin(t * 0.7 + i));
  return [Math.cos(a) * r * breathe, y * breathe * 0.7, Math.sin(a) * r * breathe];
}

/**
 * Pure function. Offset of speck `i` of `n` in the ring (in the plane across x and y: the caller turns it to face the player).
 *
 * @example ringOffset(0, 4) // [9, 0, 0]
 */
export const ringOffset = (i, n) => [Math.cos(2 * Math.PI * i / n) * RING_RADIUS, Math.sin(2 * Math.PI * i / n) * RING_RADIUS, 0];

/**
 * Pure function. How far the flock has folded into the ring (0 a cloud, 1 a ring) at a time: smooth in, held, smooth out.
 *
 * @example formation(0) // 0
 * @example formation(FOLD_AT + FOLD + 1) // 1
 * @example formation(CYCLE - 0.01) // 0
 */
export function formation(t) {
  const c = t % CYCLE, smooth = x => x * x * (3 - 2 * x);
  if (c < FOLD_AT) return 0;
  if (c < FOLD_AT + FOLD) return smooth((c - FOLD_AT) / FOLD);
  if (c < FOLD_AT + FOLD + HOLD) return 1;
  return Math.max(0, 1 - smooth(Math.min(1, (c - FOLD_AT - FOLD - HOLD) / FOLD)));
}

export class Swarm {
  /**
   * @param {THREE.Scene} scene
   * @param {number} seed - integer seed of the level (the flock shows only over voids)
   */
  constructor(scene, seed) {
    this.scene = scene; this.seed = seed; this.time = 0;
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(SPECK_SIZE, SPECK_SIZE * 0.5, SPECK_SIZE), new THREE.MeshBasicMaterial({color: "#050505"}), SPECKS);
    this.mesh.frustumCulled = false; this.mesh.visible = false;
    scene.add(this.mesh);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(0, 0, 0, "YXZ"); this.s = new THREE.Vector3(1, 1, 1); this.p = new THREE.Vector3();
  }

  /** Query. Whether a point is in the open air of a void (a cell of the storey that is empty from slab to slab). */
  inVoid(x, y, z) {
    const k = Math.floor(y / STOREY);
    return k >= 0 && kindOf(classAt(this.seed, Math.floor(x), Math.floor(z), k)) === KIND.VOID;
  }

  /**
   * Command. Moves the flock round the player and shows it when it has a void to fly in.
   * @param {number} dt - seconds
   * @param {number[]} at - [x, y, z] the player's eye
   */
  update(dt, at) {
    this.time += dt;
    const t = this.time, a = t * WANDER * 2 * Math.PI, cx = at[0] + Math.cos(a) * RANGE, cz = at[2] + Math.sin(a) * RANGE, cy = at[1] + RISE + Math.sin(t * 0.21) * 5;
    this.mesh.visible = this.inVoid(cx, cy, cz);
    if (!this.mesh.visible) return;
    const f = formation(t), toward = Math.atan2(at[0] - cx, at[2] - cz); // the ring's plane faces the player
    for (let i = 0; i < SPECKS; i++) {
      const [x, y, z] = cloudOffset(i, SPECKS, t), [rx, ry] = ringOffset(i, SPECKS);
      const cosT = Math.cos(toward), sinT = Math.sin(toward), wx = rx * cosT, wz = -rx * sinT; // the ring's x axis turned to face the player
      this.p.set(cx + x + (wx - x) * f, cy + y + (ry - y) * f, cz + z + (wz - z) * f);
      this.e.set(0, t + i, 0); this.q.setFromEuler(this.e); this.m.compose(this.p, this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Command. Removes the mesh. */
  dispose() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}
