/**
 * What a working Buddy wears and carries: a satchel (haul), a basket and a hoe (farm), a banner (guard), and the box of the item it carries
 * (haul, farm, fetch). The gear is a small group of boxes on the creature's model group, built once when a job starts and removed when it
 * ends; every box shares one unit cube per colour and the creature's own lit material, so it is lit and flashes with the creature and costs
 * no new material. Sizes follow the creature's body (`mountOf`), so the same gear fits a finch and a horse.
 *
 * `syncGear` runs once a frame for a Buddy in a job: it builds or swaps the gear, shows the carried box, and poses the moving parts (the hoe
 * swings and the body stoops while it digs, the banner sways, the head scans on guard). It runs after the creature was animated (the pose
 * here sets values, it never adds to them, so a frame the creature was not animated in cannot pile up a turn).
 */
import * as THREE from "three";
import {shadedBox} from "../animals.js";
import {items} from "../items.js";
import {blocks} from "../blocks.js";

/** Colours of the gear and the fallback colour of a carried item that has no icon colour. */
const COLOUR = {satchel: "#8a5a2b", flap: "#a5733a", basket: "#b8873a", crops: "#6f9a3a", stick: "#7a5230", blade: "#9aa0a6", pole: "#6b4a2b", banner: "#c0392b", item: "#e8c060"};
/** One box side as a share of the creature's size (the geometric mean of its width and height), and the banner pole and hoe stick lengths in box sides. */
const SIDE = 0.32, POLE_LENGTH = 2.2, STICK_LENGTH = 1.7;
/** Where on the body the gear sits, as shares of the creature's height (back and mouth) and width (side, front). */
const BACK_HEIGHT = 0.7, UPRIGHT_BACK_HEIGHT = 0.6, MOUTH_HEIGHT = 0.5, BACK_REACH = 0.35, BURY = 0.2 /* box sides of gear sunk into the body top */, SIDE_REACH = 0.55, FRONT_REACH = 0.55;
/** Poses: the hoe's swing (radians; rest hangs a little forward, a strike goes from back to forward) and its speed (rad/s), the stoop of the body (radians) and the head's bow while digging. */
const HOE_REST = 0.25, HOE_SWING = [-0.6, 0.9], HOE_RATE = 9, STOOP = 0.45, HEAD_BOW = -0.5;
/** Guard: how far and how fast the head scans (radians, radians per second of its sine); the banner's sway at rest and when alert (radians, rad/s). */
const SCAN_SWEEP = 0.8, SCAN_RATE = 1.1, SWAY = {calm: [0.25, 2.5], alert: [0.5, 9]};

/** The unit cube per colour, shared by every copy of the gear (mobs.js `remove` keeps geometry flagged shared). */
const cubes = new Map();

/** Query. The shared unit cube of a colour (vertex colours, no baked shade: the creature material lights it). */
function cube(hex) {
  let g = cubes.get(hex);
  if (!g) { g = shadedBox([1, 1, 1], hex, false); g.userData.shared = true; cubes.set(hex, g); }
  return g;
}

/**
 * Pure function. Where gear sits on a creature of a size: one box side, the back (on top of a four-legged body, or against the back of an
 * upright one with arms or legs on two sides), the mouth (in front, at carrying height) and the side (a hand's place). Positions are in the
 * creature's model space (blocks, feet at y 0, the front at -z).
 *
 * @param {number} w - body width (blocks)
 * @param {number} h - body height (blocks)
 * @param {boolean} upright - walks on two legs / has arms (parts armL or legL)
 * @param {number} [top] - height of the body mesh's top in model space; a four-legged back is never lower than this, so gear is not buried in a tall body (a sheep's wool)
 * @returns {{s: number, back: number[], mouth: number[], hand: number[]}}
 *
 * @example mountOf(0.5, 0.7, false).back[1].toFixed(2) // "0.49"  (on top of a dog)
 * @example mountOf(0.8, 0.95, false, 1.03).back[1].toFixed(2) // "0.97"  (on top of a sheep, above the hitbox share)
 * @example mountOf(0.6, 1.8, true).back[2] > 0.3 // true  (against the back of a gnome)
 * @example mountOf(1, 1, false).s // 0.32
 */
export function mountOf(w, h, upright, top = 0) {
  const s = Math.sqrt(w * h) * SIDE;
  return {
    s,
    back: upright ? [0, h * UPRIGHT_BACK_HEIGHT, w * BACK_REACH + s / 2] : [0, Math.max(h * BACK_HEIGHT, top - s * BURY), 0],
    mouth: [0, h * MOUTH_HEIGHT, -w * FRONT_REACH],
    hand: [w * SIDE_REACH + s * 0.3, h * UPRIGHT_BACK_HEIGHT, -w * 0.1],
  };
}

/**
 * Query. The top of a creature's body mesh in its model space (feet at y 0), or 0 if it has no `body` part. The body mesh alone, not its
 * children, so a raised head does not count.
 */
function bodyTop(m) {
  const mesh = m.model.parts.body?.children[0], group = m.model.group; // a part is a pivot node holding its box mesh (mobs.js buildModel)
  if (!mesh?.geometry) return 0;
  group.updateWorldMatrix(true, true);
  mesh.geometry.boundingBox ?? mesh.geometry.computeBoundingBox();
  const toModel = new THREE.Matrix4().copy(group.matrixWorld).invert().multiply(mesh.matrixWorld);
  return mesh.geometry.boundingBox.clone().applyMatrix4(toModel).max.y;
}

/** Query. The colour of a stack as a box: its icon colour, its block colour, or the default. @example itemColour({id: 1}) // a css colour */
export const itemColour = stack => items[stack.id].icon?.c1 ?? blocks[items[stack.id].block]?.color ?? COLOUR.item;

/** Command. Adds a box of a colour to a parent: size and centre in blocks. Returns the mesh. */
function box(parent, material, hex, size, at) {
  const mesh = new THREE.Mesh(cube(hex), material);
  mesh.scale.set(...size); mesh.position.set(...at);
  parent.add(mesh);
  return mesh;
}

/**
 * Command. Builds the gear of a job on a creature (not yet added to its model: the caller adds `root`).
 *
 * @param {object} m - the creature
 * @param {string} job
 * @returns {{job: string, root: THREE.Group, carry: THREE.Mesh|null, carryHex: string, hoe: THREE.Object3D|null, banner: THREE.Object3D|null}}
 */
function buildGear(m, job) {
  const P = m.model.parts, lit = m.model.lit, root = new THREE.Group(), gear = {job, root, carry: null, carryHex: "", hoe: null, banner: null};
  const {s, back, mouth, hand} = mountOf(m.body.w, m.body.h, !!(P.armL || P.legL), bodyTop(m));
  const onBack = (hex, size, up) => box(root, lit, hex, size.map(v => v * s), [back[0], back[1] + up * s, back[2]]);
  if (job === "haul") { onBack(COLOUR.satchel, [1.3, 0.8, 1], 0.4); onBack(COLOUR.flap, [1.4, 0.15, 1.1], 0.85); }
  if (job === "farm") {
    onBack(COLOUR.basket, [1.3, 0.8, 1.1], 0.4); onBack(COLOUR.crops, [1.1, 0.12, 0.9], 0.82);
    const pivot = new THREE.Object3D(); pivot.position.set(...hand); root.add(pivot); gear.hoe = pivot;
    box(pivot, lit, COLOUR.stick, [s * 0.14, s * STICK_LENGTH, s * 0.14], [0, -s * STICK_LENGTH / 2, 0]);
    box(pivot, lit, COLOUR.blade, [s * 0.5, s * 0.3, s * 0.1], [0, -s * STICK_LENGTH, -s * 0.12]);
  }
  if (job === "guard") {
    box(root, lit, COLOUR.pole, [s * 0.12, s * POLE_LENGTH, s * 0.12], [back[0], back[1] + s * POLE_LENGTH / 2, back[2]]);
    const pivot = new THREE.Object3D(); pivot.position.set(back[0], back[1] + s * POLE_LENGTH * 0.85, back[2]); root.add(pivot); gear.banner = pivot;
    box(pivot, lit, COLOUR.banner, [s * 1.1, s * 0.8, s * 0.06], [s * 0.6, 0, 0]);
  }
  if (job === "haul" || job === "farm") gear.carry = box(root, lit, COLOUR.item, [s * 0.9, s * 0.9, s * 0.9], [back[0], back[1] + s * 1.35, back[2]]);
  if (job === "fetch") gear.carry = box(root, lit, COLOUR.item, [s, s, s], mouth);
  if (gear.carry) gear.carry.visible = false;
  return gear;
}

/** Command. Takes a creature's gear off (its boxes share geometry and its material, so there is nothing to free). */
export function clearGear(m) {
  if (!m.palGear) return;
  m.palGear.root.removeFromParent();
  m.palGear = null;
}

/** Command. Shows the carried box in the colour of the first stack of the bag, or hides it. */
function showCarried(gear, bag) {
  if (!gear.carry) return;
  gear.carry.visible = bag.length > 0;
  if (!bag.length) return;
  const hex = itemColour(bag[0]);
  if (hex !== gear.carryHex) { gear.carryHex = hex; gear.carry.geometry = cube(hex); }
}

/**
 * Command. Poses the moving parts for this frame (sets, never adds): the hoe and the stoop of a digging farmer, the sway of the banner,
 * the scanning head of a guard, the bend of a pal that picks something up.
 */
function pose(m, gear) {
  const st = m.pal, P = m.model.parts, g = m.model.group, t = m.age;
  if (gear.hoe) {
    const digging = st.phase === "dig", u = (Math.sin(t * HOE_RATE) + 1) / 2;
    gear.hoe.rotation.x = digging ? HOE_SWING[0] + (HOE_SWING[1] - HOE_SWING[0]) * u : HOE_REST;
  }
  if (gear.banner) { const [amount, rate] = m.buddyTarget ? SWAY.alert : SWAY.calm; gear.banner.rotation.y = Math.sin(t * rate) * amount; }
  if (gear.job === "guard" && P.head && st.phase === "watch") P.head.rotation.y = Math.sin(t * SCAN_RATE) * SCAN_SWEEP;
  if (st.phase === "dig" || st.phase === "take") { g.rotation.x = -STOOP; if (P.head) P.head.rotation.x = HEAD_BOW; }
}

/**
 * Command. Once a frame for a Buddy in a job (workjobs.js `tendWork`): builds the gear of its job (or swaps it when the job changed), shows
 * what it carries and poses it. O(1).
 *
 * @param {object} m - the Buddy creature (`m.buddy.work` is set, `m.pal` is its job state)
 */
export function syncGear(m) {
  const w = m.buddy.work;
  if (m.palGear?.job !== w.job) { clearGear(m); m.palGear = buildGear(m, w.job); m.model.group.add(m.palGear.root); }
  showCarried(m.palGear, w.bag);
  pose(m, m.palGear);
}
