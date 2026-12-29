/**
 * What the work looks like in the world, drawn while someone watches: the crack stages on the block being cut (the game's own crack textures), and the tree that tips over after the
 * last stroke (a trunk and a crown of boxes, turning about its stump). Meshes are made when first needed; a world where nobody fells anything draws nothing.
 * Every timing and shape here is invented and not approved by owner.
 *
 * Glossary: hinge = the line on the stump's top edge the tree turns about; tip = the fall from upright to lying (FALL_SECONDS, slow at first, fast at the end).
 */
import * as THREE from "three";
import {boxGroup} from "../../occupations/gear.js";
import {CRACK_STAGES} from "../../textures/cracks.js";

/** Seconds a felled tree takes to go from upright to lying (a creak, then the crash). */
export const FALL_SECONDS = 3;
/** The fall's angle (0..1 of a quarter turn) is the share of the time raised to this power: a slow start, then it gathers speed. */
export const FALL_EASE = 2.4;
/** Colours of the falling tree's parts (as the blocks: oak bark and leaves). */
export const TREE_HEX = {log: "#7a5028", leaves: "#4f8a3a", pine: "#2f6a4a", acacia: "#7a9a3a"};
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
 * Pure function. The boxes of a falling tree in its own frame (origin = the hinge, +y up the trunk): the trunk above the stump and the crown, as gear.js boxes {size, at, hex}.
 * @param {number} trunk - logs in the trunk (the lowest is the stump that stays) @param {string} leafHex @returns {Array<{size: number[], at: number[], hex: string}>}
 * @example fallingBoxes(4, "#4f8a3a").length // 4
 */
export function fallingBoxes(trunk, leafHex) {
  const len = trunk - 1, top = trunk - 1.5; // from the stump top (the hinge) to the crown middle: the crown ball is centred on the top log (block centre = trunk + 0.5 over the ground, the hinge is 2 over it)
  return [{size: [1, len, 1], at: [0, len / 2, 0], hex: TREE_HEX.log}, {size: [3, 1, 3], at: [0, top - 2, 0], hex: leafHex}, {size: [5, 3, 5], at: [0, top, 0], hex: leafHex}, {size: [3, 1, 3], at: [0, top + 2, 0], hex: leafHex}];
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
   * Command. Draws one tree tipping over, `k` (0..1) of the way through its fall. Made on the first call for the key; removed with `endFall`.
   * @param {string} key @param {{x: number, z: number, h: number, trunk: number, dir: number[]}} tree @param {number} k @param {number} light - 0..1 brightness @param {string} leafHex
   */
  fall(key, tree, k, light, leafHex) {
    let f = this.falls.get(key);
    if (!f) {
      f = {hinge: new THREE.Group(), body: boxGroup(fallingBoxes(tree.trunk, leafHex), this.material)};
      f.hinge.add(f.body); this.scene().add(f.hinge); this.falls.set(key, f);
    }
    const [dx, dz] = tree.dir, a = fallAngle(k);
    this.material.color.setScalar(light);
    f.hinge.position.set(tree.x + 0.5 + dx * 0.5, tree.h + 2 - Math.sin(a) * 1, tree.z + 0.5 + dz * 0.5); // the hinge sits on the stump's top edge on the fall side and sinks a block as the trunk comes to lie
    f.hinge.quaternion.setFromAxisAngle(new THREE.Vector3(dz, 0, -dx), a);
    f.body.position.set(-dx * 0.5, 0, -dz * 0.5); // upright, the trunk stands over the stump's middle
  }

  /** Command. Removes a tree that has landed. @param {string} key */
  endFall(key) { const f = this.falls.get(key); if (!f) return; this.group.remove(f.hinge); this.falls.delete(key); }

  /** Command. Removes everything (leaving the world). */
  dispose() { if (this.group) { this.g.renderer.scene.remove(this.group); this.group.clear(); this.group = null; } this.cracks.clear(); this.falls.clear(); }
}
