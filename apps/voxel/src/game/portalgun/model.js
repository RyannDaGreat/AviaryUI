/**
 * The Portal Gun's 3D model, for the first-person hand (hand.js) and the avatars of other players (net/avatar.js, which builds held items
 * through a Hand). An original handheld device made of shaded boxes like every held item: a pale ceramic body with a dark spine, a
 * glass core chamber that glows in the colour of the last portal shot, a heavy collar, a metal neck with a glowing emitter, and three
 * hooked talons around the muzzle whose tips glow too. The barrel points along -z; the hand holds it at the origin (the grip).
 */
import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {FACE_SHADE} from "../itemmesh.js";

/** Model unit: the parts are laid out on a grid of 1/40 block (a "pixel" of the gun). */
const U = 1 / 40;
/** Colours (linear rgb): ceramic shell, dark polymer, gunmetal neck. */
const SHELL = [0.86, 0.85, 0.8], DARK = [0.13, 0.14, 0.16], METAL = [0.42, 0.45, 0.5];
/** Height of the barrel axis above the grip, in model units, and how far forward the emitter face sits. */
const AXIS_Y = 4, MUZZLE_Z = -15.6;
/** Talons: their angles around the barrel (degrees, 90 = top), radius at the base and at the hooked tip, in model units. */
const TALON_ANGLES = [90, 210, 330], TALON_BASE_R = 6.2, TALON_TIP_R = 3;
/** Length of a talon's hooked tip, model units. */
const HOOK = 4.6;
/** Glow strength of the core (above 1 so the bloom of Fancy graphics catches it). */
export const GLOW_STRENGTH = 2.2;

/**
 * Pure function. A box from corner to corner in model units, with a colour attribute that shades each face like the other held items.
 *
 * @param {number[]} lo - [x, y, z] model units
 * @param {number[]} hi
 * @param {number[]} rgb - linear colour
 * @returns {THREE.BufferGeometry} positions in blocks, with a `color` attribute
 *
 * @example shadedBox([0, 0, 0], [40, 40, 40], [1, 1, 1]).getAttribute("color").count // 24
 */
export function shadedBox(lo, hi, rgb) {
  const g = new THREE.BoxGeometry((hi[0] - lo[0]) * U, (hi[1] - lo[1]) * U, (hi[2] - lo[2]) * U), colors = [];
  for (let face = 0; face < FACE_SHADE.length; face++) for (let v = 0; v < 4; v++) colors.push(rgb[0] * FACE_SHADE[face], rgb[1] * FACE_SHADE[face], rgb[2] * FACE_SHADE[face]);
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.translate((lo[0] + hi[0]) / 2 * U, (lo[1] + hi[1]) / 2 * U, (lo[2] + hi[2]) / 2 * U);
  return g;
}

/**
 * Pure function. One talon: a straight base along the barrel at TALON_BASE_R, then a hooked tip leaning in to TALON_TIP_R, turned to
 * `angle` around the barrel axis. Returns the shell parts and the glowing tip.
 *
 * @param {number} angle - degrees around the barrel, 90 is straight up
 * @returns {{shell: THREE.BufferGeometry[], glow: THREE.BufferGeometry[]}}
 *
 * @example talon(90).shell.length // 3
 */
export function talon(angle) {
  const base = shadedBox([-1, TALON_BASE_R - 1, -15], [1, TALON_BASE_R + 1, -7.5], SHELL);
  const rib = shadedBox([-0.6, TALON_BASE_R - 1.7, -14], [0.6, TALON_BASE_R - 1, -8], DARK); // the dark inner face of the talon
  const hook = shadedBox([-0.9, -0.9, -HOOK], [0.9, 0.9, 0], SHELL);
  const lean = Math.atan2(TALON_BASE_R - TALON_TIP_R, HOOK); // tip leans in toward the axis
  hook.applyMatrix4(new THREE.Matrix4().makeRotationX(-lean)).translate(0, TALON_BASE_R * U, -15 * U);
  const tipAt = new THREE.Vector3(0, TALON_BASE_R, -15).add(new THREE.Vector3(0, -Math.sin(lean), -Math.cos(lean)).multiplyScalar(HOOK));
  const tip = shadedBox([tipAt.x - 0.9, tipAt.y - 0.9, tipAt.z - 0.9], [tipAt.x + 0.9, tipAt.y + 0.9, tipAt.z + 0.9], [1, 1, 1]);
  const turn = new THREE.Matrix4().makeTranslation(0, AXIS_Y * U, 0).multiply(new THREE.Matrix4().makeRotationZ((angle - 90) * Math.PI / 180));
  for (const g of [base, rib, hook, tip]) g.applyMatrix4(turn);
  return {shell: [base, rib, hook], glow: [tip]};
}

/**
 * Pure function. The geometry of the gun in two parts: the body (vertex colours, lit by the hand light) and the glowing parts (core
 * windows, emitter, talon tips, side strips; drawn in the colour of the last shot).
 *
 * @returns {{body: THREE.BufferGeometry, glow: THREE.BufferGeometry, muzzle: number[]}} muzzle: the emitter centre [x, y, z] in blocks
 *
 * @example portalGunGeometry().muzzle // [0, 0.1, -0.39]
 */
export function portalGunGeometry() {
  const body = [
    shadedBox([-4, 0, -5], [4, 8, 7], SHELL),             // main body
    shadedBox([-3.5, 1, 7], [3.5, 7, 9], SHELL),          // rounded rear cap
    shadedBox([-2.5, 2, 9], [2.5, 6, 10], DARK),          // rear vent
    shadedBox([-2, 8, -4], [2, 9.5, 6], DARK),            // spine
    shadedBox([-1, 9.5, -2], [1, 10.5, 1], METAL),        // a small sight block on the spine
    shadedBox([-5.5, -1.5, -9], [5.5, 9.5, -5], DARK),    // collar
    shadedBox([-2.6, 1.4, -15], [2.6, 6.6, -9], METAL),   // neck
    shadedBox([-0.8, -3.2, -1], [0.8, -2.2, 3], DARK),    // trigger guard
  ];
  for (const z of [-2, 1, 4]) body.push(shadedBox([-4.6, 2, z - 0.4], [4.6, 6, z + 0.4], DARK)); // ribs over the core windows
  const grip = shadedBox([-2.2, -7.5, 1.5], [2.2, 0, 6], DARK);
  grip.applyMatrix4(new THREE.Matrix4().makeRotationX(-0.2)); // the handle leans back a little, like a pistol grip
  body.push(grip);
  const glow = [
    shadedBox([-4.3, 2.6, -3], [4.3, 5.4, 5.5], [1, 1, 1]),    // core seen through both windows
    shadedBox([-1.9, 2.1, MUZZLE_Z], [1.9, 5.9, -15], [1, 1, 1]), // emitter face
    shadedBox([-4.15, 6.6, -4.5], [-4, 7.2, 6.5], [1, 1, 1]),  // side strips
    shadedBox([4, 6.6, -4.5], [4.15, 7.2, 6.5], [1, 1, 1]),
    shadedBox([-5.7, 2, -8], [5.7, 6, -6], [1, 1, 1]),         // a glowing band around the collar
  ];
  for (const angle of TALON_ANGLES) { const t = talon(angle); body.push(...t.shell); glow.push(...t.glow); }
  return {body: mergeGeometries(body), glow: mergeGeometries(glow), muzzle: [0, AXIS_Y * U, MUZZLE_Z * U]};
}

/**
 * Command (allocates). A new Portal Gun model: {obj, tints, gun}. `tints` lists the body material for the hand light; `gun.glow` is the
 * glowing material (set its colour with `setGunGlow`) and `gun.muzzle` an object at the emitter face (its world position is where shots start).
 *
 * @param {number} size - scale (blocks per model block)
 * @returns {{obj: THREE.Group, tints: Array<{mat: THREE.Material, shade: number}>, gun: {glow: THREE.MeshBasicMaterial, muzzle: THREE.Object3D}}}
 */
export function buildPortalGunModel(size) {
  const geo = portalGunGeometry(), group = new THREE.Group(), inner = new THREE.Group();
  const bodyMat = new THREE.MeshBasicMaterial({vertexColors: true}), glowMat = new THREE.MeshBasicMaterial({vertexColors: true});
  inner.add(new THREE.Mesh(geo.body, bodyMat), new THREE.Mesh(geo.glow, glowMat));
  const muzzle = new THREE.Object3D();
  muzzle.position.set(...geo.muzzle);
  inner.add(muzzle);
  inner.scale.setScalar(size);
  group.add(inner);
  setGunGlow(glowMat, [0.6, 0.75, 0.9], 1);
  return {obj: group, tints: [{mat: bodyMat, shade: 1}], gun: {glow: glowMat, muzzle}};
}

/**
 * Command. Sets the glow colour of a gun material: the colour of the last portal shot, times a strength (1 = rest; more during a shot).
 * @param {THREE.MeshBasicMaterial} mat
 * @param {number[]} rgb - linear colour 0..1
 * @param {number} strength
 */
export function setGunGlow(mat, rgb, strength) { mat.color.setRGB(rgb[0] * GLOW_STRENGTH * strength, rgb[1] * GLOW_STRENGTH * strength, rgb[2] * GLOW_STRENGTH * strength); }

/** Size of the gun in the hand (blocks per model block) and where its grip sits in camera space (x right, y up, -z forward). */
const HAND_SIZE = 0.7, HAND_AT = [0.28, -0.3, -0.68];
/** The barrel aims at the crosshair point this far ahead (blocks), so shots leave the muzzle toward where the crosshair is. */
const CONVERGE = 10;

/**
 * Pure function. The hold pose (hand.js POSES entry) that points a barrel at the crosshair: the barrel axis, `axisY` blocks above a grip
 * at camera-space `at`, is turned to meet the view axis `converge` blocks ahead. Rotations in degrees [pitch, yaw, roll].
 *
 * @param {number[]} at - grip position in camera space
 * @param {number} axisY - barrel axis height over the grip, blocks
 * @param {number} converge - blocks
 * @returns {number[]} [pitch, yaw, roll]
 *
 * @example aimRotation([0, -0.1, 0], 0.1, 10) // [0, 0, 0]: the barrel already lies on the view axis
 * @example aimRotation([0.27, -0.29, -0.55], 0.085, 10).map(v => Math.round(v * 10) / 10) // [1.2, 1.6, 0]
 */
export function aimRotation(at, axisY, converge) {
  const ahead = converge + at[2], deg = 180 / Math.PI;
  return [Math.atan2(-(at[1] + axisY), ahead) * deg, Math.atan2(at[0], ahead) * deg, 0];
}

const Z3 = [0, 0, 0];
/**
 * The hand pose of the Portal Gun (hand.js `POSES.portalgun`): held at the lower right with the barrel on the crosshair, a sharp recoil
 * kick up and back when it fires, a slight lift while the button is held.
 */
export const PORTAL_GUN_POSE = {
  size: HAND_SIZE, depth: 0, grip: null, pos: HAND_AT, rot: aimRotation(HAND_AT, AXIS_Y * U * HAND_SIZE, CONVERGE),
  swing: {time: 0.32, contact: 0.05, keys: [{t: 0, pos: Z3, rot: Z3}, {t: 0.07, pos: [0.01, 0.03, 0.11], rot: [11, 0, -3]}, {t: 0.35, pos: [0, 0.008, 0.03], rot: [3, 0, -1]}, {t: 1, pos: Z3, rot: Z3}]},
  use: {pos: [0, 0.01, 0], rot: [1, 0, 0]},
};
