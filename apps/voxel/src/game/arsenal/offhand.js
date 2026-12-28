/**
 * The off hand of a reload: the left arm that comes up from below the view to pull a magazine, feed a shell, work a bolt or push a round
 * into a tube, holding the round, shell or cell it brings (the gun model's `carry` shape). It lives in the gun's own space (hand.js pivot),
 * so it follows the gun as the reload pose tips and turns it. Positions come from arsenal/rig.js frames (grid units of the gun model).
 */
import * as THREE from "three";
import {buildBoxes} from "./gunsmith.js";

/** Grid units per side of an item. */
const GRID = 16;
/** Where the arm comes from: a shoulder below, behind and left of the gun (grid units). */
const SHOULDER = [-6, 34, -16];
/** Arm width and length, and the mitten at its end (blocks). */
const ARM_WIDTH = 0.075, ARM_LENGTH = 0.7, MITTEN = 0.095;
/** Skin colour of the bare arm (linear rgb), and the share of the arm (from the mitten) left bare when a chest piece adds a sleeve. */
const SKIN = [0.93, 0.74, 0.58], BARE_SHARE = 0.22;

/** Pure function. A grid point in the gun's space (blocks), the grip (share of the grid) at the origin. @example toLocal([8, 8, 4], 0.5, [0.25, 0.5]) // [0.125, 0, 0.125] */
export const toLocal = (p, size, grip) => [(p[0] / GRID - grip[0]) * size, (grip[1] - p[1] / GRID) * size, p[2] / GRID * size];

/** Command (allocates). A box from z = 0 to z = length, coloured `rgb`, its sides darker. */
function armBox(width, length, rgb) {
  const g = new THREE.BoxGeometry(width, width, length), colors = [], shade = [0.8, 0.8, 1, 0.55, 0.9, 0.7];
  for (let face = 0; face < 6; face++) for (let v = 0; v < 4; v++) colors.push(rgb[0] * shade[face], rgb[1] * shade[face], rgb[2] * shade[face]);
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.translate(0, 0, length / 2);
  return g;
}

export class OffHand {
  /** @param {THREE.Object3D} parent - the hand's pivot (the gun's space) */
  constructor(parent) {
    this.group = new THREE.Group(); this.group.visible = false;
    this.arm = new THREE.Group(); this.group.add(this.arm);
    this.mat = new THREE.MeshBasicMaterial({vertexColors: true});
    this.carry = null; this.carryOf = null; this.carrySize = 0; this.sleeveKey = null;
    this.tints = [{mat: this.mat, shade: 1}];
    parent.add(this.group);
  }

  /** Command. Rebuilds the arm when the sleeve colour changed (null: bare). */
  dress(sleeve) {
    const key = sleeve?.c1 ?? "";
    if (key === this.sleeveKey) return;
    this.sleeveKey = key;
    for (const c of [...this.arm.children]) { c.geometry.dispose(); this.arm.remove(c); }
    this.arm.add(new THREE.Mesh(armBox(MITTEN, MITTEN, SKIN), this.mat));
    const bare = sleeve ? ARM_LENGTH * BARE_SHARE : ARM_LENGTH, sleeveRgb = sleeve ? new THREE.Color(sleeve.c1) : null;
    this.arm.add(new THREE.Mesh(armBox(ARM_WIDTH, bare, SKIN), this.mat));
    if (sleeveRgb) { const m = new THREE.Mesh(armBox(ARM_WIDTH * 1.2, ARM_LENGTH - bare, [sleeveRgb.r, sleeveRgb.g, sleeveRgb.b]), this.mat); m.position.z = bare; this.arm.add(m); }
  }

  /**
   * Command. Places the arm for one rig frame (hidden when the frame has no fingertip), with the carried shape when the frame carries.
   * @param {{tip: number[]|null, carry: boolean, carryTurn?: number}|null} frame - arsenal/rig.js rigFrame
   * @param {object} model - the gun model (its `carry` shape)
   * @param {{size: number, grip: number[]}} pose - the hold pose the gun was built with
   * @param {{c1: string}|null} sleeve - worn chest piece colours
   */
  show(frame, model, pose, sleeve) {
    this.group.visible = !!frame?.tip;
    if (!frame?.tip) return;
    this.dress(sleeve);
    const at = toLocal(frame.tip, pose.size, pose.grip), shoulder = toLocal(SHOULDER, pose.size, pose.grip);
    this.group.position.set(...at);
    const dir = new THREE.Vector3(shoulder[0] - at[0], shoulder[1] - at[1], shoulder[2] - at[2]).normalize();
    this.arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    if (model.carry !== this.carryOf || pose.size !== this.carrySize) {  // another gun: its own round, shell or cell
      if (this.carry) { this.group.remove(this.carry.obj); this.carry.obj.geometry.dispose(); this.tints.pop(); }
      this.carry = model.carry ? buildBoxes(model.carry, pose.size, [0, 0]) : null;
      if (this.carry) { this.group.add(this.carry.obj); this.tints.push(this.carry.tints[0]); }
      this.carryOf = model.carry; this.carrySize = pose.size;
    }
    if (this.carry) { this.carry.obj.visible = frame.carry; this.carry.obj.rotation.z = (frame.carryTurn ?? 0) * Math.PI / 180; }
  }
}
