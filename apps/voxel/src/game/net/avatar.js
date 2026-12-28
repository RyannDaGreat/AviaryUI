/**
 * Remote players as penguin avatars: a box model tinted with the player's colour, a name tag, walking, sneaking, sprinting,
 * swimming and flying poses, a swing, and the held item in the right flipper. Positions come from interpolation tracks (codec.js),
 * so movement stays smooth between the 12 updates a second that arrive.
 */
import * as THREE from "three";
import {keepAcrossWorlds} from "../scope.js";
import {part} from "../animals.js";
import {skinGeometry, skinBasicMaterial} from "../skins/index.js";
import "../skins/specs.js"; // registers the penguin skin
import {separatedModel} from "../zfight/separate.js";
import {Hand} from "../hand.js";
import {skyState} from "../render.js";
import {clamp} from "../noise.js";
import {FLAG, hasFlag, Track, INTERP_DELAY} from "./codec.js";
import {addArmorParts, setArmor, shadeArmor, disposeArmor} from "../armor/look.js";
import {applyParts, partsOf} from "../arsenal/gunsmith.js";
import {PLAYER} from "../player.js";
import {CartMesh} from "../rails/cartmesh.js";
import {buildRowboat, disposeRowboat, restOars, seatOffset, SEAT_EYE} from "../boats/model.js";
import {minLightScale} from "../brightness.js";

/** Whole-model scale: the box penguin is 1.5 blocks tall, the player hit box 1.8. */
const AVATAR_SCALE = 1.15;
/** Name tag: canvas size, font size (pixels), size in blocks, and height above the feet in blocks. */
const TAG_CANVAS = [256, 48], TAG_FONT_PX = 30, TAG_SIZE = [1.28, 0.24], TAG_HEIGHT = 2.1;
/** Name tag background (translucent dark) and text colour. */
const TAG_BACKGROUND = "rgba(10, 12, 18, 0.62)", TAG_TEXT = "#ffffff";
/** Walk cycle: phase per block walked, and the speed (blocks/s) at which the swing is full. */
const WALK_PHASE = 3.2, WALK_FULL_SPEED = 4.5;
/** Seconds of a swing and how far (radians) the flipper rises. */
const SWING_TIME = 0.28, SWING_ANGLE = 1.9;
/** Lean (radians, negative leans forward) while sprinting, sneaking, swimming and gliding. */
const LEAN = {sprint: -0.3, sneak: -0.35, glide: -0.9, fly: -0.45, tread: -0.2};
/** A fast swimmer (in water and sprinting) lies along the look direction, never quite upright or upside down (radians from those). */
const SWIM_LEAN_MARGIN = 0.25;
/** Leaf glider on the back: wing span and chord (blocks), the pivot of each wing at the shoulder blade (x is mirrored), and its leaf and spine colours. */
const WING_SPAN = 0.9, WING_CHORD = 0.38, WING_THICK = 0.035, WING_PIVOT = [0.02, 0.95, 0.3], LEAF_GREEN = "#5fae45", LEAF_SPINE = "#a0723e";
/** Wing angles (radians, for the right wing; the left mirrors them): folded they hang down the back, flat against it; open they spread out, tilted up and swept back. */
const WING_FOLDED = {z: -Math.PI / 2, y: Math.PI / 2}, WING_OPEN = {z: 0.12, y: -0.55};
/** Open wings stretch to this many times their folded chord (a wider leaf). */
const WING_OPEN_CHORD = 1.7;
/** How fast the wings open and close (1 / seconds). */
const WING_RATE = 7;
/**
 * Hang glider: the sail is a delta wing of strips (the voxel look of a triangle): wingspan (blocks) and chord, how many strips, the sail's height over the feet, the keel's
 * thickness, and how far (radians) the sail follows the look pitch up and down.
 */
const HANG_SPAN = 3.2, HANG_CHORD = 2.2, HANG_STRIPS = 5, HANG_HEIGHT = 1.9, HANG_THICK = 0.05, HANG_PITCH = [-1.2, 0.6];
/** The avatar is hidden this many blocks from the camera: beyond the view distance there is no world to stand in. */
const HIDE_DISTANCE = 220;
/** A rower sits this far (blocks) above where its body is pinned: the body is pinned so its eye lands SEAT_EYE over the seat (boats/index.js pin). */
const SEAT_LIFT = PLAYER.eye - SEAT_EYE;
/** A seated avatar (sled, helm seat, furniture): the body sinks this far (blocks), the feet point forward (radians) and the flippers rest at this angle. */
const SIT_DROP = 0.3, SIT_FEET = -1.35, SIT_FLIPPER = -0.35;
/** A sitting avatar rows: the flippers swing at this rate (radians per second of the clock) and this far (radians) while the boat moves. */
const ROW_RATE = 6, ROW_SWING = 0.7;
/** How far (blocks) above the cart's track point a rider's feet are pinned (rails/runtime.js FEET). */
const CART_FEET = 0.12;
/** Pure function. A vector of length 1 along the same way (the down-pointing default when it has no length). @example unit([0, 3, 4]) // [0, 0.6, 0.8] */
const unit = v => { const n = Math.hypot(...v); return n > 0 ? v.map(c => c / n) : [0, 1, 0]; };
/** Brightest the avatar is drawn at night, as a share of full light (so a player in the dark is still seen). */
const MIN_LIGHT = 0.3;
/** Held item size in blocks (first-person models are 0.3 to 0.6; the avatar's flipper is longer). */
const HELD_SCALE = 1.25;
/** Resting hold pose of the item in the flipper: euler angles (radians) per hand category, and where the item sits at the flipper tip. */
const HELD_POSE = {
  tool: [0.3, 0, 0.35], wand: [-0.9, 0, 0.2], portalgun: [0.7, 0, 0], block: [0.2, 0.6, 0], food: [0.4, 0, 0], aim: [0, 1.5, 0], lens: [0.1, 0, 0], upright: [0.1, 0, 0], flat: [0.3, 0, 0.1],
};
const HELD_OFFSET = [0, -0.52, -0.14];
/** How far the right flipper is raised forward while an item is in hand (radians). */
const HOLD_RAISE = -0.85;

/** Pure function. The part list of a penguin avatar in a player colour (the scarf and cap stripe take it). */
export function penguinParts(color) {
  return [
    part("footL", "root", [0.22, 0.1, 0.32], [-0.17, 0.1, 0], [0, -0.05, -0.05], "#f08a2a"),
    part("footR", "root", [0.22, 0.1, 0.32], [0.17, 0.1, 0], [0, -0.05, -0.05], "#f08a2a"),
    part("lean", "root", [0.01, 0.01, 0.01], [0, 0.55, 0], [0, 0, 0], "#000000", {hidden: true}),
    part("body", "lean", [0.8, 1.0, 0.56], [0, -0.43, 0], [0, 0.5, 0], "#252a38"),
    part("belly", "body", [0.6, 0.78, 0.06], [0, 0.46, -0.29], [0, 0, 0], "#f2f2ee"),
    part("scarf", "body", [0.86, 0.14, 0.62], [0, 0.95, 0], [0, 0, 0], color),
    part("flipL", "body", [0.1, 0.56, 0.3], [-0.45, 0.85, 0], [0, -0.26, 0], "#1e222e"),
    part("flipR", "body", [0.1, 0.56, 0.3], [0.45, 0.85, 0], [0, -0.26, 0], "#1e222e"),
    part("head", "body", [0.58, 0.46, 0.52], [0, 1.0, 0], [0, 0.22, 0], "#252a38"),
    part("cap", "head", [0.6, 0.09, 0.54], [0, 0.4, 0], [0, 0, 0], color),
    part("beak", "head", [0.2, 0.1, 0.22], [0, 0.12, -0.36], [0, 0, 0], "#f08a2a"),
    part("eyeL", "head", [0.09, 0.11, 0.03], [-0.14, 0.2, -0.27], [0, 0, 0], "#ffffff"),
    part("eyeR", "head", [0.09, 0.11, 0.03], [0.14, 0.2, -0.27], [0, 0, 0], "#ffffff"),
    part("pupL", "eyeL", [0.04, 0.06, 0.03], [0, 0, -0.01], [0, 0, 0], "#10121a"),
    part("pupR", "eyeR", [0.04, 0.06, 0.03], [0, 0, -0.01], [0, 0, 0], "#10121a"),
    part("hold", "flipR", [0.01, 0.01, 0.01], HELD_OFFSET, [0, 0, 0], "#000000", {hidden: true}),
    part("hangWing", "root", [0.01, 0.01, 0.01], [0, HANG_HEIGHT, 0], [0, 0, 0], "#000000", {hidden: true}),
    part("hangFrameKeel", "hangWing", [0.1, 0.1, HANG_CHORD], [0, -0.07, 0], [0, 0, 0], "#a0723e"),
    part("hangFrameBar", "hangWing", [HANG_SPAN, 0.07, 0.07], [0, -0.07, HANG_CHORD * 0.15], [0, 0, 0], "#a0723e"),
    ...Array.from({length: HANG_STRIPS}, (_, i) => { // strip i spans (i + 1) / HANG_STRIPS of the wingspan, nose to tail
      const w = HANG_CHORD / HANG_STRIPS;
      return part(`hangSail${i}`, "hangWing", [HANG_SPAN * (i + 1) / HANG_STRIPS, HANG_THICK, w], [0, 0, (i + 0.5) * w - HANG_CHORD / 2], [0, 0, 0], i % 2 ? "#f2f2ee" : color);
    }),
    ...["L", "R"].flatMap(side => {
      const s = side === "L" ? -1 : 1;
      return [
        part(`wing${side}`, "body", [WING_SPAN, WING_THICK, WING_CHORD], [s * WING_PIVOT[0], WING_PIVOT[1], WING_PIVOT[2]], [s * WING_SPAN / 2, 0, WING_CHORD / 2 - 0.05], LEAF_GREEN),
        part(`wing${side}Spine`, `wing${side}`, [WING_SPAN, WING_THICK * 1.6, WING_THICK * 2.2], [0, 0, 0], [s * WING_SPAN / 2, 0.012, -0.04], LEAF_SPINE),
      ];
    }),
  ];
}

/**
 * Command. Builds the three.js object of an avatar.
 *
 * @param {string} color - player colour, "#rrggbb"
 * @returns {{group: THREE.Group, parts: Record<string, THREE.Object3D>, material: THREE.MeshBasicMaterial, armor: object}} armor: the worn-armour boxes (armor/look.js), hidden until set
 */
export function buildPenguin(color) {
  const material = skinBasicMaterial(); // vertex colours with the feather skin (skins/specs.js PENGUIN); `color` stays the light
  const group = new THREE.Group(), parts = {root: group};
  for (const p of separatedModel(penguinParts(color))) { // layers that shared a plane are moved apart (zfight/separate.js)
    const node = new THREE.Object3D();
    node.position.set(...p.pivot);
    if (!p.hidden) {
      const geometry = skinGeometry(null, {kind: "player", part: p.name, size: p.size, hex: p.hex, shade: true, scale: AVATAR_SCALE}); // shared by every avatar in this colour
      const mesh = new THREE.Mesh(geometry, material); mesh.position.set(...p.offset); node.add(mesh);
    }
    parts[p.parent].add(node);
    parts[p.name] = node;
  }
  const armor = addArmorParts(parts);
  group.scale.setScalar(AVATAR_SCALE);
  return {group, parts, material, armor};
}

/**
 * Command. A name tag: a sprite with the name on a translucent plate, in the player's colour.
 *
 * @param {string} name
 * @param {string} color
 * @returns {THREE.Sprite}
 */
export function buildNameTag(name, color) {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = TAG_CANVAS;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = TAG_BACKGROUND;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = color;
  ctx.fillRect(0, canvas.height - 6, canvas.width, 6);
  ctx.font = `bold ${TAG_FONT_PX}px monospace`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = TAG_TEXT;
  ctx.fillText(name, canvas.width / 2, canvas.height / 2 - 2, canvas.width - 12);
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = texture.minFilter = THREE.LinearFilter; texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({map: texture, transparent: true, depthWrite: false}));
  sprite.scale.set(...TAG_SIZE, 1);
  sprite.position.y = TAG_HEIGHT;
  return sprite;
}

/** Command. Frees the textures and materials of an avatar. */
function disposeAvatar(a) {
  a.model.group.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); }); // skinned boxes are shared (skins/index.js)
  a.model.material.dispose(); disposeArmor(a.model.armor);
  a.tag.material.map.dispose(); a.tag.material.dispose();
}

export class Avatars {
  /**
   * @param {import("../game.js").Game} game
   */
  constructor(game) {
    this.game = game;
    this.group = keepAcrossWorlds(new THREE.Group()); // made once at the first online world, used by every world after it (scope.js)
    game.renderer.scene.add(this.group);
    /** @type {Map<number, object>} */
    this.list = new Map();
    /** The local player's own avatar (third person), made on first use. */
    this.me = null;
    this.itemHand = new Hand(new THREE.Scene(), game.renderer.tileData); // only used to build item models; never drawn in first person
    this.itemModels = new Map();
  }

  /**
   * Command. Adds a player's avatar (or replaces it when the name or colour changed).
   *
   * @param {number} id
   * @param {{name: string, color: string}} info
   */
  add(id, {name, color}) {
    const old = this.list.get(id);
    if (old && old.name === name && old.color === color) return;
    if (old) this.remove(id);
    this.list.set(id, this.makeEntry(id, name, color));
  }

  /** Command. Builds an avatar entry (model, name tag and animation state) and puts the model in the scene. */
  makeEntry(id, name, color) {
    const model = buildPenguin(color), tag = buildNameTag(name, color);
    this.group.add(model.group);
    model.group.add(tag);
    tag.scale.multiplyScalar(1 / AVATAR_SCALE); tag.position.y = TAG_HEIGHT / AVATAR_SCALE;
    return {id, name, color, model, tag, track: new Track([3, 4, 5]), flags: 0, item: 0, shownItem: 0, heldObj: null, phase: 0, swing: 0, swingFlag: false, lastPos: null, speed: 0, age: 0, seen: false, glider: false, wingOpen: 0};
  }

  /**
   * Command. Draws the local player as a penguin (third-person camera). The avatar is made on first use, without a name tag.
   * Poses it from the same code as the remote players: walk, sneak, sprint, swim, fly, glide, swing, eat, and the held item.
   *
   * @param {object|null} s - null hides it; else {x, y, z (feet), yaw, pitch, flags (FLAG bits), item (id), speed (blocks/s along the ground), glider (worn), color, armor (armor/look.js wornLook)}
   * @param {number} dt - seconds
   */
  updateSelf(s, dt) {
    if (!s) { if (this.me) this.me.model.group.visible = false; return; }
    const a = this.me ??= this.makeEntry(-1, "", s.color);
    a.tag.visible = false;
    const g = a.model.group;
    g.visible = true; g.position.set(s.x, s.y + (hasFlag(s.flags, FLAG.boat) ? SEAT_LIFT : 0), s.z); g.rotation.y = s.yaw;
    a.age += dt; a.speed = s.speed; a.flags = s.flags; a.item = s.item; a.glider = s.glider;
    setArmor(a.model.armor, s.armor ?? null);
    this.poseJoints(a, dt, s.pitch);
    if (s.rig && a.heldObj) applyParts(partsOf(a.heldObj), s.rig.parts, s.rig.size); // the gun's moving parts reload in third person too (arsenal/rig.js)
    this.shade(a, s.x, s.y, s.z);
  }

  /** Command. Lights an avatar by the light where it stands (a player in the dark is still seen). */
  shade(a, x, y, z) {
    const least = MIN_LIGHT * minLightScale(), day = least + (1 - least) * skyState(this.game.timeOfDay).day;
    const l = this.game.world.getLight(Math.floor(x), Math.floor(y + 1), Math.floor(z));
    const lit = clamp(Math.max(l.sky / 15 * day, l.block / 15), least, 1);
    a.model.material.color.setRGB(lit, lit, lit);
    shadeArmor(a.model.armor, lit);
  }

  /** Command. Removes an avatar. */
  remove(id) {
    const a = this.list.get(id);
    if (!a) return;
    this.group.remove(a.model.group); disposeAvatar(a);
    a.cart?.dispose();
    if (a.boat) { this.group.remove(a.boat.group); disposeRowboat(a.boat); }
    this.list.delete(id);
  }

  /** Command. Removes every avatar. */
  clear() { for (const id of [...this.list.keys()]) this.remove(id); }

  /**
   * Command. Records a pose snapshot for an avatar (ignored for unknown players).
   *
   * @param {number} id
   * @param {{x: number, y: number, z: number, yaw: number, pitch: number, flags: number, item: number}} pose
   * @param {number} time - seconds, the clock `update` uses (performance.now() / 1000)
   */
  pose(id, pose, time) {
    const a = this.list.get(id);
    if (!a) return;
    a.track.pushOrJump(time, [pose.x, pose.y, pose.z, pose.yaw, pose.pitch, pose.boatYaw ?? 0, ...pose.cart]);
    a.flags = pose.flags; a.item = pose.item;
  }

  /** Command. What a player wears (armor/look.js wornLook), from their gear message; unknown players are ignored. */
  gear(id, look) { const a = this.list.get(id); if (a) a.armorLook = look; }

  /** Query. The latest known feet position of a player, or null. */
  position(id) {
    const a = this.list.get(id), s = a?.track.samples[a.track.samples.length - 1];
    return s ? s.values.slice(0, 3) : null;
  }

  /** Query. A fresh copy of the model of an item for a flipper, or null for no item. */
  itemObject(itemId) {
    if (!itemId) return null;
    if (!this.itemModels.has(itemId)) {
      const built = this.itemHand.build(itemId);
      for (const {mat, shade} of built.tints) mat.color.setScalar(shade);
      this.itemModels.set(itemId, built);
    }
    const built = this.itemModels.get(itemId), obj = built.obj.clone();
    obj.scale.setScalar(HELD_SCALE);
    obj.rotation.set(...HELD_POSE[built.category] ?? (built.points?.muzzle ? HELD_POSE.aim : HELD_POSE.flat)); // every gun model is aimed (arsenal/gunsmith.js)
    return obj;
  }

  /**
   * Command. Moves and poses every avatar for this frame.
   * @param {number} dt - seconds
   */
  update(dt) {
    const now = performance.now() / 1000, cam = this.game.player.body;
    for (const a of this.list.values()) {
      const v = a.track.at(now - INTERP_DELAY);
      if (!v) { a.model.group.visible = false; continue; }
      const g = a.model.group, [x, y, z, yaw, pitch, boatYaw, ...cartFrame] = v, rows = hasFlag(a.flags, FLAG.boat);
      a.age += dt;
      a.speed = a.lastPos && dt > 0 ? Math.hypot(x - a.lastPos[0], z - a.lastPos[2]) / dt : 0;
      a.lastPos = [x, y, z];
      g.visible = Math.hypot(x - cam.x, z - cam.z) < HIDE_DISTANCE && !hasFlag(a.flags, FLAG.spectator);  // a spectator is not seen (nor its name tag)
      g.position.set(x, y + (rows ? SEAT_LIFT : 0), z); g.rotation.y = yaw;
      this.placeBoat(a, rows && g.visible, [x, y + SEAT_LIFT, z], boatYaw);
      this.placeCart(a, hasFlag(a.flags, FLAG.cart) && g.visible, [x, y, z], cartFrame);
      this.poseJoints(a, dt, pitch);
      setArmor(a.model.armor, a.armorLook ?? null); // what they wear, from their gear message (arsenal/netfx.js)
      this.shade(a, x, y, z);
    }
  }

  /**
   * Command. Shows the rowboat a remote rider sits in (built on first use), or hides it. The hull is put so its seat is under the avatar.
   *
   * @param {object} a - avatar entry
   * @param {boolean} shown
   * @param {number[]} seat - [x, y, z] of the seat surface under the rider
   * @param {number} boatYaw - heading of the boat
   */
  placeBoat(a, shown, seat, boatYaw) {
    if (!shown) { if (a.boat) a.boat.group.visible = false; return; }
    if (!a.boat) { a.boat = buildRowboat(); restOars(a.boat.oars); this.group.add(a.boat.group); }
    const [dx, dy, dz] = seatOffset(boatYaw), b = a.boat;
    b.group.visible = true;
    b.group.position.set(seat[0] - dx, seat[1] - dy, seat[2] - dz);
    b.group.rotation.y = boatYaw;
    const l = this.game.world.getLight(Math.floor(seat[0]), Math.floor(seat[1] + 1), Math.floor(seat[2]));
    b.lit.uniforms.uCell.value.set(l.sky / 15, l.block / 15, 0);
  }

  /**
   * Command. Shows the cart a remote rider sits in (built on first use), or hides it. The rider's body is pinned `CART_FEET` above the track point, so the cart goes that far below along its up.
   *
   * @param {object} a - avatar entry
   * @param {boolean} shown
   * @param {number[]} feet - [x, y, z] of the rider's feet
   * @param {number[]} frame - [tx, ty, tz, ux, uy, uz]: direction of travel and up of the cart (not unit length after blending)
   */
  placeCart(a, shown, feet, frame) {
    if (!shown) { if (a.cart) a.cart.group.visible = false; return; }
    a.cart ??= new CartMesh(this.group);
    a.cart.group.visible = true;
    const t = unit(frame.slice(0, 3)), u = unit(frame.slice(3)), at = feet.map((v, i) => v - u[i] * CART_FEET);
    const l = this.game.world.getLight(Math.floor(at[0]), Math.floor(at[1] + 1), Math.floor(at[2]));
    a.cart.place({p: at, t, u}, 1, Math.max(l.sky / 15, l.block / 15));
  }

  /** Command. Sets the joint angles of one avatar from its flags and speed. */
  poseJoints(a, dt, pitch) {
    const P = a.model.parts, f = a.flags, moving = clamp(a.speed / WALK_FULL_SPEED, 0, 1);
    a.phase += a.speed * dt * WALK_PHASE;
    const swing = Math.sin(a.phase * 2) * moving;
    const swim = hasFlag(f, FLAG.swim), fly = hasFlag(f, FLAG.fly) || hasFlag(f, FLAG.glide), glide = hasFlag(f, FLAG.glide);
    const dead = hasFlag(f, FLAG.dead);
    const swimFast = swim && hasFlag(f, FLAG.sprint); // fast swimming lies flat along the look; treading water stays nearly upright (swim.js)
    const lean = dead ? 0 : swimFast ? clamp(pitch - Math.PI / 2, -Math.PI + SWIM_LEAN_MARGIN, -SWIM_LEAN_MARGIN) : swim ? LEAN.tread : glide ? clamp(pitch - Math.PI / 2, -Math.PI, 0) : fly ? LEAN.fly * moving : hasFlag(f, FLAG.sneak) ? LEAN.sneak : hasFlag(f, FLAG.sprint) && moving > 0.2 ? LEAN.sprint : 0;
    P.lean.rotation.set(lean, 0, dead ? Math.PI / 2 : Math.sin(a.phase * 2) * 0.1 * moving * (swim || fly ? 0 : 1));
    const seated = hasFlag(f, FLAG.seated) && !hasFlag(f, FLAG.boat);
    P.lean.position.y = 0.55 - (hasFlag(f, FLAG.sneak) ? 0.12 : 0) - (dead ? 0.35 : 0) - (seated ? SIT_DROP : 0);
    P.footL.rotation.x = swim || fly ? 0.9 : swing * 0.8; P.footR.rotation.x = swim || fly ? 0.9 : -swing * 0.8;
    P.head.rotation.x = glide || swimFast ? -lean * 0.5 : clamp(pitch, -1.1, 1.1) - lean * 0.6;
    // flippers: paddle when swimming, spread and flap when flying, swing when walking
    const paddle = Math.sin(a.age * 9) * 0.6, flap = Math.sin(a.age * 11) * 0.5;
    if (swim) { P.flipL.rotation.set(0, 0, 0.9 + paddle); P.flipR.rotation.set(0, 0, -0.9 - paddle); }
    else if (glide) { P.flipL.rotation.set(0, 0, 0.12); P.flipR.rotation.set(0, 0, -0.12); } // arms tucked in: the wings do the work
    else if (fly) { P.flipL.rotation.set(0, 0, 1.35 + flap); P.flipR.rotation.set(0, 0, -1.35 - flap); }
    else { P.flipL.rotation.set(-swing * 0.6, 0, 0.08); P.flipR.rotation.set(swing * 0.6, 0, -0.08); }
    // an item in hand lifts the right flipper forward; a swing chops it down and up
    if (hasFlag(f, FLAG.swing) && !a.swingFlag) a.swing = SWING_TIME;
    a.swingFlag = hasFlag(f, FLAG.swing);
    a.swing = Math.max(0, a.swing - dt);
    const strike = a.swing > 0 ? Math.sin(Math.PI * (1 - a.swing / SWING_TIME)) : 0;
    if (seated) { P.footL.rotation.x = P.footR.rotation.x = SIT_FEET; P.flipL.rotation.set(SIT_FLIPPER, 0, 0.08); P.flipR.rotation.set(SIT_FLIPPER, 0, -0.08); } // the feet stick out in front, the flippers rest
    else if (hasFlag(f, FLAG.boat)) { // rowing: sits, the flippers pull together while the boat moves
      const pull = Math.sin(a.age * ROW_RATE) * moving * ROW_SWING;
      P.footL.rotation.x = P.footR.rotation.x = 0;
      P.flipL.rotation.set(-0.5 + pull, 0, 0.08); P.flipR.rotation.set(-0.5 + pull, 0, -0.08);
    } else if (!swim && !fly) {
      const raise = a.item ? HOLD_RAISE : 0, eat = hasFlag(f, FLAG.eat) ? -1.2 + Math.sin(a.age * 14) * 0.15 : 0;
      P.flipR.rotation.x = raise + eat - strike * SWING_ANGLE * (a.item ? 0.8 : 1) + (a.item ? 0 : swing * 0.6);
    }
    // the leaf glider: worn folded on the back, spread while gliding (a remote player shows it only while gliding)
    a.wingOpen += ((glide ? 1 : 0) - a.wingOpen) * Math.min(1, dt * WING_RATE);
    const hanging = hasFlag(f, FLAG.hang);
    P.hangWing.visible = hanging; P.hangWing.rotation.x = clamp(pitch, ...HANG_PITCH);
    const wings = !hanging && (a.glider || glide);
    for (const [side, s] of [["L", -1], ["R", 1]]) {
      const w = P[`wing${side}`], open = a.wingOpen;
      w.visible = wings;
      w.rotation.set(0, s * (WING_FOLDED.y + (WING_OPEN.y - WING_FOLDED.y) * open), s * (WING_FOLDED.z + (WING_OPEN.z - WING_FOLDED.z) * open));
      w.scale.z = 1 + (WING_OPEN_CHORD - 1) * open;
    }
    // the held item
    if (a.item !== a.shownItem) {
      if (a.heldObj) { P.hold.remove(a.heldObj); a.heldObj = null; }
      a.heldObj = this.itemObject(a.item);
      if (a.heldObj) P.hold.add(a.heldObj);
      a.shownItem = a.item;
    }
    if (a.heldObj) a.heldObj.visible = !swim && !fly && !dead;
  }

  /** Command. Frees everything. */
  dispose() {
    this.clear();
    if (this.me) { this.group.remove(this.me.model.group); disposeAvatar(this.me); this.me = null; }
    this.game.renderer.scene.remove(this.group);
  }
}
