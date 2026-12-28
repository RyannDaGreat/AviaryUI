/**
 * The look of a cast line: a red and white bobber and the thin line from the rod tip to it, boxes lit like the creatures around them
 * (shaders/mob.js, one cell light for all of it). Built when the first cast is made, freed when the line is pulled in.
 */
import * as THREE from "three";
import {shadedBox} from "../../animals.js";
import {levelMaterial} from "../../shaders/mob.js";

/** The bobber's two halves (width, height in blocks) and its antenna; the colours of both halves and the line. */
const HALF = {width: 0.22, height: 0.12}, ANTENNA = {width: 0.04, height: 0.18};
const RED = "#ce3c34", WHITE = "#f4f0e6", LINE_COLOUR = "#ece6d4";
/** Thickness of the line (blocks). */
const LINE_THICK = 0.014;
/** How high the bobber's middle sits over the water surface: its lower, white half is under the surface. */
export const FLOAT_HEIGHT = 0.06;

export class BobberView {
  /** @param {THREE.Scene} scene - the scene the bobber and its line are added to */
  constructor(scene) {
    this.scene = scene;
    this.lit = levelMaterial();
    this.group = new THREE.Group();
    this.bobber = new THREE.Group();
    this.parts = [];
    this.add(this.bobber, [HALF.width, HALF.height, HALF.width], WHITE, [0, -HALF.height / 2, 0]);
    this.add(this.bobber, [HALF.width, HALF.height, HALF.width], RED, [0, HALF.height / 2, 0]);
    this.add(this.bobber, [ANTENNA.width, ANTENNA.height, ANTENNA.width], WHITE, [0, HALF.height + ANTENNA.height / 2, 0]);
    this.line = this.add(this.group, [LINE_THICK, LINE_THICK, 1], LINE_COLOUR, [0, 0, 0]);
    this.group.add(this.bobber);
    scene.add(this.group);
  }

  /** Command. A box mesh on a parent at an offset; remembered so `dispose` frees it. */
  add(parent, size, colour, offset) {
    const mesh = new THREE.Mesh(shadedBox(size, colour, false), this.lit);
    mesh.position.set(...offset);
    parent.add(mesh);
    this.parts.push(mesh);
    return mesh;
  }

  /**
   * Command. Puts the bobber at a point and stretches the line from the rod tip to it.
   *
   * @param {number[]} tip - [x, y, z] where the line leaves the rod
   * @param {number[]} at - [x, y, z] the middle of the bobber
   * @param {{sky: number, block: number}} light - light of the bobber's cell, 0 to 1 each
   */
  show(tip, at, light) {
    this.bobber.position.set(...at);
    const line = this.line, length = Math.hypot(at[0] - tip[0], at[1] - tip[1], at[2] - tip[2]);
    line.position.set((tip[0] + at[0]) / 2, (tip[1] + at[1]) / 2, (tip[2] + at[2]) / 2);
    line.scale.set(1, 1, length);
    line.lookAt(...at);
    this.lit.uniforms.uCell.value.set(light.sky, light.block, 0);
  }

  /** Command. Takes everything out of the scene and frees the geometry and the material. */
  dispose() {
    this.scene.remove(this.group);
    for (const mesh of this.parts) mesh.geometry.dispose();
    this.lit.dispose();
  }
}
