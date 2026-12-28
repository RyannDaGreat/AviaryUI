/**
 * A Bowling Ball Rack block while it is near the player: the ball that rests on its shelf (alley.js `ballAt` says which). The ball is not part of the block model, because a
 * block is made of boxes and a ball is round; this draws it, and a right click on the block takes it (leisure/alleyhand.js). It has no game and no clock.
 */
import * as THREE from "three";
import {ballGeometry, holesGeometry} from "./alleymeshes.js";
import {BALLS, BALL_R, ballAt} from "./alley.js";
import {FACING_STEP} from "../blocks.js";

/** Blocks up from the block's floor to the top of the shelf (the shelf is 2 sixteenths thick). */
const SHELF_TOP = 4 / 16;
/** One shared ball, its holes, and the holes' material, made on first use and kept (a rack is a few meshes). */
let shared = null;
/** Command. The geometries and the holes' material, made once. */
const parts = () => shared ??= {sphere: ballGeometry(), holes: holesGeometry(), holeMaterial: new THREE.MeshBasicMaterial({vertexColors: true})};

export class RackSite {
  /** @param {object} leisure @param {{x: number, y: number, z: number, facing: number}} anchor */
  constructor(leisure, anchor) {
    this.L = leisure; this.g = leisure.g; this.kind = "rack"; this.anchor = anchor; this.seated = false;
    this.ball = ballAt(anchor.x, anchor.y, anchor.z);
    const {sphere, holes, holeMaterial} = parts();
    this.group = new THREE.Group();
    const body = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({vertexColors: true, color: BALLS[this.ball].colour, side: THREE.DoubleSide})), spin = new THREE.Mesh(holes, holeMaterial);
    const [fx, fz] = FACING_STEP[anchor.facing];
    spin.rotation.set(Math.PI / 2, Math.atan2(fx, fz), 0); // the finger holes face the front of the rack
    this.group.add(body, spin);
    this.group.position.set(anchor.x + 0.5, anchor.y + SHELF_TOP + BALL_R, anchor.z + 0.5);
    this.g.renderer.scene.add(this.group);
  }

  /** Command. Nothing to look at again. */
  refresh() {}

  /** Query. Whether a block cell is this rack. */
  owns(x, y, z) { return x === this.anchor.x && y === this.anchor.y && z === this.anchor.z; }

  /** Command. A rack has no clock. */
  update() {}

  /** Command. Frees the meshes (the shared geometries stay). */
  dispose() {
    this.g.renderer.scene.remove(this.group);
    this.group.children[0].material.dispose();
  }
}
