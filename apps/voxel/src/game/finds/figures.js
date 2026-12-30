/**
 * Box-model figures for the things that live in the world as scenery with a schedule (farmers, lamplighters, caravans, boats):
 * a gnome with a job, a pack horse, a cart. They are drawn like the creatures (box parts, vertex-shaded, lit by the world light)
 * and lit like them (shaders/mob.js figureMaterial: face shading from the sun and sky, block light, shadow map; the owner writes the cell light with cellLightAt)
 * but have no body, no AI and no health: their position is a function of the world clock (see motion.js).
 */
import * as THREE from "three";
import {part, shadedBox, ANIMAL_MODELS} from "../animals.js";
import {skinGeometry, skinBasicMaterial} from "../skins/index.js";
import {figureMaterial} from "../shaders/mob.js";
import "../skins/specs.js"; // registers the skins of the figure kinds
import {separatedModel} from "../zfight/separate.js";

/** The skin kind of a part nobody tagged (skins/auto.js gives it generic detail). */
export const FIGURE_SKIN = "figure";

/**
 * Pure function. Parts tagged with the skin kind that paints them (skins/specs.js), unless a part already has its own tag.
 *
 * @param {string} kind - skin kind ("gnome", "horse", "figure_wagon", ...)
 * @param {object[]} parts - part list (animals.js `part`)
 * @param {string} [look] - look of that kind (a horse's "chestnut")
 * @returns {object[]} copies of the parts with `skin` (and `skinLook`)
 *
 * @example skinned("gnome", [{name: "body"}])[0].skin // "gnome"
 * @example skinned("gnome", [{name: "body", skin: "horse"}])[0].skin // "horse"
 */
export const skinned = (kind, parts, look) => parts.map(p => ({...p, skin: p.skin ?? kind, skinLook: p.skinLook ?? look}));
import {acquireLook, releaseLook} from "../people/designer.js";
import {addJointMeshes, settleJoints} from "../people/joints.js";
import {rigOfParts} from "../people/limbs.js";

/** Parts of a gnome. Same proportions as the village gnome; the hat, tunic and beard colours vary. y = 0 is the feet, the front is -z. */
export function gnomeParts({tunic = "#3a6fc4", hat = "#d84a3a", beard = "#f2f2ee", robe = false} = {}) {
  if (robe) return robedParts({robe: tunic, hood: hat, beard});
  return skinned("gnome", [
    part("legL", "root", [0.2, 0.4, 0.22], [-0.13, 0.4, 0], [0, -0.2, 0], "#4a3a2a"),
    part("legR", "root", [0.2, 0.4, 0.22], [0.13, 0.4, 0], [0, -0.2, 0], "#4a3a2a"),
    part("body", "root", [0.5, 0.45, 0.32], [0, 0.4, 0], [0, 0.225, 0], tunic),
    part("belt", "body", [0.52, 0.07, 0.34], [0, 0.12, 0], [0, 0, 0], "#5a3a1a"),
    part("armL", "body", [0.14, 0.4, 0.16], [-0.32, 0.4, 0], [0, -0.17, 0], tunic),
    part("armR", "body", [0.14, 0.4, 0.16], [0.32, 0.4, 0], [0, -0.17, 0], tunic),
    part("head", "body", [0.4, 0.36, 0.36], [0, 0.45, 0], [0, 0.18, 0], "#e8b890"),
    part("nose", "head", [0.1, 0.12, 0.12], [0, 0.17, -0.2], [0, 0, 0], "#d8987a"),
    part("beard", "head", [0.34, 0.26, 0.1], [0, 0.1, -0.2], [0, -0.1, 0], beard),
    part("eyeL", "head", [0.06, 0.06, 0.03], [-0.1, 0.22, -0.185], [0, 0, 0], "#2a2a2a"),
    part("eyeR", "head", [0.06, 0.06, 0.03], [0.1, 0.22, -0.185], [0, 0, 0], "#2a2a2a"),
    part("hat1", "head", [0.46, 0.08, 0.44], [0, 0.34, 0], [0, 0.04, 0], hat),
    part("hat2", "head", [0.32, 0.2, 0.3], [0, 0.38, 0], [0, 0.1, 0], hat),
    part("hat3", "head", [0.18, 0.2, 0.17], [0, 0.56, 0], [0, 0.1, 0], hat),
    part("hat4", "head", [0.08, 0.14, 0.08], [0, 0.74, 0], [0, 0.07, 0], hat),
  ]);
}

/**
 * Query. A gnome in a long robe and a hood, for the Lightkeepers: the same body, arms, head and names as `gnomeParts` (so `poseGnome` works), with
 * a skirt down to the feet and a rounded cowl instead of the pointed hat.
 *
 * @param {{robe?: string, hood?: string, beard?: string}} colours - robe colour, hood and trim colour, beard colour
 * @returns {object[]} part list for buildFigure
 */
export function robedParts({robe = "#6a5a8a", hood = "#d8d0b0", beard = "#f2f2ee"} = {}) {
  return skinned("gnome", [
    part("legL", "root", [0.2, 0.4, 0.22], [-0.13, 0.4, 0], [0, -0.2, 0], robe),
    part("legR", "root", [0.2, 0.4, 0.22], [0.13, 0.4, 0], [0, -0.2, 0], robe),
    part("body", "root", [0.5, 0.45, 0.32], [0, 0.4, 0], [0, 0.225, 0], robe),
    part("skirt", "body", [0.58, 0.46, 0.4], [0, 0.03, 0], [0, -0.2, 0], robe),
    part("sash", "body", [0.52, 0.07, 0.34], [0, 0.12, 0], [0, 0, 0], hood),
    part("armL", "body", [0.16, 0.4, 0.18], [-0.32, 0.4, 0], [0, -0.17, 0], robe),
    part("armR", "body", [0.16, 0.4, 0.18], [0.32, 0.4, 0], [0, -0.17, 0], robe),
    part("head", "body", [0.4, 0.36, 0.36], [0, 0.45, 0], [0, 0.18, 0], "#e8b890"),
    part("nose", "head", [0.1, 0.12, 0.12], [0, 0.17, -0.2], [0, 0, 0], "#d8987a"),
    part("beard", "head", [0.34, 0.26, 0.1], [0, 0.1, -0.2], [0, -0.1, 0], beard),
    part("eyeL", "head", [0.06, 0.06, 0.03], [-0.1, 0.22, -0.185], [0, 0, 0], "#2a2a2a"),
    part("eyeR", "head", [0.06, 0.06, 0.03], [0.1, 0.22, -0.185], [0, 0, 0], "#2a2a2a"),
    part("cowl", "head", [0.46, 0.2, 0.44], [0, 0.34, 0], [0, 0.04, 0], hood),
    part("cowlBack", "head", [0.46, 0.5, 0.12], [0, 0.18, 0.2], [0, 0, 0], hood),
  ]);
}

/** Parts a gnome may carry: a sheaf of wheat on the back, a lantern on a pole (glows), a basket. Hidden until the pose shows them. */
export const carryParts = () => skinned("figure_gear", [
  part("sheaf", "body", [0.5, 0.34, 0.26], [0, 0.2, 0.3], [0, 0.17, 0], "#e0c060", {hidden: true}),
  part("sheafTie", "sheaf", [0.52, 0.05, 0.28], [0, 0.02, 0], [0, 0, 0], "#8a5a2a"),
  part("pole", "armR", [0.05, 2.1, 0.05], [0, -0.3, -0.06], [0, 0.75, 0], "#7a5a34", {hidden: true}),
  part("poleCup", "pole", [0.13, 0.07, 0.13], [0, 1.7, 0], [0, 0, 0], "#b08a3a"),
  part("poleFlame", "poleCup", [0.08, 0.14, 0.08], [0, 0.1, 0], [0, 0, 0], "#ff9a2a", {glow: true}),
  part("poleFlameCore", "poleFlame", [0.04, 0.08, 0.04], [0, -0.01, 0], [0, 0, 0], "#fff2a0", {glow: true}),
  part("basket", "armL", [0.3, 0.2, 0.3], [0, -0.32, -0.12], [0, 0, 0], "#a8793c", {hidden: true}),
  part("letter", "armL", [0.2, 0.03, 0.14], [0, -0.34, -0.12], [0, 0, 0], "#f4eed8", {hidden: true}),
]);

/**
 * Parts of a road lamp: a post with an arm and a lantern hanging from it. y = 0 is the ground; the arm reaches toward -x.
 * The lantern is a cage round a flame (the `flame` parts show when it is lit) and a glass box (`lantern`, shows when it is out).
 */
export const lampPostParts = () => skinned("figure_lamp", [
  part("post", "root", [0.16, 2.6, 0.16], [0, 0, 0], [0, 1.3, 0], "#3a3530"),
  part("arm", "post", [0.6, 0.1, 0.1], [0, 2.5, 0], [-0.25, 0, 0], "#3a3530"),
  part("cage", "arm", [0.28, 0.05, 0.28], [-0.45, -0.36, 0], [0, 0, 0], "#2a2622"),
  part("lantern", "cage", [0.22, 0.26, 0.22], [0, 0.16, 0], [0, 0, 0], "#ffd070", {glow: true}),
  ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z], i) => part(`bar${i}`, "cage", [0.04, 0.27, 0.04], [x * 0.12, 0.16, z * 0.12], [0, 0, 0], "#2a2622")),
  part("lanternCap", "cage", [0.34, 0.06, 0.34], [0, 0.32, 0], [0, 0, 0], "#2a2622"),
  part("wick", "cage", [0.06, 0.04, 0.06], [0, 0.04, 0], [0, 0, 0], "#4a3a2a"),
  part("flame", "cage", [0.13, 0.17, 0.13], [0, 0.14, 0], [0, 0, 0], "#ff9a2a", {glow: true, hidden: true}),
  part("flameCore", "flame", [0.07, 0.11, 0.07], [0, -0.015, 0], [0, 0, 0], "#fff2a0", {glow: true}),
  part("flameTip", "flame", [0.05, 0.07, 0.05], [0, 0.1, 0], [0, 0, 0], "#ff7a1a", {glow: true}),
]);

/** Where the wick of a road lamp is, in the lamp's own frame (x toward the arm's end, y up). Shared by the lamp parts and the lamplighter's reach. */
export const LAMP_WICK = [-0.45, 2.25];

/**
 * Pure function. The look of a flame at a time: height and width scale, how far it leans, and how far its tip jumps. Three sines of
 * unrelated speeds, so it never repeats in a way the eye can follow.
 *
 * @param {number} t - seconds
 * @param {number} [seed] - offsets one flame from the next
 * @returns {{sy: number, sx: number, lean: number, tip: number}}
 *
 * @example flameShape(0).sy > 0.7 // true (a flame is never out of shape)
 * @example Math.abs(flameShape(1.2, 3).lean) < 0.05 // true (it leans a little, never far)
 */
export function flameShape(t, seed = 0) {
  const a = Math.sin(t * 13.1 + seed * 7.3), b = Math.sin(t * 7.7 + seed * 2.1), c = Math.sin(t * 21.7 + seed * 5.9);
  return {sy: 1 + 0.16 * a + 0.1 * b, sx: 1 - 0.08 * a + 0.05 * c, lean: 0.03 * b, tip: 0.5 + 0.5 * c};
}

/**
 * Command. Animates a flame node (and its tip, if it has one): grows with `level`, flickers, leans. Writes scale and position of the parts.
 *
 * @param {THREE.Object3D} flame - the flame part
 * @param {THREE.Object3D|undefined} tip - the flame tip part
 * @param {number} t - seconds @param {number} seed @param {number} level - 0 (out) .. 1 (burning)
 */
export function animateFlame(flame, tip, t, seed, level) {
  flame.visible = level > 0.02;
  if (!flame.visible) return;
  const f = flameShape(t, seed), grow = Math.min(1, level);
  flame.scale.set(f.sx * (0.5 + 0.5 * grow), f.sy * grow, f.sx * (0.5 + 0.5 * grow));
  flame.position.x = f.lean;
  if (tip) { tip.scale.y = 0.6 + 0.8 * f.tip; tip.position.x = f.lean * 3; }
}

/** Parts of a covered wagon with two wheels and a cloth hood (cloth colour from the town hue). y = 0 is the ground, the front is -z. */
export function wagonParts({cloth = "#c8462e", wood = "#8a6038"} = {}) {
  return skinned("figure_wagon", [
    part("bed", "root", [1.3, 0.22, 2.2], [0, 0.6, 0.4], [0, 0, 0], wood),
    part("sideL", "bed", [0.08, 0.34, 2.2], [-0.62, 0.26, 0], [0, 0, 0], wood),
    part("sideR", "bed", [0.08, 0.34, 2.2], [0.62, 0.26, 0], [0, 0, 0], wood),
    part("backB", "bed", [1.3, 0.34, 0.08], [0, 0.26, 1.06], [0, 0, 0], wood),
    part("hood", "bed", [1.24, 0.9, 1.7], [0, 0.78, 0.2], [0, 0, 0], cloth),
    part("hoodTop", "hood", [0.9, 0.25, 1.7], [0, 0.55, 0], [0, 0, 0], cloth),
    part("wheelL", "root", [0.1, 0.8, 0.8], [-0.7, 0.4, 0.5], [0, 0, 0], "#4a3220"),
    part("wheelR", "root", [0.1, 0.8, 0.8], [0.7, 0.4, 0.5], [0, 0, 0], "#4a3220"),
    part("hubL", "wheelL", [0.14, 0.2, 0.2], [0, 0, 0], [0, 0, 0], "#c8a060"),
    part("hubR", "wheelR", [0.14, 0.2, 0.2], [0, 0, 0], [0, 0, 0], "#c8a060"),
    part("shaft", "bed", [0.1, 0.1, 1.2], [0, 0, -1.6], [0, 0, 0], wood),
    part("lamp", "bed", [0.14, 0.16, 0.14], [0.6, 0.55, -1.0], [0, 0, 0], "#ffd070", {glow: true}),
  ]);
}

/**
 * Command (allocates). Builds a three.js figure from a part list (parent first). Parts with `glow` use the bright material,
 * the rest the lit one (creature material: the manager sets the cell light with cellLightAt); `hidden` parts start invisible.
 *
 * @param {Array<object>} list - parts, see animals.js `part` (`skin`: the kind whose skin paints it, see `skinned`); a part with `geometry` (the designer's merged boxes, people/designer.js) uses it as it is, in vertex colour
 * @param {{shaded?: boolean}} [o] - shaded: bake the face shade and use an unlit material (a figure whose geometry is merged into another unlit mesh: vehicles/seats.js)
 * @returns {{group: THREE.Group, parts: Record<string, THREE.Object3D>, lit: THREE.Material, bright: THREE.MeshBasicMaterial}}
 */
export function buildFigure(list, {shaded = false} = {}) {
  const lit = shaded ? skinBasicMaterial() : figureMaterial(), bright = new THREE.MeshBasicMaterial({vertexColors: true});
  const group = new THREE.Group(), parts = {root: group};
  for (const p of separatedModel(list)) { // layers that shared a plane are moved apart once per look (zfight/separate.js)
    const node = new THREE.Object3D();
    node.position.set(...p.pivot);
    if (p.rot) node.rotation.set(...p.rot);
    if (p.hidden) node.visible = false;
    // lit parts are painted into the skin atlas like the creatures' (skins/index.js); a part renamed by its owner keeps the name its skin rules know (skinName)
    const geometry = p.geometry ?? (p.glow ? shadedBox(p.size, p.hex) : skinGeometry(null, {kind: p.skin ?? FIGURE_SKIN, variant: p.skinLook ? {look: p.skinLook} : {}, part: p.skinName ?? p.name, size: p.size, hex: p.hex, shade: shaded}));
    const mesh = new THREE.Mesh(geometry, p.glow ? bright : lit);
    mesh.position.set(...p.offset);
    node.add(mesh);
    parts[p.parent].add(node);
    parts[p.name] = node;
    addJointMeshes(parts, p, node, mesh, lit, (g, m) => new THREE.Mesh(g, m)); // a straight limb or a head with its hat is one mesh (people/joints.js)
  }
  settleJoints(parts);
  return {group, parts, lit, bright, rig: rigOfParts(list)};
}

/**
 * Command (counts a user of the look). A person figure from an appearance record (people/appearance.js): the designer's clothes folded into six meshes, drawn like every figure.
 * Poses written for `gnomeParts` (poseGnome, lighterBeat...) work on it. The figure must be given back with `disposeFigure`.
 *
 * @param {object} a - appearance record
 * @param {{tool?: boolean, extra?: object[], rename?: (p: object) => object}} [o] - tool: false leaves out the hand tool; extra: more parts (carryParts, pickParts) added after the person; rename: maps every person part (a driver on a wagon)
 * @returns {object} the figure of buildFigure, plus `release`
 */
export function personFigure(a, {tool = true, extra = [], rename = p => p} = {}) {
  const fig = buildFigure([...acquireLook(a, {tool}).map(rename), ...extra]);
  fig.release = () => releaseLook(a, {tool});
  return fig;
}

/**
 * Command. Frees a figure of buildFigure or personFigure: its materials, its own geometry (not the shared geometry of a look) and its hold on a look.
 * @param {{group: THREE.Group, lit: THREE.Material, bright: THREE.Material, release?: () => void}} fig
 */
export function disposeFigure(fig) {
  fig.group.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
  fig.lit.dispose(); fig.bright.dispose(); fig.release?.();
}

/** Query. The part list of a pack horse (a chestnut horse). */
export const horseParts = (look = "chestnut") => skinned("horse", ANIMAL_MODELS.horse({look}), look);

/**
 * Command. Poses a gnome figure. Angles in radians.
 *
 * @param {Record<string, THREE.Object3D>} P - parts of a gnome figure
 * @param {{swing?: number, stoop?: number, raise?: number, carry?: string|null}} s - leg and arm swing, bend forward (0..1), one arm raised (0..1), what is carried ("sheaf", "lamp", "basket", "letter" or null)
 */
export function poseGnome(P, {swing = 0, stoop = 0, raise = 0, carry = null} = {}) {
  P.legL.rotation.x = swing - stoop * 0.5; P.legR.rotation.x = -swing - stoop * 0.5;
  P.body.rotation.x = -stoop * 1.1;
  P.armL.rotation.x = -swing * 0.8 - stoop * 1.2; P.armR.rotation.x = swing * 0.8 - stoop * 1.2 - raise * 2.4;
  P.head.rotation.x = stoop * 0.9;
  P.armL.rotation.z = 0;
  if (P.sheaf) P.sheaf.visible = carry === "sheaf";
  if (P.pole) P.pole.visible = carry === "lamp";
  if (P.basket) P.basket.visible = carry === "basket";
  if (P.letter) { P.letter.visible = carry === "letter"; if (carry === "letter") P.armL.rotation.x = -1.2; }
  if (carry === "lamp") P.armR.rotation.x = -LIGHTER_CARRY;
}

/** The lamplighter's pole tilts forward this much (radians from upright) when carried, and while it is held up at a lamp. */
export const LIGHTER_CARRY = 1.2, LIGHTER_REACH = 0.12;
/** The share of a lamp stop at which the pole tip touches the wick: the lamp lights (or goes out) then. */
export const LIGHTER_CONTACT = 0.5;
const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/**
 * Pure function. The beats of a lamplighter's stop at one lamp, by share `p` (0..1) of the stop: lift the pole from its carry to the
 * wick (0.1..0.4, a swing up that overshoots a little), touch (the tip jabs at LIGHTER_CONTACT), hold while the flame takes, then lower
 * the pole (0.68..0.92). The head looks up the whole time and the body leans back with the reach.
 *
 * @param {number} p - 0..1 through the stop
 * @returns {{tilt: number, reach: number, jab: number, face: number}} tilt: pole forward tilt from upright (radians); reach: 0..1 how far the gnome is up on its toes and leaning back; jab: 0..1 a poke at the contact; face: 0..1 how much it faces the lamp
 *
 * @example lighterBeat(0).tilt // 1.2 (the pole is carried)
 * @example Math.abs(lighterBeat(0.5).tilt - 0.12) < 0.06 // true (at the wick)
 * @example lighterBeat(1).tilt // 1.2 (carried again)
 */
export function lighterBeat(p) {
  const up = smooth(0.1, 0.4, p), down = smooth(0.68, 0.92, p), reach = up * (1 - down);
  const over = Math.sin(smooth(0.1, 0.42, p) * Math.PI) * 0.07 * (1 - down); // the swing goes a little past and settles
  const jab = Math.max(0, 1 - Math.abs(p - LIGHTER_CONTACT) / 0.05);
  return {tilt: LIGHTER_CARRY + (LIGHTER_REACH - LIGHTER_CARRY) * reach - over - jab * 0.05, reach, jab, face: smooth(0, 0.12, p) * (1 - smooth(0.9, 1, p))};
}

/**
 * Command. Poses a lamplighter at a lamp: the pole up at the wick, head back, standing still. `p` as in lighterBeat.
 *
 * @param {Record<string, THREE.Object3D>} P - parts of the gnome figure with carryParts
 * @param {number} p - 0..1 through the stop
 */
export function poseLighter(P, p) {
  const b = lighterBeat(p);
  poseGnome(P, {carry: "lamp"});
  P.armR.rotation.x = -b.tilt;
  P.armL.rotation.x = 0.25 * b.reach; P.armL.rotation.z = -0.35 * b.reach;
  P.body.rotation.x = 0.12 * b.reach; P.head.rotation.x = 0.55 * b.reach;
  P.legL.rotation.x = -0.1 * b.reach; P.legR.rotation.x = 0.1 * b.reach;
}

/** Parts of a miner's pickaxe: a shaft held forward from the right hand and an iron head across its end (a gnome with `gnomeParts`). */
export const pickParts = () => skinned("figure_gear", [
  part("pick", "armR", [0.06, 0.55, 0.06], [0, -0.36, 0], [0, 0.25, 0], "#7a5a34", {rot: [-PICK_HOLD, 0, 0]}),
  part("pickHead", "pick", [0.46, 0.08, 0.08], [0, 0.52, 0], [0, 0, 0], "#8a8f98"),
]);
/** Angle (radians) the pick shaft is turned forward from the hand. */
const PICK_HOLD = 1.4;

/**
 * Pure function. The beats of a pickaxe swing by share `p` (0..1) of one swing: a slow lift over the shoulder (0..0.6), then a fast strike (0.6..0.8) and a recoil.
 *
 * @returns {{arm: number, lean: number, strike: number}} arm: raise (0 hanging, 1 overhead); lean: body bend forward (0..1); strike: 1 at the moment the head meets the rock
 *
 * @example pickSwing(0).arm // 0.15
 * @example pickSwing(0.6).arm // 1
 * @example pickSwing(0.8).strike // 1
 */
export function pickSwing(p) {
  const up = smooth(0, 0.6, p), down = smooth(0.6, 0.8, p), settle = smooth(0.8, 1, p);
  return {arm: 0.15 + 0.85 * up * (1 - down) + 0.15 * down * (1 - settle), lean: 0.1 + 0.5 * down * (1 - settle), strike: Math.max(0, 1 - Math.abs(p - 0.8) / 0.04)};
}

/**
 * Command. Poses a miner at the face: the arm with the pick swings over the shoulder and strikes the rock in front. `p` as in pickSwing.
 *
 * @param {Record<string, THREE.Object3D>} P - parts of a gnome figure with pickParts @param {number} p - 0..1 through one swing
 */
export function poseMiner(P, p) {
  const b = pickSwing(p);
  poseGnome(P, {stoop: b.lean * 0.5});
  P.armR.rotation.x = -(0.3 + 2.4 * b.arm - b.lean * 0.6);
  P.armL.rotation.x = -0.6 - 0.8 * b.arm;
}
