/**
 * Figures of village work, built from the game's own box models: the ox (bestiary/farm.js `oxModel`) with a plow hung behind it, a dog, and the
 * small instanced things (bees, the chain of a leash). Same drawing as finds/figures.js: box parts, vertex shaded, lit by a colour the owner sets.
 */
import * as THREE from "three";
import {part, ANIMAL_MODELS} from "../animals.js";
import {buildFigure, skinned} from "../finds/figures.js";
import {oxModel} from "../bestiary/farm.js";
import {leashPoints, leashSag} from "./rules.js";

/** Colours: plow wood, plow iron, the leash, a bee. */
const WOOD = "#7a5230", IRON = "#5a5e66", LEASH = "#b04a32", BEE = "#f0c030";
/** Size (blocks) of one link of a leash and of a bee. */
const LINK = 0.08, BEE_SIZE = 0.09;
/** Links in a leash. */
const LINKS = 10;

/**
 * Query. The parts of an ox figure with a plow (hidden until `plow` is shown): a yoke over the shoulders, a long beam back to the share and two
 * handles for the plowman. y = 0 is the ground; the ox faces -z, the plow trails at +z.
 *
 * @param {string} [hue] - coat key of oxModel ("b", "g" or "w")
 * @returns {object[]}
 */
export function oxPlowParts(hue = "b") {
  return [...skinned("figure_ox", oxModel({hue})),
    ...skinned("figure_gear", [
      part("plow", "root", [0.05, 0.05, 0.05], [0, 0, 0], [0, 0, 0], WOOD, {hidden: true}),
      part("yoke", "plow", [1.0, 0.1, 0.14], [0, 1.5, -0.45], [0, 0, 0], WOOD),
      part("beam", "plow", [0.1, 0.1, 4.0], [0, 1.0, 1.6], [0, 0, 0], WOOD, {rot: [0.1, 0, 0]}),
      part("body", "plow", [0.14, 0.7, 1.0], [0, 0.4, 3.5], [0, 0, 0], WOOD, {skinName: "plowBody"}),
      part("share", "plow", [0.55, 0.1, 0.85], [0, 0.08, 3.2], [0, 0, 0], IRON, {skinName: "sharePlate"}),
      part("handleL", "plow", [0.06, 0.06, 1.2], [-0.25, 0.95, 4.1], [0, 0, 0], WOOD, {rot: [0.45, 0, 0]}),
      part("handleR", "plow", [0.06, 0.06, 1.2], [0.25, 0.95, 4.1], [0, 0, 0], WOOD, {rot: [0.45, 0, 0]}),
    ]),
  ];
}

/** Command (allocates). The ox figure with its plow; see oxPlowParts and buildFigure. */
export const buildOx = hue => buildFigure(oxPlowParts(hue));

/**
 * Command. Poses an ox: legs swing, head down while grazing (or looking up), and the plow shown or not.
 *
 * @param {Record<string, THREE.Object3D>} P - parts of an ox figure
 * @param {{swing: number, graze?: number, plow?: boolean, t?: number}} s - leg swing (radians), head down 0..1, plow in the ground, clock for the tail
 */
export function poseOx(P, {swing, graze = 0, plow = false, t = 0}) {
  P.legFL.rotation.x = swing; P.legBR.rotation.x = swing; P.legFR.rotation.x = -swing; P.legBL.rotation.x = -swing;
  P.head.rotation.x = -graze * 0.6 + (plow ? 0.15 : 0);
  P.tail.rotation.z = Math.sin(t * 1.5) * 0.3;
  P.plow.visible = plow;
}

/** Query. The parts of a leashed dog: the dog model with its collar shown. */
export const dogParts = look => skinned("dog", ANIMAL_MODELS.dog({look}), look).map(p => p.name === "collar" ? {...p, hidden: false} : p);

/**
 * Command. Poses a dog: legs swing, nose down while sniffing, tail wag.
 *
 * @param {Record<string, THREE.Object3D>} P @param {{swing: number, sniff: boolean, t: number}} s
 */
export function poseDog(P, {swing, sniff, t}) {
  P.legFL.rotation.x = swing; P.legBR.rotation.x = swing; P.legFR.rotation.x = -swing; P.legBL.rotation.x = -swing;
  P.head.rotation.x = sniff ? 0.7 : 0;
  P.tail.rotation.z = Math.sin(t * 9) * 0.5;
}

/** Command (allocates). An instanced mesh of tiny boxes of one colour. @param {number} count @param {number} size @param {string} hex */
function tinyBoxes(count, size, hex) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshBasicMaterial({color: hex}), count);
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Command (allocates). A leash: a chain of tiny links, drawn from a hand to a collar and sagging when slack.
 *
 * @returns {{mesh: THREE.InstancedMesh, set: (hand: number[], collar: number[], length: number) => void, dispose: () => void}}
 */
export function makeLeash() {
  const mesh = tinyBoxes(LINKS + 1, LINK, LEASH), o = new THREE.Object3D();
  return {
    mesh,
    set(hand, collar, length) {
      const pts = leashPoints(hand, collar, LINKS, leashSag(Math.hypot(hand[0] - collar[0], hand[2] - collar[2]), length));
      pts.forEach((p, k) => { o.position.set(...p); o.updateMatrix(); mesh.setMatrixAt(k, o.matrix); });
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() { mesh.geometry.dispose(); mesh.material.dispose(); },
  };
}

/**
 * Command (allocates). A swarm of bees: `place(i, [x, y, z])` moves one, `show(n)` draws only the first n.
 *
 * @param {number} count
 * @returns {{mesh: THREE.InstancedMesh, place: Function, show: Function, flush: Function, dispose: Function}}
 */
export function makeBees(count) {
  const mesh = tinyBoxes(count, BEE_SIZE, BEE), o = new THREE.Object3D();
  return {
    mesh,
    place(i, p) { o.position.set(...p); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); },
    show(n) { mesh.count = n; },
    flush() { mesh.instanceMatrix.needsUpdate = true; },
    dispose() { mesh.geometry.dispose(); mesh.material.dispose(); },
  };
}
