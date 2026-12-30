/**
 * Felling at run time: the cut tree is taken out of the world, drawn tipping over its hinge, and on landing its logs and leaves become what they always become when a block breaks
 * (dropBlock: a log is a log item, leaves give a seedling, stick or sapling now and then), lying on the ground as real items. The rules are in felling.js (pure).
 * Players and villagers call the same `cut`; nothing here knows who cut. Every timing here is invented and not approved by owner.
 *
 * What happens when the tree meets something: it stops there (tipLimit) and comes apart where it stopped. It never breaks a block of the world and it hurts nobody.
 * Online, the blocks that went are an ordinary block edit for everybody; the tipping picture is drawn only on the machine of the one who cut.
 */
import * as THREE from "three";
import {blocks} from "../blocks.js";
import {ITEM} from "../items.js";
import {itemModel, itemMaterial} from "../itemmesh.js";
import {throwChips} from "../effects/chips.js";
import {rulesOf, severedTree, fallDir, hingeOf, tipLimit, tipAngle, tipSeconds, rotateAbout, settleLift, liftToFree} from "./felling.js";

/** One leaf block in this many throws a puff of chips when the tree lands (a crown has hundreds of leaves; a puff for each would be a storm). Not approved by owner. */
const PUFF_EVERY = 4;
/** Chips thrown by a puff, and their speed (blocks per second). Not approved by owner. */
const PUFF_CHIPS = 6, PUFF_SPEED = 2.5;
/** Volume of the landing's leaf sound. Not approved by owner. */
const LEAF_SOUND_VOLUME = 0.8;

/** Pure function. The mean of cell centres: where a sound of a tree is heard from. @param {number[][]} cells @returns {number[]} [x, y, z] @example middleOf([[0, 0, 0], [2, 2, 2]]) // [1.5, 1.5, 1.5] */
const middleOf = cells => [0, 1, 2].map(a => cells.reduce((s, c) => s + c[a] + 0.5, 0) / cells.length);

export class Felling {
  /** @param {object} g - the game: world, sim, renderer (scene, tileData, origin), sound, dropBlock, particles, player */
  constructor(g) {
    this.g = g; this.rules = rulesOf(blocks); this.trees = [];
    this.group = new THREE.Group(); g.renderer.scene.add(this.group);
    this.matrix = new THREE.Matrix4(); this.scale = new THREE.Vector3(1, 1, 1); this.quat = new THREE.Quaternion(); this.place = new THREE.Vector3();
  }

  /** Query. The block id at a cell, -1 when it is not loaded. */
  get(x, y, z) { return this.g.world.getBlock(x, y, z); }

  /** Query. Whether a cell stops a falling log: a solid block that is not a leaf. */
  stops(x, y, z) {
    const id = this.get(x, y, z);
    return id > 0 && blocks[id].solid !== false && !blocks[id].liquid && !this.rules.isLeaf(id);
  }

  /**
   * Command. A log was cut at (x, y, z) (the block is already gone). If that severs a tree, takes the tree out of the world and starts it tipping, away from where the cutter stands.
   *
   * @param {number} x @param {number} y @param {number} z - the cell cut
   * @param {number[]} from - [x, z] where the cutter stands
   * @param {{drops?: boolean}} [options] - drops: whether the pieces become items when they land (default: only when the player plays survival; a villager cutting passes true, so a tree cut in a creative world still gives wood)
   * @returns {{why: string}|{logs: number, leaves: number, seconds: number}} why nothing came down, or what is coming down and the seconds it takes
   */
  cut(x, y, z, from, {drops = this.g.player.mode === "survival"} = {}) {
    const tree = severedTree((a, b, c) => this.get(a, b, c), [x, y, z], this.rules);
    if (tree.why) return tree;
    const dir = fallDir([x, y, z], from), hinge = hingeOf([x, y, z], dir), cells = [...tree.logs, ...tree.leaves];
    const pieces = cells.map(([a, b, c]) => ({cell: [a, b, c], id: this.get(a, b, c)}));
    for (const {cell} of pieces) this.g.sim.set(cell[0], cell[1], cell[2], 0); // first: the tree must not stop itself
    const {angle, hit} = tipLimit(tree.logs, hinge, dir, (a, b, c) => this.stops(a, b, c));
    const height = Math.max(...tree.logs.map(p => p[1] + 1 - hinge[1]));
    const seconds = tipSeconds(height, angle), t = {pieces, dir, hinge, height, angle, hit, seconds, age: 0, drops, meshes: this.meshesOf(pieces)};
    this.trees.push(t);
    const mid = middleOf(tree.logs);
    this.g.sound("break_wood", ...mid); // the crack at the cut
    this.g.sound("town_tree_fall", ...mid, {volume: 1, land: seconds}); // the recorded creak and crash, timed to the trunk landing
    return {logs: tree.logs.length, leaves: tree.leaves.length, seconds};
  }

  /** Command (allocates). One instanced mesh per block kind of the tree, made from the textured block models. @returns {Array<{mesh: THREE.InstancedMesh, pieces: object[]}>} */
  meshesOf(pieces) {
    const byId = new Map();
    for (const p of pieces) { if (!byId.has(p.id)) byId.set(p.id, []); byId.get(p.id).push(p); }
    const out = [];
    for (const [id, list] of byId) {
      const item = ITEM[blocks[id].item];
      if (item === undefined) continue;
      const model = itemModel(this.g.renderer.tileData, item), mesh = new THREE.InstancedMesh(model.geometry, itemMaterial(model), list.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; // the instances move far from the model's bounds
      this.group.add(mesh); out.push({mesh, pieces: list});
    }
    return out;
  }

  /** Command. Moves every tipping tree, and lands those that are done. @param {number} dt - seconds */
  update(dt) {
    for (const t of [...this.trees]) {
      t.age += dt;
      this.draw(t);
      if (t.age >= t.seconds) this.land(t);
    }
  }

  /** Command. Writes the places of a tree's blocks at its current angle. */
  draw(t) {
    const angle = tipAngle(t.age, t.height, t.angle), lift = settleLift(t.age), o = this.g.renderer.origin, [dx, dz] = t.dir;
    this.quat.setFromAxisAngle(new THREE.Vector3(dz, 0, -dx), angle);
    for (const {mesh, pieces} of t.meshes) {
      pieces.forEach((p, i) => {
        const q = rotateAbout([p.cell[0] + 0.5, p.cell[1] + 0.5, p.cell[2] + 0.5], t.hinge, t.dir, angle);
        mesh.setMatrixAt(i, this.matrix.compose(this.place.set(q[0] - o[0], q[1] + lift - o[1], q[2] - o[2]), this.quat, this.scale));
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Command. The tree has come down: its meshes go, every block becomes the drops of a broken block where it lies (in survival), with the thud of the trunk and a puff of leaves. */
  land(t) {
    this.trees.splice(this.trees.indexOf(t), 1);
    for (const {mesh} of t.meshes) { this.group.remove(mesh); mesh.material.dispose(); mesh.dispose(); }
    const g = this.g, blocked = (x, y, z) => this.stops(x, y, z);
    let leafCount = 0;
    for (const {cell, id} of t.pieces) {
      const q = rotateAbout([cell[0] + 0.5, cell[1] + 0.5, cell[2] + 0.5], t.hinge, t.dir, t.angle);
      const at = liftToFree(blocked, [Math.floor(q[0]), Math.max(Math.floor(q[1]), t.hinge[1]), Math.floor(q[2])]); // never below the top of the stump: a crown that tipped past the ground's plane would put its leaves underground
      if (t.drops) g.dropBlock(at[0], at[1], at[2], id, true);
      if (this.rules.isLeaf(id) && leafCount++ % PUFF_EVERY === 0) throwChips(g.particles, at[0], at[1], at[2], [0.3, 0.6, 0.25], "leaves", PUFF_CHIPS, PUFF_SPEED);
    }
    const logs = t.pieces.filter(p => this.rules.isLog(p.id)).map(p => p.cell);
    if (leafCount) g.sound("break_leaves", ...middleOf(t.pieces.map(p => p.cell)), {volume: LEAF_SOUND_VOLUME});
    if (logs.length) g.sound("break_wood", ...middleOf(logs));
  }

  /** Command. Lands every tree still tipping at once (the world is leaving: nothing is lost). */
  flush() { for (const t of [...this.trees]) this.land(t); }

  /** Command. Ends the felling system with the world: lands what is falling and removes the scene group. */
  dispose() { this.flush(); this.g.renderer.scene.remove(this.group); }
}
