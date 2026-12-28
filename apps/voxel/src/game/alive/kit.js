/**
 * A gnome's camping kit (gnomelife295, owner R200: "they gotta bring their own little camping kit"): a bedroll and a small cooking fire with a pot, drawn as a
 * few coloured boxes where the gnome sets them down, and taken away again when it packs up, moves on, leaves range or dies. Nothing is written to the world
 * (no block, no save): a kit is only a prop in the scene, owned by a gnome. The fire's flames flicker and it breathes smoke; it has no light (dynamic lights
 * are too costly: plan alive.md "engine hazards"), so a camp in a cave is lit by its lamps, not by its fire.
 *
 * Cost: a kit is 3 to 9 meshes with shared geometry and its own material. Only gnomes near the player have kits; `update` runs only the lit fires.
 */
import * as THREE from "three";
import {boxGroup} from "../occupations/gear.js";

/** Bedroll: a mat on the ground, a rolled blanket at its foot and a pillow at its head. Length along z (the head at -z), boxes in blocks. */
export const BEDROLL_BOXES = [
  {size: [0.7, 0.07, 1.7], at: [0, 0.035, 0], hex: "#7a5a3a"}, {size: [0.6, 0.05, 1.3], at: [0, 0.095, 0.1], hex: "#b8483a"},
  {size: [0.4, 0.09, 0.28], at: [0, 0.13, -0.68], hex: "#e8e0cc"}, {size: [0.62, 0.12, 0.2], at: [0, 0.1, 0.78], hex: "#6a8a5a"},
];
/** Fire: a ring of four stones, two crossed logs, and (apart, so the flames can flicker) three flame boxes; the pot hangs over it on a tripod. */
export const FIRE_BOXES = [
  {size: [0.14, 0.1, 0.14], at: [-0.3, 0.05, 0], hex: "#8a8a86"}, {size: [0.14, 0.1, 0.14], at: [0.3, 0.05, 0], hex: "#7a7a76"},
  {size: [0.14, 0.1, 0.14], at: [0, 0.05, -0.3], hex: "#8a8a86"}, {size: [0.14, 0.1, 0.14], at: [0, 0.05, 0.3], hex: "#7a7a76"},
  {size: [0.5, 0.1, 0.1], at: [0, 0.09, 0], hex: "#5a3a22"}, {size: [0.1, 0.1, 0.5], at: [0, 0.14, 0], hex: "#4a2e1a"},
];
export const FLAME_BOXES = [{size: [0.2, 0.3, 0.2], at: [0, 0.3, 0], hex: "#f08a2a"}, {size: [0.12, 0.38, 0.12], at: [0.04, 0.34, 0.02], hex: "#f8d040"}, {size: [0.1, 0.2, 0.1], at: [-0.07, 0.24, -0.04], hex: "#e8542a"}];
export const POT_BOXES = [
  {size: [0.03, 0.62, 0.03], at: [-0.32, 0.31, -0.32], hex: "#5a3a22"}, {size: [0.03, 0.62, 0.03], at: [0.32, 0.31, -0.32], hex: "#5a3a22"}, {size: [0.03, 0.62, 0.03], at: [0, 0.31, 0.36], hex: "#5a3a22"},
  {size: [0.3, 0.2, 0.3], at: [0, 0.55, 0], hex: "#2e2e34"}, {size: [0.26, 0.03, 0.26], at: [0, 0.65, 0], hex: "#a8683a"},
];
/** Flames flicker: height scale = 1 + FLICKER * sin(rate * time + phase of the box). */
const FLICKER = 0.28, FLICKER_RATE = 13;
/** Seconds between two puffs of smoke from a lit fire (it is drawn only within SMOKE_RANGE of the player), and the puff: colour, count, speed, size, life, gravity (negative rises). */
const SMOKE_PERIOD = 0.35, SMOKE_RANGE = 40, SMOKE = [[0.72, 0.72, 0.7], 1, 0.25, 0.11, 1.8, -0.7];

/** A kit: where, its model, and what it is. */
export class Kits {
  /**
   * @param {THREE.Scene} scene
   * @param {(x: number, y: number, z: number) => number} lightAt - world light 0..1 at a point (the props are drawn unlit, tinted by it)
   * @param {{burst: Function}} particles
   */
  constructor(scene, lightAt, particles) {
    this.scene = scene; this.lightAt = lightAt; this.particles = particles;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.list = new Set();
    this.smokeIn = 0;
  }

  /**
   * Command. Lays down a bedroll: lying along `yaw`, its head toward the direction yaw faces (yaw 0 faces -z, as the gnomes' do).
   *
   * @param {number} x @param {number} y @param {number} z - the floor cell centre and its floor height
   * @param {number} yaw
   * @returns {object} the kit (give it to `remove`)
   */
  bedroll(x, y, z, yaw) {
    const kit = this.make("bedroll", x, y, z, boxGroup(BEDROLL_BOXES, null));
    kit.group.rotation.y = yaw;
    return kit;
  }

  /**
   * Command. Sets up a cooking fire: stones, logs, a pot on a tripod; unlit until `light(kit, true)`.
   *
   * @param {number} x @param {number} y @param {number} z - the floor cell centre and its floor height
   * @returns {object} the kit
   */
  fire(x, y, z) {
    const kit = this.make("fire", x, y, z, boxGroup([...FIRE_BOXES, ...POT_BOXES], null));
    kit.flames = boxGroup(FLAME_BOXES, kit.material);
    kit.flames.visible = false;
    kit.group.add(kit.flames);
    kit.lit = false;
    return kit;
  }

  /** Command. Builds a kit's group, its own material and its place in the scene. */
  make(kind, x, y, z, body) {
    const material = new THREE.MeshBasicMaterial({vertexColors: true}), group = new THREE.Group();
    body.traverse(o => { if (o.isMesh) o.material = material; });
    group.add(body);
    group.position.set(x, y, z);
    material.color.setScalar(this.lightAt(x, y + 0.5, z));
    this.group.add(group);
    const kit = {kind, x, y, z, group, material};
    this.list.add(kit);
    return kit;
  }

  /** Command. Lights or puts out a fire kit: the flames show and the smoke rises only while it is lit. */
  light(kit, on) {
    kit.lit = on;
    kit.flames.visible = on;
  }

  /** Command. Takes a kit away (its material is freed; the box geometry is shared and stays). Safe to call for a kit already gone. */
  remove(kit) {
    if (!kit || !this.list.delete(kit)) return;
    this.group.remove(kit.group);
    kit.material.dispose();
  }

  /**
   * Command. One frame: the lit fires flicker, and breathe smoke now and then when the player is near.
   *
   * @param {number} dt @param {number} now - seconds @param {{x: number, z: number}} player
   */
  update(dt, now, player) {
    this.smokeIn -= dt;
    const puff = this.smokeIn <= 0;
    if (puff) this.smokeIn = SMOKE_PERIOD;
    for (const k of this.list) {
      if (!k.lit) continue;
      k.flames.children.forEach((f, i) => { f.scale.y = 1 + FLICKER * Math.sin(now * FLICKER_RATE + i * 2.1); });
      if (puff && Math.hypot(k.x - player.x, k.z - player.z) < SMOKE_RANGE) this.particles.burst([k.x, k.y + 0.75, k.z], ...SMOKE);
    }
  }

  /** Command. Takes every kit away and the group out of the scene (a world is leaving). */
  dispose() {
    for (const k of [...this.list]) this.remove(k);
    this.scene.remove(this.group);
  }
}
