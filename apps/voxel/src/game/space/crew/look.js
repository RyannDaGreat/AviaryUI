/**
 * The astronaut look, put on the ordinary gnome model (mobs.js): a glass helmet in place of the hat (the gnome is spawned bare headed), a white suit over the legs, a back pack, a
 * chest stripe and shoulder patches in the rank's trim colour, and by rank a money sack (tycoon). It adds boxes to the model's own parts, so
 * the skeleton and its walk stay the gnome's. The things a gnome carries (a crate, a jar, a scanner, a flag) hang on the body or the hand
 * and are switched with `carry`. A pet (captains and tycoons) is a small drawn creature that trails its gnome.
 *
 * Drawn unlit like the other drawn things (occupations/gear.js, space/traffic.js): the colour is scaled by the daylight each frame.
 */
import * as THREE from "three";
import {shadedBox} from "../../animals.js";

/** The gnome that is dressed is spawned with `{hat: NO_HAT}` (visit.js): a designer person's hat is baked into its head mesh, so it cannot be hidden under the helmet. */
export const NO_HAT = "none";
/** Glass of the helmet: colour and how see-through. */
const GLASS = {color: "#bfe8ff", opacity: 0.3};
/** Where the carried things hang. The crate rides in front of the body with both arms forward; the rest on the end of the right arm (the gnome arm is 0.4 long). */
const FRONT = [0, 0.18, -0.3], HAND = [0, -0.34, -0.02];
/** Box lists are {size: [w, h, d], at: [x, y, z], hex} in blocks, in the frame of the part they hang on. */
const PACK = [{size: [0.34, 0.36, 0.14], at: [0, 0.24, 0.23], hex: "#d6d6dc"}, {size: [0.09, 0.3, 0.09], at: [-0.1, 0.24, 0.34], hex: "#ff9a3a"}, {size: [0.09, 0.3, 0.09], at: [0.1, 0.24, 0.34], hex: "#ff9a3a"}];
const SACK = [{size: [0.22, 0.2, 0.2], at: [-0.34, 0.02, 0.1], hex: "#d8b030"}, {size: [0.1, 0.06, 0.1], at: [-0.34, 0.15, 0.1], hex: "#a88820"}];

/** Pure function. The boxes of a suit by part name, for a suit colour and a trim colour. @example suitBoxes({suit: "#fff", trim: "#f80"}).head.length // 3 */
export const suitBoxes = ({suit, trim}) => ({
  head: [{size: [0.5, 0.08, 0.46], at: [0, 0.02, 0], hex: trim}, {size: [0.03, 0.22, 0.03], at: [0.17, 0.5, 0], hex: "#c8c8d0"}, {size: [0.07, 0.07, 0.07], at: [0.17, 0.64, 0], hex: trim}],
  body: [...PACK, {size: [0.3, 0.07, 0.02], at: [0, 0.3, -0.17], hex: trim}],
  armL: [{size: [0.18, 0.1, 0.2], at: [0, -0.02, 0], hex: trim}],
  armR: [{size: [0.18, 0.1, 0.2], at: [0, -0.02, 0], hex: trim}],
  legL: [{size: [0.23, 0.3, 0.25], at: [0, -0.13, 0], hex: suit}],
  legR: [{size: [0.23, 0.3, 0.25], at: [0, -0.13, 0], hex: suit}],
});

/** Things carried, as box lists, by kind. A crate takes the colour of its goods. */
const CARRY = {
  crate: hex => [{size: [0.36, 0.3, 0.3], at: [0, 0, 0], hex}, {size: [0.38, 0.06, 0.32], at: [0, 0.05, 0], hex: "#7a5a34"}],
  jar: () => [{size: [0.13, 0.2, 0.13], at: [0, -0.04, 0], hex: "#9fe0b0"}, {size: [0.15, 0.04, 0.15], at: [0, 0.08, 0], hex: "#6a6e78"}],
  scanner: () => [{size: [0.07, 0.24, 0.07], at: [0, -0.04, 0], hex: "#4a4e58"}, {size: [0.16, 0.05, 0.12], at: [0, 0.1, 0], hex: "#48d8e8"}],
  flag: hex => [{size: [0.04, 1.2, 0.04], at: [0, 0.4, 0], hex: "#c8c8d0"}, {size: [0.46, 0.28, 0.03], at: [0.25, 0.86, 0], hex}],
};
/** Which carried things hang in front of the body and which in the hand. */
const IN_FRONT = new Set(["crate"]);

/** Box geometries are shared (never disposed): one per size and colour. */
const GEOMETRY = new Map();
/** Query. The geometry of a box (cached). @param {{size: number[], hex: string}} b @returns {THREE.BufferGeometry} */
function boxGeometry(b) {
  const key = `${b.size.join(",")}|${b.hex}`;
  let g = GEOMETRY.get(key);
  if (!g) { g = shadedBox(b.size, b.hex, true); g.userData.shared = true; GEOMETRY.set(key, g); }
  return g;
}

/** Command (allocates meshes). A group of the meshes of a box list. @param {object[]} boxes @param {THREE.Material} material @returns {THREE.Group} */
export function boxGroup(boxes, material) {
  const group = new THREE.Group();
  for (const b of boxes) { const mesh = new THREE.Mesh(boxGeometry(b), material); mesh.position.set(...b.at); group.add(mesh); }
  return group;
}

/**
 * Command (allocates materials and meshes). Dresses a gnome model as an astronaut. Safe to call once per model.
 *
 * @param {{parts: Record<string, THREE.Object3D>}} model - a mobs.js gnome model
 * @param {{suit: string, trim: string, tycoon?: boolean}} look - a wealth.js rank row
 */
export function dress(model, look) {
  const suit = rig(model);
  const glass = model.glass = new THREE.MeshBasicMaterial({color: GLASS.color, transparent: true, opacity: GLASS.opacity, depthWrite: false});
  for (const [part, boxes] of Object.entries(suitBoxes(look))) model.parts[part].add(boxGroup(boxes, suit));
  if (look.tycoon) model.parts.body.add(boxGroup(SACK, suit));
  const dome = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.5, 0.56), glass);
  dome.position.set(0, 0.2, -0.03);
  model.parts.head.add(dome);
}

/**
 * Command (allocates a material and two groups). Gives a gnome model somewhere to carry things (a crate in front, a thing in the hand) and the
 * unlit material they are drawn with. `dress` calls it; a townsperson back from a trip uses it alone, to hold its souvenir.
 *
 * @param {{parts: Record<string, THREE.Object3D>}} model - a mobs.js gnome model
 * @returns {THREE.MeshBasicMaterial} the material
 */
export function rig(model) {
  const suit = model.suit = new THREE.MeshBasicMaterial({vertexColors: true}), front = new THREE.Group(), hand = new THREE.Group();
  front.position.set(...FRONT); hand.position.set(...HAND);
  model.parts.body.add(front); model.parts.armR.add(hand);
  model.carryFront = front; model.carryHand = hand; model.carrying = null;
  return suit;
}

/**
 * Command. Switches what the gnome carries: a kind of CARRY (with the colour of its goods) or null for nothing.
 * @param {{carryFront: THREE.Group, carryHand: THREE.Group, suit: THREE.Material, carrying: string|null}} model @param {string|null} kind @param {string} [hex]
 */
export function carry(model, kind, hex = "#c8884a") {
  const key = kind && `${kind}|${hex}`;
  if (model.carrying === key) return;
  model.carrying = key;
  for (const g of [model.carryFront, model.carryHand]) g.clear();
  if (kind) (IN_FRONT.has(kind) ? model.carryFront : model.carryHand).add(boxGroup(CARRY[kind](hex), model.suit));
}

/** Command. Sets the brightness of the suit from the daylight (0..1). @param {{suit?: THREE.MeshBasicMaterial}} model @param {number} light */
export function lightSuit(model, light) { model.suit?.color.setScalar(light); }

/** Command. Frees the suit's own materials (the geometries are shared). @param {{suit?: THREE.Material, glass?: THREE.Material}} model */
export function undress(model) { model.suit?.dispose(); model.glass?.dispose(); }

/* ---------------- the pet ---------------- */

/** The pet: a small white creature with an orange nose that trails its gnome at a short distance, hopping when the gnome walks. Boxes of its body, in blocks. */
const PET = [
  {size: [0.3, 0.2, 0.44], at: [0, 0.2, 0], hex: "#e8e8ee"}, {size: [0.24, 0.2, 0.2], at: [0, 0.3, -0.28], hex: "#e8e8ee"}, {size: [0.1, 0.08, 0.06], at: [0, 0.28, -0.4], hex: "#ff9a3a"},
  {size: [0.07, 0.12, 0.05], at: [-0.08, 0.46, -0.26], hex: "#c8c8d0"}, {size: [0.07, 0.12, 0.05], at: [0.08, 0.46, -0.26], hex: "#c8c8d0"},
  {size: [0.04, 0.2, 0.04], at: [0, 0.4, 0.22], hex: "#c8c8d0"}, {size: [0.06, 0.06, 0.06], at: [0, 0.52, 0.22], hex: "#48d8e8"},
  {size: [0.08, 0.12, 0.08], at: [-0.1, 0.06, -0.14], hex: "#c8c8d0"}, {size: [0.08, 0.12, 0.08], at: [0.1, 0.06, -0.14], hex: "#c8c8d0"},
  {size: [0.08, 0.12, 0.08], at: [-0.1, 0.06, 0.14], hex: "#c8c8d0"}, {size: [0.08, 0.12, 0.08], at: [0.1, 0.06, 0.14], hex: "#c8c8d0"},
];
/** The pet stays this far (blocks) behind its gnome and this far to the side, follows with this rate (per second), and hops this high (blocks) at this pace (radians per second) while the gnome walks. */
const PET_BEHIND = 1.1, PET_SIDE = 0.55, PET_FOLLOW = 6, PET_HOP = 0.12, PET_HOP_PACE = 14;

export class Pet {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.scene = scene; this.material = new THREE.MeshBasicMaterial({vertexColors: true});
    this.group = boxGroup(PET, this.material); this.placed = false; this.clock = 0;
    scene.add(this.group);
  }

  /**
   * Command. Follows its gnome one step.
   * @param {number} dt @param {{x: number, y: number, z: number}} body - the gnome's body @param {number} yaw - the gnome's yaw @param {number} speed - blocks per second @param {number} light - 0..1
   */
  update(dt, body, yaw, speed, light) {
    const tx = body.x + Math.sin(yaw) * PET_BEHIND + Math.cos(yaw) * PET_SIDE, tz = body.z + Math.cos(yaw) * PET_BEHIND - Math.sin(yaw) * PET_SIDE;
    const k = this.placed ? 1 - Math.exp(-PET_FOLLOW * dt) : 1;
    this.clock += dt * PET_HOP_PACE * Math.min(1, speed);
    this.group.position.x += (tx - this.group.position.x) * k;
    this.group.position.z += (tz - this.group.position.z) * k;
    this.group.position.y = body.y + Math.abs(Math.sin(this.clock)) * PET_HOP * Math.min(1, speed);
    this.group.rotation.y = yaw; this.placed = true;
    this.material.color.setScalar(light);
  }

  /** Command. Removes the pet. */
  dispose() { this.scene.remove(this.group); this.material.dispose(); }
}
