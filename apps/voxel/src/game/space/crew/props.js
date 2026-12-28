/**
 * The drawn props of a landing: the cargo stack at the foot of the ramp, the working site (a market stall, an ore pile or a sample table, by the
 * reason of the trip) where the crew puts its crates down, and the markers they plant (a flag, a survey probe). They are drawn only (no blocks) and
 * live for one visit: they are made when the first astronaut steps out and removed when the engines start. All positions are in the ship's frame
 * (errands.js SPOTS), under one group that sits on the pad and turns with the ship.
 */
import * as THREE from "three";
import {quatFromYaw} from "../../assembly/math.js";
import {boxGroup} from "./look.js";
import {SPOTS} from "./errands.js";

/** Crates of the cargo stack, as [x, y, z, size] in the stack's own frame; a fetch hides the last one. */
const STACK = [[0, 0.4, 0, 0.8], [0.9, 0.4, 0.1, 0.8], [0.4, 1.2, 0.05, 0.8], [-0.9, 0.4, -0.1, 0.8]];
/** Slots on a site where goods are laid, [x, y, z] in the site's frame, and the size of one lot. */
const SLOTS = [[-0.55, 1, -0.1], [0, 1, -0.1], [0.55, 1, -0.1], [-0.3, 1.3, -0.1], [0.3, 1.3, -0.1], [0, 1.6, -0.1]], LOT = 0.42;
/** The sites by reason: a stall for trade and tourism, a pile for mining, a table for research. Each is a list of boxes in the site's frame (facing +x, toward the ship). */
const SITES = {
  trade: [{size: [0.9, 0.9, 2.2], at: [0, 0.45, 0], hex: "#8a6a3a"}, {size: [1.2, 0.12, 2.5], at: [0.05, 2.1, 0], hex: "#d84a3a"}, {size: [0.08, 2.1, 0.08], at: [0.5, 1.05, -1.1], hex: "#6a5030"}, {size: [0.08, 2.1, 0.08], at: [0.5, 1.05, 1.1], hex: "#6a5030"}],
  mining: [{size: [1.8, 0.18, 2.2], at: [0, 0.09, 0], hex: "#6a5030"}],
  research: [{size: [1.0, 0.08, 2.0], at: [0, 0.85, 0], hex: "#c8c8d0"}, {size: [0.08, 0.85, 0.08], at: [0.4, 0.42, -0.9], hex: "#4a4e58"}, {size: [0.08, 0.85, 0.08], at: [0.4, 0.42, 0.9], hex: "#4a4e58"}, {size: [0.08, 0.85, 0.08], at: [-0.4, 0.42, -0.9], hex: "#4a4e58"}, {size: [0.08, 0.85, 0.08], at: [-0.4, 0.42, 0.9], hex: "#4a4e58"}],
};
SITES.tourism = SITES.trade;
/** A planted marker: a flag (pole and cloth) or a survey probe (a stake with a lit head), as boxes with the colour of the planter's trim. */
const MARKERS = {
  flag: hex => [{size: [0.06, 1.6, 0.06], at: [0, 0.8, 0], hex: "#c8c8d0"}, {size: [0.7, 0.4, 0.04], at: [0.38, 1.4, 0], hex}],
  probe: hex => [{size: [0.05, 0.8, 0.05], at: [0, 0.4, 0], hex: "#4a4e58"}, {size: [0.16, 0.16, 0.16], at: [0, 0.88, 0], hex}],
};

export class Props {
  /**
   * @param {object} g - the game (renderer.scene)
   * @param {{x: number, y: number, z: number}} base - world point of the ship's local origin (the pad's middle, on the ground)
   * @param {number} heading - the ship's yaw
   * @param {string} reason - key of SITES
   */
  constructor(g, base, heading, reason) {
    this.scene = g.renderer.scene; this.material = new THREE.MeshBasicMaterial({vertexColors: true});
    this.root = new THREE.Group();
    this.root.position.set(base.x, base.y, base.z); this.root.quaternion.set(...quatFromYaw(heading));
    this.site = boxGroup(SITES[reason], this.material);
    this.site.position.set(SPOTS.site.at[0], 0, SPOTS.site.at[1]);
    this.lots = 0; this.crates = [];
    this.stack = new THREE.Group(); this.stack.position.set(SPOTS.cargo.at[0], 0, SPOTS.cargo.at[1]);
    this.root.add(this.site, this.stack);
    this.markers = [];
    this.scene.add(this.root);
  }

  /** Command. Fills the cargo stack with crates of the given colours (one per crate shown; the rest of STACK is left out). @param {string[]} colours */
  load(colours) {
    for (const [i, c] of colours.slice(0, STACK.length).entries()) {
      const [x, y, z, size] = STACK[i], crate = boxGroup([{size: [size, size, size], at: [0, 0, 0], hex: c}, {size: [size + 0.02, 0.08, size + 0.02], at: [0, size * 0.3, 0], hex: "#7a5a34"}], this.material);
      crate.position.set(x, y, z); crate.rotation.y = i * 0.3; this.stack.add(crate); this.crates.push(crate);
    }
  }

  /** Command. A crate leaves the stack (an astronaut lifted it). */
  takeCrate() { this.crates.pop()?.removeFromParent(); }

  /** Command. One lot of goods lies on the site (up to the slots it has: more are put on the top one). @param {string} hex */
  addLot(hex) {
    const [x, y, z] = SLOTS[Math.min(this.lots++, SLOTS.length - 1)], lot = boxGroup([{size: [LOT, LOT, LOT], at: [0, 0, 0], hex}], this.material);
    lot.position.set(x, y, z); this.site.add(lot);
  }

  /** Command. Plants a marker at a ship-local spot. @param {"flag"|"probe"} kind @param {number[]} at - [x, z] @param {string} hex - cloth or lamp colour */
  plant(kind, at, hex) {
    const m = boxGroup(MARKERS[kind](hex), this.material);
    m.position.set(at[0], 0, at[1]); this.root.add(m); this.markers.push(m);
  }

  /** Command. Sets the brightness from the daylight (0..1). @param {number} light */
  light(light) { this.material.color.setScalar(light); }

  /** Command. Removes everything (the geometries are shared). */
  dispose() { this.scene.remove(this.root); this.material.dispose(); }
}
