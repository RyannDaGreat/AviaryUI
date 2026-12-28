/**
 * The held item in first person. Every item is a real 3D model in the hand scene (itemmesh.js, shared with the avatars and the
 * drops): blocks are small textured boxes (slabs, stairs and posts keep their shape), every other item is its icon pushed out into
 * voxels one icon pixel thick (guns held barrel-forward are thicker, see their poses), so it looks solid from the side. Each item belongs to a category (sword, axe, pickaxe, spade, mallet, tool, wand, block, food, aim, lens, upright, flat; an
 * empty hand is a fist) and each category has its own hold pose and its own keyframed animation: a sword slashes, an axe chops, a
 * pickaxe strikes, a shovel digs, blocks are pushed into place, food goes to the mouth, aimed things kick back.
 * Switching items lowers the old one, then raises the new one. Walking bobs the hand; sprinting bobs it faster and lower.
 */
import * as THREE from "three";
import {items} from "./items.js";
import {handTint} from "./space/dustrules.js";
import {addMilitaryPoses} from "./military/poses.js";
import {raisedOffset} from "./arsenal/raise.js";
import {addArsenalPoses} from "./arsenal/poses.js";
import {SIGHT_THICKNESS} from "./arsenal/sights.js";
import {applyParts, buildGun, gunModelOf} from "./arsenal/gunsmith.js";
import {afterShot, holdWeight, rigFrame} from "./arsenal/rig.js";
import {OffHand} from "./arsenal/offhand.js";
import {INSPECT_KEYS, INSPECT_TIME} from "./weapons/skins.js";
import {setCamo} from "./weapons/camoshader.js";
import {PORTAL_GUN_POSE, buildPortalGunModel} from "./portalgun/model.js";
import {FACE_SHADE, boxesOf, itemModel, itemMaterial} from "./itemmesh.js";
import {BookRig} from "./ages/bookrig.js";
import {metalizeBasic, setBasicMetal} from "./shaders/metalbasic.js";
import {metalKindOfItem} from "./textures/metals.js";
import {bookArt} from "./ages/bookinfo.js";
import {SIZE as BOOK_SIZE} from "./ages/bookmodel.js";

export {boxesOf, boxesCenter, boxQuads} from "./itemmesh.js";

const DEG = Math.PI / 180;

/** The colour of a bare hand (linear rgb share, before the face shade). */
const SKIN = [0.93, 0.74, 0.58];
/** A chest piece covers the arm with a sleeve: its share of the arm's length (from the shoulder end), how much wider than the arm it is, and the cuff's share of the sleeve. */
const SLEEVE_LENGTH = 0.62, SLEEVE_WIDEN = 1.18, CUFF_SHARE = 0.18;

/** Seconds: the old item lowering, the new item rising. */
const LOWER_TIME = 0.11, RAISE_TIME = 0.17;
/** A new swing may start once the current one is this far along (so held-down mining flows from one swing into the next). */
const SWING_CHAIN_AT = 0.75;
/** How far the hand sinks while it is fully lowered: camera-space offset and pitch (degrees). */
const EQUIP_DROP = {pos: [0.06, -0.55, 0.05], rot: [-40, 0, 0]};
/** Hand bob: phase per block walked, sideways and vertical size (blocks), speed (blocks/s) of full bob, and the sprint gain. */
const BOB_RATE = 3, BOB_SIDE = 0.014, BOB_UP = 0.022, BOB_FULL_SPEED = 4, SPRINT_BOB_FASTER = 0.45, SPRINT_BOB_BIGGER = 0.9;
/** How quickly the use pose (right button held) eases in and out, per second. */
const USE_RATE = 12;
/** Sprinting pose: the hand is pulled in and down, tipped a little. Camera-space offset and degrees. */
const SPRINT_POSE = {pos: [0.03, -0.07, 0.03], rot: [10, 0, 0]};

/**
 * A key of an animation: the offset from the rest pose at progress `t` (0..1). pos in camera space (x right, y up, -z forward), rot in
 * degrees [pitch, yaw, roll]. Negative pitch tips the top away from you, positive roll turns the item counter-clockwise on screen.
 * @typedef {{t: number, pos: number[], rot: number[]}} Key
 */
const Z = [0, 0, 0];
/** Shorthand for a key. */
const key = (t, pos, rot) => ({t, pos, rot});

/** The bites of eating food: rise to the mouth, three bites with a small dip each, lower again. */
const LIFT = {pos: [-0.34, 0.22, 0.16], rot: [40, 10, 6]};
const BITE = {pos: [LIFT.pos[0], LIFT.pos[1] - 0.04, LIFT.pos[2] - 0.04], rot: [LIFT.rot[0] - 14, LIFT.rot[1], LIFT.rot[2]]};
const EAT_KEYS = [key(0, Z, Z), key(0.2, LIFT.pos, LIFT.rot), key(0.3, LIFT.pos, LIFT.rot), key(0.36, BITE.pos, BITE.rot), key(0.44, LIFT.pos, LIFT.rot),
  key(0.52, LIFT.pos, LIFT.rot), key(0.58, BITE.pos, BITE.rot), key(0.66, LIFT.pos, LIFT.rot), key(0.74, LIFT.pos, LIFT.rot), key(0.8, BITE.pos, BITE.rot),
  key(0.88, LIFT.pos, LIFT.rot), key(1, Z, Z)];

/** How a tool or weapon is held: the handle in the hand at the lower right, the head up and forward, leaning toward the middle of the view. */
const HELD_BY_HANDLE = {size: 0.55, depth: 1, grip: [0.14, 0.86], pos: [0.36, -0.46, -0.72], rot: [-25, -14, 42]};
const USE_LITTLE = {pos: [0, 0.02, 0], rot: [-6, 0, 0]};

/**
 * Hold poses and animations by category. size: width of the model in blocks. depth: thickness of a flat item in cubes (one cube is a
 * sixteenth of the width; one, except guns held barrel-forward, which are seen edge-on). grip: where the hand holds it, as a share of the icon (x from the left, y from the top); a 3D block is held
 * at its centre. pos: grip position in camera space. rot: [pitch, yaw, roll] in degrees at rest.
 * swing: {time, contact, keys}: the animation of one use (a blow, a shot, a placing), `time` seconds long, the blow lands at
 * `contact` (share of the time), `keys` are offsets from the rest pose. use: offsets while the right button is down.
 * eat (food only): {time, keys}, the eating animation.
 * ads (guns): right click raises the gun so its sight line runs through the eye; the offset is worked out per gun from its voxel model
 * (arsenal/gunsmith.js) or its icon (arsenal/sights.js) and replaces `use`.
 */
export const POSES = {
  // sword: a fast diagonal slash: wind up high on the right, cut down and across to the lower left, recover
  sword: {...HELD_BY_HANDLE, size: 0.6, rot: [-30, -10, 50],
    swing: {time: 0.25, contact: 0.4, keys: [key(0, Z, Z), key(0.16, [0.14, 0.15, 0.05], [10, 8, -36]), key(0.4, [-0.1, 0.01, -0.14], [-34, 4, 46]),
      key(0.62, [-0.2, -0.07, -0.1], [-40, 12, 84]), key(0.82, [-0.1, -0.04, -0.04], [-20, 8, 56]), key(1, Z, Z)]},
    use: USE_LITTLE},
  // hatchet: an overhead chop, up and back over the shoulder, then straight down
  axe: {...HELD_BY_HANDLE,
    swing: {time: 0.32, contact: 0.5, keys: [key(0, Z, Z), key(0.25, [0.05, 0.2, 0.1], [42, 0, -8]), key(0.5, [-0.13, -0.15, -0.17], [-66, 0, 10]),
      key(0.68, [-0.12, -0.12, -0.14], [-56, 0, 8]), key(1, Z, Z)]},
    use: USE_LITTLE},
  // pickaxe: pulled back, then struck forward into the block under the crosshair, with a small rebound
  pickaxe: {...HELD_BY_HANDLE,
    swing: {time: 0.3, contact: 0.45, keys: [key(0, Z, Z), key(0.22, [0.05, 0.14, 0.07], [30, 0, -4]), key(0.45, [-0.15, -0.1, -0.21], [-50, 0, 12]),
      key(0.66, [-0.12, -0.07, -0.16], [-40, 0, 8]), key(1, Z, Z)]},
    use: USE_LITTLE},
  // spade: pushed down and forward into the ground, then lifted with a scoop
  spade: {...HELD_BY_HANDLE,
    swing: {time: 0.3, contact: 0.35, keys: [key(0, Z, Z), key(0.35, [-0.1, -0.12, -0.17], [-48, 0, 4]), key(0.68, [-0.02, 0.06, -0.06], [-16, 0, -14]), key(1, Z, Z)]},
    use: USE_LITTLE},
  // mallet: heavy, so a slower lift and a hard slam
  mallet: {...HELD_BY_HANDLE, size: 0.62,
    swing: {time: 0.42, contact: 0.55, keys: [key(0, Z, Z), key(0.32, [0.04, 0.13, 0.03], [44, 0, -8]), key(0.55, [-0.15, -0.2, -0.21], [-64, 0, 10]),
      key(0.75, [-0.14, -0.16, -0.18], [-58, 0, 9]), key(1, Z, Z)]},
    use: USE_LITTLE},
  // other things held by a handle (sticks, the fuse lighter): a plain chop
  tool: {...HELD_BY_HANDLE,
    swing: {time: 0.28, contact: 0.45, keys: [key(0, Z, Z), key(0.45, [-0.12, -0.04, -0.12], [-40, 4, 8]), key(1, Z, Z)]},
    use: USE_LITTLE},
  // the Glimmer Wand: held like a tool but tipped forward, so it points along the view; it thrusts when used
  wand: {size: 0.6, depth: 1, grip: [0.12, 0.88], pos: [0.3, -0.38, -0.68], rot: [-55, -12, 12],
    swing: {time: 0.3, contact: 0.3, keys: [key(0, Z, Z), key(0.3, [-0.02, 0.03, -0.16], [-8, 0, 0]), key(0.55, [-0.02, 0.02, -0.12], [-6, 0, 0]), key(1, Z, Z)]},
    use: {pos: [0, 0.02, 0], rot: [-4, 0, 0]}},
  // blocks: a small cube low and right, pushed forward and down to place
  block: {size: 0.22, depth: 0, grip: null, pos: [0.44, -0.4, -0.72], rot: [26, -25, 0],
    swing: {time: 0.22, contact: 0.35, keys: [key(0, Z, Z), key(0.35, [-0.06, -0.06, -0.15], [-18, 0, 0]), key(1, Z, Z)]},
    use: {pos: [0, -0.02, -0.02], rot: [-4, 0, 0]}},
  // food: held in front, raised to the mouth and bitten
  food: {size: 0.46, depth: 1, grip: [0.5, 0.6], pos: [0.34, -0.34, -0.66], rot: [10, -28, 6],
    swing: {time: 0.22, contact: 0.4, keys: [key(0, Z, Z), key(0.4, [-0.04, -0.04, -0.08], [-12, 0, 0]), key(1, Z, Z)]},
    use: {pos: [0, 0.02, 0], rot: [0, 0, 0]}, eat: {time: 1.0, keys: EAT_KEYS}},
  // guns and the reel hook: barrel pointed along the view, they kick back when fired; seen edge-on, so they are 5 pixels thick
  aim: {size: 0.6, depth: 5, grip: [0.3, 0.7], pos: [0.3, -0.32, -0.7], rot: [-4, 112, 0], ads: true,
    swing: {time: 0.2, contact: 0.1, keys: [key(0, Z, Z), key(0.12, [0.02, 0.03, 0.13], [11, 0, 0]), key(0.4, [0, 0.01, 0.04], [4, 0, 0]), key(1, Z, Z)]},
    use: {pos: [0, 0, 0.01], rot: [0, 0, 0]}},
  // lenses and the pointer: held up in front, face toward the view; drawn back to the eye and released forward
  lens: {size: 0.42, depth: 1, grip: [0.5, 0.8], pos: [0.3, -0.3, -0.62], rot: [-8, -14, 0],
    swing: {time: 0.45, contact: 0.7, keys: [key(0, Z, Z), key(0.35, [-0.1, 0.08, 0.14], [12, 0, 0]), key(0.55, [-0.1, 0.08, 0.14], [12, 0, 0]), key(0.72, [0.02, 0, -0.12], [-12, 0, 0]), key(1, Z, Z)]},
    use: {pos: [0, 0.02, 0], rot: [-4, 0, 0]}},
  // torches, lanterns, pails, glow sticks: held upright by the bottom or the ring; they swing out
  upright: {size: 0.55, depth: 1, grip: [0.5, 0.88], pos: [0.34, -0.4, -0.7], rot: [-8, -24, -4],
    swing: {time: 0.28, contact: 0.4, keys: [key(0, Z, Z), key(0.4, [-0.1, 0, -0.1], [-34, 0, 10]), key(1, Z, Z)]},
    use: USE_LITTLE},
  // the bare hand: a skin-coloured arm from the lower right that jabs forward when you punch. length: arm length as a multiple of its width
  fist: {size: 0.16, length: 3.4, depth: 0, grip: null, pos: [0.36, -0.36, -0.34], rot: [14, 12, 0],
    swing: {time: 0.2, contact: 0.4, keys: [key(0, Z, Z), key(0.4, [-0.1, 0.05, -0.2], [-4, 8, 0]), key(1, Z, Z)]},
    use: {pos: [0, 0.01, 0], rot: [-3, 0, 0]}},
  // everything else that is flat (materials, ammo, plants, armour): the icon slab held in front, turned to catch the light
  flat: {size: 0.3, depth: 1, grip: [0.5, 0.62], pos: [0.42, -0.36, -0.68], rot: [-6, -26, 4],
    swing: {time: 0.25, contact: 0.4, keys: [key(0, Z, Z), key(0.4, [-0.06, -0.05, -0.1], [-22, 0, 0]), key(1, Z, Z)]},
    use: USE_LITTLE},
};

addMilitaryPoses(POSES); // the gun poses of the military module (military/poses.js)
addArsenalPoses(POSES); // the arsenal weapons and the grenade (arsenal/poses.js)
// a linking book: held upright in the lower right, cover toward you and spine on the left; it opens on its hinge (ages/bookrig.js) and the open book moves to the middle
POSES.book = {size: 0.5, depth: 0, grip: null, pos: [0.42, -0.2, -0.7], rot: [64, -24, 6], open: {pos: [-0.2, 0.1, 0.06], rot: [-34, 18, 0]},
  swing: {time: 0.2, contact: 0.4, keys: [key(0, Z, Z), key(0.4, [-0.02, 0.02, -0.04], [-6, 0, 0]), key(1, Z, Z)]},
  use: {pos: [0, 0, 0], rot: [0, 0, 0]}};
POSES.portalgun = PORTAL_GUN_POSE; // the Portal Gun: a 3D model of its own, barrel on the crosshair (portalgun/model.js)
/** Items with a 3D model of their own instead of the extruded icon, by hold category: (size) => {obj, tints, ...}. */
/**
 * Query (allocates). A linking book for the hand: its rig (ages/bookrig.js), scaled so the book's longest side is `size` blocks and
 * centred on the middle of the closed book. Returns {obj, tints, rig}.
 */
function buildBookModel(size, it) {
  const rig = new BookRig(bookArt(it.age ?? it.emblem, {cover: it.icon.c1, trim: it.icon.c2})), unit = size / BOOK_SIZE.l, wrap = new THREE.Group();
  rig.group.scale.setScalar(unit); rig.group.position.y = -BOOK_SIZE.h / 2 * unit;
  wrap.add(rig.group);
  return {obj: wrap, tints: rig.tints, rig};
}
const OWN_MODELS = {portalgun: buildPortalGunModel};

/** Gadget keys by hold: aimed, held up facing the view, pointed like a wand, held upright. Other gadgets are held flat. */
const AIM_GADGETS = new Set(["reel_hook"]);
const LENS_ITEMS = new Set(["lens", "pointer"]);
const WAND_ITEMS = new Set(["glimmer_wand"]);
const UPRIGHT_GADGETS = new Set(["hand_lantern", "glow_stick", "pail", "water_pail", "lava_pail"]);
/** Block items held upright as a hand-drawn sprite. */
const UPRIGHT_BLOCKS = new Set(["torch", "frost_torch", "lantern"]);
/** Grip overrides (share of the icon) for items that are held by a ring or in the middle, not at the bottom. */
const GRIP_OVERRIDES = {hand_lantern: [0.5, 0.5], pail: [0.5, 0.55], water_pail: [0.5, 0.55], lava_pail: [0.5, 0.55]};
/** Tool kinds (the `tool` field of a tool item) to their category. */
const TOOL_CATEGORY = {axe: "axe", pick: "pickaxe", spade: "spade"};

/**
 * Pure function. The hold category of an item.
 *
 * @param {{kind: string, key: string, tool?: string, area?: number, block?: number}} it - item definition
 * @returns {"sword"|"axe"|"pickaxe"|"spade"|"mallet"|"tool"|"wand"|"block"|"food"|"aim"|"lens"|"upright"|"flat"}
 *
 * @example categoryOf({kind: "weapon", key: "iron_sword"}) // "sword"
 * @example categoryOf({kind: "tool", tool: "axe", key: "iron_hatchet"}) // "axe"
 * @example categoryOf({kind: "tool", tool: "pick", area: 1, key: "iron_mallet"}) // "mallet"
 * @example categoryOf({kind: "gun", key: "pebble_pistol"}) // "aim"
 * @example categoryOf({kind: "food", key: "berries"}) // "food"
 * @example categoryOf({kind: "gadget", key: "hand_lantern"}) // "upright"
 * @example categoryOf({kind: "gadget", key: "portal_gun", hold: "portalgun"}) // "portalgun"
 */
export function categoryOf(it) {
  if (it.kind === "weapon") return "sword";
  if (it.kind === "tool") return it.area ? "mallet" : TOOL_CATEGORY[it.tool] ?? "tool";
  if (it.key === "stick" || it.key === "fuse_lighter") return "tool";
  if (it.kind === "gun" && it.pose) return it.pose; // military guns have a pose of their own (military/poses.js)
  if (it.kind === "book") return "book"; // linking books (ages/)
  if (it.hold) return it.hold; // an item that names its hold (the Portal Gun: "portalgun")
  if (it.kind === "gun" || AIM_GADGETS.has(it.key)) return "aim";
  if (LENS_ITEMS.has(it.key)) return "lens";
  if (WAND_ITEMS.has(it.key)) return "wand";
  if (it.kind === "food") return "food";
  if (UPRIGHT_GADGETS.has(it.key)) return "upright";
  if (it.kind === "block") {
    if (UPRIGHT_BLOCKS.has(it.key)) return "upright";
    return boxesOf(it) ? "block" : "flat";
  }
  return "flat";
}

/**
 * Pure function. Smoothstep of x clamped to 0..1.
 * @example smooth(0.5) // 0.5
 */
const smooth = x => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };

/**
 * Pure function. Samples an animation: a smooth curve (cubic Hermite with Catmull-Rom tangents) through the keys. It starts and ends at the first
 * and last key and moves through the ones between without stopping, so a slash flows.
 *
 * @param {Key[]} keys - sorted by t, the first at t = 0 and the last at t = 1
 * @param {number} t - progress, clamped to 0..1
 * @returns {{pos: number[], rot: number[]}} offsets from the rest pose
 *
 * @example sampleTrack([{t: 0, pos: [0, 0, 0], rot: [0, 0, 0]}, {t: 1, pos: [1, 2, 3], rot: [0, 0, 90]}], 0.5).pos // [0.5, 1, 1.5]
 * @example sampleTrack([{t: 0, pos: [0, 0, 0], rot: [0, 0, 0]}, {t: 1, pos: [1, 2, 3], rot: [0, 0, 90]}], 1).rot // [0, 0, 90]
 */
export function sampleTrack(keys, t) {
  const x = Math.min(1, Math.max(0, t));
  let i = 0;
  while (i < keys.length - 2 && x > keys[i + 1].t) i++;
  const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(keys.length - 1, i + 2)];
  const h = k2.t - k1.t, u = h > 0 ? (x - k1.t) / h : 0;
  const h00 = 2 * u ** 3 - 3 * u ** 2 + 1, h10 = u ** 3 - 2 * u ** 2 + u, h01 = -2 * u ** 3 + 3 * u ** 2, h11 = u ** 3 - u ** 2;
  const channel = (name, a) => {
    const slope = (p, q) => q.t === p.t ? 0 : (q[name][a] - p[name][a]) / (q.t - p.t);
    const m1 = (i === 0 ? slope(k1, k2) : slope(k0, k2)) * h, m2 = (i + 1 === keys.length - 1 ? slope(k1, k2) : slope(k1, k3)) * h;
    return h00 * k1[name][a] + h10 * m1 + h01 * k2[name][a] + h11 * m2;
  };
  return {pos: [0, 1, 2].map(a => channel("pos", a)), rot: [0, 1, 2].map(a => channel("rot", a))};
}

/** Pure function. A unit-per-pixel box geometry with a colour attribute that darkens its sides (so a slab reads as solid). */
function shadedCube(width, depth) {
  const g = new THREE.BoxGeometry(width, width, depth), colors = [];
  for (let face = 0; face < FACE_SHADE.length; face++) for (let v = 0; v < 4; v++) colors.push(FACE_SHADE[face], FACE_SHADE[face], FACE_SHADE[face]);
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return g;
}

export class Hand {
  /**
   * @param {THREE.Scene} scene - the renderer's hand scene
   * @param {Uint8Array} tileData - RGBA of every tile layer, from the renderer
   */
  constructor(scene, tileData) {
    this.scene = scene; this.tileData = tileData;
    this.group = new THREE.Group();   // placed in front of the camera
    this.pivot = new THREE.Group();   // turned about the grip
    this.group.add(this.pivot);
    scene.add(this.group);
    this.model = null; this.itemId = -1; this.wantId = 0; // -1: nothing built yet, so the first frame builds the bare hand or the item
    this.sleeve = null; // colours of the worn chest piece on the bare arm (setSleeve)
    this.cache = new Map();
    this.swing = 0; this.eat = 0; this.reload = 0; this.sinceShot = Infinity; this.reloadTotal = 1; this.equip = 1; this.bobPhase = 0; this.bobAmount = 0; this.use = 0;
    this.freeze = false; // tests: stops the timers so a pose can be photographed
    this.euler = new THREE.Euler(0, 0, 0, "YXZ");
    this.dustColor = new THREE.Color(); this.inspect = 0;
    this.poses = POSES; // tests tune the table through this
  }

  /**
   * Query. An item's model (itemmesh.js) at `size` blocks wide in a group of its own: a block centred, an extruded icon with its grip
   * (share of the icon, x from the left, y from the top) at the origin. Returns {obj, tints}.
   */
  buildItem(itemId, size, depth, grip) {
    if (items[itemId].kind === "book") return buildBookModel(size, items[itemId]); // a linking book is a rig that opens (ages/bookrig.js)
    const model = itemModel(this.tileData, itemId, depth), mat = metalizeBasic(itemMaterial(model)), mesh = new THREE.Mesh(model.geometry, mat), group = new THREE.Group();
    setBasicMetal(mat, metalKindOfItem(items[itemId].key)); // a tool or weapon of iron, gold, copper: a sky and sun reflection (shaders/metalbasic.js)
    mesh.scale.setScalar(size);
    if (grip) mesh.position.set(-(grip[0] - 0.5) * size, (grip[1] - 0.5) * size, 0);
    group.add(mesh);
    return {obj: group, tints: [{mat, shade: 1}]};
  }

  /** Query. The bare hand: an arm that points forward from the lower right, in the sleeve of the worn chest piece if there is one. */
  buildFist(pose) {
    const length = pose.size * pose.length, geometry = shadedCube(pose.size, length), colors = geometry.getAttribute("color");
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, colors.getX(i) * SKIN[0], colors.getY(i) * SKIN[1], colors.getZ(i) * SKIN[2]);
    geometry.translate(0, 0, -length / 2); // the shoulder end is at the origin, the arm reaches forward to the fist
    const mat = new THREE.MeshBasicMaterial({vertexColors: true}), obj = new THREE.Mesh(geometry, mat), tints = [{mat, shade: 1}];
    if (this.sleeve) {
      const long = length * SLEEVE_LENGTH, wide = pose.size * SLEEVE_WIDEN;
      for (const [hex, from, to] of [[this.sleeve.c1, 0, 1 - CUFF_SHARE], [this.sleeve.c2 ?? this.sleeve.c1, 1 - CUFF_SHARE, 1]]) {
        const g = shadedCube(wide, long * (to - from)), m = new THREE.MeshBasicMaterial({vertexColors: true}), c = new THREE.Color(hex);
        g.translate(0, 0, -long * (from + to) / 2);
        obj.add(new THREE.Mesh(g, m));
        tints.push({mat: m, shade: 1, color: c});
      }
    }
    return {obj, tints};
  }

  /**
   * Command. Dresses the bare arm in the worn chest piece's colours (armor/look.js `sleeveOf`); null for a bare arm. Rebuilds the arm only
   * when the sleeve changed.
   * @param {{c1: string, c2: string|null}|null} sleeve
   */
  setSleeve(sleeve) {
    if (sleeve?.c1 === this.sleeve?.c1 && sleeve?.c2 === this.sleeve?.c2) return;
    this.sleeve = sleeve;
    const old = this.cache.get(0);
    if (!old) return;
    this.cache.delete(0);
    if (this.model === old) { this.pivot.remove(old.obj); this.model = this.build(0); this.pivot.add(this.model.obj); }
    old.obj.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  }

  /** Query. The model of an item id (0: the bare hand), cached: {obj, tints, category}. */
  build(itemId) {
    if (this.cache.has(itemId)) return this.cache.get(itemId);
    const it = itemId ? items[itemId] : null, category = it ? categoryOf(it) : "fist", pose = this.poses[category];
    const voxel = gunModelOf(it); // guns are 3D voxel models with a named muzzle, case port and sight line (arsenal/gunsmith.js)
    const made = !it ? this.buildFist(pose) : voxel ? buildGun(voxel, pose.size, pose.grip) : OWN_MODELS[category] ? OWN_MODELS[category](pose.size) : this.buildItem(itemId, pose.size, pose.depth, category === "block" ? null : GRIP_OVERRIDES[it.key] ?? pose.grip);
    const model = {...made, category, points: voxel};
    if (pose.ads && it.kind === "gun") model.use = raisedOffset(it, pose); // right click raises a gun to its own sight line (arsenal/sights.js)
    this.cache.set(itemId, model);
    return model;
  }

  /** Query. How far a gun is raised to its sights (0..1; 0 for anything that has no sights). */
  raised() { return this.model?.use ? this.use : 0; }

  /** Command. Opens (true) or closes (false) a linking book in the hand; the hinge animation of its rig plays. */
  setBookOpen(open) { this.bookOpen = open; }

  /** Command. Asks for an item (id 0 or null for an empty hand). The old one lowers first, then the new one rises. */
  setItem(itemId) { this.wantId = itemId ?? 0; }

  /** Query. The pose table entry of the shown item, or undefined for an empty hand. */
  get pose() { return this.model && this.poses[this.model.category]; }

  /** Query. Seconds one swing of the shown item takes (0 for an empty hand). */
  swingTime() { return this.pose?.swing.time ?? 0; }

  /** Query. Seconds from the start of a swing until the blow lands (for the hit pause and the camera nudge). */
  contactDelay() { const s = this.pose?.swing; return s ? s.time * s.contact : 0; }

  /** Command. Starts a swing (mining, striking, placing, firing). A swing already well along is followed by the next at once. */
  swingNow() {
    const time = this.swingTime();
    if (this.swing <= 0 || 1 - this.swing / time >= SWING_CHAIN_AT) this.swing = time;
    this.sinceShot = 0; // a gun's pump, bolt or slide moves after the shot (arsenal/rig.js afterShot)
  }

  /** Command. Starts the reload animation of a gun (`total` seconds; the pose needs a `reload` entry). */
  reloadNow(total, o = {}) {
    if (!this.pose?.reload && !this.model?.points?.rig) return;
    this.reload = total; this.reloadTotal = total; this.reloadPeriod = o.period ?? null; this.reloadEmpty = !!o.empty;
  }

  /** Command. Starts the inspect turn of the held item (weapons/skins.js); a swing or a reload ends it. */
  inspectNow() { if (this.model && this.equip === 0) this.inspect = INSPECT_TIME; }

  /** Command. How bright a gun's glow part is (1 normal; the Volt Lance brightens it while charging). */
  setGlow(k) { for (const t of this.model?.tints ?? []) if (t.glow) t.shade = k; }

  /**
   * Command. Moves a gun model's parts for this frame: the reload rig while reloading (and the off hand that works it), else the motion
   * right after a shot (arsenal/rig.js). Keeps the parts' frame in `rigNow` for the penguin's gun in third person.
   */
  poseRig() {
    const gm = this.model.points, pose = this.pose;
    const frame = this.reload > 0 && gm.rig ? rigFrame(gm.rig, gm, 1 - this.reload / this.reloadTotal, {period: this.reloadPeriod, seconds: this.reloadTotal - this.reload, empty: this.reloadEmpty}) : null;
    const parts = frame ? frame.parts : gm.after ? afterShot(gm.after, this.sinceShot) : {};
    applyParts(this.model.parts, parts, pose.size);
    this.rigNow = {itemId: this.itemId, parts, size: pose.size};
    (this.offHand ??= new OffHand(this.pivot)).show(frame, gm, pose, this.sleeve);
  }

  /** Command. Starts the eating animation (food only). */
  eatNow() { if (this.pose?.eat) this.eat = this.pose.eat.time; }

  /** Command (tests). Puts the swing or the eating at progress t (0..1); with `freeze` it stays there. */
  holdPhase(kind, t) {
    if (kind === "swing") this.swing = this.swingTime() * (1 - t);
    else this.eat = (this.pose?.eat?.time ?? 0) * (1 - t);
  }

  /** Command. Switches the shown model once the hand is fully lowered. */
  swapModel() {
    if (this.model) this.pivot.remove(this.model.obj);
    this.itemId = this.wantId;
    this.model = this.build(this.itemId);
    if (this.model) this.pivot.add(this.model.obj);
    this.swing = 0; this.eat = 0; this.reload = 0;
    this.model?.rig?.jump(0); this.bookOpen = false; // a book comes up closed
  }

  /**
   * Command. Places the hand in front of the camera and animates it.
   * @param {THREE.Camera} camera
   * @param {number} dt
   * @param {{speed: number, sprint: number, grounded: boolean, using: boolean, light: number, visible?: boolean}} s - horizontal speed (blocks/s), sprint blend 0..1, standing on the ground, holding the use button, 0..1 light on the hand, false to hide the hand (title screen, a map in hand)
   */
  update(camera, dt, s) {
    if (this.freeze) dt = 0;
    // equip: lower the old item, swap at the bottom, raise the new one
    if (this.itemId !== this.wantId) {
      this.equip = this.model ? Math.min(1, this.equip + dt / LOWER_TIME) : 1;
      if (this.equip >= 1) this.swapModel();
    } else this.equip = Math.max(0, this.equip - dt / RAISE_TIME);
    this.swing = Math.max(0, this.swing - dt); this.eat = Math.max(0, this.eat - dt); this.reload = Math.max(0, this.reload - dt); this.sinceShot += dt;
    this.inspect = this.swing > 0 || this.reload > 0 || this.equip > 0 ? 0 : Math.max(0, this.inspect - dt);
    const moving = s.grounded ? Math.min(1, s.speed / BOB_FULL_SPEED) : 0;
    this.bobAmount += (moving - this.bobAmount) * Math.min(1, dt * USE_RATE);
    this.bobPhase += s.speed * dt * BOB_RATE * (1 + SPRINT_BOB_FASTER * s.sprint);
    this.use += ((s.using ? 1 : 0) - this.use) * Math.min(1, dt * USE_RATE);
    this.group.visible = !!this.model && s.visible !== false;
    if (this.model?.parts) this.poseRig(); else { this.rigNow = null; if (this.offHand) this.offHand.group.visible = false; } // also for the penguin's gun in third person
    if (!this.group.visible) return;
    const pose = this.pose, raised = this.raised(), bob = this.bobAmount * (1 + SPRINT_BOB_BIGGER * s.sprint) * (1 - raised); // a raised gun holds still on its sights
    const local = new THREE.Vector3(Math.cos(this.bobPhase) * BOB_SIDE * bob, Math.abs(Math.sin(this.bobPhase)) * BOB_UP * bob, 0), rot = [0, 0, 0];
    const add = (offset, weight = 1) => { for (let a = 0; a < 3; a++) { local.setComponent(a, local.getComponent(a) + offset.pos[a] * weight); rot[a] += offset.rot[a] * weight; } };
    add(pose);
    if (this.swing > 0) add(sampleTrack(pose.swing.keys, 1 - this.swing / pose.swing.time));
    if (this.eat > 0) add(sampleTrack(pose.eat.keys, 1 - this.eat / pose.eat.time));
    const hold = this.reload > 0 && this.model.points?.rig?.hold; // a rigged gun turns so its reload shows (arsenal/rig.js)
    if (hold) add(hold, holdWeight(1 - this.reload / this.reloadTotal));
    else if (this.reload > 0 && pose.reload) add(sampleTrack(pose.reload.keys, 1 - this.reload / this.reloadTotal));
    if (this.inspect > 0) add(sampleTrack(INSPECT_KEYS, 1 - this.inspect / INSPECT_TIME));
    const rig = this.model.rig; if (rig) { rig.setTarget(this.bookOpen ? 1 : 0); rig.update(dt); if (pose.open) add(pose.open, rig.open); }
    add(this.model.use ?? pose.use, this.use); add(SPRINT_POSE, s.sprint * (1 - raised)); add(EQUIP_DROP, smooth(this.equip));
    camera.updateMatrixWorld();
    this.group.position.copy(local.applyMatrix4(camera.matrixWorld));
    this.group.quaternion.copy(camera.quaternion);
    this.euler.set(rot[0] * DEG, rot[1] * DEG, rot[2] * DEG);
    this.pivot.quaternion.setFromEuler(this.euler);
    this.pivot.scale.z = this.model.points ? 1 : 1 - (1 - SIGHT_THICKNESS) * raised; // an extruded icon seen end-on on its sights is slimmed; a voxel model is slim already
    const skin = s.skin ?? null; // a camo skin paints the gun (weapons/camoshader.js)
    const dust = s.dirt > 0 ? this.dustColor.set(...handTint(s.dirt)) : null; // moon dust on the glove (space/dustrules.js)
    for (const {mat, shade, color, glow} of [...this.model.tints, ...(this.offHand?.tints ?? [])]) { if (color) mat.color.copy(color).multiplyScalar(shade * s.light); else mat.color.setScalar(shade * (glow ? 1 : s.light)); if (!color && !glow) setCamo(mat, skin); if (dust && !glow) mat.color.multiply(dust); } // a glow part shines whatever the light
  }
}
