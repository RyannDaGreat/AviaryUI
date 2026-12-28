/**
 * Box models of the vignettes: things that move or that are too small and odd for blocks (swings, a hammock, people, a cat, a kite, a note,
 * a basket). They are registered as prop kinds `vg_*` into the prop table of the world finds (finds/propkinds.js), so a second `Props`
 * manager (runtime.js) builds each one when the player is near and calls `update(clock, dt, env)` every frame. Every motion is a pure
 * function of the world clock, plus one eased amplitude for things somebody sits on.
 *
 * A model object is {group, lit, bright, update, pose?, setRidden?}:
 *   pose(out)     writes the world position of the seat surface into `out` {x, y, z} (swings move);
 *   setRidden(b)  tells a swing that somebody sits on it (it swings wider).
 */
import * as THREE from "three";
import {shadedBox, part} from "../animals.js";
import {levelMaterial} from "../shaders/mob.js";
import {buildFigure, skinned} from "../finds/figures.js";
import {PROP_KINDS} from "../finds/propkinds.js";
import {hash01} from "../finds/motion.js";
import {yawOfFacing} from "./scene.js";

/** Draw distance of every vignette model in blocks (a person or a swing is small; far ones are not worth drawing). */
const RADIUS = 80;
/** Rope, wood and cloth tints. */
const ROPE = "#b89a64", WOOD = "#8a6038", DARK_WOOD = "#5a3a22", PAPER = "#f2ead2", INK = "#3a3028";
/** Pendulum: gravity in blocks per second squared, and how fast the amplitude eases toward its target (per second). */
const GRAVITY = 9.8, AMP_EASE = 0.35;
/** Swing amplitude (radians) when empty and when somebody sits. */
const SWING_IDLE = 0.12, SWING_RIDDEN = 0.62;
/** A seated person: legs swing forward by this angle (radians) and the figure sinks so the hips rest on the seat. */
const SIT_LEG = 1.45, SIT_DROP = -0.62;
/** Where the viewer is (set each frame by the runtime): people turn their heads to look at it. */
export const viewer = {x: 0, y: 0, z: 0};

/** Command. A box mesh at an offset (faces shaded by the lit material, or baked for the bright one). */
function box(parent, size, hex, offset, material) {
  const m = new THREE.Mesh(shadedBox(size, hex, !material.isShaderMaterial), material);
  m.position.set(...offset);
  parent.add(m);
  return m;
}

/** Command. A pair of materials shared by the parts of one model: lit (shaders/mob.js; the prop manager writes the light level into its colour) and always bright. */
const materials = () => ({lit: levelMaterial(), bright: new THREE.MeshBasicMaterial({vertexColors: true})});

/** Pure function. A model group placed at a spec's position and facing. */
function placed(spec) {
  const g = new THREE.Group();
  g.position.set(spec.x, spec.y, spec.z);
  g.rotation.y = yawOfFacing(spec.rot ?? 0);
  return g;
}

/**
 * Pure function. The angle of a pendulum at a time: sin wave with the natural period of its length.
 *
 * @param {number} len - length in blocks
 * @param {number} t - seconds
 * @param {number} amp - radians
 * @param {number} phase - radians
 *
 * @example pendulum(2.45, 0, 0.5, 0) // 0
 */
export const pendulum = (len, t, amp, phase) => amp * Math.sin(Math.sqrt(GRAVITY / len) * t + phase);

/**
 * Command. A swing: a board on two ropes from a bar. spec: {x, y, z, rot, len}. (x, y, z) is the middle of the seat's top at rest; the bar
 * is `len` above it; the swing moves along the front (-z of the model).
 */
function makeSwing(spec) {
  const {lit} = materials(), group = placed(spec), len = spec.len ?? 2.45, arm = new THREE.Group(), seat = new THREE.Object3D();
  group.position.y += len;
  group.add(arm);
  box(arm, [0.82, 0.1, 0.34], WOOD, [0, -len - 0.05, 0], lit);
  for (const s of [-1, 1]) box(arm, [0.05, len, 0.05], ROPE, [s * 0.38, -len / 2, 0], lit);
  seat.position.set(0, -len, 0);
  arm.add(seat);
  const phase = hash01(spec.x * 7 + spec.z) * 6.28;
  let amp = SWING_IDLE, target = SWING_IDLE, t = 0;
  const tip = new THREE.Vector3();
  return {group, lit,
    update: (clock, dt) => { t = clock; amp += (target - amp) * Math.min(1, dt * AMP_EASE); arm.rotation.x = pendulum(len, t, amp, phase); },
    setRidden: on => { target = on ? SWING_RIDDEN : SWING_IDLE; },
    pose: out => { group.updateMatrixWorld(true); seat.getWorldPosition(tip); out.x = tip.x; out.y = tip.y; out.z = tip.z; }};
}

/** Command. A tire swing: a dark ring on a rope that turns slowly and swings in a small circle. spec: {x, y, z, rot, len}. (x, y, z) is the middle of the tire's hole bottom. */
function makeTire(spec) {
  const {lit} = materials(), group = placed(spec), len = spec.len ?? 3.2, arm = new THREE.Group(), seat = new THREE.Object3D();
  group.position.y += len;
  group.add(arm);
  box(arm, [0.06, len - 0.3, 0.06], ROPE, [0, -(len - 0.3) / 2, 0], lit);
  const ring = new THREE.Group();
  ring.position.set(0, -len, 0);
  arm.add(ring);
  const TIRE = "#26262c", SIDE = 0.42;
  for (const [x, z, w, d] of [[-SIDE, 0, 0.26, 0.9], [SIDE, 0, 0.26, 0.9], [0, -SIDE, 0.9, 0.26], [0, SIDE, 0.9, 0.26]]) box(ring, [w, 0.3, d], TIRE, [x, 0.15, z], lit);
  seat.position.set(0, 0.02, 0);
  ring.add(seat);
  const phase = hash01(spec.x * 5 + spec.z * 3) * 6.28;
  let amp = SWING_IDLE, target = SWING_IDLE;
  const tip = new THREE.Vector3();
  return {group, lit,
    update: (clock, dt) => {
      amp += (target - amp) * Math.min(1, dt * AMP_EASE);
      arm.rotation.x = pendulum(len, clock, amp, phase);
      arm.rotation.z = pendulum(len, clock, amp * 0.55, phase + 1.7);
      ring.rotation.y = clock * 0.18 + phase;
    },
    setRidden: on => { target = on ? SWING_RIDDEN : SWING_IDLE; },
    pose: out => { group.updateMatrixWorld(true); seat.getWorldPosition(tip); out.x = tip.x; out.y = tip.y; out.z = tip.z; }};
}

/** Command. A hammock: a cloth sling between two points, swaying a little. spec: {x, y, z, rot, span, cloth}. The middle is at (x, y, z), the long side along local x. */
function makeHammock(spec) {
  const {lit} = materials(), group = placed(spec), span = spec.span ?? 4, sling = new THREE.Group(), cloth = spec.cloth ?? "#c8503a";
  group.add(sling);
  const parts = 9;
  for (let i = 0; i < parts; i++) {
    const u = (i / (parts - 1) - 0.5) * span, sag = 1 - (u / (span / 2)) ** 2;
    box(sling, [span / parts + 0.02, 0.07, 0.9], i % 3 === 1 ? "#e8d8a8" : cloth, [u, -0.05 - sag * 0.3, 0], lit);
  }
  for (const s of [-1, 1]) box(sling, [0.05, 0.05, 0.05], ROPE, [s * span / 2, 0.1, 0], lit);
  const seat = new THREE.Object3D();
  seat.position.set(0, -0.3, 0);
  group.add(seat);
  const phase = hash01(spec.x * 3 + spec.z * 11) * 6.28, tip = new THREE.Vector3();
  return {group, lit, update: clock => { sling.rotation.z = Math.sin(clock * 0.7 + phase) * 0.025; },
    pose: out => { group.updateMatrixWorld(true); seat.getWorldPosition(tip); out.x = tip.x; out.y = tip.y; out.z = tip.z; }};
}

/** Command. A small rowboat afloat: hull, two thwarts and two oars. It bobs and drifts a little. spec: {x, y, z, rot}. (x, y, z) is the water surface at the middle. */
function makeRowboat(spec) {
  const {lit} = materials(), group = placed(spec), boat = new THREE.Group(), seat = new THREE.Object3D();
  group.add(boat);
  box(boat, [1.2, 0.22, 3.0], WOOD, [0, 0.05, 0], lit);
  for (const s of [-1, 1]) box(boat, [0.1, 0.4, 2.8], DARK_WOOD, [s * 0.55, 0.32, 0], lit);
  for (const s of [-1, 1]) box(boat, [0.5, 0.36, 0.1], DARK_WOOD, [s * 0.25, 0.3, -1.45], lit);
  box(boat, [0.9, 0.1, 0.34], "#a07040", [0, 0.4, 0.15], lit);
  box(boat, [0.9, 0.1, 0.34], "#a07040", [0, 0.4, -0.85], lit);
  for (const s of [-1, 1]) box(boat, [1.3, 0.06, 0.08], "#c8b080", [s * 0.62, 0.55, 0.15], lit).rotation.y = s * 0.35;
  seat.position.set(0, 0.45, 0.15);
  boat.add(seat);
  const bob = hash01(spec.x + spec.z * 3) * 6.28, tip = new THREE.Vector3();
  return {group, lit, update: clock => {
    boat.position.y = Math.sin(clock * 1.2 + bob) * 0.05;
    boat.rotation.z = Math.sin(clock * 0.9 + bob) * 0.04; boat.rotation.x = Math.sin(clock * 0.7 + bob) * 0.025;
  }, pose: out => { group.updateMatrixWorld(true); seat.getWorldPosition(tip); out.x = tip.x; out.y = tip.y; out.z = tip.z; }};
}

/** Command. A note: a sheet of paper pinned up, with a faint glint that lifts and turns, so it can be seen from afar. spec: {x, y, z, rot}. (x, y, z) is the sheet's lower edge. */
function makeNote(spec) {
  const {lit, bright} = materials(), group = placed(spec), sheet = new THREE.Group(), glint = new THREE.Group();
  group.add(sheet, glint);
  box(sheet, [0.5, 0.62, 0.03], PAPER, [0, 0.31, 0], lit);
  for (const y of [0.15, 0.27, 0.39, 0.51]) box(sheet, [0.34, 0.03, 0.035], INK, [0, y, 0], lit);
  box(sheet, [0.07, 0.07, 0.07], "#c84030", [0, 0.64, 0.03], lit);
  box(glint, [0.09, 0.09, 0.09], "#ffe9a0", [0, 0, 0], bright);
  const phase = hash01(spec.x * 9 + spec.z * 2) * 6.28;
  return {group, lit, bright, update: clock => {
    sheet.rotation.z = Math.sin(clock * 1.7 + phase) * 0.04;
    glint.position.set(0.28 * Math.cos(clock * 0.8 + phase), 1.0 + 0.12 * Math.sin(clock * 1.4 + phase), 0.3 * Math.sin(clock * 0.8 + phase));
    glint.rotation.y = clock * 1.5;
  }};
}

/** Command. A sleeping cat curled on a ledge: it breathes. spec: {x, y, z, rot, coat, belly}. */
function makeCat(spec) {
  const {lit} = materials(), group = placed(spec), body = new THREE.Group(), coat = spec.coat ?? "#d08a48", belly = spec.belly ?? "#f0e0c0";
  group.add(body);
  box(body, [0.46, 0.26, 0.5], coat, [0, 0.13, 0], lit);
  box(body, [0.34, 0.24, 0.3], coat, [0, 0.14, -0.34], lit);
  for (const s of [-1, 1]) box(body, [0.09, 0.1, 0.08], coat, [s * 0.11, 0.3, -0.38], lit);
  box(body, [0.2, 0.08, 0.04], belly, [0, 0.1, -0.5], lit);
  box(body, [0.1, 0.1, 0.34], coat, [0.26, 0.07, 0.12], lit);
  const phase = hash01(spec.x * 3 + spec.z * 7) * 6.28;
  return {group, lit, update: clock => { body.scale.y = 1 + Math.sin(clock * 1.5 + phase) * 0.06; }};
}

/** Command. A kite caught high in a tree: a diamond of cloth with a tail of bows, fluttering. spec: {x, y, z, rot, cloth}. */
function makeKite(spec) {
  const {lit} = materials(), group = placed(spec), kite = new THREE.Group(), cloth = spec.cloth ?? "#e0503a";
  group.add(kite);
  const diamond = new THREE.Group();
  diamond.rotation.z = Math.PI / 4;
  box(diamond, [0.8, 0.8, 0.04], cloth, [0, 0, 0], lit);
  box(diamond, [0.04, 0.84, 0.05], WOOD, [0, 0, 0.02], lit);
  kite.add(diamond);
  const tail = [];
  for (let i = 0; i < 6; i++) { const b = box(kite, [0.14, 0.1, 0.03], i % 2 ? "#f0d060" : "#4a8ad0", [0, -0.7 - i * 0.28, 0], lit); tail.push(b); }
  const phase = hash01(spec.x * 5 + spec.z) * 6.28;
  return {group, lit, update: clock => {
    kite.rotation.z = Math.sin(clock * 1.3 + phase) * 0.12; kite.rotation.y = Math.sin(clock * 0.9 + phase) * 0.25;
    tail.forEach((b, i) => { b.position.x = Math.sin(clock * 3 + i * 0.9 + phase) * 0.12 * (i + 1) / 3; });
  }};
}

/** Command. A picnic basket with a cloth over it and a loaf on top. spec: {x, y, z, rot}. */
function makeBasket(spec) {
  const {lit} = materials(), group = placed(spec);
  box(group, [0.62, 0.34, 0.42], "#b88848", [0, 0.17, 0], lit);
  box(group, [0.66, 0.06, 0.46], "#a07038", [0, 0.36, 0], lit);
  box(group, [0.5, 0.06, 0.34], "#d8d0c0", [0, 0.4, 0], lit);
  box(group, [0.5, 0.05, 0.05], "#a07038", [0, 0.58, 0], lit);
  for (const s of [-1, 1]) box(group, [0.05, 0.24, 0.05], "#a07038", [s * 0.24, 0.46, 0], lit);
  box(group, [0.34, 0.14, 0.16], "#d8a860", [0.5, 0.07, 0.3], lit);
  box(group, [0.16, 0.16, 0.16], "#c84030", [-0.5, 0.08, 0.25], lit);
  box(group, [0.16, 0.16, 0.16], "#c84030", [-0.7, 0.08, 0.05], lit);
  return {group, lit};
}

/** Command. A brass telescope on a tripod, tilted up toward the sky. spec: {x, y, z, rot}. */
function makeTelescope(spec) {
  const {lit} = materials(), group = placed(spec), tube = new THREE.Group();
  group.add(tube);
  for (const [x, z] of [[-0.3, 0.3], [0.3, 0.3], [0, -0.38]]) { const leg = box(group, [0.06, 1.15, 0.06], DARK_WOOD, [x * 0.8, 0.58, z * 0.8], lit); leg.rotation.set(z * 0.26, 0, -x * 0.26); }
  tube.position.set(0, 1.2, 0);
  tube.rotation.x = 0.5;
  box(tube, [0.2, 0.2, 1.1], "#c8a050", [0, 0, -0.1], lit);
  box(tube, [0.26, 0.26, 0.34], "#8a6a30", [0, 0, -0.7], lit);
  box(tube, [0.12, 0.12, 0.18], "#8a6a30", [0, 0, 0.5], lit);
  return {group, lit};
}

/** Command. A bottle lying in the sand with a rolled note inside. spec: {x, y, z, rot}. */
function makeBottle(spec) {
  const {lit, bright} = materials(), group = placed(spec);
  box(group, [0.16, 0.16, 0.42], "#7fc8b0", [0, 0.09, 0], lit);
  box(group, [0.08, 0.08, 0.16], "#7fc8b0", [0, 0.09, -0.28], lit);
  box(group, [0.06, 0.06, 0.06], "#a07038", [0, 0.09, -0.4], lit);
  box(group, [0.1, 0.1, 0.22], PAPER, [0, 0.09, 0.02], lit);
  const glint = box(group, [0.06, 0.06, 0.06], "#ffffff", [0, 0.3, 0], bright);
  return {group, lit, bright, update: clock => { glint.position.y = 0.3 + Math.sin(clock * 2) * 0.05; }};
}

/** Command. A fishing rod stuck in the planks, line running to a bobber on the water. spec: {x, y, z, rot, len}. The rod leans toward the front (-z of the model). */
function makeRod(spec) {
  const {lit, bright} = materials(), group = placed(spec), len = spec.len ?? 3.4, bobber = new THREE.Group();
  const rod = box(group, [0.05, 2.2, 0.05], "#7a5a34", [0, 0.9, -0.5], lit);
  rod.rotation.x = -0.9;
  box(group, [0.05, 0.05, 0.05], "#c8c8c8", [0, 1.85, -1.4], lit);
  box(group, [0.01, 0.01, len], "#e8e8e0", [0, 0.9, -1.4 - len / 2], lit).rotation.x = 0.28;
  group.add(bobber);
  box(bobber, [0.14, 0.14, 0.14], "#e04030", [0, 0, 0], bright);
  bobber.position.set(0, -0.35, -1.4 - len);
  const phase = hash01(spec.x * 3 + spec.z) * 6.28;
  return {group, lit, bright, update: clock => { bobber.position.y = -0.35 + Math.sin(clock * 1.7 + phase) * 0.04 + Math.max(0, Math.sin(clock * 0.31 + phase) - 0.96) * 4; }};
}

/** Command. A line of washing: sheets and shirts that move in the wind. spec: {x, y, z, rot, span}. The line runs along local x at height y. */
function makeLaundry(spec) {
  const {lit} = materials(), group = placed(spec), span = spec.span ?? 6, cloths = [];
  box(group, [span, 0.03, 0.03], ROPE, [0, 0, 0], lit);
  const colours = ["#f0ece0", "#5a8ad0", "#e8c850", "#e06a5a", "#f0ece0", "#7ab070"];
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Group();
    c.position.set((i - 1.5) * (span / 4.2), 0, 0);
    box(c, [0.7, 0.8, 0.04], colours[i % colours.length], [0, -0.42, 0], lit);
    group.add(c); cloths.push(c);
  }
  const phase = hash01(spec.x * 2 + spec.z * 3) * 6.28;
  return {group, lit, update: clock => cloths.forEach((c, i) => { c.rotation.y = Math.sin(clock * 1.6 + i * 1.3 + phase) * 0.35; c.rotation.z = Math.sin(clock * 2.1 + i + phase) * 0.06; })};
}

/** Command. A painter's easel with a canvas of a sunset. spec: {x, y, z, rot}. */
function makeEasel(spec) {
  const {lit} = materials(), group = placed(spec);
  for (const [x, z, tilt] of [[-0.4, 0.2, 0.12], [0.4, 0.2, -0.12], [0, 0.55, 0]]) { const leg = box(group, [0.07, 1.7, 0.07], WOOD, [x, 0.85, z], lit); leg.rotation.set(tilt === 0 ? 0.22 : 0, 0, tilt); }
  box(group, [0.95, 0.75, 0.05], "#f4eedc", [0, 1.1, 0], lit);
  box(group, [0.95, 0.4, 0.06], "#f0a050", [0, 1.28, -0.01], lit);
  box(group, [0.95, 0.18, 0.06], "#d86a50", [0, 1.0, -0.01], lit);
  box(group, [0.95, 0.2, 0.06], "#3a5a8a", [0, 0.82, -0.01], lit);
  box(group, [0.2, 0.2, 0.07], "#fff0a0", [0.2, 1.08, -0.02], lit);
  box(group, [1.0, 0.06, 0.12], WOOD, [0, 0.7, -0.05], lit);
  return {group, lit};
}

/** Command. A jar with fireflies that circle inside it and glow. spec: {x, y, z, rot}. */
function makeJar(spec) {
  const {lit, bright} = materials(), group = placed(spec), flies = [];
  box(group, [0.3, 0.36, 0.3], "#c8e0e8", [0, 0.18, 0], lit);
  box(group, [0.2, 0.06, 0.2], "#8a6a40", [0, 0.39, 0], lit);
  for (let i = 0; i < 4; i++) { const f = box(group, [0.05, 0.05, 0.05], "#fff2a0", [0, 0.2, 0], bright); flies.push(f); }
  return {group, lit, bright, update: clock => flies.forEach((f, i) => { f.position.set(Math.cos(clock * 1.1 + i * 1.6) * 0.09, 0.14 + 0.1 * Math.sin(clock * 1.7 + i * 2.1) + 0.06, Math.sin(clock * 1.1 + i * 1.6) * 0.09); f.visible = Math.sin(clock * 2.4 + i * 3) > -0.35; })};
}

/* ---------------- people ---------------- */

/**
 * Pure function. The parts of a person: legs, body, arms, head, hair and a hat or hood. y = 0 is the feet, the front is -z. Sizes are for an adult
 * about 1.7 blocks tall; `scale` shrinks a child at draw time.
 *
 * @param {{skin?: string, hair?: string, shirt?: string, pants?: string, shoes?: string, hat?: string|null, hatKind?: string, beard?: string|null, dress?: string|null, extra?: string}} look
 * @returns {object[]} parts for buildFigure
 */
export function humanParts({skin = "#e8b890", hair = "#4a3220", shirt = "#6a8ab0", pants = "#4a4a58", shoes = "#3a2a20", hat = null, hatKind = "cap", beard = null, dress = null, scarf = null, long = false, pigtails = false} = {}) {
  const parts = [
    part("legL", "root", [0.22, 0.7, 0.26], [-0.14, 0.72, 0], [0, -0.35, 0], dress ?? pants),
    part("legR", "root", [0.22, 0.7, 0.26], [0.14, 0.72, 0], [0, -0.35, 0], dress ?? pants),
    part("shoeL", "legL", [0.24, 0.12, 0.34], [0, -0.64, 0], [0, 0, -0.04], shoes),
    part("shoeR", "legR", [0.24, 0.12, 0.34], [0, -0.64, 0], [0, 0, -0.04], shoes),
    part("body", "root", [0.58, 0.72, 0.32], [0, 0.72, 0], [0, 0.36, 0], shirt),
    part("armL", "body", [0.16, 0.66, 0.2], [-0.37, 0.64, 0], [0, -0.3, 0], shirt),
    part("armR", "body", [0.16, 0.66, 0.2], [0.37, 0.64, 0], [0, -0.3, 0], shirt),
    part("handL", "armL", [0.14, 0.14, 0.16], [0, -0.64, 0], [0, 0, 0], skin),
    part("handR", "armR", [0.14, 0.14, 0.16], [0, -0.64, 0], [0, 0, 0], skin),
    part("head", "body", [0.42, 0.44, 0.42], [0, 0.74, 0], [0, 0.22, 0], skin),
    part("eyeL", "head", [0.07, 0.07, 0.03], [-0.1, 0.26, -0.215], [0, 0, 0], "#26262a"),
    part("eyeR", "head", [0.07, 0.07, 0.03], [0.1, 0.26, -0.215], [0, 0, 0], "#26262a"),
    part("hairTop", "head", [0.46, 0.14, 0.46], [0, 0.42, 0], [0, 0.04, 0], hair),
    part("hairBack", "head", [0.46, 0.4, 0.1], [0, 0.22, 0.2], [0, 0, 0], hair),
  ];
  if (dress) parts.push(part("skirt", "body", [0.66, 0.34, 0.4], [0, 0.0, 0], [0, -0.1, 0], dress));
  if (long) parts.push(part("hairLong", "head", [0.46, 0.6, 0.12], [0, 0.0, 0.22], [0, 0.0, 0], hair));
  if (pigtails) for (const s of [-1, 1]) parts.push(part(`tail${s}`, "head", [0.12, 0.34, 0.12], [s * 0.29, 0.1, 0.05], [0, -0.14, 0], hair));
  if (beard) parts.push(part("beard", "head", [0.36, 0.26, 0.1], [0, 0.06, -0.2], [0, -0.04, 0], beard));
  if (scarf) parts.push(part("scarf", "body", [0.64, 0.14, 0.38], [0, 0.7, 0], [0, 0.0, 0], scarf));
  if (hat && hatKind === "cap") parts.push(part("hat", "head", [0.5, 0.12, 0.5], [0, 0.44, 0], [0, 0.04, -0.02], hat), part("brim", "head", [0.4, 0.04, 0.2], [0, 0.4, -0.3], [0, 0, 0], hat));
  if (hat && hatKind === "beret") parts.push(part("hat", "head", [0.56, 0.1, 0.5], [0, 0.45, 0], [0.02, 0.04, 0], hat), part("nub", "hat", [0.08, 0.08, 0.08], [0, 0.07, 0], [0, 0, 0], hat));
  if (hat && hatKind === "wide") parts.push(part("hat", "head", [0.9, 0.06, 0.9], [0, 0.42, 0], [0, 0.03, 0], hat), part("crown", "head", [0.46, 0.26, 0.46], [0, 0.46, 0], [0, 0.13, 0], hat));
  if (hat && hatKind === "pointed") parts.push(part("hat", "head", [0.9, 0.05, 0.9], [0, 0.42, 0], [0, 0.03, 0], hat), part("cone1", "head", [0.5, 0.3, 0.5], [0, 0.45, 0], [0, 0.15, 0], hat), part("cone2", "cone1", [0.32, 0.3, 0.32], [0, 0.3, 0], [0, 0.15, 0.02], hat), part("cone3", "cone2", [0.16, 0.26, 0.16], [0, 0.3, 0], [0, 0.13, 0.04], hat));
  if (hat && hatKind === "hood") parts.push(part("hat", "head", [0.52, 0.52, 0.5], [0, 0.22, 0.02], [0, 0.04, 0], hat));
  return skinned("figure_human", parts);
}

/** Looks of the people of the stories and secrets, by name. A look is the `humanParts` options plus `scale` (children are smaller) and `presentation` (nine feminine and nine masculine; tests/people.mjs counts them). */
export const LOOKS = {
  girl: {skin: "#f0c8a0", hair: "#7a4a24", shirt: "#e8c030", dress: "#e8c030", shoes: "#c84030", pigtails: true, scale: 0.72, presentation: "feminine"},
  keeper: {skin: "#d8a888", hair: "#d8d8d0", shirt: "#3a4a62", pants: "#2e2e38", hat: "#2a3446", hatKind: "cap", long: true, presentation: "feminine"},
  painter: {skin: "#e8b890", hair: "#2a1e18", shirt: "#d8d0bc", pants: "#5a6a52", hat: "#b03a38", hatKind: "beret", long: true, presentation: "feminine"},
  brother: {skin: "#d8a070", hair: "#2a2018", shirt: "#8a4a2a", pants: "#3e4a5a", scarf: "#c8a030", scale: 0.95, presentation: "masculine"},
  sister: {skin: "#d8a070", hair: "#2a2018", shirt: "#4a7a5a", pants: "#3e4a5a", long: true, scarf: "#c8a030", presentation: "feminine"},
  beekeeper: {skin: "#e8b890", hair: "#8a8a82", shirt: "#e8e4d8", pants: "#e8e4d8", hat: "#e8e4d8", hatKind: "wide", presentation: "masculine"},
  postman: {skin: "#c89068", hair: "#1e1a16", shirt: "#4a6a9a", pants: "#2e3a52", hat: "#2e3a52", hatKind: "cap", presentation: "masculine"},
  mapmaker: {skin: "#e0b088", hair: "#9a8a72", shirt: "#7a5a3a", pants: "#4a3a2a", hat: "#5a4630", hatKind: "wide", long: true, presentation: "feminine"},
  astronomer: {skin: "#d8a888", hair: "#e0e0e4", shirt: "#3a3a6a", pants: "#2a2a44", hat: "#3a3a6a", hatKind: "hood", long: true, presentation: "feminine"},
  wizard_ossian: {skin: "#d8a888", hair: "#c8c8c0", shirt: "#4a5a3a", dress: "#4a5a3a", hat: "#3a4a2e", hatKind: "pointed", beard: "#d8d8d0", scarf: "#c8903a", presentation: "masculine"},
  wizard_ysolde: {skin: "#c89870", hair: "#e8e8ee", shirt: "#2e3a6a", dress: "#2e3a6a", hat: "#2e3a6a", hatKind: "pointed", long: true, scarf: "#e8d070", presentation: "feminine"},
  wizard_pip: {skin: "#e8b890", hair: "#b8704a", shirt: "#a8362e", dress: "#a8362e", hat: "#a8362e", hatKind: "pointed", scale: 0.8, scarf: "#f0e6c8", presentation: "masculine"},
  wizard_sabra: {skin: "#a8744c", hair: "#1e1a16", shirt: "#c8782e", dress: "#c8782e", hat: "#e0b860", hatKind: "wide", long: true, scarf: "#2e8a8a", presentation: "feminine"},
  storyteller: {skin: "#d0a07c", hair: "#cfcac0", shirt: "#8a4a3a", pants: "#4a3a2a", scarf: "#c8903a", hat: "#4a3a2a", hatKind: "hood", beard: "#cfcac0", presentation: "masculine"},
  cap_cutter: {skin: "#d8b090", hair: "#5a4a6a", shirt: "#6a4a8a", pants: "#3a3048", hat: "#c8463a", hatKind: "wide", scarf: "#e8e0cc", presentation: "masculine"},
  orchardist: {skin: "#e8b890", hair: "#8a5a3a", shirt: "#c8607a", pants: "#4a4a5a", hat: "#f0e0c8", hatKind: "wide", long: true, scarf: "#f0a6c8", presentation: "feminine"},
  hermit: {skin: "#c8a888", hair: "#d8d4e0", shirt: "#4a4a7a", pants: "#3a3a52", scarf: "#6ab8c8", hat: "#8a3a48", hatKind: "wide", beard: "#d8d4e0", presentation: "masculine"},
  traveller: {skin: "#e0b088", hair: "#5a4030", shirt: "#7a8a5a", pants: "#4a4a40", hat: "#6a5a3a", hatKind: "wide", presentation: "masculine"},
};

/**
 * Command. A person: stands, breathes, looks at the viewer when near, and may sit (legs forward), paint (an arm moves) or wave.
 * spec: {x, y, z, rot, look, pose: "stand"|"sit"|"paint"|"read"}. (x, y, z) is the ground under the feet (for a seated person, the seat surface).
 */
function makePerson(spec) {
  const look = LOOKS[spec.look] ?? LOOKS.traveller, fig = buildFigure(humanParts(look)), P = fig.parts, group = placed(spec);
  group.add(fig.group);
  const scale = look.scale ?? 1;
  fig.group.scale.setScalar(scale);
  const phase = hash01(spec.x * 3 + spec.z * 5) * 6.28, pose = spec.pose ?? "stand";
  if (pose === "sit") { P.legL.rotation.x = P.legR.rotation.x = SIT_LEG; fig.group.position.y = SIT_DROP; }
  const at = new THREE.Vector3();
  return {group, lit: fig.lit, bright: fig.bright, update: clock => {
    const breathe = Math.sin(clock * 1.6 + phase);
    P.body.position.y = 0.72 + breathe * 0.008;
    P.armL.rotation.x = 0.02 * breathe; P.armR.rotation.x = -0.02 * breathe;
    if (pose === "paint") { P.armR.rotation.x = 1.2 + Math.sin(clock * 2.1 + phase) * 0.22; P.armR.rotation.z = 0.2 + Math.sin(clock * 1.1) * 0.18; }
    if (pose === "read") { P.armL.rotation.x = P.armR.rotation.x = 0.9; P.head.rotation.x = -0.35; return; }
    group.getWorldPosition(at);
    const dx = viewer.x - at.x, dz = viewer.z - at.z, dist = Math.hypot(dx, dz);
    if (dist < 14) {
      const face = Math.atan2(-dx, -dz) - group.rotation.y, wrapped = Math.atan2(Math.sin(face), Math.cos(face));
      P.head.rotation.y = Math.max(-1.0, Math.min(1.0, wrapped)); P.head.rotation.x = 0;
    } else { P.head.rotation.y = Math.sin(clock * 0.4 + phase) * 0.25; }
  }};
}

/** Prop kinds added to the finds' table: name -> {radius, make}. */
export const VIGNETTE_PROPS = {
  vg_swing: {radius: RADIUS, make: makeSwing}, vg_tire: {radius: RADIUS, make: makeTire}, vg_hammock: {radius: RADIUS, make: makeHammock},
  vg_rowboat: {radius: RADIUS, make: makeRowboat}, vg_note: {radius: RADIUS, make: makeNote}, vg_cat: {radius: RADIUS, make: makeCat},
  vg_kite: {radius: RADIUS, make: makeKite}, vg_basket: {radius: RADIUS, make: makeBasket}, vg_telescope: {radius: RADIUS, make: makeTelescope},
  vg_bottle: {radius: RADIUS, make: makeBottle}, vg_rod: {radius: RADIUS, make: makeRod}, vg_laundry: {radius: RADIUS, make: makeLaundry},
  vg_easel: {radius: RADIUS, make: makeEasel}, vg_jar: {radius: RADIUS, make: makeJar}, vg_person: {radius: RADIUS, make: makePerson},
};
Object.assign(PROP_KINDS, VIGNETTE_PROPS);
