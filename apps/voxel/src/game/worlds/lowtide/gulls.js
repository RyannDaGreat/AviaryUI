/**
 * Gulls flying inland on the Turn (day 6): one flock of box birds in a loose V, three instanced meshes (bodies, left and right wings), one draw call each.
 * A flock starts behind the player (seaward of the nearest island), flies over high up toward the island and is gone after FLIGHT seconds.
 */
import * as THREE from "three";

/** Birds in a flock, their height over the player (blocks), speed (blocks per second), seconds a flock flies, and wingbeats per second. */
const BIRDS = 14, HEIGHT = 26, SPEED = 11, FLIGHT = 22, FLAP_HZ = 3.2;
/** Spacing of the V (blocks back and sideways per bird). */
const V_BACK = 2.2, V_SIDE = 1.8;

/**
 * Pure function. Offset of bird i in a V flock (x sideways, z back), the leader at the front.
 * @example vOffset(0) // [0, 0]
 * @example vOffset(1) // [-1.8, 2.2]
 * @example vOffset(2) // [1.8, 2.2]
 */
export function vOffset(i) {
  const rank = Math.ceil(i / 2), side = i % 2 ? -1 : 1;
  return [i === 0 ? 0 : side * rank * V_SIDE, rank * V_BACK];
}

export class Gulls {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.scene = scene; this.time = 0; this.flying = false;
    const white = new THREE.MeshBasicMaterial({color: "#eef0ec"}), grey = new THREE.MeshBasicMaterial({color: "#9aa4ac"});
    this.bodies = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.25, 0.8), white, BIRDS);
    const wing = side => new THREE.InstancedMesh(new THREE.BoxGeometry(0.8, 0.06, 0.35).translate(side * 0.4, 0, 0), grey, BIRDS); // pivot at the shoulder
    this.wingL = wing(-1); this.wingR = wing(1);
    this.meshes = [this.bodies, this.wingL, this.wingR];
    for (const m of this.meshes) { m.frustumCulled = false; m.visible = false; scene.add(m); }
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(0, 0, 0, "YXZ"); this.s = new THREE.Vector3(1, 1, 1); this.p = new THREE.Vector3();
  }

  /**
   * Command. Starts a flock over a point, flying along a heading.
   * @param {number[]} over - [x, y, z] the player
   * @param {number} yaw - heading (0 faces -z)
   */
  launch(over, yaw) {
    this.time = 0; this.flying = true; this.yaw = yaw;
    const back = SPEED * FLIGHT / 2;
    this.start = [over[0] + Math.sin(yaw) * back, over[1] + HEIGHT, over[2] + Math.cos(yaw) * back];
    for (const m of this.meshes) m.visible = true;
  }

  /** Command. Moves the flock; hides it when its flight is over. */
  update(dt) {
    if (!this.flying) return;
    this.time += dt;
    if (this.time > FLIGHT) { this.flying = false; for (const m of this.meshes) m.visible = false; return; }
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw), d = this.time * SPEED;
    for (let i = 0; i < BIRDS; i++) {
      const [side, back] = vOffset(i), bob = Math.sin(this.time * 1.3 + i) * 0.4;
      this.p.set(this.start[0] + fx * (d - back) + rx * side, this.start[1] + bob, this.start[2] + fz * (d - back) + rz * side);
      this.e.set(0, this.yaw, 0); this.q.setFromEuler(this.e); this.m.compose(this.p, this.q, this.s);
      this.bodies.setMatrixAt(i, this.m);
      const flap = Math.sin(this.time * FLAP_HZ * Math.PI * 2 + i) * 0.6;
      for (const [mesh, sign] of [[this.wingL, 1], [this.wingR, -1]]) { this.e.set(0, this.yaw, sign * flap); this.q.setFromEuler(this.e); this.m.compose(this.p, this.q, this.s); mesh.setMatrixAt(i, this.m); }
    }
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }

  /** Command. Removes the meshes. */
  dispose() {
    for (const m of this.meshes) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); m.dispose(); }
  }
}
