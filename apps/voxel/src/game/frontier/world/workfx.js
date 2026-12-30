/**
 * What the work looks like in the world, drawn while someone watches: the crack stages on the block being cut (the game's own crack textures), and the tree that tips over after the
 * last stroke (a trunk and a crown of boxes, turning about its stump). Meshes are made when first needed; a world where nobody fells anything draws nothing.
 * Every timing and shape here is invented and not approved by owner.
 *
 * Glossary: hinge = the line on the stump's top edge the tree turns about; tip = the fall from upright to lying (FALL_SECONDS, slow at first, fast at the end).
 */
import * as THREE from "three";
import {ID, blocks} from "../../blocks.js";
import {ITEM} from "../../items.js";
import {itemModel, itemMaterial} from "../../itemmesh.js";
import {CRACK_STAGES} from "../../textures/cracks.js";
import {treeBlocks} from "./woods.js";

/** Seconds a felled tree takes to go from upright to lying (a creak, then the crash). */
export const FALL_SECONDS = 3;
/** The fall's angle (0..1 of a quarter turn) is the share of the time raised to this power: a slow start, then it gathers speed. */
export const FALL_EASE = 2.4;
/** Share of a block the crack box is larger than the block (so it does not z-fight with the face). */
const CRACK_PAD = 0.004;

/**
 * Pure function. The angle (radians from upright, 0 to a quarter turn) of a tree tipping over `k` of the way through its fall.
 * @param {number} k - 0..1 @returns {number}
 * @example fallAngle(0) // 0
 * @example fallAngle(1) // 1.5707963267948966
 * @example fallAngle(0.5) < fallAngle(1) / 2 // true (slow at first)
 */
export const fallAngle = k => (Math.PI / 2) * Math.min(1, Math.max(0, k)) ** FALL_EASE;

/**
 * Pure function. The blocks of a falling tree in its own frame (origin = the middle of the stump's top, +y up the trunk): the trunk above the stump and the whole crown, each the block it will be
 * when it lies (the same textures), as {at: [x, y, z] block middle, block: key}.
 * @param {{x: number, z: number, h: number, trunk: number, log: string, leaves: string}} tree
 * @returns {Array<{at: number[], block: string}>}
 * @example fallingBlocks({x: 10, z: 20, h: 40, trunk: 5, dir: [1, 0], log: "oak_log", leaves: "oak_leaves"}).filter(b => b.block === "oak_log").length // 4 (the stump stays)
 * @example fallingBlocks({x: 10, z: 20, h: 40, trunk: 5, dir: [1, 0], log: "oak_log", leaves: "oak_leaves"}).find(b => b.block === "oak_log").at // [0, 0.5, 0]
 */
export const fallingBlocks = tree => treeBlocks(tree, "full", () => tree.h).filter(([, y]) => y > tree.h + 1).map(([x, y, z, block]) => ({at: [x - tree.x, y - tree.h - 1.5, z - tree.z], block}));

/**
 * Pure function. Where the falling tree's hinge is, how it is turned and where its body sits in the hinge's frame, `k` (0..1) of the way through the fall. The hinge sits on the stump's top edge on
 * the fall side and sinks a block as the trunk comes to lie: the trunk is half a block off the hinge (the body offset turns with it), so it ends level with the lying logs.
 * @param {{x: number, z: number, h: number, dir: number[]}} tree @param {number} k
 * @returns {{hinge: number[], turn: THREE.Quaternion, body: number[]}}
 * @example fallPose({x: 0, z: 0, h: 40, dir: [1, 0]}, 0).hinge // [1, 42, 0.5]
 */
export function fallPose(tree, k) {
  const [dx, dz] = tree.dir, a = fallAngle(k);
  return {hinge: [tree.x + 0.5 + dx * 0.5, tree.h + 2 - Math.sin(a), tree.z + 0.5 + dz * 0.5], turn: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(dz, 0, -dx), a), body: [-dx * 0.5, 0, -dz * 0.5]};
}

/**
 * Pure function. The world position of the middle of one block of a falling tree, `k` of the way through the fall.
 * @param {{x: number, z: number, h: number, dir: number[]}} tree @param {number[]} at - fallingBlocks position @param {number} k @returns {number[]} [x, y, z]
 * @example fallenAt({x: 0, z: 0, h: 40, dir: [1, 0]}, [0, 0.5, 0], 1).map(v => +v.toFixed(3)) // [1.5, 41.5, 0.5] (the first log lies on the cell after the stump)
 */
export function fallenAt(tree, at, k) {
  const {hinge, turn, body} = fallPose(tree, k), v = new THREE.Vector3(at[0] + body[0], at[1] + body[1], at[2] + body[2]).applyQuaternion(turn);
  return [hinge[0] + v.x, hinge[1] + v.y, hinge[2] + v.z];
}

export class WorkFx {
  /** @param {object} g - the game (renderer.scene, renderer.crackTextures) */
  constructor(g) {
    this.g = g; this.group = null; this.cracks = new Map(); this.falls = new Map();
    this.material = new THREE.MeshBasicMaterial({vertexColors: true});
  }

  /** Command. The scene group, made on first use. */
  scene() { if (!this.group) { this.group = new THREE.Group(); this.g.renderer.scene.add(this.group); } return this.group; }

  /** Command. Shows crack stage `stage` (0..CRACK_STAGES-1) on the block at (x, y, z), or removes it when stage < 0. @param {string} key - what is being cut @param {number[]} at - [x, y, z] block cell @param {number} stage */
  crack(key, at, stage) {
    let mesh = this.cracks.get(key);
    if (stage < 0) { if (mesh) mesh.visible = false; return; }
    if (!mesh) {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(1 + 2 * CRACK_PAD, 1 + 2 * CRACK_PAD, 1 + 2 * CRACK_PAD), new THREE.MeshBasicMaterial({map: this.g.renderer.crackTextures[0], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2}));
      mesh.renderOrder = 4; this.scene().add(mesh); this.cracks.set(key, mesh);
    }
    mesh.position.set(at[0] + 0.5, at[1] + 0.5, at[2] + 0.5);
    mesh.material.map = this.g.renderer.crackTextures[Math.min(CRACK_STAGES - 1, stage)];
    mesh.visible = true;
  }

  /**
   * Command. Draws one tree tipping over, `k` (0..1) of the way through its fall, from the textured blocks it is made of (item models: the same faces the world draws). Made on the first call for the key; removed with `endFall`.
   * @param {string} key @param {{x: number, z: number, h: number, trunk: number, dir: number[], log: string, leaves: string}} tree @param {number} k @param {number} light - 0..1 brightness
   */
  fall(key, tree, k, light) {
    let f = this.falls.get(key);
    if (!f) {
      f = {hinge: new THREE.Group(), body: new THREE.Group(), materials: new Map()};
      for (const {at, block} of fallingBlocks(tree)) {
        if (!f.materials.has(block)) { const model = itemModel(this.g.renderer.tileData, ITEM[blocks[ID[block]].item]); f.materials.set(block, {model, material: itemMaterial(model)}); }
        const {model, material} = f.materials.get(block), mesh = new THREE.Mesh(model.geometry, material);
        mesh.position.set(...at); f.body.add(mesh);
      }
      f.hinge.add(f.body); this.scene().add(f.hinge); this.falls.set(key, f);
    }
    for (const {material} of f.materials.values()) material.color.setScalar(light);
    const pose = fallPose(tree, k);
    f.hinge.position.set(...pose.hinge); f.hinge.quaternion.copy(pose.turn); f.body.position.set(...pose.body);
  }

  /** Command. Removes a tree that has landed. @param {string} key */
  endFall(key) { const f = this.falls.get(key); if (!f) return; this.group.remove(f.hinge); for (const {material} of f.materials.values()) material.dispose(); this.falls.delete(key); }

  /** Command. Removes everything (leaving the world). */
  dispose() { if (this.group) { this.g.renderer.scene.remove(this.group); this.group.clear(); this.group = null; } this.cracks.clear(); this.falls.clear(); }
}
