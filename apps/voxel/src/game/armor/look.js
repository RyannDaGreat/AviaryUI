/**
 * Worn armour on the penguin model (the third-person self view and other online players) and on the first-person arm.
 *
 * Each slot is a few boxes hung on the penguin's parts: a helmet with a rim on the head, a plate with shoulder guards on the upper body, a
 * belt and guard round the lower body (the penguin has no legs to speak of), and a boot over each foot. The boxes are white and shaded;
 * each slot has a material of its own whose colour is the piece's colour times the light, so one model shows any set without new geometry.
 * A piece that gives light is drawn at full brightness in the dark.
 */
import * as THREE from "three";
import {shadedBox} from "../animals.js";
import {ARMOR_SLOTS} from "./catalog.js";
import {metalizeBasic, setBasicMetal} from "../shaders/metalbasic.js";
import {metalKindOfItem} from "../textures/metals.js";

/**
 * Boxes of each slot: the penguin part they hang on, size and offset (blocks, in the model before its scale), and whether the box takes the
 * accent colour. Sizes are a little bigger than the part under them so the armour sits on the outside.
 */
const SLOT_BOXES = {
  head: [["head", [0.64, 0.24, 0.6], [0, 0.36, 0]], ["head", [0.7, 0.05, 0.66], [0, 0.25, 0], true], ["head", [0.08, 0.2, 0.62], [0, 0.42, 0.01], true]],
  chest: [["body", [0.86, 0.46, 0.64], [0, 0.66, 0]], ["body", [0.22, 0.12, 0.42], [-0.44, 0.88, 0], true], ["body", [0.22, 0.12, 0.42], [0.44, 0.88, 0], true]],
  legs: [["body", [0.86, 0.3, 0.64], [0, 0.18, 0]], ["body", [0.88, 0.07, 0.66], [0, 0.34, 0], true]],
  feet: [["footL", [0.26, 0.16, 0.36], [0, 0.0, -0.05]], ["footR", [0.26, 0.16, 0.36], [0, 0.0, -0.05]], ["footL", [0.27, 0.05, 0.37], [0, -0.06, -0.05], true], ["footR", [0.27, 0.05, 0.37], [0, -0.06, -0.05], true]],
};
/** How much darker the accent boxes are when a piece has no accent colour of its own. */
const ACCENT_SHADE = 0.7;

/**
 * Pure function. What a set of worn pieces looks like: per slot its colour, accent and whether it glows, or null when the slot is empty.
 *
 * @param {Record<string, object|null>} defs - item definitions by slot (null for empty)
 * @returns {Array<{c1: string, c2: string|null, glow: boolean, metal: string|null}|null>} in ARMOR_SLOTS order; metal: the kind of metal of the piece (textures/metals.js), or null
 *
 * @example wornLook({head: {icon: {c1: "#d4d8dc"}}, chest: null, legs: null, feet: {icon: {c1: "#a8794c", c2: "#ffffff"}, glow: 0}})
 *   // [{c1: "#d4d8dc", c2: null, glow: false, metal: null}, null, null, {c1: "#a8794c", c2: "#ffffff", glow: false, metal: null}] (metal is set from the item key: "iron_cap" is "iron")
 */
export function wornLook(defs) {
  return ARMOR_SLOTS.map(slot => {
    const d = defs[slot];
    return d && d.key !== "leaf_glider" ? {c1: d.icon.c1, c2: d.icon.c2 ?? null, glow: (d.glow ?? 0) > 0, metal: metalKindOfItem(d.key)} : null;  // the glider has a model of its own (avatar.js)
  });
}

/**
 * Command. Adds the armour boxes to a penguin model, all hidden. Returns the slot records `setArmor` and `shadeArmor` use.
 *
 * @param {Record<string, THREE.Object3D>} parts - the penguin's parts by name (avatar.js buildPenguin)
 * @returns {Record<string, {meshes: THREE.Mesh[], main: THREE.MeshBasicMaterial, accent: THREE.MeshBasicMaterial, look: object|null}>}
 */
export function addArmorParts(parts) {
  const slots = {};
  for (const slot of ARMOR_SLOTS) {
    const main = metalizeBasic(new THREE.MeshBasicMaterial({vertexColors: true})), accent = metalizeBasic(new THREE.MeshBasicMaterial({vertexColors: true})); // metal: shaders/metalbasic.js
    const meshes = SLOT_BOXES[slot].map(([parent, size, offset, isAccent]) => {
      const mesh = new THREE.Mesh(shadedBox(size, "#ffffff"), isAccent ? accent : main);
      mesh.position.set(...offset); mesh.visible = false;
      parts[parent].add(mesh);
      return mesh;
    });
    slots[slot] = {meshes, main, accent, look: null};
  }
  return slots;
}

/**
 * Command. Shows the pieces of a look (from `wornLook`) and hides the empty slots. Cheap to call every frame: it only changes what differs.
 *
 * @param {Record<string, object>} slots - from addArmorParts
 * @param {Array<object|null>|null} look - from wornLook, or null for nothing worn
 */
export function setArmor(slots, look) {
  ARMOR_SLOTS.forEach((slot, i) => {
    const s = slots[slot], want = look?.[i] ?? null;
    if (s.look === want || (s.look && want && s.look.c1 === want.c1 && s.look.c2 === want.c2 && s.look.glow === want.glow && s.look.metal === want.metal)) return;
    s.look = want;
    for (const m of s.meshes) m.visible = !!want;
  });
}

/**
 * Command. Colours the worn pieces by the light where the model stands (0..1); glowing pieces stay bright.
 *
 * @param {Record<string, object>} slots - from addArmorParts
 * @param {number} lit - 0..1
 */
export function shadeArmor(slots, lit) {
  for (const slot of ARMOR_SLOTS) {
    const s = slots[slot];
    if (!s.look) continue;
    const k = s.look.glow ? 1 : lit;
    setBasicMetal(s.main, s.look.metal ?? null, k); setBasicMetal(s.accent, s.look.metal ?? null, k);
    s.main.color.set(s.look.c1).multiplyScalar(k);
    if (s.look.c2) s.accent.color.set(s.look.c2).multiplyScalar(k);
    else s.accent.color.set(s.look.c1).multiplyScalar(k * ACCENT_SHADE);
  }
}

/** Command. Frees the armour materials of a model (geometries go with the model's own traverse). */
export function disposeArmor(slots) { for (const slot of ARMOR_SLOTS) { slots[slot].main.dispose(); slots[slot].accent.dispose(); } }

/**
 * Pure function. The sleeve of the first-person arm: the chest piece's colours, or null with nothing on the chest.
 *
 * @param {object|null} chest - item definition of the chest piece
 * @returns {{c1: string, c2: string|null}|null}
 *
 * @example sleeveOf({key: "iron_vest", icon: {c1: "#d4d8dc"}}) // {c1: "#d4d8dc", c2: null}
 * @example sleeveOf(null) // null
 */
export const sleeveOf = chest => chest && chest.key !== "leaf_glider" ? {c1: chest.icon.c1, c2: chest.icon.c2 ?? null} : null;
