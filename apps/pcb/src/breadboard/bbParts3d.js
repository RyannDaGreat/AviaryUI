/**
 * 3D look of breadboard parts and jumper wires, built from the part's kind in the catalogue (bbCatalogue.js).
 * Frame: millimetres. The board top face is y = 0, x runs along the columns, z runs down the screen (rows), y is up.
 * A part's group sits at the middle of its legs and turns about y by the part's quarter turns, so every builder draws the part
 * at "rot 0": legs left to right along x. Parts with free leads (battery, loudspeaker) are built in board coordinates instead.
 */
import * as THREE from "three";
import {PartBuilder, paint, lensMaterial, material} from "../view3d/partsLib.js";
import {BAND_HEX, ledColor, resistorBands} from "../view3d/values.js";
import {catalogueEntry} from "./bbCatalogue.js";
import {PITCH} from "./bbGeometry.js";

export const INSERT_DEPTH = 5;  // mm: how far a leg goes down into its hole (the board is solid below the top face, so it is never seen)
const LEG_RADIUS = 0.3;  // 0.6 mm component wire
const WIRE_RADIUS = 0.45;  // 22 AWG solid jumper wire is about 0.65 mm bare; its sleeve about 1 mm
const WIRE_TIP_LENGTH = 3;  // mm of bare metal at each end of a jumper
const WIRE_RISE = 3.2;  // mm a jumper stands straight up before it bends over
const WIRE_ARCH_PER_MM = 0.28;  // arch height gained per mm of distance between the ends: a long jumper loops higher so it clears parts
const WIRE_SEGMENTS = 56;
const GHOST_OK = 0x35d07f;
const GHOST_BAD = 0xe5484d;
const GHOST_OPACITY = 0.55;
const CHIP_LIFT = 0.5;  // a DIP body floats this far over the board: its legs hold it up
const DIP_BODY_WIDTH = 6.4;  // 0.25 inch package
const DIP_BODY_HEIGHT = 3.6;
const BATTERY_SIZE = {x: 48.5, y: 17.5, z: 26.5};  // a 9 V battery lying on its side: length, thickness, width in mm
const SPEAKER_SIZE = {x: 14, y: 40, z: 40};  // a 40 mm loudspeaker, flat on the table: depth, diameter
const OFF_BOARD_GAP = 14;  // mm between the board edge and a battery or speaker beside it
const TABLE_Y = -8.5;  // board thickness: where the table (the underside of the board) is

export const WIRE_HEX = Object.freeze({red: "#d0332a", black: "#1b1b1d", yellow: "#e8c321", green: "#2e9e47", blue: "#2a5ccc", orange: "#ee7d1c", white: "#eeeeea", purple: "#7b3fb4"});

/** Command. A round rod from p0 to p1 ([x, y, z] each) added to a builder. */
function rod(b, mat, p0, p1, r = LEG_RADIUS) {
  const a = new THREE.Vector3(...p0), c = new THREE.Vector3(...p1), dir = c.clone().sub(a), length = dir.length();
  const g = new THREE.CylinderGeometry(r, r, length, 10);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  b.add(mat, g.translate(...a.add(c).multiplyScalar(0.5).toArray()));
}

/** Command. A straight leg: from inside its hole up to a height, optionally bent toward the body at that height. */
function leg(b, x, z, top, toward = null) {
  rod(b, "tin", [x, -INSERT_DEPTH, z], [x, top, z]);
  if (toward) { rod(b, "tin", [x, top, z], toward); b.sphere("tin", LEG_RADIUS, x, top, z); }
}

/** Query. A lathe (turned) solid from a profile of [radius, along-axis] points, lying along x at height y. */
function lathe(profile, y) {
  return new THREE.LatheGeometry(profile.map(([r, a]) => new THREE.Vector2(r, a)), 28).rotateZ(Math.PI / 2).translate(0, y, 0);
}

/* ---------- builders: (b, spec) -> void; spec = {legs: [{pin, x, z}] in the part frame, value, symbol, span, kind, look} ---------- */

/** Command. Resistor, diode, inductor, ferrite bead: a body lying between two legs that go up and bend over. */
function axial(b, {legs, value, look}) {
  const h = Math.abs(legs[0].x), diode = look === "diode";
  const L = Math.min(diode ? 4.2 : 6.3, 2 * h - 0.8), r = diode ? 0.95 : 1.2, rest = r + 0.7;
  const profile = diode
    ? [[0, -L / 2], [r * 0.9, -L / 2], [r, -L / 2 + 0.25], [r, L / 2 - 0.25], [r * 0.9, L / 2], [0, L / 2]]
    : [[0, -L / 2], [r * 0.8, -L / 2], [r, -L / 2 + 0.06 * L], [r, -L / 2 + 0.17 * L], [r * 0.84, -L / 2 + 0.24 * L], [r * 0.84, L / 2 - 0.24 * L], [r, L / 2 - 0.17 * L], [r, L / 2 - 0.06 * L], [r * 0.8, L / 2], [0, L / 2]];
  const bodyMat = {resistor: "carbonBody", diode: "glassBody", inductor: paint("#2c4f8f", {roughness: 0.5}), ferrite: "icBody"}[look];
  b.add(bodyMat, lathe(profile, rest));
  if (diode) b.cyl("silver", r * 1.03, r * 1.03, L * 0.16, L / 2 - L * 0.2, rest, 0, "x");  // the cathode band sits at pin 2, the +x end
  if (look === "resistor") {
    const bands = resistorBands(value), at = bands.length === 5 ? [0.29, 0.37, 0.45, 0.53, 0.69] : [0.3, 0.39, 0.48, 0.69];
    bands.forEach((name, i) => b.cyl(paint(BAND_HEX[name], {roughness: 0.55}), r * 0.87, r * 0.87, L * 0.05, -L / 2 + at[i] * L, rest, 0, "x"));
  }
  for (const s of [-1, 1]) leg(b, s * h, 0, rest, [s * L / 2, rest, 0]);
}

/** Command. 5 mm LED: coloured clear dome on a flange with a flat on the cathode (+x) side, the cup and post inside, two legs. */
function led(b, {legs, value}) {
  const {hex} = ledColor(value), R = 2.5, flange = 0.9, top = 8.6, lift = 1.6;
  const profile = [[0, 0], [R + 0.4, 0], [R + 0.4, flange], [R, flange], [R, top - lift - R]];
  for (let i = 1; i <= 10; i++) profile.push([R * Math.cos((i / 10) * (Math.PI / 2)), top - lift - R + R * Math.sin((i / 10) * (Math.PI / 2))]);
  b.add(lensMaterial(hex, 0.62), new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 36).translate(0, lift, 0));
  b.box(lensMaterial(hex, 0.95), 0.25, flange + 0.7, 2 * R, R + 0.38, lift + (flange + 0.7) / 2, 0);  // the flat on the cathode side
  b.cyl("silver", 0.8, 0.3, 1.0, 0, lift + 4.4, 0);  // the reflector cup
  b.cyl("silver", 0.22, 0.22, 3.4, 0, lift + 2.6, 0);  // the post
  b.box("gold", 0.5, 0.5, 0.06, 0, lift + 4.9, 0);  // the chip
  for (const l of legs) leg(b, l.x, l.z, lift + 0.6);
  b.box("silver", 0.5, 0.5, 0.5, legs[0].x, lift + 0.7, 0);  // anode post: the longer, inner leg
}

/** Command. Ceramic disc capacitor: a brown-orange disc on two legs. */
function ceramic(b, {legs}) {
  const d = 5, lift = 2.2;
  b.sphere(paint("#b8742c", {roughness: 0.55, clearcoat: 0.4}), d / 2, 0, lift + d / 2, 0, [1, 1, 0.32]);
  for (const l of legs) leg(b, l.x, l.z, lift + d * 0.25);
}

/** Command. Electrolytic capacitor: a can standing on end, a light stripe down the minus (+x) side, a scored top. */
function electrolytic(b, {legs}) {
  const R = 3.2, h = 11, rim = 0.35, lift = 0.6;
  const sleeve = [[0, lift], [R, lift], [R, lift + h - rim], [R - 0.28, lift + h - 0.03], [R - 0.5, lift + h], [0, lift + h]];
  b.add(paint("#1c3470", {roughness: 0.45, clearcoat: 0.3}), new THREE.LatheGeometry(sleeve.map(([r, y]) => new THREE.Vector2(r, y)), 36));
  b.cyl("silver", R - 0.45, R - 0.45, 0.06, 0, lift + h + 0.01, 0, "y", 36);
  b.add(paint("#e6eaf0", {roughness: 0.4}), new THREE.CylinderGeometry(R * 1.004, R * 1.004, h * 0.86, 14, 1, true, Math.PI / 2 - 0.55, 1.1).translate(0, lift + h * 0.5, 0));
  b.box("dark", R * 1.2, 0.04, 0.12, 0, lift + h + 0.05, 0);
  b.box("dark", 0.12, 0.04, R * 1.2, 0, lift + h + 0.05, 0);
  for (const l of legs) leg(b, l.x, l.z, lift + 0.3);
}

/** Command. Transistor in a TO-92 case: a half-round black body, flat side toward the bottom of the screen, three legs. */
function to92(b, {legs}) {
  const R = 2.5, flat = -1.4, lift = 1.2, half = Math.sqrt(R * R - flat * flat), angle = Math.atan2(flat, half);
  const shape = new THREE.Shape();
  shape.moveTo(-half, flat); shape.lineTo(half, flat); shape.absarc(0, 0, R, angle, Math.PI - angle, false);
  const g = new THREE.ExtrudeGeometry(shape, {depth: 4.1, bevelEnabled: true, bevelThickness: 0.2, bevelSize: 0.2, bevelSegments: 2, curveSegments: 14});
  g.rotateX(Math.PI / 2).translate(0, lift + 4.5, 0).rotateY(Math.PI);  // flat side to +z (toward the viewer at the bottom of the screen)
  b.add("icBody", g);
  for (const l of legs) leg(b, l.x, l.z, lift + 0.6);
}

/** Command. Regulator in a TO-220 case standing up: black body, metal tab with a hole, three legs. */
function to220(b, {legs}) {
  b.box("icBody", 10.2, 9, 4.4, 0, 4.5 + 3, 0.4);
  b.box("steel", 10.2, 9.5, 1.3, 0, 4.7 + 3 + 4.4, -2.1);
  b.cyl("dark", 1.6, 1.6, 1.4, 0, 10.6 + 3, -2.1, "z");
  for (const l of legs) leg(b, l.x, l.z, 3 + 2);
}

/** Command. Blue trimmer potentiometer: a box with a brass screw on top, three legs. */
function pot(b, {legs}) {
  b.rbox(paint("#2557a8", {roughness: 0.5}), 9.5, 10, 4.8, 0.3, 0, 5 + 0.6, 0);
  b.cyl("brass", 2.2, 2.2, 0.8, 0, 10.8 + 0.2, 0);
  b.box("dark", 3.6, 0.3, 0.7, 0, 11.4 + 0.2, 0);
  for (const l of legs) leg(b, l.x, l.z, 0.8);
}

/** Command. Slide switch: a small metal box with a plastic lever, three legs. */
function slide(b, {legs}) {
  b.rbox("steel", 8.5, 3.6, 4.6, 0.25, 0, 1.8 + 0.8, 0);
  b.rbox("whitePlastic", 2.6, 3, 2.4, 0.2, -1, 3.6 + 2.2, 0);
  for (const l of legs) leg(b, l.x, l.z, 1.2);
}

/** Command. Row of header pins: a black plastic block per pin with a gold post (also used for jack and terminal breakouts via `block`). */
function header(b, {legs}) {
  for (const l of legs) {
    b.box("plastic", 2.46, 2.5, 2.46, l.x, 1.25, l.z);
    b.box("gold", 0.64, 8.4, 0.64, l.x, 2.5 + 2.6 - 0.2, l.z);
    leg(b, l.x, l.z, 1);
  }
}

/** Command. Screw terminal (blue block with steel screws) or audio jack breakout (black block with a round socket). */
function block(b, {legs, kind}) {
  const xs = legs.map(l => l.x), width = Math.max(...xs) - Math.min(...xs) + PITCH * 2, mid = (Math.max(...xs) + Math.min(...xs)) / 2;
  if (kind === "terminal") {
    b.rbox(paint("#2a63b8", {roughness: 0.5}), width, 10, 7.5, 0.3, mid, 5 + 0.4, 0);
    for (const l of legs) { b.cyl("steel", 1.9, 1.9, 0.9, l.x, 10.4 + 0.4, 0); b.box("dark", 3, 0.3, 0.6, l.x, 10.9 + 0.4, 0); }
  } else {
    b.rbox("plastic", width + 4, 6, 12, 0.4, mid, 3 + 0.4, -1);
    b.cyl("dark", 2.3, 2.3, 6.2, mid, 3 + 0.4, 5.2, "z");
  }
  for (const l of legs) leg(b, l.x, l.z, 1);
}

/** Command. Test point: a post with a red ball on top. */
function testpoint(b, {legs}) {
  b.sphere(paint("#d13a30"), 1.6, legs[0].x, 7, legs[0].z);
  leg(b, legs[0].x, legs[0].z, 6.5);
}

/** Command. Crystal in a metal can (HC-49 style): a silver oval case standing on two legs. */
function crystal(b, {legs}) {
  b.rbox("silver", 11, 3.6, 4.6, 1.5, 0, 1.5 + 1.8, 0);
  b.box("dark", 8, 0.04, 2.2, 0, 3.6 + 1.5 + 0.02, 0);
  for (const l of legs) leg(b, l.x, l.z, 1.5);
}

/** Command. Buzzer: a black round case with a sound hole and a + mark on its plus side (-x). */
function buzzer(b, {legs}) {
  b.cyl("plastic", 6, 6, 9, 0, 0.6 + 4.5, 0);
  b.cyl("dark", 1.1, 1.1, 0.1, 0, 9.6 + 0.02, 0);
  b.box("white", 1.6, 0.05, 0.35, -4, 9.6 + 0.03, 0);
  b.box("white", 0.35, 0.05, 1.6, -4, 9.6 + 0.03, 0);
  for (const l of legs) leg(b, l.x, l.z, 0.9);
}

/** Command. 6 mm push button: a black base with a round cap and four legs (two each side, joined inside). */
function button(b, {legs}) {
  const reachX = Math.max(...legs.map(l => Math.abs(l.x)));
  b.rbox("plastic", 6.2, 3.4, 6.2, 0.3, 0, 0.6 + 1.7, 0);
  b.cyl(paint("#3b6fd4", {roughness: 0.45}), 1.8, 1.8, 1.6, 0, 4 + 0.6 + 0.2, 0);
  for (const l of legs) {
    const sx = Math.sign(l.x), sz = Math.sign(l.z);
    rod(b, "steel", [l.x, 1.1, l.z], [sx * Math.min(3, reachX), 1.1, sz * 3], 0.25);
    leg(b, l.x, l.z, 1.1);
  }
}

/** Command. DIP chip: black body with a half-round notch and a dot at the pin-1 end (the left end), the printed name, and legs that splay out then go down. */
function dip(b, {legs, value, symbol}) {
  const xs = legs.map(l => l.x), L = Math.max(...xs) - Math.min(...xs) + PITCH - 0.4, W = DIP_BODY_WIDTH, top = CHIP_LIFT + DIP_BODY_HEIGHT;
  b.rbox("icBody", L, DIP_BODY_HEIGHT, W, 0.25, 0, CHIP_LIFT + DIP_BODY_HEIGHT / 2, 0);
  b.cyl("dark", 0.95, 0.95, 0.04, -L / 2 + 0.05, top - 0.015, 0);  // the notch
  b.cyl("darkGrey", 0.38, 0.38, 0.04, -L / 2 + 1.5, top - 0.005, W / 2 - 1.2);  // pin 1 dot (pin 1 is on the +z side, bottom row)
  b.label(String(value || symbol).toUpperCase(), L * 0.8, W * 0.5, top + 0.004);  // label() shrinks the text to fit the body
  for (const l of legs) {
    const s = Math.sign(l.z), shoulder = 1.3;
    rod(b, "tin", [l.x, shoulder, s * (W / 2 - 0.1)], [l.x, shoulder, l.z], 0.22);
    leg(b, l.x, l.z, shoulder);
  }
}

const BUILDERS = {axial, led, ceramic, electrolytic, to92, to220, pot, slide, header, jack: block, terminal: block, testpoint, crystal, buzzer, button, dip};

/**
 * Query. Build the 3D look of a part (not a battery or speaker: see buildOffBoard).
 * @param {{symbol: string, value: string, rot: number, span?: number, legs: {pin: string, x: number, z: number}[]}} spec legs in millimetres on the board
 * @returns {THREE.Group} placed at the middle of the legs, turned by rot; userData.size is the footprint width
 */
export function buildPart(spec) {
  const entry = catalogueEntry(spec.symbol);
  const centre = spec.legs.reduce((s, l) => [s[0] + l.x / spec.legs.length, s[1] + l.z / spec.legs.length], [0, 0]);
  const theta = (spec.rot ?? 0) * Math.PI / 180, cos = Math.cos(theta), sin = Math.sin(theta);
  const local = spec.legs.map(l => { const dx = l.x - centre[0], dz = l.z - centre[1]; return {pin: l.pin, x: round(dx * cos - dz * sin), z: round(dx * sin + dz * cos)}; });
  const b = new PartBuilder({thickness: 0});
  const look = entry.look ?? (entry.kind === "axial" ? "resistor" : undefined);
  const build = BUILDERS[entry.kind];
  if (!build) throw new Error(`${spec.symbol} is drawn beside the board, not on it (use buildOffBoard).`);
  build(b, {...spec, legs: local.sort((p, q) => Number(p.pin) - Number(q.pin) || p.x - q.x), kind: entry.kind, look});
  const group = b.build();
  group.position.set(centre[0], 0, centre[1]);
  group.rotation.y = theta;
  return group;
}

/** Pure function. Round to micrometres so tiny float noise from turning does not show. @example round(1.0000000001) // 1 */
function round(v) { return Math.round(v * 1e4) / 1e4 + 0; }

/**
 * Query. A battery or loudspeaker beside the board with two leads (red +, black -) going to the holes.
 * @param {{symbol: string, value: string, legs: {pin: string, x: number, z: number}[]}} spec leg positions in board millimetres
 * @param {{x1: number, x2: number, z1: number, z2: number}} extent the board body, so the part can rest beside it
 * @returns {THREE.Group} in board coordinates (not moved to the legs)
 */
export function buildOffBoard(spec, extent) {
  const group = new THREE.Group();
  const meanX = spec.legs.reduce((s, l) => s + l.x, 0) / spec.legs.length, meanZ = spec.legs.reduce((s, l) => s + l.z, 0) / spec.legs.length;
  const side = meanX < (extent.x1 + extent.x2) / 2 ? -1 : 1;
  const battery = spec.symbol === "Battery", size = battery ? BATTERY_SIZE : SPEAKER_SIZE;
  const edge = side < 0 ? extent.x1 : extent.x2, cx = edge + side * (OFF_BOARD_GAP + size.x / 2), cy = TABLE_Y + size.y / 2;
  const b = new PartBuilder({thickness: 0});
  const terminals = [{x: cx - side * size.x / 2, y: cy, z: meanZ - 5}, {x: cx - side * size.x / 2, y: cy, z: meanZ + 5}];
  if (battery) {
    b.rbox(paint("#2f6f47", {roughness: 0.45}), size.x, size.y, size.z, 1.5, cx, cy, meanZ);
    b.rbox(paint("#c9c3b4", {roughness: 0.5}), size.x * 0.3, size.y * 1.01, size.z * 1.01, 1, cx + side * size.x * 0.34, cy, meanZ);
    b.cyl("steel", 3.5, 3.5, 2.4, terminals[0].x - side * 0.8, cy, terminals[0].z, "x");  // snap studs: the round one is + , the hex one -
    b.cyl("steel", 3.8, 3.8, 2.4, terminals[1].x - side * 0.8, cy, terminals[1].z, "x", 6);
    const print = new PartBuilder({thickness: 0}).label(`${spec.value || "9V"}`.toUpperCase(), size.x * 0.5, size.z * 0.5, cy + size.y / 2 + 0.01, false).build();
    print.position.set(cx, 0, meanZ);  // a label sits at the builder's origin: move it onto the battery's top face
    group.add(print);
  } else {
    b.cyl(paint("#202124", {roughness: 0.6}), 20, 20, size.x, cx, cy, meanZ, "x");
    b.cyl("dark", 15, 15, size.x + 0.2, cx + side * 0.2, cy, meanZ, "x");
    b.cyl("steel", 6, 6, size.x + 0.5, cx + side * 0.3, cy, meanZ, "x");
  }
  group.add(b.build());
  const ordered = [...spec.legs].sort((p, q) => Number(p.pin) - Number(q.pin));
  ordered.forEach((l, i) => group.add(wireMesh([terminals[i].x, terminals[i].y, terminals[i].z], [l.x, 0, l.z], i === 0 ? "red" : "black", true)));
  return group;
}

/**
 * Query. A jumper wire as a smooth tube: it stands straight out of each hole, then arches over. A bare metal tip goes into each hole.
 * @param {number[]} a [x, y, z] of one end (the top of the hole when y is 0)
 * @param {number[]} b other end
 * @param {string} color key of WIRE_HEX
 * @param {boolean} [loose] true for a lead whose first end is free in the air (a battery lead): no tip and no rise at that end
 * @returns {THREE.Group} meshes: the sleeve and the two tips
 */
export function wireMesh(a, b, color, loose = false) {
  const dist = Math.hypot(b[0] - a[0], b[2] - a[2]), peak = WIRE_RISE + WIRE_ARCH_PER_MM * dist;
  const startRise = loose ? [a] : [[a[0], a[1] - WIRE_TIP_LENGTH, a[2]], [a[0], a[1] + WIRE_RISE, a[2]]];
  const mid = [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + peak, (a[2] + b[2]) / 2];
  const pts = [...startRise, loose ? [a[0] + (mid[0] - a[0]) * 0.25, Math.max(a[1], b[1]) + peak * 0.7, a[2] + (mid[2] - a[2]) * 0.25] : mid, [b[0], b[1] + WIRE_RISE, b[2]], [b[0], b[1] - WIRE_TIP_LENGTH, b[2]]].map(p => new THREE.Vector3(...p));
  const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
  const group = new THREE.Group();
  const sleeve = new THREE.Mesh(new THREE.TubeGeometry(curve, WIRE_SEGMENTS, WIRE_RADIUS, 10, false), paint(WIRE_HEX[color] ?? WIRE_HEX.red, {roughness: 0.5, clearcoat: 0.25}));
  sleeve.castShadow = true;
  group.add(sleeve);
  const tips = loose ? [b] : [a, b];
  for (const end of tips) {
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(LEG_RADIUS, LEG_RADIUS, WIRE_TIP_LENGTH + 1.2, 8), material("tin"));
    tip.position.set(end[0], end[1] - (WIRE_TIP_LENGTH + 1.2) / 2 + 0.6, end[2]);
    group.add(tip);
  }
  return group;
}

/**
 * Command. Turn every material in a group into one see-through green (a legal spot) or red (not legal) ghost, for placement previews.
 * The ghost materials belong to the group: userData.ownMaterial is set so the scene frees them with it.
 * @param {THREE.Object3D} root
 * @param {boolean} ok
 */
export function ghostify(root, ok) {
  const mat = new THREE.MeshBasicMaterial({color: ok ? GHOST_OK : GHOST_BAD, transparent: true, opacity: GHOST_OPACITY, depthWrite: false});
  root.traverse(o => { if (o.isMesh) { o.material = mat; o.castShadow = false; o.userData.ghost = true; } });
  root.userData.ghostMaterial = mat;
}
