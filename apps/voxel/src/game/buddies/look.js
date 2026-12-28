/**
 * How a tamed Buddy looks different from the wild creature of its kind (owner msg 252), built on the creature's own model: no new skeleton, a few
 * extra boxes in the creature's lit material, added once when the Buddy comes out (so a Buddy costs a handful of extra draws, and only while out).
 *
 *  - Every Buddy wears a collar: a coloured band round the neck (the head's base; a long-snouted head's neck end) with a small gold tag. The
 *    colour follows the Buddy's number, so two Buddies are told apart.
 *  - A formerly hostile kind (zombie, mite, bandit, ...) also gets a friendlier face: its eyes (the "eyeL"/"eyeR" pair) are hidden and drawn as
 *    happy closed arcs, with a smile and pink cheeks, so a red or glowing glare becomes a grin.
 *  - Now and then a small pixel heart rises over it (`heartPoints`).
 *
 * The plans (`collarParts`, `friendlyFaceParts`, `heartPoints`) are pure functions in the parent part's own space; `dress` reads the model, adds the boxes.
 * Parts are named so the skin rules (skins/index.js RULES) give them a flat or leather finish: "strap*" is leather, "eye*" is flat.
 */
import * as THREE from "three";
import {skinGeometry} from "../skins/index.js";

/** Collar colours, picked by Buddy number: red, blue, green, gold, violet; and the tag every collar carries. */
export const COLLARS = ["#d8453a", "#3a78d8", "#3fa85a", "#e0a82e", "#8a4ad0"], TAG_HEX = "#f2d26a";
/** Face colours: the arcs and the smile (a dark brown), the cheeks (a soft pink). */
export const FACE_HEX = "#2b1b14", CHEEK_HEX = "#f29aa6";

/** Collar shape: padding past the head (at least PAD_MIN blocks, else this share of the head's smallest side), band depth (at least BAND_MIN, else this share of the head's height or length), tag size as a share of the band. */
const PAD_MIN = 0.015, PAD_SHARE = 0.08, BAND_MIN = 0.05, BAND_SHARE = 0.22, TAG_SHARE = 0.9;
/** A head longer than this many times its larger side counts as a snout: the collar goes at its neck end, not under its chin. */
const SNOUT_RATIO = 1.3;

/** Face shape: arc length as a share of the eye's larger side, arc tilt (radians), the smile's width as a share of the eye spacing, how far below the eyes it sits (share of the spacing), and the part depth no thinner than this (blocks). */
const ARC_LENGTH = 1, ARC_TILT = 0.6, SMILE_WIDTH = 0.8, SMILE_DROP = 0.5, DEPTH_MIN = 0.03;
/** Stand-in eyes on a head without eye parts, as shares of the head box: width, height, spacing from the middle, height above the head's base, and how far (share of DEPTH_MIN) they stand out of the front face. */
const STAND_IN = {width: 0.14, height: 0.1, apart: 0.22, up: 0.6, out: 0.3};
/** Thickness of a face stroke: this share of the eye's height, at least this share of its width. */
const STROKE_SHARE = 0.4, STROKE_MIN_SHARE = 0.2;

/** A heart of pixels (5 by 5): `X` is a pixel. */
const HEART = [".X.X.", "XXXXX", "XXXXX", ".XXX.", "..X.."];
/** Pixel spacing and size of a heart (blocks) for a creature 1 block tall, scaled by its height kept within `scale` (min, max); its colour, life (s), rise speed (blocks/s), and how far above the head it starts (blocks, scaled too). */
export const HEART_LOOK = {spacing: 0.05, size: 0.04, rgb: [1, 0.35, 0.5], life: 1.3, rise: 0.5, scale: [0.6, 1.5], lift: 0.2};

/**
 * @typedef {object} PartPlan
 * @property {string} name - part name (the skin rules read it)
 * @property {number[]} size - [w, h, d] blocks
 * @property {number[]} at - [x, y, z] centre in the parent part's space
 * @property {number} [tilt] - rotation about z (radians)
 * @property {string} hex
 */

/**
 * Pure function. The collar of a head: a band round it and a tag hanging at the front of the band.
 *
 * @param {{min: number[], max: number[]}} box - the head's box in its parent part's space, [x, y, z] corners (a creature faces -z)
 * @param {string} hex - band colour
 * @returns {PartPlan[]} [band, tag]
 *
 * @example collarParts({min: [-0.22, -0.21, -0.21], max: [0.22, 0.21, 0.21]}, "#d8453a")[0].size // [0.5072, 0.0924, 0.4872] (a zombie head: a band round its base)
 * @example collarParts({min: [-0.12, -0.13, -0.275], max: [0.12, 0.13, 0.275]}, "#3a78d8")[0].at[2] // 0.2145 (a horse head: the band at the neck end)
 */
export function collarParts(box, hex) {
  const [w, h, d] = box.max.map((v, i) => v - box.min[i]), [cx, cy, cz] = box.max.map((v, i) => (v + box.min[i]) / 2);
  const pad = Math.max(PAD_MIN, Math.min(w, h, d) * PAD_SHARE), snout = d > SNOUT_RATIO * Math.max(w, h);
  const band = Math.max(BAND_MIN, (snout ? d : h) * BAND_SHARE), tag = band * TAG_SHARE;
  const ring = snout
    ? {size: [w + 2 * pad, h + 2 * pad, band], at: [cx, cy, box.max[2] - band / 2]}
    : {size: [w + 2 * pad, band, d + 2 * pad], at: [cx, box.min[1] + band / 2 - pad / 2, cz]};
  const tagAt = snout ? [cx, cy - ring.size[1] / 2, ring.at[2]] : [cx, ring.at[1] - band / 2, box.min[2] - pad];
  return [{name: "strapCollar", ...ring, hex}, {name: "strapTag", size: [tag, tag * 1.2, tag * 0.6], at: tagAt, hex: TAG_HEX}];
}

/**
 * Pure function. A friendly face from a pair of eyes: each eye drawn as a happy arc (two tilted strokes), a smile between and below them, and a
 * cheek under the outer side of each eye.
 *
 * @param {{centre: number[], size: number[]}} a - one eye: centre [x, y, z] and size [w, h, d] in the parent part's space
 * @param {{centre: number[], size: number[]}} b - the other eye
 * @param {{arcs?: boolean}} [o] - arcs: false keeps the eyes as they are and adds only the smile and cheeks (the eyes given are then stand-ins)
 * @returns {PartPlan[]} 4 arc strokes (unless arcs is false), 3 smile strokes and 2 cheeks (empty when the eyes share one x)
 *
 * @example friendlyFaceParts({centre: [-0.1, 0, -0.215], size: [0.11, 0.08, 0.03]}, {centre: [0.1, 0, -0.215], size: [0.11, 0.08, 0.03]}).length // 9
 * @example friendlyFaceParts({centre: [-0.1, 0, -0.215], size: [0.11, 0.08, 0.03]}, {centre: [0.1, 0, -0.215], size: [0.11, 0.08, 0.03]}, {arcs: false}).length // 5
 * @example friendlyFaceParts({centre: [0, 0, 0], size: [0.1, 0.1, 0.03]}, {centre: [0, 0.2, 0], size: [0.1, 0.1, 0.03]}) // [] (not a left and right pair)
 */
export function friendlyFaceParts(a, b, {arcs = true} = {}) {
  const [l, r] = a.centre[0] <= b.centre[0] ? [a, b] : [b, a], spacing = r.centre[0] - l.centre[0];
  if (spacing < 1e-6) return [];
  const [w, h, d0] = l.size, depth = Math.max(d0, DEPTH_MIN), z = (l.centre[2] + r.centre[2]) / 2, y = (l.centre[1] + r.centre[1]) / 2;
  const stroke = Math.max(h * STROKE_SHARE, w * STROKE_MIN_SHARE), length = Math.max(w, h) * ARC_LENGTH, mx = (l.centre[0] + r.centre[0]) / 2;
  const mouthY = y - spacing * SMILE_DROP, mouthW = spacing * SMILE_WIDTH;
  const parts = [];
  if (arcs) for (const [eye, side] of [[l, "L"], [r, "R"]]) {
    const [ex, ey] = eye.centre, reach = length * 0.22;
    parts.push({name: `eyeHappy${side}0`, size: [length, stroke, depth], at: [ex - reach, ey, z], tilt: ARC_TILT, hex: FACE_HEX});
    parts.push({name: `eyeHappy${side}1`, size: [length, stroke, depth], at: [ex + reach, ey, z], tilt: -ARC_TILT, hex: FACE_HEX});
  }
  parts.push({name: "eyeSmile0", size: [mouthW, stroke, depth], at: [mx, mouthY, z], hex: FACE_HEX});
  for (const s of [-1, 1]) parts.push({name: `eyeSmile${s < 0 ? "L" : "R"}`, size: [stroke, stroke * 1.6, depth], at: [mx + s * (mouthW / 2 - stroke / 2), mouthY + stroke * 0.9, z], hex: FACE_HEX});
  for (const [eye, s] of [[l, -1], [r, 1]]) parts.push({name: `eyeCheek${s < 0 ? "L" : "R"}`, size: [w, stroke * 0.9, depth * 0.8], at: [eye.centre[0] + s * w * 0.3, y - spacing * SMILE_DROP * 0.45, z], hex: CHEEK_HEX});
  return parts;
}

/**
 * Pure function. Where the pixels of a heart go: right and up offsets (blocks) for a heart `spacing` apart, centred on its middle column.
 * The caller turns "right" into the camera's right so the heart faces the player.
 *
 * @param {number} spacing - blocks between pixel centres
 * @returns {{right: number, up: number}[]}
 *
 * @example heartPoints(0.1).length // 16
 * @example heartPoints(0.1)[0] // {right: -0.1, up: 0.4} (the top row, left lobe)
 */
export function heartPoints(spacing) {
  const mid = (HEART[0].length - 1) / 2, top = HEART.length - 1;
  return HEART.flatMap((row, i) => [...row].flatMap((c, j) => c === "X" ? [{right: (j - mid) * spacing, up: (top - i) * spacing}] : []));
}

/* ---------------- reading and building the model ---------------- */

/**
 * Query. The box of a part's first mesh in the part's own space: the mesh's geometry box moved by the mesh's offset.
 * @param {THREE.Object3D} node - a creature part
 * @returns {{min: number[], max: number[]}|null} null when the part draws nothing
 */
function boxOf(node) {
  const mesh = node.children.find(c => c.isMesh);
  if (!mesh) return null;
  mesh.geometry.computeBoundingBox();
  const {min, max} = mesh.geometry.boundingBox, at = mesh.position;
  return {min: [min.x + at.x, min.y + at.y, min.z + at.z], max: [max.x + at.x, max.y + at.y, max.z + at.z]};
}

/** Query. The part a collar goes on: the head, else the body, else the part with the biggest box. */
function neckPart(parts) {
  if (parts.head) return parts.head;
  if (parts.body) return parts.body;
  const volume = n => { const b = boxOf(n); return b ? b.max.reduce((v, x, i) => v * (x - b.min[i]), 1) : 0; };
  return Object.entries(parts).filter(([name]) => name !== "root").map(([, n]) => n).sort((p, q) => volume(q) - volume(p))[0];
}

/** Parts that make a face angry (matched on the part name), and how deep (blocks, front to back) a part may be to count as a plate on the face rather than a real jaw. */
const ANGRY_PART = /^(brow|scowl|snarl|jaw|mouth|tooth|teeth|fang)/, PLATE_DEPTH = 0.1;

/** Query. The name a part has in the creature's `parts` table. */
const nameOf = (parts, node) => Object.keys(parts).find(k => parts[k] === node) ?? "";

/** Query. The first pair of eyes ("eyeXL" and "eyeXR" parts on one parent) as [left, right, parent], or null. */
function eyePair(parts) {
  for (const name of Object.keys(parts).filter(n => /^eye.*L$/.test(n))) {
    const mate = parts[`${name.slice(0, -1)}R`], left = parts[name];
    if (mate && mate.parent === left.parent) return [left, mate, left.parent];
  }
  return null;
}

/** Query. An eye part as a plan input: its centre and size in its parent's space (its pivot plus its mesh offset and box). */
function eyeBox(node) {
  const p = node.position, paint = node.userData.paint; // a painted eye (mobs.js buildModel, flat marking) has no mesh: its box is the authored one
  if (paint) return {centre: paint.offset.map((v, i) => p.getComponent(i) + v), size: paint.size};
  const b = boxOf(node);
  return {centre: b.max.map((v, i) => p.getComponent(i) + (v + b.min[i]) / 2), size: b.max.map((v, i) => v - b.min[i])};
}

/** Command. Adds the planned boxes as meshes of the creature's lit material under `parent`. */
function addParts(m, parent, plans) {
  for (const p of plans) {
    const mesh = new THREE.Mesh(skinGeometry(null, {kind: m.kind, variant: m.variant, def: m.def, part: p.name, size: p.size, hex: p.hex}), m.model.lit);
    mesh.position.set(...p.at);
    if (p.tilt) mesh.rotation.z = p.tilt;
    parent.add(mesh);
  }
}

/**
 * Command. Dresses a creature as a Buddy: a collar, and for a formerly hostile kind a friendly face (its own eyes hidden). Adds meshes to the
 * creature's model; call once per creature. Returns what it added, for tests and the report.
 *
 * @param {object} m - the creature (m.model from mobs.js buildModel, m.def, m.kind, m.variant)
 * @param {number} number - the Buddy's number (picks the collar colour)
 * @returns {{collar: string, face: boolean}} the collar colour, and whether the face was changed
 */
export function dress(m, number) {
  const {parts} = m.model, hex = COLLARS[number % COLLARS.length], neck = neckPart(parts), box = boxOf(neck);
  if (!box) throw new Error(`buddies/look: ${m.kind} has no box to put a collar on`);
  addParts(m, neck, collarParts(box, hex));
  if (!m.def.hostile) return {collar: hex, face: false};
  const eyes = eyePair(parts);
  if (eyes) {
    const [left, right, parent] = eyes;
    left.visible = false; right.visible = false; // their children (glints) go with them
    for (const node of parent.children) { // the angry plates on the face (a brow, a snarling jaw, teeth) go too: thin parts only, so a real jaw stays
      const plate = boxOf(node);
      if (node !== left && node !== right && ANGRY_PART.test(nameOf(parts, node)) && plate && plate.max[2] - plate.min[2] <= PLATE_DEPTH) node.visible = false;
    }
    addParts(m, parent, friendlyFaceParts(eyeBox(left), eyeBox(right)));
    return {collar: hex, face: true};
  }
  const headBox = parts.head && boxOf(parts.head); // no eyes to redraw (a masked bandit): a smile on the head's front
  if (!headBox) return {collar: hex, face: false};
  addParts(m, parts.head, friendlyFaceParts(...standInEyes(headBox), {arcs: false}));
  return {collar: hex, face: true};
}

/**
 * Pure function. Two stand-in eyes on the front (-z) face of a head box, for a smile on a head that has no eye parts.
 * @param {{min: number[], max: number[]}} box
 * @returns {{centre: number[], size: number[]}[]} [left, right]
 * @example standInEyes({min: [-0.25, 0, -0.25], max: [0.25, 0.5, 0.25]})[0].centre[0] // -0.11
 */
export function standInEyes(box) {
  const [w, h] = box.max.map((v, i) => v - box.min[i]), size = [w * STAND_IN.width, h * STAND_IN.height, DEPTH_MIN];
  const y = box.min[1] + h * STAND_IN.up, z = box.min[2] - DEPTH_MIN * STAND_IN.out, x = (box.min[0] + box.max[0]) / 2;
  return [-1, 1].map(s => ({centre: [x + s * w * STAND_IN.apart, y, z], size}));
}
