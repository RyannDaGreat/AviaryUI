/**
 * 3D parts: one THREE.Group for every footprint instance, built from the footprint's `family` and `body` (see core/footprints.js) and
 * the instance's value, ref, side and rotation. Footprint frame: x right, z down the screen (footprint y), y up, origin at the part centre on the board face.
 * A part on the bottom side is the same model turned upside down about its z axis, the way a real part is mounted on the far face.
 */
import * as THREE from "three";
import {PartBuilder, paint, lensMaterial, disposeShared, LEAD_STICK_OUT} from "./partsLib.js";
import {BAND_HEX, ledColor, resistorBands} from "./values.js";
import {rotate} from "../core/geom.js";

export {resistorBands, disposeShared};

const DEG = Math.PI / 180;
const LEG_THICKNESS = 0.16;  // flat gull-wing leg, mm
const LEG_EXIT_FRACTION = 0.4;  // where a leg leaves the body: this fraction up the body's height
const IC_STANDOFF = 0.08;  // a chip's body floats this far above the board (its legs lift it), mm
const MIN_LABELLED_BODY = 3.4;  // smaller bodies get no printed marking: it could not be read

/**
 * Pure function. Where a footprint instance sits in the world before the board centre is subtracted: board x, height, board y (mm).
 * The bottom side is the top side turned over about the z axis (x and height flip), then rotated about the vertical axis.
 *
 * @param {number[]} p local point [x, height, z] in the footprint frame
 * @param {{x: number, y: number, rot?: number, side?: string}} place the footprint instance
 * @param {number} thickness board thickness, mm
 * @returns {number[]} [board x, height above the board middle, board y]
 * @example localToWorld([1, 0, 0], {x: 10, y: 5, rot: 90, side: 'top'}, 1.6) // [10, 0.8, 4]
 * @example localToWorld([1, 0, 0], {x: 10, y: 5, side: 'bottom'}, 1.6) // [9, -0.8, 5]
 * @example localToWorld([0, 3, 0], {x: 0, y: 0, side: 'bottom'}, 1.6) // [0, -3.8, 0]
 */
export function localToWorld([px, h, pz], place, thickness) {
  const bottom = place.side === "bottom";
  const [x, z] = rotate([bottom ? -px : px, pz], place.rot ?? 0);  // same maths as core toBoard: mirror x for the bottom, then turn
  return [x + place.x, (bottom ? -h : h) + (bottom ? -thickness : thickness) / 2, z + place.y];
}

/**
 * Pure function. Group transform for a footprint instance: position (board x, height, board y), turn about the vertical axis (radians) and whether it hangs below.
 * @example partPlacement({x: 10, y: 5, rot: 90, side: 'top'}, 1.6) // {x: 10, y: 0.8, z: 5, rotY: 1.5707963267948966, flipped: false}
 * @example partPlacement({x: 1, y: 2, side: 'bottom'}, 1.6).y // -0.8
 */
export function partPlacement(place, thickness) {
  const flipped = place.side === "bottom";
  return {x: place.x, y: (flipped ? -thickness : thickness) / 2, z: place.y, rotY: (place.rot ?? 0) * DEG, flipped};
}

/**
 * Pure function. Which chip-style two-pad part a footprint id is.
 * @returns {'R'|'C'|'L'|'LED'|'D'|'FB'|'TP'}
 * @example chipKind('R_0603') // 'R'
 * @example chipKind('SOD-123') // 'D'
 * @example chipKind('TestPoint_Pad_D1.5mm') // 'TP'
 */
export function chipKind(id) {
  if (/^TestPoint/.test(id)) return "TP";
  if (/^(SOD|SMA)/.test(id)) return "D";
  return id.match(/^(R|C|L|LED|D|FB)_/)?.[1] ?? "R";
}

/** Pure function. The pad with a number (first match). @example padNumber({pads: [{n: '1', x: 3}]}, '1').x // 3 */
const padNumber = (fp, n) => fp.pads.find(p => p.n === String(n));

/** Command. Gull-wing legs from the body edge to every pad, picking the side each pad is on. Skips pads that sit under the body. */
function gullLegs(fp, b, {y0, bodyH, skip = () => false}) {
  const {w: bw, l: bl} = fp.body;
  for (const p of fp.pads) {
    if (skip(p)) continue;
    const dx = Math.abs(p.x) - bw / 2, dy = Math.abs(p.y) - bl / 2;
    if (dx < -0.2 && dy < -0.2) continue;  // the pad is under the body: nothing to reach
    const alongX = dx >= dy, side = Math.sign(alongX ? p.x : p.y) || 1;
    const centre = alongX ? p.x : p.y, padLength = alongX ? p.w : p.h, cross = alongX ? p.h : p.w, lateral = alongX ? p.y : p.x;
    const edge = side * ((alongX ? bw : bl) / 2), outer = centre + side * (padLength / 2 - 0.08);
    const toe = side * Math.max(Math.abs(edge) + 0.22, Math.abs(outer) - Math.min(padLength * 0.75, 1.2));
    const legWidth = cross > 1.5 ? cross * 0.9 : Math.max(0.17, cross * 0.55);
    const at = (along, h) => (alongX ? [along, h, lateral] : [lateral, h, along]);
    b.bar("tin", at(edge, y0 + bodyH * LEG_EXIT_FRACTION), at(toe, LEG_THICKNESS / 2), legWidth, LEG_THICKNESS);
    b.bar("tin", at(toe, LEG_THICKNESS / 2), at(outer, LEG_THICKNESS / 2), legWidth, LEG_THICKNESS);
  }
}

/** Command. The printed marking on a chip body (its value text), when the body is big enough to read. */
function chipMarking(fp, fpi, b, topY) {
  const {w, l} = fp.body;
  if (Math.min(w, l) < MIN_LABELLED_BODY && Math.max(w, l) < MIN_LABELLED_BODY * 1.5) return;
  const text = String(fpi.value ?? "").toUpperCase();  // label() shrinks the text to fit the body
  b.label(text, w * 0.82, l * 0.5, topY + 0.004, l > w * 1.1);
}

/** Command. A pin-1 dimple near the corner where pad 1 is. */
function pinOneDot(fp, b, topY, r = 0.28) {
  const p = padNumber(fp, 1);
  if (!p) return;
  const {w, l} = fp.body, inset = Math.min(0.7, Math.min(w, l) * 0.2);
  b.cyl("darkGrey", r, r, 0.03, Math.sign(p.x || -1) * (w / 2 - inset), topY - 0.005, Math.sign(p.y || -1) * (l / 2 - inset));
}

/* ---------- surface-mount families ---------- */

/** Command. Chip parts: resistor, capacitor, inductor, ferrite bead, LED, diode, test point. */
function chip(fp, fpi, b) {
  const kind = chipKind(fp.id), {w, l, h} = fp.body, cap = Math.max(0.14, w * 0.2);
  if (kind === "TP") return b.cyl("gold", 0.75, 0.75, 0.07, 0, 0.035, 0);
  if (kind === "LED") {
    const {hex} = ledColor(fpi.value), base = h * 0.55;
    b.rbox("whitePlastic", w, base, l, 0.04, 0, base / 2, 0);
    b.rbox(lensMaterial(hex, 0.86), w * 0.62, h - base + 0.12, l * 0.8, 0.08, w * 0.05, base + (h - base + 0.12) / 2 - 0.06, 0);
    b.box(paint("#1b5a35"), w * 0.1, 0.03, l * 0.8, -w * 0.38, base + 0.005, 0);  // cathode mark (pad 1 side)
    for (const s of [-1, 1]) b.box("silver", w * 0.1, base * 0.9, l * 0.96, s * (w / 2 - w * 0.05), base * 0.45, 0);
    return;
  }
  const bodyMat = {R: "resistorBody", C: paint(fp.body.color, {roughness: 0.68}), L: paint("#76767b", {roughness: 0.5}), D: "icBody", FB: "icBody"}[kind];
  b.rbox(bodyMat, w - 2 * cap + 0.02, h * 0.92, l * 0.96, Math.min(0.06, h * 0.15), 0, h * 0.5, 0);
  for (const s of [-1, 1]) b.rbox("silver", cap, h, l, Math.min(0.05, cap * 0.3), s * (w / 2 - cap / 2), h / 2, 0);
  if (kind === "D") b.box("silver", w * 0.09, h * 0.93, l * 0.97, -(w / 2 - cap - w * 0.07), h * 0.5, 0);  // cathode bar on the pad 1 side
}

/** Command. Small outline transistor packages (SOT-23, SOT-223): flat body with gull-wing legs. */
function sot(fp, fpi, b) {
  const {w, l, h} = fp.body;
  b.rbox("icBody", w, h, l, Math.min(0.12, h * 0.2), 0, IC_STANDOFF + h / 2, 0);
  gullLegs(fp, b, {y0: IC_STANDOFF, bodyH: h});
  if (w >= MIN_LABELLED_BODY) chipMarking(fp, fpi, b, IC_STANDOFF + h);
}

/** Command. Small outline ICs (SOIC, TSSOP): body, pin-1 dimple, notch, legs on two sides, printed value. */
function soic(fp, fpi, b) {
  const {w, l, h} = fp.body, top = IC_STANDOFF + h;
  b.rbox("icBody", w, h, l, 0.12, 0, IC_STANDOFF + h / 2, 0);
  b.cyl("darkGrey", 0.32, 0.32, 0.03, 0, top - 0.005, -l / 2 + 0.05);  // the half-round notch at the pin-1 end
  pinOneDot(fp, b, top);
  gullLegs(fp, b, {y0: IC_STANDOFF, bodyH: h});
  chipMarking(fp, fpi, b, top);
}

/** Command. Quad flat packs: square body, legs on four sides, pin-1 dimple, value. */
function qfp(fp, fpi, b) {
  const {w, l, h} = fp.body, top = IC_STANDOFF + h;
  b.rbox("icBody", w, h, l, 0.15, 0, IC_STANDOFF + h / 2, 0);
  pinOneDot(fp, b, top, 0.4);
  gullLegs(fp, b, {y0: IC_STANDOFF, bodyH: h});
  chipMarking(fp, fpi, b, top);
}

/** Command. Quad flat no-lead: flat body whose contacts are only a thin metal edge at the foot of each side. */
function qfn(fp, fpi, b) {
  const {w, l, h} = fp.body, count = fp.pads.length - 1;
  b.rbox("icBody", w, h, l, 0.08, 0, 0.04 + h / 2, 0);
  for (const p of fp.pads) {
    if (p.n === String(count + 1)) continue;
    const alongX = Math.abs(p.x) > Math.abs(p.y), side = Math.sign(alongX ? p.x : p.y);
    const edge = side * ((alongX ? w : l) / 2);
    b.box("tin", alongX ? 0.18 : p.w * 0.92, 0.14, alongX ? p.h * 0.92 : 0.18, alongX ? edge : p.x, 0.07, alongX ? p.y : edge);
  }
  pinOneDot(fp, b, 0.04 + h, 0.2);
  chipMarking(fp, fpi, b, 0.04 + h);
}

/* ---------- through-hole families ---------- */

/** Command. Dual in-line package: black body with a notch, legs that spread to the row spacing and go down the holes. */
function dip(fp, fpi, b) {
  const {w, l, h} = fp.body, lift = 0.4, span = Math.max(...fp.pads.map(p => p.x)) * 2;
  b.rbox("icBody", w, h - lift, l, 0.2, 0, lift + (h - lift) / 2, 0);
  b.cyl("darkGrey", 1.0, 1.0, 0.03, 0, h - 0.005, -l / 2 + 0.6);
  b.cyl("dark", 0.9, 0.9, 0.04, 0, h - 0.015, -l / 2 - 0.05);  // semicircular notch
  for (const p of fp.pads) {
    const s = Math.sign(p.x), shoulder = 0.9;
    b.bar("tin", [s * w / 2, shoulder + 0.2, p.y], [s * (span / 2 - 0.1), shoulder - 0.1, p.y], 0.45, 0.22);
    b.lead(p.x, p.y, shoulder - 0.1, 0.17, "tin");
  }
  chipMarking(fp, fpi, b, h);
}

/** Command. Axial leaded part lying flat: a resistor with colour bands from its value, or a diode with its cathode band. */
function axial(fp, fpi, b) {
  const L = fp.body.w, D = fp.body.l, r = D / 2, rest = r + 0.05, isDiode = fp.id.startsWith("D_");
  const profile = isDiode
    ? [[0, -L / 2], [r * 0.9, -L / 2], [r, -L / 2 + 0.2], [r, L / 2 - 0.2], [r * 0.9, L / 2], [0, L / 2]]
    : [[0, -L / 2], [r * 0.8, -L / 2], [r, -L / 2 + 0.06 * L], [r, -L / 2 + 0.17 * L], [r * 0.84, -L / 2 + 0.24 * L], [r * 0.84, L / 2 - 0.24 * L], [r, L / 2 - 0.17 * L], [r, L / 2 - 0.06 * L], [r * 0.8, L / 2], [0, L / 2]];
  const body = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 28).rotateZ(Math.PI / 2).translate(0, rest, 0);  // lathe axis y -> x
  b.add(isDiode ? "glassBody" : "carbonBody", body);
  if (isDiode) b.cyl("silver", r * 1.02, r * 1.02, L * 0.14, -L / 2 + L * 0.2, rest, 0, "x");
  else {
    const bands = resistorBands(fpi.value), bandAt = bands.length === 5 ? [0.29, 0.37, 0.45, 0.53, 0.69] : [0.3, 0.39, 0.48, 0.69];
    bands.forEach((name, i) => b.cyl(paint(BAND_HEX[name], {roughness: 0.55}), r * 0.855, r * 0.855, L * 0.05, -L / 2 + bandAt[i] * L, rest, 0, "x"));
  }
  const reach = Math.abs(fp.pads[0].x);
  for (const s of [-1, 1]) {
    b.cyl("tin", 0.25, 0.25, reach - L / 2, s * (L / 2 + (reach - L / 2) / 2), rest, 0, "x", 10);
    b.sphere("tin", 0.25, s * reach, rest, 0);
    b.lead(s * reach, 0, rest, 0.25);
  }
}

/** Command. Electrolytic can standing on end (blue sleeve, light stripe on the minus side, scored vent on top) or a ceramic disc capacitor. */
function radial(fp, fpi, b) {
  const reach = Math.abs(fp.pads[0].x);
  if (fp.id.startsWith("C_Disc")) {
    const d = Math.min(fp.body.w, fp.body.h) + 0.4, lift = 1.6;
    b.sphere(paint(fp.body.color, {roughness: 0.55, clearcoat: 0.4}), d / 2, 0, lift + d / 2, 0, [1, 1, 0.32]);
    for (const s of [-1, 1]) { b.lead(s * reach, 0, lift + 0.8); b.bar("tin", [s * reach, lift + 0.8, 0], [s * 0.7, lift + 0.8, 0], 0.5, 0.5); }
    return;
  }
  const R = fp.body.w / 2, h = fp.body.h, rim = 0.35;
  const sleeve = [[0, 0], [R, 0], [R, h - rim], [R - 0.28, h - 0.03], [R - 0.5, h], [0, h]];
  b.add(paint(fp.body.color, {roughness: 0.45, clearcoat: 0.3}), new THREE.LatheGeometry(sleeve.map(([x, y]) => new THREE.Vector2(x, y)), 36));
  b.cyl("silver", R - 0.45, R - 0.45, 0.06, 0, h + 0.01, 0, "y", 36);
  b.add(paint("#e6eaf0", {roughness: 0.4}), new THREE.CylinderGeometry(R * 1.004, R * 1.004, h * 0.86, 14, 1, true, Math.PI / 2 - 0.55, 1.1).translate(0, h * 0.5, 0));  // minus stripe on +x
  b.box("dark", R * 1.2, 0.04, 0.12, 0, h + 0.05, 0);  // the vent score: a plus on the lid
  b.box("dark", 0.12, 0.04, R * 1.2, 0, h + 0.05, 0);
  b.cyl("rubber", R * 0.96, R * 0.96, 0.25, 0, 0.125, 0);
  for (const s of [-1, 1]) b.lead(s * reach, 0, 0.4);
}

/** Command. 5 mm LED: clear coloured dome on a flange, the cup and post inside, two long legs. */
function led5(fp, fpi, b) {
  const {hex} = ledColor(fpi.value), R = 2.5, flange = 0.8, top = fp.body.h, lift = 0.9;
  const profile = [[0, 0], [R + 0.4, 0], [R + 0.4, flange], [R, flange], [R, top - lift - R]];
  for (let i = 1; i <= 10; i++) profile.push([R * Math.cos((i / 10) * (Math.PI / 2)), top - lift - R + R * Math.sin((i / 10) * (Math.PI / 2))]);
  b.add(lensMaterial(hex, 0.62), new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 36).translate(0, lift, 0));
  b.cyl("silver", 0.8, 0.3, 1.0, 0, lift + 4.4, 0);  // the reflector cup
  b.cyl("silver", 0.22, 0.22, 3.4, 0, lift + 2.6, 0);  // the post
  b.box("gold", 0.5, 0.5, 0.06, 0, lift + 4.9, 0);  // the chip itself
  for (const p of fp.pads) b.lead(p.x, p.y, lift + 0.8, 0.28);
}

/** Command. Pin header: a black plastic strip with one gold square pin per pad (merged into two meshes however many pins). */
function header(fp, fpi, b) {
  const plastic = 2.5, post = 0.64, above = 6.0, below = b.ctx.thickness + 1.2;
  for (const p of fp.pads) {
    b.box("plastic", 2.46, plastic, 2.46, p.x, plastic / 2, p.y);
    b.box("gold", post, plastic + above - 0.4 + below, post, p.x, (plastic + above - 0.4 - below) / 2, p.y);
    b.add("gold", new THREE.CylinderGeometry(0.2, 0.46, 0.5, 4).rotateY(Math.PI / 4).translate(p.x, plastic + above - 0.15, p.y));
  }
}

/** Command. TO-92 transistor: a half-round black body with the flat side toward the top of the screen, three legs. */
function to92(fp, fpi, b) {
  const R = fp.body.w / 2, flat = -1.4, lift = 0.7, half = Math.sqrt(R * R - flat * flat), angle = Math.atan2(flat, half);
  const shape = new THREE.Shape();
  shape.moveTo(-half, flat);
  shape.lineTo(half, flat);
  shape.absarc(0, 0, R, angle, Math.PI - angle, false);
  b.extrude("icBody", shape, fp.body.h - lift, lift, 0.22);
  for (const p of fp.pads) b.lead(p.x, p.y, lift + 0.5, 0.2);
}

/** Command. TO-220 power transistor standing up: black body, metal tab with a mounting hole, three flat legs. */
function to220(fp, fpi, b) {
  const w = fp.body.w, depth = fp.body.l, h = fp.body.h, lift = 3, z0 = -3.15, tabThick = 1.3, tabTop = lift + h + 3.5;
  b.rbox("icBody", w, h, depth - tabThick, 0.3, 0, lift + h / 2, z0 + tabThick + (depth - tabThick) / 2);
  const tab = new THREE.Shape();
  tab.moveTo(-w / 2, lift);
  tab.lineTo(w / 2, lift);
  tab.lineTo(w / 2, tabTop - 0.8);
  tab.quadraticCurveTo(w / 2, tabTop, w / 2 - 0.8, tabTop);
  tab.lineTo(-w / 2 + 0.8, tabTop);
  tab.quadraticCurveTo(-w / 2, tabTop, -w / 2, tabTop - 0.8);
  const hole = new THREE.Path();
  hole.absarc(0, tabTop - 2.4, 1.8, 0, Math.PI * 2, true);
  tab.holes.push(hole);
  b.add("steel", new THREE.ExtrudeGeometry(tab, {depth: tabThick, bevelEnabled: false, curveSegments: 20}).translate(0, 0, z0));
  for (const p of fp.pads) b.bar("tin", [p.x, -(b.ctx.thickness + LEAD_STICK_OUT), p.y], [p.x, lift + 0.5, p.y], 0.8, 0.5);
}

/** Command. Tactile push button: dark base, steel cover, round plunger; four legs (bent gull wings when surface mount). */
function tactile(fp, fpi, b) {
  const {w, l, h} = fp.body, base = h * 0.62;
  b.rbox("darkGrey", w, base, l, 0.2, 0, base / 2, 0);
  b.rbox("steel", w - 0.2, 0.3, l - 0.2, 0.12, 0, base + 0.15, 0);
  b.cyl("plastic", Math.min(w, l) * 0.3, Math.min(w, l) * 0.3, h - base - 0.3, 0, base + 0.3 + (h - base - 0.3) / 2, 0);
  for (const p of fp.pads) {
    if (fp.kind === "smd") { const s = Math.sign(p.x); b.bar("tin", [s * w / 2, base * 0.45, p.y], [s * (w / 2 + 0.3), 0.08, p.y], 0.9, LEG_THICKNESS); b.bar("tin", [s * (w / 2 + 0.2), 0.08, p.y], [p.x + s * (p.w / 2 - 0.1), 0.08, p.y], 0.9, LEG_THICKNESS); }
    else { b.lead(p.x, p.y, 1.0, 0.28); b.bar("tin", [p.x, 1.0, p.y], [Math.sign(p.x) * (w / 2 - 0.2), 1.0, p.y], 0.6, 0.3); }
  }
}

/** Command. Key switch (housing, stem, cream keycap) or slide switch (steel body with a black slider). */
function switchPart(fp, fpi, b) {
  if (fp.id.startsWith("SW_Slide")) {
    const {w, l, h} = fp.body;
    b.rbox("steel", w, h, l, 0.25, 0, h / 2 + 0.2, 0);
    b.box("dark", w * 0.62, 0.05, l * 0.34, 0, h + 0.2, 0);  // the slot
    b.rbox("plastic", 2.6, 1.8, l * 0.5, 0.25, -w * 0.14, h + 0.2 + 0.6, 0);  // the slider
    for (const p of fp.pads) b.lead(p.x, p.y, 0.7, 0.22);
    return;
  }
  const {w, l} = fp.body, housing = 5.0, capBottom = 8.2, capTop = 16.0, capSize = 18.0;
  b.rbox("darkGrey", w, housing, l, 0.5, 0, housing / 2 + 0.2, 0);
  b.rbox(paint("#5a5a62", {transparent: true, opacity: 0.75, roughness: 0.3}), w + 1.4, 1.4, l + 1.4, 0.5, 0, housing + 0.9, 0);
  b.box(paint("#b3322b", {roughness: 0.5}), 4.4, capBottom - housing - 1.0, 1.3, 0, (capBottom + housing + 1.6) / 2, 0);  // the cross-shaped stem
  b.box(paint("#b3322b", {roughness: 0.5}), 1.3, capBottom - housing - 1.0, 4.4, 0, (capBottom + housing + 1.6) / 2, 0);
  b.rbox("cream", capSize, capTop - capBottom, capSize, 1.6, 0, (capTop + capBottom) / 2, 0);
  b.rbox(paint("#c8c6bb", {roughness: 0.45}), capSize - 4.5, 0.5, capSize - 4.5, 0.4, 0, capTop - 0.05, 0);  // the shallow dish of the top
  b.cyl("darkGrey", 2.0, 2.0, 2.6, 0, -1.3, 0);  // centre post under the housing
  for (const p of fp.pads.filter(q => q.npth && q.drill < 3)) b.cyl("darkGrey", 0.8, 0.8, 2.0, p.x, -1.0, p.y);
  for (const p of fp.pads.filter(q => !q.npth)) b.lead(p.x, p.y, 1.0, 0.45, "brass");
}

/** Command. Crystal: a steel can (through hole) or a ceramic body with a steel lid (surface mount). */
function crystal(fp, fpi, b) {
  const {w, l, h} = fp.body;
  if (fp.kind === "tht") {
    const half = l / 2, shape = new THREE.Shape();
    shape.moveTo(-(w / 2 - half), -half);
    shape.lineTo(w / 2 - half, -half);
    shape.absarc(w / 2 - half, 0, half, -Math.PI / 2, Math.PI / 2, false);
    shape.lineTo(-(w / 2 - half), half);
    shape.absarc(-(w / 2 - half), 0, half, Math.PI / 2, Math.PI * 1.5, false);
    b.extrude("silver", shape, h, 0.5, 0.25);
    b.box("dark", w * 0.5, 0.02, l * 0.5, 0, 0.5 + h + 0.03, 0);
    for (const p of fp.pads) b.lead(p.x, p.y, 0.8, 0.25);
    return;
  }
  b.rbox(paint("#cfc6b2", {roughness: 0.6}), w, h * 0.48, l, 0.1, 0, h * 0.24, 0);
  b.rbox("silver", w - 0.55, h * 0.55, l - 0.55, 0.12, 0, h * 0.48 + h * 0.275, 0);
  for (const s of [-1, 1]) b.box("gold", 1.2, h * 0.42, l * 0.96, s * (w / 2 - 0.6), h * 0.21, 0);
}

/** Command. USB-C receptacle: a hollow steel shell open toward the top of the screen with the black tongue inside, a rear housing and contact strips. */
function usbc(fp, fpi, b) {
  const outerW = 8.94, outerH = 3.26, wall = 0.3, front = -4.6, length = 7.3, rear = front + length;
  const stadium = (w, h) => { const s = new THREE.Shape(), r = h / 2; s.moveTo(-(w / 2 - r), -r); s.lineTo(w / 2 - r, -r); s.absarc(w / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2, false); s.lineTo(-(w / 2 - r), r); s.absarc(-(w / 2 - r), 0, r, Math.PI / 2, Math.PI * 1.5, false); return s; };
  const shell = stadium(outerW, outerH), inner = stadium(outerW - 2 * wall, outerH - 2 * wall);
  shell.holes.push(new THREE.Path(inner.getPoints(18).reverse()));
  b.add("silver", new THREE.ExtrudeGeometry(shell, {depth: length, bevelEnabled: false, curveSegments: 18}).translate(0, outerH / 2, front));
  b.box("plastic", 6.7, 0.7, length - 1.2, 0, outerH / 2, front + 0.6 + (length - 1.2) / 2);  // the tongue
  b.box("dark", outerW - 1.0, outerH - 0.8, 0.1, 0, outerH / 2, rear - 0.05);  // closed back
  b.rbox("plastic", outerW - 0.3, outerH - 0.5, 1.8, 0.2, 0, outerH / 2, rear + 0.8);
  for (const p of fp.pads.filter(q => !q.drill)) b.box("gold", 0.4, 0.1, 1.3, p.x, 0.05, p.y);
  for (const p of fp.pads.filter(q => q.drill)) b.lead(p.x, p.y, 0.6, 0.35, "silver");
}

/** Command. 3.5 mm audio jack: dark body, steel collar with the round socket facing the top of the screen. */
function jack(fp, fpi, b) {
  const {w, l, h} = fp.body, front = -l / 2;
  b.rbox("darkGrey", w, h, l - 2.4, 0.4, 0, h / 2, front + 2.4 + (l - 2.4) / 2);
  b.cyl("steel", 2.5, 2.5, 2.6, 0, h / 2, front + 1.2, "z");
  b.cyl("dark", 1.7, 1.7, 0.1, 0, h / 2, front - 0.05, "z");
  for (const p of fp.pads) b.lead(p.x, p.y, 0.5, 0.35);
}

/** Command. Trimmer potentiometer: blue box with a brass adjusting wheel and a screwdriver slot. */
function pot(fp, fpi, b) {
  const {w, l, h} = fp.body;
  b.rbox(paint(fp.body.color, {roughness: 0.45, clearcoat: 0.25}), w, h, l, 0.5, 0, h / 2, 0);
  b.cyl("brass", w * 0.27, w * 0.27, 0.9, 0, h + 0.2, 0);
  b.box("dark", w * 0.4, 0.2, 0.5, 0, h + 0.68, 0);
  for (const p of fp.pads) b.lead(p.x, p.y, 0.5, 0.3);
}

/** Command. Screw terminal block: green body, a screw head and a wire opening for every position. */
function terminal(fp, fpi, b) {
  const {w, l, h} = fp.body, shift = 1.5, pitch = w / fp.pads.length;
  b.rbox(paint(fp.body.color, {roughness: 0.45}), w, h, l, 0.4, 0, h / 2, shift);
  for (const p of fp.pads) {
    b.cyl("silver", 1.7, 1.7, 0.5, p.x, h + 0.2, shift - 0.8);
    b.box("dark", 2.4, 0.3, 0.4, p.x, h + 0.5, shift - 0.8);
    b.box("dark", pitch * 0.55, 3.4, 0.4, p.x, h * 0.38, shift + l / 2 - 0.1);
    b.lead(p.x, p.y, 0.6, 0.45);
  }
}

/** Command. Round piezo buzzer: black can with a sound hole and a plus mark by pin 1. */
function buzzer(fp, fpi, b) {
  const R = fp.body.w / 2, h = fp.body.h, profile = [[0, 0], [R, 0], [R, h - 0.5], [R - 0.4, h], [0, h]];
  b.add("plastic", new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 40));
  b.cyl("dark", 1.1, 1.1, 0.06, 0, h + 0.005, 0);
  b.box("white", 1.0, 0.03, 0.2, -R * 0.62, h + 0.01, -R * 0.4);
  b.box("white", 0.2, 0.03, 1.0, -R * 0.62, h + 0.01, -R * 0.4);
  for (const p of fp.pads) b.lead(p.x, p.y, 0.4, 0.3);
}

/** Command. A footprint family the library does not know: a plain box or cylinder in the footprint's own body colour. */
function generic(fp, fpi, b) {
  const {w, l, h, color, shape} = fp.body, mat = paint(color || "#808080");
  if (shape === "cyl") b.cyl(mat, w / 2, w / 2, h, 0, h / 2, 0); else b.rbox(mat, w, h, l, Math.min(0.2, h * 0.2), 0, h / 2, 0);
}

const FAMILY_BUILDERS = {chip, sot, soic, qfp, qfn, dip, axial, radial, led5, header, to92, to220, tactile, switch: switchPart, crystal, usbc, jack, pot, terminal, buzzer, hole: () => {}};

/**
 * Query. A footprint instance as a 3D part: an outer Group (placed and turned on the board) holding an inner Group with the model.
 * Parts on the bottom side hang below the board, mirrored. `userData.fpUid` and `userData.ref` name the instance.
 *
 * @param {object} fp the footprint (core footprintById)
 * @param {object} fpi the footprint instance {uid, ref, value, x, y, rot, side}
 * @param {{thickness: number}} ctx
 * @returns {THREE.Group}
 */
export function buildPart(fp, fpi, ctx) {
  const builder = new PartBuilder(ctx);
  (FAMILY_BUILDERS[fp.family] ?? generic)(fp, fpi, builder);
  const model = builder.build(), root = new THREE.Group();
  root.add(model);
  root.userData = {fpUid: fpi.uid, ref: fpi.ref, model};
  return root;
}

/**
 * Command. Put a built part where its footprint instance is (position, turn, top or bottom), relative to the board centre.
 * @param {THREE.Group} root from buildPart
 * @param {object} fpi
 * @param {{cx: number, cy: number}} frame from boardFrame
 * @param {number} thickness board thickness, mm
 */
export function placePart(root, fpi, frame, thickness) {
  const p = partPlacement(fpi, thickness);
  root.position.set(p.x - frame.cx, p.y, p.z - frame.cy);
  root.rotation.y = p.rotY;
  root.userData.model.rotation.z = p.flipped ? Math.PI : 0;
}
